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

    // 6. SÉCURITÉ : Récupérer le tarif réel et vérifier les quotas depuis la base de données
    const { data: category, error: catError } = await supabase
      .from('ticket_categories')
      .select('id, name, price_fcfa, total_quantity, sold_quantity, event_id, events(title, location, event_date)')
      .eq('id', category_id)
      .eq('event_id', event_id)
      .single();

    if (catError || !category) {
      return new Response(
        JSON.stringify({ error: 'Catégorie de billet introuvable pour cet événement.' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Vérification du stock restant
    const remainingStock = category.total_quantity - (category.sold_quantity || 0);
    if (remainingStock < parsedQty) {
      return new Response(
        JSON.stringify({
          error: `Stock insuffisant : seulement ${remainingStock} place(s) disponible(s) dans cette catégorie.`,
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 7. Calcul du montant total & de la commission TICKET PRO (6%) garanti côté serveur (jamais calculé par le navigateur)
    const PLATFORM_FEE_PERCENT = 6.0;
    const unitPriceFCFA = Number(category.price_fcfa);
    const grossAmountFCFA = unitPriceFCFA * parsedQty;
    const platformFeeFCFA = Math.round(grossAmountFCFA * (PLATFORM_FEE_PERCENT / 100));
    const netAmountFCFA = grossAmountFCFA - platformFeeFCFA;

    // Conversion FCFA -> Centimes EUR pour Stripe (1 EUR ~= 655.957 XOF)
    // Minimum 100 centimes (1 EUR)
    const unitAmountCentsEUR = Math.max(100, Math.round((unitPriceFCFA / 655.957) * 100));

    // 8. Création de la commande en statut 'pending' dans Supabase avec calculs financiers stricts
    const orderNumber = `CMD-${Date.now().toString().slice(-6)}-${Math.floor(1000 + Math.random() * 9000)}`;

    const { data: order, error: orderError } = await supabase
      .from('orders')
      .insert({
        order_number: orderNumber,
        event_id: event_id,
        category_id: category_id,
        quantity: parsedQty,
        gross_amount: grossAmountFCFA,
        total_amount: grossAmountFCFA,
        platform_fee_percent: PLATFORM_FEE_PERCENT,
        platform_fee: platformFeeFCFA,
        net_amount: netAmountFCFA,
        currency: 'XOF',
        client_name: String(client_name).trim(),
        client_email: String(client_email).trim().toLowerCase(),
        client_phone: String(client_phone).trim(),
        status: 'pending',
      })
      .select('id, order_number')
      .single();

    if (orderError || !order) {
      console.error('Erreur insertion commande:', orderError);
      return new Response(
        JSON.stringify({ error: 'Impossible de préparer la commande en base.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 9. URLs de retour
    const requestOrigin =
      req.headers.get('origin') ||
      req.headers.get('referer') ||
      'http://localhost:3000';

    const defaultSuccess = `${requestOrigin.replace(/\/$/, '')}/?payment=success&order_id=${order.id}&session_id={CHECKOUT_SESSION_ID}`;
    const defaultCancel = `${requestOrigin.replace(/\/$/, '')}/?payment=cancelled&order_id=${order.id}`;

    const finalSuccessUrl = success_url || defaultSuccess;
    const finalCancelUrl = cancel_url || defaultCancel;

    const eventTitle = (category.events as any)?.title || 'Événement Officiel';

    // 10. Création de la session Stripe Checkout
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      customer_email: client_email.trim().toLowerCase(),
      client_reference_id: order.id,
      metadata: {
        order_id: order.id,
        order_number: order.order_number,
        event_id: event_id,
        category_id: category_id,
        quantity: String(parsedQty),
        gross_amount_fcfa: String(grossAmountFCFA),
        platform_fee_fcfa: String(platformFeeFCFA),
        net_amount_fcfa: String(netAmountFCFA),
        platform_fee_percent: '6.00',
        client_name: client_name.trim(),
        client_phone: client_phone.trim(),
      },
      line_items: [
        {
          price_data: {
            currency: 'eur',
            product_data: {
              name: `${category.name} - ${eventTitle}`,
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
      .eq('id', order.id);

    return new Response(
      JSON.stringify({
        url: session.url,
        session_id: session.id,
        order_id: order.id,
        order_number: order.order_number,
        total_amount_fcfa: grossAmountFCFA,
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
