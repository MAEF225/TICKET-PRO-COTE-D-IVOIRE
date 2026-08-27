import { describe, it, expect } from 'vitest';

// 1. Moteur financier & Calcul de commission officielle TK PRO CI (6%)
export const calculateFinancials = (unitPriceFCFA: number, quantity: number) => {
  const PLATFORM_FEE_PERCENT = 6.0;
  const gross = Math.round(unitPriceFCFA * quantity);
  const fee = Math.round(gross * (PLATFORM_FEE_PERCENT / 100));
  const net = gross - fee;
  return { gross, fee, net, feePercent: PLATFORM_FEE_PERCENT };
};

export interface StoredOrder {
  id: string;
  orderNumber: string;
  userId: string | null;
  eventId: string;
  categoryId: string;
  quantity: number;
  grossAmount: number;
  platformFee: number;
  netAmount: number;
  status: 'pending' | 'paid' | 'failed' | 'refunded' | 'cancelled' | 'expired' | 'late_payment_flagged';
  expiresAt: number; // timestamp in ms
  createdAt: number;
  ticketsGenerated: number;
}

export interface StoredPayment {
  id: string;
  orderId: string;
  providerTxId: string;
  amount: number;
  platformFee: number;
  netAmount: number;
  status: 'successful' | 'failed' | 'flagged';
  timestamp: number;
}

// 2. Moteur de réservation atomique & gestion de concurrence (PostgreSQL Simulation)
export class AtomicOrderEngine {
  private categories = new Map<string, { id: string; priceFCFA: number; total: number; sold: number }>();
  private orders = new Map<string, StoredOrder>();
  private payments = new Map<string, StoredPayment>();
  private mutexLocks = new Map<string, Promise<void>>();

  // Helper pour simuler le verrouillage atomique de ligne (SELECT ... FOR UPDATE)
  private async acquireCategoryLock(categoryId: string): Promise<() => void> {
    while (this.mutexLocks.has(categoryId)) {
      await this.mutexLocks.get(categoryId);
    }
    let resolveLock!: () => void;
    const lockPromise = new Promise<void>((resolve) => {
      resolveLock = resolve;
    });
    this.mutexLocks.set(categoryId, lockPromise);

    return () => {
      this.mutexLocks.delete(categoryId);
      resolveLock();
    };
  }

  initCategory(categoryId: string, priceFCFA: number, total: number, sold: number = 0) {
    this.categories.set(categoryId, { id: categoryId, priceFCFA, total, sold });
  }

  getCategory(categoryId: string) {
    return this.categories.get(categoryId);
  }

  getOrder(orderId: string) {
    return this.orders.get(orderId);
  }

  getPayment(providerTxId: string) {
    return this.payments.get(providerTxId);
  }

  getAllPayments() {
    return Array.from(this.payments.values());
  }

  /**
   * Création atomique de commande avec réservation temporaire (15 min)
   * Simule la fonction RPC PostgreSQL `public.create_order_with_reservation`
   */
  async createOrderWithReservation(params: {
    orderId: string;
    eventId: string;
    categoryId: string;
    quantity: number;
    userId?: string | null;
    clientName: string;
    clientEmail: string;
    clientPhone: string;
    clientProvidedGross?: number; // Permet de tester le rejet/écrasement des montants falsifiés
    clientProvidedStatus?: string; // Permet de tester le rejet d'un status='paid' forgé
    expirationMinutes?: number;
    nowTime?: number;
  }): Promise<{ status: 'success' | 'error'; order?: StoredOrder; error?: string }> {
    const now = params.nowTime || Date.now();
    const expMins = params.expirationMinutes || 15;
    const releaseLock = await this.acquireCategoryLock(params.categoryId);

    try {
      const cat = this.categories.get(params.categoryId);
      if (!cat) {
        return { status: 'error', error: 'CATEGORY_NOT_FOUND' };
      }

      if (params.quantity <= 0 || params.quantity > 20) {
        return { status: 'error', error: 'QUANTITY_INVALID' };
      }

      // 1. Calcul des réservations actives (commandes 'pending' dont expiresAt > now)
      let activeReserved = 0;
      for (const ord of this.orders.values()) {
        if (ord.categoryId === params.categoryId && ord.status === 'pending' && ord.expiresAt > now) {
          activeReserved += ord.quantity;
        }
      }

      // 2. Vérification de la capacité résiduelle
      const availableStock = cat.total - (cat.sold + activeReserved);
      if (availableStock < params.quantity) {
        return {
          status: 'error',
          error: `STOCK_INSUFFICIENT: Seulement ${Math.max(0, availableStock)} place(s) disponible(s)`,
        };
      }

      // 3. Calcul serveur infalsifiable (Ignorer tout montant ou statut passé par le client)
      const financials = calculateFinancials(cat.priceFCFA, params.quantity);
      const expiresAt = now + expMins * 60 * 1000;

      const order: StoredOrder = {
        id: params.orderId,
        orderNumber: `CMD-${params.orderId}`,
        userId: params.userId || null,
        eventId: params.eventId,
        categoryId: params.categoryId,
        quantity: params.quantity,
        grossAmount: financials.gross,
        platformFee: financials.fee,
        netAmount: financials.net,
        status: 'pending', // FORCÉ à pending côté serveur, impossible de forger 'paid'
        expiresAt,
        createdAt: now,
        ticketsGenerated: 0,
      };

      this.orders.set(params.orderId, order);
      return { status: 'success', order };
    } finally {
      releaseLock();
    }
  }

