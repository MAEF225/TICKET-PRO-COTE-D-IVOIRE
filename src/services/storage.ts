import { Event, Organizer, Ticket, ScanLog } from '../types';
import { mockEvents, mockOrganizer, mockScanLogs, mockTickets } from '../data/mockData';

const STORAGE_KEYS = {
  ORGANIZER: 'event_ticket_pro_organizer_v1',
  EVENTS: 'event_ticket_pro_events_v1',
  TICKETS: 'event_ticket_pro_tickets_v1',
  SCAN_LOGS: 'event_ticket_pro_scan_logs_v1',
  IS_LOGGED_IN: 'event_ticket_pro_logged_in_v1',
};

// In-memory fallback for Safari Private Browsing or when localStorage is blocked
const memoryStore = new Map<string, string>();

function safeGetItem(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const val = window.localStorage.getItem(key);
      if (val !== null) return val;
    }
  } catch (_e) {
    // Safari Private mode SecurityError or QuotaExceeded
  }
  return memoryStore.get(key) || null;
}

function safeSetItem(key: string, value: string): void {
  memoryStore.set(key, value);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch (_e) {
    // Fallback in memoryStore already handled
  }
}

class StorageService {
  // Organizer Auth
  getOrganizer(): Organizer {
    const data = safeGetItem(STORAGE_KEYS.ORGANIZER);
    if (!data) {
      this.saveOrganizer(mockOrganizer);
      return mockOrganizer;
    }
    try {
      return JSON.parse(data);
    } catch (_e) {
      return mockOrganizer;
    }
  }

  saveOrganizer(organizer: Organizer): void {
    safeSetItem(STORAGE_KEYS.ORGANIZER, JSON.stringify(organizer));
  }

  clearOrganizer(): void {
    safeSetItem(STORAGE_KEYS.ORGANIZER, JSON.stringify(mockOrganizer));
  }

  isLoggedIn(): boolean {
    const val = safeGetItem(STORAGE_KEYS.IS_LOGGED_IN);
    return val === 'true';
  }

  setLoggedIn(status: boolean): void {
    safeSetItem(STORAGE_KEYS.IS_LOGGED_IN, status ? 'true' : 'false');
  }

  // Events
  getEvents(): Event[] {
    const data = safeGetItem(STORAGE_KEYS.EVENTS);
    if (!data) {
      this.saveEvents(mockEvents);
      return mockEvents;
    }
    try {
      return JSON.parse(data);
    } catch (_e) {
      return mockEvents;
    }
  }

  saveEvents(events: Event[]): void {
    safeSetItem(STORAGE_KEYS.EVENTS, JSON.stringify(events));
  }

  addEvent(event: Event): Event[] {
    const events = this.getEvents();
    const updated = [event, ...events];
    this.saveEvents(updated);
    return updated;
  }

  getEventById(eventId: string): Event | undefined {
    return this.getEvents().find((e) => e.id === eventId);
  }

  // Tickets
  getTickets(): Ticket[] {
    const data = safeGetItem(STORAGE_KEYS.TICKETS);
    if (!data) {
      this.saveTickets(mockTickets);
      return mockTickets;
    }
    try {
      return JSON.parse(data);
    } catch (_e) {
      return mockTickets;
    }
  }

  saveTickets(tickets: Ticket[]): void {
    safeSetItem(STORAGE_KEYS.TICKETS, JSON.stringify(tickets));
  }

  addTicket(ticket: Ticket): Ticket {
    const tickets = this.getTickets();
    const updated = [ticket, ...tickets];
    this.saveTickets(updated);

    // Update category sold count in events
    const events = this.getEvents();
    const eventIndex = events.findIndex((e) => e.id === ticket.eventId);
    if (eventIndex !== -1) {
      const catIndex = events[eventIndex].categories.findIndex((c) => c.id === ticket.categoryId);
      if (catIndex !== -1) {
        events[eventIndex].categories[catIndex].soldQuantity += 1;
        this.saveEvents(events);
      }
    }

    return ticket;
  }

  getTicketsByEvent(eventId: string): Ticket[] {
    return this.getTickets().filter((t) => t.eventId === eventId);
  }

  getTicketById(ticketId: string): Ticket | undefined {
    return this.getTickets().find((t) => t.id === ticketId);
  }

  getTicketByQR(qrValue: string): Ticket | undefined {
    return this.getTickets().find((t) => t.qrCodeValue === qrValue || t.id === qrValue);
  }

