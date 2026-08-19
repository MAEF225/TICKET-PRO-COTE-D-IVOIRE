import React, { useEffect, useRef, useState, useCallback } from 'react';
import jsQR from 'jsqr';
import confetti from 'canvas-confetti';
import { Event, ScanLog, Ticket } from '../types';
import { playAlreadyUsedSound, playInvalidSound, playSuccessSound, playVipSound, playWristbandSuccessSound } from '../utils/audio';
import { parseScannedQR } from '../utils/qrUtils';
import { storage } from '../services/storage';
import {
  getSupabaseClient,
  resolveSupabaseConfig,
  saveCustomSupabaseCredentials,
} from '../services/supabase';
import { exportScanLogsToCSV } from '../utils/exportCsv';
import { offlineQueue } from '../services/offlineQueue';
import { ScanFeedbackOverlay, ScanResultData, isVipCategory } from '../components/ScanFeedbackOverlay';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ShieldAlert,
  AlertTriangle,
  RefreshCw,
  Upload,
  ScanLine,
  Users,
  ArrowLeft,
  Terminal,
  AlertCircle,
  Copy,
  Check,
  ServerCrash,
  WifiOff,
  HelpCircle,
  Activity,
  Code2,
  Settings,
  Database,
  Smartphone,
  Sparkles,
  Play,
  RotateCcw,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  History,
  Search,
  CheckCheck,
  XCircle,
  Crown,
  Calendar,
  Clock,
} from 'lucide-react';

interface ScannerViewProps {
  events: Event[];
  tickets: Ticket[];
  scanLogs: ScanLog[];
  selectedEventId?: string;
  onScanVerified: (
    ticketId: string,
    eventId: string,
    result: 'SUCCESS' | 'ALREADY_USED' | 'INVALID',
    scannedTicket?: Ticket
  ) => void;
  onCancel: () => void;
  onOpenSupabaseModal?: () => void;
}