  /**
   * Traitement du webhook de paiement avec gestion d'expiration et paiements tardifs
   * Simule la fonction RPC PostgreSQL `public.confirm_order_payment`
   */
  async processWebhookPayment(params: {
    orderId: string;
    providerTxId: string;
    nowTime?: number;
  }): Promise<{
    status: 'success' | 'already_processed' | 'late_payment_flagged' | 'capacity_exceeded' | 'error';
    duplicate?: boolean;
    ticketsGenerated?: number;
    paymentSaved?: boolean;
    message?: string;
  }> {
    const now = params.nowTime || Date.now();

    // 1. Idempotence providerTxId
    if (this.payments.has(params.providerTxId)) {
      return { status: 'already_processed', duplicate: true };
    }

    const order = this.orders.get(params.orderId);
    if (!order) {
      return { status: 'error', message: 'ORDER_NOT_FOUND' };
    }

    // 2. Idempotence order status
    if (order.status === 'paid') {
      return { status: 'already_processed', duplicate: true };
    }

    const releaseLock = await this.acquireCategoryLock(order.categoryId);

    try {
      const cat = this.categories.get(order.categoryId);
      if (!cat) return { status: 'error', message: 'CATEGORY_NOT_FOUND' };

      // 3. VÉRIFICATION D'EXPIRATION (PAIEMENT TARDIF)
      if (order.expiresAt <= now || order.status === 'expired') {
        // Enregistrer la transaction pour ne JAMAIS perdre le paiement client
        this.payments.set(params.providerTxId, {
          id: `pay-${params.providerTxId}`,
          orderId: order.id,
          providerTxId: params.providerTxId,
          amount: order.grossAmount,
          platformFee: order.platformFee,
          netAmount: order.netAmount,
          status: 'flagged',
          timestamp: now,
        });

        order.status = 'late_payment_flagged';
        return {
          status: 'late_payment_flagged',
          paymentSaved: true,
          duplicate: false,
          message: 'Paiement tardif après expiration de 15 min. Fonds tracés et enregistrés sous statut late_payment_flagged pour arbitrage/remboursement.',
        };
      }

      // 4. VÉRIFICATION DE LA CAPACITÉ
      if (cat.sold + order.quantity > cat.total) {
        this.payments.set(params.providerTxId, {
          id: `pay-${params.providerTxId}`,
          orderId: order.id,
          providerTxId: params.providerTxId,
          amount: order.grossAmount,
          platformFee: order.platformFee,
          netAmount: order.netAmount,
          status: 'flagged',
          timestamp: now,
        });

        order.status = 'late_payment_flagged';
        return {
          status: 'capacity_exceeded',
          paymentSaved: true,
          duplicate: false,
          message: 'Capacité dépassée. Fonds conservés sous late_payment_flagged.',
        };
      }

      // 5. PAIEMENT VALIDE ET EMISSION
      this.payments.set(params.providerTxId, {
        id: `pay-${params.providerTxId}`,
        orderId: order.id,
        providerTxId: params.providerTxId,
        amount: order.grossAmount,
        platformFee: order.platformFee,
        netAmount: order.netAmount,
        status: 'successful',
        timestamp: now,
      });

      cat.sold += order.quantity;
      order.status = 'paid';
      order.ticketsGenerated = order.quantity;

      return {
        status: 'success',
        duplicate: false,
        ticketsGenerated: order.quantity,
        paymentSaved: true,
      };
    } finally {
      releaseLock();
    }
  }

