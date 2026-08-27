import React, { useState } from 'react';
import { Organizer } from '../types';
import { storage } from '../services/storage';
import { getSupabaseClient, resolveSupabaseConfig } from '../services/supabase';
import {
  User,
  Building,
  Mail,
  Phone,
  ShieldCheck,
  Database,
  CreditCard,
  LogOut,
  Save,
  CheckCircle2,
  Sparkles,
  MapPin,
  FileCheck,
  RotateCcw,
  Trash2,
  Zap,
} from 'lucide-react';

interface ProfileViewProps {
  organizer: Organizer;
  onUpdateOrganizer: (updated: Organizer) => void;
  onLogout: () => void;
  onOpenSupabaseModal: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  organizer,
  onUpdateOrganizer,
  onLogout,
  onOpenSupabaseModal,
}) => {
  const [name, setName] = useState(organizer.name);
  const [companyName, setCompanyName] = useState(organizer.companyName);
  const [email, setEmail] = useState(organizer.email);
  const [phone, setPhone] = useState(organizer.phone || '+225 07 01 02 03 04');
  const [savedSuccess, setSavedSuccess] = useState(false);

  const supabaseConfig = resolveSupabaseConfig();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated: Organizer = {
      ...organizer,
      name,
      companyName,
      email,
      phone,
    };
    storage.saveOrganizer(updated);
    onUpdateOrganizer(updated);

    // Synchronisation avec public.profiles dans Supabase si connecté
    if (supabaseConfig.isValid) {
      const client = getSupabaseClient();
      if (client && organizer.id) {
        try {
          const { error: updateErr } = await client
            .from('profiles')
            .update({
              full_name: name,
              company_name: companyName,
              email: email,
              phone: phone,
              updated_at: new Date().toISOString(),
            })
            .eq('id', organizer.id);

          if (updateErr) {
            console.warn('[PROFILE] Notice update Supabase:', updateErr.message);
          }
        } catch (ex) {
          console.warn('[PROFILE] Exception update Supabase:', ex);
        }
      }
    }

    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2.5 font-heading">
            <User className="w-6 h-6 text-orange-600" />
            Mon Profil Organisateur
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Gérez vos informations de contact, votre structure et vos intégrations techniques 🇨🇮.
          </p>
        </div>

        <button
          onClick={onLogout}
          className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-xs"
        >
          <LogOut className="w-4 h-4" />
          Se déconnecter
        </button>
      </div>

      {savedSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center gap-2 shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          Vos informations ont été enregistrées avec succès !
        </div>
      )}

      {/* Main Form */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column: Avatar & Summary */}
        <div className="md:col-span-1 space-y-4">
          <div className="p-6 rounded-2xl bg-white border border-slate-200 text-center space-y-4 shadow-xs">
            <div className="relative inline-block">
              <img
                src={
                  organizer.avatarUrl ||
                  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200'
                }
                alt={organizer.name}
                className="w-24 h-24 rounded-2xl object-cover mx-auto border-2 border-orange-500 shadow-xs"
              />
              <span className="absolute -bottom-1 -right-1 p-1 bg-orange-600 rounded-lg text-white text-[10px] font-bold">
                🇨🇮
              </span>
            </div>

            <div>
              <h3 className="font-heading font-extrabold text-slate-900 text-base">{name}</h3>
              <p className="text-xs text-orange-600 font-medium">{companyName}</p>
              <p className="text-[11px] text-slate-500 mt-1 flex items-center justify-center gap-1">
                <MapPin className="w-3 h-3 text-slate-400" /> Abidjan, Côte d'Ivoire
              </p>
            </div>

            <div className="pt-2 border-t border-slate-100 text-left space-y-2 text-xs">
              <div className="flex items-center justify-between text-slate-600">
                <span>Rôle</span>
                <span className="font-bold text-slate-900 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px]">
                  Organisateur Certifié
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Formule</span>
                <span className="font-extrabold text-emerald-700">0 FCFA / mois</span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Commission</span>
                <span className="font-black text-orange-600">6 % / vente</span>
              </div>
            </div>
          </div>

          {/* Integrations Card */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3 shadow-xs">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              État des Intégrations
            </h4>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs">
                <Database className="w-4 h-4 text-slate-600" />
                <span className="text-slate-700 font-medium">Supabase Cloud</span>
              </div>
              <button
                onClick={onOpenSupabaseModal}
                className="text-[10px] font-bold text-orange-600 hover:text-orange-700 underline cursor-pointer"
              >
                {supabaseConfig.isValid ? 'Connecté' : 'Configurer'}
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs">
                <CreditCard className="w-4 h-4 text-emerald-600" />
                <span className="text-slate-700 font-medium">Stripe / Paiements</span>
              </div>
              <span className="text-[10px] font-bold text-emerald-600">Prêt</span>
            </div>
          </div>

          {/* Session & Logout Card */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3 shadow-xs">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <LogOut className="w-4 h-4 text-rose-600" />
              Session & Sécurité
            </h4>
            <p className="text-xs text-slate-500">
              Déconnectez-vous en toute sécurité de votre session actuelle sur cet appareil.
            </p>
            <button
              id="btn-profile-logout"
              type="button"
              onClick={onLogout}
              className="w-full py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
            >
              <LogOut className="w-4 h-4" />
              <span>Se déconnecter</span>
            </button>
          </div>
        </div>

        {/* Right Column: Editable Form */}
        <div className="md:col-span-2">
          <form
            onSubmit={handleSave}
            className="p-6 md:p-8 rounded-2xl bg-white border border-slate-200 space-y-5 shadow-xs"
          >
            <div className="border-b border-slate-100 pb-4">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                Coordonnées Professionnelles
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Ces informations apparaîtront sur les billets et reçus envoyés aux clients.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Nom complet</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-orange-500 font-medium"
                  />
                </div>
              </div>

              {/* Company */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Structure / Entreprise</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Building className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    required
                    className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-orange-500 font-medium"
                  />
                </div>
              </div>

              {/* Email */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Adresse e-mail</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-orange-500 font-medium"
                  />
                </div>
              </div>

              {/* Phone */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Numéro de contact (Côte d'Ivoire 🇨🇮)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Phone className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+225 07 01 02 03 04"
                    required
                    className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-orange-500 font-medium"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4 flex justify-end">
              <button
                type="submit"
                className="px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shadow-xs transition-all flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Enregistrer les modifications
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Test Environment & Demo Controls Card */}
      <div className="p-6 rounded-3xl bg-amber-50/70 border border-amber-200/90 shadow-xs relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="flex h-2.5 w-2.5 rounded-full bg-amber-500 animate-pulse" />
              <h2 className="text-sm font-black text-amber-950 font-heading">
                🧪 Environnement de Test & Données Démo
              </h2>
            </div>
            <p className="text-xs text-amber-900/80 max-w-xl">
              Vous pouvez réinitialiser à tout moment l'ensemble des événements, catégories et billets de démonstration pour effectuer de nouveaux tests de contrôle QR et de ventes.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                storage.resetDemoData();
                window.location.reload();
              }}
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-amber-100/60 border border-amber-300 text-amber-950 text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              <RotateCcw className="w-4 h-4 text-amber-600" />
              <span>Réinitialiser Démo</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
