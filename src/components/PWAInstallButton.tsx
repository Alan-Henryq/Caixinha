import { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Modal } from './Modal';

export function PWAInstallButton({
  className = '',
  fullWidth = false,
  label = 'Instalar app',
}: {
  className?: string;
  fullWidth?: boolean;
  label?: string;
}) {
  const { isInstalled, isIOS, canPrompt, install } = usePWAInstall();
  const [showInstructions, setShowInstructions] = useState(false);

  // Não exibe o botão quando o app já estiver instalado em tela cheia
  if (isInstalled) return null;

  async function handleClick() {
    if (canPrompt) {
      const outcome = await install();
      if (outcome === 'unavailable') {
        setShowInstructions(true);
      }
      return;
    }
    setShowInstructions(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-950/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          fullWidth ? 'w-full' : ''
        } ${className}`}
      >
        <Download className="w-3.5 h-3.5" />
        <span>{label}</span>
      </button>

      <Modal
        open={showInstructions}
        onClose={() => setShowInstructions(false)}
        title="Instalar o Caixinha Fácil"
        subtitle="Use como aplicativo direto na tela inicial do celular ou computador."
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
          {isIOS ? (
            <div className="space-y-3">
              <p className="text-slate-700 dark:text-slate-200 font-medium">
                No iPhone ou iPad (pelo Safari):
              </p>
              <ol className="space-y-2.5 text-xs leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-teal-700 dark:text-teal-400 shrink-0">
                    1.
                  </span>
                  <span>
                    Toque no ícone de <strong className="inline-flex items-center gap-1 text-slate-900 dark:text-white"><Share className="w-3.5 h-3.5" /> Compartilhar</strong> na barra do Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-teal-700 dark:text-teal-400 shrink-0">
                    2.
                  </span>
                  <span>
                    Role para baixo e escolha <strong className="inline-flex items-center gap-1 text-slate-900 dark:text-white"><PlusSquare className="w-3.5 h-3.5" /> Adicionar à Tela de Início</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-teal-700 dark:text-teal-400 shrink-0">
                    3.
                  </span>
                  <span>
                    Toque em <strong className="text-slate-900 dark:text-white">Adicionar</strong> no canto superior direito.
                  </span>
                </li>
              </ol>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                <Smartphone className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    No Android (Chrome / Edge)
                  </p>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-400">
                    Abra o menu do navegador (três pontinhos) e toque em{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      Instalar aplicativo
                    </strong>{' '}
                    ou{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      Adicionar à tela inicial
                    </strong>
                    .
                  </p>
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs leading-relaxed">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  No iPhone ou iPad (Safari)
                </p>
                <p className="mt-0.5 text-slate-600 dark:text-slate-400">
                  Toque em <strong className="text-slate-800 dark:text-slate-200">Compartilhar</strong>{' '}
                  e depois em{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    Adicionar à Tela de Início
                  </strong>
                  .
                </p>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs leading-relaxed">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  No computador (Chrome / Edge)
                </p>
                <p className="mt-0.5 text-slate-600 dark:text-slate-400">
                  Clique no ícone de instalação na barra de endereços do navegador para criar o
                  atalho como aplicativo.
                </p>
              </div>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setShowInstructions(false)}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white transition-colors cursor-pointer"
            >
              Entendi
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
