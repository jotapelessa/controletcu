import React, { useState, useEffect } from 'react';
import { Smartphone, Share, PlusSquare, CheckCircle, X, Download, ShieldCheck, ArrowRight } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ModalInstalarPWAProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ModalInstalarPWA: React.FC<ModalInstalarPWAProps> = ({ isOpen, onClose }) => {
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [instaladoComSucesso, setInstaladoComSucesso] = useState(false);

  useEffect(() => {
    // Detecta se já está rodando em modo Standalone (tela cheia sem barra de navegador)
    const standaloneMode = 
      window.matchMedia('(display-mode: standalone)').matches || 
      (window.navigator as any).standalone === true;
    setIsStandalone(standaloneMode);

    // Detecta iOS
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isApple = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isApple);

    // Captura evento nativo do Android / Chrome (imediatamente se já ocorreu ou via evento)
    if ((window as any).__pwaDeferredPrompt) {
      setDeferredPrompt((window as any).__pwaDeferredPrompt);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      (window as any).__pwaDeferredPrompt = e;
      setDeferredPrompt(e);
    };

    const handlePromptReady = () => {
      if ((window as any).__pwaDeferredPrompt) {
        setDeferredPrompt((window as any).__pwaDeferredPrompt);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('pwa-prompt-ready', handlePromptReady);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('pwa-prompt-ready', handlePromptReady);
    };
  }, []);

  const handleInstalarAndroid = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstaladoComSucesso(true);
      setDeferredPrompt(null);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="relative w-full max-w-md bg-[#0F172A] border border-[#1E293B] rounded-2xl shadow-2xl overflow-y-auto max-h-[90dvh] p-4 sm:p-5 text-white my-auto"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#C5A059]/10 border border-[#C5A059]/30 flex items-center justify-center text-[#C5A059]">
                <Smartphone size={18} />
              </div>
              <div>
                <h3 className="text-sm font-display font-bold text-white uppercase tracking-wider">
                  Instalar no Smartphone
                </h3>
                <span className="text-[11px] text-[#C5A059] font-mono">
                  Modo Tela Cheia (Sem Barra de URL)
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white bg-[#1E293B] cursor-pointer touch-manipulation active:scale-95"
              title="Fechar"
            >
              <X size={18} />
            </button>
          </div>

          {/* Conteúdo */}
          <div className="py-4 space-y-4">
            {isStandalone ? (
              <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-4 text-center space-y-2">
                <CheckCircle size={32} className="text-emerald-400 mx-auto" />
                <h4 className="text-sm font-bold text-white">Aplicativo já Instalado!</h4>
                <p className="text-xs text-slate-300">
                  Você já está usando a versão em tela cheia (standalone). O app funciona sem as barras do navegador.
                </p>
              </div>
            ) : instaladoComSucesso ? (
              <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-4 text-center space-y-2">
                <CheckCircle size={32} className="text-emerald-400 mx-auto" />
                <h4 className="text-sm font-bold text-white">Instalação Concluída!</h4>
                <p className="text-xs text-slate-300">
                  O ícone do Controle TCU foi adicionado à sua tela inicial. Feche o navegador e abra o app pelo ícone criado.
                </p>
              </div>
            ) : isIOS ? (
              /* Instruções específicas para iOS (iPhone / iPad) */
              <div className="space-y-3">
                <p className="text-xs text-slate-300 leading-relaxed">
                  No iPhone, para remover a barra do Safari e abrir como um aplicativo independente:
                </p>

                <div className="space-y-2.5">
                  <div className="flex items-start gap-3 p-3 bg-[#0C0E12] border border-[#1E293B] rounded-xl">
                    <div className="w-7 h-7 rounded-lg bg-sky-950/50 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                      <Share size={15} />
                    </div>
                    <div className="text-xs">
                      <span className="font-bold text-white block">1. Toque em Compartilhar</span>
                      <span className="text-slate-400 text-[11px]">
                        Na barra inferior do Safari, toque no ícone do quadrado com a seta para cima.
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 bg-[#0C0E12] border border-[#1E293B] rounded-xl">
                    <div className="w-7 h-7 rounded-lg bg-[#C5A059]/10 border border-[#C5A059]/30 text-[#C5A059] flex items-center justify-center shrink-0 mt-0.5">
                      <PlusSquare size={15} />
                    </div>
                    <div className="text-xs">
                      <span className="font-bold text-white block">2. Adicionar à Tela de Início</span>
                      <span className="text-slate-400 text-[11px]">
                        Role a lista para baixo e toque em <strong className="text-white">"Adicionar à Tela de Início"</strong>.
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 bg-[#0C0E12] border border-[#1E293B] rounded-xl">
                    <div className="w-7 h-7 rounded-lg bg-emerald-950/50 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                      <ArrowRight size={15} />
                    </div>
                    <div className="text-xs">
                      <span className="font-bold text-white block">3. Toque em "Adicionar"</span>
                      <span className="text-slate-400 text-[11px]">
                        Confirme no canto superior direito. O app abrirá 100% em tela cheia pelo novo ícone!
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* Instruções para Android / Chrome */
              <div className="space-y-3">
                <p className="text-xs text-slate-300 leading-relaxed">
                  Para instalar no Android com <strong>tela cheia nativa (sem barra de URL)</strong>, o Chrome exige acesso seguro via <strong>HTTPS</strong>:
                </p>

                <div className="p-3 bg-[#0C0E12] border border-[#C5A059]/40 rounded-xl text-[11px] text-slate-300 space-y-1.5">
                  <span className="text-[#C5A059] font-mono font-bold block">Endereço Seguro HTTPS (Instalação PWA Real):</span>
                  <div className="flex items-center justify-between bg-[#1E293B] p-2 rounded-lg font-mono text-xs text-white border border-[#2D3748] gap-2">
                    <span className="select-all truncate">https://frigate.tail47a54f.ts.net:8443</span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText('https://frigate.tail47a54f.ts.net:8443')}
                      className="min-h-[34px] px-3 py-1.5 bg-[#C5A059]/20 hover:bg-[#C5A059]/30 text-[#C5A059] rounded-lg text-xs font-bold shrink-0 cursor-pointer touch-manipulation active:scale-95 flex items-center justify-center"
                    >
                      Copiar
                    </button>
                  </div>
                  <span className="text-[10px] text-slate-400 block">
                    ✓ Certificado SSL ativo: habilita o WebAPK nativo do Chrome em tela cheia.
                  </span>
                </div>

                {deferredPrompt ? (
                  <button
                    type="button"
                    onClick={handleInstalarAndroid}
                    className="w-full py-3 bg-gradient-to-r from-[#C5A059] to-[#d6b26a] text-black font-bold text-sm rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-[#C5A059]/20 active:scale-95 cursor-pointer"
                  >
                    <Download size={18} />
                    Instalar Aplicativo Agora
                  </button>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-start gap-3 p-3 bg-[#0C0E12] border border-[#1E293B] rounded-xl">
                      <div className="w-7 h-7 rounded-lg bg-[#C5A059]/10 border border-[#C5A059]/30 text-[#C5A059] flex items-center justify-center shrink-0 mt-0.5">
                        <span className="font-bold text-xs">⋮</span>
                      </div>
                      <div className="text-xs">
                        <span className="font-bold text-white block">1. Abra o Menu do Chrome</span>
                        <span className="text-slate-400 text-[11px]">
                          Toque no ícone de três pontinhos no canto superior direito.
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 p-3 bg-[#0C0E12] border border-[#1E293B] rounded-xl">
                      <div className="w-7 h-7 rounded-lg bg-emerald-950/50 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                        <Download size={15} />
                      </div>
                      <div className="text-xs">
                        <span className="font-bold text-white block">2. Instalar Aplicativo</span>
                        <span className="text-slate-400 text-[11px]">
                          Toque em <strong className="text-white">"Instalar aplicativo"</strong> ou <strong className="text-white">"Adicionar à tela inicial"</strong>.
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Vantagens do modo tela cheia */}
            <div className="bg-[#0C0E12]/80 border border-[#1E293B] rounded-xl p-3 flex items-center gap-2.5">
              <ShieldCheck size={20} className="text-[#C5A059] shrink-0" />
              <div className="text-[11px] text-slate-300 leading-snug">
                <strong className="text-[#C5A059]">Vantagens da PWA:</strong> Mais espaço útil na tela, carregamento instantâneo e acesso com 1 toque sem digitar o endereço.
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="pt-3 border-t border-[#1E293B] flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto min-h-[42px] px-6 py-2.5 bg-[#1E293B] hover:bg-slate-700 text-xs font-mono font-bold text-white rounded-lg active:scale-95 cursor-pointer touch-manipulation flex items-center justify-center"
            >
              Entendido
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
