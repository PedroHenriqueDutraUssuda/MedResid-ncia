import React, { useState } from 'react';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Moon, Sun } from 'lucide-react';
import { validateAccessPasswordAttempt } from '../utils/accessGate';
import type { ThemeMode } from '../utils/theme';

interface AccessGateScreenProps {
  brandName: string;
  brandLogoUrl: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onUnlock: () => void;
}

export function AccessGateScreen({
  brandName,
  brandLogoUrl,
  theme,
  onToggleTheme,
  onUnlock,
}: AccessGateScreenProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const error = validateAccessPasswordAttempt(password);
    if (error) {
      setErrorMessage(error);
      return;
    }
    setErrorMessage(null);
    onUnlock();
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#09090B] text-slate-900 dark:text-zinc-100 flex items-center justify-center p-4 sm:p-6 relative overflow-hidden transition-colors">
      {/* Theme Toggle Button */}
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
        title={theme === 'dark' ? 'Modo claro (Branco & Azul)' : 'Modo escuro'}
        className="fixed top-4 right-4 z-20 inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 hover:border-blue-400 dark:hover:border-red-500/50 rounded-lg shadow-xs transition-colors cursor-pointer"
      >
        {theme === 'dark' ? (
          <>
            <Sun className="w-4 h-4 text-amber-400" />
            <span className="hidden sm:inline">Modo Claro</span>
          </>
        ) : (
          <>
            <Moon className="w-4 h-4 text-blue-600" />
            <span className="hidden sm:inline">Modo Escuro</span>
          </>
        )}
      </button>

      {/* Subtle Full-Screen Brand Watermark (Dark mode only for crisp white light canvas) */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none fixed inset-0 z-0 hidden dark:flex items-center justify-center overflow-hidden"
      >
        <div className="w-[460px] h-[460px] sm:w-[620px] sm:h-[620px] max-w-[92vw] max-h-[85vh] flex items-center justify-center rounded-full bg-[radial-gradient(circle_at_center,rgba(220,38,38,0.08)_0%,transparent_66%)]">
          <img
            src={brandLogoUrl}
            alt=""
            className="w-[82%] h-[82%] object-contain opacity-[0.08] mix-blend-screen"
          />
        </div>
      </div>

      {/* Centered Access Card */}
      <main className="relative z-10 w-full max-w-md bg-white dark:bg-[#121216]/95 border border-slate-200 dark:border-zinc-800/90 rounded-2xl shadow-xl dark:shadow-2xl p-6 sm:p-8 space-y-6 backdrop-blur-xs">
        {/* Prominent Brand Emblem */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center">
            <img
              src={brandLogoUrl}
              alt={`Logotipo ${brandName}`}
              className="w-full h-full object-contain [filter:hue-rotate(215deg)_saturate(1.25)] dark:[filter:none] drop-shadow-[0_6px_16px_rgba(37,99,235,0.22)] dark:drop-shadow-[0_0_18px_rgba(220,38,38,0.34)]"
            />
          </div>

          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">{brandName}</h1>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-600 dark:text-red-400">
              Acesso restrito
            </p>
            <p className="text-sm text-slate-600 dark:text-zinc-400 pt-1 leading-relaxed">
              Digite a senha de acesso para entrar na plataforma.
            </p>
          </div>
        </div>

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

        {/* Password Form */}
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="access-gate-password" className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
              Senha de acesso
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="access-gate-password"
                type={showPassword ? 'text' : 'password'}
                autoFocus
                autoComplete="current-password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="Digite a senha para entrar"
                aria-invalid={Boolean(errorMessage)}
                className={`w-full pl-10 pr-11 py-3 text-sm bg-slate-50 dark:bg-[#09090B] border rounded-xl text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none transition-colors ${
                  errorMessage
                    ? 'border-red-400 dark:border-red-500/70 focus:border-red-500 dark:focus:border-red-400'
                    : 'border-slate-300 dark:border-zinc-800 focus:border-blue-500 dark:focus:border-red-500/70'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                className="p-1.5 text-slate-400 dark:text-zinc-400 hover:text-slate-700 dark:hover:text-zinc-200 absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-xl hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
          >
            <span>Entrar no site</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </main>
    </div>
  );
}
