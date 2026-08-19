import React, { useEffect, useState } from 'react';
import { triggerHaptic } from '../utils/audio';
import {
  Check,
  X,
  AlertTriangle,
  RefreshCw,
  Clock,
  User,
  Tag,
  Calendar,
  ShieldAlert,
  ArrowRight,
  Copy,
  CheckCircle2,
  HelpCircle,
  AlertCircle,
  ScanLine,
  Crown,
  Sparkles,
  Star,
} from 'lucide-react';

export interface ScanResultData {
  type: 'SUCCESS' | 'ALREADY_USED' | 'INVALID' | 'ERROR';
  ticketCode: string;
  name?: string;
  eventName?: string;
  category?: string;
  priceFCFA?: number;
  message?: string;
  validationTime?: string;
  firstScannedAt?: string;
  firstScannedBy?: string;
  errorCode?: string;
  errorMessage?: string;
  errorDetails?: string;
  errorHint?: string;
  codeScanned?: string;
  timestamp?: string;
  rawResponse?: string;
  wristbandGiven?: boolean;
  wristbandGivenAt?: string;
  wristbandGivenBy?: string;
}

interface ScanFeedbackOverlayProps {
  isVerifying: boolean;
  scanResult: ScanResultData | null;
  onDismiss: () => void;
  onRetry: () => void;
  onGiveWristband?: (ticketCode: string) => void;
}

/**
 * Helper to detect if category corresponds to VIP / Prestige / Loge / Gold pass
 */
export const isVipCategory = (categoryName?: string, ticketCode?: string): boolean => {
  const target = `${categoryName || ''} ${ticketCode || ''}`.toLowerCase().trim();
  if (!target) return false;
  return (
    target.includes('vip') ||
    target.includes('vvip') ||
    target.includes('prestige') ||
    target.includes('gold') ||
    target.includes('carré or') ||
    target.includes('carre or') ||
    target.includes('diamond') ||
    target.includes('diamant') ||
    target.includes('privilege') ||
    target.includes('privilège') ||
    target.includes('backstage') ||
    target.includes('loge')
  );
};