export const ScannerView: React.FC<ScannerViewProps> = ({
  events,
  tickets,
  scanLogs,
  selectedEventId,
  onScanVerified,
  onCancel,
  onOpenSupabaseModal,
}) => {
  const [eventId, setEventId] = useState<string>(selectedEventId || events[0]?.id || '');
  const [isScanning, setIsScanning] = useState(true);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<'idle' | 'requesting' | 'running' | 'denied' | 'error'>('idle');
  const [cameraErrorInfo, setCameraErrorInfo] = useState<{
    title: string;
    message: string;
    instructions?: string;
    isDenied?: boolean;
  } | null>(null);

  const isProcessing = useRef(false);
  const scannerRef = useRef<any>(null);
  const manualInputRef = useRef<HTMLInputElement>(null);

  // Loading state (État 1 : Chargement)
  const [isVerifying, setIsVerifying] = useState(false);

  // Scan Result Overlay state (États 2, 3, 4)
  const [scanResult, setScanResult] = useState<ScanResultData | null>(null);

  // Manual input state & diagnostics
  const [manualCode, setManualCode] = useState('TK-TEST-001');
  const [supabaseLog, setSupabaseLog] = useState<string | null>(null);
  const [copiedError, setCopiedError] = useState(false);
  const [copiedRaw, setCopiedRaw] = useState(false);
  const [isTestingPing, setIsTestingPing] = useState(false);
  const [pingStatus, setPingStatus] = useState<{ success: boolean; message: string } | null>(null);
  const [supabaseConfig, setSupabaseConfig] = useState(resolveSupabaseConfig());
  const [showConfigDrawer, setShowConfigDrawer] = useState(false);
  const [customUrl, setCustomUrl] = useState(supabaseConfig.url || '');
  const [customKey, setCustomKey] = useState(supabaseConfig.anonKey || '');

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animFrameIdRef = useRef<number | null>(null);

  const currentEvent = events.find((e) => e.id === eventId);
  const [entriesCount, setEntriesCount] = useState(0);

  // Scan Logs Journal & CSV Export State
  const [filterResult, setFilterResult] = useState<'ALL' | 'SUCCESS' | 'ALREADY_USED' | 'INVALID'>('ALL');
  const [filterEventOnly, setFilterEventOnly] = useState<boolean>(false);
  const [logSearchQuery, setLogSearchQuery] = useState<string>('');
  const [exportNotice, setExportNotice] = useState<{ filename: string; count: number } | null>(null);
  const [copiedLogToken, setCopiedLogToken] = useState<string | null>(null);

  // Export CSV Handler
  const handleExportCSV = () => {
    let logsToExport = scanLogs;
    if (filterEventOnly && eventId) {
      logsToExport = logsToExport.filter((l) => l.eventId === eventId);
    }
    if (filterResult !== 'ALL') {
      logsToExport = logsToExport.filter((l) => l.result === filterResult);
    }
    if (logSearchQuery.trim()) {
      const q = logSearchQuery.toLowerCase();
      logsToExport = logsToExport.filter(
        (l) =>
          l.ticketId?.toLowerCase().includes(q) ||
          l.qrCodeValue.toLowerCase().includes(q) ||
          l.clientName?.toLowerCase().includes(q) ||
          l.categoryName?.toLowerCase().includes(q) ||
          l.message?.toLowerCase().includes(q)
      );
    }

    if (logsToExport.length === 0) {
      if (scanLogs.length > 0) {
        logsToExport = scanLogs;
      } else {
        alert('Aucun scan à exporter dans le journal pour le moment.');
        return;
      }
    }

    const result = exportScanLogsToCSV(logsToExport, events);
    if (result.success) {
      setExportNotice({ filename: result.filename, count: result.count });
      setTimeout(() => setExportNotice(null), 4000);
    }
  };

  const handleCopyLogToken = (token: string) => {
    navigator.clipboard.writeText(token);
    setCopiedLogToken(token);
    setTimeout(() => setCopiedLogToken(null), 2000);
  };

  useEffect(() => {
    const config = resolveSupabaseConfig();
    setSupabaseConfig(config);
    if (config.url) setCustomUrl(config.url);
    if (config.anonKey) setCustomKey(config.anonKey);
  }, []);

  // Copy error report to clipboard
  const handleCopyErrorReport = () => {
    if (!scanResult) return;
    const currentConfig = resolveSupabaseConfig();
    const report = {
      timestamp: scanResult.timestamp,
      ticketCode: scanResult.ticketCode,
      codeScanned: scanResult.codeScanned,
      type: scanResult.type,
      errorCode: scanResult.errorCode || 'N/A',
      errorMessage: scanResult.errorMessage || scanResult.message,
      errorDetails: scanResult.errorDetails || null,
      errorHint: scanResult.errorHint || null,
      rawResponse: scanResult.rawResponse || null,
      targetRPC: 'scan_ticket(p_token)',
      supabaseConfig: {
        resolvedUrl: currentConfig.url,
        projectRef: currentConfig.projectRef,
        isValid: currentConfig.isValid,
        source: currentConfig.source,
      },
    };

    navigator.clipboard.writeText(JSON.stringify(report, null, 2));
    setCopiedError(true);
    setTimeout(() => setCopiedError(false), 2500);
  };

  // Copy raw RPC response to clipboard
  const handleCopyRawResponse = () => {
    if (!scanResult?.rawResponse) return;
    navigator.clipboard.writeText(scanResult.rawResponse);
    setCopiedRaw(true);
    setTimeout(() => setCopiedRaw(false), 2500);
  };

  // Test Supabase Connection Health
  const handleTestConnection = async () => {
    setIsTestingPing(true);
    setPingStatus(null);
    try {
      const supabase = getSupabaseClient();
      const currentConfig = resolveSupabaseConfig();

      if (!supabase || !currentConfig.isValid) {
        setPingStatus({
          success: false,
          message: 'Client non configuré ou paramètres invalides. Cliquez sur "Configurer Supabase".',
        });
        return;
      }

      const startTime = performance.now();
      const { error } = await supabase.from('events').select('id').limit(1);
      const latency = Math.round(performance.now() - startTime);

      if (error && error.code !== 'PGRST116' && error.code !== '42P01') {
        setPingStatus({
          success: false,
          message: `Erreur Supabase [${error.code || 'UNKNOWN'}]: ${error.message} (${latency}ms)`,
        });
      } else {
        setPingStatus({
          success: true,
          message: `Connexion Supabase OK ! URL: ${currentConfig.url} (${latency}ms)`,
        });
      }
    } catch (err: any) {
      setPingStatus({
        success: false,
        message: `Échec ping : ${err?.message || String(err)}`,
      });
    } finally {
      setIsTestingPing(false);
    }
  };

  // Save quick custom credentials in scanner view
  const handleSaveScannerCredentials = (e: React.FormEvent) => {
    e.preventDefault();
    if (customUrl.trim() && customKey.trim()) {
      saveCustomSupabaseCredentials(customUrl.trim(), customKey.trim());
      const updated = resolveSupabaseConfig();
      setSupabaseConfig(updated);
      setShowConfigDrawer(false);
      handleTestConnection();
    }
  };

  // Handle Scan Success - DIRECT SUPABASE RPC CALL WITH LOADING & FEEDBACK OVERLAYS
  const handleScanSuccess = async (decodedText: string) => {
    if (isProcessing.current) return;
    isProcessing.current = true;

    // Trigger State 1 : Loading
    setIsVerifying(true);
    setScanResult(null);

    const parsed = parseScannedQR(decodedText);
    const tokenToSearch = (parsed?.ticketId || decodedText).trim();
    const nowIso = new Date().toISOString();
    const formattedValidationTime = new Date().toLocaleTimeString('fr-FR');

    console.log('--- SCAN DÉBUT ---');
    console.log('Texte brut scanné:', decodedText);
    console.log('Token envoyé à Supabase:', tokenToSearch);

    try {
      const supabase = getSupabaseClient();
      const currentConfig = resolveSupabaseConfig();

      if (!supabase || !currentConfig.isValid) {
        // Simulation d'une micro-latence pour affichage propre de l'overlay de chargement
        await new Promise((resolve) => setTimeout(resolve, 600));

        // Mode local / démo automatique : vérification dans les tickets locaux
        const localTicket = tickets.find(
          (t) =>
            t.id.toLowerCase() === tokenToSearch.toLowerCase() ||
            t.qrCodeValue === decodedText ||
            t.qrCodeValue === tokenToSearch ||
            (parsed?.ticketId && t.id.toLowerCase() === parsed.ticketId.toLowerCase())
        );

        if (localTicket) {
          if (localTicket.status === 'valid') {
            const isVip = isVipCategory(localTicket.categoryName, localTicket.id);
            if (isVip) {
              playVipSound();
              try {
                confetti({
                  particleCount: 90,
                  spread: 80,
                  origin: { y: 0.55 },
                  colors: ['#FFD700', '#F59E0B', '#EC4899', '#D946EF', '#FFFFFF'],
                });
              } catch (_err) {}
            } else {
              playSuccessSound();
              try {
                confetti({
                  particleCount: 50,
                  spread: 60,
                  origin: { y: 0.6 },
                  colors: ['#00C853', '#10b981', '#34d399'],
                });
              } catch (_err) {}
            }

            setIsVerifying(false);
            setScanResult({
              type: 'SUCCESS',
              name: localTicket.clientName,
              eventName: currentEvent?.title || localTicket.eventTitle || 'Concert TicketPro',
              category: localTicket.categoryName,
              priceFCFA: localTicket.priceFCFA,
              ticketCode: localTicket.id,
              validationTime: formattedValidationTime,
              message: isVip ? 'ACCÈS VIP VALIDÉ' : 'Billet valide',
              codeScanned: decodedText,
              timestamp: nowIso,
              wristbandGiven: localTicket.wristbandGiven || false,
              wristbandGivenAt: localTicket.wristbandGivenAt,
              wristbandGivenBy: localTicket.wristbandGivenBy,
            });

            setEntriesCount((prev) => prev + 1);
            onScanVerified(localTicket.id, eventId, 'SUCCESS', localTicket);
            return;
          } else if (localTicket.status === 'used') {
            playAlreadyUsedSound();
            const scannedTime = localTicket.scannedAt
              ? new Date(localTicket.scannedAt).toLocaleTimeString('fr-FR')
              : 'précédemment aujourd\'hui';

            setIsVerifying(false);
            setScanResult({
              type: 'ALREADY_USED',
              name: localTicket.clientName,
              eventName: currentEvent?.title || localTicket.eventTitle || 'Événement TicketPro',
              category: localTicket.categoryName,
              priceFCFA: localTicket.priceFCFA,
              ticketCode: localTicket.id,
              validationTime: formattedValidationTime,
              firstScannedAt: `${scannedTime}`,
              firstScannedBy: localTicket.scannedBy || 'Agent Porte A - Palais',
              message: `Ce billet a déjà été validé à ${scannedTime}`,
              codeScanned: decodedText,
              timestamp: nowIso,
            });

            onScanVerified(localTicket.id, eventId, 'ALREADY_USED', localTicket);
            return;
          }
        }

        // Billet introuvable en local
        playInvalidSound();
        setIsVerifying(false);
        setScanResult({
          type: 'INVALID',
          ticketCode: tokenToSearch,
          message: 'Billet non reconnu dans la base de données.',
          errorMessage: 'Ticket introuvable. Ce code ne correspond à aucun billet valide émis pour cet événement.',
          errorHint: 'Vérifiez si l\'événement sélectionné est le bon ou utilisez la saisie manuelle.',
          codeScanned: decodedText,
          timestamp: nowIso,
        });
        onScanVerified(tokenToSearch, eventId, 'INVALID');
        return;
      }

      // APPEL RPC DIRECT VERS SUPABASE LORSQU'IL EST CONFIGURÉ
      let rpcCall = await supabase.rpc('scan_ticket', {
        p_token: tokenToSearch,
        p_agent_name: 'Agent Contrôle Palais',
      });

      // Fallback si la fonction attend un paramètre nommé différemment
      if (
        rpcCall.error &&
        (rpcCall.error.code === 'PGRST202' ||
          rpcCall.error.code === '42883' ||
          rpcCall.error.message?.toLowerCase().includes('parameter') ||
          rpcCall.error.message?.toLowerCase().includes('argument'))
      ) {
        const altParams = [
          { p_token: tokenToSearch },
          { token: tokenToSearch },
          { p_ticket_code: tokenToSearch },
          { ticket_code: tokenToSearch },
          { p_code: tokenToSearch },
          { code: tokenToSearch },
        ];
        for (const alt of altParams) {
          const retry = await supabase.rpc('scan_ticket', alt);
          if (!retry.error) {
            rpcCall = retry;
            break;
          }
        }
      }

      const { data, error } = rpcCall;

      // Formatage de la réponse brute pour affichage transparent
      const rawResponseString =
        data !== undefined
          ? typeof data === 'object' && data !== null
            ? JSON.stringify(data, null, 2)
            : typeof data === 'string'
            ? data
            : String(data)
          : error
          ? JSON.stringify({ error }, null, 2)
          : 'null';

      setSupabaseLog(rawResponseString);

      // Gestion spécifique des erreurs retournées par Supabase
      if (error) {
        console.warn('Notice Supabase RPC:', error);
        playInvalidSound();

        const errCode = (error as any).code || (error as any).status || 'PGRST_RPC_ERROR';
        const errMsg = error.message || 'Erreur lors de l\'exécution de scan_ticket';
        const errDetails = (error as any).details || (error as any).detail || undefined;
        const errHint =
          (error as any).hint ||
          (errCode === 'PGRST202' || errCode === '42883'
            ? 'La fonction RPC "scan_ticket" n\'existe pas encore dans votre schéma Supabase. Exécutez le script SQL dans Supabase.'
            : errCode === '42501'
            ? 'Droits d\'accès insuffisants (42501). Ajoutez `GRANT EXECUTE ON FUNCTION scan_ticket TO anon, authenticated;`.'
            : undefined);

        setIsVerifying(false);
        setScanResult({
          type: 'ERROR',
          ticketCode: tokenToSearch,
          errorCode: String(errCode),
          message: 'Erreur de connexion Supabase',
          errorMessage: errMsg,
          errorDetails: errDetails,
          errorHint: errHint,
          codeScanned: decodedText,
          timestamp: nowIso,
          rawResponse: rawResponseString,
        });
        onScanVerified(tokenToSearch, eventId, 'INVALID');
        return;
      }

      // Normalisation de la réponse
      let res: any = data;
      if (Array.isArray(res) && res.length > 0) {
        res = res[0];
      }

      if (typeof res === 'string') {
        const trimmed = res.trim();
        if (
          (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
          (trimmed.startsWith('[') && trimmed.endsWith(']'))
        ) {
          try {
            res = JSON.parse(trimmed);
            if (Array.isArray(res) && res.length > 0) res = res[0];
          } catch (_e) {}
        }
      }

      if (res && typeof res === 'object' && 'scan_ticket' in res) {
        const inner = (res as any).scan_ticket;
        if (typeof inner === 'string') {
          const trimmed = inner.trim();
          if (
            (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
            (trimmed.startsWith('[') && trimmed.endsWith(']'))
          ) {
            try {
              res = JSON.parse(trimmed);
            } catch {
              res = inner;
            }
          } else {
            res = inner;
          }
        } else if (typeof inner === 'object' && inner !== null) {
          res = inner;
        }
      }

      // Extraction du statut normalisé
      let extractedStatus = '';
      let buyerName: string | undefined = undefined;
      let eventTitle: string | undefined = currentEvent?.title;
      let categoryName: string | undefined = undefined;
      let priceFCFA: number | undefined = undefined;
      let returnedToken: string = tokenToSearch;
      let scannedTime: string | undefined = undefined;
      let scannedByAgent: string | undefined = undefined;
      let customMessage: string | undefined = undefined;

      if (typeof res === 'string') {
        extractedStatus = res.trim().toLowerCase();
        customMessage = res;
      } else if (typeof res === 'boolean') {
        extractedStatus = res ? 'authorized' : 'invalid';
      } else if (res && typeof res === 'object') {
        extractedStatus = String(
          res.status ||
            res.result ||
            res.state ||
            res.code ||
            (res.authorized === true ? 'authorized' : '') ||
            (res.valid === true ? 'valid' : '') ||
            (res.success === true ? 'authorized' : '') ||
            ''
        )
          .trim()
          .toLowerCase();

        buyerName =
          res.name ||
          res.buyer_name ||
          res.client_name ||
          res.customer_name ||
          res.full_name ||
          res.ticket?.buyer_name ||
          res.ticket?.client_name;

        eventTitle = res.event_title || res.event?.title || currentEvent?.title;

        categoryName =
          res.category ||
          res.category_name ||
          res.ticket_category ||
          res.type ||
          res.ticket?.category_name;

        priceFCFA = res.price_fcfa || res.price || res.ticket?.priceFCFA;

        returnedToken =
          res.token ||
          res.ticket_token ||
          res.ticket_code ||
          res.ticket_id ||
          res.id ||
          res.code ||
          tokenToSearch;

        if (res.scanned_at || res.used_at || res.timestamp) {
          scannedTime = new Date(res.scanned_at || res.used_at || res.timestamp).toLocaleTimeString(
            'fr-FR'
          );
        }
        scannedByAgent = res.scanned_by || res.agent || res.scanner_agent;
        customMessage = res.message || res.msg || res.detail || res.description;
      }

      // Enrichissement local si nécessaire
      const localMatch = tickets.find(
        (t) =>
          t.id.toLowerCase() === returnedToken.toLowerCase() ||
          t.qrCodeValue.toLowerCase() === returnedToken.toLowerCase() ||
          t.id.toLowerCase() === tokenToSearch.toLowerCase()
      );
      if (!buyerName && localMatch) {
        buyerName = localMatch.clientName;
      }
      if (!categoryName && localMatch) {
        categoryName = localMatch.categoryName;
      }
      if (!priceFCFA && localMatch) {
        priceFCFA = localMatch.priceFCFA;
      }
      if (!eventTitle && localMatch) {
        eventTitle = localMatch.eventTitle;
      }
      if (!scannedTime) {
        scannedTime = formattedValidationTime;
      }

      const isAuthorized =
        extractedStatus === 'authorized' ||
        extractedStatus === 'valid' ||
        extractedStatus === 'success' ||
        extractedStatus === 'ok' ||
        extractedStatus === 'valide' ||
        extractedStatus === 'autorisé' ||
        extractedStatus === 'autorise' ||
        extractedStatus === 'true' ||
        extractedStatus.includes('authorized') ||
        extractedStatus.includes('autoris');

      const isAlreadyUsed =
        extractedStatus === 'used' ||
        extractedStatus === 'already_used' ||
        extractedStatus === 'deja_utilise' ||
        extractedStatus === 'déjà utilisé' ||
        extractedStatus.includes('already') ||
        extractedStatus.includes('utilis');

      setIsVerifying(false);

      if (isAuthorized) {
        const isVip = isVipCategory(categoryName, returnedToken);
        if (isVip) {
          playVipSound();
          try {
            confetti({
              particleCount: 90,
              spread: 80,
              origin: { y: 0.55 },
              colors: ['#FFD700', '#F59E0B', '#EC4899', '#D946EF', '#FFFFFF'],
            });
          } catch (_err) {}
        } else {
          playSuccessSound();
          try {
            confetti({
              particleCount: 50,
              spread: 60,
              origin: { y: 0.6 },
              colors: ['#00C853', '#10b981', '#34d399'],
            });
          } catch (_err) {}
        }

        setScanResult({
          type: 'SUCCESS',
          name: buyerName || 'Client Titulaire',
          eventName: eventTitle || 'Événement Officiel',
          category: categoryName || (isVip ? 'Pass VIP' : 'Standard'),
          priceFCFA: priceFCFA,
          ticketCode: returnedToken,
          validationTime: formattedValidationTime,
          message: isVip ? 'ACCÈS VIP VALIDÉ' : (customMessage || 'Billet valide'),
          codeScanned: decodedText,
          timestamp: nowIso,
          rawResponse: rawResponseString,
          wristbandGiven: localMatch?.wristbandGiven || false,
          wristbandGivenAt: localMatch?.wristbandGivenAt,
          wristbandGivenBy: localMatch?.wristbandGivenBy,
        });

        setEntriesCount((prev) => prev + 1);
        onScanVerified(returnedToken, eventId, 'SUCCESS', localMatch);
      } else if (isAlreadyUsed) {
        playAlreadyUsedSound();

        setScanResult({
          type: 'ALREADY_USED',
          name: buyerName || 'Client Titulaire',
          eventName: eventTitle || 'Événement Officiel',
          category: categoryName || 'Standard',
          priceFCFA: priceFCFA,
          ticketCode: returnedToken,
          validationTime: formattedValidationTime,
          firstScannedAt: scannedTime || 'Précédemment',
          firstScannedBy: scannedByAgent || 'Agent Porte A - Entrée Principale',
          message: customMessage || `Ce billet a déjà été validé à ${scannedTime}`,
          codeScanned: decodedText,
          timestamp: nowIso,
          rawResponse: rawResponseString,
        });

        onScanVerified(returnedToken, eventId, 'ALREADY_USED', localMatch);
      } else {
        // Statut invalide ou non reconnu
        playInvalidSound();
        const displayMessage = customMessage || 'Billet non reconnu dans la base.';

        setScanResult({
          type: 'INVALID',
          ticketCode: returnedToken,
          message: displayMessage,
          errorMessage: `Ticket invalide ou expiré pour cet événement.`,
          errorHint: 'Vérifiez le QR code ou saisissez le code manuellement.',
          codeScanned: decodedText,
          timestamp: nowIso,
          rawResponse: rawResponseString,
        });

        onScanVerified(returnedToken, eventId, 'INVALID');
      }
    } catch (err: any) {
      console.warn('Notice exception Supabase (mise en file d\'attente offline):', err);
      const exactErr = err?.message || String(err);
      const errCode = err?.code || err?.name || 'FETCH_NETWORK_EXCEPTION';
      setSupabaseLog(`Exception réseau: ${exactErr}. Enregistrement en attente de synchronisation...`);
      
      // Enregistrement sécurisé dans IndexedDB pour synchronisation automatique
      try {
        await offlineQueue.enqueueScan({
          token: tokenToSearch,
          eventId,
          agentName: 'Agent Contrôle Palais',
        });
      } catch (_e) {}

      playInvalidSound();

      setIsVerifying(false);
      setScanResult({
        type: 'ERROR',
        ticketCode: tokenToSearch,
        errorCode: String(errCode),
        message: 'Mode Hors-Ligne : scan mis en file d\'attente',
        errorMessage: `Réseau indisponible (${exactErr}). Le scan a été sauvegardé localement et sera synchronisé dès le rétablissement de la connexion.`,
        errorHint:
          'L\'autorité finale sur la validité du billet sera confirmée par Supabase dès la synchronisation.',
        codeScanned: decodedText,
        timestamp: nowIso,
        rawResponse: `Exception: ${exactErr}`,
      });
      onScanVerified(tokenToSearch, eventId, 'INVALID');
    } finally {
      isProcessing.current = false;
    }
  };

  const handleProcessCode = useCallback((rawCode: string) => {
    if (!rawCode || isProcessing.current) return;
    handleScanSuccess(rawCode);
  }, []);

  const handleGiveWristband = (ticketCode: string) => {
    playWristbandSuccessSound();
    const updated = storage.markWristbandGiven(ticketCode, 'Staff Accueil VIP');
    setScanResult((prev) =>
      prev
        ? {
            ...prev,
            wristbandGiven: true,
            wristbandGivenAt: new Date().toISOString(),
            wristbandGivenBy: 'Staff Accueil VIP',
          }
        : null
    );
    if (updated) {
      onScanVerified(updated.id, updated.eventId, 'SUCCESS', updated);
    }
  };

  // Diagnostic Test Buttons for Demonstrating all States
  const handleTestState1Loading = async () => {
    setIsVerifying(true);
    setScanResult(null);
    await new Promise((r) => setTimeout(r, 2200));
    setIsVerifying(false);
    // Transition to VIP success for demonstration
    handleTestState2Vip();
  };

  const handleTestState2Vip = () => {
    setIsVerifying(false);
    playVipSound();
    try {
      confetti({
        particleCount: 90,
        spread: 80,
        origin: { y: 0.55 },
        colors: ['#FFD700', '#F59E0B', '#EC4899', '#D946EF', '#FFFFFF'],
      });
    } catch (_e) {}

    setScanResult({
      type: 'SUCCESS',
      name: 'Kouassi Jean-Marc',
      eventName: currentEvent?.title || 'Nuit Blanche Party 2026',
      category: 'VIP Pass All-Access',
      priceFCFA: 35000,
      ticketCode: 'TK-VIP-9942',
      validationTime: new Date().toLocaleTimeString('fr-FR'),
      message: 'ACCÈS VIP VALIDÉ',
      codeScanned: 'TK-VIP-9942',
      timestamp: new Date().toISOString(),
      wristbandGiven: false,
    });
    setEntriesCount((prev) => prev + 1);
  };

  const handleTestState2Normal = () => {
    setIsVerifying(false);
    playSuccessSound();
    try {
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.6 },
        colors: ['#00C853', '#10b981', '#34d399'],
      });
    } catch (_e) {}

    setScanResult({
      type: 'SUCCESS',
      name: 'Aïcha Traoré',
      eventName: currentEvent?.title || 'Festival des Grillades 2026',
      category: 'Pass Standard',
      priceFCFA: 10000,
      ticketCode: 'TK-STD-5521',
      validationTime: new Date().toLocaleTimeString('fr-FR'),
      message: 'Billet valide',
      codeScanned: 'TK-STD-5521',
      timestamp: new Date().toISOString(),
    });
    setEntriesCount((prev) => prev + 1);
  };

  const handleTestState3Invalid = () => {
    setIsVerifying(false);
    playInvalidSound();
    setScanResult({
      type: 'INVALID',
      ticketCode: 'TK-FAKE-999',
      message: 'Ticket introuvable dans la base.',
      errorMessage: 'Code billet non reconnu. Aucun enregistrement correspondant trouvé pour cet événement.',
      errorHint: 'Assurez-vous que le spectateur présente bien le billet officiel Ticket Pro CI.',
      codeScanned: 'TK-FAKE-999',
      timestamp: new Date().toISOString(),
    });
  };

  const handleTestState4AlreadyUsed = () => {
    setIsVerifying(false);
    playAlreadyUsedSound();
    const firstScanTime = new Date(Date.now() - 25 * 60 * 1000).toLocaleTimeString('fr-FR');
    setScanResult({
      type: 'ALREADY_USED',
      name: 'Traoré Fatoumata',
      eventName: currentEvent?.title || 'Concert Live Anoumabo',
      category: 'Pass Standard',
      priceFCFA: 10000,
      ticketCode: 'TK-USED-4421',
      validationTime: new Date().toLocaleTimeString('fr-FR'),
      firstScannedAt: `Aujourd'hui à ${firstScanTime}`,
      firstScannedBy: 'Agent Porte B - Tribune Ouest',
      message: `Ce billet a déjà été validé à ${firstScanTime}`,
      codeScanned: 'TK-USED-4421',
      timestamp: new Date().toISOString(),
    });
  };

  // Camera stream loop using Canvas + JSQR with iPhone/Safari compatibility
  const startCamera = useCallback(async (requestedFacing: 'environment' | 'user' = cameraFacing) => {
    setCameraState('requesting');
    setCameraErrorInfo(null);

    // Arrêter le flux existant proprement avant de redémarrer
    if (animFrameIdRef.current) {
      cancelAnimationFrame(animFrameIdRef.current);
      animFrameIdRef.current = null;
    }
    if (videoRef.current && videoRef.current.srcObject) {
      try {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((track) => track.stop());
        videoRef.current.srcObject = null;
      } catch (_e) {}
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraActive(false);
      setCameraState('error');
      setCameraErrorInfo({
        title: 'Navigateur non compatible',
        message: 'L\'accès à la caméra (API getUserMedia) n\'est pas disponible dans ce contexte. Assurez-vous d\'ouvrir l\'application en HTTPS sécurisé.',
        instructions: 'Ouvrez le lien dans Safari (iOS) ou Chrome avec une connexion sécurisée.',
      });
      return;
    }

    // Paliers de contraintes vidéo progressives adaptées à iOS WebKit & Android
    const constraintTiers: MediaStreamConstraints[] = [
      {
        video: {
          facingMode: { ideal: requestedFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      },
      {
        video: {
          facingMode: requestedFacing,
        },
        audio: false,
      },
      {
        video: true,
        audio: false,
      },
    ];

    let mediaStream: MediaStream | null = null;
    let lastError: any = null;

    for (const constraints of constraintTiers) {
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
        if (mediaStream) break;
      } catch (err: any) {
        lastError = err;
        if (
          err?.name === 'NotAllowedError' ||
          err?.name === 'PermissionDeniedError' ||
          String(err).toLowerCase().includes('permission') ||
          String(err).toLowerCase().includes('denied')
        ) {
          break;
        }
      }
    }

    if (!mediaStream) {
      console.warn('getUserMedia error on iPhone/browser:', lastError);
      setCameraActive(false);

      if (
        lastError?.name === 'NotAllowedError' ||
        lastError?.name === 'PermissionDeniedError' ||
        String(lastError).toLowerCase().includes('permission') ||
        String(lastError).toLowerCase().includes('denied')
      ) {
        setCameraState('denied');
        setCameraErrorInfo({
          title: 'Permission Caméra Refusée',
          message: 'L\'accès à la caméra a été bloqué par iOS ou les autorisations de votre navigateur.',
          instructions: 'Sur iPhone : Touchez l\'icône "aA" (ou le cadenas) dans la barre de Safari > Réglages du site web > Caméra > Autoriser. Ou rendez-vous dans Réglages iPhone > Safari > Caméra.',
          isDenied: true,
        });
      } else if (lastError?.name === 'NotFoundError' || lastError?.name === 'DevicesNotFoundError') {
        setCameraState('error');
        setCameraErrorInfo({
          title: 'Aucune caméra détectée',
          message: 'Aucun capteur caméra fonctionnel n\'a été trouvé sur cet appareil.',
        });
      } else if (lastError?.name === 'NotReadableError' || lastError?.name === 'TrackStartError') {
        setCameraState('error');
        setCameraErrorInfo({
          title: 'Caméra déjà utilisée',
          message: 'La caméra est actuellement occupée par une autre application ou un autre onglet. Fermez les autres applications et réessayez.',
        });
      } else {
        setCameraState('error');
        setCameraErrorInfo({
          title: 'Impossible de lancer la caméra',
          message: lastError?.message || 'Une erreur inconnue est survenue lors du démarrage vidéo.',
          instructions: 'Touchez le bouton "Activer la caméra" ou utilisez la saisie manuelle.',
        });
      }
      return;
    }

    try {
      if (videoRef.current) {
        const video = videoRef.current;
        video.srcObject = mediaStream;

        // Attributs cruciaux pour Safari iOS
        video.muted = true;
        video.playsInline = true;
        video.setAttribute('playsinline', 'true');
        video.setAttribute('webkit-playsinline', 'true');
        video.setAttribute('muted', 'true');
        video.setAttribute('autoplay', 'true');

        await video.play();
        setCameraActive(true);
        setCameraState('running');
      }
    } catch (playErr: any) {
      console.warn('Video play error on iOS:', playErr);
      setCameraActive(false);
      setCameraState('idle');
      setCameraErrorInfo({
        title: 'Activation manuelle requise',
        message: 'Sur iPhone, touchez le bouton vert "Activer la caméra" pour lancer la lecture vidéo.',
        instructions: 'Safari nécessite une interaction directe pour afficher la caméra.',
      });
    }
  }, [cameraFacing]);

  const stopCamera = useCallback(() => {
    if (animFrameIdRef.current) {
      cancelAnimationFrame(animFrameIdRef.current);
      animFrameIdRef.current = null;
    }
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraState('idle');
  }, []);

  const toggleCameraFacing = useCallback(() => {
    const nextFacing = cameraFacing === 'environment' ? 'user' : 'environment';
    setCameraFacing(nextFacing);
    startCamera(nextFacing);
  }, [cameraFacing, startCamera]);

  const handleFocusManualInput = () => {
    if (manualInputRef.current) {
      manualInputRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      manualInputRef.current.focus();
    }
  };

  useEffect(() => {
    let active = true;

    const tick = () => {
      if (!active) return;

      if (
        isScanning &&
        !isVerifying &&
        !scanResult &&
        videoRef.current &&
        videoRef.current.readyState === videoRef.current.HAVE_ENOUGH_DATA &&
        canvasRef.current
      ) {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        if (ctx) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });

          if (code && code.data) {
            handleProcessCode(code.data);
          }
        }
      }

      animFrameIdRef.current = requestAnimationFrame(tick);
    };

    if (cameraActive && isScanning && !isVerifying && !scanResult) {
      tick();
    }

    return () => {
      active = false;
      if (animFrameIdRef.current) cancelAnimationFrame(animFrameIdRef.current);
    };
  }, [cameraActive, isScanning, isVerifying, scanResult, handleProcessCode]);

  useEffect(() => {
    startCamera();
    return () => {
      stopCamera();
    };
  }, [startCamera, stopCamera]);

  const handleResetScan = () => {
    setScanResult(null);
    setIsVerifying(false);
    setIsScanning(true);
    setSupabaseLog(null);
    setCopiedError(false);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualCode.trim()) {
      handleProcessCode(manualCode.trim());
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height);
          if (code && code.data) {
            handleProcessCode(code.data);
          } else {
            alert('Aucun QR code détecté dans l\'image.');
          }
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-16">
      {/* Top Header with Title and Subtitle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/80">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <button
              onClick={onCancel}
              className="p-1.5 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer mr-1"
              title="Retour"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight font-heading">
              Scanner les billets
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 font-medium pl-8 sm:pl-0">
            Validez, vérifiez et contrôlez les entrées en temps réel.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <span className="text-xs text-orange-600 font-mono font-bold flex items-center gap-1.5 bg-orange-50 px-3 py-1.5 rounded-full border border-orange-200">
            <ScanLine className="w-4 h-4 text-orange-600" /> Supabase Live
          </span>
          {onOpenSupabaseModal ? (
            <button
              onClick={onOpenSupabaseModal}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
              title="Configurer les clés Supabase (URL + Anon Key)"
            >
              <Database className="w-3.5 h-3.5 text-orange-600" />
              <span>Clés</span>
            </button>
          ) : (
            <button
              onClick={() => setShowConfigDrawer(!showConfigDrawer)}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors cursor-pointer"
              title="Paramètres Supabase"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Quick Config Drawer if opened */}
      {showConfigDrawer && (
        <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3 animate-in fade-in duration-200 shadow-xs">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Database className="w-4 h-4 text-orange-600" /> Configuration Manuelle Supabase
            </h4>
            <button
              onClick={() => setShowConfigDrawer(false)}
              className="text-xs text-slate-400 hover:text-slate-700"
            >
              ✕
            </button>
          </div>
          <form onSubmit={handleSaveScannerCredentials} className="space-y-2">
            <div>
              <label className="text-[10px] font-bold text-slate-600 uppercase">URL Supabase</label>
              <input
                type="text"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="https://xxxx.supabase.co"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:border-orange-500"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-600 uppercase">Clé Anon (JWT)</label>
              <input
                type="text"
                value={customKey}
                onChange={(e) => setCustomKey(e.target.value)}
                placeholder="eyJhbGciOi..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:border-orange-500"
              />
            </div>
            <div className="flex justify-end pt-1">
              <button
                type="submit"
                className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs rounded-xl transition-all cursor-pointer shadow-xs"
              >
                Enregistrer & Connecter
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Event Selector & Live Entries Progress Bar */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3 shadow-xs">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="space-y-1 w-full sm:w-auto">
            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Soirée / Événement sous contrôle
            </label>
            <select
              value={eventId}
              onChange={(e) => {
                setEventId(e.target.value);
                handleResetScan();
              }}
              className="w-full sm:w-80 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-orange-500 cursor-pointer"
            >
              {events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title} ({e.city})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200 w-full sm:w-auto justify-between">
            <div className="text-right space-y-0.5">
              <p className="text-[10px] text-slate-500 font-semibold uppercase">Compteur Entrées Scannées</p>
              <p className="text-base font-extrabold text-orange-600">
                {entriesCount} <span className="text-slate-400 text-xs font-normal">validées</span>
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center border border-orange-200">
              <Users className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      {/* SCANNER VIEWPORT WITH EMBEDDED 4-STATES OVERLAYS */}
      <div className="relative rounded-2xl bg-slate-900 border border-slate-200 overflow-hidden shadow-sm min-h-[380px] sm:min-h-[420px] flex flex-col items-center justify-center">
        {/* VIDEO & CAMERA ELEMENT */}
        <div className="relative w-full h-[400px] sm:h-[440px] flex items-center justify-center bg-black overflow-hidden">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`w-full h-full object-cover ${
              cameraActive && cameraState === 'running' ? 'block' : 'hidden'
            }`}
          />
          <canvas ref={canvasRef} className="hidden" />

          {/* 1. RUNNING STATE WITH LASER VIEWFINDER (UNDERNEATH OVERLAYS) */}
          {cameraActive && cameraState === 'running' && (
            <>
              {/* Laser Viewfinder Box */}
              <div className="absolute w-64 h-64 border-2 border-orange-500 rounded-2xl flex flex-col items-center justify-between p-2 pointer-events-none z-10">
                <div className="w-full flex justify-between">
                  <div className="w-6 h-6 border-t-4 border-l-4 border-orange-500 rounded-tl-xl" />
                  <div className="w-6 h-6 border-t-4 border-r-4 border-orange-500 rounded-tr-xl" />
                </div>

                {/* Animated Laser Scan Line */}
                <div className="w-full h-1 bg-gradient-to-r from-orange-500 via-amber-400 to-orange-500 animate-scan-line" />

                <div className="w-full flex justify-between">
                  <div className="w-6 h-6 border-b-4 border-l-4 border-orange-500 rounded-bl-xl" />
                  <div className="w-6 h-6 border-b-4 border-r-4 border-orange-500 rounded-br-xl" />
                </div>
              </div>

              {/* Top Controls Overlay on Camera View */}
              <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between pointer-events-auto">
                <div className="px-3 py-1.5 rounded-full bg-black/85 backdrop-blur-md border border-white/20 text-[11px] font-semibold text-white flex items-center gap-2 shadow-lg">
                  <span className="w-2.5 h-2.5 rounded-full bg-orange-500 animate-ping" />
                  <span>Caméra active ({cameraFacing === 'environment' ? 'Arrière' : 'Avant'})</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleCameraFacing}
                    className="px-2.5 py-1.5 rounded-full bg-black/85 hover:bg-black backdrop-blur-md border border-white/20 text-[11px] font-bold text-slate-200 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer shadow-lg"
                    title="Changer de caméra (Avant / Arrière)"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-orange-400" />
                    <span className="hidden sm:inline">Changer</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="px-2.5 py-1.5 rounded-full bg-black/85 hover:bg-black backdrop-blur-md border border-white/20 text-[11px] font-bold text-slate-300 hover:text-rose-400 flex items-center gap-1 transition-colors cursor-pointer shadow-lg"
                    title="Mettre en pause la caméra"
                  >
                    <CameraOff className="w-3.5 h-3.5 text-rose-400" />
                    <span className="hidden sm:inline">Pause</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* INITIALIZING / PERMISSION / IDLE FALLBACKS */}
          {cameraState === 'requesting' ? (
            <div className="p-8 flex flex-col items-center justify-center text-center space-y-4 max-w-sm">
              <div className="w-16 h-16 rounded-2xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-400 relative">
                <RefreshCw className="w-8 h-8 animate-spin text-orange-400" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white">Démarrage de la caméra...</h3>
                <p className="text-xs text-slate-300">
                  Demande d'autorisation <span className="font-semibold text-orange-400">getUserMedia</span> en cours.
                </p>
              </div>
            </div>
          ) : cameraState === 'denied' ? (
            <div className="p-6 sm:p-8 flex flex-col items-center justify-center text-center space-y-5 max-w-md bg-gradient-to-b from-rose-950/40 via-transparent to-transparent">
              <div className="w-16 h-16 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400 shadow-xl shadow-rose-500/10">
                <ShieldAlert className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/30 text-[10px] font-mono font-bold text-rose-300 uppercase tracking-wide">
                  Permission Refusée
                </span>
                <h3 className="text-lg font-black text-white">Accès caméra bloqué</h3>
                <p className="text-xs text-rose-200/80 leading-relaxed">
                  Safari / iOS a bloqué l'accès à la caméra pour cette page.
                </p>
              </div>
              <div className="w-full flex flex-col sm:flex-row gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => startCamera(cameraFacing)}
                  className="flex-1 py-3 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs shadow-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Camera className="w-4 h-4 stroke-[2.5]" />
                  <span>Réessayer / Activer</span>
                </button>
                <button
                  type="button"
                  onClick={handleFocusManualInput}
                  className="py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>Saisie manuelle</span>
                </button>
              </div>
            </div>
          ) : (
            cameraState !== 'running' && (
              <div className="p-6 sm:p-8 flex flex-col items-center justify-center text-center space-y-5 max-w-md">
                <div className="w-16 h-16 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center text-orange-400 relative">
                  <Camera className="w-8 h-8" />
                  <span className="absolute -bottom-1 -right-1 flex h-3.5 w-3.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-500 opacity-75" />
                    <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-orange-500" />
                  </span>
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg font-black text-white font-heading">Scanner de Billets & Pass</h3>
                  <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
                    Touchez le bouton ci-dessous pour démarrer le flux de contrôle par caméra.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => startCamera(cameraFacing)}
                  className="w-full py-3.5 px-6 rounded-xl bg-orange-600 hover:bg-orange-700 active:scale-95 text-white font-extrabold text-sm shadow-xs flex items-center justify-center gap-2.5 transition-all cursor-pointer"
                >
                  <Camera className="w-5 h-5 stroke-[2.5]" />
                  <span>Activer la caméra</span>
                </button>
              </div>
            )
          )}

          {/* DEDICATED 4-STATES FEEDBACK OVERLAY (Appears on top of video stream) */}
          <ScanFeedbackOverlay
            isVerifying={isVerifying}
            scanResult={scanResult}
            onDismiss={handleResetScan}
            onRetry={handleResetScan}
            onGiveWristband={handleGiveWristband}
          />
        </div>
      </div>

      {/* QUICK TESTING SCENARIOS & DIAGNOSTIC TOOLS */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-orange-600" />
            Démonstration & Test des 4 États Visuels du Scanner
          </h3>
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={isTestingPing}
            className="text-[11px] text-orange-600 hover:text-orange-700 font-mono flex items-center gap-1.5 px-3 py-1 rounded-xl bg-orange-50 hover:bg-orange-100 border border-orange-200 transition-colors cursor-pointer w-fit"
          >
            <Activity className={`w-3.5 h-3.5 ${isTestingPing ? 'animate-spin' : ''}`} />
            {isTestingPing ? 'Test en cours...' : 'Tester ping Supabase'}
          </button>
        </div>

        {/* Live Ping Status Banner */}
        {pingStatus && (
          <div
            className={`p-3 rounded-xl border text-xs font-mono flex items-center justify-between ${
              pingStatus.success
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {pingStatus.success ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              )}
              <span>{pingStatus.message}</span>
            </div>
            <button
              onClick={() => setPingStatus(null)}
              className="text-[10px] opacity-70 hover:opacity-100 uppercase"
            >
              Fermer
            </button>
          </div>
        )}

        {/* 5 State Buttons Grid */}
        <div className="space-y-2">
          <p className="text-[11px] text-slate-500 font-semibold">
            Cliquez pour tester les états de scan :
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {/* État 1 : Chargement */}
            <button
              type="button"
              onClick={handleTestState1Loading}
              className="px-2.5 py-3 rounded-xl bg-slate-50 border border-slate-200 hover:border-cyan-400 text-xs font-bold text-slate-700 transition-all flex flex-col items-center justify-center text-center gap-1.5 cursor-pointer active:scale-95"
            >
              <RefreshCw className="w-4 h-4 text-cyan-600 animate-spin" />
              <span>1. Chargement</span>
            </button>

            {/* État 2A : Test VIP (Or) */}
            <button
              type="button"
              onClick={handleTestState2Vip}
              className="px-2.5 py-3 rounded-xl bg-amber-50 border border-amber-300 hover:border-amber-400 text-xs font-black text-amber-900 transition-all flex flex-col items-center justify-center text-center gap-1.5 cursor-pointer active:scale-95"
            >
              <Crown className="w-4 h-4 text-amber-600 fill-amber-600 animate-bounce" />
              <span className="font-extrabold uppercase text-[11px] tracking-wider">2A. Test VIP</span>
            </button>

            {/* État 2B : Test Billet Normal (Vert) */}
            <button
              type="button"
              onClick={handleTestState2Normal}
              className="px-2.5 py-3 rounded-xl bg-emerald-50 border border-emerald-300 hover:border-emerald-500 text-xs font-bold text-emerald-900 transition-all flex flex-col items-center justify-center text-center gap-1.5 cursor-pointer active:scale-95"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span className="text-[11px]">2B. Billet Normal</span>
            </button>

            {/* État 3 : Erreur */}
            <button
              type="button"
              onClick={handleTestState3Invalid}
              className="px-2.5 py-3 rounded-xl bg-rose-50 border border-rose-300 hover:border-rose-400 text-xs font-bold text-rose-900 transition-all flex flex-col items-center justify-center text-center gap-1.5 cursor-pointer active:scale-95"
            >
              <XCircle className="w-4 h-4 text-rose-600" />
              <span className="text-[11px]">3. Invalide</span>
            </button>

            {/* État 4 : Déjà Scanné */}
            <button
              type="button"
              onClick={handleTestState4AlreadyUsed}
              className="col-span-2 sm:col-span-1 px-2.5 py-3 rounded-xl bg-orange-50 border border-orange-300 hover:border-orange-400 text-xs font-bold text-orange-900 transition-all flex flex-col items-center justify-center text-center gap-1.5 cursor-pointer active:scale-95"
            >
              <AlertTriangle className="w-4 h-4 text-orange-600" />
              <span className="text-[11px]">4. Déjà Scanné</span>
            </button>
          </div>
        </div>

        {/* Manual Code Input & Image Upload */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
          {/* Manual Input */}
          <form onSubmit={handleManualSubmit} className="flex gap-2">
            <input
              ref={manualInputRef}
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Ex: TK-TEST-001..."
              className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500 font-mono"
            />
            <button
              type="submit"
              className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs rounded-xl transition-all cursor-pointer shadow-xs"
            >
              Vérifier
            </button>
          </form>

          {/* Upload QR File */}
          <label className="flex items-center justify-center gap-2 p-2.5 bg-slate-50 border border-slate-200 hover:border-orange-400 rounded-xl text-xs text-slate-700 font-semibold cursor-pointer transition-colors">
            <Upload className="w-4 h-4 text-orange-600" />
            <span>Importer une image QR</span>
            <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        {/* Mode Debug : Réponse brute Supabase (Cachée / Repliée par défaut) */}
        {supabaseLog && (
          <details className="pt-2 border-t border-slate-100 group">
            <summary className="text-[11px] font-mono font-bold text-slate-500 hover:text-slate-800 cursor-pointer flex items-center justify-between py-1 select-none">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Mode Debug & Détails JSON (Supabase)
              </span>
              <span className="text-[10px] text-slate-400 group-open:hidden">Cliquer pour afficher</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSupabaseLog(null);
                }}
                className="text-[10px] text-slate-400 hover:text-rose-600 font-sans ml-2"
              >
                Effacer
              </button>
            </summary>
            <pre className="mt-2 p-3 bg-slate-900 text-emerald-400 rounded-xl text-[11px] font-mono overflow-x-auto border border-slate-800 max-h-36">
              {supabaseLog}
            </pre>
          </details>
        )}
      </div>

      {/* SECTION : JOURNAL / HISTORIQUE DES SCANS AVEC EXPORT CSV */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 space-y-5 shadow-xs">
        {/* Header with Title and "Exporter CSV" button */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600">
                <History className="w-4 h-4" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900 font-heading">Journal & Historique des Scans</h3>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-mono font-bold">
                {scanLogs.length} scan{scanLogs.length > 1 ? 's' : ''}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Traçabilité en temps réel des accès scannés avec export tableur CSV conforme.
            </p>
          </div>

          {/* BOUTON EXPORTER CSV */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              id="export-csv-btn"
              onClick={handleExportCSV}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 active:scale-95 text-white font-extrabold text-xs shadow-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
              title="Télécharger le fichier scans_ticketpro_YYYY-MM-DD.csv"
            >
              <Download className="w-4 h-4 stroke-[2.5]" />
              <span>Exporter CSV</span>
            </button>
          </div>
        </div>

        {/* Export Success Notification Banner */}
        {exportNotice && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between animate-in fade-in duration-200">
            <div className="flex items-center gap-2.5 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>
                Fichier <strong className="font-mono text-slate-900">{exportNotice.filename}</strong> téléchargé avec succès ({exportNotice.count} ligne{exportNotice.count > 1 ? 's' : ''}) !
              </span>
            </div>
            <button
              type="button"
              onClick={() => setExportNotice(null)}
              className="text-[10px] text-slate-500 hover:text-slate-900 uppercase font-bold"
            >
              Fermer
            </button>
          </div>
        )}

        {/* Quick Stats Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-[10px] uppercase font-bold text-slate-500">Tous les scans</p>
            <p className="text-lg font-black text-slate-900">{scanLogs.length}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
            <p className="text-[10px] uppercase font-bold text-emerald-700">Validés</p>
            <p className="text-lg font-black text-emerald-700">
              {scanLogs.filter((l) => l.result === 'SUCCESS').length}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
            <p className="text-[10px] uppercase font-bold text-amber-700">Déjà scannés</p>
            <p className="text-lg font-black text-amber-700">
              {scanLogs.filter((l) => l.result === 'ALREADY_USED').length}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200">
            <p className="text-[10px] uppercase font-bold text-rose-700">Invalides</p>
            <p className="text-lg font-black text-rose-700">
              {scanLogs.filter((l) => l.result === 'INVALID').length}
            </p>
          </div>
        </div>

        {/* Filter and Search Controls with Clear Tabs */}
        <div className="space-y-3 pt-1">
          {/* Onglets Clairs de Statut */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setFilterResult('ALL')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                filterResult === 'ALL'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200'
              }`}
            >
              Tous ({scanLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterResult('SUCCESS')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                filterResult === 'SUCCESS'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5]" />
              Validés ({scanLogs.filter((l) => l.result === 'SUCCESS').length})
            </button>
            <button
              type="button"
              onClick={() => setFilterResult('ALREADY_USED')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                filterResult === 'ALREADY_USED'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 stroke-[2.5]" />
              Déjà scannés ({scanLogs.filter((l) => l.result === 'ALREADY_USED').length})
            </button>
            <button
              type="button"
              onClick={() => setFilterResult('INVALID')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                filterResult === 'INVALID'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
              }`}
            >
              <XCircle className="w-3.5 h-3.5 stroke-[2.5]" />
              Invalides ({scanLogs.filter((l) => l.result === 'INVALID').length})
            </button>
          </div>

          {/* Search bar */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={logSearchQuery}
              onChange={(e) => setLogSearchQuery(e.target.value)}
              placeholder="Rechercher par nom client, code billet, catégorie, motif..."
              className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500"
            />
            {logSearchQuery && (
              <button
                type="button"
                onClick={() => setLogSearchQuery('')}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Filter by active event toggle */}
        <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={filterEventOnly}
              onChange={(e) => setFilterEventOnly(e.target.checked)}
              className="rounded accent-orange-600"
            />
            <span>
              Filtrer uniquement la soirée : <strong className="text-slate-900">{currentEvent?.title || 'Événement actif'}</strong>
            </span>
          </label>
          <span className="text-[11px] font-mono text-slate-500">
            Export : <code className="text-orange-600 font-semibold">scans_ticketpro_YYYY-MM-DD.csv</code>
          </span>
        </div>

        {/* Scan Log Items List - Cartes Modernes et Aérées */}
        <div className="space-y-3.5 max-h-[32rem] overflow-y-auto pr-1">
          {scanLogs
            .filter((log) => {
              if (filterEventOnly && eventId && log.eventId !== eventId) return false;
              if (filterResult !== 'ALL' && log.result !== filterResult) return false;
              if (logSearchQuery.trim()) {
                const q = logSearchQuery.toLowerCase();
                const matchToken = (log.ticketId || log.qrCodeValue || '').toLowerCase().includes(q);
                const matchName = (log.clientName || '').toLowerCase().includes(q);
                const matchCat = (log.categoryName || '').toLowerCase().includes(q);
                const matchMsg = (log.message || '').toLowerCase().includes(q);
                if (!matchToken && !matchName && !matchCat && !matchMsg) return false;
              }
              return true;
            })
            .map((log) => {
              const eventTitle = events.find((e) => e.id === log.eventId)?.title || log.eventId;
              const dateObj = new Date(log.timestamp);
              const formattedDate = !isNaN(dateObj.getTime())
                ? `${dateObj.toLocaleDateString('fr-FR')} à ${dateObj.toLocaleTimeString('fr-FR')}`
                : log.timestamp;
              const ticketToken = log.ticketId || log.qrCodeValue || 'N/A';

              return (
                <div
                  key={log.id}
                  className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/90 hover:border-orange-300 transition-all shadow-xs space-y-3"
                >
                  {/* Ligne 1 : Nom du client en GRAS + Badge de statut à droite */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
                          {log.clientName || 'Client / Participant'}
                        </h4>
                        {log.categoryName && (
                          <span className="text-[11px] px-2.5 py-0.5 rounded-lg bg-orange-50 text-orange-700 font-bold border border-orange-200">
                            {log.categoryName}
                          </span>
                        )}
                      </div>
                      {/* Nom de l'événement en dessous */}
                      <p className="text-xs text-slate-600 font-medium flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        <span>{eventTitle}</span>
                        {log.message && (
                          <span className="text-slate-400 font-normal"> • {log.message}</span>
                        )}
                      </p>
                    </div>

                    {/* Statut en badge coloré */}
                    <div className="flex-shrink-0">
                      {log.result === 'SUCCESS' ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5]" />
                          Validé
                        </span>
                      ) : log.result === 'ALREADY_USED' ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                          <AlertTriangle className="w-3.5 h-3.5 stroke-[2.5]" />
                          Déjà utilisé
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                          <XCircle className="w-3.5 h-3.5 stroke-[2.5]" />
                          Rejeté
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Ligne 2 : Ticket ID (monospace), Date/Heure et Agent en bas */}
                  <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-500 font-medium">Billet ID :</span>
                      <span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 px-2.5 py-0.5 rounded-lg border border-slate-200 flex items-center gap-1.5">
                        {ticketToken}
                        <button
                          type="button"
                          onClick={() => handleCopyLogToken(ticketToken)}
                          className="text-slate-400 hover:text-slate-700 cursor-pointer"
                          title="Copier le code billet"
                        >
                          {copiedLogToken === ticketToken ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-slate-500 text-[11px]">
                      <span className="flex items-center gap-1 font-mono">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {formattedDate}
                      </span>
                      <span>•</span>
                      <span className="font-medium text-slate-600">
                        {log.agentName || 'Agent Contrôle'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}

          {scanLogs.length === 0 && (
            <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
              <FileSpreadsheet className="w-8 h-8 mx-auto text-slate-300" />
              <p className="text-xs text-slate-500">
                Aucun scan enregistré pour le moment. Scannez un QR code ou effectuez une vérification.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
