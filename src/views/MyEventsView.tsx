import React, { useState } from 'react';
import { ActiveTab, Event, Ticket } from '../types';
import { formatFCFA, formatFrenchDate } from '../utils/formatters';
import { TicketCard } from '../components/TicketCard';
import { EventGalleryModal } from '../components/EventGalleryModal';
import {
  Calendar,
  Search,
  MapPin,
  Ticket as TicketIcon,
  Plus,
  ScanLine,
  Eye,
  CheckCircle2,
  ShieldAlert,
  Crown,
  Sparkles,
  Check,
  Clock,
  UserCheck,
  UserX,
  Filter,
  Image as ImageIcon,
} from 'lucide-react';

interface MyEventsViewProps {
  events: Event[];
  tickets: Ticket[];
  setActiveTab: (tab: ActiveTab) => void;
  onSelectEventForTicket: (eventId: string) => void;
  onSelectEventForScan: (eventId: string) => void;
}

export const MyEventsView: React.FC<MyEventsViewProps> = ({
  events,
  tickets,
  setActiveTab,
  onSelectEventForTicket,
  onSelectEventForScan,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(events[0]?.id || null);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [ticketFilter, setTicketFilter] = useState<'ALL' | 'VIP_ALL' | 'VIP_GIVEN' | 'VIP_PENDING'>('ALL');
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);

  const filteredEvents = events.filter(
    (e) =>
      e.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.location.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.city.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const currentEvent = events.find((e) => e.id === selectedEventId);
  const currentTickets = tickets.filter((t) => t.eventId === selectedEventId);

  const isVipTicket = (t: Ticket) =>
    t.categoryName.toLowerCase().includes('vip') ||
    t.id.toLowerCase().includes('vip') ||
    t.categoryName.toLowerCase().includes('all-access');

  const vipTickets = currentTickets.filter(isVipTicket);
  const vipWithWristband = vipTickets.filter((t) => t.wristbandGiven);
  const vipWithoutWristband = vipTickets.filter((t) => !t.wristbandGiven);

  const displayedTickets = currentTickets.filter((t) => {
    if (ticketFilter === 'VIP_ALL') return isVipTicket(t);
    if (ticketFilter === 'VIP_GIVEN') return isVipTicket(t) && t.wristbandGiven;
    if (ticketFilter === 'VIP_PENDING') return isVipTicket(t) && !t.wristbandGiven;
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2.5 font-heading">
            <Calendar className="w-6 h-6 text-orange-600" />
            Mes Soirées & Billetteries
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Consultez le taux de remplissage et gérez la distribution des bracelets VIP.
          </p>
        </div>

        <button
          onClick={() => setActiveTab('create-event')}
          className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          Créer une soirée
        </button>
      </div>

      {/* Search Input */}
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
          <Search className="w-4 h-4" />
        </div>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Rechercher par nom de soirée, club, ville..."
          className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-2xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500 transition-all shadow-xs"
        />
      </div>

      {/* Grid: Left = Events List, Right = Event Details & Issued Tickets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Col (5 cols): Events Selector List */}
        <div className="lg:col-span-5 space-y-3">
          <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Soirées Programmées ({filteredEvents.length})
          </h2>

          <div className="space-y-3">
            {filteredEvents.map((evt) => {
              const totalCapacity = evt.categories.reduce((s, c) => s + c.totalQuantity, 0);
              const totalSold = evt.categories.reduce((s, c) => s + c.soldQuantity, 0);
              const isSelected = evt.id === selectedEventId;

              return (
                <div
                  key={evt.id}
                  onClick={() => {
                    setSelectedEventId(evt.id);
                    setTicketFilter('ALL');
                  }}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-3 ${
                    isSelected
                      ? 'bg-orange-50/50 border-orange-500 shadow-xs'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {evt.imageUrl && (
                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-slate-100 flex-shrink-0 border border-slate-200">
                        <img
                          src={evt.imageUrl}
                          alt={evt.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold border border-slate-200">
                          {evt.city}
                        </span>
                        {evt.galleryImages && evt.galleryImages.length > 1 && (
                          <span className="text-[10px] text-slate-400 font-medium">
                            📷 {evt.galleryImages.length} photos
                          </span>
                        )}
                      </div>
                      <h3 className="font-bold text-sm text-slate-900 mt-1 leading-snug truncate">
                        {evt.title}
                      </h3>
                    </div>
                  </div>

                  <p className="text-xs text-slate-500 flex items-center gap-1.5 truncate">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                    {evt.location}
                  </p>

                  <div className="flex items-center justify-between text-xs pt-2.5 border-t border-slate-100">
                    <span className="text-slate-500 font-mono text-[11px]">{evt.date} à {evt.time}</span>
                    <span className="font-bold text-slate-900">
                      {totalSold} / {totalCapacity} <span className="text-orange-600 text-[10px]">Pass Vendus</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Col (7 cols): Selected Event Details & Ticket List */}
        <div className="lg:col-span-7 space-y-4">
          {currentEvent ? (
            <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-6 shadow-xs">
              {/* Event Header with Banner & Gallery Launcher */}
              <div className="space-y-4 pb-4 border-b border-slate-100">
                {currentEvent.imageUrl && (
                  <div className="relative rounded-2xl overflow-hidden aspect-video max-h-56 bg-slate-900 border border-slate-200">
                    <img
                      src={currentEvent.imageUrl}
                      alt={currentEvent.title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
                      <span className="px-2.5 py-1 rounded-lg bg-orange-600/90 backdrop-blur-md text-white text-xs font-bold font-mono">
                        {currentEvent.id}
                      </span>
                      {currentEvent.galleryImages && currentEvent.galleryImages.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setIsGalleryOpen(true)}
                          className="px-3 py-1.5 rounded-xl bg-white/20 hover:bg-white/40 text-white backdrop-blur-md text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border border-white/20"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Voir la galerie ({currentEvent.galleryImages.length} photos)</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-extrabold text-slate-900 font-heading">
                      {currentEvent.title}
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      📅 {formatFrenchDate(currentEvent.date)} à {currentEvent.time} • 📍 {currentEvent.location} ({currentEvent.city})
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        onSelectEventForTicket(currentEvent.id);
                        setActiveTab('generate-ticket');
                      }}
                      className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                    >
                      + Pass WhatsApp
                    </button>
                    <button
                      onClick={() => {
                        onSelectEventForScan(currentEvent.id);
                        setActiveTab('scanner');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <ScanLine className="w-3.5 h-3.5 stroke-[2.5]" />
                      Scanner
                    </button>
                  </div>
                </div>
              </div>

              {/* Categories breakdown */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Tarifs & Quotas Soirée
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {currentEvent.categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900">{cat.name}</span>
                        <span className="text-xs font-mono font-black text-orange-600">
                          {formatFCFA(cat.priceFCFA)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {cat.soldQuantity} vendus / {cat.totalQuantity} places
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* VIP BRACELET DASHBOARD & TRACKING CARD */}
              {vipTickets.length > 0 && (
                <div className="p-4 sm:p-5 rounded-xl bg-amber-50/60 border border-amber-200 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-amber-200/60 pb-2.5">
                    <div className="flex items-center gap-2">
                      <Crown className="w-5 h-5 text-amber-600 fill-amber-600" />
                      <h3 className="text-sm font-bold text-amber-900 uppercase tracking-wider font-heading">
                        Gestion des Bracelets VIP
                      </h3>
                    </div>
                    <span className="text-[11px] font-bold text-amber-800">
                      Total Pass VIP émis : <strong className="text-slate-900 font-black">{vipTickets.length}</strong>
                    </span>
                  </div>

                  {/* Summary Metric Counters */}
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    {/* Reçu */}
                    <div className="p-3 rounded-xl bg-white border border-emerald-200 space-y-1">
                      <div className="flex items-center justify-between text-emerald-700">
                        <span className="text-[11px] font-extrabold uppercase flex items-center gap-1">
                          <Check className="w-3.5 h-3.5 stroke-[3]" /> Bracelet remis
                        </span>
                        <span className="text-base font-black font-mono">{vipWithWristband.length}</span>
                      </div>
                      <p className="text-[10px] text-emerald-600">
                        Clients ayant récupéré leur bracelet officiel
                      </p>
                    </div>

                    {/* Non encore reçu */}
                    <div className="p-3 rounded-xl bg-white border border-amber-200 space-y-1">
                      <div className="flex items-center justify-between text-amber-700">
                        <span className="text-[11px] font-extrabold uppercase flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> Non remis
                        </span>
                        <span className="text-base font-black font-mono">{vipWithoutWristband.length}</span>
                      </div>
                      <p className="text-[10px] text-amber-600">
                        Bracelets VIP en attente de distribution
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Issued Tickets List */}
              <div className="space-y-3 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-2">
                    <TicketIcon className="w-4 h-4 text-orange-600" />
                    Pass Émis pour cette soirée ({currentTickets.length})
                  </h3>

                  {/* Filter Pills */}
                  <div className="flex items-center gap-1 flex-wrap">
                    <button
                      onClick={() => setTicketFilter('ALL')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                        ticketFilter === 'ALL'
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Tous ({currentTickets.length})
                    </button>
                    {vipTickets.length > 0 && (
                      <>
                        <button
                          onClick={() => setTicketFilter('VIP_ALL')}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                            ticketFilter === 'VIP_ALL'
                              ? 'bg-amber-500 text-white font-black'
                              : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                          }`}
                        >
                          <Crown className="w-3 h-3" /> VIP ({vipTickets.length})
                        </button>
                        <button
                          onClick={() => setTicketFilter('VIP_GIVEN')}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                            ticketFilter === 'VIP_GIVEN'
                              ? 'bg-emerald-600 text-white font-black'
                              : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          }`}
                        >
                          <Check className="w-3 h-3 stroke-[3]" /> Remis ({vipWithWristband.length})
                        </button>
                        <button
                          onClick={() => setTicketFilter('VIP_PENDING')}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                            ticketFilter === 'VIP_PENDING'
                              ? 'bg-amber-600 text-white font-black'
                              : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                          }`}
                        >
                          <Clock className="w-3 h-3" /> En attente ({vipWithoutWristband.length})
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {displayedTickets.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-8 bg-slate-50 rounded-xl border border-slate-200">
                    Aucun pass correspondant à ce filtre.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-96 overflow-y-auto no-scrollbar">
                    {displayedTickets.map((t) => {
                      const isVip = isVipTicket(t);

                      return (
                        <div
                          key={t.id}
                          className={`p-3.5 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            isVip
                              ? 'bg-amber-50/40 border-amber-200 hover:border-amber-300'
                              : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-xs font-bold text-slate-700">{t.id}</span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold border flex items-center gap-1 uppercase ${
                                  isVip
                                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                                    : 'bg-slate-200 text-slate-700 border-slate-300'
                                }`}
                              >
                                {isVip && <Crown className="w-3 h-3 text-amber-600 fill-amber-600" />}
                                {t.categoryName}
                              </span>

                              {/* VIP WRISTBAND STATUS BADGE */}
                              {isVip && (
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                                    t.wristbandGiven
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                                      : 'bg-amber-100 text-amber-800 border-amber-300'
                                  }`}
                                >
                                  {t.wristbandGiven ? (
                                    <>
                                      <Check className="w-3 h-3 stroke-[3]" /> Bracelet remis
                                    </>
                                  ) : (
                                    <>
                                      <Clock className="w-3 h-3" /> Bracelet non remis
                                    </>
                                  )}
                                </span>
                              )}
                            </div>

                            <p className="text-xs font-bold text-slate-900 truncate flex items-center gap-2">
                              <span>{t.clientName}</span>
                              <span className="text-[11px] text-slate-500 font-mono font-normal">
                                {t.clientPhone}
                              </span>
                            </p>
                          </div>

                          <div className="flex items-center gap-3 flex-shrink-0 self-end sm:self-auto">
                            <span
                              className={`text-[10px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 ${
                                t.status === 'valid'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-200 text-slate-700 border border-slate-300'
                              }`}
                            >
                              {t.status === 'valid' ? (
                                <>
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" /> VALIDE
                                </>
                              ) : (
                                <>
                                  <ShieldAlert className="w-3 h-3 text-slate-600" /> SCANNÉ
                                </>
                              )}
                            </span>

                            <button
                              onClick={() => setSelectedTicket(t)}
                              className="p-2 rounded-xl bg-white text-slate-700 hover:text-orange-600 hover:border-orange-300 transition-colors cursor-pointer border border-slate-200 shadow-xs"
                              title="Voir le billet QR"
                            >
                              <Eye className="w-4 h-4 text-orange-600" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="p-8 rounded-2xl bg-white border border-slate-200 text-center text-slate-400">
              Sélectionnez une soirée à gauche pour afficher ses détails.
            </div>
          )}
        </div>
      </div>

      {/* Ticket Card View Modal */}
      {selectedTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 font-heading">Pass Billet VIP QR</h3>
              <button
                onClick={() => setSelectedTicket(null)}
                className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200"
              >
                Fermer ✕
              </button>
            </div>
            <TicketCard ticket={selectedTicket} />
          </div>
        </div>
      )}

      {/* Event Gallery Full Lightbox Modal */}
      {isGalleryOpen && currentEvent && (
        <EventGalleryModal
          event={currentEvent}
          onClose={() => setIsGalleryOpen(false)}
        />
      )}
    </div>
  );
};
