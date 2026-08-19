-- Migration Supabase: Robust Google OAuth & Profiles Management
-- Version: 2026.08.18 - Permet la sélection du rôle au premier login Google et sécurise RLS

-- 1. Permettre que role soit temporairement NULL lors de la première connexion Google avant sélection
ALTER TABLE public.profiles ALTER COLUMN role DROP NOT NULL;

-- 2. Trigger intelligent pour la création et mise à jour des profils sans écraser le rôle
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
  v_avatar_url TEXT;
  v_role TEXT;
BEGIN
  -- Extraction sécurisée du nom
  v_full_name := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'given_name', '') || ' ' || COALESCE(NEW.raw_user_meta_data->>'family_name', '')), ''),
    split_part(NEW.email, '@', 1),
    'Utilisateur'
  );

  -- Extraction de l'avatar Google
  v_avatar_url := COALESCE(
    NEW.raw_user_meta_data->>'avatar_url',
    NEW.raw_user_meta_data->>'picture'
  );

  -- Rôle explicitement fourni (ex: lors d'une inscription par formulaire) ou NULL (ex: premier login Google)
  v_role := NEW.raw_user_meta_data->>'role';

  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    role,
    phone,
    company_name,
    avatar_url,
    created_at,
    updated_at
  )
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    v_full_name,
    v_role,
    NEW.raw_user_meta_data->>'phone',
    NEW.raw_user_meta_data->>'company_name',
    v_avatar_url,
    now(),
    now()
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    full_name = COALESCE(public.profiles.full_name, EXCLUDED.full_name),
    avatar_url = COALESCE(public.profiles.avatar_url, EXCLUDED.avatar_url),
    role = COALESCE(public.profiles.role, EXCLUDED.role),
    updated_at = now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT OR UPDATE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. RLS stricte et étanche pour public.profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lecture profils autorisée" ON public.profiles;
CREATE POLICY "Lecture profils autorisée" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Insertion de son propre profil" ON public.profiles;
CREATE POLICY "Insertion de son propre profil" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Mise à jour de son propre profil" ON public.profiles;
CREATE POLICY "Mise à jour de son propre profil" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());
