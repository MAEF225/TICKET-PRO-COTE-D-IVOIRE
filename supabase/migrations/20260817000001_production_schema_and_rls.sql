-- Migration Supabase Production pour TICKET PRO (TK PRO CI)
-- Version: 2026.08.17 - Production Schema, Strict RLS, Orders, Payments, and Secured RPC

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. TABLE PROFILES (Utilisateurs et Rôles)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'organizer' CHECK (role IN ('customer', 'organizer', 'scanner_agent', 'admin')),
  company_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Index sur les rôles et emails
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

-- 3. TABLE EVENTS (Événements)
CREATE TABLE IF NOT EXISTS public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  event_date DATE NOT NULL,
  event_time TIME NOT NULL,
  location TEXT NOT NULL,
  city TEXT DEFAULT 'Abidjan',
  image_url TEXT,
  gallery_images TEXT[] DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_events_organizer ON public.events(organizer_id);
CREATE INDEX IF NOT EXISTS idx_events_status ON public.events(status);

-- 4. TABLE TICKET_CATEGORIES (Catégories et Tarifs)
CREATE TABLE IF NOT EXISTS public.ticket_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price_fcfa NUMERIC(12, 0) NOT NULL CHECK (price_fcfa >= 0),
  total_quantity INT NOT NULL CHECK (total_quantity >= 0),
  sold_quantity INT NOT NULL DEFAULT 0 CHECK (sold_quantity >= 0 AND sold_quantity <= total_quantity),
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ticket_categories_event ON public.ticket_categories(event_id);

-- 5. TABLE ORDERS (Commandes d'achat avec commission plateforme 6%)
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT UNIQUE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.ticket_categories(id),
  quantity INT NOT NULL CHECK (quantity > 0),
  gross_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (gross_amount >= 0),
  total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
  platform_fee_percent NUMERIC(5, 2) NOT NULL DEFAULT 6.00 CHECK (platform_fee_percent >= 0),
  platform_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (platform_fee >= 0),
  net_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (net_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'XOF',
  client_name TEXT NOT NULL,
  client_email TEXT NOT NULL,
  client_phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'refunded', 'cancelled')),
  stripe_session_id TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_user ON public.orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_event ON public.orders(event_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_stripe_session ON public.orders(stripe_session_id);

-- 6. TABLE PAYMENTS (Transactions financières)
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('stripe', 'orange_money', 'wave', 'mtn_momo', 'cash')),
  provider_tx_id TEXT UNIQUE,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  platform_fee NUMERIC(12, 2) DEFAULT 0 CHECK (platform_fee >= 0),
  net_amount NUMERIC(12, 2) DEFAULT 0 CHECK (net_amount >= 0),
  currency TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('initiated', 'successful', 'failed', 'refunded')),
  raw_response JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_order ON public.payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON public.payments(status);

-- 7. TABLE TICKETS (Billets émis)
CREATE TABLE IF NOT EXISTS public.tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number TEXT UNIQUE NOT NULL,
  qr_code_value TEXT UNIQUE NOT NULL,
  qr_signature TEXT NOT NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.ticket_categories(id),
  client_name TEXT NOT NULL,
  client_phone TEXT NOT NULL,
  client_email TEXT,
  status TEXT NOT NULL DEFAULT 'valid' CHECK (status IN ('valid', 'used', 'cancelled')),
  issued_at TIMESTAMPTZ DEFAULT now(),
  scanned_at TIMESTAMPTZ,
  scanned_by UUID REFERENCES auth.users(id),
  scan_count INT NOT NULL DEFAULT 0 CHECK (scan_count >= 0),
  wristband_given BOOLEAN NOT NULL DEFAULT FALSE,
  wristband_given_at TIMESTAMPTZ,
  wristband_given_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_tickets_qr ON public.tickets(qr_code_value);
CREATE INDEX IF NOT EXISTS idx_tickets_number ON public.tickets(ticket_number);
CREATE INDEX IF NOT EXISTS idx_tickets_event ON public.tickets(event_id);
CREATE INDEX IF NOT EXISTS idx_tickets_order ON public.tickets(order_id);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON public.tickets(status);

