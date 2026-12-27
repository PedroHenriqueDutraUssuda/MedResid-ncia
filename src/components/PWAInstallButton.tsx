import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'compact' | 'icon';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'sidebar' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  useEffect(() => {
    if (!showGuideModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuideModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuideModal]);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuideModal(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label={isInstallable ? 'Instalar aplicativo PH. Residência' : 'Instalar no celular (App)'}
        title={isInstallable ? 'Instalar aplicativo' : 'Instalar no celular (App)'}
        className={
          variant === 'icon'
            ? 'p-2 text-zinc-400 hover:text-zinc-100 bg-[#121216] border border-zinc-800 hover:border-red-500/50 rounded-lg transition-colors cursor-pointer'
            : variant === 'compact'
              ? 'inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-zinc-200 bg-[#18181D] border border-zinc-700/80 rounded-lg hover:border-red-500/50 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer'
              : 'w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-zinc-200 bg-[#18181D] border border-zinc-700/80 rounded-lg hover:border-red-500/50 hover:bg-zinc-800 hover:text-white transition-colors cursor-pointer'
        }
      >
        {isInstallable ? (
          <Download className={variant === 'icon' ? 'w-4 h-4' : 'w-3.5 h-3.5 text-red-400 shrink-0'} />
        ) : (
          <Smartphone className={variant === 'icon' ? 'w-4 h-4' : 'w-3.5 h-3.5 text-red-400 shrink-0'} />
        )}
        {variant !== 'icon' && (
          <span>{isInstallable ? 'Instalar App' : 'Instalar no Celular'}</span>
        )}
      </button>

      {showGuideModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuideModal(false);
          }}
        >
          <div className="bg-[#121216] border border-zinc-800 rounded-xl w-full max-w-md p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-red-600/15 border border-red-500/30 flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4 text-red-400" />
                </div>
                <div>
                  <h2 id="pwa-guide-title" className="text-base font-semibold text-zinc-50">
                    Instalar PH. Residência como App
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Abre em tela cheia e funciona mesmo com internet instável.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Fechar instruções de instalação"
                className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-zinc-300">
              <div className={`p-3.5 rounded-lg border ${isIOS ? 'bg-red-600/10 border-red-500/35' : 'bg-[#18181D] border-zinc-800'}`}>
                <div className="font-semibold text-zinc-100 flex items-center gap-1.5 mb-1.5">
                  <Share className="w-3.5 h-3.5 text-red-400" />
                  <span>No iPhone / iPad (Safari)</span>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-zinc-400 leading-relaxed">
                  <li>
                    Toque no botão <strong className="text-zinc-200">Compartilhar</strong> na barra inferior do Safari.
                  </li>
                  <li>
                    Role e toque em <strong className="text-zinc-200">Adicionar à Tela de Início</strong>.
                  </li>
                  <li>
                    Confirme em <strong className="text-zinc-200">Adicionar</strong> para abrir em tela cheia.
                  </li>
                </ol>
              </div>

              <div className={`p-3.5 rounded-lg border ${!isIOS ? 'bg-red-600/10 border-red-500/35' : 'bg-[#18181D] border-zinc-800'}`}>
                <div className="font-semibold text-zinc-100 flex items-center gap-1.5 mb-1.5">
                  <Download className="w-3.5 h-3.5 text-red-400" />
                  <span>No Android (Chrome / Edge) ou Computador</span>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-zinc-400 leading-relaxed">
                  <li>
                    Toque no menu <strong className="text-zinc-200">⋮</strong> do navegador no canto superior direito.
                  </li>
                  <li>
                    Escolha <strong className="text-zinc-200">Instalar aplicativo</strong> ou{' '}
                    <strong className="text-zinc-200">Adicionar à tela inicial</strong>.
                  </li>
                </ol>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2.5 text-xs font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] transition-colors cursor-pointer"
            >
              Entendi
            </button>
          </div>
        </div>,
          document.body,
        )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#18181D] border border-amber-500/45 px-3.5 py-2 text-xs font-medium text-amber-200 shadow-xl"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span>Modo Offline — seus dados locais seguem salvos normalmente.</span>
    </div>
  );
};
