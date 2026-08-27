import React, { useState, useEffect, useCallback } from 'react';
import { ActiveTab, Event, Organizer, ScanLog, Ticket, UserRole } from './types';
import { storage } from './services/storage';
import { Navbar } from './components/Navbar';
import { BottomNav } from './components/BottomNav';
import { LoginView } from './views/LoginView';
import { DashboardView } from './views/DashboardView';
import { CreateEventView } from './views/CreateEventView';
import { MyEventsView } from './views/MyEventsView';
import { GenerateTicketView } from './views/GenerateTicketView';
import { ScannerView } from './views/ScannerView';
import { HistoryView } from './views/HistoryView';
import { ProfileView } from './views/ProfileView';
import { RevenueView } from './views/RevenueView';
import { SupabaseModal } from './components/SupabaseModal';
import { RoleSelectionModal } from './components/RoleSelectionModal';
import { getSupabaseClient } from './services/supabase';
import { offlineQueue } from './services/offlineQueue';
import { Ticket as TicketIcon, Loader2 } from 'lucide-react';

// Helper to normalize roles from any case or synonym
const normalizeRole = (role?: string | null): UserRole => {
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

const VALID_TABS: ActiveTab[] = [
  'dashboard',
  'my-events',
  'create-event',
  'generate-ticket',
  'scanner',
  'history',
  'profile',
  'revenue',
  'login',
];

const getInitialTabFromHash = (): ActiveTab => {
  if (typeof window === 'undefined') return 'dashboard';
  const rawHash = window.location.hash;
  // If hash contains OAuth token params, wait for auth handler
  if (rawHash.includes('access_token') || window.location.search.includes('code=')) {
    return 'dashboard';
  }
  const clean = rawHash.replace(/^#\/?/, '').split('?')[0];
  if (VALID_TABS.includes(clean as ActiveTab)) {
    return clean as ActiveTab;
  }
  return 'dashboard';
};

export default function App() {
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [activeTab, setActiveTabState] = useState<ActiveTab>(getInitialTabFromHash);
  const [organizer, setOrganizer] = useState<Organizer>(() => storage.getOrganizer());
  const [events, setEvents] = useState<Event[]>(() => storage.getEvents());
  const [tickets, setTickets] = useState<Ticket[]>(() => storage.getTickets());
  const [scanLogs, setScanLogs] = useState<ScanLog[]>(() => storage.getScanLogs());

  // Role selection modal for first-time Google sign-in
  const [needsRoleSelection, setNeedsRoleSelection] = useState<boolean>(false);
  const [pendingAuthUser, setPendingAuthUser] = useState<any | null>(null);

  // Selection states
  const [selectedEventForTicket, setSelectedEventForTicket] = useState<string | undefined>();
  const [selectedEventForScan, setSelectedEventForScan] = useState<string | undefined>();

  // Modals & Network sync state
  const [isSupabaseModalOpen, setIsSupabaseModalOpen] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  const supabase = getSupabaseClient();

  // Navigation with browser history & hash synchronization (Safari iPhone compatible)
  const setActiveTab = useCallback((tab: ActiveTab, replace = false) => {
    setActiveTabState(tab);
    if (typeof window !== 'undefined') {
      const targetHash = `#${tab}`;
      if (window.location.hash !== targetHash) {
        try {
          if (replace) {
            window.history.replaceState(null, '', targetHash);
          } else {
            window.history.pushState(null, '', targetHash);
          }
        } catch (_e) {
          window.location.hash = targetHash;
        }
      }
    }
  }, []);

  // Listen to Safari / Browser history changes (Swipe back, Back/Forward buttons, hash change)
  useEffect(() => {
    const handleLocationChange = () => {
      if (typeof window === 'undefined') return;
      const rawHash = window.location.hash;
      // Do not interrupt OAuth flow parameters
      if (rawHash.includes('access_token') || window.location.search.includes('code=')) {
        return;
      }
      const clean = rawHash.replace(/^#\/?/, '').split('?')[0];
      if (VALID_TABS.includes(clean as ActiveTab)) {
        setActiveTabState(clean as ActiveTab);
      } else if (!clean) {
        const defaultTab = organizer.role === 'scanner_agent' ? 'scanner' : 'dashboard';
        setActiveTabState(defaultTab);
      }
    };

    window.addEventListener('hashchange', handleLocationChange);
    window.addEventListener('popstate', handleLocationChange);
    return () => {
      window.removeEventListener('hashchange', handleLocationChange);
      window.removeEventListener('popstate', handleLocationChange);
    };
  }, [organizer.role]);

  // Load and synchronize user profile from Supabase with automatic role detection & routing
  const syncUserProfileAndRoute = useCallback(async (user: any, forceRoute = true) => {
    if (!user) return;

    console.log('[AUTH_SESSION] Session détectée pour:', user.email || user.id);

    // Check if user requested a specific hash prior to login
    const currentHashTab = getInitialTabFromHash();
    const hasSpecificHash = currentHashTab !== 'dashboard' && currentHashTab !== 'login';

    if (!supabase) {
      // Fallback local mode
      const org = storage.getOrganizer();
      const normalized = normalizeRole(org.role);
      org.role = normalized;
      setOrganizer(org);
      setIsLoggedIn(true);
      const targetTab: ActiveTab = hasSpecificHash
        ? currentHashTab
        : normalized === 'scanner_agent'
        ? 'scanner'
        : 'dashboard';
      console.log('[AUTH_ROLE] Role local:', normalized);
      if (forceRoute) {
        setActiveTab(targetTab, true);
        console.log('[AUTH_REDIRECT] Destination:', `/${targetTab}`);
      }
      return;
    }

    try {
      console.log('[AUTH_PROFILE] Recherche du profil pour userId:', user.id);
      // 1. Fetch profile from Supabase profiles table
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') {
        console.warn('[AUTH_PROFILE] Notice profil lookup:', error.message);
      }

      if (profile && profile.role) {
        const validatedRole = normalizeRole(profile.role);
        console.log('[AUTH_PROFILE] Profil existant récupéré avec succès:', { id: profile.id, email: profile.email, full_name: profile.full_name });
        console.log('[AUTH_ROLE] Role:', validatedRole);

        // User already has a profile and chosen role in database
        const org: Organizer = {
          id: profile.id,
          name: profile.full_name || user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split('@')[0] || 'Organisateur',
          email: profile.email || user.email || '',
          companyName: profile.company_name || (validatedRole === 'organizer' ? 'Mon Organisation' : 'Contrôle Accès'),
          phone: profile.phone || user.user_metadata?.phone || '',
          avatarUrl: profile.avatar_url || user.user_metadata?.avatar_url || user.user_metadata?.picture,
          role: validatedRole,
        };

        setOrganizer(org);
        storage.saveOrganizer(org);
        setIsLoggedIn(true);
        storage.setLoggedIn(true);
        setNeedsRoleSelection(false);

        const targetTab: ActiveTab = hasSpecificHash
          ? currentHashTab
          : validatedRole === 'scanner_agent'
          ? 'scanner'
          : 'dashboard';
        setActiveTab(targetTab, true);
        console.log('[AUTH_REDIRECT] Destination confirmée:', `/${targetTab}`);
      } else {
        // First Google OAuth login or missing profile -> auto-create profile and route to dashboard
        console.log('[AUTH_PROFILE] Nouveau compte détecté: initialisation du profil et synchronisation...');
        const autoRole: UserRole = normalizeRole(user.user_metadata?.role || 'organizer');
        const autoName =
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          (user.user_metadata?.given_name && user.user_metadata?.family_name ? `${user.user_metadata.given_name} ${user.user_metadata.family_name}` : '') ||
          user.email?.split('@')[0] ||
          'Organisateur';
        const autoPhone = user.user_metadata?.phone || '';
        const autoCompany = user.user_metadata?.company_name || (autoRole === 'organizer' ? 'Mon Organisation' : 'Contrôle Accès');
        const autoAvatar = user.user_metadata?.avatar_url || user.user_metadata?.picture;

        // Auto-save in local storage immediately to ensure instant UI responsiveness
        const org: Organizer = {
          id: user.id,
          name: autoName,
          email: user.email || '',
          companyName: autoCompany,
          phone: autoPhone,
          role: autoRole,
          avatarUrl: autoAvatar,
        };

        setOrganizer(org);
        storage.saveOrganizer(org);
        setIsLoggedIn(true);
        storage.setLoggedIn(true);

        const targetTab: ActiveTab = hasSpecificHash
          ? currentHashTab
          : autoRole === 'scanner_agent'
          ? 'scanner'
          : 'dashboard';
        setActiveTab(targetTab, true);
        console.log('[AUTH_REDIRECT] Destination définie:', `/${targetTab}`);

        // Async upsert to public.profiles table in Supabase
        try {
          const { error: upsertErr } = await supabase.from('profiles').upsert({
            id: user.id,
            email: user.email || null,
            full_name: autoName,
            phone: autoPhone || null,
            role: autoRole,
            company_name: autoCompany,
            avatar_url: autoAvatar || null,
            created_at: new Date().toISOString(),
          }, { onConflict: 'id' });

          if (upsertErr) {
            console.warn('[AUTH_PROFILE] Notice upsert profil Supabase (RLS/schema):', upsertErr.message);
          } else {
            console.log('[AUTH_PROFILE] Profil synchronisé avec succès dans public.profiles');
          }
        } catch (upsertEx) {
          console.warn('[AUTH_PROFILE] Exception upsert profil:', upsertEx);
        }

        setPendingAuthUser(null);
        setNeedsRoleSelection(false);
      }
    } catch (err) {
      console.error('[AUTH_PROFILE] Exception lors de la synchronisation du profil:', err);
      // Fallback sécurisé : autoriser l'accès au Dashboard
      const fallbackOrg: Organizer = {
        id: user.id,
        name: user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split('@')[0] || 'Organisateur',
        email: user.email || '',
        companyName: 'Mon Organisation',
        phone: '',
        role: 'organizer',
        avatarUrl: user.user_metadata?.avatar_url || user.user_metadata?.picture,
      };
      setOrganizer(fallbackOrg);
      storage.saveOrganizer(fallbackOrg);
      setIsLoggedIn(true);
      storage.setLoggedIn(true);
      setActiveTab('dashboard', true);
      console.log('[AUTH_REDIRECT] Destination (fallback exception): /dashboard');
    }
  }, [supabase, setActiveTab]);

  // Auth session initialization & listener
  useEffect(() => {
    let isMounted = true;
    let authTimeoutId: ReturnType<typeof setTimeout> | null = null;

    const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
    const oauthCode = urlParams.get('code');
    const oauthError = urlParams.get('error') || urlParams.get('error_description');
    const hasOAuthParams = Boolean(
      oauthCode ||
      (typeof window !== 'undefined' && (
        window.location.hash.includes('access_token') ||
        window.location.hash.includes('refresh_token') ||
        window.location.hash.includes('error')
      ))
    );

    if (hasOAuthParams) {
      console.log('[AUTH DEBUG] Paramètres OAuth détectés dans l\'URL:', {
        url: typeof window !== 'undefined' ? window.location.href : '',
        codePresent: Boolean(oauthCode),
        errorPresent: Boolean(oauthError),
      });
      setIsAuthLoading(true);
    }

    const cleanOAuthUrl = () => {
      if (typeof window === 'undefined') return;
      const urlHasOAuth =
        window.location.search.includes('code=') ||
        window.location.hash.includes('access_token') ||
        window.location.hash.includes('refresh_token') ||
        window.location.search.includes('error=');
      if (urlHasOAuth) {
        try {
          const currentTab = getInitialTabFromHash();
          window.history.replaceState(null, '', `${window.location.pathname}#${currentTab}`);
          console.log('[AUTH DEBUG] URL nettoyée des paramètres OAuth vers:', `${window.location.pathname}#${currentTab}`);
        } catch (_e) {}
      }
    };

    const initAuth = async () => {
      if (supabase) {
        // Source unique de vérité : onAuthStateChange gère automatiquement le PKCE de Supabase
        const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
          if (!isMounted) return;
          console.log('[AUTH DEBUG] onAuthStateChange reçu:', {
            event,
            sessionPresent: Boolean(session?.user),
            userEmail: session?.user?.email,
          });

          if (
            (event === 'SIGNED_IN' ||
              event === 'INITIAL_SESSION' ||
              event === 'USER_UPDATED' ||
              event === 'TOKEN_REFRESHED') &&
            session?.user
          ) {
            if (authTimeoutId) {
              clearTimeout(authTimeoutId);
              authTimeoutId = null;
            }
            console.log('[AUTH DEBUG] Session active confirmée:', session.user.email);
            await syncUserProfileAndRoute(session.user, true);
            if (isMounted) {
              setIsAuthLoading(false);
              cleanOAuthUrl();
            }
          } else if (event === 'INITIAL_SESSION' && !session?.user) {
            // Pendant le retour avec ?code=, Supabase résout d'abord INITIAL_SESSION avec null avant de finaliser PKCE (SIGNED_IN)
            if (!hasOAuthParams) {
              if (isMounted) {
                setIsLoggedIn(false);
                storage.setLoggedIn(false);
                setIsAuthLoading(false);
              }
            } else {
              console.log('[AUTH DEBUG] INITIAL_SESSION null pendant callback OAuth. Maintien du chargement pour résolution PKCE...');
            }
          } else if (event === 'SIGNED_OUT') {
            console.log('[AUTH DEBUG] SIGNED_OUT reçu.');
            setIsLoggedIn(false);
            storage.setLoggedIn(false);
            storage.clearOrganizer();
            setOrganizer(storage.getOrganizer());
            setActiveTab('login', true);
            setNeedsRoleSelection(false);
            setPendingAuthUser(null);
            setIsAuthLoading(false);
          }
        });

        // Contrôle getSession() pour sessions déjà ouvertes hors callback
        if (!hasOAuthParams) {
          try {
            const { data: { session } } = await supabase.auth.getSession();
            if (isMounted) {
              if (session?.user) {
                console.log('[AUTH DEBUG] Session existante trouvée par getSession():', session.user.email);
                await syncUserProfileAndRoute(session.user, true);
              } else {
                setIsLoggedIn(false);
                storage.setLoggedIn(false);
              }
              setIsAuthLoading(false);
            }
          } catch (err) {
            console.warn('[AUTH DEBUG] getSession notice:', err);
            if (isMounted) {
              setIsAuthLoading(false);
            }
          }
        }

        // Fallback de sécurité si le flux OAuth expire ou échoue
        if (hasOAuthParams) {
          authTimeoutId = setTimeout(async () => {
            if (isMounted) {
              console.warn('[AUTH DEBUG] Fin du délai d\'attente OAuth. Contrôle final getUser()...');
              try {
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                  console.log('[AUTH DEBUG] Fallback getUser() valide:', user.email);
                  await syncUserProfileAndRoute(user, true);
                  cleanOAuthUrl();
                } else {
                  console.warn('[AUTH DEBUG] Aucun utilisateur authentifié après délai OAuth.');
                  setIsLoggedIn(false);
                  storage.setLoggedIn(false);
                }
              } catch (_e) {
                setIsLoggedIn(false);
              }
              setIsAuthLoading(false);
            }
          }, 7000);
        }

        return () => {
          isMounted = false;
          if (authTimeoutId) clearTimeout(authTimeoutId);
          subscription?.unsubscribe();
        };
      } else {
        // Fallback local mode
        if (isMounted) {
          const localLoggedIn = storage.isLoggedIn();
          setIsLoggedIn(localLoggedIn);
          setIsAuthLoading(false);
        }
      }
    };

    initAuth();
  }, [supabase, syncUserProfileAndRoute, setActiveTab]);

  // Auto-sync offline scans when back online
  useEffect(() => {
    const handleOnline = async () => {
      if (supabase && navigator.onLine) {
        setIsSyncing(true);
        try {
          const res = await offlineQueue.syncAll(supabase);
          if (res.syncedCount > 0) {
            console.log(`[Offline Sync] ${res.syncedCount} scans synchronisés vers Supabase.`);
          }
        } catch (e) {
          console.warn('Erreur sync offline:', e);
        } finally {
          setIsSyncing(false);
        }
      }
    };

    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [supabase]);

  // Handlers
  const handleLoginSuccess = (
    email: string,
    meta?: { fullName?: string; role?: string; phone?: string; companyName?: string }
  ) => {
    storage.setLoggedIn(true);
    setIsLoggedIn(true);

    const userRole = (meta?.role as UserRole) || 'organizer';
    const org = storage.getOrganizer();
    org.email = email;
    if (meta?.fullName) org.name = meta.fullName;
    if (meta?.phone) org.phone = meta.phone;
    if (meta?.companyName) org.companyName = meta.companyName;
    org.role = userRole;

    storage.saveOrganizer(org);
    setOrganizer(org);

    // Route according to role
    if (userRole === 'scanner_agent') {
      setActiveTab('scanner');
    } else {
      setActiveTab('dashboard');
    }
  };

  const handleRoleSelectionComplete = (newProfile: {
    id: string;
    name: string;
    email: string;
    phone: string;
    companyName: string;
    role: UserRole;
    avatarUrl?: string;
  }) => {
    const org: Organizer = {
      id: newProfile.id,
      name: newProfile.name,
      email: newProfile.email,
      phone: newProfile.phone,
      companyName: newProfile.companyName,
      role: newProfile.role,
      avatarUrl: newProfile.avatarUrl,
    };

    setOrganizer(org);
    storage.saveOrganizer(org);
    setIsLoggedIn(true);
    storage.setLoggedIn(true);
    setNeedsRoleSelection(false);
    setPendingAuthUser(null);

    // Route to appropriate view
    if (newProfile.role === 'scanner_agent') {
      setActiveTab('scanner');
    } else {
      setActiveTab('dashboard');
    }
  };

  const handleLogout = async () => {
    console.log('[AUTH_LOGOUT] Déconnexion en cours...');
    try {
      if (supabase) {
        await supabase.auth.signOut();
      }
    } catch (signOutErr) {
      console.warn('[AUTH_LOGOUT] Notice signOut error:', signOutErr);
    }

    storage.setLoggedIn(false);
    storage.clearOrganizer();
    setOrganizer(storage.getOrganizer());
    setIsLoggedIn(false);
    setNeedsRoleSelection(false);
    setPendingAuthUser(null);
    setActiveTab('login', true);
    console.log('[AUTH_LOGOUT] Déconnexion effectuée');
  };

  const handleEventCreated = (newEvent: Event) => {
    const updated = storage.addEvent(newEvent);
    setEvents(updated);
    setActiveTab('dashboard');
  };

  const handleTicketGenerated = (newTicket: Ticket) => {
    storage.addTicket(newTicket);
    setTickets(storage.getTickets());
    setEvents(storage.getEvents());
  };

  const handleScanVerified = (
    ticketId: string,
    eventId: string,
    result: 'SUCCESS' | 'ALREADY_USED' | 'INVALID',
    scannedTicket?: Ticket
  ) => {
    const nowIso = new Date().toISOString();

    if (result === 'SUCCESS' && scannedTicket) {
      // Mark ticket as used in storage
      const allTickets = storage.getTickets();
      const updatedTickets = allTickets.map((t) => {
        if (t.id === scannedTicket.id) {
          return {
            ...t,
            status: 'used' as const,
            scannedAt: nowIso,
            scannedBy: organizer.name || 'Agent Contrôle',
            scanCount: (t.scanCount || 0) + 1,
          };
        }
        return t;
      });
      storage.saveTickets(updatedTickets);
      setTickets(updatedTickets);
    }

    // Add log entry
    const newLog: ScanLog = {
      id: `LOG-${Date.now().toString().slice(-5)}`,
      ticketId,
      qrCodeValue: scannedTicket?.qrCodeValue || ticketId,
      eventId,
      timestamp: nowIso,
      result,
      message:
        result === 'SUCCESS'
          ? 'Entrée autorisée'
          : result === 'ALREADY_USED'
          ? 'Billet déjà validé précédemment'
          : 'Code QR non reconnu',
      clientName: scannedTicket?.clientName,
      categoryName: scannedTicket?.categoryName,
      agentName: organizer.name || 'Agent Contrôle',
    };

    storage.addScanLog(newLog);
    setScanLogs(storage.getScanLogs());
  };

  // Initial Auth Loading Splash
  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center p-6 text-slate-900">
        <div className="flex flex-col items-center space-y-4 animate-in fade-in duration-300">
          <div className="w-16 h-16 rounded-2xl bg-orange-600 flex items-center justify-center text-white shadow-lg shadow-orange-600/30">
            <TicketIcon className="w-9 h-9 stroke-[2.5]" />
          </div>
          <div className="text-center space-y-1">
            <h1 className="text-2xl font-heading font-black text-slate-900 tracking-tight">
              TK PRO <span className="text-orange-600">CI</span>
            </h1>
            <p className="text-xs text-slate-500 font-medium">Billetterie & Contrôle d'Accès Sécurisé 🇨🇮</p>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 bg-slate-100 px-3.5 py-1.5 rounded-full mt-2">
            <Loader2 className="w-4 h-4 animate-spin text-orange-600" />
            <span>Vérification de la session en cours...</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col font-sans selection:bg-orange-600 selection:text-white">
      {/* Top Navigation */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        organizer={organizer}
        isLoggedIn={isLoggedIn}
        onLogout={handleLogout}
        onOpenSupabaseModal={() => setIsSupabaseModalOpen(true)}
      />

      {/* Main View Area */}
      <main className="flex-1 px-4 sm:px-6 pt-6 pb-24 md:pb-12 max-w-7xl w-full mx-auto">
        {!isLoggedIn || activeTab === 'login' ? (
          <LoginView onLoginSuccess={handleLoginSuccess} />
        ) : activeTab === 'dashboard' ? (
          <DashboardView
            organizer={organizer}
            events={events}
            tickets={tickets}
            scanLogs={scanLogs}
            setActiveTab={setActiveTab}
            onSelectEventForTicket={(id) => setSelectedEventForTicket(id)}
            onSelectEventForScan={(id) => setSelectedEventForScan(id)}
            onOpenSupabaseModal={() => setIsSupabaseModalOpen(true)}
          />
        ) : activeTab === 'create-event' ? (
          <CreateEventView
            onEventCreated={handleEventCreated}
            onCancel={() => setActiveTab('dashboard')}
          />
        ) : activeTab === 'my-events' ? (
          <MyEventsView
            events={events}
            tickets={tickets}
            setActiveTab={setActiveTab}
            onSelectEventForTicket={(id) => setSelectedEventForTicket(id)}
            onSelectEventForScan={(id) => setSelectedEventForScan(id)}
          />
        ) : activeTab === 'generate-ticket' ? (
          <GenerateTicketView
            events={events}
            selectedEventId={selectedEventForTicket}
            onTicketGenerated={handleTicketGenerated}
            onCancel={() => setActiveTab('dashboard')}
          />
        ) : activeTab === 'scanner' ? (
          <ScannerView
            events={events}
            tickets={tickets}
            scanLogs={scanLogs}
            selectedEventId={selectedEventForScan}
            onScanVerified={handleScanVerified}
            onCancel={() => setActiveTab('dashboard')}
            onOpenSupabaseModal={() => setIsSupabaseModalOpen(true)}
          />
        ) : activeTab === 'history' ? (
          <HistoryView
            events={events}
            tickets={tickets}
            scanLogs={scanLogs}
            setActiveTab={setActiveTab}
            onSelectEventForScan={(id) => setSelectedEventForScan(id)}
          />
        ) : activeTab === 'profile' ? (
          <ProfileView
            organizer={organizer}
            onUpdateOrganizer={(updated) => setOrganizer(updated)}
            onLogout={handleLogout}
            onOpenSupabaseModal={() => setIsSupabaseModalOpen(true)}
          />
        ) : activeTab === 'revenue' ? (
          <RevenueView
            organizer={organizer}
            events={events}
            onBackToDashboard={() => setActiveTab('dashboard')}
          />
        ) : (
          <DashboardView
            organizer={organizer}
            events={events}
            tickets={tickets}
            scanLogs={scanLogs}
            setActiveTab={setActiveTab}
            onOpenSupabaseModal={() => setIsSupabaseModalOpen(true)}
          />
        )}
      </main>

      {/* Role Selection Modal (First Google sign-in) */}
      {needsRoleSelection && pendingAuthUser && (
        <RoleSelectionModal
          user={pendingAuthUser}
          onComplete={handleRoleSelectionComplete}
        />
      )}

      {/* Mobile Bottom Bar */}
      {isLoggedIn && activeTab !== 'login' && (
        <BottomNav activeTab={activeTab} setActiveTab={setActiveTab} role={organizer.role} />
      )}

      {/* Supabase Schema / Preparedness Modal */}
      <SupabaseModal
        isOpen={isSupabaseModalOpen}
        onClose={() => setIsSupabaseModalOpen(false)}
      />
    </div>
  );
}