-- 8. TABLE SCAN_LOGS (Historique des scans)
CREATE TABLE IF NOT EXISTS public.scan_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID REFERENCES public.tickets(id) ON DELETE SET NULL,
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  agent_id UUID REFERENCES auth.users(id),
  agent_name TEXT NOT NULL DEFAULT 'Agent Scanner Live',
  qr_code_value TEXT NOT NULL,
  result TEXT NOT NULL CHECK (result IN ('SUCCESS', 'ALREADY_USED', 'INVALID', 'UNAUTHORIZED')),
  message TEXT,
  client_name TEXT,
  category_name TEXT,
  scanned_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_scan_logs_event ON public.scan_logs(event_id);
CREATE INDEX IF NOT EXISTS idx_scan_logs_ticket ON public.scan_logs(ticket_id);
CREATE INDEX IF NOT EXISTS idx_scan_logs_scanned_at ON public.scan_logs(scanned_at DESC);

-- 9. TABLE EVENT_AGENTS (Affectation des contrôleurs aux événements)
CREATE TABLE IF NOT EXISTS public.event_agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(event_id, agent_id)
);

CREATE INDEX IF NOT EXISTS idx_event_agents_event ON public.event_agents(event_id);
CREATE INDEX IF NOT EXISTS idx_event_agents_agent ON public.event_agents(agent_id);

-- 10. TRIGGER AUTO-CRÉATION DE PROFILE LORS DE L'INSCRIPTION AUTH
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role, phone, company_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'role', 'organizer'),
    NEW.raw_user_meta_data->>'phone',
    NEW.raw_user_meta_data->>'company_name'
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    full_name = EXCLUDED.full_name,
    role = EXCLUDED.role,
    updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT OR UPDATE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 11. SÉCURITÉ ROW LEVEL SECURITY (RLS) SUR TOUTES LES TABLES
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scan_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_agents ENABLE ROW LEVEL SECURITY;

-- Helper pour vérifier le rôle de manière non récursive
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

-- Helper pour vérifier si l'utilisateur est admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- POLICIES PROFILES
DROP POLICY IF EXISTS "Lecture profils autorisée" ON public.profiles;
CREATE POLICY "Lecture profils autorisée" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Mise à jour de son propre profil" ON public.profiles;
CREATE POLICY "Mise à jour de son propre profil" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- POLICIES EVENTS
DROP POLICY IF EXISTS "Lecture publique des événements actifs" ON public.events;
CREATE POLICY "Lecture publique des événements actifs" ON public.events
  FOR SELECT TO anon, authenticated
  USING (status = 'active' OR organizer_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Gestion événements par organisateur" ON public.events;
CREATE POLICY "Gestion événements par organisateur" ON public.events
  FOR ALL TO authenticated
  USING (organizer_id = auth.uid() OR public.is_admin())
  WITH CHECK (organizer_id = auth.uid() OR public.is_admin());

-- POLICIES TICKET_CATEGORIES
DROP POLICY IF EXISTS "Lecture publique des catégories" ON public.ticket_categories;
CREATE POLICY "Lecture publique des catégories" ON public.ticket_categories
  FOR SELECT TO anon, authenticated
  USING (
    event_id IN (SELECT id FROM public.events WHERE status = 'active' OR organizer_id = auth.uid() OR public.is_admin())
  );

DROP POLICY IF EXISTS "Gestion catégories par organisateur" ON public.ticket_categories;
CREATE POLICY "Gestion catégories par organisateur" ON public.ticket_categories
  FOR ALL TO authenticated
  USING (
    event_id IN (SELECT id FROM public.events WHERE organizer_id = auth.uid() OR public.is_admin())
  )
  WITH CHECK (
    event_id IN (SELECT id FROM public.events WHERE organizer_id = auth.uid() OR public.is_admin())
  );

-- POLICIES ORDERS
DROP POLICY IF EXISTS "Lecture commandes par client ou organisateur" ON public.orders;
CREATE POLICY "Lecture commandes par client ou organisateur" ON public.orders
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid() OR
    event_id IN (SELECT id FROM public.events WHERE organizer_id = auth.uid()) OR
    public.is_admin()
  );

DROP POLICY IF EXISTS "Création commandes" ON public.orders;
CREATE POLICY "Création commandes" ON public.orders
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() OR user_id IS NULL);

