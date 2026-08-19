import React, { useState } from 'react';
import { ActiveTab, Event, ScanLog, Ticket } from '../types';
import { formatDateTimeShort, formatFCFA } from '../utils/formatters';
import { exportScanLogsToCSV } from '../utils/exportCsv';
import {
  History,
  Search,
  Download,
  CheckCircle2,
  ShieldAlert,
  Ticket as TicketIcon,
  Calendar,
  Clock,
  ScanLine,
  Filter,
  User,
  Phone,
} from 'lucide-react';

interface HistoryViewProps {
  events: Event[];
  tickets: Ticket[];
  scanLogs: ScanLog[];
  setActiveTab: (tab: ActiveTab) => void;
  onSelectEventForScan?: (eventId: string) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  events,
  tickets,
  scanLogs,
  setActiveTab,
  onSelectEventForScan,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'SCANS' | 'TICKETS'>('SCANS');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterResult, setFilterResult] = useState<'ALL' | 'SUCCESS' | 'ALREADY_USED' | 'INVALID'>('ALL');
  const [selectedEventId, setSelectedEventId] = useState<string>('ALL');

  // Filter scan logs
  const filteredLogs = scanLogs.filter((log) => {
    const matchesSearch =
      (log.clientName?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false) ||
      log.qrCodeValue.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.agentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (log.categoryName?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false);

    const matchesResult = filterResult === 'ALL' || log.result === filterResult;
    const matchesEvent = selectedEventId === 'ALL' || log.eventId === selectedEventId;

    return matchesSearch && matchesResult && matchesEvent;
  });

  // Filter tickets
  const filteredTickets = tickets.filter((t) => {
    const matchesSearch =
      t.clientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.clientPhone.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.eventTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.categoryName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.qrCodeValue.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesEvent = selectedEventId === 'ALL' || t.eventId === selectedEventId;

    return matchesSearch && matchesEvent;
  });

  const getEventTitle = (eventId: string) => {
    return events.find((e) => e.id === eventId)?.title || eventId;
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2.5 font-heading">
            <History className="w-6 h-6 text-orange-600" />
            Historique des Scans & Billets
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Traçabilité complète des validations QR et des émissions de billets en Côte d'Ivoire.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {activeSubTab === 'SCANS' && scanLogs.length > 0 && (
            <button
              onClick={() => exportScanLogsToCSV(scanLogs, events)}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold transition-all flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-slate-600" />
              Exporter CSV
            </button>
          )}

          <button
            onClick={() => setActiveTab('scanner')}
            className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-xs"
          >
            <ScanLine className="w-4 h-4 stroke-[2.5]" />
            Nouveau Scan
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 gap-4">
        <button
          onClick={() => setActiveSubTab('SCANS')}
          className={`pb-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeSubTab === 'SCANS'
              ? 'border-orange-600 text-orange-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <ScanLine className="w-4 h-4" />
          Scans & Contrôles aux Portes ({scanLogs.length})
        </button>

        <button
          onClick={() => setActiveSubTab('TICKETS')}
          className={`pb-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeSubTab === 'TICKETS'
              ? 'border-orange-600 text-orange-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <TicketIcon className="w-4 h-4" />
          Billets Générés ({tickets.length})
        </button>
      </div>

      {/* Filters Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Search */}
        <div className="relative sm:col-span-2">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeSubTab === 'SCANS'
                ? 'Rechercher par client, code QR ou agent...'
                : 'Rechercher par client, numéro, pass ou événement...'
            }
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500 transition-all font-medium"
          />
        </div>

        {/* Event filter */}
        <select
          value={selectedEventId}
          onChange={(e) => setSelectedEventId(e.target.value)}
          className="bg-white border border-slate-200 text-slate-700 text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-orange-500 cursor-pointer"
        >
          <option value="ALL">Tous les événements</option>
          {events.map((evt) => (
            <option key={evt.id} value={evt.id}>
              {evt.title}
            </option>
          ))}
        </select>
      </div>

      {/* Results View */}
      {activeSubTab === 'SCANS' ? (
        <div className="space-y-3">
          {/* Quick status filters */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => setFilterResult('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                filterResult === 'ALL'
                  ? 'bg-orange-600 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              Tous ({scanLogs.length})
            </button>
            <button
              onClick={() => setFilterResult('SUCCESS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all flex items-center gap-1 ${
                filterResult === 'SUCCESS'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white text-emerald-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <CheckCircle2 className="w-3 h-3" />
              Validés ({scanLogs.filter((l) => l.result === 'SUCCESS').length})
            </button>
            <button
              onClick={() => setFilterResult('ALREADY_USED')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all flex items-center gap-1 ${
                filterResult === 'ALREADY_USED'
                  ? 'bg-amber-600 text-white'
                  : 'bg-white text-amber-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <ShieldAlert className="w-3 h-3" />
              Déjà Scannés ({scanLogs.filter((l) => l.result === 'ALREADY_USED').length})
            </button>
            <button
              onClick={() => setFilterResult('INVALID')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all flex items-center gap-1 ${
                filterResult === 'INVALID'
                  ? 'bg-rose-600 text-white'
                  : 'bg-white text-rose-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <ShieldAlert className="w-3 h-3" />
              Invalides ({scanLogs.filter((l) => l.result === 'INVALID').length})
            </button>
          </div>

          {filteredLogs.length === 0 ? (
            <div className="p-12 text-center rounded-2xl bg-white border border-slate-200 space-y-3">
              <ScanLine className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">Aucun scan enregistré pour ces critères.</p>
              <p className="text-xs text-slate-500">Les validations de billets aux portes apparaîtront ici en temps réel.</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden divide-y divide-slate-100 shadow-xs">
              {filteredLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-all"
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 ${
                        log.result === 'SUCCESS'
                          ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                          : log.result === 'ALREADY_USED'
                          ? 'bg-amber-50 text-amber-600 border border-amber-200'
                          : 'bg-rose-50 text-rose-600 border border-rose-200'
                      }`}
                    >
                      {log.result === 'SUCCESS' ? (
                        <CheckCircle2 className="w-5 h-5 stroke-[2.5]" />
                      ) : (
                        <ShieldAlert className="w-5 h-5 stroke-[2.5]" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-900">
                          {log.clientName || 'Invité Inconnu'}
                        </span>
                        {log.categoryName && (
                          <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold border border-slate-200">
                            {log.categoryName}
                          </span>
                        )}
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-md font-extrabold uppercase ${
                            log.result === 'SUCCESS'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : log.result === 'ALREADY_USED'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {log.result === 'SUCCESS'
                            ? 'Entrée Validée'
                            : log.result === 'ALREADY_USED'
                            ? 'Déjà Utilisé'
                            : 'Code Rejeté'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                        <span>Événement : {getEventTitle(log.eventId)}</span>
                        <span>•</span>
                        <span className="font-mono text-slate-700">{log.qrCodeValue}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between text-[11px] text-slate-500 pl-13 sm:pl-0">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {formatDateTimeShort(log.timestamp)}
                    </span>
                    <span className="text-slate-600 font-medium">Par {log.agentName}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTickets.length === 0 ? (
            <div className="p-12 text-center rounded-2xl bg-white border border-slate-200 space-y-3">
              <TicketIcon className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">Aucun billet généré correspondant.</p>
              <button
                onClick={() => setActiveTab('generate-ticket')}
                className="mt-2 px-4 py-2 rounded-xl bg-orange-50 text-orange-700 border border-orange-200 text-xs font-bold hover:bg-orange-100 transition-all cursor-pointer"
              >
                Générer mon ticket
              </button>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden divide-y divide-slate-100 shadow-xs">
              {filteredTickets.map((t) => (
                <div
                  key={t.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-all"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600 flex-shrink-0 mt-0.5">
                      <TicketIcon className="w-5 h-5 stroke-[2]" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-900">{t.clientName}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold border border-slate-200">
                          {t.categoryName}
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-md font-bold ${
                            t.status === 'valid'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                        >
                          {t.status === 'valid' ? 'Valide' : 'Utilisé'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                        <span>{t.eventTitle}</span>
                        <span>•</span>
                        <span className="text-orange-600 font-bold">{formatFCFA(t.priceFCFA)}</span>
                        <span>•</span>
                        <span className="font-mono text-slate-600">{t.id}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between text-[11px] text-slate-500 pl-13 sm:pl-0">
                    <span className="flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" />
                      {t.clientPhone}
                    </span>
                    <span className="text-slate-600">Émis le {formatDateTimeShort(t.issuedAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
