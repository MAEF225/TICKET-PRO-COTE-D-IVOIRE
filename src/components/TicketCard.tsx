import React, { useEffect, useState, useRef } from 'react';
import { Ticket as TicketType } from '../types';
import { formatFCFA, formatFrenchDate, createWhatsAppTicketLink } from '../utils/formatters';
import { generateQRDataUrl } from '../utils/qrUtils';
import { Share2, Download, Printer, CheckCircle2, ShieldAlert, Sparkles, MapPin, Calendar, Clock, QrCode, Crown, Check } from 'lucide-react';

interface TicketCardProps {
  ticket: TicketType;
  onClose?: () => void;
}

export const TicketCard: React.FC<TicketCardProps> = ({ ticket }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  const isVip =
    ticket.categoryName.toLowerCase().includes('vip') ||
    ticket.id.toLowerCase().includes('vip') ||
    ticket.categoryName.toLowerCase().includes('all-access');

  useEffect(() => {
    generateQRDataUrl(ticket.qrCodeValue, 240).then((url) => setQrDataUrl(url));
  }, [ticket.qrCodeValue]);

  const whatsappUrl = createWhatsAppTicketLink(
    ticket.clientPhone,
    ticket.clientName,
    ticket.eventTitle,
    ticket.eventDate,
    ticket.eventTime,
    ticket.eventLocation,
    ticket.categoryName,
    ticket.id,
    ticket.qrCodeValue
  );

  const handlePrint = () => {
    window.print();
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(whatsappUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="space-y-4 max-w-md mx-auto">
      {/* Visual Pass Card */}
      <div
        ref={cardRef}
        className={`relative overflow-hidden rounded-3xl bg-[#13101E] border ${
          isVip ? 'border-amber-400 shadow-[0_0_40px_rgba(245,158,11,0.35)]' : 'border-purple-500/40 shadow-[0_0_35px_rgba(168,85,247,0.25)]'
        } p-6 text-white`}
      >
        {/* Top Glow Accent Bar */}
        <div
          className={`absolute top-0 left-0 right-0 h-1 ${
            isVip
              ? 'bg-gradient-to-r from-amber-400 via-pink-500 to-yellow-300 shadow-[0_0_10px_#F59E0B]'
              : 'bg-gradient-to-r from-purple-500 via-pink-500 to-cyan-400'
          }`}
        />

        {/* Top Header & Party Badge */}
        <div className="flex items-center justify-between pb-4 border-b border-purple-500/20">
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isVip ? 'bg-amber-400 shadow-[0_0_10px_#F59E0B]' : 'bg-pink-500 shadow-[0_0_10px_#EC4899]'
              } animate-ping`}
            />
            <span
              className={`text-[11px] font-black uppercase tracking-wider ${
                isVip
                  ? 'text-amber-300 font-heading flex items-center gap-1'
                  : 'text-transparent bg-clip-text bg-gradient-to-r from-pink-400 via-purple-300 to-cyan-300'
              }`}
            >
              {isVip && <Crown className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />}
              {isVip ? 'PASS VIP OFFICIEL ALL-ACCESS' : 'VIP PARTY PASS OFFICIEL'}
            </span>
          </div>
          <span
            className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full ${
              isVip
                ? 'bg-amber-500/20 text-amber-300 border border-amber-400/50 shadow-[0_0_10px_rgba(251,191,36,0.3)]'
                : 'bg-purple-500/20 text-purple-300 border border-purple-500/40 shadow-[0_0_10px_rgba(168,85,247,0.3)]'
            }`}
          >
            N° {ticket.id}
          </span>
        </div>

        {/* Event Info */}
        <div className="mt-4 space-y-2">
          <span
            className={`inline-block px-3 py-1 rounded-xl text-xs font-black border ${
              isVip
                ? 'bg-gradient-to-r from-amber-400 to-pink-500 text-black border-white shadow-[0_0_15px_rgba(251,191,36,0.4)]'
                : 'bg-gradient-to-r from-purple-600/30 to-pink-600/30 text-pink-300 border-pink-500/40 shadow-[0_0_12px_rgba(236,72,153,0.25)]'
            }`}
          >
            {ticket.categoryName.toUpperCase()} — {formatFCFA(ticket.priceFCFA)}
          </span>
          <h3 className="text-xl font-extrabold text-white leading-snug tracking-tight font-heading">
            {ticket.eventTitle}
          </h3>

          <div className="pt-2 space-y-1.5 text-xs text-purple-200/70 font-medium">
            <div className="flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
              <span>{formatFrenchDate(ticket.eventDate)}</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
              <span>{ticket.eventTime} GMT</span>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 text-pink-400 flex-shrink-0" />
              <span className="truncate">{ticket.eventLocation}</span>
            </div>
          </div>
        </div>

        {/* VIP INSTRUCTION BANNER (CÔTÉ CLIENT) */}
        {isVip && (
          <div className="mt-4 p-3 rounded-2xl bg-gradient-to-r from-amber-500/20 via-pink-500/20 to-purple-500/20 border border-amber-400/60 shadow-[0_0_20px_rgba(251,191,36,0.25)] space-y-1">
            <div className="flex items-center gap-2 text-amber-300 text-xs font-black uppercase tracking-wide font-heading">
              <Sparkles className="w-4 h-4 text-amber-400 fill-amber-400 animate-pulse" />
              <span>Accueil & Bracelet VIP</span>
            </div>
            <p className="text-xs text-amber-100/90 font-bold leading-snug">
              Présentez ce billet à l’accueil VIP pour retirer votre bracelet.
            </p>
            {ticket.wristbandGiven && (
              <div className="mt-1 flex items-center gap-1.5 text-[10px] font-black text-emerald-300 bg-emerald-500/20 px-2 py-0.5 rounded-md border border-emerald-400/40 w-fit">
                <Check className="w-3 h-3 stroke-[3]" />
                <span>Bracelet VIP déjà retiré</span>
              </div>
            )}
          </div>
        )}

        {/* Divider cutouts */}
        <div className="relative my-5 flex items-center justify-between">
          <div className="w-5 h-8 bg-[#0A0A0A] rounded-r-full -ml-6 border-r border-y border-purple-500/30" />
          <div className="border-b border-dashed border-purple-500/30 w-full mx-2" />
          <div className="w-5 h-8 bg-[#0A0A0A] rounded-l-full -mr-6 border-l border-y border-purple-500/30" />
        </div>

        {/* Client & QR Code Section */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <div className="space-y-3">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-purple-300/50 font-semibold">Titulaire</p>
              <p className="text-base font-extrabold text-white truncate">{ticket.clientName}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-purple-300/50 font-semibold">Téléphone WhatsApp</p>
              <p className="text-xs font-mono font-bold text-pink-400">{ticket.clientPhone}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-purple-300/50 font-semibold">Statut du billet</p>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg mt-0.5 ${
                  ticket.status === 'valid'
                    ? 'bg-purple-500/20 text-purple-200 border border-purple-500/50 shadow-[0_0_12px_rgba(168,85,247,0.3)]'
                    : 'bg-rose-500/20 text-rose-300 border border-rose-500/50 shadow-[0_0_12px_rgba(244,63,94,0.3)]'
                }`}
              >
                {ticket.status === 'valid' ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" /> PASS VALIDE
                  </>
                ) : (
                  <>
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-400" /> DÉJÀ UTILISÉ
                  </>
                )}
              </span>
            </div>
          </div>

          {/* QR Code */}
          <div className="flex flex-col items-center justify-center p-3 rounded-2xl bg-white border-2 border-pink-500 shadow-[0_0_20px_rgba(236,72,153,0.4)]">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="QR Code Billet" className="w-36 h-36 object-contain" />
            ) : (
              <div className="w-36 h-36 bg-slate-100 flex items-center justify-center text-slate-400">
                <QrCode className="w-8 h-8 animate-spin text-purple-600" />
              </div>
            )}
            <p className="text-[9px] font-mono text-slate-900 font-bold mt-1 text-center truncate max-w-[140px]">
              {ticket.id}
            </p>
          </div>
        </div>

        {/* Footer Security Watermark */}
        <div className="mt-5 pt-3 border-t border-purple-500/20 flex items-center justify-between text-[10px] text-purple-300/40 font-medium">
          <span className="flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-pink-400" /> Ticket Pro Nightlife CI
          </span>
          <span className="font-mono text-cyan-400/70">Anti-fraude 2026</span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="space-y-2">
        {/* Primary WhatsApp Action */}
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-pink-500 via-purple-600 to-pink-600 hover:brightness-110 text-white font-black text-sm shadow-[0_0_25px_rgba(236,72,153,0.5)] transition-all flex items-center justify-center gap-2 group cursor-pointer"
        >
          <Share2 className="w-5 h-5 group-hover:rotate-12 transition-transform stroke-[2.5]" />
          Envoyer par WhatsApp ({ticket.clientPhone})
        </a>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={handleCopyLink}
            className="py-2.5 px-3 rounded-xl bg-[#13101E] border border-purple-500/30 hover:border-pink-500/50 hover:bg-purple-500/10 text-purple-200 font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
          >
            {copied ? 'Lien Copié !' : 'Copier lien WhatsApp'}
          </button>
          <button
            onClick={handlePrint}
            className="py-2.5 px-3 rounded-xl bg-[#13101E] border border-purple-500/30 hover:border-pink-500/50 hover:bg-purple-500/10 text-purple-200 font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
          >
            <Printer className="w-4 h-4 text-cyan-400" /> Imprimer / PDF
          </button>
        </div>
      </div>
    </div>
  );
};