-- POLICIES PAYMENTS
DROP POLICY IF EXISTS "Lecture paiements par client ou organisateur" ON public.payments;
CREATE POLICY "Lecture paiements par client ou organisateur" ON public.payments
  FOR SELECT TO authenticated
  USING (
    order_id IN (
      SELECT id FROM public.orders WHERE user_id = auth.uid() OR event_id IN (SELECT id FROM public.events WHERE organizer_id = auth.uid())
    ) OR
    public.is_admin()
  );

-- POLICIES TICKETS
DROP POLICY IF EXISTS "Lecture billets par propriétaire ou organisateur" ON public.tickets;
CREATE POLICY "Lecture billets par propriétaire ou organisateur" ON public.tickets
  FOR SELECT TO authenticated
  USING (
    order_id IN (SELECT id FROM public.orders WHERE user_id = auth.uid()) OR
    event_id IN (SELECT id FROM public.events WHERE organizer_id = auth.uid()) OR
    event_id IN (SELECT event_id FROM public.event_agents WHERE agent_id = auth.uid()) OR
    public.is_admin()
  );

DROP POLICY IF EXISTS "Organisateur crée des billets pour son événement" ON public.tickets;
CREATE POLICY "Organisateur crée des billets pour son événement" ON public.tickets
  FOR INSERT TO authenticated
  WITH CHECK (
    event_id IN (SELECT id FROM public.events WHERE organizer_id = auth.uid()) OR
    public.is_admin()
  );

-- POLICIES SCAN_LOGS
DROP POLICY IF EXISTS "Lecture historique scans" ON public.scan_logs;
CREATE POLICY "Lecture historique scans" ON public.scan_logs
  FOR SELECT TO authenticated
  USING (
    event_id IN (SELECT id FROM public.events WHERE organizer_id = auth.uid()) OR
    event_id IN (SELECT event_id FROM public.event_agents WHERE agent_id = auth.uid()) OR
    agent_id = auth.uid() OR
    public.is_admin()
  );

DROP POLICY IF EXISTS "Insertion logs de scan" ON public.scan_logs;
CREATE POLICY "Insertion logs de scan" ON public.scan_logs
  FOR INSERT TO authenticated
  WITH CHECK (true);

