import { describe, it, expect, beforeEach } from 'vitest';
import { UserRole } from './types';
import { createSafeStorage } from './services/supabase';
import { mockEvents, mockOrganizer, mockTickets } from './data/mockData';

// Role normalization logic tested
export const normalizeRole = (role?: string | null): UserRole => {
  if (!role) return 'organizer';
  const clean = role.toLowerCase().trim();
  if (clean === 'scanner_agent' || clean === 'agent' || clean === 'scanner' || clean === 'controleur') {
    return 'scanner_agent';
  }
  if (clean === 'admin' || clean === 'superadmin') {
    return 'admin';
  }
  return 'organizer';
};

// ---------------- SIMULATION MOCK AUTH & RLS SUPABASE ----------------
export interface MockAuthUser {
  id: string; // UUID unique auth.users
  email: string;
  user_metadata: {
    full_name?: string;
    role?: string;
    company_name?: string;
    phone?: string;
    avatar_url?: string;
  };
  created_at: string;
}

export interface MockProfile {
  id: string; // references auth.users(id)
  email: string;
  full_name: string;
  role: string;
  phone?: string;
  company_name?: string;
  avatar_url?: string;
  created_at: string;
  updated_at: string;
}

export class MockSupabaseServer {
  public authUsers = new Map<string, MockAuthUser>(); // indexed by id (UUID)
  public emailIndex = new Map<string, string>(); // email -> UUID
  public passwords = new Map<string, string>(); // UUID -> password hash
  public profiles = new Map<string, MockProfile>(); // indexed by UUID
  public currentSession: { user: MockAuthUser; token: string } | null = null;

  private generateUUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  // Simule le trigger PostgreSQL `on_auth_user_created` -> `handle_new_user()`
  private triggerHandleNewUser(authUser: MockAuthUser) {
    const existing = this.profiles.get(authUser.id);
    const fullName =
      authUser.user_metadata?.full_name ||
      authUser.email.split('@')[0] ||
      'Utilisateur';
    const role = authUser.user_metadata?.role || 'organizer';

    const profile: MockProfile = {
      id: authUser.id,
      email: authUser.email,
      full_name: existing?.full_name || fullName,
      role: existing?.role || role,
      phone: authUser.user_metadata?.phone || existing?.phone,
      company_name: authUser.user_metadata?.company_name || existing?.company_name,
      avatar_url: authUser.user_metadata?.avatar_url || existing?.avatar_url,
      created_at: existing?.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    this.profiles.set(authUser.id, profile);
  }

  /**
   * Simule `supabase.auth.signUp({ email, password, options: { data } })`
   */
  async signUp(params: {
    email: string;
    password: string;
    options?: { data?: Record<string, any> };
  }): Promise<{ user: MockAuthUser | null; session: any | null; error: { message: string } | null }> {
    const cleanEmail = params.email.trim().toLowerCase();

    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      return { user: null, session: null, error: { message: 'Adresse email invalide' } };
    }

    if (!params.password || params.password.length < 6) {
      return { user: null, session: null, error: { message: 'Le mot de passe doit comporter au moins 6 caractères.' } };
    }

    if (this.emailIndex.has(cleanEmail)) {
      return {
        user: null,
        session: null,
        error: { message: 'User already registered' },
      };
    }

    const uuid = this.generateUUID();
    const newUser: MockAuthUser = {
      id: uuid,
      email: cleanEmail,
      user_metadata: params.options?.data || {},
      created_at: new Date().toISOString(),
    };

    this.authUsers.set(uuid, newUser);
    this.emailIndex.set(cleanEmail, uuid);
    this.passwords.set(uuid, params.password);

    // Exécution automatique du trigger PostgreSQL
    this.triggerHandleNewUser(newUser);

    const session = {
      user: newUser,
      token: `jwt-token-${uuid}`,
    };
    this.currentSession = session;

    return { user: newUser, session, error: null };
  }

  /**
   * Simule `supabase.auth.signInWithPassword({ email, password })`
   */
  async signInWithPassword(params: {
    email: string;
    password: string;
  }): Promise<{ user: MockAuthUser | null; session: any | null; error: { message: string } | null }> {
    const cleanEmail = params.email.trim().toLowerCase();
    const uuid = this.emailIndex.get(cleanEmail);

    if (!uuid || !this.authUsers.has(uuid)) {
      return { user: null, session: null, error: { message: 'Invalid login credentials' } };
    }

    const storedPass = this.passwords.get(uuid);
    if (storedPass !== params.password) {
      return { user: null, session: null, error: { message: 'Invalid login credentials' } };
    }

    const user = this.authUsers.get(uuid)!;
    const session = { user, token: `jwt-token-${uuid}` };
    this.currentSession = session;

    return { user, session, error: null };
  }

