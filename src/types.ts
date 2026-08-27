export type UserRole = 'organizer' | 'admin' | 'scanner_agent';

export interface Organizer {
  id: string;
  name: string;
  email: string;
  companyName: string;
  phone: string;
  avatarUrl?: string;
  role?: UserRole;
}

export interface TicketCategory {
  id: string;
  name: string; // e.g., 'Standard', 'VIP', 'VVIP'
  priceFCFA: number;
  totalQuantity: number;
  soldQuantity: number;
  description?: string;
}

export interface Event {
  id: string;
  organizerId: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  location: string;
  city: string; // e.g. 'Abidjan', 'Yamoussoukro', 'San-Pédro', 'Bouaké'
  imageUrl?: string;
  galleryImages?: string[];
  categories: TicketCategory[];
  createdAt: string;
  status: 'active' | 'completed' | 'draft';
}

export type TicketStatus = 'valid' | 'used' | 'cancelled';

export interface Ticket {
  id: string;
  qrCodeValue: string;
  eventId: string;
  eventTitle: string;
  eventDate: string;
  eventTime: string;
  eventLocation: string;
  categoryId: string;
  categoryName: string;
  priceFCFA: number;
  clientName: string;
  clientPhone: string; // e.g. +2250701020304
  status: TicketStatus;
  issuedAt: string;
  scannedAt?: string;
  scannedBy?: string;
  scanCount: number;
  wristbandGiven?: boolean;
  wristbandGivenAt?: string;
  wristbandGivenBy?: string;
}

export type ScanResultType = 'SUCCESS' | 'ALREADY_USED' | 'INVALID';

export interface ScanLog {
  id: string;
  ticketId?: string;
  qrCodeValue: string;
  eventId: string;
  timestamp: string;
  result: ScanResultType;
  message: string;
  clientName?: string;
  categoryName?: string;
  agentName: string;
}

export type ActiveTab =
  | 'login'
  | 'dashboard'
  | 'my-events'
  | 'generate-ticket'
  | 'scanner'
  | 'history'
  | 'profile'
  | 'revenue'
  | 'create-event';

export type OrderStatus =
  | 'pending'
  | 'paid'
  | 'failed'
  | 'cancelled'
  | 'refunded'
  | 'expired'
  | 'late_payment_flagged';

export type PayoutStatus =
  | 'pending'
  | 'eligible'
  | 'processing'
  | 'paid'
  | 'failed'
  | 'cancelled';

export type PayoutMethodType = 'wave' | 'orange_money' | 'mtn_momo' | 'bank_transfer';

export interface PayoutMethod {
  id: string;
  organizerId: string;
  type: PayoutMethodType;
  accountName: string;
  accountNumber: string;
  bankName?: string;
  isDefault: boolean;
  createdAt: string;
}

export interface Payout {
  id: string;
  payoutNumber: string;
  organizerId: string;
  eventId?: string;
  eventTitle?: string;
  grossAmountFCFA: number;
  platformFeeFCFA: number;
  netAmountFCFA: number;
  payoutMethodType: PayoutMethodType | 'manual';
  destinationAccount: string;
  destinationHolder: string;
  transactionReference?: string;
  status: PayoutStatus;
  notes?: string;
  createdAt: string;
  processedAt?: string;
  paidAt?: string;
}

export interface FinancialSummary {
  grossRevenueFCFA: number;
  platformFeeFCFA: number; // 6%
  netRevenueFCFA: number; // 94%
  totalPaidPayoutsFCFA: number;
  totalPendingPayoutsFCFA: number;
  availableBalanceFCFA: number;
  payoutStatus: PayoutStatus;
  payoutMethods: PayoutMethod[];
  payoutsHistory: Payout[];
}

export interface Order {
  id: string;
  orderNumber: string;
  eventId: string;
  eventTitle?: string;
  categoryId: string;
  categoryName?: string;
  quantity: number;
  unitPriceFCFA: number;
  grossAmountFCFA: number;
  platformFeeFCFA: number; // Exactly 6% calculated on server
  netAmountFCFA: number; // grossAmountFCFA - platformFeeFCFA
  platformFeePercent: number; // 6.00%
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  status: OrderStatus;
  stripeSessionId?: string;
  expiresAt?: string;
  createdAt: string;
  paidAt?: string;
}

export interface FinancialMetrics {
  totalSoldTickets: number;
  grossRevenueFCFA: number;
  platformFeeFCFA: number; // 6%
  netRevenueFCFA: number; // 94%
  platformFeePercent: number; // 6%
}