export const ScanFeedbackOverlay: React.FC<ScanFeedbackOverlayProps> = ({
  isVerifying,
  scanResult,
  onDismiss,
  onRetry,
  onGiveWristband,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [countdownProgress, setCountdownProgress] = useState(100);
  const [localWristbandGiven, setLocalWristbandGiven] = useState(false);
  const [isHandingWristband, setIsHandingWristband] = useState(false);

  const isVip = isVipCategory(scanResult?.category, scanResult?.ticketCode);
  const wristbandGiven = localWristbandGiven || scanResult?.wristbandGiven || false;

  useEffect(() => {
    if (scanResult) {
      setLocalWristbandGiven(scanResult.wristbandGiven || false);
    }
  }, [scanResult]);

  // Détermination du statut visible et du type pour les retours haptiques
  const visible = isVerifying || scanResult !== null;
  const overlayType = isVerifying
    ? 'loading'
    : scanResult?.type === 'SUCCESS'
    ? 'success'
    : scanResult?.type === 'ALREADY_USED'
    ? 'already_scanned'
    : scanResult?.type === 'INVALID' || scanResult?.type === 'ERROR'
    ? 'error'
    : null;

  // Effet de vibration haptique selon l'état affiché
  useEffect(() => {
    if (!visible || !overlayType) return;

    switch (overlayType) {
      case 'loading':
        triggerHaptic(10);
        break;
      case 'success':
        if (isVip) {
          triggerHaptic([80, 50, 80, 50, 120]);
        } else {
          triggerHaptic([40, 30, 40]);
        }
        break;
      case 'error':
        triggerHaptic([80, 50, 80]);
        break;
      case 'already_scanned':
        triggerHaptic([50, 40, 50, 40, 50]);
        break;
    }
  }, [overlayType, visible, isVip]);

  // Auto-dismiss countdown (VIP: 5.5s to give staff time to hand wristband, Normal: 2.5s)
  useEffect(() => {
    if (!scanResult || scanResult.type !== 'SUCCESS') {
      setCountdownProgress(100);
      return;
    }

    const duration = isVip ? 5500 : 2500;
    const intervalMs = 25;
    const step = (intervalMs / duration) * 100;
    let current = 100;

    const timer = setInterval(() => {
      current -= step;
      if (current <= 0) {
        clearInterval(timer);
        setCountdownProgress(0);
        onDismiss();
      } else {
        setCountdownProgress(current);
      }
    }, intervalMs);

    return () => {
      clearInterval(timer);
    };
  }, [scanResult, onDismiss, isVip]);

  const handleGiveWristbandClick = () => {
    if (wristbandGiven || !scanResult) return;
    setIsHandingWristband(true);
    setLocalWristbandGiven(true);
    if (onGiveWristband) {
      onGiveWristband(scanResult.ticketCode);
    }
    setTimeout(() => {
      setIsHandingWristband(false);
    }, 400);
  };

  const handleCopyCode = (code?: string) => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  if (!isVerifying && !scanResult) {
    return null;
  }

  return (
    <div className="absolute inset-0 z-30 transition-all duration-200">
      {/* 1. ÉTAT DE CHARGEMENT (VÉRIFICATION EN COURS) */}
      {isVerifying && (
        <div
          className="absolute inset-0 z-30 bg-black/90 backdrop-blur-sm rounded-3xl flex flex-col items-center justify-center text-center p-6 space-y-4 animate-in fade-in duration-150"
        >
          {/* Spinner circulaire néon avec lueur */}
          <div className="relative w-20 h-20 flex items-center justify-center">
            {/* Pulsing halo */}
            <div className="absolute inset-0 rounded-full bg-pink-500/25 blur-lg animate-pulse" />
            
            {/* Spinning loader */}
            <div className="w-16 h-16 rounded-full border-4 border-purple-950 border-t-pink-500 border-r-purple-500 animate-spin" />
            
            {/* Center scan icon */}
            <ScanLine className="w-6 h-6 text-pink-400 absolute animate-pulse" />
          </div>

          {/* Textes de chargement */}
          <div className="space-y-1.5 max-w-xs">
            <h3 className="text-lg font-black text-white tracking-wide font-heading">
              Vérification en cours…
            </h3>
            <p className="text-xs text-purple-200/80 font-medium flex items-center justify-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-pink-500 animate-ping" />
              <span>Interrogation de la base de données</span>
            </p>
          </div>
        </div>
      )}

      {/* 2A. ÉTAT SUCCÈS VIP (ACCÈS VIP VALIDÉ - GRAND BADGE ET ANIMATION FORTE) */}
      {!isVerifying && scanResult && scanResult.type === 'SUCCESS' && isVip && (
        <div
          className="absolute inset-0 z-30 bg-[#0E0918]/95 backdrop-blur-md border-4 border-amber-400 sm:border-pink-500 rounded-3xl flex flex-col items-center justify-between p-5 sm:p-6 text-center shadow-[0_0_60px_rgba(245,158,11,0.45),0_0_90px_rgba(236,72,153,0.35)] overflow-y-auto no-scrollbar animate-in zoom-in-95 duration-200"
        >
          {/* Top VIP Beacon with Animated Pulsing Halo */}
          <div className="w-full flex flex-col items-center space-y-3 pt-1">
            {/* Super Grand Badge VIP with Gold / Neon Pink Glow */}
            <div className="relative flex items-center justify-center my-1">
              {/* Pulsing multi-colored halo */}
              <div
                className="absolute -inset-6 rounded-full bg-gradient-to-r from-amber-400 via-pink-500 to-yellow-300 blur-2xl opacity-70 animate-pulse"
              />

              {/* Rotating golden dash ring */}
              <div
                className="absolute -inset-3.5 rounded-full border-2 border-dashed border-amber-300/60 animate-spin"
                style={{ animationDuration: '10s' }}
              />

              {/* Main VIP Badge Capsule */}
              <div
                className="relative px-7 py-2.5 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-pink-500 text-black font-black flex items-center gap-2.5 shadow-[0_0_35px_rgba(251,191,36,0.9)] border-2 border-white cursor-default select-none transition-transform"
              >
                <Crown className="w-7 h-7 text-black fill-black animate-bounce" />
                <span className="text-2xl sm:text-3xl tracking-widest font-black uppercase font-heading drop-shadow-sm">
                  VIP
                </span>
                <Sparkles className="w-6 h-6 text-black fill-black" />
              </div>
            </div>

            {/* VIP Prominent Headline */}
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500/25 to-pink-500/25 border border-amber-400/50 text-[11px] font-black text-amber-300 uppercase tracking-widest shadow-[0_0_12px_rgba(251,191,36,0.3)]">
                <Star className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400 animate-spin" style={{ animationDuration: '6s' }} />
                ESPACE PRIVILÈGE • ACCÈS COUPE-FILE
              </span>
              <h2 className="text-2xl sm:text-3xl font-black bg-gradient-to-r from-yellow-300 via-amber-400 to-pink-400 bg-clip-text text-transparent tracking-tight uppercase drop-shadow-[0_0_20px_rgba(251,191,36,0.7)] font-heading">
                ACCÈS VIP VALIDÉ
              </h2>
            </div>
          </div>

          {/* VIP WRISTBAND MANAGEMENT SECTION */}
          <div className="w-full max-w-sm my-1 p-3 rounded-2xl bg-gradient-to-br from-[#1C122C] via-[#221538] to-[#170E24] border-2 border-amber-400 shadow-[0_0_25px_rgba(245,158,11,0.4)] text-left space-y-2.5">
            {/* Header: REMETTRE LE BRACELET VIP */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-amber-400 animate-ping" />
                <span className="text-xs sm:text-sm font-black text-amber-300 uppercase tracking-wider font-heading flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-400 fill-amber-400" />
                  REMETTRE LE BRACELET VIP
                </span>
              </div>
              <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border uppercase ${
                wristbandGiven
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50 shadow-[0_0_8px_rgba(16,185,129,0.3)]'
                  : 'bg-amber-500/20 text-amber-300 border-amber-400/50 shadow-[0_0_8px_rgba(245,158,11,0.3)] animate-pulse'
              }`}>
                {wristbandGiven ? '✓ Bracelet remis' : '⏳ À remettre'}
              </span>
            </div>

            <p className="text-[11px] text-amber-200/80 leading-tight">
              {wristbandGiven
                ? 'Ce client VIP a déjà reçu son bracelet officiel. La distribution est verrouillée.'
                : 'Veuillez remettre immédiatement le bracelet tissu/silicone VIP au porteur de ce pass.'}
            </p>

            {/* ACTION BUTTON: "Bracelet remis" */}
            <div className="pt-1">
              {!wristbandGiven ? (
                <button
                  type="button"
                  onClick={handleGiveWristbandClick}
                  disabled={isHandingWristband}
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 hover:brightness-110 active:scale-98 text-black font-black text-xs sm:text-sm shadow-[0_0_20px_rgba(251,191,36,0.6)] flex items-center justify-center gap-2 transition-all cursor-pointer border-2 border-white"
                >
                  <Sparkles className="w-4 h-4 fill-black" />
                  <span>Bracelet remis</span>
                  <Check className="w-4 h-4 stroke-[3]" />
                </button>
              ) : (
                <div className="w-full py-2.5 px-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 font-extrabold text-xs flex items-center justify-center gap-2 shadow-inner">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Bracelet remis (Impossible de le remettre une 2e fois)</span>
                </div>
              )}
            </div>
          </div>

          {/* VIP Ticket Information Card */}
          <div className="w-full max-w-sm my-2 bg-[#171026] border border-amber-400/35 rounded-2xl p-4 text-left space-y-2.5 shadow-inner">
            {/* Nom de l'acheteur */}
            <div className="flex items-center justify-between border-b border-amber-500/20 pb-2">
              <span className="text-[11px] font-bold text-amber-200/70 uppercase flex items-center gap-1.5">
                <User className="w-4 h-4 text-amber-400" /> Nom de l'acheteur
              </span>
              <span className="text-sm sm:text-base font-black text-white bg-amber-400/10 px-2.5 py-0.5 rounded-lg border border-amber-400/30 truncate max-w-[190px]">
                {scanResult.name || 'Client VIP Titulaire'}
              </span>
            </div>

            {/* Catégorie du billet */}
            <div className="flex items-center justify-between border-b border-amber-500/20 pb-2">
              <span className="text-[11px] font-bold text-amber-200/70 uppercase flex items-center gap-1.5">
                <Tag className="w-4 h-4 text-pink-400" /> Catégorie du billet
              </span>
              <span className="px-3 py-1 rounded-xl bg-gradient-to-r from-amber-400 to-pink-500 text-black text-xs font-black shadow-[0_0_10px_rgba(251,191,36,0.3)] uppercase tracking-wide flex items-center gap-1.5">
                <Crown className="w-3.5 h-3.5 fill-black" />
                {scanResult.category || 'Pass VIP All-Access'}
                {scanResult.priceFCFA ? ` • ${scanResult.priceFCFA.toLocaleString('fr-FR')} F` : ''}
              </span>
            </div>

            {/* Événement */}
            <div className="flex items-center justify-between border-b border-amber-500/20 pb-2">
              <span className="text-[11px] font-bold text-amber-200/70 uppercase flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-amber-400" /> Événement
              </span>
              <span className="text-xs font-bold text-white/90 text-right truncate max-w-[170px]">
                {scanResult.eventName || 'Soirée / Événement'}
              </span>
            </div>

            {/* Heure de validation */}
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-amber-200/70 uppercase flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-400" /> Heure de validation
              </span>
              <span className="text-xs font-mono font-bold text-amber-300">
                {scanResult.validationTime || new Date().toLocaleTimeString('fr-FR')}
              </span>
            </div>
          </div>

          {/* Footer with Auto-dismiss countdown & VIP Continue button */}
          <div className="w-full max-w-sm space-y-2">
            {/* Auto-dismiss progress bar */}
            <div className="space-y-1">
              <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-gradient-to-r from-amber-400 via-pink-500 to-yellow-300 h-full transition-all duration-75 ease-linear rounded-full shadow-[0_0_10px_#F59E0B]"
                  style={{ width: `${countdownProgress}%` }}
                />
              </div>
              <p className="text-[10px] font-mono text-amber-200/60 flex items-center justify-between px-1">
                <span>Passage VIP automatique</span>
                <span>3.2s</span>
              </p>
            </div>

            {/* Manual continue button */}
            <button
              type="button"
              onClick={onDismiss}
              className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-pink-500 hover:brightness-110 active:scale-95 text-black font-black text-xs shadow-lg shadow-amber-500/30 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <span>Continuer le scan</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 2B. ÉTAT SUCCÈS STANDARD (BILLET NORMAL - MESSAGE SIMPLE "BILLET VALIDE" EN VERT) */}
      {!isVerifying && scanResult && scanResult.type === 'SUCCESS' && !isVip && (
        <div
          className="absolute inset-0 z-30 bg-black/92 backdrop-blur-md border-4 border-[#00C853] rounded-3xl flex flex-col items-center justify-between p-5 sm:p-6 text-center shadow-[0_0_40px_rgba(0,200,83,0.35)] overflow-y-auto no-scrollbar animate-in zoom-in-95 duration-200"
        >
          {/* Top Status & Green Check Icon */}
          <div className="w-full flex flex-col items-center space-y-3 pt-1">
            {/* Animated Large Green Check Icon */}
            <div
              className="w-18 h-18 sm:w-20 sm:h-20 rounded-full bg-[#00C853] text-black flex items-center justify-center shadow-[0_0_30px_rgba(0,200,83,0.7)] border-4 border-emerald-200 transition-transform"
            >
              <Check className="w-11 h-11 sm:w-12 sm:h-12 stroke-[3.5]" />
            </div>

            {/* Main Title: Billet valide */}
            <div className="space-y-0.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#00C853]/20 border border-[#00C853]/40 text-[10px] font-black text-[#00C853] uppercase tracking-widest">
                Entrée Autorisée
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-[#00C853] tracking-tight uppercase font-heading">
                Billet valide
              </h2>
            </div>
          </div>

          {/* Ticket Information Card for Standard Ticket */}
          <div className="w-full max-w-sm my-3 bg-[#111814] border border-[#00C853]/30 rounded-2xl p-3.5 text-left space-y-2.5 shadow-inner">
            {/* Nom de l'acheteur */}
            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <span className="text-[11px] font-bold text-white/50 uppercase flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[#00C853]" /> Nom de l'acheteur
              </span>
              <span className="text-xs sm:text-sm font-black text-white truncate max-w-[180px]">
                {scanResult.name || 'Titulaire du billet'}
              </span>
            </div>

            {/* Catégorie du billet */}
            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <span className="text-[11px] font-bold text-white/50 uppercase flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#00C853]" /> Catégorie du billet
              </span>
              <span className="px-2.5 py-0.5 rounded-lg bg-[#00C853]/20 border border-[#00C853]/40 text-[#00C853] text-xs font-black">
                {scanResult.category || 'Standard'}
                {scanResult.priceFCFA ? ` • ${scanResult.priceFCFA.toLocaleString('fr-FR')} F` : ''}
              </span>
            </div>

            {/* Événement */}
            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <span className="text-[11px] font-bold text-white/50 uppercase flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#00C853]" /> Événement
              </span>
              <span className="text-xs font-bold text-white/90 text-right truncate max-w-[170px]">
                {scanResult.eventName || 'Événement actif'}
              </span>
            </div>

            {/* Heure de validation */}
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-white/50 uppercase flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#00C853]" /> Heure de validation
              </span>
              <span className="text-xs font-mono font-bold text-emerald-300">
                {scanResult.validationTime || new Date().toLocaleTimeString('fr-FR')}
              </span>
            </div>
          </div>

          {/* Footer with 2.5s Auto-dismiss countdown & button */}
          <div className="w-full max-w-sm space-y-2">
            {/* Auto-dismiss progress bar */}
            <div className="space-y-1">
              <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-[#00C853] h-full transition-all duration-75 ease-linear rounded-full shadow-[0_0_8px_#00C853]"
                  style={{ width: `${countdownProgress}%` }}
                />
              </div>
              <p className="text-[10px] font-mono text-white/50 flex items-center justify-between px-1">
                <span>Passage suivant automatique</span>
                <span>2.5s</span>
              </p>
            </div>

            {/* Manual continue button */}
            <button
              type="button"
              onClick={onDismiss}
              className="w-full py-2.5 px-4 rounded-2xl bg-[#00C853] hover:bg-emerald-400 active:scale-95 text-black font-black text-xs shadow-lg shadow-[#00C853]/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <span>Continuer</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 3. ÉTAT ERREUR (TICKET INVALIDE) */}
      {!isVerifying && scanResult && (scanResult.type === 'INVALID' || scanResult.type === 'ERROR') && (
        <div
          className="absolute inset-0 z-30 bg-black/95 backdrop-blur-md border-4 border-rose-500 rounded-3xl flex flex-col items-center justify-between p-5 sm:p-6 text-center shadow-[0_0_40px_rgba(244,63,94,0.35)] overflow-y-auto no-scrollbar animate-in zoom-in-95 duration-200"
        >
          {/* Top Status & Animated ✕ Icon */}
          <div className="w-full flex flex-col items-center space-y-3 pt-1">
            <div
              className="w-18 h-18 sm:w-20 sm:h-20 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-[0_0_30px_rgba(244,63,94,0.7)] border-4 border-rose-300"
            >
              <X className="w-11 h-11 sm:w-12 sm:h-12 stroke-[3.5]" />
            </div>

            {/* Main Title: TICKET INVALIDE */}
            <div className="space-y-0.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-[10px] font-black text-rose-300 uppercase tracking-widest">
                Accès Refusé
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-rose-400 tracking-tight uppercase font-heading">
                TICKET INVALIDE
              </h2>
            </div>
          </div>

          {/* Precise Error Box */}
          <div className="w-full max-w-sm my-3 bg-rose-950/40 border border-rose-500/30 rounded-2xl p-3.5 text-left space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
              <div className="space-y-1 w-full">
                <p className="text-[11px] font-bold text-rose-200 uppercase tracking-wide">
                  Motif du rejet :
                </p>
                <p className="text-xs font-semibold text-white/90 leading-relaxed break-words">
                  {scanResult.errorMessage || scanResult.message || 'Ticket introuvable ou invalide.'}
                </p>
              </div>
            </div>

            {/* Code scanné */}
            {scanResult.ticketCode && (
              <div className="pt-2 border-t border-rose-500/20 flex items-center justify-between text-[11px] font-mono text-white/60">
                <span>Code : <strong className="text-white">{scanResult.ticketCode}</strong></span>
                <button
                  type="button"
                  onClick={() => handleCopyCode(scanResult.ticketCode)}
                  className="text-white/50 hover:text-white flex items-center gap-1 cursor-pointer"
                  title="Copier le code"
                >
                  {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedCode ? 'Copié' : 'Copier'}</span>
                </button>
              </div>
            )}

            {/* Conseil de résolution si disponible */}
            {scanResult.errorHint && (
              <div className="pt-1 text-[10px] text-amber-200/90 leading-normal bg-amber-500/10 p-2 rounded-xl border border-amber-500/20 flex items-start gap-1.5">
                <HelpCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                <span>{scanResult.errorHint}</span>
              </div>
            )}
          </div>

          {/* Action Button: Réessayer */}
          <div className="w-full max-w-sm space-y-2">
            <button
              type="button"
              onClick={onRetry}
              className="w-full py-3 px-4 rounded-2xl bg-rose-600 hover:bg-rose-500 active:scale-95 text-white font-black text-xs shadow-lg shadow-rose-600/30 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 stroke-[2.5]" />
              <span>Réessayer</span>
            </button>
          </div>
        </div>
      )}

      {/* 4. ÉTAT DÉJÀ SCANNÉ */}
      {!isVerifying && scanResult && scanResult.type === 'ALREADY_USED' && (
        <div
          className="absolute inset-0 z-30 bg-black/95 backdrop-blur-md border-4 border-amber-500 rounded-3xl flex flex-col items-center justify-between p-5 sm:p-6 text-center shadow-[0_0_40px_rgba(245,158,11,0.35)] overflow-y-auto no-scrollbar animate-in zoom-in-95 duration-200"
        >
          {/* Top Status & Animated Warning Icon */}
          <div className="w-full flex flex-col items-center space-y-3 pt-1">
            <div
              className="w-18 h-18 sm:w-20 sm:h-20 rounded-full bg-amber-500 text-black flex items-center justify-center shadow-[0_0_30px_rgba(245,158,11,0.7)] border-4 border-amber-200"
            >
              <AlertTriangle className="w-11 h-11 sm:w-12 sm:h-12 stroke-[3]" />
            </div>

            {/* Main Title: DÉJÀ SCANNÉ */}
            <div className="space-y-0.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-[10px] font-black text-amber-300 uppercase tracking-widest">
                Utilisation Antérieure Détectée
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-amber-400 tracking-tight uppercase font-heading">
                DÉJÀ SCANNÉ
              </h2>
            </div>
          </div>

          {/* Information Card about First Scan */}
          <div className="w-full max-w-sm my-3 bg-[#1c160d] border border-amber-500/30 rounded-2xl p-3.5 text-left space-y-2.5 shadow-inner">
            {/* Titulaire */}
            {scanResult.name && (
              <div className="flex items-center justify-between border-b border-white/5 pb-2">
                <span className="text-[11px] font-bold text-white/50 uppercase flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-amber-400" /> Titulaire
                </span>
                <span className="text-xs font-black text-white truncate max-w-[170px]">
                  {scanResult.name}
                </span>
              </div>
            )}

            {/* Date et heure du premier scan */}
            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <span className="text-[11px] font-bold text-white/50 uppercase flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-400" /> Premier scan
              </span>
              <span className="text-xs font-mono font-bold text-amber-300">
                {scanResult.firstScannedAt || scanResult.validationTime || 'Précédemment validé'}
              </span>
            </div>

            {/* Qui a scanné le ticket */}
            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <span className="text-[11px] font-bold text-white/50 uppercase flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400" /> Agent de contrôle
              </span>
              <span className="text-xs font-bold text-white/90">
                {scanResult.firstScannedBy || 'Agent Porte A - Entrée'}
              </span>
            </div>

            {/* Avertissement de sécurité */}
            <p className="text-[10px] text-amber-200/80 leading-snug pt-1">
              ⚠ Ce code billet a déjà servi pour franchir le point de contrôle. Le deuxième accès est strictement refusé.
            </p>
          </div>

          {/* Action Button: Fermer */}
          <div className="w-full max-w-sm space-y-2">
            <button
              type="button"
              onClick={onDismiss}
              className="w-full py-3 px-4 rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-95 text-black font-black text-xs shadow-lg shadow-amber-500/30 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <span>Fermer</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

