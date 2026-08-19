/**
 * Formats a number to FCFA currency format (e.g. 15 000 FCFA)
 */
export function formatFCFA(amount: number): string {
  return new Intl.NumberFormat('fr-FR').format(amount) + ' FCFA';
}

/**
 * Formats a phone number for Côte d'Ivoire (+225)
 */
export function formatCIPhone(phone: string): string {
  // Clean raw digits
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '+225 ';

  // If starts with 225, strip it to format uniform
  let localDigits = digits;
  if (localDigits.startsWith('225')) {
    localDigits = localDigits.substring(3);
  }

  // Côte d'Ivoire has 10 digits locally (e.g., 0701020304 or 0501020304 or 0101020304)
  if (localDigits.length <= 10) {
    const parts = localDigits.match(/.{1,2}/g) || [];
    return `+225 ${parts.join(' ')}`;
  }

  return `+225 ${localDigits}`;
}

/**
 * Normalizes phone number to raw WhatsApp format (e.g. 2250701020304)
 */
export function toWhatsAppNumber(phone: string): string {
  let digits = phone.replace(/\D/g, '');
  if (!digits.startsWith('225')) {
    digits = '225' + digits;
  }
  return digits;
}

/**
 * Formats date to readable French date (e.g., "Samedi 25 Octobre 2026")
 */
export function formatFrenchDate(dateStr: string): string {
  if (!dateStr) return '';
  try {
    const [year, month, day] = dateStr.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return new Intl.DateTimeFormat('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(date);
  } catch {
    return dateStr;
  }
}

/**
 * Formats date and time to French short format
 */
export function formatDateTimeShort(isoStr: string): string {
  if (!isoStr) return '';
  try {
    const date = new Date(isoStr);
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  } catch {
    return isoStr;
  }
}

/**
 * Generates WhatsApp share URL with pre-filled message
 */
export function createWhatsAppTicketLink(
  phone: string,
  clientName: string,
  eventTitle: string,
  eventDate: string,
  eventTime: string,
  location: string,
  categoryName: string,
  ticketId: string,
  qrCodeValue: string
): string {
  const waNumber = toWhatsAppNumber(phone);
  
  const text = `🎟️ *VOTRE BILLET OFFICIEL - ${eventTitle.toUpperCase()}*

Bonjour *${clientName}*,

Voici votre pass officiel pour *${eventTitle}* !

📅 *Date:* ${formatFrenchDate(eventDate)} à ${eventTime}
📍 *Lieu:* ${location}
🎫 *Catégorie:* ${categoryName}
🔢 *N° Billet:* ${ticketId}

👉 *Code de validation QR:*
\`${qrCodeValue}\`

Veuillez présenter ce message ou la carte de votre billet à l'entrée de l'événement.

_Émis via Event Ticket Pro - Côte d'Ivoire_ 🇨🇮`;

  return `https://wa.me/${waNumber}?text=${encodeURIComponent(text)}`;
}