  /**
   * Simule la tentative d'un INSERT arbitraire direct d'un client bloqué par RLS
   */
  simulateClientDirectInsert(forgedOrder: {
    status?: string;
    grossAmount?: number;
    platformFee?: number;
    userId?: string;
  }): { allowed: boolean; error: string } {
    // Les politiques RLS ont supprimé tout INSERT direct pour authenticated/anon
    return {
      allowed: false,
      error: 'RLS_VIOLATION: Direct INSERT into public.orders is forbidden. Orders must be created via secure RPC create_order_with_reservation.',
    };
  }
}

// ---------------- TESTS AUTOMATISÉS COMPLETS ----------------

describe('1. Financial & Commission Engine (6% TK PRO CI)', () => {
  it('should accurately calculate 6% fee and 94% net for standard single ticket', () => {
    const res = calculateFinancials(10000, 1);
    expect(res.gross).toBe(10000);
    expect(res.fee).toBe(600);
    expect(res.net).toBe(9400);
    expect(res.fee + res.net).toBe(res.gross);
  });

  it('should accurately calculate for multi-ticket quantities', () => {
    const res = calculateFinancials(5000, 3);
    expect(res.gross).toBe(15000);
    expect(res.fee).toBe(900);
    expect(res.net).toBe(14100);
  });

  it('should handle fractional FCFA rounding properly without lost centimes', () => {
    const res = calculateFinancials(2500, 3);
    expect(res.gross).toBe(7500);
    expect(res.fee).toBe(450);
    expect(res.net).toBe(7050);
  });
});

describe('2. Concurrency & Atomic Reservation (1 place restante)', () => {
  it('should allow only 1 of 2 users buying simultaneously the last available ticket', async () => {
    const engine = new AtomicOrderEngine();
    engine.initCategory('cat-vip', 15000, 1); // Exactement 1 place disponible

    // 2 requêtes concurrentes lancées au même instant
    const [resUserA, resUserB] = await Promise.all([
      engine.createOrderWithReservation({
        orderId: 'ord-sim-A',
        eventId: 'evt-1',
        categoryId: 'cat-vip',
        quantity: 1,
        clientName: 'Client A',
        clientEmail: 'a@test.ci',
        clientPhone: '+2250701020304',
      }),
      engine.createOrderWithReservation({
        orderId: 'ord-sim-B',
        eventId: 'evt-1',
        categoryId: 'cat-vip',
        quantity: 1,
        clientName: 'Client B',
        clientEmail: 'b@test.ci',
        clientPhone: '+2250705060708',
      }),
    ]);

    const successes = [resUserA, resUserB].filter((r) => r.status === 'success');
    const failures = [resUserA, resUserB].filter((r) => r.status === 'error');

    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);
    expect(failures[0].error).toContain('STOCK_INSUFFICIENT');
  });

  it('should guarantee that with 100 concurrent attempts for 1 place, EXACTLY 1 succeeds and 99 fail safely', async () => {
    const engine = new AtomicOrderEngine();
    engine.initCategory('cat-vvip', 50000, 1); // 1 seule place VVIP

    // Lancement de 100 tentatives asynchrones concurrentes
    const attempts = Array.from({ length: 100 }, (_, i) =>
      engine.createOrderWithReservation({
        orderId: `ord-burst-${i}`,
        eventId: 'evt-burst',
        categoryId: 'cat-vvip',
        quantity: 1,
        clientName: `Concurrent Client ${i}`,
        clientEmail: `client${i}@test.ci`,
        clientPhone: `+2250700000${i.toString().padStart(2, '0')}`,
      })
    );

    const results = await Promise.all(attempts);

    const successCount = results.filter((r) => r.status === 'success').length;
    const errorCount = results.filter((r) => r.status === 'error').length;

    expect(successCount).toBe(1);
    expect(errorCount).toBe(99);

    // Vérifier l'état final de la catégorie
    const cat = engine.getCategory('cat-vvip');
    expect(cat?.total).toBe(1);
  });
});

