import React, { useEffect } from 'react';
import { ActiveTab, Event, Organizer, ScanLog, Ticket } from '../types';
import { formatFCFA, formatFrenchDate } from '../utils/formatters';
import {
  Plus,
  Calendar,
  ScanLine,
  ChevronRight,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Ticket as TicketIcon,
} from 'lucide-react';

interface DashboardViewProps {
  organizer: Organizer;
  events: Event[];
  tickets: Ticket[];
  scanLogs: ScanLog[];
  setActiveTab: (tab: ActiveTab) => void;
  onSelectEventForTicket?: (eventId: string) => void;
  onSelectEventForScan?: (eventId: string) => void;
  onOpenSupabaseModal?: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  organizer,
  events,
  tickets,
  scanLogs,
  setActiveTab,
  onSelectEventForTicket,
  onSelectEventForScan,
  onOpenSupabaseModal,
}) => {
  useEffect(() => {
    console.log(`[DASHBOARD_LOAD] Dashboard chargé avec succès (Utilisateur: ${organizer.name}, Role: ${organizer.role})`);
  }, [organizer.name, organizer.role]);

  // Extract first name for greeting
  const rawName = organizer.name || 'Organisateur';
  const firstName = rawName.split(' ')[0] || rawName;
  const isAgent = organizer.role === 'scanner_agent';

  // --- AGENT VIEW ---
  if (isAgent) {
    // Calculate today's scan stats
    const today = new Date().toISOString().split('T')[0];
    const todayLogs = scanLogs.filter((l) => l.timestamp.startsWith(today));
    const validCount = todayLogs.filter((l) => l.result === 'SUCCESS').length;
    const invalidCount = todayLogs.filter((l) => l.result !== 'SUCCESS').length;

    return (
      <div id="agent-dashboard" className="max-w-lg mx-auto space-y-6 py-2">
        {/* Header Greeting */}
        <div className="space-y-1">
          <h1 className="text-2xl font-black text-slate-900 font-heading tracking-tight">
            Bonjour, {firstName} 👋
          </h1>
          <p className="text-xs text-slate-500 font-medium">
            Espace Contrôle d'Accès & Scanner QR 🇨🇮
          </p>
        </div>

        {/* Hero Scanner Button (L'élément principal) */}
        <button
          id="btn-main-scanner"
          onClick={() => setActiveTab('scanner')}
          className="w-full py-5 px-6 rounded-3xl bg-orange-600 hover:bg-orange-700 active:scale-[0.99] text-white shadow-lg shadow-orange-600/25 transition-all flex items-center justify-center gap-3 cursor-pointer group"
        >
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center group-hover:scale-110 transition-transform">
            <ScanLine className="w-7 h-7 stroke-[2.5]" />
          </div>
          <div className="text-left">
            <span className="text-[11px] font-bold text-orange-200 uppercase tracking-wider block">
              Contrôle aux portes
            </span>
            <span className="text-xl font-black font-heading tracking-wide">
              Scanner un billet
            </span>
          </div>
        </button>

        {/* 3 Simple Stats for Agent */}
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-center text-slate-400 mb-1">
              <Clock className="w-4 h-4" />
            </div>
            <p className="text-2xl font-black text-slate-900 font-heading">{todayLogs.length}</p>
            <p className="text-[10px] font-bold text-slate-500 mt-0.5">Contrôlés aujourd'hui</p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-center text-emerald-600 mb-1">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <p className="text-2xl font-black text-emerald-600 font-heading">{validCount}</p>
            <p className="text-[10px] font-bold text-slate-500 mt-0.5">Billets valides</p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-center text-rose-600 mb-1">
              <XCircle className="w-4 h-4" />
            </div>
            <p className="text-2xl font-black text-rose-600 font-heading">{invalidCount}</p>
            <p className="text-[10px] font-bold text-slate-500 mt-0.5">Billets refusés</p>
          </div>
        </div>

        {/* Shortcut to History */}
        <button
          id="btn-view-scan-history"
          onClick={() => setActiveTab('history')}
          className="w-full p-4 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-bold text-xs flex items-center justify-between transition-all cursor-pointer shadow-xs"
        >
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-orange-600" />
            <span>Consulter l'historique complet des scans</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
      </div>
    );
  }

  // --- ORGANIZER VIEW (Simple & Mobile-First) ---
  return (
    <div id="organizer-dashboard" className="max-w-xl mx-auto space-y-5 py-2">
      {/* Header Greeting */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-900 font-heading tracking-tight">
            Bonjour, {firstName} 👋
          </h1>
          <p className="text-xs text-slate-500 font-medium">
            Plateforme de billetterie & ventes 🇨🇮
          </p>
        </div>

        <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-50 text-orange-800 border border-orange-200 text-[11px] font-extrabold">
          <span>0 FCFA frais fixes</span>
          <span>•</span>
          <span className="text-orange-600 font-black">6 % / vente</span>
        </div>
      </div>

      {/* Header Action Section */}
      <div className="flex items-center justify-between pt-1">
        <h2 className="text-base font-extrabold text-slate-900 font-heading">
          Vos événements
        </h2>
        <div className="flex items-center gap-2">
          <button
            id="btn-goto-revenue"
            onClick={() => setActiveTab('revenue')}
            className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-extrabold text-xs shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <span>💰 Mes revenus</span>
          </button>
          <button
            id="btn-create-event-top"
            onClick={() => setActiveTab('create-event')}
            className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>Créer</span>
          </button>
        </div>
      </div>

      {/* Events List */}
      {events.length === 0 ? (
        /* Empty State */
        <div className="p-8 text-center bg-white border border-slate-200 rounded-3xl space-y-4 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center mx-auto">
            <Calendar className="w-7 h-7 stroke-[2]" />
          </div>
          <div>
            <h3 className="font-extrabold text-slate-900 text-base font-heading">
              Vous n'avez encore aucun événement.
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
              Créez votre premier événement gratuitement à 0 FCFA et commencez à vendre vos billets.
            </p>
          </div>
          <button
            id="btn-create-first-event"
            onClick={() => setActiveTab('create-event')}
            className="px-5 py-3 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs shadow-md shadow-orange-600/20 inline-flex items-center gap-2 cursor-pointer transition-all active:scale-95"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>+ Créer mon premier événement</span>
          </button>
        </div>
      ) : (
        /* Events Cards */
        <div className="space-y-3">
          {events.map((evt) => {
            // Billets vendus et chiffre d'affaires
            const totalSold = evt.categories.reduce((s, c) => s + (c.soldQuantity || 0), 0);
            const totalCapacity = evt.categories.reduce((s, c) => s + (c.totalQuantity || 0), 0);
            const revenueFCFA = evt.categories.reduce(
              (s, c) => s + (c.soldQuantity || 0) * (c.priceFCFA || 0),
              0
            );

            return (
              <div
                key={evt.id}
                className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 hover:border-orange-300 shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-black text-slate-900 text-base font-heading truncate">
                      {evt.title}
                    </h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                      Actif
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 flex items-center gap-1.5 font-medium">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{formatFrenchDate(evt.date)}</span>
                    <span>•</span>
                    <span>📍 {evt.city}</span>
                  </p>

                  <div className="flex items-center gap-4 pt-1 text-xs">
                    <div>
                      <span className="text-slate-400 text-[11px] block">Billets vendus</span>
                      <span className="font-bold text-slate-900">
                        {totalSold} <span className="text-slate-400 font-normal">/ {totalCapacity}</span>
                      </span>
                    </div>
                    <div className="border-l border-slate-200 pl-4">
                      <span className="text-slate-400 text-[11px] block">Chiffre d'affaires</span>
                      <span className="font-black text-orange-600">
                        {formatFCFA(revenueFCFA)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                  <button
                    id={`btn-manage-event-${evt.id}`}
                    onClick={() => {
                      if (onSelectEventForTicket) onSelectEventForTicket(evt.id);
                      setActiveTab('my-events');
                    }}
                    className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>Gérer</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
