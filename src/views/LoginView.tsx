import React, { useState, useEffect, useRef } from 'react';
import {
  Ticket,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  Zap,
  Phone,
  AlertCircle,
  ArrowLeft,
  KeyRound,
  CheckCircle2,
  Mail,
  Lock,
  User,
  Building2,
  RotateCw,
} from 'lucide-react';
import { getSupabaseClient, resolveSupabaseConfig } from '../services/supabase';
import { UserRole } from '../types';

interface LoginViewProps {
  onLoginSuccess: (
    emailOrPhone: string,
    userMeta?: { fullName?: string; role?: string; phone?: string; companyName?: string }
  ) => void;
}

/**
 * Normalise et valide un numéro ivoirien ou international vers le format E.164 (+225XXXXXXXXXX)
 */
export function formatIvorianPhone(
  raw: string,
  defaultPrefix: string = '+225'
): { isValid: boolean; e164: string; error?: string } {
  const cleaned = raw.trim().replace(/[\s\-\.\(\)]/g, '');
  if (!cleaned) {
    return { isValid: false, e164: '', error: 'Entrez votre numéro de téléphone.' };
  }

  // Déjà préfixé avec +
  if (cleaned.startsWith('+')) {
    const digits = cleaned.slice(1);
    if (!/^\d{8,15}$/.test(digits)) {
      return { isValid: false, e164: '', error: 'Format de numéro international invalide.' };
    }
    return { isValid: true, e164: `+${digits}` };
  }

  // Préfixé avec l'indicatif 225
  if (cleaned.startsWith('225') && cleaned.length >= 11) {
    if (!/^\d{11,13}$/.test(cleaned)) {
      return { isValid: false, e164: '', error: 'Numéro de téléphone invalide.' };
    }
    return { isValid: true, e164: `+${cleaned}` };
  }

  // Numéro ivoirien standard à 10 chiffres (ex: 07 XX XX XX XX, 05 XX XX XX XX, 01 XX XX XX XX)
  if (/^0[157]\d{8}$/.test(cleaned)) {
    return { isValid: true, e164: `+225${cleaned}` };
  }

  // Tout numéro à 10 chiffres débutant par 0
  if (/^0\d{9}$/.test(cleaned)) {
    return { isValid: true, e164: `+225${cleaned}` };
  }

  // 8 à 10 chiffres sans le 0 initial pour la Côte d'Ivoire (+225)
  if (defaultPrefix === '+225' && /^[157]\d{7,9}$/.test(cleaned)) {
    return { isValid: true, e164: `+2250${cleaned}` };
  }

  // Fallback général avec indicatif
  const prefix = defaultPrefix.startsWith('+') ? defaultPrefix : `+${defaultPrefix}`;
  const digits = cleaned.replace(/^0+/, '');
  const combined = `${prefix}${digits}`;
  if (!/^\+\d{8,15}$/.test(combined)) {
    return { isValid: false, e164: '', error: 'Numéro de téléphone invalide.' };
  }

  return { isValid: true, e164: combined };
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  // Mode: 'login' | 'register' | 'phone_input' | 'phone_otp' | 'forgot_password'
  const [authMode, setAuthMode] = useState<
    'login' | 'register' | 'phone_input' | 'phone_otp' | 'forgot_password'
  >('login');

  // État du formulaire Email
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [selectedRole, setSelectedRole] = useState<UserRole>('organizer');

  // Mot de passe oublié
  const [resetEmail, setResetEmail] = useState('');
  const [isResetSent, setIsResetSent] = useState(false);

  // Authentification Téléphone SMS OTP
  const [phoneCountryCode, setPhoneCountryCode] = useState('+225');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [formattedPhoneTarget, setFormattedPhoneTarget] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [countdown, setCountdown] = useState(0);
  const timerRef = useRef<any>(null);

  // État UI
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  // Gestion du compte à rebours pour le renvoi de code OTP
  useEffect(() => {
    if (countdown > 0) {
      timerRef.current = setTimeout(() => setCountdown((c) => c - 1), 1000);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [countdown]);

  // Détection des erreurs OAuth éventuelles dans l'URL de retour
  useEffect(() => {
    if (typeof window === 'undefined') return;

    try {
      const urlParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(
        window.location.hash.startsWith('#')
          ? window.location.hash.substring(1)
          : window.location.hash
      );

      const errorMsg =
        urlParams.get('error_description') ||
        hashParams.get('error_description') ||
        urlParams.get('error') ||
        hashParams.get('error');

      if (errorMsg) {
        if (
          errorMsg.includes('access_denied') ||
          errorMsg.includes('User denied') ||
          errorMsg.includes('cancelled')
        ) {
          setError("Connexion Google annulée par l'utilisateur.");
        } else if (
          errorMsg.includes('provider is not enabled') ||
          errorMsg.includes('unsupported provider')
        ) {
          setError(
            "Google OAuth n'est pas encore activé dans votre Dashboard Supabase (Authentication > Providers > Google)."
          );
        } else if (errorMsg.includes('redirect_uri_mismatch')) {
          setError(
            "Erreur de redirection : L'URL actuelle n'est pas autorisée dans Google Cloud Console ou Supabase."
          );
        } else {
          setError(
            `Erreur d'authentification Google : ${decodeURIComponent(
              errorMsg.replace(/\+/g, ' ')
            )}`
          );
        }

        // Nettoyage de l'URL pour ne pas réafficher le message d'erreur au rechargement
        window.history.replaceState(null, '', window.location.pathname);
      }
    } catch (_e) {}
  }, []);

  // 1. Flux Google OAuth (1-clic direct)
  const handleGoogleLogin = async () => {
    setError('');
    setInfoMsg('');
    setIsGoogleLoading(true);

    try {
      const activeClient = getSupabaseClient();
      if (!activeClient) {
        setError('Configuration Supabase requise. Vérifiez votre URL Supabase et clé Anon.');
        setIsGoogleLoading(false);
        return;
      }

      const redirectUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}${window.location.pathname}`
          : '';

      console.log('[AUTH_GOOGLE] Initiation de la connexion Google OAuth vers:', redirectUrl);
      const { error: oauthError } = await activeClient.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUrl,
          queryParams: {
            access_type: 'offline',
            prompt: 'select_account',
          },
        },
      });

      if (oauthError) {
        const msg = (oauthError.message || '').toLowerCase();
        if (
          msg.includes('provider is not enabled') ||
          msg.includes('unsupported provider')
        ) {
          setError(
            "Google OAuth n'est pas encore activé dans votre Dashboard Supabase (Authentication > Providers > Google)."
          );
        } else if (msg.includes('redirect_uri_mismatch') || msg.includes('redirect uri')) {
          setError(
            "Erreur de redirection : L'URL de redirection doit être autorisée dans Google Cloud Console et Supabase (Redirect URLs)."
          );
        } else if (msg.includes('load failed') || msg.includes('failed to fetch')) {
          setError(
            "Impossible de joindre le serveur Supabase. Vérifiez votre connexion internet et les variables Vercel (VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY)."
          );
        } else {
          setError(oauthError.message || "Impossible d'initier la connexion Google.");
        }
        setIsGoogleLoading(false);
      }
      // En cas de succès, le navigateur redirige directement vers Google
    } catch (err: any) {
      setIsGoogleLoading(false);
      const msg = (err?.message || '').toLowerCase();
      if (msg.includes('load failed') || msg.includes('failed to fetch')) {
        setError(
          "Impossible de joindre le serveur Supabase. Vérifiez votre connexion internet et les variables Vercel."
        );
      } else {
        setError(err?.message || 'Erreur inattendue lors de la connexion Google.');
      }
    }
  };

  // 2. Flux Email + Mot de passe (Connexion)
  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError('Veuillez saisir votre email et votre mot de passe.');
      return;
    }

    setIsLoading(true);

    try {
      const activeClient = getSupabaseClient();
      if (!activeClient) {
        setError('Configuration Supabase manquante.');
        setIsLoading(false);
        return;
      }

      const { data, error: loginErr } = await activeClient.auth.signInWithPassword({
        email: cleanEmail,
        password: password,
      });

      if (loginErr) {
        setIsLoading(false);
        const msg = loginErr.message.toLowerCase();
        if (
          msg.includes('invalid login credentials') ||
          msg.includes('invalid credentials')
        ) {
          setError('Connexion impossible. Vérifiez votre email et votre mot de passe.');
        } else if (msg.includes('email not confirmed')) {
          setError(
            "Votre adresse email n'a pas encore été confirmée. Veuillez vérifier vos emails."
          );
        } else if (msg.includes('user not found')) {
          setError('Aucun compte trouvé avec cette adresse email. Veuillez créer un compte.');
        } else {
          setError('Connexion impossible. Vérifiez votre email et votre mot de passe.');
        }
        return;
      }

      if (data.user) {
        setIsLoading(false);
        onLoginSuccess(data.user.email || cleanEmail, {
          fullName: data.user.user_metadata?.full_name,
          role: data.user.user_metadata?.role || 'organizer',
          phone: data.user.user_metadata?.phone,
          companyName: data.user.user_metadata?.company_name,
        });
      }
    } catch (err: any) {
      setIsLoading(false);
      setError(err?.message || 'Erreur réseau lors de la connexion.');
    }
  };

  // 3. Flux Email + Mot de passe (Inscription)
  const handleEmailRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();

    if (!cleanName) {
      setError('Veuillez saisir votre nom complet.');
      return;
    }

    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setError('Veuillez saisir une adresse email valide.');
      return;
    }

    if (!password || password.length < 6) {
      setError('Le mot de passe doit comporter au moins 6 caractères.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Les mots de passe ne correspondent pas.');
      return;
    }

    setIsLoading(true);

    try {
      const activeClient = getSupabaseClient();
      if (!activeClient) {
        setError('Client Supabase non initialisé.');
        setIsLoading(false);
        return;
      }

      const { data, error: signUpErr } = await activeClient.auth.signUp({
        email: cleanEmail,
        password: password,
        options: {
          data: {
            full_name: cleanName,
            role: selectedRole || 'organizer',
            company_name: companyName.trim() || 'Mon Organisation',
          },
        },
      });

      if (signUpErr) {
        setIsLoading(false);
        const msg = signUpErr.message.toLowerCase();
        if (
          msg.includes('already registered') ||
          msg.includes('user already exists') ||
          msg.includes('unique constraint')
        ) {
          setError('Cette adresse email est déjà associée à un compte. Veuillez vous connecter.');
        } else {
          setError(`Erreur d'inscription : ${signUpErr.message}`);
        }
        return;
      }

      if (data.user) {
        if (data.session) {
          setIsLoading(false);
          setInfoMsg('Compte créé avec succès ! Redirection vers votre Dashboard...');
          onLoginSuccess(data.user.email || cleanEmail, {
            fullName: cleanName,
            role: selectedRole || 'organizer',
            companyName: companyName.trim(),
          });
        } else {
          setIsLoading(false);
          setInfoMsg(
            `Compte créé avec succès pour ${cleanEmail} ! Veuillez vérifier votre boîte email si la confirmation est activée.`
          );
          setAuthMode('login');
        }
      }
    } catch (err: any) {
      setIsLoading(false);
      setError(err?.message || "Erreur inattendue lors de l'inscription.");
    }
  };

  // 4. Flux Téléphone SMS OTP : Étape 1 - Demande de code OTP
  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError('');
    setInfoMsg('');

    const parsed = formatIvorianPhone(phoneNumber, phoneCountryCode);
    if (!parsed.isValid) {
      setError(parsed.error || 'Numéro de téléphone invalide.');
      return;
    }

    const formattedTarget = parsed.e164;
    setFormattedPhoneTarget(formattedTarget);
    setIsLoading(true);

    try {
      const activeClient = getSupabaseClient();
      if (!activeClient) {
        setIsLoading(false);
        setError('Client Supabase non disponible.');
        return;
      }

      console.log('[AUTH_PHONE_OTP] Demande d\'envoi OTP au:', formattedTarget);
      const { error: otpErr } = await activeClient.auth.signInWithOtp({
        phone: formattedTarget,
      });

      if (otpErr) {
        setIsLoading(false);
        const msg = otpErr.message.toLowerCase();
        if (
          msg.includes('unsupported phone provider') ||
          msg.includes('provider is not enabled') ||
          msg.includes('sms provider')
        ) {
          setError(
            "Le fournisseur SMS Supabase (Twilio, MessageBird ou Vonage) doit être configuré et activé dans votre Dashboard Supabase (Authentication > Providers > Phone)."
          );
        } else if (msg.includes('rate limit') || msg.includes('too many requests')) {
          setError('Trop de demandes de code SMS. Veuillez patienter avant de réessayer.');
        } else {
          setError(otpErr.message || "Impossible d'envoyer le code SMS.");
        }
        return;
      }

      setIsLoading(false);
      setCountdown(60);
      setInfoMsg(`Nous vous avons envoyé un code par SMS au ${formattedTarget}.`);
      setAuthMode('phone_otp');
    } catch (err: any) {
      setIsLoading(false);
      setError(err?.message || "Erreur lors de l'envoi du code SMS.");
    }
  };

  // 5. Flux Téléphone SMS OTP : Étape 2 - Vérification du code OTP
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    const token = otpCode.trim();
    if (!token || token.length < 4) {
      setError('Entrez le code à 6 chiffres reçu par SMS.');
      return;
    }

    setIsLoading(true);

    try {
      const activeClient = getSupabaseClient();
      if (!activeClient) {
        setIsLoading(false);
        setError('Client Supabase non disponible.');
        return;
      }

      const targetPhone =
        formattedPhoneTarget || formatIvorianPhone(phoneNumber, phoneCountryCode).e164;
      console.log('[AUTH_PHONE_VERIFY] Validation OTP pour:', targetPhone);

      const { data, error: verifyErr } = await activeClient.auth.verifyOtp({
        phone: targetPhone,
        token: token,
        type: 'sms',
      });

      if (verifyErr) {
        setIsLoading(false);
        const msg = verifyErr.message.toLowerCase();
        if (
          msg.includes('expired') ||
          msg.includes('invalid') ||
          msg.includes('token') ||
          msg.includes('code')
        ) {
          setError('Code incorrect ou expiré. Demandez un nouveau code.');
        } else {
          setError(verifyErr.message || 'Code incorrect.');
        }
        return;
      }

      if (data.session && data.user) {
        setIsLoading(false);
        setInfoMsg('Connexion réussie !');
        onLoginSuccess(data.user.phone || targetPhone, {
          phone: targetPhone,
          fullName:
            data.user.user_metadata?.full_name ||
            data.user.user_metadata?.name ||
            `Utilisateur ${targetPhone.slice(-4)}`,
          role: 'organizer',
        });
        return;
      }

      setIsLoading(false);
      setError('Vérification impossible.');
    } catch (err: any) {
      setIsLoading(false);
      setError(err?.message || 'Erreur de vérification du code.');
    }
  };

  // 6. Mot de passe oublié
  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    const targetEmail = resetEmail.trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@') || !targetEmail.includes('.')) {
      setError('Veuillez saisir une adresse email valide.');
      return;
    }

    setIsLoading(true);

    try {
      const activeClient = getSupabaseClient();
      if (!activeClient) {
        setError('Client Supabase non configuré.');
        setIsLoading(false);
        return;
      }

      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const { error: resetErr } = await activeClient.auth.resetPasswordForEmail(targetEmail, {
        redirectTo: origin,
      });

      if (resetErr) {
        setIsLoading(false);
        setError(resetErr.message || "Impossible d'envoyer le lien de réinitialisation.");
        return;
      }

      setIsLoading(false);
      setIsResetSent(true);
      setInfoMsg(
        `Un email de réinitialisation avec un lien sécurisé a été envoyé à ${targetEmail}.`
      );
    } catch (err: any) {
      setIsLoading(false);
      setError(err?.message || "Erreur lors de l'envoi du lien de réinitialisation.");
    }
  };

  return (
    <div id="login-screen" className="min-h-[80vh] flex items-center justify-center py-6 px-4">
      <div className="w-full max-w-md space-y-6">
        {/* Header Branding */}
        <div className="text-center space-y-2.5">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-orange-600 text-white shadow-md shadow-orange-600/20">
            <Ticket className="w-7 h-7 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight font-heading">
              TK PRO <span className="text-orange-600">CI</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5 font-medium">
              Billetterie & Contrôle d'Accès Sécurisé 🇨🇮
            </p>
            <div className="inline-flex items-center gap-1.5 mt-2 px-3 py-1 rounded-full bg-orange-50 text-orange-800 border border-orange-200 text-[11px] font-extrabold">
              <span>0 FCFA inscription</span>
              <span>•</span>
              <span>0 FCFA création</span>
              <span>•</span>
              <span className="text-orange-600 font-black">6 % / vente</span>
            </div>
          </div>
        </div>

        {/* Main Auth Card */}
        <div className="p-6 sm:p-7 rounded-3xl bg-white border border-slate-200 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-orange-600" />

          {/* Feedback messages */}
          {error && (
            <div className="mb-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="flex-1 leading-relaxed">{error}</span>
            </div>
          )}

          {infoMsg && (
            <div className="mb-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span className="flex-1 leading-relaxed">{infoMsg}</span>
            </div>
          )}

          {/* Tabs: Se connecter vs Créer un compte */}
          {(authMode === 'login' || authMode === 'register') && (
            <div className="flex rounded-xl bg-slate-100 p-1 mb-5">
              <button
                id="tab-btn-login"
                type="button"
                onClick={() => {
                  setError('');
                  setInfoMsg('');
                  setAuthMode('login');
                }}
                className={`flex-1 py-2 text-xs font-extrabold rounded-lg transition-all cursor-pointer ${
                  authMode === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Se connecter
              </button>
              <button
                id="tab-btn-register"
                type="button"
                onClick={() => {
                  setError('');
                  setInfoMsg('');
                  setAuthMode('register');
                }}
                className={`flex-1 py-2 text-xs font-extrabold rounded-lg transition-all cursor-pointer ${
                  authMode === 'register'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Créer un compte
              </button>
            </div>
          )}

          {/* Primary Quick Auth Methods: Google & Phone */}
          {(authMode === 'login' || authMode === 'register') && (
            <div className="space-y-2.5 mb-5">
              {/* 1. Continuer avec Google */}
              <button
                id="btn-google-login"
                type="button"
                onClick={handleGoogleLogin}
                disabled={isGoogleLoading || isLoading}
                className="w-full py-3.5 px-4 rounded-2xl bg-white hover:bg-slate-50 border-2 border-slate-200 hover:border-slate-300 text-slate-900 font-bold text-sm shadow-xs transition-all flex items-center justify-center gap-3 cursor-pointer disabled:opacity-50 active:scale-[0.99]"
              >
                {isGoogleLoading ? (
                  <div className="w-5 h-5 border-2 border-slate-700 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                    <span>Continuer avec Google</span>
                  </>
                )}
              </button>

              {/* 2. Continuer avec mon téléphone */}
              <button
                id="btn-phone-quick-login"
                type="button"
                onClick={() => {
                  setError('');
                  setInfoMsg('');
                  setAuthMode('phone_input');
                }}
                className="w-full py-3.5 px-4 rounded-2xl bg-orange-50 hover:bg-orange-100 border-2 border-orange-200 hover:border-orange-300 text-orange-950 font-bold text-sm shadow-xs transition-all flex items-center justify-center gap-2.5 cursor-pointer active:scale-[0.99]"
              >
                <Phone className="w-4 h-4 text-orange-600" />
                <span>Continuer avec mon téléphone (+225)</span>
              </button>

              <div className="relative flex items-center justify-center pt-2">
                <div className="border-t border-slate-200 w-full" />
                <span className="bg-white px-3 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  ou par email
                </span>
              </div>
            </div>
          )}

          {/* 2. Formulaire Email CONNEXION */}
          {authMode === 'login' && (
            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Adresse email</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    id="login-email-input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="organisateur@exemple.ci"
                    className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500 font-medium"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">Mot de passe</label>
                  <button
                    id="btn-forgot-password-link"
                    type="button"
                    onClick={() => {
                      setError('');
                      setInfoMsg('');
                      setIsResetSent(false);
                      setResetEmail(email);
                      setAuthMode('forgot_password');
                    }}
                    className="text-xs font-bold text-orange-600 hover:text-orange-700 cursor-pointer"
                  >
                    Mot de passe oublié ?
                  </button>
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    id="login-password-input"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500 font-medium"
                    required
                  />
                </div>
              </div>

              <button
                id="btn-submit-email-login"
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 px-4 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-sm shadow-sm shadow-orange-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer active:scale-[0.99]"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <span>Se connecter</span>
                    <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* 2.b. Mot de passe oublié */}
          {authMode === 'forgot_password' && (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setError('');
                    setInfoMsg('');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Retour à la connexion</span>
                </button>
                <h3 className="text-base font-bold text-slate-900">
                  Réinitialisation du mot de passe
                </h3>
                <p className="text-xs text-slate-500">
                  Entrez votre adresse email pour recevoir un lien de réinitialisation sécurisé.
                </p>
              </div>

              {!isResetSent ? (
                <>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      Adresse email du compte
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Mail className="w-4 h-4" />
                      </div>
                      <input
                        id="reset-email-input"
                        type="email"
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder="organisateur@exemple.ci"
                        className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500 font-medium"
                        required
                      />
                    </div>
                  </div>

                  <button
                    id="btn-submit-forgot-password"
                    type="submit"
                    disabled={isLoading}
                    className="w-full py-3.5 px-4 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-sm shadow-sm shadow-orange-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer active:scale-[0.99]"
                  >
                    {isLoading ? (
                      <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <span>Envoyer le lien de réinitialisation</span>
                        <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                      </>
                    )}
                  </button>
                </>
              ) : (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setError('');
                      setInfoMsg('');
                    }}
                    className="w-full py-3 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition-all cursor-pointer"
                  >
                    Revenir à la page de connexion
                  </button>
                </div>
              )}
            </form>
          )}

          {/* 3. Formulaire Email INSCRIPTION */}
          {authMode === 'register' && (
            <form onSubmit={handleEmailRegister} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Nom complet</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    id="register-name-input"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Jean-Eudes Kouassi"
                    className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500 font-medium"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Adresse email</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    id="register-email-input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="organisateur@exemple.ci"
                    className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500 font-medium"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Nom de structure / Organisation (Optionnel)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <input
                    id="register-company-input"
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Abidjan Events Pro"
                    className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500 font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Mot de passe</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      id="register-password-input"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min. 6 car."
                      className="w-full pl-10 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500 font-medium"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Confirmer</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      id="register-confirm-password-input"
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Identique"
                      className="w-full pl-10 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500 font-medium"
                      required
                    />
                  </div>
                </div>
              </div>

              <button
                id="btn-submit-email-register"
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 px-4 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-sm shadow-sm shadow-orange-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer active:scale-[0.99]"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <span>Créer mon compte</span>
                    <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* 4. Formulaire Téléphone (Étape 1: Entrez votre numéro de téléphone) */}
          {authMode === 'phone_input' && (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setError('');
                    setInfoMsg('');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Retour
                </button>
                <h3 className="text-base font-extrabold text-slate-900 font-heading">
                  Se connecter avec mon téléphone
                </h3>
                <p className="text-xs text-slate-500">
                  Entrez votre numéro de téléphone pour recevoir un code de confirmation par SMS.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Numéro de téléphone (+225)
                </label>
                <div className="flex gap-2">
                  <select
                    value={phoneCountryCode}
                    onChange={(e) => setPhoneCountryCode(e.target.value)}
                    className="px-2.5 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-orange-500"
                  >
                    <option value="+225">🇨🇮 +225</option>
                    <option value="+33">🇫🇷 +33</option>
                    <option value="+221">🇸🇳 +221</option>
                    <option value="+223">🇲🇱 +223</option>
                    <option value="+226">🇧🇫 +226</option>
                  </select>
                  <input
                    id="phone-number-input"
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="07 01 02 03 04"
                    className="flex-1 px-3.5 py-3 bg-white border border-slate-200 rounded-xl text-sm font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500 font-medium"
                    autoFocus
                    required
                  />
                </div>
                <p className="text-[11px] text-slate-400">
                  Formats acceptés : 07 XX XX XX XX, 05 XX XX XX XX, 01 XX XX XX XX
                </p>
              </div>

              <button
                id="btn-submit-phone"
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 px-4 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-sm shadow-sm shadow-orange-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer active:scale-[0.99]"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <span>Recevoir le code</span>
                    <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* 5. Formulaire Vérification SMS OTP (Étape 2: Entrez le code reçu par SMS) */}
          {authMode === 'phone_otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('phone_input');
                    setError('');
                    setInfoMsg('');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Changer de numéro
                </button>
                <h3 className="text-base font-extrabold text-slate-900 font-heading">
                  Entrez le code reçu par SMS
                </h3>
                <p className="text-xs text-slate-500">
                  Nous vous avons envoyé un code de validation à 6 chiffres au{' '}
                  <span className="font-semibold text-slate-900 font-mono">
                    {formattedPhoneTarget}
                  </span>
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Code SMS (6 chiffres)</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <input
                    id="otp-code-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-center text-xl font-mono tracking-widest text-slate-900 focus:outline-none focus:border-orange-500 font-extrabold"
                    autoFocus
                    required
                  />
                </div>
              </div>

              <button
                id="btn-submit-otp"
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 px-4 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-sm shadow-sm shadow-orange-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer active:scale-[0.99]"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <span>Vérifier le code</span>
                    <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                  </>
                )}
              </button>

              {/* Renvoyer le code avec compte à rebours */}
              <div className="pt-2 text-center">
                <button
                  id="btn-resend-otp"
                  type="button"
                  disabled={countdown > 0 || isLoading}
                  onClick={() => handleSendOtp()}
                  className="text-xs font-bold text-slate-600 hover:text-orange-600 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <RotateCw
                    className={`w-3.5 h-3.5 ${countdown > 0 ? 'animate-spin opacity-40' : ''}`}
                  />
                  <span>
                    {countdown > 0
                      ? `Renvoyer le code dans ${countdown}s`
                      : 'Renvoyer le code par SMS'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Feature Highlights */}
        <div className="grid grid-cols-3 gap-2 text-center text-[10px] text-slate-500 font-medium">
          <div className="p-2.5 rounded-2xl bg-white border border-slate-200 flex flex-col items-center gap-1 shadow-xs">
            <ShieldCheck className="w-4 h-4 text-orange-600" />
            <span>Anti-fraude QR</span>
          </div>
          <div className="p-2.5 rounded-2xl bg-white border border-slate-200 flex flex-col items-center gap-1 shadow-xs">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>Pass WhatsApp</span>
          </div>
          <div className="p-2.5 rounded-2xl bg-white border border-slate-200 flex flex-col items-center gap-1 shadow-xs">
            <Zap className="w-4 h-4 text-orange-600" />
            <span>100 % Mobile</span>
          </div>
        </div>
      </div>
    </div>
  );
};