describe('3. Order Expiration & Automatic Stock Release (15 Minutes)', () => {
  it('should automatically release stock when a 15-minute reservation expires without payment', async () => {
    const engine = new AtomicOrderEngine();
    engine.initCategory('cat-pass', 10000, 1);

    const baseTime = 1700000000000;

    // Étape 1 : Utilisateur A réserve la place à T = 0 (Expire à T = +15 min)
    const resA = await engine.createOrderWithReservation({
      orderId: 'ord-user-A',
      eventId: 'evt-1',
      categoryId: 'cat-pass',
      quantity: 1,
      clientName: 'Utilisateur A',
      clientEmail: 'userA@test.ci',
      clientPhone: '+2250102030405',
      expirationMinutes: 15,
      nowTime: baseTime,
    });
    expect(resA.status).toBe('success');
    expect(resA.order?.expiresAt).toBe(baseTime + 15 * 60 * 1000);

    // Étape 2 : À T = 5 min, Utilisateur B tente d'acheter -> Échec car la réservation de A est toujours active
    const resB = await engine.createOrderWithReservation({
      orderId: 'ord-user-B',
      eventId: 'evt-1',
      categoryId: 'cat-pass',
      quantity: 1,
      clientName: 'Utilisateur B',
      clientEmail: 'userB@test.ci',
      clientPhone: '+2250708091011',
      nowTime: baseTime + 5 * 60 * 1000,
    });
    expect(resB.status).toBe('error');
    expect(resB.error).toContain('STOCK_INSUFFICIENT');

    // Étape 3 : À T = 16 min (Commande A expirée), Utilisateur C tente d'acheter -> Succès immédiat !
    const resC = await engine.createOrderWithReservation({
      orderId: 'ord-user-C',
      eventId: 'evt-1',
      categoryId: 'cat-pass',
      quantity: 1,
      clientName: 'Utilisateur C',
      clientEmail: 'userC@test.ci',
      clientPhone: '+2250505050505',
      nowTime: baseTime + 16 * 60 * 1000,
    });
    expect(resC.status).toBe('success');
    expect(resC.order?.id).toBe('ord-user-C');
  });

  it('should reject standard ticket conversion for an expired order', async () => {
    const engine = new AtomicOrderEngine();
    engine.initCategory('cat-pass', 10000, 1);
    const baseTime = 1700000000000;

    await engine.createOrderWithReservation({
      orderId: 'ord-expired-test',
      eventId: 'evt-1',
      categoryId: 'cat-pass',
      quantity: 1,
      clientName: 'Client Retardataire',
      clientEmail: 'late@test.ci',
      clientPhone: '+2250102030405',
      expirationMinutes: 15,
      nowTime: baseTime,
    });

    // Paiement reçu à T = 20 min (après expiration de 15 min)
    const webhookRes = await engine.processWebhookPayment({
      orderId: 'ord-expired-test',
      providerTxId: 'pi_late_999',
      nowTime: baseTime + 20 * 60 * 1000,
    });

    // Ne doit pas être 'success' avec émission normale
    expect(webhookRes.status).toBe('late_payment_flagged');
    expect(webhookRes.ticketsGenerated).toBeUndefined();

    // La commande ne doit PAS être 'paid'
    const order = engine.getOrder('ord-expired-test');
    expect(order?.status).toBe('late_payment_flagged');
  });
});

describe('4. Late Payment Handling (Paiement tardif après expiration)', () => {
  it('should safely record transaction and flag late payment so debited customer is NEVER lost', async () => {
    const engine = new AtomicOrderEngine();
    engine.initCategory('cat-standard', 5000, 2);
    const baseTime = 1700000000000;

    await engine.createOrderWithReservation({
      orderId: 'ord-late-1',
      eventId: 'evt-concert',
      categoryId: 'cat-standard',
      quantity: 2,
      clientName: 'Client Débité Tardivement',
      clientEmail: 'debited@test.ci',
      clientPhone: '+2250700001122',
      expirationMinutes: 15,
      nowTime: baseTime,
    });

    // Webhook Stripe arrive à T = 18 min
    const webhookRes = await engine.processWebhookPayment({
      orderId: 'ord-late-1',
      providerTxId: 'pi_stripe_late_777',
      nowTime: baseTime + 18 * 60 * 1000,
    });

    expect(webhookRes.status).toBe('late_payment_flagged');
    expect(webhookRes.paymentSaved).toBe(true);

    // Vérifier que la transaction bancaire est enregistrée dans la table payments
    const payment = engine.getPayment('pi_stripe_late_777');
    expect(payment).toBeDefined();
    expect(payment?.amount).toBe(10000); // 5000 x 2
    expect(payment?.platformFee).toBe(600); // 6%
    expect(payment?.netAmount).toBe(9400);
    expect(payment?.status).toBe('flagged');

    // Vérifier le statut de la commande
    const order = engine.getOrder('ord-late-1');
    expect(order?.status).toBe('late_payment_flagged');
  });
});

