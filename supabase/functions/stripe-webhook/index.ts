import Stripe from 'https://esm.sh/stripe@14.25.0?target=deno';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.8';

// Cryptographic token & HMAC generation for tickets in Deno
async function generateSecureTicketToken(ticketId: string, eventId: string, secretKey: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${ticketId}:${eventId}:${Date.now()}`);
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secretKey || 'TK_PRO_CI_HMAC_DEFAULT_SECRET'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, data);
  const sigHex = Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .substring(0, 16)
    .toUpperCase();

  return JSON.stringify({
    app: 'EVENT_TICKET_PRO_CI',
    ticketId,
    eventId,
    sig: sigHex,
  });
}

Deno.serve(async (req: Request) => {
  // 1. Webhooks accept only POST
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const signature = req.headers.get('stripe-signature');
  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!signature || !webhookSecret || !stripeSecretKey || !supabaseUrl || !supabaseServiceKey) {
    console.error('Configuration manquante pour le webhook Stripe.');
    return new Response('Webhook Secret ou configuration manquante', { status: 400 });
  }

  const stripe = new Stripe(stripeSecretKey, {
    apiVersion: '2023-10-16',
    httpClient: Stripe.createFetchHttpClient(),
  });

  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  let event: Stripe.Event;

  try {
    const rawBody = await req.text();
    // 2. Vérification cryptographique de la signature Stripe
    event = await stripe.webhooks.constructEventAsync(rawBody, signature, webhookSecret);
  } catch (err: any) {
    console.error(`Échec vérification signature Stripe Webhook: ${err.message}`);
    return new Response(`Signature invalide: ${err.message}`, { status: 400 });
  }

  console.log(`Événement Stripe vérifié reçu: ${event.type} [${event.id}]`);

  // 3. Traitement de checkout.session.completed
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;
    const orderId = session.metadata?.order_id || session.client_reference_id;
    const paymentIntentId = (session.payment_intent as string) || session.id;

    if (!orderId) {
      console.warn(`Session sans order_id associé: ${session.id}`);
      return new Response(JSON.stringify({ received: true, warning: 'No order_id' }), { status: 200 });
    }

    // 4. Retrouver la commande correspondante dans Supabase
    // On essaye d'abord la RPC atomique confirm_order_payment
    const { data: rpcRes, error: rpcErr } = await supabase.rpc('confirm_order_payment', {
      p_order_id: orderId,
      p_provider_tx_id: paymentIntentId,
      p_provider: 'stripe',
      p_raw_response: session as any,
    });

    if (!rpcErr && rpcRes) {
      console.log('Traitement webhook via RPC confirm_order_payment:', rpcRes);
      return new Response(JSON.stringify({ received: true, result: rpcRes }), { status: 200 });
    }

    console.warn('RPC confirm_order_payment non disponible ou notice, exécution du pipeline sécurisé direct:', rpcErr);

    const { data: order, error: orderFetchErr } = await supabase
      .from('orders')
      .select('*, ticket_categories(*), events(*)')
      .eq('id', orderId)
      .single();

    if (orderFetchErr || !order) {
      console.error(`Commande ${orderId} introuvable dans Supabase:`, orderFetchErr);
      return new Response(JSON.stringify({ error: 'Order not found' }), { status: 404 });
    }

    // 5. IDEMPOTENCE : Vérifier si la commande a déjà été traitée
    if (order.status === 'paid') {
      console.log(`Commande ${orderId} déjà marquée comme payée (Idempotence respectée).`);
      return new Response(JSON.stringify({ received: true, already_processed: true }), { status: 200 });
    }

    const { data: existingPayment } = await supabase
      .from('payments')
      .select('id')
      .eq('provider_tx_id', paymentIntentId)
      .maybeSingle();

    if (existingPayment) {
      console.log(`Paiement ${paymentIntentId} déjà enregistré.`);
      return new Response(JSON.stringify({ received: true, already_processed: true }), { status: 200 });
    }

    const grossAmount = Number(order.gross_amount || order.total_amount || 0);
    const PLATFORM_FEE_PERCENT = 6.0;
    const platformFee = Math.round(grossAmount * (PLATFORM_FEE_PERCENT / 100));
    const netAmount = grossAmount - platformFee;
    const now = new Date();

    // 6. VÉRIFICATION D'EXPIRATION ET GESTION DES PAIEMENTS TARDIFS
    const isExpired = order.expires_at && new Date(order.expires_at) <= now;

    if (isExpired || order.status === 'expired') {
      console.warn(`Paiement reçu sur commande expirée (${orderId}, expiré le ${order.expires_at}). Enregistrement sans perte de fonds.`);

      // Le client a été débité : conserver la trace financière obligatoire
      await supabase.from('payments').insert({
        order_id: order.id,
        provider: 'stripe',
        provider_tx_id: paymentIntentId,
        amount: grossAmount,
        platform_fee: platformFee,
        net_amount: netAmount,
        currency: order.currency || 'XOF',
        status: 'successful',
        raw_response: session as any,
      });

      // Drapeau paiement tardif pour arbitrage ou remboursement garanti
      await supabase
        .from('orders')
        .update({
          status: 'late_payment_flagged',
          updated_at: now.toISOString(),
        })
        .eq('id', order.id);

      return new Response(
        JSON.stringify({
          received: true,
          late_payment: true,
          status: 'late_payment_flagged',
          message: 'Paiement tardif après expiration enregistré pour traitement/remboursement.',
        }),
        { status: 200 }
      );
    }

    // 7. VÉRIFICATION DE LA CAPACITÉ RESTANTE ET DU STATUT DE L'ÉVÉNEMENT
    const eventStatus = (order.events as any)?.status || 'active';
    const category = order.ticket_categories as any;
    const currentSold = category?.sold_quantity || 0;
    const totalQty = category?.total_quantity || 0;

    if (eventStatus !== 'active' || (totalQty > 0 && currentSold + order.quantity > totalQty)) {
      console.warn(`Capacité dépassée ou événement inactif pour la commande ${orderId}. Enregistrement sécurisé.`);

      await supabase.from('payments').insert({
        order_id: order.id,
        provider: 'stripe',
        provider_tx_id: paymentIntentId,
        amount: grossAmount,
        platform_fee: platformFee,
        net_amount: netAmount,
        currency: order.currency || 'XOF',
        status: 'successful',
        raw_response: session as any,
      });

      await supabase
        .from('orders')
        .update({
          status: 'late_payment_flagged',
          updated_at: now.toISOString(),
        })
        .eq('id', order.id);

      return new Response(
        JSON.stringify({
          received: true,
          capacity_exceeded: true,
          status: 'late_payment_flagged',
        }),
        { status: 200 }
      );
    }

    // 8. Calcul serveur garanti de la commission 6% et enregistrement dans la table `payments`
    const { error: paymentInsertErr } = await supabase.from('payments').insert({
      order_id: order.id,
      provider: 'stripe',
      provider_tx_id: paymentIntentId,
      amount: grossAmount,
      platform_fee: platformFee,
      net_amount: netAmount,
      currency: order.currency || 'XOF',
      status: 'successful',
      raw_response: session as any,
    });

    if (paymentInsertErr) {
      console.error('Erreur enregistrement paiement:', paymentInsertErr);
    }

    // 9. Mettre à jour la commande au statut 'paid' avec les montants financiers définitifs
    await supabase
      .from('orders')
      .update({
        status: 'paid',
        gross_amount: grossAmount,
        platform_fee_percent: PLATFORM_FEE_PERCENT,
        platform_fee: platformFee,
        net_amount: netAmount,
        updated_at: now.toISOString(),
      })
      .eq('id', order.id);

    // 10. Mettre à jour les quotas vendus dans `ticket_categories`
    await supabase.rpc('increment_sold_quantity', {
      p_category_id: order.category_id,
      p_quantity: order.quantity,
    }).catch(async () => {
      // Fallback update direct
      await supabase
        .from('ticket_categories')
        .update({ sold_quantity: currentSold + order.quantity })
        .eq('id', order.category_id);
    });

    // 11. GÉNÉRATION DES BILLETS SÉCURISÉS (Idempotente)
    const quantity = order.quantity || 1;
    const ticketsToInsert = [];

    for (let i = 1; i <= quantity; i++) {
      const ticketNumber = `TK-${Math.floor(10000 + Math.random() * 90000)}-${Date.now().toString().slice(-4)}`;
      const qrPayload = await generateSecureTicketToken(
        ticketNumber,
        order.event_id,
        webhookSecret
      );

      ticketsToInsert.push({
        ticket_number: ticketNumber,
        qr_code_value: qrPayload,
        qr_signature: `HMAC-${Date.now().toString(36).toUpperCase()}`,
        order_id: order.id,
        event_id: order.event_id,
        category_id: order.category_id,
        client_name: order.client_name,
        client_email: order.client_email,
        client_phone: order.client_phone,
        status: 'valid',
        issued_at: new Date().toISOString(),
        scan_count: 0,
        wristband_given: false,
      });
    }

    const { error: ticketsInsertErr } = await supabase
      .from('tickets')
      .insert(ticketsToInsert);

    if (ticketsInsertErr) {
      console.error('Erreur insertion des billets:', ticketsInsertErr);
    } else {
      console.log(`${quantity} billet(s) généré(s) avec succès pour la commande ${order.id}`);
    }
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