-- 12. FONCTION RPC SÉCURISÉE: scan_ticket
-- - Exige un utilisateur authentifié (contrôleur, organisateur ou admin)
-- - Verrouille la ligne avec FOR UPDATE pour éliminer les race conditions
-- - Enregistre automatiquement le scan_log
-- - Révocation totale du rôle public/anon
CREATE OR REPLACE FUNCTION public.scan_ticket(
  p_token TEXT,
  p_agent_name TEXT DEFAULT 'Agent Contrôle'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_caller_role TEXT;
  v_ticket RECORD;
  v_category RECORD;
  v_event RECORD;
  v_is_authorized_agent BOOLEAN := false;
  v_now TIMESTAMPTZ := now();
  v_clean_token TEXT;
BEGIN
  -- 1. Exiger un utilisateur connecté
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object(
      'status', 'unauthorized',
      'code', 'AUTH_REQUIRED',
      'message', 'Authentification requise pour scanner les billets.'
    );
  END IF;

  -- 2. Nettoyer et extraire le jeton
  v_clean_token := trim(p_token);

  -- Si c'est un payload JSON, extraire l'ID du billet
  IF v_clean_token LIKE '{%}' THEN
    BEGIN
      v_clean_token := (v_clean_token::jsonb)->>'ticketId';
    EXCEPTION WHEN OTHERS THEN
      -- Conserver v_clean_token tel quel
    END;
  END IF;

  -- 3. Verrouillage du billet anti-collision (SELECT ... FOR UPDATE)
  SELECT * INTO v_ticket
  FROM public.tickets
  WHERE qr_code_value = v_clean_token 
     OR ticket_number = v_clean_token 
     OR id::TEXT = v_clean_token
  FOR UPDATE;

  -- Billet introuvable
  IF NOT FOUND THEN
    INSERT INTO public.scan_logs (
      event_id, agent_id, agent_name, qr_code_value, result, message, scanned_at
    ) VALUES (
      COALESCE((SELECT id FROM public.events LIMIT 1), gen_random_uuid()),
      v_caller_id,
      p_agent_name,
      p_token,
      'INVALID',
      'Billet introuvable dans la base officielle TK PRO CI',
      v_now
    );

    RETURN jsonb_build_object(
      'status', 'invalid',
      'code', 'NOT_FOUND',
      'token', p_token,
      'message', 'Billet introuvable dans la base officielle TK PRO CI'
    );
  END IF;

  -- 4. Vérifier les autorisations de l'agent sur cet événement
  SELECT * INTO v_event FROM public.events WHERE id = v_ticket.event_id;
  SELECT * INTO v_category FROM public.ticket_categories WHERE id = v_ticket.category_id;
  SELECT role INTO v_caller_role FROM public.profiles WHERE id = v_caller_id;

  IF v_caller_role = 'admin' OR v_event.organizer_id = v_caller_id THEN
    v_is_authorized_agent := true;
  ELSE
    SELECT EXISTS(
      SELECT 1 FROM public.event_agents 
      WHERE event_id = v_ticket.event_id AND agent_id = v_caller_id
    ) INTO v_is_authorized_agent;
    
    -- Par défaut, tout compte avec le rôle 'scanner_agent' ou 'organizer' est accepté
    IF v_caller_role IN ('scanner_agent', 'organizer') THEN
      v_is_authorized_agent := true;
    END IF;
  END IF;

  IF NOT v_is_authorized_agent THEN
    RETURN jsonb_build_object(
      'status', 'unauthorized',
      'code', 'EVENT_FORBIDDEN',
      'token', v_ticket.ticket_number,
      'message', 'Vous n''êtes pas assigné au contrôle de cet événement.'
    );
  END IF;

  -- 5. Vérifier si déjà utilisé
  IF v_ticket.status = 'used' THEN
    INSERT INTO public.scan_logs (
      ticket_id, event_id, agent_id, agent_name, qr_code_value, result, message, client_name, category_name, scanned_at
    ) VALUES (
      v_ticket.id, v_ticket.event_id, v_caller_id, p_agent_name, v_ticket.qr_code_value, 'ALREADY_USED', 'Billet déjà validé précédemment', v_ticket.client_name, v_category.name, v_now
    );

    RETURN jsonb_build_object(
      'status', 'already_used',
      'code', 'ALREADY_SCANNED',
      'token', v_ticket.ticket_number,
      'name', v_ticket.client_name,
      'category', COALESCE(v_category.name, 'Standard'),
      'price_fcfa', COALESCE(v_category.price_fcfa, 0),
      'event_title', v_event.title,
      'scanned_at', v_ticket.scanned_at,
      'message', 'Billet déjà validé précédemment'
    );
  END IF;

  -- 6. Valider le billet
  UPDATE public.tickets
  SET status = 'used',
      scanned_at = v_now,
      scanned_by = v_caller_id,
      scan_count = scan_count + 1
  WHERE id = v_ticket.id;

  INSERT INTO public.scan_logs (
    ticket_id, event_id, agent_id, agent_name, qr_code_value, result, message, client_name, category_name, scanned_at
  ) VALUES (
    v_ticket.id, v_ticket.event_id, v_caller_id, p_agent_name, v_ticket.qr_code_value, 'SUCCESS', 'Entrée autorisée', v_ticket.client_name, v_category.name, v_now
  );

  RETURN jsonb_build_object(
    'status', 'authorized',
    'code', 'ACCESS_GRANTED',
    'token', v_ticket.ticket_number,
    'name', v_ticket.client_name,
    'category', COALESCE(v_category.name, 'Standard'),
    'price_fcfa', COALESCE(v_category.price_fcfa, 0),
    'event_title', v_event.title,
    'scanned_at', v_now,
    'message', 'Entrée autorisée avec succès'
  );
END;
$$;

-- Révocation de anon et octroi strict
REVOKE EXECUTE ON FUNCTION public.scan_ticket(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.scan_ticket(TEXT, TEXT) TO authenticated, service_role;

-- 13. CONFIGURATION DU STORAGE BUCKET POUR LES AFFICHES
INSERT INTO storage.buckets (id, name, public)
VALUES ('event-covers', 'event-covers', true)
ON CONFLICT (id) DO NOTHING;

-- RLS Storage
CREATE POLICY "Images des événements publiques en lecture"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'event-covers');

CREATE POLICY "Organisateurs peuvent téléverser des affiches"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'event-covers');

CREATE POLICY "Organisateurs peuvent modifier leurs affiches"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'event-covers' AND auth.uid() = owner);