  /**
   * Simule `supabase.auth.signOut()`
   */
  async signOut(): Promise<{ error: null }> {
    this.currentSession = null;
    return { error: null };
  }

  /**
   * Simule `supabase.auth.getSession()`
   */
  async getSession(): Promise<{ data: { session: typeof this.currentSession } }> {
    return { data: { session: this.currentSession } };
  }

  // ---------------- SIMULATION RLS SUR public.profiles ----------------

  /**
   * Simule une requête SELECT sur `public.profiles` avec application de RLS
   * Policy : `id = auth.uid() OR public.is_admin()`
   */
  queryProfileSelect(targetProfileId: string): { data: MockProfile | null; error: { message: string } | null } {
    const callerUid = this.currentSession?.user?.id;

    if (!callerUid) {
      // Non authentifié -> RLS bloque
      return { data: null, error: { message: 'JWT not present or expired' } };
    }

    const callerProfile = this.profiles.get(callerUid);
    const isAdmin = callerProfile?.role === 'admin';

    // RLS Policy Check
    if (targetProfileId === callerUid || isAdmin) {
      const prof = this.profiles.get(targetProfileId) || null;
      return { data: prof, error: null };
    }

    // Bloqué par RLS : 0 ligne retournée (maybeSingle renvoie null sans erreur)
    return { data: null, error: null };
  }

  /**
   * Simule une requête UPDATE sur `public.profiles` avec application de RLS
   * Policy : `USING (id = auth.uid() OR public.is_admin()) WITH CHECK (id = auth.uid() OR public.is_admin())`
   */
  queryProfileUpdate(
    targetProfileId: string,
    updates: Partial<MockProfile>
  ): { affectedRows: number; error: { message: string } | null } {
    const callerUid = this.currentSession?.user?.id;

    if (!callerUid) {
      return { affectedRows: 0, error: { message: 'JWT not present' } };
    }

    const callerProfile = this.profiles.get(callerUid);
    const isAdmin = callerProfile?.role === 'admin';

    if (targetProfileId === callerUid || isAdmin) {
      const existing = this.profiles.get(targetProfileId);
      if (!existing) return { affectedRows: 0, error: null };

      this.profiles.set(targetProfileId, {
        ...existing,
        ...updates,
        id: targetProfileId, // Empêche le détournement de clé primaire
        updated_at: new Date().toISOString(),
      });
      return { affectedRows: 1, error: null };
    }

    // RLS bloque : 0 ligne affectée
    return { affectedRows: 0, error: null };
  }
}

// ---------------- SUITE DE TESTS COMPLÈTE ----------------

describe('Auth Role Normalization & UI Helper Tests', () => {
  it('should normalize organizer variations', () => {
    expect(normalizeRole('organizer')).toBe('organizer');
    expect(normalizeRole('ORGANISATEUR')).toBe('organizer');
    expect(normalizeRole('Organizer')).toBe('organizer');
    expect(normalizeRole('')).toBe('organizer');
    expect(normalizeRole(null)).toBe('organizer');
  });

  it('should normalize scanner agent variations', () => {
    expect(normalizeRole('scanner_agent')).toBe('scanner_agent');
    expect(normalizeRole('AGENT')).toBe('scanner_agent');
    expect(normalizeRole('scanner')).toBe('scanner_agent');
    expect(normalizeRole('controleur')).toBe('scanner_agent');
  });

  it('should normalize admin variations', () => {
    expect(normalizeRole('admin')).toBe('admin');
    expect(normalizeRole('ADMIN')).toBe('admin');
    expect(normalizeRole('superadmin')).toBe('admin');
  });

  it('should resolve correct target tab based on role', () => {
    const getTargetTab = (role: UserRole) => (role === 'scanner_agent' ? 'scanner' : 'dashboard');
    expect(getTargetTab('organizer')).toBe('dashboard');
    expect(getTargetTab('admin')).toBe('dashboard');
    expect(getTargetTab('scanner_agent')).toBe('scanner');
  });

  it('should provide resilient fallback storage for Safari Private Browsing', () => {
    const storage = createSafeStorage();
    storage.setItem('test_key', 'test_value');
    expect(storage.getItem('test_key')).toBe('test_value');
    storage.removeItem('test_key');
    expect(storage.getItem('test_key')).toBeNull();
  });

  it('should validate demo organizer and test tickets integrity', () => {
    expect(mockOrganizer.email).toBe('organisateur.test@tkpro.ci');
    expect(mockEvents.length).toBeGreaterThan(0);
    expect(mockEvents[0].title).toContain('[TEST]');
    expect(mockTickets.length).toBeGreaterThan(0);
    expect(mockTickets[0].qrCodeValue).toBeTruthy();
  });
});

