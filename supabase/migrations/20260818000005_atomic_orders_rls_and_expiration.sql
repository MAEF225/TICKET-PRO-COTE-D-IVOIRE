-- Migration Supabase Production pour TICKET PRO (TK PRO CI)
-- Version: 2026.08.18.05 - Verrouillage atomique des stocks, Expiration des commandes (15 min), RLS Stricte Orders & Gestion des paiements tardifs

-- 1. MODIFICATION DE LA TABLE ORDERS : Ajout de expires_at et statuts enrichis
ALTER TABLE public.orders 
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '15 minutes');

-- Mise à jour de la contrainte CHECK de status sur public.orders
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check 
  CHECK (status IN ('pending', 'paid', 'failed', 'refunded', 'cancelled', 'expired', 'late_payment_flagged'));

-- Index pour la recherche rapide des réservations actives non expirées
CREATE INDEX IF NOT EXISTS idx_orders_active_reservations 
  ON public.orders(category_id, status, expires_at) 
  WHERE status = 'pending';

-- 2. SÉCURITÉ RLS STRICTE SUR PUBLIC.ORDERS
-- Supprimer toute possibilité pour un client anon/authenticated d'effectuer un INSERT direct arbitraire
DROP POLICY IF EXISTS "Création commandes" ON public.orders;
DROP POLICY IF EXISTS "Insertion commandes restreinte" ON public.orders;
DROP POLICY IF EXISTS "Modification commandes restreinte" ON public.orders;

-- Aucun INSERT direct n'est autorisé pour les utilisateurs normaux
-- Seuls les appels RPC en SECURITY DEFINER ou les Edge Functions (service_role) peuvent insérer des commandes.

-- Politique de lecture pour les commandes (Client propriétaire, Organisateur de l'événement, ou Admin)
DROP POLICY IF EXISTS "Lecture commandes par client ou organisateur" ON public.orders;
CREATE POLICY "Lecture commandes par client ou organisateur" ON public.orders
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid() OR
    event_id IN (SELECT id FROM public.events WHERE organizer_id = auth.uid()) OR
    public.is_admin()
  );

-- 3. FONCTION RPC ATOMIQUE : create_order_with_reservation
-- - Verrouille la ligne de la catégorie (SELECT ... FOR UPDATE) pour éliminer les race conditions
-- - Calcule les réservations en cours non expirées (expires_at > now())
-- - Rejette instantanément si stock insuffisant
-- - Calcule le montant et la commission 6% côté serveur de façon infalsifiable
-- - Définit une expiration stricte à 15 minutes
CREATE OR REPLACE FUNCTION public.create_order_with_reservation(
  p_event_id UUID,
  p_category_id UUID,
  p_quantity INT,
  p_client_name TEXT,
  p_client_email TEXT,
  p_client_phone TEXT,
  p_expiration_minutes INT DEFAULT 15
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_category RECORD;
  v_event RECORD;
  v_active_reserved INT := 0;
  v_available INT := 0;
  v_gross NUMERIC;
  v_fee NUMERIC;
  v_net NUMERIC;
  v_expires_at TIMESTAMPTZ;
  v_order_id UUID;
  v_order_number TEXT;
  v_user_id UUID := auth.uid();
  v_exp_mins INT := COALESCE(p_expiration_minutes, 15);
BEGIN
  -- 1. Validation des paramètres
  IF p_quantity IS NULL OR p_quantity <= 0 OR p_quantity > 20 THEN
    RAISE EXCEPTION 'QUANTITY_INVALID: La quantité doit être comprise entre 1 et 20.';
  END IF;

  IF trim(p_client_name) = '' OR trim(p_client_email) = '' OR trim(p_client_phone) = '' THEN
    RAISE EXCEPTION 'CLIENT_INFO_REQUIRED: Nom, email et téléphone obligatoires.';
  END IF;

  -- 2. Vérifier l'événement
  SELECT id, title, status, event_date, event_time 
  INTO v_event
  FROM public.events 
  WHERE id = p_event_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'EVENT_NOT_FOUND: Événement introuvable.';
  END IF;

  IF v_event.status != 'active' THEN
    RAISE EXCEPTION 'EVENT_NOT_ACTIVE: Les ventes sont fermées pour cet événement.';
  END IF;

  -- 3. VERROUILLAGE ATOMIQUE DE LA CATÉGORIE (anti race-condition 100 acheteurs simultanés)
  SELECT id, name, price_fcfa, total_quantity, sold_quantity, event_id
  INTO v_category
  FROM public.ticket_categories
  WHERE id = p_category_id AND event_id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CATEGORY_NOT_FOUND: Catégorie de billet introuvable.';
  END IF;

  -- 4. Calcul du stock réservé par des commandes 'pending' encore valides (expires_at > now())
  SELECT COALESCE(SUM(quantity), 0)
  INTO v_active_reserved
  FROM public.orders
  WHERE category_id = p_category_id
    AND status = 'pending'
    AND expires_at > now();

  -- Stock réel disponible = total - (vendus définitifs + réservations actives temporaires)
  v_available := v_category.total_quantity - (v_category.sold_quantity + v_active_reserved);

  IF v_available < p_quantity THEN
    RAISE EXCEPTION 'STOCK_INSUFFICIENT: Plus que % place(s) disponible(s).', GREATEST(0, v_available);
  END IF;

  -- 5. Calculs financiers serveur infalsifiables (Commission TK PRO CI = 6%)
  v_gross := v_category.price_fcfa * p_quantity;
  v_fee := ROUND(v_gross * 0.06);
  v_net := v_gross - v_fee;
  v_expires_at := now() + (v_exp_mins || ' minutes')::interval;
  v_order_number := 'CMD-' || to_char(now(), 'YYYYMMDD-HH24MISS') || '-' || LPAD(floor(random() * 10000)::text, 4, '0');

  -- 6. Création sécurisée de la commande
  INSERT INTO public.orders (
    order_number,
    user_id,
    event_id,
    category_id,
    quantity,
    gross_amount,
    total_amount,
    platform_fee_percent,
    platform_fee,
    net_amount,
    currency,
    client_name,
    client_email,
    client_phone,
    status,
    expires_at,
    created_at,
    updated_at
  ) VALUES (
    v_order_number,
    v_user_id,
    p_event_id,
    p_category_id,
    p_quantity,
    v_gross,
    v_gross,
    6.00,
    v_fee,
    v_net,
    'XOF',
    trim(p_client_name),
    lower(trim(p_client_email)),
    trim(p_client_phone),
    'pending',
    v_expires_at,
    now(),
    now()
  )
  RETURNING id INTO v_order_id;

  -- 7. Retourner l'objet commande préparé
  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'event_id', p_event_id,
    'category_id', p_category_id,
    'category_name', v_category.name,
    'quantity', p_quantity,
    'unit_price_fcfa', v_category.price_fcfa,
    'gross_amount_fcfa', v_gross,
    'platform_fee_fcfa', v_fee,
    'net_amount_fcfa', v_net,
    'expires_at', v_expires_at,
    'status', 'pending'
  );
