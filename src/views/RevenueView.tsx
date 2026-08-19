import React, { useState, useEffect } from 'react';
import {
  Wallet,
  TrendingUp,
  Percent,
  CheckCircle2,
  Clock,
  Building2,
  Smartphone,
  Plus,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  Download,
  Info,
  CreditCard,
  History,
  FileSpreadsheet,
  BadgeCheck,
} from 'lucide-react';
import { Event, Order, Organizer, Payout, PayoutMethod, PayoutMethodType } from '../types';
import { formatFCFA } from '../utils/formatters';
import { getSupabaseClient } from '../services/supabase';

interface RevenueViewProps {
  organizer: Organizer;
  events: Event[];
  orders?: Order[];
  onBackToDashboard: () => void;
}

export const RevenueView: React.FC<RevenueViewProps> = ({
  organizer,
  events,
  orders = [],
  onBackToDashboard,
}) => {
  const [payoutMethods, setPayoutMethods] = useState<PayoutMethod[]>([
    {
      id: 'default-pm-1',
      organizerId: organizer.id,
      type: 'wave',
      accountName: organizer.name || 'Compte Principal',
      accountNumber: organizer.phone || '+225 07 00 00 00 00',
      isDefault: true,
      createdAt: new Date().toISOString(),
    },
  ]);

  const [payoutsHistory, setPayoutsHistory] = useState<Payout[]>([]);
  const [showAddMethodModal, setShowAddMethodModal] = useState(false);
  const [methodType, setMethodType] = useState<PayoutMethodType>('wave');
  const [accountName, setAccountName] = useState(organizer.name || '');
  const [accountNumber, setAccountNumber] = useState(organizer.phone || '');
  const [bankName, setBankName] = useState('');
  const [isSubmittingMethod, setIsSubmittingMethod] = useState(false);
  const [methodSuccessMessage, setMethodSuccessMessage] = useState<string | null>(null);

  // Calculs financiers stricts basés sur les commandes payées
  const paidOrders = orders.filter((o) => o.status === 'paid');
  
  // Total brut de toutes les commandes payées
  const totalGrossSales = paidOrders.reduce((sum, o) => sum + (o.grossAmountFCFA || o.totalAmount || 0), 0);
  
  // Commission TK PRO CI (exactement 6%)
  const totalPlatformFee = Math.round(totalGrossSales * 0.06);
  
  // Part nette due à l'organisateur (exactement 94%)
  const totalNetRevenue = totalGrossSales - totalPlatformFee;

  // Calcul des montants déjà reversés et en cours
  const totalPaidPayouts = payoutsHistory
    .filter((p) => p.status === 'paid')
    .reduce((sum, p) => sum + p.netAmountFCFA, 0);

  const totalPendingPayouts = payoutsHistory
    .filter((p) => p.status === 'pending' || p.status === 'processing' || p.status === 'eligible')
    .reduce((sum, p) => sum + p.netAmountFCFA, 0);

  const availableBalance = Math.max(0, totalNetRevenue - totalPaidPayouts - totalPendingPayouts);

  // Charger les modes de paiement et reversements depuis Supabase si connecté
  useEffect(() => {
    const fetchFinancialData = async () => {
      const supabase = getSupabaseClient();
      if (!supabase || !organizer.id) return;

      try {
        // 1. Récupérer les modes de reversement
        const { data: methodsData } = await supabase
          .from('organizer_payout_methods')
          .select('*')
          .eq('organizer_id', organizer.id);

        if (methodsData && methodsData.length > 0) {
          setPayoutMethods(
            methodsData.map((m: any) => ({
              id: m.id,
              organizerId: m.organizer_id,
              type: m.type,
              accountName: m.account_name,
              accountNumber: m.account_number,
              bankName: m.bank_name,
              isDefault: m.is_default,
              createdAt: m.created_at,
            }))
          );
        }

        // 2. Récupérer l'historique des reversements
        const { data: payoutsData } = await supabase
          .from('payouts')
          .select('*, events(title)')
          .eq('organizer_id', organizer.id)
          .order('created_at', { ascending: false });

        if (payoutsData && payoutsData.length > 0) {
          setPayoutsHistory(
            payoutsData.map((p: any) => ({
              id: p.id,
              payoutNumber: p.payout_number,
              organizerId: p.organizer_id,
              eventId: p.event_id,
              eventTitle: p.events?.title,
              grossAmountFCFA: Number(p.gross_amount),
              platformFeeFCFA: Number(p.platform_fee),
              netAmountFCFA: Number(p.net_amount),
              payoutMethodType: p.payout_method_type,
              destinationAccount: p.destination_account,
              destinationHolder: p.destination_holder,
              transactionReference: p.transaction_reference,
              status: p.status,
              notes: p.notes,
              createdAt: p.created_at,
              processedAt: p.processed_at,
              paidAt: p.paid_at,
            }))
          );
        }
      } catch (err) {
        console.warn('Notice chargement financier:', err);
      }
    };

    fetchFinancialData();
  }, [organizer.id]);

  // Ajouter une nouvelle méthode de paiement
  const handleSavePayoutMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountName.trim() || !accountNumber.trim()) return;

    setIsSubmittingMethod(true);
    setMethodSuccessMessage(null);

    const newMethod: PayoutMethod = {
      id: `pm-${Date.now()}`,
      organizerId: organizer.id,
      type: methodType,
      accountName: accountName.trim(),
      accountNumber: accountNumber.trim(),
      bankName: methodType === 'bank_transfer' ? bankName.trim() : undefined,
      isDefault: payoutMethods.length === 0,
      createdAt: new Date().toISOString(),
    };

    const supabase = getSupabaseClient();
    if (supabase && organizer.id) {
      try {
        await supabase.from('organizer_payout_methods').insert({
          organizer_id: organizer.id,
          type: methodType,
          account_name: accountName.trim(),
          account_number: accountNumber.trim(),
          bank_name: methodType === 'bank_transfer' ? bankName.trim() : null,
          is_default: payoutMethods.length === 0,
        });
      } catch (err) {
        console.warn('Sauvegarde méthode locale:', err);
      }
    }

    setPayoutMethods((prev) => [newMethod, ...prev]);
    setIsSubmittingMethod(false);
    setShowAddMethodModal(false);
    setMethodSuccessMessage('Moyen de réception enregistré avec succès.');
    setTimeout(() => setMethodSuccessMessage(null), 4000);
  };

  // Export du relevé financier CSV
  const handleExportStatement = () => {
    const csvRows = [
      ['DATE', 'NUMERO_COMMANDE', 'EVENEMENT', 'CLIENT', 'VENTE_BRUTE_FCFA', 'COMMISSION_6_PCT_FCFA', 'NET_ORGANISATEUR_FCFA', 'STATUT'],
      ...paidOrders.map((o) => [
        new Date(o.createdAt).toLocaleDateString('fr-FR'),
        o.orderNumber,
        `"${(o.eventTitle || 'Événement').replace(/"/g, '""')}"`,
        `"${(o.clientName || 'Client').replace(/"/g, '""')}"`,
        o.grossAmountFCFA || o.totalAmount,
        o.platformFeeFCFA,
        o.netAmountFCFA,
        o.status,
      ]),
    ];

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + csvRows.map((e) => e.join(';')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `releve_financier_tk_pro_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 pt-4 px-4 max-w-4xl mx-auto">
      {/* En-tête avec retour */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <button
            onClick={onBackToDashboard}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 mb-1 transition-colors"
          >
            ← Retour au tableau de bord
          </button>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
            💰 Mes revenus & reversements
          </h1>
          <p className="text-xs text-slate-500">
            Transparence totale : 6 % de frais de service TK PRO CI • 94 % reversés sur votre compte
          </p>
        </div>

        <button
          onClick={handleExportStatement}
          className="hidden sm:flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-50 transition-colors shadow-xs"
        >
          <Download className="w-3.5 h-3.5 text-emerald-600" />
          Exporter le relevé
        </button>
      </div>

      {methodSuccessMessage && (
        <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800 flex items-center gap-2">
          <BadgeCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          {methodSuccessMessage}
        </div>
      )}

      {/* Cartes de synthèse financière */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {/* Ventes brutes */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Ventes brutes</span>
            <TrendingUp className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-xl font-black text-slate-900">
            {formatFCFA(totalGrossSales)}
          </div>
          <p className="text-[10px] text-slate-400 mt-1">100 % des billets payés</p>
        </div>

        {/* Commission 6% */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">Commission (6 %)</span>
            <Percent className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-black text-amber-700">
            {formatFCFA(totalPlatformFee)}
          </div>
          <p className="text-[10px] text-amber-600 mt-1">Frais de service plateforme</p>
        </div>

        {/* Net Organisateur 94% */}
        <div className="bg-white p-4 rounded-2xl border border-emerald-200 shadow-xs bg-gradient-to-b from-white to-emerald-50/30">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">Net organisateur (94 %)</span>
            <Wallet className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-black text-emerald-800">
            {formatFCFA(totalNetRevenue)}
          </div>
          <p className="text-[10px] text-emerald-600 mt-1">Votre part sur les ventes</p>
        </div>

        {/* En attente / Déjà reversé */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">En attente de virement</span>
            <Clock className="w-4 h-4 text-orange-500" />
          </div>
          <div className="text-xl font-black text-orange-600">
            {formatFCFA(availableBalance + totalPendingPayouts)}
          </div>
          <p className="text-[10px] text-slate-400 mt-1">
            Reversé : {formatFCFA(totalPaidPayouts)}
          </p>
        </div>
      </div>

      {/* Bannière de règle de reversement officiel J+2 */}
      <div className="bg-emerald-900 text-white p-4 rounded-2xl mb-6 shadow-xs flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
        <div className="text-xs">
          <h3 className="font-bold text-emerald-200 text-sm mb-1">
            Procédure de reversement sécurisé Côte d’Ivoire (J+2)
          </h3>
          <p className="text-emerald-100/90 leading-relaxed">
            Pour protéger les acheteurs et garantir la sécurité financière des événements, les fonds nets (94 %) sont automatiquement calculés dès chaque achat et débloqués pour virement sur votre compte <strong>Wave</strong>, <strong>Orange Money</strong>, <strong>MTN</strong> ou <strong>compte bancaire</strong> sous 48h ouvrées après la tenue de l’événement.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Section 1 : Moyen de réception des fonds */}
        <div className="lg:col-span-1 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <CreditCard className="w-4 h-4 text-emerald-600" />
              Réception des fonds
            </h2>
            <button
              onClick={() => setShowAddMethodModal(true)}
              className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 bg-emerald-50 px-2.5 py-1 rounded-lg transition-colors"
            >
              <Plus className="w-3 h-3" /> Ajouter
            </button>
          </div>

          {payoutMethods.length === 0 ? (
            <div className="text-center py-6 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
              <Smartphone className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-600">Aucun compte renseigné</p>
              <button
                onClick={() => setShowAddMethodModal(true)}
                className="mt-3 px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold shadow-xs hover:bg-emerald-700"
              >
                Renseigner mon Wave / RIB
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {payoutMethods.map((pm) => (
                <div
                  key={pm.id}
                  className="p-3 border border-slate-200 rounded-xl bg-slate-50/60 flex items-center justify-between"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center font-black text-xs">
                      {pm.type === 'wave' ? '🌊' : pm.type === 'orange_money' ? '🍊' : pm.type === 'mtn_momo' ? '🟡' : '🏦'}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-1">
                        {pm.type === 'wave'
                          ? 'Wave Côte d’Ivoire'
                          : pm.type === 'orange_money'
                          ? 'Orange Money'
                          : pm.type === 'mtn_momo'
                          ? 'MTN Mobile Money'
                          : pm.bankName || 'Virement bancaire'}
                        {pm.isDefault && (
                          <span className="text-[9px] bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded font-bold">
                            Par défaut
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {pm.accountNumber} • {pm.accountName}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Section 2 : Historique des reversements */}
        <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <History className="w-4 h-4 text-emerald-600" />
              Journal des reversements
            </h2>
            <span className="text-xs text-slate-400">
              {payoutsHistory.length} transaction(s)
            </span>
          </div>

          {payoutsHistory.length === 0 ? (
            <div className="text-center py-8 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
              <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-700">Aucun reversement exécuté pour le moment</p>
              <p className="text-[11px] text-slate-500 max-w-sm mx-auto mt-1">
                Dès que vos billets sont vendus et que l’événement est clôturé, vos ordres de virement apparaîtront ici avec leur référence bancaire ou Mobile Money.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-bold">
                    <th className="pb-2">Réf / Date</th>
                    <th className="pb-2">Événement</th>
                    <th className="pb-2">Ventes</th>
                    <th className="pb-2">Net reçu</th>
                    <th className="pb-2">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payoutsHistory.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5">
                        <div className="font-bold text-slate-900">{p.payoutNumber}</div>
                        <div className="text-[10px] text-slate-400">
                          {new Date(p.createdAt).toLocaleDateString('fr-FR')}
                        </div>
                      </td>
                      <td className="py-2.5 font-medium text-slate-700">{p.eventTitle || 'Événement'}</td>
                      <td className="py-2.5 text-slate-600">{formatFCFA(p.grossAmountFCFA)}</td>
                      <td className="py-2.5 font-bold text-emerald-700">{formatFCFA(p.netAmountFCFA)}</td>
                      <td className="py-2.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            p.status === 'paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : p.status === 'processing'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {p.status === 'paid'
                            ? 'Reversé ✅'
                            : p.status === 'processing'
                            ? 'En cours'
                            : 'En attente J+2'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal d'ajout de moyen de réception */}
      {showAddMethodModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-200">
            <h3 className="text-base font-black text-slate-900 mb-1">
              Ajouter un compte de réception
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Sélectionnez votre moyen de paiement pour recevoir vos 94 % de recettes nettes.
            </p>

            <form onSubmit={handleSavePayoutMethod} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Type de compte
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMethodType('wave')}
                    className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                      methodType === 'wave'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    🌊 Wave 🇨🇮
                  </button>
                  <button
                    type="button"
                    onClick={() => setMethodType('orange_money')}
                    className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                      methodType === 'orange_money'
                        ? 'border-orange-500 bg-orange-50 text-orange-800 shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    🍊 Orange Money
                  </button>
                  <button
                    type="button"
                    onClick={() => setMethodType('mtn_momo')}
                    className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                      methodType === 'mtn_momo'
                        ? 'border-yellow-500 bg-yellow-50 text-yellow-800 shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    🟡 MTN MoMo
                  </button>
                  <button
                    type="button"
                    onClick={() => setMethodType('bank_transfer')}
                    className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                      methodType === 'bank_transfer'
                        ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    🏦 Compte bancaire (RIB)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nom & Prénom du titulaire du compte
                </label>
                <input
                  type="text"
                  required
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="Ex: KOUASSI Jean-Philippe"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {methodType === 'bank_transfer' ? 'Numéro de compte / IBAN / RIB' : 'Numéro de téléphone'}
                </label>
                <input
                  type="text"
                  required
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder={methodType === 'bank_transfer' ? 'CI092 01001 012345678901 23' : '+225 07 00 00 00 00'}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              {methodType === 'bank_transfer' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nom de la banque (Optionnel)
                  </label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Ex: Société Générale CI, Ecobank, NSIA..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>
              )}

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddMethodModal(false)}
                  className="flex-1 py-2.5 border border-slate-200 text-slate-700 font-bold text-xs rounded-xl hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingMethod}
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs disabled:opacity-50"
                >
                  {isSubmittingMethod ? 'Enregistrement...' : 'Confirmer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
