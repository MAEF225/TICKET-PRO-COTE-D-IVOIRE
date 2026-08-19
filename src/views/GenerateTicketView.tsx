import React, { useState, useEffect } from 'react';
import { Event, Ticket as TicketType } from '../types';
import { formatFCFA, formatCIPhone } from '../utils/formatters';
import { generateQRPayload, computeCryptoSignature } from '../utils/qrUtils';
import { TicketCard } from '../components/TicketCard';
import { Ticket as TicketIcon, User, Phone, Sparkles, CheckCircle2, ArrowLeft, Loader2 } from 'lucide-react';
import { getSupabaseClient } from '../services/supabase';

interface GenerateTicketViewProps {
  events: Event[];
  selectedEventId?: string;
  onTicketGenerated: (newTicket: TicketType) => void;
  onCancel: () => void;
}

export const GenerateTicketView: React.FC<GenerateTicketViewProps> = ({
  events,
  selectedEventId,
  onTicketGenerated,
  onCancel,
}) => {
  const [eventId, setEventId] = useState<string>(selectedEventId || events[0]?.id || '');
  const [categoryId, setCategoryId] = useState<string>('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('+225 ');
  const [generatedTicket, setGeneratedTicket] = useState<TicketType | null>(null);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const supabase = getSupabaseClient();
  const currentEvent = events.find((e) => e.id === eventId);

  useEffect(() => {
    if (currentEvent && currentEvent.categories.length > 0) {
      setCategoryId(currentEvent.categories[0].id);
    }
  }, [eventId, currentEvent]);

  const currentCategory = currentEvent?.categories.find((c) => c.id === categoryId);

  const handlePhoneChange = (val: string) => {
    setClientPhone(formatCIPhone(val));
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!currentEvent) {
      setError('Veuillez sélectionner un événement.');
      return;
    }

    if (!currentCategory) {
      setError('Veuillez sélectionner une catégorie de billet.');
      return;
    }

    if (!clientName.trim()) {
      setError('Veuillez saisir le nom du client.');
      return;
    }

    if (clientPhone.replace(/\D/g, '').length < 8) {
      setError('Veuillez saisir un numéro de téléphone WhatsApp valide (+225).');
      return;
    }

    setIsSubmitting(true);

    try {
      const ticketId = `TK-${Math.floor(10000 + Math.random() * 90000)}`;
      const cryptoSig = await computeCryptoSignature(ticketId, currentEvent.id, Date.now());
      const qrPayload = generateQRPayload(ticketId, currentEvent.id, cryptoSig);
      const nowIso = new Date().toISOString();

      const newTicket: TicketType = {
        id: ticketId,
        qrCodeValue: qrPayload,
        eventId: currentEvent.id,
        eventTitle: currentEvent.title,
        eventDate: currentEvent.date,
        eventTime: currentEvent.time,
        eventLocation: currentEvent.location,
        categoryId: currentCategory.id,
        categoryName: currentCategory.name,
        priceFCFA: currentCategory.priceFCFA,
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        status: 'valid',
        issuedAt: nowIso,
        scanCount: 0,
      };

      // Si Supabase est connecté et utilisateur authentifié, insérer dans Supabase
      if (supabase) {
        try {
          const { error: dbErr } = await supabase.from('tickets').insert({
            ticket_number: ticketId,
            qr_code_value: qrPayload,
            qr_signature: cryptoSig,
            event_id: currentEvent.id,
            category_id: currentCategory.id,
            client_name: clientName.trim(),
            client_phone: clientPhone.trim(),
            status: 'valid',
            issued_at: nowIso,
            scan_count: 0,
            wristband_given: false,
          });

          if (dbErr) {
            console.warn('Notice insertion Supabase tickets (continuation locale):', dbErr.message);
          }
        } catch (_supaErr) {
          console.warn('Exception Supabase tickets:', _supaErr);
        }
      }

      setGeneratedTicket(newTicket);
      onTicketGenerated(newTicket);
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la génération du billet.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div id="generate-ticket-screen" className="max-w-3xl mx-auto space-y-6 pb-12">
      {/* Top Header Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={onCancel}
          className="flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour
        </button>
        <span className="text-xs text-emerald-700 font-mono font-bold">Émission Pass VIP Sécurisé</span>
      </div>

      {!generatedTicket ? (
        /* Ticket Generator Form */
        <div className="p-6 md:p-8 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-6">
          <div className="flex items-center gap-3.5 pb-4 border-b border-slate-100">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200">
              <TicketIcon className="w-6 h-6 stroke-[2.5]" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 font-heading">Générer un Pass VIP QR</h1>
              <p className="text-xs text-slate-500">Émission officielle avec signature cryptographique & envoi WhatsApp 🇨🇮</p>
            </div>
          </div>

          {error && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {error}
            </div>
          )}

          <form onSubmit={handleGenerate} className="space-y-5">
            {/* 1. Sélection de l'événement */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                1. Sélectionner l'événement
              </label>
              <select
                id="select-event-for-ticket"
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
                className="w-full px-4 py-3.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-emerald-600 transition-all font-medium cursor-pointer"
                required
              >
                {events.map((evt) => (
                  <option key={evt.id} value={evt.id}>
                    {evt.title} ({evt.city} — {evt.date})
                  </option>
                ))}
              </select>
            </div>

            {/* 2. Catégorie de Billet */}
            {currentEvent && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  2. Type de Pass & Tarif FCFA
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {currentEvent.categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryId(cat.id)}
                      className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                        categoryId === cat.id
                          ? 'bg-emerald-50/60 border-emerald-600 text-slate-900 shadow-xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <span className="text-xs font-bold text-slate-900">{cat.name}</span>
                      <span className="text-sm font-extrabold text-emerald-700 mt-2">
                        {formatFCFA(cat.priceFCFA)}
                      </span>
                      <span className="text-[10px] text-slate-500 mt-0.5">
                        {cat.soldQuantity} / {cat.totalQuantity} vendus
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 3. Infos Client */}
            <div className="space-y-4 pt-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  3. Nom & Prénom du Titulaire
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    id="ticket-client-name"
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Ex: Konan Yao Stéphane"
                    className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 transition-all font-medium"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  4. Téléphone WhatsApp du Titulaire (+225)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-emerald-700">
                    <Phone className="w-4 h-4" />
                  </div>
                  <input
                    id="ticket-client-phone"
                    type="text"
                    value={clientPhone}
                    onChange={(e) => handlePhoneChange(e.target.value)}
                    placeholder="+225 07 01 02 03 04"
                    className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-emerald-700 font-mono font-bold focus:outline-none focus:border-emerald-600 transition-all"
                    required
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  Un message pré-rempli avec le pass QR officiel pourra être transmis directement par WhatsApp.
                </p>
              </div>
            </div>

            {/* Submit Button */}
            <button
              id="btn-generate-ticket-submit"
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-sm shadow-xs transition-all flex items-center justify-center gap-2 mt-4 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <>
                  <Sparkles className="w-5 h-5 stroke-[2.5]" />
                  Générer le Billet Sécurisé (Signé SHA-256)
                </>
              )}
            </button>
          </form>
        </div>
      ) : (
        /* Display Generated Ticket Card Screen */
        <div className="space-y-6 animate-in fade-in zoom-in-95 duration-200">
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-between shadow-xs">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              Pass officiel généré avec succès pour {generatedTicket.clientName} !
            </span>
            <button
              id="btn-new-ticket"
              onClick={() => setGeneratedTicket(null)}
              className="text-emerald-700 hover:underline font-bold cursor-pointer"
            >
              + Nouveau Pass
            </button>
          </div>

          <TicketCard ticket={generatedTicket} />
        </div>
      )}
    </div>
  );
};
