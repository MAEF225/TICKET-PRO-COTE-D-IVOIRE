-- Migration Supabase Production pour TICKET PRO (TK PRO CI)
-- Version: 2026.08.18 - Table des Méthodes de Réception Organisateur & Reversements (Payouts)

-- 1. TABLE DES MODES DE REVERSEMENT ORGANISATEUR
CREATE TABLE IF NOT EXISTS public.organizer_payout_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('wave', 'orange_money', 'mtn_momo', 'bank_transfer')),
  account_name TEXT NOT NULL,
  account_number TEXT NOT NULL,
  bank_name TEXT,
  is_default BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payout_methods_organizer ON public.organizer_payout_methods(organizer_id);

-- 2. TABLE DES REVERSEMENTS (PAYOUTS)
CREATE TABLE IF NOT EXISTS public.payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payout_number TEXT UNIQUE NOT NULL,
  organizer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_id UUID REFERENCES public.events(id) ON DELETE SET NULL,
  gross_amount NUMERIC(12, 2) NOT NULL CHECK (gross_amount >= 0),
  platform_fee NUMERIC(12, 2) NOT NULL CHECK (platform_fee >= 0),
  net_amount NUMERIC(12, 2) NOT NULL CHECK (net_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'XOF',
  payout_method_type TEXT NOT NULL CHECK (payout_method_type IN ('wave', 'orange_money', 'mtn_momo', 'bank_transfer', 'manual')),
  destination_account TEXT NOT NULL,
  destination_holder TEXT NOT NULL,
  transaction_reference TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'eligible', 'processing', 'paid', 'failed', 'cancelled')),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  processed_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_payouts_organizer ON public.payouts(organizer_id);
CREATE INDEX IF NOT EXISTS idx_payouts_event ON public.payouts(event_id);
CREATE INDEX IF NOT EXISTS idx_payouts_status ON public.payouts(status);

-- 3. RLS SUR LES NOUVELLES TABLES
ALTER TABLE public.organizer_payout_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payouts ENABLE ROW LEVEL SECURITY;

-- Policies organizer_payout_methods
DROP POLICY IF EXISTS "Organisateur gère ses modes de reversement" ON public.organizer_payout_methods;
CREATE POLICY "Organisateur gère ses modes de reversement" ON public.organizer_payout_methods
  FOR ALL TO authenticated
  USING (organizer_id = auth.uid() OR public.is_admin())
  WITH CHECK (organizer_id = auth.uid() OR public.is_admin());

-- Policies payouts (Lecture par l'organisateur, modifications réservées aux administrateurs ou triggers)
DROP POLICY IF EXISTS "Organisateur consulte ses reversements" ON public.payouts;
CREATE POLICY "Organisateur consulte ses reversements" ON public.payouts
  FOR SELECT TO authenticated
  USING (organizer_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Seul administrateur peut modifier ou insérer des reversements" ON public.payouts;
CREATE POLICY "Seul administrateur peut modifier ou insérer des reversements" ON public.payouts
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 4. FONCTION SECURISEE RPC POUR CALCULER LE BILAN FINANCIER D'UN ORGANISATEUR
CREATE OR REPLACE FUNCTION public.get_organizer_financial_overview(p_organizer_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller UUID := auth.uid();
  v_is_admin BOOLEAN := false;
  v_gross NUMERIC := 0;
  v_fee NUMERIC := 0;
  v_net NUMERIC := 0;
  v_paid NUMERIC := 0;
  v_pending NUMERIC := 0;
  v_available NUMERIC := 0;
  v_res JSONB;
BEGIN
  -- Vérification des droits (organisateur lui-même ou admin)
  SELECT public.is_admin() INTO v_is_admin;
  IF v_caller IS NULL OR (v_caller != p_organizer_id AND NOT v_is_admin) THEN
    RAISE EXCEPTION 'Non autorisé à consulter ces données financières.';
  END IF;

  -- 1. Calcul des ventes brutes et commissions sur les commandes confirmées ('paid')
  SELECT
    COALESCE(SUM(o.gross_amount), 0),
    COALESCE(SUM(o.platform_fee), 0),
    COALESCE(SUM(o.net_amount), 0)
  INTO v_gross, v_fee, v_net
  FROM public.orders o
  JOIN public.events e ON o.event_id = e.id
  WHERE e.organizer_id = p_organizer_id
    AND o.status = 'paid';

  -- 2. Calcul des montants déjà reversés
  SELECT COALESCE(SUM(net_amount), 0)
  INTO v_paid
  FROM public.payouts
  WHERE organizer_id = p_organizer_id
    AND status = 'paid';

  -- 3. Calcul des montants en attente de reversement
  SELECT COALESCE(SUM(net_amount), 0)
  INTO v_pending
  FROM public.payouts
  WHERE organizer_id = p_organizer_id
    AND status IN ('pending', 'eligible', 'processing');

  v_available := GREATEST(0, v_net - v_paid - v_pending);

  v_res := jsonb_build_object(
    'gross_revenue', v_gross,
    'platform_fee', v_fee,
    'net_revenue', v_net,
    'total_paid', v_paid,
    'total_pending', v_pending,
    'available_balance', v_available,
    'currency', 'XOF'
  );

  RETURN v_res;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_organizer_financial_overview(UUID) TO authenticated;