  // VIP Wristband Management
  markWristbandGiven(ticketId: string, agentName: string = 'Staff Accueil VIP'): Ticket | undefined {
    const tickets = this.getTickets();
    const nowIso = new Date().toISOString();
    let updatedTicket: Ticket | undefined;

    const updatedTickets = tickets.map((t) => {
      if (t.id === ticketId || t.qrCodeValue === ticketId) {
        if (t.wristbandGiven) {
          updatedTicket = t;
          return t; // Already given, cannot be given twice
        }
        updatedTicket = {
          ...t,
          wristbandGiven: true,
          wristbandGivenAt: nowIso,
          wristbandGivenBy: agentName,
        };
        return updatedTicket;
      }
      return t;
    });

    this.saveTickets(updatedTickets);
    return updatedTicket;
  }

  // Scan Logs
  getScanLogs(): ScanLog[] {
    const data = safeGetItem(STORAGE_KEYS.SCAN_LOGS);
    if (!data) {
      this.saveScanLogs(mockScanLogs);
      return mockScanLogs;
    }
    try {
      return JSON.parse(data);
    } catch (_e) {
      return mockScanLogs;
    }
  }

  saveScanLogs(logs: ScanLog[]): void {
    safeSetItem(STORAGE_KEYS.SCAN_LOGS, JSON.stringify(logs));
  }

  addScanLog(log: ScanLog): void {
    const logs = this.getScanLogs();
    this.saveScanLogs([log, ...logs]);
  }

  // Reset demo data
  resetDemoData(): void {
    this.saveOrganizer(mockOrganizer);
    this.saveEvents(mockEvents);
    this.saveTickets(mockTickets);
    this.saveScanLogs(mockScanLogs);
    this.setLoggedIn(true);
  }