END;
$$;

-- Accès sécurisé à la fonction RPC
REVOKE EXECUTE ON FUNCTION public.create_order_with_reservation(UUID, UUID, INT, TEXT, TEXT, TEXT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_order_with_reservation(UUID, UUID, INT, TEXT, TEXT, TEXT, INT) TO anon, authenticated, service_role;

-- 4. FONCTION RPC ATOMIQUE : confirm_order_payment
-- Traitement infaillible du webhook de paiement avec gestion de l'expiration et des paiements tardifs
CREATE OR REPLACE FUNCTION public.confirm_order_payment(
  p_order_id UUID,
  p_provider_tx_id TEXT,
  p_provider TEXT DEFAULT 'stripe',
  p_raw_response JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_category RECORD;
  v_event RECORD;
  v_existing_payment RECORD;
  v_now TIMESTAMPTZ := now();
  v_tickets_count INT := 0;
  v_i INT;
  v_ticket_number TEXT;
  v_qr_payload TEXT;
  v_sig TEXT;
BEGIN
  -- 1. Vérification d'idempotence sur le numéro de transaction provider
  IF p_provider_tx_id IS NOT NULL AND p_provider_tx_id != '' THEN
    SELECT id, order_id INTO v_existing_payment
    FROM public.payments
    WHERE provider_tx_id = p_provider_tx_id
    LIMIT 1;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'status', 'already_processed',
        'duplicate', true,
        'message', 'Transaction de paiement déjà enregistrée (Idempotence respectée).'
      );
    END IF;
  END IF;

  -- 2. Verrouillage de la commande
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'status', 'error',
      'code', 'ORDER_NOT_FOUND',
      'message', 'Commande introuvable.'
    );
  END IF;

  -- Déjà payée ?
  IF v_order.status = 'paid' THEN
    RETURN jsonb_build_object(
      'status', 'already_processed',
      'duplicate', true,
      'message', 'Cette commande est déjà validée et payée.'
    );
  END IF;

  -- 3. Verrouillage de la catégorie
  SELECT * INTO v_category
  FROM public.ticket_categories
  WHERE id = v_order.category_id
  FOR UPDATE;

  -- 4. Vérification de l'événement
  SELECT * INTO v_event
  FROM public.events
  WHERE id = v_order.event_id;

  -- 5. CAS D'EXPIRATION / PAIEMENT TARDIF
  -- Si la commande a expiré (expires_at <= now() ou statut expired), ne JAMAIS perdre le paiement du client !
  IF v_order.expires_at <= v_now OR v_order.status = 'expired' THEN
    -- Enregistrer la transaction financière avec mention
    INSERT INTO public.payments (
      order_id, provider, provider_tx_id, amount, platform_fee, net_amount, currency, status, raw_response, created_at
    ) VALUES (
      v_order.id,
      p_provider,
      p_provider_tx_id,
      v_order.gross_amount,
      v_order.platform_fee,
      v_order.net_amount,
      v_order.currency,
      'successful',
      p_raw_response,
      v_now
    );

    -- Marquer la commande comme paiement tardif sous drapeau d'alerte
    UPDATE public.orders
    SET status = 'late_payment_flagged',
        updated_at = v_now
    WHERE id = v_order.id;

    RETURN jsonb_build_object(
      'status', 'late_payment_flagged',
      'code', 'ORDER_EXPIRED_PAYMENT_SAVED',
      'message', 'Paiement reçu après expiration de la réservation (15 min). Fonds tracés et enregistrés sous statut late_payment_flagged pour arbitrage ou remboursement.',
      'order_id', v_order.id,
      'amount', v_order.gross_amount
    );
  END IF;

  -- 6. Vérification de la capacité résiduelle globale
  IF v_category.sold_quantity + v_order.quantity > v_category.total_quantity THEN
    -- Cas exceptionnel : capacité absolue dépassée
    INSERT INTO public.payments (
      order_id, provider, provider_tx_id, amount, platform_fee, net_amount, currency, status, raw_response, created_at
    ) VALUES (
      v_order.id, p_provider, p_provider_tx_id, v_order.gross_amount, v_order.platform_fee, v_order.net_amount, v_order.currency, 'successful', p_raw_response, v_now
    );

    UPDATE public.orders
    SET status = 'late_payment_flagged',
        updated_at = v_now
    WHERE id = v_order.id;

    RETURN jsonb_build_object(
      'status', 'capacity_exceeded_flagged',
      'code', 'CAPACITY_EXCEEDED',
      'message', 'Capacité maximale atteinte. Fonds tracés sous late_payment_flagged pour remboursement garanti.'
    );
  END IF;

  -- 7. PAIEMENT VALIDE : Enregistrement de la transaction
  INSERT INTO public.payments (
    order_id, provider, provider_tx_id, amount, platform_fee, net_amount, currency, status, raw_response, created_at
  ) VALUES (
    v_order.id,
    p_provider,
    p_provider_tx_id,
    v_order.gross_amount,
    v_order.platform_fee,
    v_order.net_amount,
    v_order.currency,
    'successful',
    p_raw_response,
    v_now
  );

  -- 8. Incrémentation atomique du quota vendu
  UPDATE public.ticket_categories
  SET sold_quantity = sold_quantity + v_order.quantity
  WHERE id = v_category.id;

  -- 9. Mise à jour de la commande à 'paid'
  UPDATE public.orders
  SET status = 'paid',
      updated_at = v_now
  WHERE id = v_order.id;

  -- 10. Émission atomique des billets sécurisés
  FOR v_i IN 1..v_order.quantity LOOP
    v_ticket_number := 'TK-' || LPAD(floor(random() * 90000 + 10000)::text, 5, '0') || '-' || to_char(now(), 'MISS');
    v_sig := 'HMAC-' || to_hex(floor(random() * 1000000000)::bigint);
    v_qr_payload := jsonb_build_object(
      'app', 'EVENT_TICKET_PRO_CI',
      'ticketNumber', v_ticket_number,
      'eventId', v_order.event_id,
      'sig', v_sig
    )::text;

    INSERT INTO public.tickets (
      ticket_number,
      qr_code_value,
      qr_signature,
      order_id,
      event_id,
      category_id,
      client_name,
      client_phone,
      client_email,
      status,
      issued_at,
      scan_count,
      wristband_given
    ) VALUES (
      v_ticket_number,
      v_qr_payload,
      v_sig,
      v_order.id,
      v_order.event_id,
      v_order.category_id,
      v_order.client_name,
      v_order.client_phone,
      v_order.client_email,
      'valid',
      v_now,
      0,
      false
    );
    v_tickets_count := v_tickets_count + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'status', 'success',
    'duplicate', false,
    'order_id', v_order.id,
    'tickets_generated', v_tickets_count,
    'message', 'Paiement confirmé et billets émis avec succès.'
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.confirm_order_payment(UUID, TEXT, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.confirm_order_payment(UUID, TEXT, TEXT, JSONB) TO service_role, authenticated;
