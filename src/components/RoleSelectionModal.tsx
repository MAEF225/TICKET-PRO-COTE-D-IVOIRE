import React, { useState } from 'react';
import { UserRole } from '../types';
import { Sparkles, CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';
import { getSupabaseClient } from '../services/supabase';

interface RoleSelectionModalProps {
  user: {
    id: string;
    email?: string;
    phone?: string;
    user_metadata?: {
      full_name?: string;
      name?: string;
      given_name?: string;
      family_name?: string;
      avatar_url?: string;
      picture?: string;
    };
  };
  onComplete: (profile: {
    id: string;
    name: string;
    email: string;
    phone: string;
    companyName: string;
    role: UserRole;
    avatarUrl?: string;
  }) => void;
}

export const RoleSelectionModal: React.FC<RoleSelectionModalProps> = ({ user, onComplete }) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>('organizer');

  // Extract name automatically from Google metadata (given_name + family_name or full_name or email)
  const meta = user.user_metadata || {};
  const autoFullName =
    meta.full_name ||
    meta.name ||
    (meta.given_name && meta.family_name ? `${meta.given_name} ${meta.family_name}` : '') ||
    meta.given_name ||
    user.email?.split('@')[0] ||
    'Utilisateur';

  const avatarUrl = meta.avatar_url || meta.picture;
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const supabase = getSupabaseClient();

  const handleConfirmRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    const cleanEmail = user.email || '';
    const cleanPhone = user.phone || '';
    const cleanName = autoFullName.trim();
    const cleanCompany = selectedRole === 'organizer' ? 'Mon Organisation' : 'Contrôle Accès';

    try {
      if (supabase) {
        // Save to public.profiles table
        const profilePayload = {
          id: user.id,
          email: cleanEmail || null,
          full_name: cleanName,
          phone: cleanPhone || null,
          role: selectedRole,
          company_name: cleanCompany,
          avatar_url: avatarUrl || null,
          created_at: new Date().toISOString(),
        };

        const { error: upsertError } = await supabase
          .from('profiles')
          .upsert(profilePayload, { onConflict: 'id' });

        if (upsertError) {
          console.warn('Notice Supabase profiles upsert:', upsertError.message);
        }
      }

      setIsLoading(false);
      onComplete({
        id: user.id,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        companyName: cleanCompany,
        role: selectedRole,
        avatarUrl: avatarUrl,
      });
    } catch (err: any) {
      setIsLoading(false);
      setError(err?.message || 'Une erreur est survenue lors de la configuration.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Top Header Banner */}
        <div className="bg-orange-600 p-6 text-white text-center relative">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md mb-2 shadow-inner">
            <Sparkles className="w-6 h-6 text-white" />
          </div>
          <h2 className="text-xl font-heading font-black">Bienvenue sur TK PRO CI !</h2>
          <p className="text-xs text-orange-100 mt-1 max-w-xs mx-auto">
            Bonjour <span className="font-bold text-white">{autoFullName}</span> 👋
          </p>
        </div>

        <form onSubmit={handleConfirmRole} className="p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-3">
            <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 text-center">
              Que souhaitez-vous faire ?
            </label>

            <div className="grid grid-cols-1 gap-3">
              {/* Option 1: Organisateur */}
              <button
                id="role-option-organizer"
                type="button"
                onClick={() => setSelectedRole('organizer')}
                className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center justify-between ${
                  selectedRole === 'organizer'
                    ? 'border-orange-600 bg-orange-50/70 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-orange-100/80 text-orange-700 flex items-center justify-center text-xl shrink-0">
                    👑
                  </div>
                  <div>
                    <h4 className="font-extrabold text-sm text-slate-900 font-heading">
                      Organisateur
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                      Créer des événements, billetterie et ventes
                    </p>
                  </div>
                </div>
                {selectedRole === 'organizer' && (
                  <CheckCircle2 className="w-5 h-5 text-orange-600 shrink-0" />
                )}
              </button>

              {/* Option 2: Agent Contrôleur */}
              <button
                id="role-option-scanner"
                type="button"
                onClick={() => setSelectedRole('scanner_agent')}
                className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center justify-between ${
                  selectedRole === 'scanner_agent'
                    ? 'border-orange-600 bg-orange-50/70 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center text-xl shrink-0">
                    📱
                  </div>
                  <div>
                    <h4 className="font-extrabold text-sm text-slate-900 font-heading">
                      Agent Contrôleur
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                      Scanner et valider les billets à l'entrée
                    </p>
                  </div>
                </div>
                {selectedRole === 'scanner_agent' && (
                  <CheckCircle2 className="w-5 h-5 text-orange-600 shrink-0" />
                )}
              </button>
            </div>
          </div>

          <div className="pt-2">
            <button
              id="btn-confirm-role"
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 px-4 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-sm shadow-sm shadow-orange-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer active:scale-[0.99]"
            >
              {isLoading ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <span>Accéder à mon espace</span>
                  <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
