import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  mapFirebaseAuthError,
  registerWithEmail,
  resetPasswordWithEmail,
  signInWithEmail,
} from '../lib/firebase';
import { validateAuthCredentials, type AuthFormMode } from '../utils/studyEngine';

interface AuthModalProps {
  isOpen: boolean;
  initialMode: 'login' | 'signup';
  brandName: string;
  brandLogoUrl: string;
  onClose: () => void;
  onGoogleAuth: () => Promise<void>;
  onAuthSuccess?: (displayName?: string) => void;
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.8 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
      />
      <path
        fill="#34A853"
        d="M3.6 7.4l3.2 2.3C7.7 7.6 9.7 6 12 6c1.8 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 8.2 2.5 4.9 4.6 3.6 7.4z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.5c2.5 0 4.6-.8 6.2-2.3l-2.9-2.4c-.8.6-1.9 1-3.3 1-2.5 0-4.6-1.7-5.3-4l-3.2 2.5c1.4 3 4.5 5.2 8.5 5.2z"
      />
      <path
        fill="#4285F4"
        d="M21.1 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.4-1.1 2.4-2.1 3.1l2.9 2.4c1.7-1.6 2.9-4 2.9-7.8z"
      />
    </svg>
  );
}

export function AuthModal({
  isOpen,
  initialMode,
  brandName,
  brandLogoUrl,
  onClose,
  onGoogleAuth,
  onAuthSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthFormMode>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setErrorMessage(null);
      setSuccessMessage(null);
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setShowConfirmPassword(false);
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting && !googleLoading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, googleLoading, onClose]);

  if (!isOpen) return null;

  const isBusy = submitting || googleLoading;

  const handleSwitchMode = (nextMode: AuthFormMode) => {
    if (isBusy) return;
    setMode(nextMode);
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const validationError = validateAuthCredentials({
      mode,
      email,
      password,
      confirmPassword,
      displayName,
    });
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
        onClose();
      } else if (mode === 'signup') {
        await registerWithEmail(email, password, displayName);
        onAuthSuccess?.(displayName.trim() || undefined);
        onClose();
      } else {
        await resetPasswordWithEmail(email);
        setSuccessMessage(
          'Enviamos um link de recuperação para o seu e-mail. Confira sua caixa de entrada e o spam.',
        );
      }
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      if (mapped) {
        setErrorMessage(mapped);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    if (isBusy) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setGoogleLoading(true);
    try {
      await onGoogleAuth();
      onClose();
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      if (mapped) {
        setErrorMessage(mapped);
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const modalTitle =
    mode === 'login'
      ? 'Entrar na sua conta'
      : mode === 'signup'
        ? 'Cadastrar nova conta'
        : 'Recuperar senha';

  const modalSubtitle =
    mode === 'login'
      ? 'Escolha entrar com e-mail e senha ou com sua conta Google.'
      : mode === 'signup'
        ? 'Crie sua conta com e-mail e senha ou usando o Google para salvar na nuvem.'
        : 'Informe o e-mail da sua conta para receber o link de redefinição.';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 dark:bg-black/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isBusy) {
          onClose();
        }
      }}
    >
      <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-2xl">
        {/* Subtle Brand Logo Watermark inside Modal (Dark mode only) */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 hidden dark:flex items-center justify-center overflow-hidden"
        >
          <img
            src={brandLogoUrl}
            alt=""
            className="w-72 h-72 object-contain opacity-[0.06]"
          />
        </div>

        {/* Header with Prominent Brand Logo */}
        <div className="relative z-10 px-6 pt-5 pb-4 border-b border-slate-200 dark:border-zinc-800/90 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-14 h-14 flex items-center justify-center shrink-0">
              <img
                src={brandLogoUrl}
                alt={`Logotipo ${brandName}`}
                className="w-full h-full object-contain [filter:hue-rotate(215deg)_saturate(1.25)] dark:[filter:none] drop-shadow-[0_2px_10px_rgba(37,99,235,0.24)] dark:drop-shadow-[0_0_10px_rgba(220,38,38,0.3)]"
              />
            </span>
            <div className="space-y-0.5 min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-red-400">
                {brandName}
              </div>
              <h2 id="auth-modal-title" className="text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-50 leading-tight">
                {modalTitle}
              </h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">{modalSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Fechar janela de acesso"
            className="p-1.5 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800/80 rounded-lg transition-colors cursor-pointer disabled:opacity-50 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative z-10 p-6 space-y-5">
          {/* Entrar / Cadastrar Mode Switcher */}
          {mode !== 'reset' ? (
            <div
              role="tablist"
              aria-label="Modo de acesso"
              className="grid grid-cols-2 p-1 bg-[#F8FAFC] dark:bg-[#09090B] border border-slate-200 dark:border-zinc-800 rounded-xl"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => handleSwitchMode('login')}
                className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => handleSwitchMode('signup')}
                className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                Cadastrar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleSwitchMode('login')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar para entrar</span>
            </button>
          )}

          {/* Inline Error Alert */}
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/40 text-xs text-red-700 dark:text-red-200 leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Inline Success Alert */}
          {successMessage && (
            <div
              role="status"
              className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/40 text-xs text-emerald-800 dark:text-emerald-200 leading-relaxed"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Email & Password Form */}
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label htmlFor="auth-display-name" className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Nome <span className="text-slate-500 dark:text-zinc-500">(opcional)</span>
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-500 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-display-name"
                    type="text"
                    autoComplete="name"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    placeholder="Ex.: Dr. Pedro"
                    maxLength={60}
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#F8FAFC] dark:bg-[#09090B] border border-slate-200 dark:border-zinc-800 rounded-xl text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-500 dark:focus:border-red-500/70 transition-colors"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                E-mail
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="seuemail@exemplo.com"
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#F8FAFC] dark:bg-[#09090B] border border-slate-200 dark:border-zinc-800 rounded-xl text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-500 dark:focus:border-red-500/70 transition-colors"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                    Senha
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => handleSwitchMode('reset')}
                      className="text-xs font-medium text-blue-600 dark:text-red-400 hover:text-blue-700 dark:hover:text-red-300 transition-colors cursor-pointer"
                    >
                      Esqueci minha senha
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full pl-9 pr-10 py-2.5 text-sm bg-[#F8FAFC] dark:bg-[#09090B] border border-slate-200 dark:border-zinc-800 rounded-xl text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-500 dark:focus:border-red-500/70 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className="p-1.5 text-slate-600 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label htmlFor="auth-confirm-password" className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Confirmar senha
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="Digite a senha novamente"
                    className="w-full pl-9 pr-10 py-2.5 text-sm bg-[#F8FAFC] dark:bg-[#09090B] border border-slate-200 dark:border-zinc-800 rounded-xl text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-500 dark:focus:border-red-500/70 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Ocultar confirmação de senha' : 'Mostrar confirmação de senha'}
                    className="p-1.5 text-slate-600 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-xl hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {mode === 'login'
                  ? submitting
                    ? 'Entrando...'
                    : 'Entrar com E-mail'
                  : mode === 'signup'
                    ? submitting
                      ? 'Cadastrando...'
                      : 'Cadastrar com E-mail'
                    : submitting
                      ? 'Enviando link...'
                      : 'Enviar link de recuperação'}
              </span>
            </button>
          </form>

          {/* Divider + Google Option inside BOTH Entrar and Cadastrar */}
          {mode !== 'reset' && (
            <>
              <div className="relative flex items-center justify-center">
                <div className="w-full border-t border-slate-200 dark:border-zinc-800" />
                <span className="px-3 text-xs font-medium text-slate-500 dark:text-zinc-500 bg-white dark:bg-[#121216] shrink-0">ou</span>
                <div className="w-full border-t border-slate-200 dark:border-zinc-800" />
              </div>

              <button
                type="button"
                onClick={handleGoogleClick}
                disabled={isBusy}
                className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-zinc-100 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700/90 rounded-xl hover:bg-slate-100 dark:hover:bg-zinc-800 hover:border-slate-400 dark:hover:border-zinc-600 transition-colors cursor-pointer disabled:opacity-60"
              >
                {googleLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <GoogleMark />}
                <span>{mode === 'login' ? 'Entrar com Google' : 'Cadastrar com Google'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