describe('Supabase Auth Multi-User, Identity, Profile & RLS Specifications', () => {
  let server: MockSupabaseServer;

  beforeEach(() => {
    server = new MockSupabaseServer();
  });

  // TEST 1 : Deux utilisateurs différents peuvent être créés
  it('TEST 1: Deux utilisateurs différents peuvent être créés avec succès', async () => {
    const resA = await server.signUp({
      email: 'utilisateurA@test.com',
      password: 'Test1234!',
      options: { data: { full_name: 'Utilisateur A', company_name: 'Structure A' } },
    });

    const resB = await server.signUp({
      email: 'utilisateurB@test.com',
      password: 'Test1234!',
      options: { data: { full_name: 'Utilisateur B', company_name: 'Structure B' } },
    });

    expect(resA.error).toBeNull();
    expect(resA.user).toBeDefined();
    expect(resA.user?.email).toBe('utilisateura@test.com');

    expect(resB.error).toBeNull();
    expect(resB.user).toBeDefined();
    expect(resB.user?.email).toBe('utilisateurb@test.com');
  });

  // TEST 2 : Les deux utilisateurs possèdent deux UUID différents
  it('TEST 2: Les deux utilisateurs possèdent deux UUIDs strictement distincts et valides', async () => {
    const resA = await server.signUp({
      email: 'utilisateurA@test.com',
      password: 'Test1234!',
    });

    const resB = await server.signUp({
      email: 'utilisateurB@test.com',
      password: 'Test1234!',
    });

    const resC = await server.signUp({
      email: 'utilisateurC@test.com',
      password: 'Test1234!',
    });

    const uuidA = resA.user!.id;
    const uuidB = resB.user!.id;
    const uuidC = resC.user!.id;

    // UUIDs non vides
    expect(uuidA).toBeTruthy();
    expect(uuidB).toBeTruthy();
    expect(uuidC).toBeTruthy();

    // Tous strictement différents
    expect(uuidA).not.toBe(uuidB);
    expect(uuidB).not.toBe(uuidC);
    expect(uuidA).not.toBe(uuidC);

    // Format UUID standard
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    expect(uuidA).toMatch(uuidRegex);
    expect(uuidB).toMatch(uuidRegex);
    expect(uuidC).toMatch(uuidRegex);
  });

  // TEST 3 : Chaque utilisateur possède son propre profil lié à son UUID
  it('TEST 3: Chaque utilisateur possède son propre profil automatiquement créé via le trigger avec profiles.id = auth.users.id', async () => {
    const resA = await server.signUp({
      email: 'utilisateurA@test.com',
      password: 'Test1234!',
      options: { data: { full_name: 'Alice Traoré', company_name: 'Alice Prod' } },
    });

    const resB = await server.signUp({
      email: 'utilisateurB@test.com',
      password: 'Test1234!',
      options: { data: { full_name: 'Bob Kouassi', company_name: 'Bob Events' } },
    });

    const profA = server.profiles.get(resA.user!.id);
    const profB = server.profiles.get(resB.user!.id);

    expect(profA).toBeDefined();
    expect(profA?.id).toBe(resA.user!.id);
    expect(profA?.email).toBe('utilisateura@test.com');
    expect(profA?.full_name).toBe('Alice Traoré');
    expect(profA?.company_name).toBe('Alice Prod');

    expect(profB).toBeDefined();
    expect(profB?.id).toBe(resB.user!.id);
    expect(profB?.email).toBe('utilisateurb@test.com');
    expect(profB?.full_name).toBe('Bob Kouassi');
    expect(profB?.company_name).toBe('Bob Events');

    // Les données ne sont jamais mélangées
    expect(profA?.id).not.toBe(profB?.id);
    expect(profA?.full_name).not.toBe(profB?.full_name);
  });

  // TEST 4 : Le profil A ne peut pas être récupéré/modifié par B via les policies RLS
  it('TEST 4: RLS empêche l utilisateur B de lire ou modifier le profil de l utilisateur A', async () => {
    // Inscription A
    const resA = await server.signUp({
      email: 'utilisateurA@test.com',
      password: 'Test1234!',
      options: { data: { full_name: 'Alice Privée' } },
    });
    const uuidA = resA.user!.id;

    // Déconnexion
    await server.signOut();

    // Inscription & Connexion B
    const resB = await server.signUp({
      email: 'utilisateurB@test.com',
      password: 'Test1234!',
      options: { data: { full_name: 'Bob Espion' } },
    });
    const uuidB = resB.user!.id;

    // Tentative 1 : B essaie de lire son propre profil (autorisé)
    const readB = server.queryProfileSelect(uuidB);
    expect(readB.data).toBeDefined();
    expect(readB.data?.full_name).toBe('Bob Espion');

    // Tentative 2 : B essaie de lire le profil de A en connaissant son UUID (bloqué par RLS id = auth.uid())
    const readAByB = server.queryProfileSelect(uuidA);
    expect(readAByB.data).toBeNull(); // RLS masque les données

    // Tentative 3 : B essaie de modifier le nom de A (bloqué par RLS)
    const updateAByB = server.queryProfileUpdate(uuidA, { full_name: 'Piraté par B' });
    expect(updateAByB.affectedRows).toBe(0);

    // Vérifier que le profil de A est resté intact
    expect(server.profiles.get(uuidA)?.full_name).toBe('Alice Privée');
  });

  // TEST 5 : Après signOut(), la session est bien supprimée
  it('TEST 5: Après signOut(), la session est immédiatement purgée et aucun utilisateur n est connecté', async () => {
    await server.signUp({
      email: 'utilisateurA@test.com',
      password: 'Test1234!',
    });

    // Session active
    const sessionBefore = await server.getSession();
    expect(sessionBefore.data.session).not.toBeNull();
    expect(sessionBefore.data.session?.user.email).toBe('utilisateura@test.com');

    // Déconnexion
    await server.signOut();

    // Session détruite
    const sessionAfter = await server.getSession();
    expect(sessionAfter.data.session).toBeNull();

    // Toute tentative de lecture RLS est bloquée
    const unauthRead = server.queryProfileSelect('any-uuid');
    expect(unauthRead.error?.message).toContain('JWT not present');
  });

  // TEST 6 : Après reconnexion, le bon utilisateur est restauré
  it('TEST 6: Scénario complet multi-comptes : Inscription A -> Déconnexion -> Inscription B -> Reconnexion A -> Reconnexion B', async () => {
    // 1. Créer A
    const regA = await server.signUp({
      email: 'utilisateurA@test.com',
      password: 'Test1234!',
      options: { data: { full_name: 'Compte A' } },
    });
    const uuidA = regA.user!.id;

    // 2. Déconnexion
    await server.signOut();

    // 3. Créer B
    const regB = await server.signUp({
      email: 'utilisateurB@test.com',
      password: 'Test1234!',
      options: { data: { full_name: 'Compte B' } },
    });
    const uuidB = regB.user!.id;

    // 4. Déconnexion
    await server.signOut();

    // 5. Reconnexion avec A
    const loginA = await server.signInWithPassword({
      email: 'utilisateurA@test.com',
      password: 'Test1234!',
    });
    expect(loginA.user?.id).toBe(uuidA);
    expect(loginA.user?.email).toBe('utilisateura@test.com');

    // Lecture du profil A
    const profileA = server.queryProfileSelect(uuidA);
    expect(profileA.data?.id).toBe(uuidA);
    expect(profileA.data?.full_name).toBe('Compte A');

    // 6. Déconnexion de A
    await server.signOut();

    // 7. Reconnexion avec B
    const loginB = await server.signInWithPassword({
      email: 'utilisateurB@test.com',
      password: 'Test1234!',
    });
    expect(loginB.user?.id).toBe(uuidB);
    expect(loginB.user?.email).toBe('utilisateurb@test.com');

    // Lecture du profil B
    const profileB = server.queryProfileSelect(uuidB);
    expect(profileB.data?.id).toBe(uuidB);
    expect(profileB.data?.full_name).toBe('Compte B');
  });

  // TEST 7 : Un utilisateur existant ne peut pas être créé une deuxième fois avec exactement le même email
  it('TEST 7: Empêche la création d un compte en doublon avec le même email', async () => {
    const res1 = await server.signUp({
      email: 'unique@test.com',
      password: 'Test1234!',
    });
    expect(res1.error).toBeNull();

    // Deuxième tentative avec le même email
    const res2 = await server.signUp({
      email: 'unique@test.com',
      password: 'AutrePassword!',
    });
    expect(res2.user).toBeNull();
    expect(res2.error).toBeDefined();
    expect(res2.error?.message).toContain('User already registered');
  });

  // TEST 8 : Une erreur d'inscription est affichée proprement à l'utilisateur
  it('TEST 8: Rejette proprement les mots de passe trop courts ou emails invalides', async () => {
    const shortPassRes = await server.signUp({
      email: 'test@valid.com',
      password: '123',
    });
    expect(shortPassRes.user).toBeNull();
    expect(shortPassRes.error?.message).toContain('au moins 6 caractères');

    const badEmailRes = await server.signUp({
      email: 'invalid-email-address',
      password: 'ValidPassword123!',
    });
    expect(badEmailRes.user).toBeNull();
    expect(badEmailRes.error?.message).toContain('Adresse email invalide');
  });
});
