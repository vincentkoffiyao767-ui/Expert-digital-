import React, { useMemo, useState } from 'react';
import {
  Lock,
  ShieldCheck,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  ArrowRight,
  Loader2,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { evaluatePasswordStrength } from '../../utils/validation';

export const AuthGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    data,
    isAuthenticated,
    authChecking,
    authStatus,
    authLockedReason,
    bootstrapAdmin,
    loginWithPassword,
  } = useApp();

  const primaryAdmin = useMemo(
    () =>
      data.users.find((u) => u.role === 'Administrateur' && u.statut === 'Actif') ||
      data.users[0],
    [data.users]
  );

  const [email, setEmail] = useState(primaryAdmin?.email || 'v.koffi@expertdigital.ma');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const isSetupMode = !authStatus.initialized;

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F5F7FB] dark:bg-[#0B1224] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-500 dark:text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
          Vérification de la session sécurisée...
        </div>
      </div>
    );
  }

  if (isAuthenticated) {
    return <>{children}</>;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (isSetupMode) {
      if (!strength.isStrong) {
        setError(
          'Choisissez un mot de passe robuste (8 caractères minimum, majuscule, minuscule et chiffre).'
        );
        return;
      }
      if (password !== confirmPassword) {
        setError('La confirmation ne correspond pas au mot de passe saisi.');
        return;
      }
      setSubmitting(true);
      const res = await bootstrapAdmin(
        primaryAdmin?.id || 'USR-001',
        email.trim().toLowerCase(),
        password
      );
      setSubmitting(false);
      if (!res.ok) {
        setError(res.error || 'Impossible de finaliser la configuration.');
      } else {
        setPassword('');
        setConfirmPassword('');
      }
      return;
    }

    if (!email.trim() || !password) {
      setError('Veuillez saisir votre adresse e-mail et votre mot de passe.');
      return;
    }

    setSubmitting(true);
    const res = await loginWithPassword(email.trim().toLowerCase(), password);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Connexion refusée.');
    } else {
      setPassword('');
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FB] dark:bg-[#0B1224] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-2xl overflow-hidden bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 shadow-xl">
        {/* Left brand panel */}
        <div className="lg:col-span-5 bg-[#101B35] text-white p-8 sm:p-10 flex flex-col justify-between gap-8">
          <div>
            <div className="flex items-center gap-3">
              {data.settings.logo ? (
                <img
                  src={data.settings.logo}
                  alt={data.settings.nomEntreprise}
                  className="w-10 h-10 rounded-xl object-cover border border-white/15"
                />
              ) : (
                <svg width="40" height="40" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                  <rect width="32" height="32" rx="8" fill="#2563EB" />
                  <path d="M9 11h14v3H12.5v2H20v2.8h-7.5v2.2H23v3H9V11Z" fill="white" />
                  <circle cx="23.5" cy="17.4" r="2.1" fill="#93C5FD" />
                </svg>
              )}
              <div>
                <div className="font-display font-bold text-lg tracking-tight">
                  {data.settings.nomEntreprise}
                </div>
                <div className="text-xs text-slate-400">Espace sécurisé</div>
              </div>
            </div>

            <h1 className="mt-8 font-display text-2xl font-bold leading-tight">
              {isSetupMode
                ? 'Activez la protection de votre agence'
                : 'Authentification requise'}
            </h1>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed">
              {isSetupMode
                ? 'Définissez le mot de passe du compte Administrateur pour verrouiller l’accès aux données clients, financières et à l’assistant IA.'
                : 'Connectez-vous avec votre compte personnel pour accéder à votre espace selon vos permissions.'}
            </p>
          </div>

          <div className="space-y-3 text-xs text-slate-300 border-t border-white/10 pt-6">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#60A5FA] shrink-0" />
              <span>Mots de passe hachés côté serveur & session en mémoire</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-[#60A5FA] shrink-0" />
              <span>Contrôle d’accès strict par rôle (RBAC)</span>
            </div>
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-4 h-4 text-[#60A5FA] shrink-0" />
              <span>Protection anti-force-brute et sauvegardes automatiques</span>
            </div>
          </div>
        </div>

        {/* Right form panel */}
        <div className="lg:col-span-7 p-8 sm:p-10 flex flex-col justify-center">
          <div className="mb-6">
            <h2 className="font-display text-xl font-bold text-[#101B35] dark:text-white">
              {isSetupMode ? 'Configuration initiale (Administrateur)' : 'Connexion'}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {isSetupMode
                ? `Compte principal : ${primaryAdmin ? `${primaryAdmin.prenom} ${primaryAdmin.nom}` : 'KOFFI YAO VINCENT'}`
                : 'Saisissez vos identifiants professionnels.'}
            </p>
          </div>

          {authLockedReason && !error && (
            <div className="mb-4 flex items-start gap-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/60 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authLockedReason}</span>
            </div>
          )}

          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Adresse e-mail
              </label>
              <input
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                readOnly={isSetupMode}
                placeholder="nom@expertdigital.ma"
                className={`w-full h-11 px-3.5 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB] ${
                  isSetupMode ? 'opacity-80' : ''
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                {isSetupMode ? 'Nouveau mot de passe administrateur' : 'Mot de passe'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 pl-3.5 pr-11 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-slate-400 hover:text-[#101B35] dark:hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isSetupMode && (
              <>
                {/* Strength indicator */}
                <div className="rounded-lg bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Robustesse</span>
                    <span className={`font-semibold ${strength.colorClass}`}>{strength.label}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[1, 2, 3, 4].map((lvl) => (
                      <div
                        key={lvl}
                        className={`h-1.5 rounded-sm transition-colors ${
                          strength.score >= lvl
                            ? strength.score >= 3
                              ? 'bg-emerald-500'
                              : strength.score === 2
                              ? 'bg-amber-500'
                              : 'bg-rose-500'
                            : 'bg-slate-200 dark:bg-slate-700'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2
                        className={`w-3 h-3 ${strength.checks.length ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-600'}`}
                      />
                      8+ caractères
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2
                        className={`w-3 h-3 ${strength.checks.upper ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-600'}`}
                      />
                      Une majuscule
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2
                        className={`w-3 h-3 ${strength.checks.lower ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-600'}`}
                      />
                      Une minuscule
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2
                        className={`w-3 h-3 ${strength.checks.digit ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-600'}`}
                      />
                      Un chiffre
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Confirmer le mot de passe
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 px-3.5 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-lg bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  {isSetupMode ? 'Activer et accéder à l’espace' : 'Se connecter'}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {!isSetupMode && authStatus.configuredEmails.length > 0 && (
            <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
                Comptes activés
              </div>
              <div className="flex flex-wrap gap-2">
                {authStatus.configuredEmails.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setEmail(em)}
                    className={`px-2.5 py-1 rounded-md text-xs border transition-colors cursor-pointer ${
                      email.toLowerCase() === em
                        ? 'border-[#2563EB] bg-blue-50 dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-400 font-semibold'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
