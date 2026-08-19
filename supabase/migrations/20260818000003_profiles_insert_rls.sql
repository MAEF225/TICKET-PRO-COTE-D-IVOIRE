-- Migration Supabase: Permission INSERT sur profiles pour l'utilisateur authentifié
-- Permet la création/mise à jour sécurisée du profil lors de la première connexion Google

DROP POLICY IF EXISTS "Insertion de son propre profil" ON public.profiles;
CREATE POLICY "Insertion de son propre profil" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid() OR public.is_admin());
