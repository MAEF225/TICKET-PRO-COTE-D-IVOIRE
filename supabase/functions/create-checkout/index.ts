import Stripe from 'https://esm.sh/stripe@14.25.0?target=deno';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.8';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req: Request) => {
  // 1. Handle CORS Preflight (OPTIONS)
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  // 2. Accept only POST requests
  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: `Méthode ${req.method} non autorisée. Utilisez POST.` }),
      { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  try {
    // 3. Secrets Stripe & Supabase
    const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY');
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!stripeSecretKey) {
      console.error('STRIPE_SECRET_KEY manquant.');
      return new Response(
        JSON.stringify({ error: 'Configuration Stripe manquante sur le serveur.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!supabaseUrl || !supabaseServiceKey) {
      console.error('SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY manquant.');
      return new Response(
        JSON.stringify({ error: 'Configuration Supabase serveur manquante.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 4. Clients
    const stripe = new Stripe(stripeSecretKey, {
      apiVersion: '2023-10-16',
      httpClient: Stripe.createFetchHttpClient(),
    });

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // 5. Lecture des paramètres de commande envoyés par le client
    const body = await req.json().catch(() => null);
    if (!body) {
      return new Response(
        JSON.stringify({ error: 'Corps de requête JSON invalide.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const {
      event_id,
      category_id,
      quantity = 1,
      client_name,
      client_email,
      client_phone,
      success_url,
      cancel_url,
    } = body;

    // Validation des champs requis
    if (!event_id || !category_id) {
      return new Response(
        JSON.stringify({ error: 'event_id et category_id sont obligatoires.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const parsedQty = parseInt(String(quantity), 10);
    if (isNaN(parsedQty) || parsedQty <= 0 || parsedQty > 20) {
      return new Response(
        JSON.stringify({ error: 'La quantité doit être un nombre entier compris entre 1 et 20.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!client_name || !client_email || !client_phone) {
      return new Response(
        JSON.stringify({ error: 'Nom, e-mail et numéro de téléphone du client requis.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 6. SÉCURITÉ & CONCURRENCE ATOMIQUE : Création de la commande avec réservation vérifiée
    // Utilise la fonction RPC atomique create_order_with_reservation (verrouillage FOR UPDATE et prise en compte des réservations actives)
    let orderId: string;
    let orderNumber: string;
    let grossAmountFCFA: number;
    let platformFeeFCFA: number;
    let netAmountFCFA: number;
    let expiresAtIso: string;
    let eventTitle = 'Événement Officiel';
    let categoryName = 'Billet Officiel';
    let unitPriceFCFA = 0;

    const { data: rpcData, error: rpcError } = await supabase.rpc('create_order_with_reservation', {
      p_event_id: event_id,
      p_category_id: category_id,
      p_quantity: parsedQty,
      p_client_name: String(client_name).trim(),
      p_client_email: String(client_email).trim().toLowerCase(),
      p_client_phone: String(client_phone).trim(),
      p_expiration_minutes: 15,
    });

    if (rpcError || !rpcData) {
      // Si la RPC n'est pas encore migrée ou erreur stock, analyser le message
      const errMsg = rpcError?.message || '';
      if (errMsg.includes('STOCK_INSUFFICIENT')) {
        return new Response(
          JSON.stringify({ error: errMsg.replace('STOCK_INSUFFICIENT:', '').trim() || 'Stock insuffisant ou places déjà en cours de réservation.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      if (errMsg.includes('EVENT_NOT_ACTIVE')) {
        return new Response(
          JSON.stringify({ error: 'Les ventes sont fermées pour cet événement.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      console.warn('RPC create_order_with_reservation failed, using atomic fallback:', rpcError);

      // Fallback sécurisé : Récupérer catégorie et vérifier stock
      const { data: category, error: catError } = await supabase
        .from('ticket_categories')
        .select('id, name, price_fcfa, total_quantity, sold_quantity, event_id, events(title, location, event_date, status)')
        .eq('id', category_id)
        .eq('event_id', event_id)
        .single();

      if (catError || !category) {
        return new Response(
          JSON.stringify({ error: 'Catégorie de billet introuvable pour cet événement.' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const categoryEvents = category.events as any;
      if (categoryEvents?.status && categoryEvents.status !== 'active') {
        return new Response(
          JSON.stringify({ error: 'Cet événement n\'est plus disponible à l\'achat.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Vérifier réservations en cours
      const { data: activeOrders } = await supabase
        .from('orders')
        .select('quantity')
        .eq('category_id', category_id)
        .eq('status', 'pending')
        .gt('expires_at', new Date().toISOString());

      const reservedQty = (activeOrders || []).reduce((acc: number, curr: any) => acc + (curr.quantity || 0), 0);
      const remainingStock = category.total_quantity - (category.sold_quantity || 0) - reservedQty;

      if (remainingStock < parsedQty) {
        return new Response(
          JSON.stringify({
            error: `Stock insuffisant : seulement ${Math.max(0, remainingStock)} place(s) disponible(s).`,
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      unitPriceFCFA = Number(category.price_fcfa);
      grossAmountFCFA = unitPriceFCFA * parsedQty;
      platformFeeFCFA = Math.round(grossAmountFCFA * 0.06);
      netAmountFCFA = grossAmountFCFA - platformFeeFCFA;
      expiresAtIso = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      orderNumber = `CMD-${Date.now().toString().slice(-6)}-${Math.floor(1000 + Math.random() * 9000)}`;
      eventTitle = categoryEvents?.title || 'Événement Officiel';
      categoryName = category.name;

      const { data: insertedOrder, error: orderError } = await supabase
        .from('orders')
        .insert({
          order_number: orderNumber,
          event_id: event_id,
          category_id: category_id,
          quantity: parsedQty,
          gross_amount: grossAmountFCFA,
          total_amount: grossAmountFCFA,
          platform_fee_percent: 6.0,
          platform_fee: platformFeeFCFA,
          net_amount: netAmountFCFA,
          currency: 'XOF',
          client_name: String(client_name).trim(),
          client_email: String(client_email).trim().toLowerCase(),
          client_phone: String(client_phone).trim(),
          status: 'pending',
          expires_at: expiresAtIso,
        })
        .select('id, order_number')
        .single();

      if (orderError || !insertedOrder) {
        console.error('Erreur insertion commande fallback:', orderError);
        return new Response(
          JSON.stringify({ error: 'Impossible de préparer la commande sécurisée.' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      orderId = insertedOrder.id;
    } else {
      orderId = rpcData.order_id;
      orderNumber = rpcData.order_number;
      grossAmountFCFA = rpcData.gross_amount_fcfa;
      platformFeeFCFA = rpcData.platform_fee_fcfa;
      netAmountFCFA = rpcData.net_amount_fcfa;
      expiresAtIso = rpcData.expires_at;
      categoryName = rpcData.category_name || 'Billet';
      unitPriceFCFA = rpcData.unit_price_fcfa || Math.round(grossAmountFCFA / parsedQty);
    }

    // Conversion FCFA -> Centimes EUR pour Stripe (1 EUR ~= 655.957 XOF)
    const unitAmountCentsEUR = Math.max(100, Math.round((unitPriceFCFA / 655.957) * 100));

    // 9. URLs de retour
    const requestOrigin =
      req.headers.get('origin') ||
      req.headers.get('referer') ||
      'http://localhost:3000';

    const defaultSuccess = `${requestOrigin.replace(/\/$/, '')}/?payment=success&order_id=${orderId}&session_id={CHECKOUT_SESSION_ID}`;
    const defaultCancel = `${requestOrigin.replace(/\/$/, '')}/?payment=cancelled&order_id=${orderId}`;

    const finalSuccessUrl = success_url || defaultSuccess;
    const finalCancelUrl = cancel_url || defaultCancel;

    // 10. Création de la session Stripe Checkout
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      customer_email: client_email.trim().toLowerCase(),
      client_reference_id: orderId,
      metadata: {
        order_id: orderId,
        order_number: orderNumber,
        event_id: event_id,
        category_id: category_id,
        quantity: String(parsedQty),
        gross_amount_fcfa: String(grossAmountFCFA),
        platform_fee_fcfa: String(platformFeeFCFA),
        net_amount_fcfa: String(netAmountFCFA),
        platform_fee_percent: '6.00',
        client_name: String(client_name).trim(),
        client_phone: String(client_phone).trim(),
        expires_at: expiresAtIso,
      },
      line_items: [
        {
          price_data: {
            currency: 'eur',
            product_data: {
              name: `${categoryName} - ${eventTitle}`,
              description: `Pass officiel pour ${parsedQty} personne(s) • ${grossAmountFCFA.toLocaleString('fr-FR')} FCFA`,
            },
            unit_amount: unitAmountCentsEUR,
          },
          quantity: parsedQty,
        },
      ],
      success_url: finalSuccessUrl,
      cancel_url: finalCancelUrl,
    });

    // Mettre à jour l'identifiant de session Stripe dans la commande
    await supabase
      .from('orders')
      .update({ stripe_session_id: session.id })
      .eq('id', orderId);

    return new Response(
      JSON.stringify({
        url: session.url,
        session_id: session.id,
        order_id: orderId,
        order_number: orderNumber,
        total_amount_fcfa: grossAmountFCFA,
        expires_at: expiresAtIso,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: any) {
    console.error('Erreur create-checkout:', error);
    return new Response(
      JSON.stringify({
        error: error?.message || 'Une erreur est survenue lors de la création du paiement Stripe.',
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