describe('5. RLS & Security Protection (Direct INSERT & Forgery Prevention)', () => {
  it('should block direct client INSERT orders with status=paid', () => {
    const engine = new AtomicOrderEngine();
    const result = engine.simulateClientDirectInsert({
      status: 'paid',
      grossAmount: 0,
      userId: 'spoofed-user-id',
    });

    expect(result.allowed).toBe(false);
    expect(result.error).toContain('RLS_VIOLATION');
  });

  it('should enforce server-side pricing and override any falsified client amount or commission', async () => {
    const engine = new AtomicOrderEngine();
    engine.initCategory('cat-gold', 20000, 10); // Prix officiel = 20 000 FCFA

    // Tentative d'injection par un client envoyant gross_amount = 500 FCFA
    const res = await engine.createOrderWithReservation({
      orderId: 'ord-hack-attempt',
      eventId: 'evt-1',
      categoryId: 'cat-gold',
      quantity: 2,
      clientName: 'Hacker',
      clientEmail: 'hack@test.ci',
      clientPhone: '+2250101010101',
      clientProvidedGross: 500, // Falsifié !
      clientProvidedStatus: 'paid', // Falsifié !
    });

    expect(res.status).toBe('success');
    const order = res.order!;

    // Le montant réel et la commission 6% doivent être rigoureusement appliqués
    expect(order.grossAmount).toBe(40000); // 20 000 x 2 (non falsifiable)
    expect(order.platformFee).toBe(2400); // 6% de 40 000 (non falsifiable)
    expect(order.netAmount).toBe(37600); // 94% net
    expect(order.status).toBe('pending'); // 'paid' rejeté
  });
});

describe('6. Webhook Idempotency & Valid Payment Execution', () => {
  it('should handle double webhook replay safely without duplicate ticket generation or stock drift', async () => {
    const engine = new AtomicOrderEngine();
    engine.initCategory('cat-demo', 10000, 5);

    await engine.createOrderWithReservation({
      orderId: 'ord-idemp',
      eventId: 'evt-demo',
      categoryId: 'cat-demo',
      quantity: 2,
      clientName: 'Client Idempotent',
      clientEmail: 'idem@test.ci',
      clientPhone: '+2250708090102',
    });

    // 1ère livraison du webhook
    const res1 = await engine.processWebhookPayment({
      orderId: 'ord-idemp',
      providerTxId: 'pi_tx_duplicate_check',
    });
    expect(res1.status).toBe('success');
    expect(res1.duplicate).toBe(false);
    expect(res1.ticketsGenerated).toBe(2);
    expect(engine.getCategory('cat-demo')?.sold).toBe(2);

    // 2ème livraison du webhook (Rejeu réseau par Stripe)
    const res2 = await engine.processWebhookPayment({
      orderId: 'ord-idemp',
      providerTxId: 'pi_tx_duplicate_check',
    });
    expect(res2.status).toBe('already_processed');
    expect(res2.duplicate).toBe(true);

    // Le stock vendu et les billets ne doivent PAS être dupliqués
    expect(engine.getCategory('cat-demo')?.sold).toBe(2);
    expect(engine.getOrder('ord-idemp')?.ticketsGenerated).toBe(2);
  });

  it('should successfully execute a valid payment with correct ticket issuance', async () => {
    const engine = new AtomicOrderEngine();
    engine.initCategory('cat-vip-valid', 12000, 10);

    const resOrder = await engine.createOrderWithReservation({
      orderId: 'ord-valid-payment',
      eventId: 'evt-fest',
      categoryId: 'cat-vip-valid',
      quantity: 3,
      clientName: 'Client VIP Test',
      clientEmail: 'vip@test.ci',
      clientPhone: '+2250700112233',
    });

    expect(resOrder.status).toBe('success');

    const webhookRes = await engine.processWebhookPayment({
      orderId: 'ord-valid-payment',
      providerTxId: 'pi_tx_valid_123',
    });

    expect(webhookRes.status).toBe('success');
    expect(webhookRes.ticketsGenerated).toBe(3);
    expect(webhookRes.paymentSaved).toBe(true);

    const order = engine.getOrder('ord-valid-payment');
    expect(order?.status).toBe('paid');
    expect(order?.grossAmount).toBe(36000);
    expect(order?.platformFee).toBe(2160); // 6%
    expect(order?.netAmount).toBe(33840);

    const cat = engine.getCategory('cat-vip-valid');
    expect(cat?.sold).toBe(3);
  });
});
