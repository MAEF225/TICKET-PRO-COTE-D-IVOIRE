import React, { useState, useEffect } from 'react';
import {
  Database,
  Check,
  Copy,
  ExternalLink,
  ShieldCheck,
  X,
  Activity,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  SlidersHorizontal,
  KeyRound,
  Info,
  Sparkles,
  Link2,
} from 'lucide-react';
import { storage } from '../services/storage';
import {
  getSupabaseClient,
  resolveSupabaseConfig,
  saveCustomSupabaseCredentials,
  resetSupabaseCredentials,
} from '../services/supabase';

interface SupabaseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SupabaseModal: React.FC<SupabaseModalProps> = ({ isOpen, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'config' | 'schema' | 'guide'>('config');
  const sqlSchema = storage.getSupabaseSqlSchema();

  const [config, setConfig] = useState(resolveSupabaseConfig());
  const [inputUrl, setInputUrl] = useState('');
  const [inputKey, setInputKey] = useState('');
  const [isSaved, setIsSaved] = useState(false);

  const [testingPing, setTestingPing] = useState(false);
  const [pingResult, setPingResult] = useState<{ success: boolean; message: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      const current = resolveSupabaseConfig();
      setConfig(current);
      setInputUrl(current.url || '');
      setInputKey(current.anonKey || '');
      setPingResult(null);
      setIsSaved(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCopySql = () => {
    navigator.clipboard.writeText(sqlSchema);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inputUrl.trim() && inputKey.trim()) {
      saveCustomSupabaseCredentials(inputUrl.trim(), inputKey.trim());
      const updated = resolveSupabaseConfig();
      setConfig(updated);
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 2500);

      // Auto test immediately
      handleTestConnection();
    }
  };

  const handleResetToDefault = () => {
    resetSupabaseCredentials();
    const updated = resolveSupabaseConfig();
    setConfig(updated);
    setInputUrl(updated.url || '');
    setInputKey(updated.anonKey || '');
    setPingResult(null);
  };

  const handleTestConnection = async () => {
    setTestingPing(true);
    setPingResult(null);
    try {
      const supabase = getSupabaseClient();
      if (!supabase) {
        setPingResult({
          success: false,
          message: 'Client Supabase non initialisé (URL ou Clé Anon manquante).',
        });
        return;
      }

      const startTime = performance.now();
      const { error } = await supabase.from('events').select('id').limit(1);
      const latency = Math.round(performance.now() - startTime);

      if (error && error.code !== 'PGRST116' && error.code !== '42P01') {
        setPingResult({
          success: false,
          message: `Erreur Supabase [${error.code || 'UNKNOWN'}]: ${error.message} (${latency}ms)`,
        });
      } else {
        setPingResult({
          success: true,
          message: `Connexion active et vérifiée avec succès ! (${latency}ms)`,
        });
      }
    } catch (err: any) {
      setPingResult({
        success: false,
        message: `Échec du test de connexion : ${err?.message || String(err)}`,
      });
    } finally {
      setTestingPing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-[#13101E] border border-purple-500/30 rounded-3xl shadow-[0_0_50px_rgba(168,85,247,0.25)] overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-purple-500/20 flex items-center justify-between bg-[#181329]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-600 to-pink-500 text-white flex items-center justify-center shadow-[0_0_15px_rgba(236,72,153,0.4)]">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-heading font-extrabold text-white">
                  Configuration des clés Supabase
                </h3>
                <span className="text-[10px] px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-300 font-bold border border-purple-500/30">
                  Cloud PostgreSQL
                </span>
              </div>
              <p className="text-xs text-purple-200/60">
                Saisissez votre URL de projet et votre clé Anon Key pour activer la synchronisation live
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-purple-300/40 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex border-b border-purple-500/20 bg-[#0F0C18] px-6 pt-3 gap-3">
          <button
            onClick={() => setActiveTab('config')}
            className={`pb-2.5 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'config'
                ? 'border-pink-500 text-pink-400'
                : 'border-transparent text-purple-300/40 hover:text-white/80'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            Saisie des clés (URL + Anon)
          </button>
          <button
            onClick={() => setActiveTab('guide')}
            className={`pb-2.5 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'guide'
                ? 'border-pink-500 text-pink-400'
                : 'border-transparent text-purple-300/40 hover:text-white/80'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
            Où trouver les clés ?
          </button>
          <button
            onClick={() => setActiveTab('schema')}
            className={`pb-2.5 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'schema'
                ? 'border-pink-500 text-pink-400'
                : 'border-transparent text-purple-300/40 hover:text-white/80'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            Schéma SQL & RPC
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-5 text-white/80 text-sm flex-1">
          {activeTab === 'config' ? (
            <div className="space-y-5">
              {/* Status Banner */}
              <div
                className={`p-4 rounded-2xl border flex items-start justify-between gap-3 ${
                  config.isValid
                    ? 'bg-purple-950/30 border-purple-500/30 text-purple-200'
                    : 'bg-amber-950/30 border-amber-800/60 text-amber-200'
                }`}
              >
                <div className="flex items-start gap-3">
                  {config.isValid ? (
                    <CheckCircle2 className="w-5 h-5 text-pink-400 flex-shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="font-bold text-xs uppercase tracking-wide">
                      {config.isValid ? 'Statut Supabase : Configuré et Actif' : 'Statut Supabase : Clés en attente de saisie'}
                    </p>
                    <p className="text-xs text-purple-200/70 mt-1 font-mono break-all">
                      URL : <span className="text-white font-bold">{config.url || 'Non configurée'}</span>
                    </p>
                    {config.projectRef && (
                      <p className="text-[11px] text-pink-400 font-mono mt-0.5">
                        Projet Ref : {config.projectRef}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleTestConnection}
                  disabled={testingPing || !config.isValid}
                  className="px-3.5 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/40 text-xs font-bold flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer flex-shrink-0 shadow-sm"
                >
                  <Activity className={`w-3.5 h-3.5 ${testingPing ? 'animate-spin' : ''}`} />
                  {testingPing ? 'Test en cours...' : 'Tester la connexion'}
                </button>
              </div>

              {/* Ping Result if available */}
              {pingResult && (
                <div
                  className={`p-3 rounded-xl border text-xs font-mono flex items-center gap-2 ${
                    pingResult.success
                      ? 'bg-pink-500/10 border-pink-500/30 text-pink-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}
                >
                  {pingResult.success ? (
                    <CheckCircle2 className="w-4 h-4 text-pink-400 flex-shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
                  )}
                  <span>{pingResult.message}</span>
                </div>
              )}

              {/* Credentials Form */}
              <form onSubmit={handleSaveCredentials} className="space-y-4 bg-[#0F0C18] p-5 rounded-2xl border border-purple-500/20">
                <div className="flex items-center justify-between border-b border-purple-500/20 pb-2">
                  <h4 className="font-heading font-bold text-white text-xs uppercase tracking-wider flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-pink-400" /> Formulaire de saisie des identifiants
                  </h4>
                  {config.source === 'localStorage' && (
                    <button
                      type="button"
                      onClick={handleResetToDefault}
                      className="text-[11px] text-purple-300/40 hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <RefreshCw className="w-3 h-3" /> Réinitialiser
                    </button>
                  )}
                </div>

                {/* Field 1: Supabase URL */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-purple-200 uppercase tracking-wider flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-pink-400" />
                      1. URL Supabase (VITE_SUPABASE_URL)
                    </label>
                    <span className="text-[11px] text-purple-300/40 font-mono">Format: https://xxx.supabase.co</span>
                  </div>
                  <input
                    type="text"
                    value={inputUrl}
                    onChange={(e) => setInputUrl(e.target.value)}
                    placeholder="https://votre-projet.supabase.co"
                    className="w-full px-3.5 py-2.5 bg-[#181329] border border-purple-500/20 rounded-xl text-xs font-mono text-white placeholder-purple-300/20 focus:outline-none focus:border-pink-500 transition-colors"
                    required
                  />
                </div>

                {/* Field 2: Anon Key */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-purple-200 uppercase tracking-wider flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-pink-400" />
                      2. Clé Publique Anon (VITE_SUPABASE_ANON_KEY)
                    </label>
                    <span className="text-[11px] text-purple-300/40 font-mono">JWT: eyJhbGci...</span>
                  </div>
                  <textarea
                    rows={3}
                    value={inputKey}
                    onChange={(e) => setInputKey(e.target.value)}
                    placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS..."
                    className="w-full px-3.5 py-2 bg-[#181329] border border-purple-500/20 rounded-xl text-xs font-mono text-white placeholder-purple-300/20 focus:outline-none focus:border-pink-500 resize-none transition-colors"
                    required
                  />
                </div>

                {/* Action Buttons */}
                <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <p className="text-[11px] text-purple-300/40">
                    Ces clés sont sauvegardées localement dans votre navigateur en toute sécurité.
                  </p>
                  <button
                    type="submit"
                    className="w-full sm:w-auto px-5 py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 hover:brightness-110 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-2 transition-all shadow-[0_0_15px_rgba(236,72,153,0.4)] cursor-pointer flex-shrink-0"
                  >
                    {isSaved ? <Check className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                    {isSaved ? 'Clés enregistrées & testées !' : 'Enregistrer et activer Supabase'}
                  </button>
                </div>
              </form>
            </div>
          ) : activeTab === 'guide' ? (
            /* Guide tab: Where to find keys in Supabase */
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-purple-950/30 border border-purple-500/30 flex items-start gap-3">
                <Info className="w-5 h-5 text-pink-400 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-white text-xs uppercase tracking-wide">
                    Où récupérer vos clés sur votre compte Supabase :
                  </p>
                  <p className="text-xs text-purple-200/70 leading-relaxed">
                    Suivez ces 4 étapes simples pour trouver votre URL de projet et votre clé publique Anon :
                  </p>
                </div>
              </div>

              <div className="space-y-3 font-sans">
                {/* Step 1 */}
                <div className="p-3.5 rounded-xl bg-[#0F0C18] border border-purple-500/20 flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-purple-600 to-pink-500 text-white font-bold text-xs flex items-center justify-center flex-shrink-0">
                    1
                  </div>
                  <div>
                    <h5 className="font-bold text-white text-xs">Accéder au Dashboard Supabase</h5>
                    <p className="text-xs text-purple-200/60 mt-0.5">
                      Rendez-vous sur <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer" className="text-pink-400 underline inline-flex items-center gap-1">supabase.com/dashboard <ExternalLink className="w-3 h-3" /></a> et sélectionnez votre projet.
                    </p>
                  </div>
                </div>

                {/* Step 2 */}
                <div className="p-3.5 rounded-xl bg-[#0F0C18] border border-purple-500/20 flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-purple-600 to-pink-500 text-white font-bold text-xs flex items-center justify-center flex-shrink-0">
                    2
                  </div>
                  <div>
                    <h5 className="font-bold text-white text-xs">Ouvrir les Paramètres API</h5>
                    <p className="text-xs text-purple-200/60 mt-0.5">
                      Dans le menu latéral gauche tout en bas, cliquez sur l'icône d'engrenage <strong className="text-white">Project Settings</strong>, puis sélectionnez l'onglet <strong className="text-white">API</strong>.
                    </p>
                  </div>
                </div>

                {/* Step 3 */}
                <div className="p-3.5 rounded-xl bg-[#0F0C18] border border-purple-500/20 flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-purple-600 to-pink-500 text-white font-bold text-xs flex items-center justify-center flex-shrink-0">
                    3
                  </div>
                  <div>
                    <h5 className="font-bold text-white text-xs">Copier "Project URL"</h5>
                    <p className="text-xs text-purple-200/60 mt-0.5">
                      Sous la section <strong className="text-white">Project URL</strong>, cliquez sur le bouton Copier (format : <code className="text-pink-400 font-mono">https://xxxxxxxx.supabase.co</code>) et collez-la dans le premier champ.
                    </p>
                  </div>
                </div>

                {/* Step 4 */}
                <div className="p-3.5 rounded-xl bg-[#0F0C18] border border-purple-500/20 flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-purple-600 to-pink-500 text-white font-bold text-xs flex items-center justify-center flex-shrink-0">
                    4
                  </div>
                  <div>
                    <h5 className="font-bold text-white text-xs">Copier "anon public"</h5>
                    <p className="text-xs text-purple-200/60 mt-0.5">
                      Sous la section <strong className="text-white">Project API keys</strong>, copiez la clé étiquetée <strong className="text-pink-400 font-mono">anon (public)</strong> et collez-la dans le second champ.
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setActiveTab('config')}
                  className="px-4 py-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white font-bold text-xs rounded-xl hover:brightness-110 transition-all cursor-pointer shadow-[0_0_12px_rgba(236,72,153,0.35)]"
                >
                  Saisir mes clés maintenant →
                </button>
              </div>
            </div>
          ) : (
            /* Schema SQL Tab */
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-purple-950/30 border border-purple-500/30 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-pink-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-purple-200">Fonction RPC & Tables PostgreSQL</p>
                  <p className="text-xs text-purple-200/70 mt-1 leading-relaxed">
                    Copiez et exécutez ce script SQL dans l'éditeur SQL de votre Dashboard Supabase pour créer la fonction <code className="text-pink-400 font-mono">scan_ticket</code> et les tables d'événements et billets.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-heading font-semibold text-white text-xs uppercase tracking-wider">
                    Schéma SQL & RPC scan_ticket
                  </h4>
                  <button
                    onClick={handleCopySql}
                    className="px-2.5 py-1 rounded-lg bg-purple-500/20 text-pink-300 hover:bg-purple-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-pink-400" /> Schéma Copié !
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copier SQL Supabase
                      </>
                    )}
                  </button>
                </div>

                <div className="relative rounded-2xl bg-[#090712] border border-purple-500/20 p-3 font-mono text-xs text-pink-300/90 max-h-64 overflow-y-auto">
                  <pre className="whitespace-pre-wrap">{sqlSchema}</pre>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-purple-500/20 bg-[#181329] flex items-center justify-between">
          <span className="text-[11px] text-purple-300/40 font-mono">
            Projet: {config.projectRef || 'non défini'}
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 hover:brightness-110 text-white font-bold text-xs transition-all cursor-pointer shadow-[0_0_12px_rgba(236,72,153,0.35)]"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
