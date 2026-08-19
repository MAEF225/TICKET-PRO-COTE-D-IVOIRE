/**
 * Service de File d'Attente Hors-Ligne (IndexedDB) pour Ticket Pro CI
 * Permet de continuer à scanner en cas de coupure réseau 3G/4G au guichet,
 * et de synchroniser automatiquement dès le rétablissement de la connexion.
 *
 * NOTE TECHNIQUE IMPORTANTE (Limite du mode hors-ligne) :
 * Deux appareils entièrement déconnectés du réseau ne peuvent pas connaître
 * instantanément les scans effectués par l'autre appareil. Le serveur Supabase
 * et sa base de données restent l'autorité souveraine finale lors de la synchronisation.
 */

export interface PendingScan {
  id: string;
  token: string;
  eventId: string;
  agentName: string;
  timestamp: string;
  retryCount: number;
  synced: boolean;
  lastError?: string;
}

const DB_NAME = 'ticket_pro_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'pending_sync_scans';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB non supporté'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event: any) => {
      const db = event.target.result as IDBDatabase;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('synced', 'synced', { unique: false });
        store.createIndex('timestamp', 'timestamp', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

class OfflineQueueService {
  /**
   * Enregistre un scan en attente de synchronisation
   */
  async enqueueScan(scan: {
    token: string;
    eventId: string;
    agentName?: string;
  }): Promise<PendingScan> {
    const item: PendingScan = {
      id: `SYNC-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      token: scan.token,
      eventId: scan.eventId,
      agentName: scan.agentName || 'Agent Contrôle Offline',
      timestamp: new Date().toISOString(),
      retryCount: 0,
      synced: false,
    };

    try {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(item);
        req.onsuccess = () => resolve(item);
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      console.warn('Fallback localStorage pour le scan offline:', err);
      // Fallback si IndexedDB échoue
      const raw = localStorage.getItem('tk_fallback_offline_scans') || '[]';
      const arr = JSON.parse(raw);
      arr.push(item);
      localStorage.setItem('tk_fallback_offline_scans', JSON.stringify(arr));
      return item;
    }
  }

  /**
   * Récupère tous les scans en attente
   */
  async getPendingScans(): Promise<PendingScan[]> {
    try {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const list: PendingScan[] = req.result || [];
          resolve(list.filter((s) => !s.synced));
        };
        req.onerror = () => reject(req.error);
      });
    } catch (_e) {
      const raw = localStorage.getItem('tk_fallback_offline_scans') || '[]';
      return JSON.parse(raw);
    }
  }

  /**
   * Supprime ou marque un scan comme synchronisé
   */
  async removePendingScan(id: string): Promise<void> {
    try {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.delete(id);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch (_e) {
      const raw = localStorage.getItem('tk_fallback_offline_scans') || '[]';
      const arr: PendingScan[] = JSON.parse(raw);
      const filtered = arr.filter((s) => s.id !== id);
      localStorage.setItem('tk_fallback_offline_scans', JSON.stringify(filtered));
    }
  }

  /**
   * Synchronise les scans en attente vers Supabase avec gestion des erreurs et idempotence
   */
  async syncAll(supabaseClient: any): Promise<{
    syncedCount: number;
    failedCount: number;
    errors: string[];
  }> {
    if (!supabaseClient || !navigator.onLine) {
      return { syncedCount: 0, failedCount: 0, errors: ['Réseau indisponible'] };
    }

    const pending = await this.getPendingScans();
    if (pending.length === 0) {
      return { syncedCount: 0, failedCount: 0, errors: [] };
    }

    let syncedCount = 0;
    let failedCount = 0;
    const errors: string[] = [];

    for (const item of pending) {
      try {
        const { data, error } = await supabaseClient.rpc('scan_ticket', {
          p_token: item.token,
          p_agent_name: `${item.agentName} (Sync Offline)`,
        });

        if (error) {
          failedCount++;
          errors.push(`Erreur scan ${item.token}: ${error.message}`);
        } else {
          syncedCount++;
          await this.removePendingScan(item.id);
        }
      } catch (err: any) {
        failedCount++;
        errors.push(`Exception sur ${item.token}: ${err?.message || String(err)}`);
      }
    }

    return { syncedCount, failedCount, errors };
  }
}

export const offlineQueue = new OfflineQueueService();