  // Generate Supabase SQL schema string for export
  getSupabaseSqlSchema(): string {
    return `-- Event Ticket Pro - Schema Supabase PostgreSQL Production
-- RLS Sécurisé, Profiles, Événements, Catégories, Commandes, Paiements, Billets, Scans

-- 1. Table Profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'organizer' CHECK (role IN ('customer', 'organizer', 'scanner_agent', 'admin')),
  company_name TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Table Événements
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
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Table Catégories de Billets
CREATE TABLE IF NOT EXISTS public.ticket_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price_fcfa NUMERIC(12, 0) NOT NULL CHECK (price_fcfa >= 0),
  total_quantity INT NOT NULL CHECK (total_quantity >= 0),
  sold_quantity INT NOT NULL DEFAULT 0 CHECK (sold_quantity >= 0 AND sold_quantity <= total_quantity),
  description TEXT
);

-- 4. Table Commandes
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
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'refunded', 'cancelled', 'expired', 'late_payment_flagged')),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '15 minutes'),
  stripe_session_id TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 5. Table Paiements
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('stripe', 'orange_money', 'wave', 'mtn_momo', 'cash')),
  provider_tx_id TEXT UNIQUE,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  currency TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('initiated', 'successful', 'failed', 'refunded')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 6. Table Billets & QR Codes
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
  scan_count INT NOT NULL DEFAULT 0,
  wristband_given BOOLEAN NOT NULL DEFAULT FALSE
);

-- 7. Table Historique des Scans
CREATE TABLE IF NOT EXISTS public.scan_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID REFERENCES public.tickets(id),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  agent_id UUID REFERENCES auth.users(id),
  agent_name TEXT NOT NULL DEFAULT 'Agent Scanner',
  qr_code_value TEXT NOT NULL,
  result TEXT NOT NULL CHECK (result IN ('SUCCESS', 'ALREADY_USED', 'INVALID', 'UNAUTHORIZED')),
  message TEXT,
  client_name TEXT,
  category_name TEXT,
  scanned_at TIMESTAMPTZ DEFAULT now()
);

-- 8. Activation RLS & Politiques de Sécurité
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scan_logs ENABLE ROW LEVEL SECURITY;

-- Politiques Profiles (RLS Stricte : auth.uid() = id)
DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;

CREATE POLICY "Users can read own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Politiques Événements
DROP POLICY IF EXISTS "Public can view active events" ON public.events;
DROP POLICY IF EXISTS "Organizers manage own events" ON public.events;
CREATE POLICY "Public can view active events" ON public.events FOR SELECT USING (status = 'active');
CREATE POLICY "Organizers manage own events" ON public.events FOR ALL USING (auth.uid() = organizer_id);

-- Politiques Catégories de Billets
DROP POLICY IF EXISTS "Public can view categories" ON public.ticket_categories;
DROP POLICY IF EXISTS "Organizers manage categories" ON public.ticket_categories;
CREATE POLICY "Public can view categories" ON public.ticket_categories FOR SELECT USING (true);
CREATE POLICY "Organizers manage categories" ON public.ticket_categories FOR ALL USING (
  EXISTS (SELECT 1 FROM public.events WHERE events.id = ticket_categories.event_id AND events.organizer_id = auth.uid())
);

-- Politiques Billets
DROP POLICY IF EXISTS "Organizers view tickets" ON public.tickets;
CREATE POLICY "Organizers view tickets" ON public.tickets FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.events WHERE events.id = tickets.event_id AND events.organizer_id = auth.uid())
);

-- Politiques Scan Logs
DROP POLICY IF EXISTS "Organizers and agents view scan logs" ON public.scan_logs;
CREATE POLICY "Organizers and agents view scan logs" ON public.scan_logs FOR SELECT USING (
  agent_id = auth.uid() OR EXISTS (SELECT 1 FROM public.events WHERE events.id = scan_logs.event_id AND events.organizer_id = auth.uid())
);

-- 9. Trigger pour création automatique de profil après signup dans auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role, company_name, phone, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'role', 'organizer'),
    COALESCE(NEW.raw_user_meta_data->>'company_name', 'Mon Organisation'),
    NEW.raw_user_meta_data->>'phone',
    COALESCE(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'picture')
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(public.profiles.full_name, EXCLUDED.full_name),
    avatar_url = COALESCE(public.profiles.avatar_url, EXCLUDED.avatar_url);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 10. Fonction RPC scan_ticket sécurisée (Verrouillage FOR UPDATE)
CREATE OR REPLACE FUNCTION public.scan_ticket(p_token TEXT, p_agent_name TEXT DEFAULT 'Agent Contrôle')
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ticket RECORD;
  v_category RECORD;
  v_event RECORD;
  v_caller UUID := auth.uid();
  v_clean TEXT := trim(p_token);
BEGIN
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object('status', 'unauthorized', 'message', 'Authentification requise');
  END IF;

  SELECT * INTO v_ticket FROM public.tickets 
  WHERE qr_code_value = v_clean OR ticket_number = v_clean OR id::TEXT = v_clean 
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid', 'message', 'Billet introuvable dans la base');
  END IF;

  SELECT * INTO v_category FROM public.ticket_categories WHERE id = v_ticket.category_id;
  SELECT * INTO v_event FROM public.events WHERE id = v_ticket.event_id;

  IF v_ticket.status = 'used' THEN
    RETURN jsonb_build_object(
      'status', 'already_used',
      'token', v_ticket.ticket_number,
      'name', v_ticket.client_name,
      'category', COALESCE(v_category.name, 'Standard'),
      'price_fcfa', COALESCE(v_category.price_fcfa, 0),
      'event_title', v_event.title,
      'scanned_at', v_ticket.scanned_at,
      'message', 'Billet déjà validé précédemment'
    );
  END IF;

  UPDATE public.tickets 
  SET status = 'used', scanned_at = now(), scanned_by = v_caller, scan_count = scan_count + 1 
  WHERE id = v_ticket.id;

  INSERT INTO public.scan_logs (ticket_id, event_id, agent_id, agent_name, qr_code_value, result, message, client_name, category_name)
  VALUES (v_ticket.id, v_ticket.event_id, v_caller, p_agent_name, v_ticket.qr_code_value, 'SUCCESS', 'Entrée autorisée', v_ticket.client_name, v_category.name);

  RETURN jsonb_build_object(
    'status', 'authorized',
    'token', v_ticket.ticket_number,
    'name', v_ticket.client_name,
    'category', COALESCE(v_category.name, 'Standard'),
    'price_fcfa', COALESCE(v_category.price_fcfa, 0),
    'event_title', v_event.title,
    'scanned_at', now(),
    'message', 'Entrée autorisée'
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.scan_ticket(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.scan_ticket(TEXT, TEXT) TO authenticated, service_role;
`;
  }
}

export const storage = new StorageService();
