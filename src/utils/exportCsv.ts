import { Event, ScanLog } from '../types';

/**
 * Exporte l'historique des scans en fichier CSV conforme aux spécifications :
 * - Date et heure du scan
 * - Code du billet (ticket_token)
 * - Nom du client
 * - Statut (authorized / used / invalid)
 * - Événement (titre ou ID)
 * - Catégorie et message
 * Nom du fichier : scans_ticketpro_YYYY-MM-DD.csv
 * Compatible mobile (iOS Safari, Android Chrome) avec BOM UTF-8 pour Excel.
 */
export function exportScanLogsToCSV(logs: ScanLog[], events: Event[] = []): { success: boolean; filename: string; count: number } {
  const eventMap = new Map(events.map((e) => [e.id, e.title]));

  // En-têtes CSV standard et lisibles
  const headers = [
    'Date et Heure',
    'Code Billet (ticket_token)',
    'Nom du Client',
    'Statut',
    'Événement',
    'Catégorie',
    'Agent / Emplacement',
    'Message',
  ];

  const escapeCSV = (val: string | number | undefined | null): string => {
    if (val === undefined || val === null) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = logs.map((log) => {
    // Formatage Date et Heure
    const dateObj = new Date(log.timestamp);
    const formattedDate = !isNaN(dateObj.getTime())
      ? `${dateObj.toLocaleDateString('fr-FR')} ${dateObj.toLocaleTimeString('fr-FR')}`
      : log.timestamp;

    // Normalisation stricte du statut (authorized / used / invalid)
    let statusFormatted = 'invalid';
    if (log.result === 'SUCCESS') {
      statusFormatted = 'authorized';
    } else if (log.result === 'ALREADY_USED') {
      statusFormatted = 'used';
    } else {
      statusFormatted = 'invalid';
    }

    const eventTitle = eventMap.get(log.eventId) || log.eventId || 'Non spécifié';
    const ticketToken = log.ticketId || log.qrCodeValue || 'N/A';
    const clientName = log.clientName || 'Inconnu';
    const categoryName = log.categoryName || 'Standard';
    const agentName = log.agentName || 'Agent Contrôle';
    const message = log.message || '';

    return [
      escapeCSV(formattedDate),
      escapeCSV(ticketToken),
      escapeCSV(clientName),
      escapeCSV(statusFormatted),
      escapeCSV(eventTitle),
      escapeCSV(categoryName),
      escapeCSV(agentName),
      escapeCSV(message),
    ].join(';');
  });

  // Préfixe BOM UTF-8 (\uFEFF) pour garantir l'affichage parfait des accents dans Excel et applications mobiles
  const csvContent = '\uFEFF' + [headers.map(escapeCSV).join(';'), ...rows].join('\r\n');

  // Génération du nom de fichier requis : scans_ticketpro_YYYY-MM-DD.csv
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const filename = `scans_ticketpro_${year}-${month}-${day}.csv`;

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });

  // Téléchargement direct pour navigateurs mobiles et desktop
  if ((navigator as any).msSaveBlob) {
    (navigator as any).msSaveBlob(blob, filename);
  } else {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 300);
  }

  return {
    success: true,
    filename,
    count: logs.length,
  };
}
