import React, { useState, useEffect } from 'react';
import { Ticket, ArrowRight, ShieldCheck, Sparkles, Zap, Phone, AlertCircle, ArrowLeft, KeyRound, CheckCircle2, Mail, Lock, User, Building2 } from 'lucide-react';
import { getSupabaseClient, resolveSupabaseConfig } from '../services/supabase';
import { UserRole } from '../types';

interface LoginViewProps {
  onLoginSuccess: (emailOrPhone: string, userMeta?: { fullName?: string; role?: string; phone?: string; companyName?: string }) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  // Mode: 'login' or 'register' or 'phone_input' or 'phone_otp' or 'forgot_password'
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'phone_input' | 'phone_otp' | 'forgot_password'>('login');
  
  // Email Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [selectedRole, setSelectedRole] = useState<UserRole>('organizer');

  // Forgot Password State
  const [resetEmail, setResetEmail] = useState('');
  const [isResetSent, setIsResetSent] = useState(false);

  // Phone State
  const [phoneCountryCode, setPhoneCountryCode] = useState('+225');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');

  // UI state
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const supabase = getSupabaseClient();

  // Detect and display OAuth errors from callback URL if any
  useEffect(() => {
    if (typeof window === 'undefined') return;

    try {
      const urlParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.startsWith('#') ? window.location.hash.substring(1) : window.location.hash);
      
      const errorMsg = urlParams.get('error_description') || hashParams.get('error_description') || urlParams.get('error') || hashParams.get('error');
      
      if (errorMsg) {
        if (errorMsg.includes('access_denied') || errorMsg.includes('User denied') || errorMsg.includes('cancelled')) {
          setError('Connexion Google annulée par l\'utilisateur.');
        } else if (errorMsg.includes('provider is not enabled') || errorMsg.includes('unsupported provider')) {
          setError('Google OAuth n\'est pas encore activé dans votre Dashboard Supabase (Authentication > Providers > Google).');
        } else if (errorMsg.includes('redirect_uri_mismatch')) {
          setError('Erreur de redirection : L\'URL actuelle n\'est pas autorisée dans Google Cloud Console ou Supabase.');
        } else {
          setError(`Erreur d'authentification Google : ${decodeURIComponent(errorMsg.replace(/\+/g, ' '))}`);
        }
        
        // Clean URL to prevent recurring error banners
        window.history.replaceState(null, '', window.location.pathname);
      }
    } catch (_e) {}
  }, []);

  const getFullPhoneNumber = () => {
    const raw = phoneNumber.trim().replace(/\s+/g, '');
    if (raw.startsWith('+')) return raw;
    return `${phoneCountryCode}${raw}`;
  };

  // 1. Google OAuth Flow
  const handleGoogleLogin = async () => {
    setError('');
    setInfoMsg('');
    setIsGoogleLoading(true);

    try {
      const activeClient = getSupabaseClient();
      if (!activeClient) {
        setError('Configuration Supabase requise. Veuillez renseigner votre URL Supabase et clé Anon.');
        setIsGoogleLoading(false);
        return;
      }

      const redirectUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}${window.location.pathname}`
          : '';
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
            "Erreur de redirection : L'URL de redirection doit être autorisée dans Google Cloud Console et Supabase URL Configuration (Redirect URLs)."
          );
        } else if (msg.includes('load failed') || msg.includes('failed to fetch')) {
          setError(
            "Impossible de joindre le serveur Supabase. Vérifiez votre connexion internet et les variables d'environnement Vercel (VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY)."
          );
        } else {
          setError(oauthError.message || 'Impossible d\'initier la connexion Google.');
        }
        setIsGoogleLoading(false);
      }
      // On success, browser redirects to Google Auth
    } catch (err: any) {
      setIsGoogleLoading(false);
      const msg = (err?.message || '').toLowerCase();
      if (msg.includes('load failed') || msg.includes('failed to fetch')) {
        setError(
          "Impossible de joindre le serveur Supabase. Vérifiez votre connexion internet et les variables Vercel (VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY)."
        );
      } else {
        setError(err?.message || 'Erreur inattendue lors de la connexion Google.');
      }
    }
  };

  // 2. Email + Password LOGIN Flow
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
      const config = resolveSupabaseConfig();
      console.log('[AUTH_LOGIN] 1. DÉBUT CONNEXION', {
        email: cleanEmail,
        hasClient: Boolean(activeClient),
        url: config.url,
        projectRef: config.projectRef,
      });

      if (!activeClient) {
        const errorDetail = !config.url
          ? 'URL Supabase manquante (VITE_SUPABASE_URL ou bouton Supabase).'
          : 'Clé Anon Supabase manquante (VITE_SUPABASE_ANON_KEY ou bouton Supabase).';
        console.error('[AUTH_LOGIN] ERREUR CLIENT:', errorDetail);
        setError(`Configuration Supabase manquante : ${errorDetail} Cliquez sur "Supabase" en haut à droite.`);
        setIsLoading(false);
        return;
      }

      console.log('[AUTH_LOGIN] 2. APPEL supabase.auth.signInWithPassword()...');
      const { data, error: loginErr } = await activeClient.auth.signInWithPassword({
        email: cleanEmail,
        password: password,
      });

      console.log('[AUTH_LOGIN] 3. RÉSULTAT CONNEXION:', {
        userId: data?.user?.id || null,
        userEmail: data?.user?.email || null,
        hasSession: Boolean(data?.session),
        errorMessage: loginErr?.message || null,
        errorStatus: (loginErr as any)?.status || null,
      });

      if (loginErr) {
        setIsLoading(false);
        console.error('[AUTH_LOGIN] ❌ ÉCHEC CONNEXION:', {
          message: loginErr.message,
          status: (loginErr as any)?.status,
        });

        const msg = loginErr.message.toLowerCase();
        if (msg.includes('invalid login credentials') || msg.includes('invalid credentials')) {
          setError('Connexion impossible. Vérifiez votre email et votre mot de passe.');
        } else if (msg.includes('email not confirmed')) {
          setError('Votre adresse email n\'a pas encore été confirmée. Veuillez vérifier vos emails ou cliquer sur le lien de confirmation.');
        } else if (msg.includes('user not found')) {
          setError('Aucun compte trouvé avec cette adresse email. Veuillez créer un compte.');
        } else if (msg.includes('load failed') || msg.includes('fetch') || msg.includes('network') || msg.includes('connection')) {
          setError(`Impossible de contacter le serveur Supabase (${config.projectRef || 'projet'}). Vérifiez que votre projet Supabase est actif (non en pause) et que vos variables VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY sur Vercel sont bien configurées.`);
        } else {
          setError('Connexion impossible. Vérifiez votre email et votre mot de passe.');
        }
        return;
      }

      if (data.user) {
        console.log('[AUTH_LOGIN] ✅ CONNEXION RÉUSSIE !', { userId: data.user.id });
        setIsLoading(false);
        onLoginSuccess(data.user.email || cleanEmail, {
          fullName: data.user.user_metadata?.full_name,
          role: data.user.user_metadata?.role,
          phone: data.user.user_metadata?.phone,
          companyName: data.user.user_metadata?.company_name,
        });
      }
    } catch (err: any) {
      setIsLoading(false);
      console.error('[AUTH_LOGIN] ❌ EXCEPTION INATTENDUE:', err);
      const errStr = (err?.message || '').toLowerCase();
      if (errStr.includes('load failed') || errStr.includes('fetch') || errStr.includes('network')) {
        setError('Impossible de contacter le serveur Supabase. Vérifiez votre connexion Internet et vos variables VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY sur Vercel.');
      } else {
        setError(err?.message || 'Erreur réseau lors de la connexion.');
      }
    }
  };

  // 3. Email + Password REGISTRATION Flow
  const handleEmailRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();

    console.log('[AUTH_SIGNUP] 1. DÉBUT DE L\'INSCRIPTION', {
      email: cleanEmail,
      fullName: cleanName,
      role: selectedRole,
      company: companyName.trim(),
    });

    if (!cleanName) {
      setError('Veuillez saisir votre nom complet.');
      return;
    }

    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setError('Veuillez saisir une adresse email valide.');
      return;
    }

    if (!password || password.length < 6) {
      setError('Votre mot de passe doit respecter les exigences de sécurité (au moins 6 caractères).');
      return;
    }

    if (password !== confirmPassword) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }

    setIsLoading(true);

    try {
      const activeClient = getSupabaseClient();
      const config = resolveSupabaseConfig();
      console.log('[AUTH_SIGNUP] 2. CLIENT CONFIG', {
        hasClient: Boolean(activeClient),
        url: config.url,
        projectRef: config.projectRef,
        source: config.source,
        isValid: config.isValid,
      });

      if (!activeClient) {
        const errorDetail = !config.url
          ? 'URL Supabase manquante (VITE_SUPABASE_URL ou bouton Supabase).'
          : 'Clé Anon Supabase manquante (VITE_SUPABASE_ANON_KEY ou bouton Supabase).';
        console.error('[AUTH_SIGNUP] ERREUR CLIENT:', errorDetail);
        setError(`Configuration Supabase manquante : ${errorDetail} Cliquez sur "Supabase" en haut à droite pour renseigner votre projet.`);
        setIsLoading(false);
        return;
      }

      console.log('[AUTH_SIGNUP] 3. APPEL supabase.auth.signUp() EN COURS...');
      const { data, error: signUpErr } = await activeClient.auth.signUp({
        email: cleanEmail,
        password: password,
        options: {
          data: {
            full_name: cleanName,
            company_name: companyName.trim() || (selectedRole === 'organizer' ? 'Mon Organisation' : 'Contrôle Accès'),
            role: selectedRole,
          },
        },
      });

      console.log('[AUTH_SIGNUP] 4. RÉSULTAT REÇU DE SUPABASE:', {
        userId: data?.user?.id || null,
        userEmail: data?.user?.email || null,
        hasSession: Boolean(data?.session),
        sessionUser: data?.session?.user?.id || null,
        errorMessage: signUpErr?.message || null,
        errorStatus: (signUpErr as any)?.status || null,
        errorName: signUpErr?.name || null,
      });

      if (signUpErr) {
        setIsLoading(false);
        console.error('[AUTH_SIGNUP] ❌ ÉCHEC SIGNUP:', {
          message: signUpErr.message,
          status: (signUpErr as any)?.status,
        });

        const msg = signUpErr.message.toLowerCase();
        if (msg.includes('already registered') || msg.includes('user already exists') || msg.includes('unique constraint')) {
          setError('Cette adresse email est déjà associée à un compte. Veuillez vous connecter.');
        } else if (msg.includes('signup is disabled') || msg.includes('signups not allowed') || msg.includes('disabled')) {
          setError('Les inscriptions sont désactivées dans votre projet Supabase (Authentication > Providers > Email > Enable Signups).');
        } else if (msg.includes('password') || msg.includes('weak')) {
          setError('Votre mot de passe doit respecter les exigences de sécurité (au moins 6 caractères).');
        } else if (msg.includes('email') && msg.includes('invalid')) {
          setError('Veuillez saisir une adresse email valide.');
        } else if (msg.includes('rate limit') || msg.includes('too many requests')) {
          setError('Trop de tentatives d\'inscription. Veuillez patienter quelques minutes.');
        } else if (msg.includes('load failed') || msg.includes('fetch') || msg.includes('network') || msg.includes('connection')) {
          setError(`Impossible de contacter le serveur Supabase (${config.projectRef || 'projet'}). Vérifiez que votre projet Supabase est actif (non en pause) et que vos variables VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY sur Vercel sont bien configurées.`);
        } else {
          setError(`Erreur Supabase Auth : ${signUpErr.message}`);
        }
        return;
      }

      // Check user creation
      if (data.user) {
        console.log('[AUTH_SIGNUP] ✅ UTILISATEUR CRÉÉ DANS auth.users !', {
          id: data.user.id,
          email: data.user.email,
        });

        if (data.session) {
          // Auto-login (Email confirmation disabled in Supabase)
          console.log('[AUTH_SIGNUP] Session active immédiate détectée.');
          setIsLoading(false);
          setInfoMsg('Compte créé avec succès ! Redirection...');
          onLoginSuccess(data.user.email || cleanEmail, {
            fullName: cleanName,
            role: selectedRole,
            companyName: companyName.trim(),
          });
        } else {
          // Confirmation email required
          console.log('[AUTH_SIGNUP] Confirmation par email requise.');
          setIsLoading(false);
          setInfoMsg(`Compte créé avec succès pour ${cleanEmail} ! Si la confirmation par email est activée sur Supabase, veuillez vérifier votre boîte de réception.`);
          setAuthMode('login');
        }
      } else {
        setIsLoading(false);
        console.warn('[AUTH_SIGNUP] Aucun utilisateur retourné.');
        setError('Aucune donnée utilisateur retournée par Supabase.');
      }
    } catch (err: any) {
      setIsLoading(false);
      console.error('[AUTH_SIGNUP] ❌ EXCEPTION INATTENDUE:', err);
      const errStr = (err?.message || '').toLowerCase();
      if (errStr.includes('load failed') || errStr.includes('fetch') || errStr.includes('network')) {
        setError('Impossible de contacter le serveur Supabase. Vérifiez votre connexion Internet et vos variables VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY sur Vercel.');
      } else {
        setError(err?.message || 'Erreur inattendue lors de l\'inscription.');
      }
    }
  };

  // 4. Phone OTP Flow: Step 1 - Send OTP
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    const fullPhone = getFullPhoneNumber();
    if (!phoneNumber.trim() || phoneNumber.trim().length < 6) {
      setError('Veuillez saisir un numéro de téléphone valide.');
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

      const { error: otpErr } = await activeClient.auth.signInWithOtp({
        phone: fullPhone,
      });

      if (otpErr) {
        const msg = otpErr.message.toLowerCase();
        if (
          msg.includes('unsupported phone provider') ||
          msg.includes('provider is not enabled') ||
          msg.includes('sms provider')
        ) {
          setError(
            "Le fournisseur SMS Supabase (Twilio, MessageBird ou Vonage) n'est pas encore activé dans votre Dashboard Supabase (Authentication > Providers > Phone)."
          );
        } else {
          setError(otpErr.message || 'Impossible d\'envoyer le code SMS.');
        }
        setIsLoading(false);
        return;
      }

      setIsLoading(false);
      setInfoMsg(`Code SMS envoyé avec succès au ${fullPhone}`);
      setAuthMode('phone_otp');
    } catch (err: any) {
      setIsLoading(false);
      setError(err?.message || 'Erreur lors de l\'envoi du code SMS.');
    }
  };

  // 5. Phone OTP Flow: Step 2 - Verify OTP
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    const fullPhone = getFullPhoneNumber();
    const token = otpCode.trim();

    if (!token || token.length < 4) {
      setError('Veuillez saisir le code à 6 chiffres reçu par SMS.');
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

      const { data, error: verifyErr } = await activeClient.auth.verifyOtp({
        phone: fullPhone,
        token: token,
        type: 'sms',
      });

      if (verifyErr) {
        setError(verifyErr.message || 'Code de confirmation incorrect ou expiré.');
        setIsLoading(false);
        return;
      }

      if (data.session && data.user) {
        setIsLoading(false);
        onLoginSuccess(data.user.phone || fullPhone, {
          phone: fullPhone,
          fullName: data.user.user_metadata?.full_name || `Utilisateur ${fullPhone.slice(-4)}`,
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

  // 6. Forgot Password Flow
  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    const targetEmail = resetEmail.trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@') || !targetEmail.includes('.')) {
      setError('Veuillez saisir une adresse email valide pour la réinitialisation.');
      return;
    }

    setIsLoading(true);

    try {
      const activeClient = getSupabaseClient();
      if (!activeClient) {
        setError('Client Supabase non configuré. Veuillez vérifier la connexion Supabase.');
        setIsLoading(false);
        return;
      }

      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const { error: resetErr } = await activeClient.auth.resetPasswordForEmail(targetEmail, {
        redirectTo: origin,
      });

      if (resetErr) {
        setIsLoading(false);
        console.error('[AUTH_RESET_PASSWORD] Erreur:', resetErr.message);
        setError(resetErr.message || 'Impossible d\'envoyer le lien de réinitialisation.');
        return;
      }

      setIsLoading(false);
      setIsResetSent(true);
      setInfoMsg(`Un email de réinitialisation avec un lien sécurisé a été envoyé à ${targetEmail}.`);
    } catch (err: any) {
      setIsLoading(false);
      console.error('[AUTH_RESET_PASSWORD] Exception:', err);
      setError(err?.message || 'Erreur lors de l\'envoi du lien de réinitialisation.');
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

          {/* Tabs: Se connecter vs Créer un compte (when in email mode) */}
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

          {/* 1. Google 1-Click Button (Available on Login & Register) */}
          {(authMode === 'login' || authMode === 'register') && (
            <div className="space-y-4 mb-5">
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
                    <span>{authMode === 'login' ? 'Continuer avec Google' : 'S\'inscrire avec Google'}</span>
                  </>
                )}
              </button>

              <div className="relative flex items-center justify-center">
                <div className="border-t border-slate-200 w-full" />
                <span className="bg-white px-3 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  ou par email
                </span>
              </div>
            </div>
          )}

          {/* 2. Email LOGIN Form */}
          {authMode === 'login' && (
            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Adresse email
                </label>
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
                  <label className="text-xs font-bold text-slate-700">
                    Mot de passe
                  </label>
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

              <div className="pt-2 text-center">
                <button
                  id="btn-goto-phone-login"
                  type="button"
                  onClick={() => {
                    setError('');
                    setInfoMsg('');
                    setAuthMode('phone_input');
                  }}
                  className="text-xs font-bold text-slate-600 hover:text-orange-600 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Se connecter avec son numéro de téléphone (+225)</span>
                </button>
              </div>
            </form>
          )}

          {/* 2.b. Forgot Password Form */}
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

          {/* 3. Email REGISTRATION Form */}
          {authMode === 'register' && (
            <form onSubmit={handleEmailRegister} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Nom complet
                </label>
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
                <label className="text-xs font-bold text-slate-700">
                  Adresse email
                </label>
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

              {/* Role Selection */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Votre profil
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    id="role-btn-organizer"
                    type="button"
                    onClick={() => setSelectedRole('organizer')}
                    className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                      selectedRole === 'organizer'
                        ? 'border-orange-600 bg-orange-50/60 text-orange-950 shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-black">🎉 Organisateur</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">Créer & vendre</div>
                  </button>

                  <button
                    id="role-btn-scanner"
                    type="button"
                    onClick={() => setSelectedRole('scanner_agent')}
                    className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                      selectedRole === 'scanner_agent'
                        ? 'border-orange-600 bg-orange-50/60 text-orange-950 shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-black">📱 Agent Contrôle</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">Scanner à l'entrée</div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">
                    Mot de passe
                  </label>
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
                  <label className="text-xs font-bold text-slate-700">
                    Confirmer
                  </label>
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

          {/* 4. Phone Input Form */}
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
                  Retour à la connexion email
                </button>
                <h3 className="text-base font-extrabold text-slate-900 font-heading">
                  Connexion par téléphone
                </h3>
                <p className="text-xs text-slate-500">
                  Un code SMS à 6 chiffres vous sera envoyé pour vous connecter.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Numéro de téléphone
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
                    placeholder="07 00 00 00 00"
                    className="flex-1 px-3.5 py-3 bg-white border border-slate-200 rounded-xl text-sm font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500 font-medium"
                    autoFocus
                    required
                  />
                </div>
              </div>

              <button
                id="btn-submit-phone"
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 px-4 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-sm shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <span>Envoyer le code SMS</span>
                    <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* 5. Phone OTP Verification Form */}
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
                  Modifier le numéro
                </button>
                <h3 className="text-base font-extrabold text-slate-900 font-heading">
                  Saisissez le code SMS
                </h3>
                <p className="text-xs text-slate-500">
                  Code envoyé au <span className="font-semibold text-slate-900 font-mono">{getFullPhoneNumber()}</span>
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Code de validation (6 chiffres)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <input
                    id="otp-code-input"
                    type="text"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-center text-lg font-mono tracking-widest text-slate-900 focus:outline-none focus:border-orange-500 font-bold"
                    autoFocus
                    required
                  />
                </div>
              </div>

              <button
                id="btn-submit-otp"
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 px-4 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-sm shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <span>Valider et continuer</span>
                    <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>

        {/* Test Account Helper Card */}
        <div className="p-4 sm:p-5 rounded-3xl bg-amber-50/80 border border-amber-200/90 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2">
              <span className="flex h-2.5 w-2.5 rounded-full bg-amber-500 animate-pulse" />
              <span className="text-xs font-black text-amber-950 font-heading">
                🧪 Compte de Test Organisateur (Démo 🇨🇮)
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-amber-200/70 text-amber-900 text-[10px] font-extrabold uppercase tracking-wide border border-amber-300/60">
              Prêt à l'emploi
            </span>
          </div>

          <p className="text-[11px] text-amber-900/80 leading-relaxed mb-3.5">
            Utilisez ce compte de test pré-configuré pour tester tout le cycle de vie organisateur : création d'événements, configuration des catégories, génération et contrôle de billets par QR code.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              id="btn-prefill-test-account"
              type="button"
              onClick={() => {
                setAuthMode('login');
                setEmail('organisateur.test@tkpro.ci');
                setPassword('Test@TKPro2026!');
                setConfirmPassword('Test@TKPro2026!');
                setFullName('Kouassi Jean-Philippe (Organisateur Test)');
                setCompanyName('Ivoire Events & Production');
                setSelectedRole('organizer');
                setError('');
                setInfoMsg('Identifiants Email/Mot de passe pré-remplis ! Cliquez sur "Se connecter" ou basculez sur "Créer un compte".');
              }}
              className="py-2.5 px-3 rounded-xl bg-white hover:bg-amber-100/60 border border-amber-300 text-amber-950 text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
            >
              <Zap className="w-3.5 h-3.5 text-amber-600" />
              <span>Pré-remplir Formulaire</span>
            </button>

            <button
              id="btn-quick-demo-access"
              type="button"
              onClick={() => {
                onLoginSuccess('organisateur.test@tkpro.ci', {
                  fullName: 'Kouassi Jean-Philippe (Organisateur Test)',
                  role: 'organizer',
                  companyName: 'Ivoire Events & Production',
                  phone: '+225 07 08 09 10 11',
                });
              }}
              className="py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-200" />
              <span>Accès Démo Immédiat</span>
            </button>
          </div>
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

