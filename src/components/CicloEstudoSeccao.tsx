import React, { useState, useEffect, useRef } from 'react';
import { Materia, Aula, CicloEstudo, StatusAula, LogSessao, LogSessaoBatchItem, TopicoAula, Simulado, RedacaoCorrigida } from '../types';
import { alternarTopicoAula, isAulaConcluidaEfetiva } from '../utils/aulaUtils';
import { getHojeBrasiliaStr, formatarDataBrasilia } from '../utils/dateUtils';
import { obterMetricasReconciliadasAula, calcularMetricasConsolidadas } from '../utils/metricasConsolidadas';
import { 
  Play, 
  Pause, 
  RotateCcw, 
  CheckSquare, 
  ListPlus, 
  ClipboardList, 
  BookOpen, 
  AlertCircle, 
  Sparkles, 
  Timer, 
  BarChart4, 
  HelpCircle, 
  ThumbsUp, 
  ArrowRight, 
  LineChart, 
  CheckCircle2, 
  BookOpenCheck,
  Calendar,
  Layers,
  ChevronRight,
  X,
  Plus,
  Trash2,
  RefreshCw,
  Clock,
  Edit2,
  Check
} from 'lucide-react';
import { ajustarEMesclarCiclo, obterTemposEOrdemDoPlanejamento, obterLinhaDoTempoAulas } from '../data';
import { casarMateriaLog, isLogTcuLocal } from '../utils/historicoMerger';
import TopicosAulaVisualizador from './TopicosAulaVisualizador';
import ModalEditarTopicosAula from './ModalEditarTopicosAula';

interface CicloProps {
  materias: Materia[];
  ciclo: CicloEstudo;
  historico: LogSessao[];
  simulados?: Simulado[];
  redacoes?: RedacaoCorrigida[];
  onSalvarCiclo: (novoCiclo: CicloEstudo) => void;
  onAdicionarLog: (novoLog: Omit<LogSessao, 'id'> | LogSessaoBatchItem | (Omit<LogSessao, 'id'> | LogSessaoBatchItem)[]) => void;
  onAtualizarAula?: (materiaId: string, aulaAtualizada: Aula) => void;
  onEditarLog?: (logId: string, updates: Partial<LogSessao>) => void;
  onExcluirLog?: (logId: string) => void;
  onLimparHistoricoMateria?: (materiaId: string) => Promise<void> | void;
}

export default function CicloEstudoSeccao({ materias, ciclo, historico, simulados = [], redacoes = [], onSalvarCiclo, onAdicionarLog, onAtualizarAula, onEditarLog, onExcluirLog, onLimparHistoricoMateria }: CicloProps) {
  // --- SUB ABA DE INTERFACE DE CICLOS ---
  const [subAba, setSubAba] = useState<'timer' | 'analytics'>('timer');
  const [planejamentoTick, setPlanejamentoTick] = useState(0);

  // Estado para Edição Inline de Log na Tabela de Histórico de Ciclos
  const [logEmEdicaoCicloId, setLogEmEdicaoCicloId] = useState<string | null>(null);
  const [editCicloDuracaoMin, setEditCicloDuracaoMin] = useState<number>(0);
  const [editCicloAcertos, setEditCicloAcertos] = useState<number>(0);
  const [editCicloErros, setEditCicloErros] = useState<number>(0);
  const [editCicloResolv, setEditCicloResolv] = useState<number>(0);
  const [editCicloComentarios, setEditCicloComentarios] = useState<string>('');

  // Estado para edição manual de tópicos diretamente do ciclo
  const [aulaParaEditarTopicos, setAulaParaEditarTopicos] = useState<{ materia: Materia; aula: Aula } | null>(null);

  // Ref de visibilidade do cronômetro principal (evita sobreposição da pílula flutuante em /ciclos)
  const cronometroCardRef = useRef<HTMLDivElement | null>(null);
  const [cronometroVisivel, setCronometroVisivel] = useState<boolean>(true);

  // Diálogo de confirmação e toast não-bloqueantes (substituem window.confirm / window.alert)
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    tone?: 'danger' | 'warning';
    onConfirm: () => void;
  } | null>(null);
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 5000);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const handleToggleTopicoAula = (materiaId: string, aula: Aula, topicoId: string) => {
    if (!aula.topicos || !onAtualizarAula) return;
    const aulaAtualizada = alternarTopicoAula(aula, topicoId);
    onAtualizarAula(materiaId, aulaAtualizada);
  };

  // Sincronização reativa de ciclos do edital fechados persistidos na nuvem/localStorage (ACH-F11-02)
  const [ciclosFechadosBase, setCiclosFechadosBase] = useState<number>(() => {
    try {
      const saved = typeof window !== 'undefined' ? localStorage.getItem('superestrategico_edital_ciclos_fechados') : null;
      return saved ? parseInt(saved, 10) : 0;
    } catch {
      return 0;
    }
  });
  const [metaPadrao, setMetaPadrao] = useState<number>(() => {
    try {
      const saved = typeof window !== 'undefined' ? localStorage.getItem('superestrategico_meta_assertividade') : null;
      const parsed = saved ? Number(saved) : NaN;
      return Number.isFinite(parsed) && parsed >= 50 && parsed <= 100 ? Math.round(parsed) : 90;
    } catch {
      return 90;
    }
  });

  useEffect(() => {
    const handlePlanUpdate = () => {
      setPlanejamentoTick(t => t + 1);
      try {
        const saved = localStorage.getItem('superestrategico_edital_ciclos_fechados');
        if (saved) {
          const parsed = parseInt(saved, 10);
          if (!isNaN(parsed) && parsed !== ciclosFechadosBase) {
            setCiclosFechadosBase(parsed);
          }
        }
        const savedMetaAssert = localStorage.getItem('superestrategico_meta_assertividade');
        if (savedMetaAssert !== null) {
          const parsedAssert = Number(savedMetaAssert);
          if (Number.isFinite(parsedAssert) && parsedAssert >= 50 && parsedAssert <= 100) {
            const roundedAssert = Math.round(parsedAssert);
            if (roundedAssert !== metaPadrao) {
              setMetaPadrao(roundedAssert);
            }
          }
        }
      } catch {}
    };
    window.addEventListener('superestrategico_planejamento_updated', handlePlanUpdate);
    window.addEventListener('superestrategico_config_updated', handlePlanUpdate);
    window.addEventListener('superestrategico_dashboard_config_updated', handlePlanUpdate);
    window.addEventListener('superestrategico_remote_sync', handlePlanUpdate);
    return () => {
      window.removeEventListener('superestrategico_planejamento_updated', handlePlanUpdate);
      window.removeEventListener('superestrategico_config_updated', handlePlanUpdate);
      window.removeEventListener('superestrategico_dashboard_config_updated', handlePlanUpdate);
      window.removeEventListener('superestrategico_remote_sync', handlePlanUpdate);
    };
  }, [ciclosFechadosBase, metaPadrao]);

  const infoPlanejamentoHoje = React.useMemo(
    () => obterTemposEOrdemDoPlanejamento(materias),
    [materias, planejamentoTick]
  );

  const cicloSeguro = React.useMemo(
    () => ajustarEMesclarCiclo(ciclo, materias),
    [ciclo, materias, planejamentoTick]
  );

  // Auto-reparo imediato caso o ciclo recebido tenha menos itens que o total de matérias (17)
  useEffect(() => {
    if (materias.length > 0 && (!ciclo?.itens || ciclo.itens.length < materias.length)) {
      onSalvarCiclo(cicloSeguro);
    }
  }, [ciclo?.itens?.length, materias.length, cicloSeguro]);

  const currentSlot = cicloSeguro.itens[cicloSeguro.itemAtualIndice] || cicloSeguro.itens[0];
  const materiaAtiva = materias.find(m => m.id === currentSlot?.materiaId) || materias[0];

  // State para o Cronômetro e Persistência Temporal Monotônica
  const [segundos, setSegundos] = useState<number>(() => {
    const saved = localStorage.getItem('superestrategico_timer_segundos');
    const wasRunning = localStorage.getItem('superestrategico_timer_rodando') === 'true';
    const anchorStr = localStorage.getItem('superestrategico_timer_anchor_ms');
    const baseStr = localStorage.getItem('superestrategico_timer_base_segundos');
    const lastTick = localStorage.getItem('superestrategico_timer_timestamp_ultimo_tick');
    const modoReg = localStorage.getItem('superestrategico_timer_modo_regressivo') === 'true';
    let baseSec = saved ? parseInt(saved, 10) : 0;
    if (isNaN(baseSec)) baseSec = 0;

    // Se o cronômetro estava rodando, prioriza a âncora monotônica
    if (wasRunning) {
      const anchorNum = anchorStr ? parseInt(anchorStr, 10) : 0;
      const anchorBase = baseStr ? parseInt(baseStr, 10) : baseSec;
      if (anchorNum > 0 && !isNaN(anchorBase)) {
        const elapsed = Math.max(0, Math.floor((Date.now() - anchorNum) / 1000));
        return modoReg ? Math.max(0, anchorBase - elapsed) : anchorBase + elapsed;
      }
      if (lastTick) {
        const lastTickNum = parseInt(lastTick, 10);
        if (!isNaN(lastTickNum) && lastTickNum > 0) {
          const deltaSegundos = Math.max(0, Math.floor((Date.now() - lastTickNum) / 1000));
          baseSec = modoReg ? Math.max(0, baseSec - deltaSegundos) : baseSec + deltaSegundos;
        }
      }
    }
    return baseSec;
  });

  const [rodando, setRodando] = useState<boolean>(() => {
    return localStorage.getItem('superestrategico_timer_rodando') === 'true';
  });

  const [timestampInicio, setTimestampInicio] = useState<number | null>(() => {
    const saved = localStorage.getItem('superestrategico_timer_timestamp_inicio');
    return saved ? parseInt(saved, 10) : null;
  });

  const [timestampRetorno, setTimestampRetorno] = useState<number | null>(() => {
    const wasRunning = localStorage.getItem('superestrategico_timer_rodando') === 'true';
    const lastTick = localStorage.getItem('superestrategico_timer_timestamp_ultimo_tick');
    if (wasRunning && lastTick) {
      const lastTickNum = parseInt(lastTick, 10);
      if (!isNaN(lastTickNum) && (Date.now() - lastTickNum) > 1500) {
        return Date.now();
      }
    }
    return null;
  });

  const [modoRegressivo, setModoRegressivo] = useState<boolean>(() => {
    return localStorage.getItem('superestrategico_timer_modo_regressivo') === 'true';
  });

  const [horaInicio, setHoraInicio] = useState<string | null>(() => localStorage.getItem('superestrategico_timer_hora_inicio'));
  const [horaFim, setHoraFim] = useState<string | null>(() => localStorage.getItem('superestrategico_timer_hora_fim'));
  const [avisoMultiAba, setAvisoMultiAba] = useState<boolean>(false);
  const tabInstanceIdRef = React.useRef<string>(`tab_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`);

  // Proteção de Concorrência Multi-Aba via BroadcastChannel e storage listener
  useEffect(() => {
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        bc = new BroadcastChannel('superestrategico_timer_lock');
        bc.onmessage = (event) => {
          const data = event.data;
          if (data && data.senderId !== tabInstanceIdRef.current) {
            if (data.type === 'TIMER_STARTED' || data.type === 'TIMER_TICK') {
              if (rodando) {
                // Outra aba iniciou o cronômetro concorrentemente; pausa esta aba para evitar corrida
                setRodando(false);
              }
              setAvisoMultiAba(true);
            } else if (data.type === 'TIMER_PAUSED' || data.type === 'TIMER_RESET') {
              setAvisoMultiAba(false);
            }
          }
        };
      }
    } catch {
      // Fallback para ambientes sem BroadcastChannel
    }

    const handleStorageLock = (e: StorageEvent) => {
      if (e.key === 'superestrategico_timer_active_tab_id') {
        if (e.newValue && e.newValue !== tabInstanceIdRef.current) {
          const isRodandoGlobally = localStorage.getItem('superestrategico_timer_rodando') === 'true';
          if (isRodandoGlobally) {
            setAvisoMultiAba(true);
            if (rodando) setRodando(false);
          } else {
            setAvisoMultiAba(false);
          }
        }
      }
    };

    window.addEventListener('storage', handleStorageLock);

    return () => {
      window.removeEventListener('storage', handleStorageLock);
      if (bc) {
        try {
          bc.close();
        } catch {
          // ignore
        }
      }
    };
  }, [rodando]);

  // Multi-Aulas Gabarito em Tempo Real (Map de aulaId -> { acertos: number[], erros: number[], topicos?: Record<topicoId, { acertos, erros, concluido }> })
  const [gabaritoAulas, setGabaritoAulas] = useState<Record<string, {
    acertos: number[];
    erros: number[];
    topicos?: Record<string, { acertos: number; erros: number; concluido?: boolean }>;
  }>>(() => {
    try {
      const saved = localStorage.getItem('superestrategico_timer_gabarito_multi_aulas');
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return {};
  });

  // Lista de aulas incluídas no bloco de foco ativo (IDs)
  const [aulasFocoIds, setAulasFocoIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('superestrategico_timer_aulas_foco_ids');
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return [];
  });

  const [acertosMarcados, setAcertosMarcados] = useState<number[]>(() => {
    const saved = localStorage.getItem('superestrategico_timer_correct_list');
    return saved ? JSON.parse(saved) : [];
  });
  const [errosMarcados, setErrosMarcados] = useState<number[]>(() => {
    const saved = localStorage.getItem('superestrategico_timer_wrong_list');
    return saved ? JSON.parse(saved) : [];
  });
  const [limiteQuestoes, setLimiteQuestoes] = useState<number>(() => {
    const saved = localStorage.getItem('superestrategico_timer_limite_questoes');
    return saved ? parseInt(saved, 10) : 50;
  });

  const [mostrarModalFoco, setMostrarModalFoco] = useState<boolean>(() => {
    return localStorage.getItem('superestrategico_timer_modal_open') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('superestrategico_timer_modal_open', mostrarModalFoco.toString());
  }, [mostrarModalFoco]);

  useEffect(() => {
    const el = cronometroCardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined' || subAba !== 'timer') {
      setCronometroVisivel(false);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]) {
          setCronometroVisivel(entries[0].isIntersecting);
        }
      },
      { threshold: 0.15 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [subAba]);
  
  // Timer de contagem regressiva baseado nos minutos do Ciclo (geralmente 90, com sanitização total contra NaN)
  const rawTargetMinutos = currentSlot ? currentSlot.tempoMinutos : 90;
  const targetMinutos = (Number.isFinite(rawTargetMinutos) && rawTargetMinutos > 0)
    ? Math.round(rawTargetMinutos)
    : 90;

  // Atualizar tempoMinutosCustom e segundos do temporizador se não houver sessão ativa nem tempo em andamento
  useEffect(() => {
    setTempoMinutosCustom(targetMinutos);
    const savedSecStr = localStorage.getItem('superestrategico_timer_segundos');
    const savedRodando = localStorage.getItem('superestrategico_timer_rodando') === 'true';
    const hasActiveSession = savedRodando || (savedSecStr !== null && parseInt(savedSecStr, 10) > 0 && parseInt(savedSecStr, 10) !== targetMinutos * 60);

    if (!rodando && !hasActiveSession && modoRegressivo && segundos === 0) {
      setSegundos(targetMinutos * 60);
      localStorage.setItem('superestrategico_timer_segundos', (targetMinutos * 60).toString());
    }
  }, [targetMinutos, rodando, modoRegressivo]);
  
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const debounceSyncRef = useRef<NodeJS.Timeout | null>(null);
  const inicializarSessaoAulasRef = useRef<(duracaoInicial: number) => void>(() => {});

  // Função auxiliar para disparar push instantâneo (<20ms via Hub Local) por escopo e sincronização debounced com o Supabase
  const triggerDebouncedSync = (scope: 'gabarito' | 'timer' | 'ciclo' | 'full' = 'full') => {
    window.dispatchEvent(
      new CustomEvent('superestrategico_live_push', {
        detail: { scope, isExplicitUserAction: true }
      })
    );

    if (debounceSyncRef.current) {
      clearTimeout(debounceSyncRef.current);
      debounceSyncRef.current = null;
    }
    if (scope === 'timer' || scope === 'gabarito') {
      return;
    }
    debounceSyncRef.current = setTimeout(() => {
      window.dispatchEvent(new Event('superestrategico_config_updated'));
    }, 1000);
  };

  // Seleção de Aula Relacionada restaurada com prioridade de localStorage
  const [aulaSelecionadaId, setAulaSelecionadaId] = useState<string>(() => {
    return localStorage.getItem('superestrategico_timer_aula_selecionada_id') || '';
  });
  const [detalhesAulaAbertoMobile, setDetalhesAulaAbertoMobile] = useState<boolean>(false);

  const handleSelecionarAulaAtiva = (novaAulaId: string) => {
    if (!novaAulaId) return;
    const prevAulaId = aulaSelecionadaId || aulasFocoIds[0] || '';
    const baseGabarito = { ...gabaritoAulas };

    // Garante que a aula anterior preserve suas marcações antes de trocar
    if (prevAulaId && !baseGabarito[prevAulaId] && (acertosMarcados.length > 0 || errosMarcados.length > 0)) {
      baseGabarito[prevAulaId] = { acertos: acertosMarcados, erros: errosMarcados };
    }
    // Inicializa a nova aula sem herdar acertos/erros de outra aula
    if (!baseGabarito[novaAulaId]) {
      baseGabarito[novaAulaId] = { acertos: [], erros: [] };
    }

    const nextAcertos = baseGabarito[novaAulaId].acertos || [];
    const nextErros = baseGabarito[novaAulaId].erros || [];
    const nextFoco = aulasFocoIds.includes(novaAulaId)
      ? aulasFocoIds
      : [novaAulaId, ...aulasFocoIds];

    localStorage.setItem('superestrategico_timer_aula_selecionada_id', novaAulaId);
    localStorage.setItem('superestrategico_timer_aulas_foco_ids', JSON.stringify(nextFoco));
    localStorage.setItem('superestrategico_timer_gabarito_multi_aulas', JSON.stringify(baseGabarito));
    localStorage.setItem('superestrategico_timer_correct_list', JSON.stringify(nextAcertos));
    localStorage.setItem('superestrategico_timer_wrong_list', JSON.stringify(nextErros));

    setAulaSelecionadaId(novaAulaId);
    setAulasFocoIds(nextFoco);
    setGabaritoAulas(baseGabarito);
    setAcertosMarcados(nextAcertos);
    setErrosMarcados(nextErros);

    triggerDebouncedSync('gabarito');
  };

  // Escutar sincronização remota em tempo real (vinda do outro dispositivo: MacBook <-> Smartphone)
  useEffect(() => {
    const handleRemoteSync = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      const scope = detail?.scope;

      // 1. Atualizar estados de gabarito e seleção de aula (exceto quando o escopo for exclusivamente 'timer')
      if (scope !== 'timer') {
        try {
          const savedGab = localStorage.getItem('superestrategico_timer_gabarito_multi_aulas');
          if (savedGab) setGabaritoAulas(JSON.parse(savedGab));
        } catch {}

        try {
          const savedFocoIds = localStorage.getItem('superestrategico_timer_aulas_foco_ids');
          if (savedFocoIds) setAulasFocoIds(JSON.parse(savedFocoIds));
        } catch {}

        const savedAulaId = localStorage.getItem('superestrategico_timer_aula_selecionada_id');
        if (savedAulaId) setAulaSelecionadaId(savedAulaId);

        try {
          const savedCorrect = localStorage.getItem('superestrategico_timer_correct_list');
          if (savedCorrect) setAcertosMarcados(JSON.parse(savedCorrect));
        } catch {}

        try {
          const savedWrong = localStorage.getItem('superestrategico_timer_wrong_list');
          if (savedWrong) setErrosMarcados(JSON.parse(savedWrong));
        } catch {}

        const savedLimite = localStorage.getItem('superestrategico_timer_limite_questoes');
        if (savedLimite) {
          const parsedLim = parseInt(savedLimite, 10);
          if (!isNaN(parsedLim)) setLimiteQuestoes(parsedLim);
        }
      }

      // 2. Atualizar cronômetro apenas quando o escopo não for exclusivamente 'gabarito'
      if (scope !== 'gabarito') {
        const savedRodando = localStorage.getItem('superestrategico_timer_rodando') === 'true';
        const savedRegressivo = localStorage.getItem('superestrategico_timer_modo_regressivo') === 'true';
        const anchorMs = parseInt(localStorage.getItem('superestrategico_timer_anchor_ms') || '0', 10);
        const baseSec = parseInt(localStorage.getItem('superestrategico_timer_base_segundos') || '0', 10);

        if (savedRodando && anchorMs > 0 && !isNaN(baseSec)) {
          const elapsed = Math.max(0, Math.floor((Date.now() - anchorMs) / 1000));
          const computed = savedRegressivo ? Math.max(0, baseSec - elapsed) : baseSec + elapsed;
          setSegundos(computed);
          localStorage.setItem('superestrategico_timer_segundos', computed.toString());
        } else {
          const savedSec = localStorage.getItem('superestrategico_timer_segundos');
          if (savedSec !== null) {
            const parsedSec = parseInt(savedSec, 10);
            if (!isNaN(parsedSec)) setSegundos(parsedSec);
          }
        }

        setRodando(savedRodando);
        setModoRegressivo(savedRegressivo);

        const savedTsInicio = localStorage.getItem('superestrategico_timer_timestamp_inicio');
        setTimestampInicio(savedTsInicio ? parseInt(savedTsInicio, 10) : null);

        setHoraInicio(localStorage.getItem('superestrategico_timer_hora_inicio'));
        setHoraFim(localStorage.getItem('superestrategico_timer_hora_fim'));
      }
    };

    window.addEventListener('superestrategico_remote_sync', handleRemoteSync);
    return () => window.removeEventListener('superestrategico_remote_sync', handleRemoteSync);
  }, []);

  // Form de Log de Estudos Multi-Aulas
  interface SessaoAulaFormItem {
    id: string; // id local temporário do card
    aulaId: string;
    duracaoMinutos: number;
    questoesResolvidas: number;
    questoesAcertadas: number;
    questoesErradas: number;
    tipo: 'Teoria (PDF)' | 'Vídeo' | 'Questões' | 'Revisão' | 'Flashcards';
    concluida: boolean;
    paginaParou?: number;
    paginasTotais?: number;
    observacoes?: string;
    topicosConcluidosMap?: { [topicoId: string]: boolean };
    topicosQuestoesMap?: Record<string, { acertos: number; erros: number; titulo?: string }>;
  }

  const [mostrarFormLog, setMostrarFormLog] = useState(false);

  // Fechar modais com Escape
  useEffect(() => {
    if (!confirmDialog && !mostrarFormLog && !mostrarModalFoco) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmDialog) {
        setConfirmDialog(null);
      } else if (mostrarFormLog) {
        setMostrarFormLog(false);
      } else if (mostrarModalFoco) {
        setMostrarModalFoco(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDialog, mostrarFormLog, mostrarModalFoco]);
  const [sessaoAulas, setSessaoAulas] = useState<SessaoAulaFormItem[]>([]);
  const [tempoMinutosCustom, setTempoMinutosCustom] = useState(targetMinutos);

  // Inicializar sessaoAulas ao abrir o modal, transportando os gabaritos e registradoras por tópico do Foco Ativo
  const inicializarSessaoAulas = (duracaoInicial: number) => {
    // Determinar quais aulas foram ativadas no modo foco
    const idsFoco = aulasFocoIds.filter(id => materiaAtiva?.aulas.some(a => a.id === id));
    const aulasAlvoIds = idsFoco.length > 0 
      ? idsFoco 
      : [aulaSelecionadaId || materiaAtiva?.aulas[0]?.id || ''];

    // Se temos mais de uma aula, dividir o tempo da sessão proporcionalmente garantindo soma exata === duracaoInicial (AUD-09)
    const totalMinutosSessao = Math.max(0, Math.round(duracaoInicial));
    const baseMinutos = Math.floor(totalMinutosSessao / aulasAlvoIds.length);
    const restoMinutos = totalMinutosSessao % aulasAlvoIds.length;

    const itensCriados: SessaoAulaFormItem[] = aulasAlvoIds.map((idAula, index) => {
      const aulaObj = materiaAtiva?.aulas.find(a => a.id === idAula);
      const gab = gabaritoAulas[idAula];
      const topicosGab = gab?.topicos || {};
      
      // Se for a aula única ou se idAula coincide com a seleção/única aula do lote, transporta gabarito/marcações
      const ehAulaAlvoUnica = aulasAlvoIds.length === 1;
      const acertos = gab ? gab.acertos.length : ((ehAulaAlvoUnica || idAula === aulaSelecionadaId) ? acertosMarcados.length : 0);
      const erros = gab ? gab.erros.length : ((ehAulaAlvoUnica || idAula === aulaSelecionadaId) ? errosMarcados.length : 0);
      
      // Alocação de minutos por divisão euclidiana garantindo que a soma seja exatamente totalMinutosSessao
      const duracaoAula = baseMinutos + (index < restoMinutos ? 1 : 0);

      // Mapa de conclusão e de questões por tópico da aula (Requisito 2 & 3)
      const topicosConcluidosMap: { [topicoId: string]: boolean } = {};
      const topicosQuestoesMap: Record<string, { acertos: number; erros: number; titulo?: string }> = {};
      let todosTopicosConcluidos = false;
      const temTopicosAula = Boolean(aulaObj?.topicos && aulaObj.topicos.length > 0);
      if (temTopicosAula && aulaObj?.topicos) {
        aulaObj.topicos.forEach(t => {
          const entryTop = topicosGab[t.id];
          const acTop = Math.max(0, Number(entryTop?.acertos) || 0);
          const erTop = Math.max(0, Number(entryTop?.erros) || 0);
          if (acTop > 0 || erTop > 0) {
            topicosQuestoesMap[t.id] = { acertos: acTop, erros: erTop, titulo: t.titulo };
          }
          const temQuestoesTopico = (acTop + erTop) > 0;
          const concluidoNaSessao = temQuestoesTopico
            ? true
            : (entryTop && entryTop.concluido !== undefined ? Boolean(entryTop.concluido) : Boolean(t.concluido));
          topicosConcluidosMap[t.id] = concluidoNaSessao;
        });
        todosTopicosConcluidos = aulaObj.topicos.every(t => Boolean(topicosConcluidosMap[t.id]));
      }

      return {
        id: `form_item_${Date.now()}_${index}`,
        aulaId: idAula,
        duracaoMinutos: duracaoAula,
        questoesResolvidas: acertos + erros,
        questoesAcertadas: acertos,
        questoesErradas: erros,
        tipo: 'Teoria (PDF)',
        // Se a aula possui tópicos, só nasce marcada como 100% concluída se TODOS os tópicos estiverem concluídos!
        concluida: temTopicosAula ? todosTopicosConcluidos : (aulaObj?.status === StatusAula.Concluido),
        paginaParou: aulaObj?.paginasLidas || undefined,
        paginasTotais: aulaObj?.paginasTotais || undefined,
        observacoes: '',
        topicosConcluidosMap,
        topicosQuestoesMap: Object.keys(topicosQuestoesMap).length > 0 ? topicosQuestoesMap : undefined
      };
    });

    setSessaoAulas(itensCriados);
  };
  inicializarSessaoAulasRef.current = inicializarSessaoAulas;

  const handleAdicionarAulaItem = () => {
    const aulasDisponiveis = materiaAtiva?.aulas || [];
    // Tentar selecionar a próxima aula sequencial não presente ainda
    const idsJaAdicionados = new Set(sessaoAulas.map(s => s.aulaId));
    const proxima = aulasDisponiveis.find(a => !idsJaAdicionados.has(a.id)) || aulasDisponiveis[0];
    const novaAulaId = proxima ? proxima.id : '';
    const aulaObj = aulasDisponiveis.find(a => a.id === novaAulaId);

    const topicosConcluidosMap: { [topicoId: string]: boolean } = {};
    if (aulaObj?.topicos && aulaObj.topicos.length > 0) {
      aulaObj.topicos.forEach(t => {
        topicosConcluidosMap[t.id] = t.concluido ?? false;
      });
    }

    setSessaoAulas(prev => [
      ...prev,
      {
        id: `form_item_${Date.now()}_${prev.length}`,
        aulaId: novaAulaId,
        duracaoMinutos: 45,
        questoesResolvidas: 0,
        questoesAcertadas: 0,
        questoesErradas: 0,
        tipo: 'Teoria (PDF)',
        concluida: aulaObj?.status === StatusAula.Concluido,
        paginaParou: aulaObj?.paginasLidas || undefined,
        paginasTotais: aulaObj?.paginasTotais || undefined,
        observacoes: '',
        topicosConcluidosMap
      }
    ]);
  };

  const handleRemoverAulaItem = (idToRemove: string) => {
    if (sessaoAulas.length <= 1) return;
    setSessaoAulas(prev => prev.filter(item => item.id !== idToRemove));
  };

  const handleAtualizarAulaItem = (id: string, updates: Partial<SessaoAulaFormItem>) => {
    setSessaoAulas(prev => prev.map(item => {
      if (item.id !== id) return item;
      const updated = { ...item, ...updates };

      // Se mudou de aula, atualizar valores base de página e tópicos
      if (updates.aulaId && updates.aulaId !== item.aulaId) {
        const novaAulaObj = materiaAtiva?.aulas.find(a => a.id === updates.aulaId);
        updated.concluida = novaAulaObj?.status === StatusAula.Concluido;
        updated.paginaParou = novaAulaObj?.paginasLidas || undefined;
        updated.paginasTotais = novaAulaObj?.paginasTotais || undefined;
        const newTopicosMap: { [topicoId: string]: boolean } = {};
        if (novaAulaObj?.topicos && novaAulaObj.topicos.length > 0) {
          novaAulaObj.topicos.forEach(t => {
            newTopicosMap[t.id] = t.concluido ?? false;
          });
        }
        updated.topicosConcluidosMap = newTopicosMap;
      }

      // Se mudou questoesAcertadas, questoesErradas ou questoesResolvidas, manter consistência bidirecional
      if (updates.questoesResolvidas !== undefined) {
        const res = Math.max(0, updates.questoesResolvidas);
        updated.questoesResolvidas = res;
        if (updated.questoesAcertadas > res) {
          updated.questoesAcertadas = res;
        }
        updated.questoesErradas = Math.max(0, res - updated.questoesAcertadas);
      } else if (updates.questoesAcertadas !== undefined) {
        const ac = Math.max(0, updates.questoesAcertadas);
        updated.questoesAcertadas = ac;
        // Total de questões passa a ser a soma de Acertos + Erros
        updated.questoesResolvidas = ac + (updated.questoesErradas || 0);
      } else if (updates.questoesErradas !== undefined) {
        const er = Math.max(0, updates.questoesErradas);
        updated.questoesErradas = er;
        // Total de questões passa a ser a soma de Acertos + Erros
        updated.questoesResolvidas = (updated.questoesAcertadas || 0) + er;
      }

      return updated;
    }));
  };

  // Última sessão de estudos desta aula específica (memoizado de forma linear O(N) para alta performance)
  const ultimoLog = React.useMemo(() => {
    const logs = historico || [];
    if (logs.length === 0) return null;
    let latest: LogSessao | null = null;
    for (let i = 0; i < logs.length; i++) {
      const log = logs[i];
      if (log.aulaId === aulaSelecionadaId) {
        if (!latest || log.data > latest.data) {
          latest = log;
        }
      }
    }
    return latest;
  }, [historico, aulaSelecionadaId]);

  // --- SELEÇÃO DE MATÉRIA NO PAINEL ANALÍTICO DE CICLOS ---
  const [materiaAnaliticaId, setMateriaAnaliticaId] = useState<string>(materias[0]?.id || '');

  // Inicializar seleção de aula padrão quando mudar de matéria ativa
  useEffect(() => {
    if (materiaAtiva?.aulas && materiaAtiva.aulas.length > 0) {
      const savedAulaId = localStorage.getItem('superestrategico_timer_aula_selecionada_id');
      
      // Regra de Ouro: Aula é não-concluída se status !== Concluído OU se possuir tópicos e algum tópico estiver pendente
      const ehAulaPendente = (a: Aula) => {
        if (a.status !== StatusAula.Concluido) return true;
        if (a.topicos && a.topicos.length > 0) {
          return a.topicos.some(t => !t.concluido);
        }
        return false;
      };

      const savedAulaObj = savedAulaId ? materiaAtiva.aulas.find(a => a.id === savedAulaId) : undefined;
      const savedAulaBelongsAndPending = Boolean(savedAulaObj && ehAulaPendente(savedAulaObj));

      // Usa obterLinhaDoTempoAulas para priorizar estritamente a aula em andamento com tópicos pendentes (ex.: Aula 04 com 9/20 tópicos estudados e 11 restantes)
      const tlAtiva = obterLinhaDoTempoAulas(materiaAtiva, historico);
      const primeiraPendente = tlAtiva.aulaAtual || materiaAtiva.aulas.find(ehAulaPendente);
      const fallbackId = primeiraPendente ? primeiraPendente.id : materiaAtiva.aulas[0].id;
      const initialId = savedAulaBelongsAndPending && savedAulaId ? savedAulaId : fallbackId;

      setAulaSelecionadaId(prev => {
        if (savedAulaBelongsAndPending && savedAulaId) return savedAulaId;
        if (prev && materiaAtiva.aulas.some(a => a.id === prev && ehAulaPendente(a))) return prev;
        return initialId;
      });
      setAulasFocoIds(prev => {
        try {
          const savedFocoRaw = localStorage.getItem('superestrategico_timer_aulas_foco_ids');
          if (savedFocoRaw) {
            const parsed = JSON.parse(savedFocoRaw);
            if (Array.isArray(parsed)) {
              const savedPertencem = parsed.filter((id: string) => materiaAtiva.aulas.some(a => a.id === id));
              if (savedPertencem.length > 0) return savedPertencem;
            }
          }
        } catch {}
        const pertencem = prev.filter(id => materiaAtiva.aulas.some(a => a.id === id));
        if (pertencem.length > 0) return pertencem;
        return [initialId];
      });
    }
  }, [materiaAtiva]);

  // Persistir aulaSelecionadaId no localStorage
  useEffect(() => {
    if (aulaSelecionadaId) {
      localStorage.setItem('superestrategico_timer_aula_selecionada_id', aulaSelecionadaId);
    }
  }, [aulaSelecionadaId]);

  // Persistir gabaritoAulas e aulasFocoIds no localStorage
  useEffect(() => {
    localStorage.setItem('superestrategico_timer_gabarito_multi_aulas', JSON.stringify(gabaritoAulas));
  }, [gabaritoAulas]);

  useEffect(() => {
    localStorage.setItem('superestrategico_timer_aulas_foco_ids', JSON.stringify(aulasFocoIds));
  }, [aulasFocoIds]);

  // Efeito do Cronômetro com Âncora Monotônica (imune a throttling de segundo plano no Smartphone)
  useEffect(() => {
    if (rodando) {
      localStorage.setItem('superestrategico_timer_rodando', 'true');
      if (!localStorage.getItem('superestrategico_timer_anchor_ms')) {
        localStorage.setItem('superestrategico_timer_anchor_ms', Date.now().toString());
      }
      if (!localStorage.getItem('superestrategico_timer_base_segundos')) {
        const curSec = parseInt(localStorage.getItem('superestrategico_timer_segundos') || '0', 10) || segundos;
        localStorage.setItem('superestrategico_timer_base_segundos', curSec.toString());
      }

      timerRef.current = setInterval(() => {
        const now = Date.now();
        localStorage.setItem('superestrategico_timer_timestamp_ultimo_tick', now.toString());

        const anchorMs = parseInt(localStorage.getItem('superestrategico_timer_anchor_ms') || '0', 10);
        const baseSec = parseInt(localStorage.getItem('superestrategico_timer_base_segundos') || '0', 10);

        if (anchorMs > 0 && !isNaN(baseSec)) {
          const elapsedSec = Math.max(0, Math.floor((now - anchorMs) / 1000));
          if (modoRegressivo) {
            const remaining = Math.max(0, baseSec - elapsedSec);
            if (remaining <= 0) {
              if (timerRef.current) {
                clearInterval(timerRef.current);
                timerRef.current = null;
              }
              setRodando(false);
              localStorage.setItem('superestrategico_timer_rodando', 'false');
              localStorage.removeItem('superestrategico_timer_anchor_ms');
              const resetSec = targetMinutos * 60;
              setSegundos(resetSec);
              localStorage.setItem('superestrategico_timer_segundos', resetSec.toString());
              localStorage.setItem('superestrategico_timer_base_segundos', resetSec.toString());
              triggerDebouncedSync('timer');
              inicializarSessaoAulasRef.current(targetMinutos);
              setMostrarFormLog(true);
            } else {
              setSegundos(remaining);
              localStorage.setItem('superestrategico_timer_segundos', remaining.toString());
            }
          } else {
            const next = baseSec + elapsedSec;
            setSegundos(next);
            localStorage.setItem('superestrategico_timer_segundos', next.toString());
          }
        }
      }, 250);
    } else {
      const activeTabId = localStorage.getItem('superestrategico_timer_active_tab_id');
      if (!activeTabId || activeTabId === tabInstanceIdRef.current) {
        localStorage.setItem('superestrategico_timer_rodando', 'false');
      }
      if (timerRef.current) clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [rodando, modoRegressivo, targetMinutos]);

  // Salvaguarda contra fechamento ou reload acidental enquanto cronômetro estiver rodando ou gabarito preenchido
  useEffect(() => {
    const temQuestoesMarcadas = Object.values(gabaritoAulas).some(
      (g: { acertos?: number[]; erros?: number[] }) => (g?.acertos?.length || 0) > 0 || (g?.erros?.length || 0) > 0
    ) || acertosMarcados.length > 0 || errosMarcados.length > 0;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (rodando || temQuestoesMarcadas) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [rodando, gabaritoAulas, acertosMarcados, errosMarcados]);

  // Alternar rodar/pausa com âncora monotônica
  const handleTogglePlay = () => {
    const nextRodando = !rodando;
    setRodando(nextRodando);
    localStorage.setItem('superestrategico_timer_rodando', nextRodando.toString());

    const timeStr = new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const nowMs = Date.now();

    localStorage.setItem('superestrategico_timer_segundos', segundos.toString());
    localStorage.setItem('superestrategico_timer_base_segundos', segundos.toString());
    localStorage.setItem('superestrategico_timer_timestamp_ultimo_tick', nowMs.toString());

    if (nextRodando) {
      localStorage.setItem('superestrategico_timer_active_tab_id', tabInstanceIdRef.current);
      setAvisoMultiAba(false);
      try {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          const bc = new BroadcastChannel('superestrategico_timer_lock');
          bc.postMessage({ type: 'TIMER_STARTED', senderId: tabInstanceIdRef.current });
          bc.close();
        }
      } catch {
        // ignore
      }
      localStorage.setItem('superestrategico_timer_anchor_ms', nowMs.toString());
      if (!horaInicio) {
        setHoraInicio(timeStr);
        localStorage.setItem('superestrategico_timer_hora_inicio', timeStr);
      }
      if (!timestampInicio) {
        setTimestampInicio(nowMs);
        localStorage.setItem('superestrategico_timer_timestamp_inicio', nowMs.toString());
      }
      setHoraFim(null);
      localStorage.removeItem('superestrategico_timer_hora_fim');
    } else {
      try {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          const bc = new BroadcastChannel('superestrategico_timer_lock');
          bc.postMessage({ type: 'TIMER_PAUSED', senderId: tabInstanceIdRef.current });
          bc.close();
        }
      } catch {
        // ignore
      }
      localStorage.removeItem('superestrategico_timer_anchor_ms');
      setHoraFim(timeStr);
      localStorage.setItem('superestrategico_timer_hora_fim', timeStr);
    }

    triggerDebouncedSync('timer');
  };

  const executarResetCronometro = () => {
    setRodando(false);
    localStorage.setItem('superestrategico_timer_rodando', 'false');
    localStorage.removeItem('superestrategico_timer_anchor_ms');
    localStorage.removeItem('superestrategico_timer_active_tab_id');
    if (modoRegressivo) {
      const targetSec = targetMinutos * 60;
      setSegundos(targetSec);
      localStorage.setItem('superestrategico_timer_segundos', targetSec.toString());
      localStorage.setItem('superestrategico_timer_base_segundos', targetSec.toString());
    } else {
      setSegundos(0);
      localStorage.setItem('superestrategico_timer_segundos', '0');
      localStorage.setItem('superestrategico_timer_base_segundos', '0');
    }

    setHoraInicio(null);
    setHoraFim(null);
    setTimestampInicio(null);
    setTimestampRetorno(null);
    setAcertosMarcados([]);
    setErrosMarcados([]);
    setGabaritoAulas({});
    const initialAula = aulaSelecionadaId || materiaAtiva?.aulas?.[0]?.id || '';
    setAulasFocoIds(initialAula ? [initialAula] : []);

    localStorage.removeItem('superestrategico_timer_hora_inicio');
    localStorage.removeItem('superestrategico_timer_hora_fim');
    localStorage.removeItem('superestrategico_timer_timestamp_inicio');
    localStorage.removeItem('superestrategico_timer_timestamp_ultimo_tick');
    localStorage.setItem('superestrategico_timer_correct_list', '[]');
    localStorage.setItem('superestrategico_timer_wrong_list', '[]');
    localStorage.setItem('superestrategico_timer_gabarito_multi_aulas', '{}');
    localStorage.setItem('superestrategico_timer_aulas_foco_ids', JSON.stringify(initialAula ? [initialAula] : []));

    triggerDebouncedSync('timer');
    triggerDebouncedSync('full');
  };

  // Resetar cronômetro com salvaguarda contra descarte acidental (ACH-F4-02)
  const handleResetCronometro = () => {
    const temDadosSessao = rodando || segundos > 0 || acertosMarcados.length > 0 || errosMarcados.length > 0 || Object.values(gabaritoAulas).some((g: any) => (g?.acertos?.length || 0) > 0 || (g?.erros?.length || 0) > 0);
    if (temDadosSessao) {
      setConfirmDialog({
        title: 'Zerar cronômetro e gabarito?',
        message: 'Existe uma sessão com tempo ou gabarito em andamento. Deseja realmente zerar o cronômetro e descartar as questões desta sessão?',
        confirmLabel: 'Zerar Sessão',
        tone: 'danger',
        onConfirm: executarResetCronometro,
      });
      return;
    }
    executarResetCronometro();
  };

  // Alternar entre contar tempo (Progressivo) ou Cronômetro Alvo do Ciclo (Regressivo)
  const handleToggleTimerMode = (regressivo: boolean) => {
    setRodando(false);
    localStorage.setItem('superestrategico_timer_rodando', 'false');
    localStorage.removeItem('superestrategico_timer_anchor_ms');
    localStorage.removeItem('superestrategico_timer_active_tab_id');
    setModoRegressivo(regressivo);
    localStorage.setItem('superestrategico_timer_modo_regressivo', regressivo.toString());
    if (regressivo) {
      const targetSec = targetMinutos * 60;
      setSegundos(targetSec);
      localStorage.setItem('superestrategico_timer_segundos', targetSec.toString());
      localStorage.setItem('superestrategico_timer_base_segundos', targetSec.toString());
    } else {
      setSegundos(0);
      localStorage.setItem('superestrategico_timer_segundos', '0');
      localStorage.setItem('superestrategico_timer_base_segundos', '0');
    }
    triggerDebouncedSync('timer');
  };

  const executarSelecionarItemCiclo = (normalizedIdx: number, aulaIdForcada?: string) => {
    const itensBase = cicloSeguro.itens;
    if (!itensBase || itensBase.length === 0) return;

    const novoSlot = itensBase[normalizedIdx] || itensBase[0];
    const novaMateria = materias.find(m => m.id === novoSlot?.materiaId) || materias[0];
    const tlNovaMateria = novaMateria ? obterLinhaDoTempoAulas(novaMateria, historico) : null;
    const naoConcluida = tlNovaMateria?.aulaAtual || novaMateria?.aulas?.find(a => a.status !== StatusAula.Concluido || (a.topicos && a.topicos.length > 0 && a.topicos.some(t => !t.concluido)));
    const novaAulaPadraoId = aulaIdForcada || (naoConcluida ? naoConcluida.id : (novaMateria?.aulas?.[0]?.id || ''));

    setRodando(false);
    setSegundos(0);
    setModoRegressivo(false);
    setHoraInicio(null);
    setHoraFim(null);
    setTimestampInicio(null);
    setTimestampRetorno(null);
    setAcertosMarcados([]);
    setErrosMarcados([]);
    setGabaritoAulas({});
    setAulaSelecionadaId(novaAulaPadraoId);
    setAulasFocoIds(novaAulaPadraoId ? [novaAulaPadraoId] : []);

    localStorage.setItem('superestrategico_timer_rodando', 'false');
    localStorage.setItem('superestrategico_timer_segundos', '0');
    localStorage.setItem('superestrategico_timer_base_segundos', '0');
    localStorage.removeItem('superestrategico_timer_anchor_ms');
    localStorage.setItem('superestrategico_timer_modo_regressivo', 'false');
    localStorage.removeItem('superestrategico_timer_hora_inicio');
    localStorage.removeItem('superestrategico_timer_hora_fim');
    localStorage.removeItem('superestrategico_timer_timestamp_inicio');
    localStorage.removeItem('superestrategico_timer_timestamp_ultimo_tick');
    localStorage.setItem('superestrategico_timer_correct_list', '[]');
    localStorage.setItem('superestrategico_timer_wrong_list', '[]');
    localStorage.setItem('superestrategico_timer_gabarito_multi_aulas', '{}');
    localStorage.setItem('superestrategico_timer_aula_selecionada_id', novaAulaPadraoId);
    localStorage.setItem('superestrategico_timer_aulas_foco_ids', JSON.stringify(novaAulaPadraoId ? [novaAulaPadraoId] : []));

    onSalvarCiclo({
      ...cicloSeguro,
      itemAtualIndice: normalizedIdx
    });

    triggerDebouncedSync('ciclo');
  };

  // Selecionar item do ciclo atomicamente com confirmação não-bloqueante (ACH-F4-01)
  const handleSelecionarItemCiclo = (novoIndice: number, aulaIdForcada?: string, ignorarConfirmacao: boolean = false) => {
    const itensBase = cicloSeguro.itens;
    if (!itensBase || itensBase.length === 0) return;
    const normalizedIdx = ((novoIndice % itensBase.length) + itensBase.length) % itensBase.length;

    const temSessaoAtiva = rodando || segundos > 0 || acertosMarcados.length > 0 || errosMarcados.length > 0 || Object.values(gabaritoAulas).some((g: any) => (g?.acertos?.length || 0) > 0 || (g?.erros?.length || 0) > 0);
    if (!ignorarConfirmacao && temSessaoAtiva) {
      setConfirmDialog({
        title: 'Trocar de matéria no ciclo?',
        message: 'Existe uma sessão de estudo ativa com tempo ou gabarito em andamento. Deseja descartar esta sessão para mudar de matéria?',
        confirmLabel: 'Trocar e Descartar',
        tone: 'warning',
        onConfirm: () => executarSelecionarItemCiclo(normalizedIdx, aulaIdForcada),
      });
      return;
    }

    executarSelecionarItemCiclo(normalizedIdx, aulaIdForcada);
  };

  // Iniciar foco diretamente em uma matéria e aula específica (usado na Linha do Tempo e Histórico dos Ciclos)
  const handleIniciarFocoMateriaAula = (materiaId: string, aulaId?: string) => {
    const idx = cicloSeguro.itens.findIndex(item => item.materiaId === materiaId);
    if (idx !== -1) {
      handleSelecionarItemCiclo(idx, aulaId);
    }
    setSubAba('timer');
  };

  // Sincronizar a ordem e as durações do Ciclo com o Cronograma Semanal (/cronograma) de hoje
  const handleSincronizarComCronograma = () => {
    const cicloAlinhado = ajustarEMesclarCiclo(cicloSeguro, materias, undefined, true);
    onSalvarCiclo(cicloAlinhado);
    setPlanejamentoTick(t => t + 1);
    triggerDebouncedSync('ciclo');
  };

  // Avançar o ciclo
  const handleProximoItemCiclo = (ignorarConfirmacao: boolean = false) => {
    handleSelecionarItemCiclo((cicloSeguro.itemAtualIndice + 1) % cicloSeguro.itens.length, undefined, ignorarConfirmacao);
  };

  // Voltar o ciclo
  const handleAnteriorItemCiclo = () => {
    const proximoIndice = cicloSeguro.itemAtualIndice === 0 ? cicloSeguro.itens.length - 1 : cicloSeguro.itemAtualIndice - 1;
    handleSelecionarItemCiclo(proximoIndice);
  };

  // Formatar Segundos para HH:MM:SS
  const formatarTempo = (totalSegunds: number) => {
    const hrs = Math.floor(totalSegunds / 3600);
    const mins = Math.floor((totalSegunds % 3600) / 60);
    const secs = totalSegunds % 60;

    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  };

  const abrirModalConclusaoSessao = (segundosRealizados: number) => {
    const minutosRealizados = Math.round(segundosRealizados / 60);
    const duracaoFinal = Math.max(1, minutosRealizados);
    setTempoMinutosCustom(duracaoFinal);
    setRodando(false);
    localStorage.setItem('superestrategico_timer_rodando', 'false');
    localStorage.removeItem('superestrategico_timer_anchor_ms');
    localStorage.removeItem('superestrategico_timer_active_tab_id');
    localStorage.setItem('superestrategico_timer_segundos', segundos.toString());
    localStorage.setItem('superestrategico_timer_base_segundos', segundos.toString());

    if (!horaFim) {
      const timeStr = new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' });
      setHoraFim(timeStr);
      localStorage.setItem('superestrategico_timer_hora_fim', timeStr);
    }

    triggerDebouncedSync('timer');
    inicializarSessaoAulas(duracaoFinal);
    setMostrarFormLog(true);
  };

  const handleConcluirSessaoEstudo = () => {
    const segundosRealizados = modoRegressivo 
      ? Math.max(0, targetMinutos * 60 - segundos)
      : Math.max(0, segundos);

    // NOTA DE AUDITORIA (ACH-19): Se a sessão teve menos de 15 segundos, alertar o usuário para evitar sessões fantasmas
    if (segundosRealizados < 15) {
      setConfirmDialog({
        title: 'Sessão muito curta (< 15s)',
        message: 'A sessão teve menos de 15 segundos. Deseja realmente salvar este registro de estudo?',
        confirmLabel: 'Continuar e Salvar',
        tone: 'warning',
        onConfirm: () => abrirModalConclusaoSessao(segundosRealizados),
      });
      return;
    }

    abrirModalConclusaoSessao(segundosRealizados);
  };

  const handleSubmitSessao = (e: React.FormEvent) => {
    e.preventDefault();

    if (sessaoAulas.length === 0) {
      setToastMsg({ type: 'error', text: 'Por favor, adicione pelo menos uma aula à sessão de estudos.' });
      return;
    }

    const isoDate = new Date().toISOString();
    const batchPayload: LogSessaoBatchItem[] = sessaoAulas.map(item => {
      const aulaOriginal = materiaAtiva?.aulas.find(a => a.id === item.aulaId);

      // Atualizar lista de tópicos da aula se houver mapa de conclusão
      let topicosAtualizados: TopicoAula[] | undefined = undefined;
      let qtdTopicosConcluidos = 0;
      let totalTopicos = 0;

      if (aulaOriginal?.topicos && aulaOriginal.topicos.length > 0) {
        totalTopicos = aulaOriginal.topicos.length;
        topicosAtualizados = aulaOriginal.topicos.map(t => {
          const qTop = item.topicosQuestoesMap?.[t.id];
          const temQuestoesNoTopico = ((qTop?.acertos || 0) + (qTop?.erros || 0)) > 0;
          const novoConcluido = Boolean(item.concluida)
            || temQuestoesNoTopico
            || (item.topicosConcluidosMap && t.id in item.topicosConcluidosMap
              ? Boolean(item.topicosConcluidosMap[t.id])
              : Boolean(t.concluido));
          if (novoConcluido) qtdTopicosConcluidos++;
          return {
            ...t,
            concluido: novoConcluido
          };
        });
      }

      // Se a aula possui tópicos: ela SÓ é 100% concluída se todos os tópicos estiverem concluídos
      const todosTopicosFeitos = totalTopicos > 0 ? (qtdTopicosConcluidos >= totalTopicos) : item.concluida;
      const aulaConcluidaEfetiva = totalTopicos > 0 ? todosTopicosFeitos : item.concluida;

      let progressoPct = aulaConcluidaEfetiva ? 100 : undefined;
      if (!aulaConcluidaEfetiva) {
        if (totalTopicos > 0) {
          progressoPct = Math.round((qtdTopicosConcluidos / totalTopicos) * 100);
        } else if (item.paginasTotais && item.paginasTotais > 0 && item.paginaParou !== undefined) {
          progressoPct = Math.min(100, Math.round((item.paginaParou / item.paginasTotais) * 100));
        }
      }

      const statusAulaFinal: StatusAula = aulaConcluidaEfetiva 
        ? StatusAula.Concluido 
        : (item.tipo === 'Teoria (PDF)' 
            ? StatusAula.LendoPDF 
            : (item.tipo === 'Vídeo' 
                ? StatusAula.AssistindoVideo 
                : (item.tipo === 'Revisão' || item.tipo === 'Flashcards' 
                    ? StatusAula.Revisando 
                    : (aulaOriginal?.status && aulaOriginal.status !== StatusAula.NaoIniciado ? aulaOriginal.status : StatusAula.LendoPDF))));

      // Propagação Automática por Tópico e Acúmulo Multiciclos (ACH-02 / ACH-F15-02)
      let effectiveTopicosQuestoesMap = item.topicosQuestoesMap;
      if (
        (!effectiveTopicosQuestoesMap || Object.keys(effectiveTopicosQuestoesMap).length === 0) &&
        aulaOriginal?.topicos &&
        aulaOriginal.topicos.length > 0 &&
        (item.questoesResolvidas || 0) > 0
      ) {
        const topicoConcluidoId = item.topicosConcluidosMap
          ? Object.keys(item.topicosConcluidosMap).find(tId => item.topicosConcluidosMap![tId])
          : undefined;
        const topicoAlvo = (topicoConcluidoId ? aulaOriginal.topicos.find(t => t.id === topicoConcluidoId) : undefined)
          || aulaOriginal.topicos.find(t => !t.concluido)
          || aulaOriginal.topicos[0];

        if (topicoAlvo) {
          effectiveTopicosQuestoesMap = {
            [topicoAlvo.id]: {
              acertos: item.questoesAcertadas || 0,
              erros: item.questoesErradas || 0,
              titulo: topicoAlvo.titulo
            }
          };
        }
      }

      return {
        log: {
          data: isoDate,
          materiaId: materiaAtiva.id,
          aulaId: item.aulaId,
          duracaoMinutos: Math.max(0, item.duracaoMinutos ?? 0),
          questoesResolvidas: item.questoesResolvidas || 0,
          questoesAcertadas: item.questoesAcertadas || 0,
          questoesErradas: item.questoesErradas || 0,
          tipo: item.tipo,
          comentarios: item.observacoes ? item.observacoes : undefined,
          paginaParou: aulaConcluidaEfetiva ? (item.paginasTotais || item.paginaParou) : item.paginaParou,
          paginasTotais: item.paginasTotais,
          progressoPercentual: progressoPct,
          topicosQuestoes: effectiveTopicosQuestoesMap
        },
        aulaUpdate: {
          materiaId: materiaAtiva.id,
          aulaId: item.aulaId,
          status: statusAulaFinal,
          paginasLidas: aulaConcluidaEfetiva ? (item.paginasTotais || item.paginaParou) : item.paginaParou,
          paginasTotais: item.paginasTotais,
          progressoPercentual: progressoPct,
          topicos: topicosAtualizados
        }
      };
    });

    onAdicionarLog(batchPayload);

    // Resetar campos e localStorage da sessão
    setMostrarFormLog(false);
    setSessaoAulas([]);
    setSegundos(0);
    setRodando(false);
    setHoraInicio(null);
    setHoraFim(null);
    setTimestampInicio(null);
    setTimestampRetorno(null);
    setAcertosMarcados([]);
    setErrosMarcados([]);
    setGabaritoAulas({});
    setAulasFocoIds([]);
    setMostrarModalFoco(false);

    localStorage.removeItem('superestrategico_timer_segundos');
    localStorage.removeItem('superestrategico_timer_base_segundos');
    localStorage.removeItem('superestrategico_timer_anchor_ms');
    localStorage.removeItem('superestrategico_timer_rodando');
    localStorage.removeItem('superestrategico_timer_timestamp_inicio');
    localStorage.removeItem('superestrategico_timer_timestamp_ultimo_tick');
    localStorage.removeItem('superestrategico_timer_hora_inicio');
    localStorage.removeItem('superestrategico_timer_hora_fim');
    localStorage.removeItem('superestrategico_timer_correct_list');
    localStorage.removeItem('superestrategico_timer_wrong_list');
    localStorage.removeItem('superestrategico_timer_gabarito_multi_aulas');
    localStorage.removeItem('superestrategico_timer_aulas_foco_ids');
    localStorage.removeItem('superestrategico_timer_aula_selecionada_id');
    localStorage.removeItem('superestrategico_timer_modal_open');

    setToastMsg({
      type: 'success',
      text: `Sessão (${batchPayload.length} aula${batchPayload.length > 1 ? 's' : ''}) salva e vinculada ao material Estratégia TCU.`,
    });
    handleProximoItemCiclo(true);
    triggerDebouncedSync('full');
  };

  // Funções para controle do grid gabarito e registradoras por tópico (Multi-Aulas e Aula Única)
  const aulaGabaritoAtivaId = aulaSelecionadaId || (aulasFocoIds[0] || materiaAtiva?.aulas[0]?.id || '');

  // Obter acertos da aula ativa
  const acertosAtuais = React.useMemo(() => {
    if (gabaritoAulas[aulaGabaritoAtivaId]) {
      return gabaritoAulas[aulaGabaritoAtivaId].acertos;
    }
    return acertosMarcados;
  }, [gabaritoAulas, aulaGabaritoAtivaId, acertosMarcados]);

  // Obter erros da aula ativa
  const errosAtuais = React.useMemo(() => {
    if (gabaritoAulas[aulaGabaritoAtivaId]) {
      return gabaritoAulas[aulaGabaritoAtivaId].erros;
    }
    return errosMarcados;
  }, [gabaritoAulas, aulaGabaritoAtivaId, errosMarcados]);

  // Atualização granular de Questões Certas / Erradas / Conclusão por Tópico da Aula Ativa (Requisito 3 / 3.1)
  const handleAtualizarTopicoGabarito = (
    topicoId: string,
    updates: { acertos?: number; erros?: number; concluido?: boolean },
    aulaIdOpcional?: string
  ) => {
    const idAlvo = aulaIdOpcional || aulaGabaritoAtivaId;
    if (!idAlvo || !topicoId) return;

    const aulaObj = materiaAtiva?.aulas?.find(a => a.id === idAlvo);
    const atual = gabaritoAulas[idAlvo] || {
      acertos: acertosMarcados,
      erros: errosMarcados,
      topicos: {}
    };

    const mapTopicos: Record<string, { acertos: number; erros: number; concluido?: boolean }> = {
      ...(atual.topicos || {})
    };

    if (aulaObj?.topicos && aulaObj.topicos.length > 0) {
      aulaObj.topicos.forEach(t => {
        if (!mapTopicos[t.id]) {
          mapTopicos[t.id] = {
            acertos: 0,
            erros: 0,
            concluido: Boolean(t.concluido)
          };
        }
      });
    }

    const prevTop = mapTopicos[topicoId] || { acertos: 0, erros: 0, concluido: false };
    const nextAc = updates.acertos !== undefined ? Math.max(0, Math.floor(Number(updates.acertos) || 0)) : prevTop.acertos;
    const nextEr = updates.erros !== undefined ? Math.max(0, Math.floor(Number(updates.erros) || 0)) : prevTop.erros;
    const nextConcl = updates.concluido !== undefined
      ? Boolean(updates.concluido)
      : ((nextAc + nextEr) > 0 ? true : Boolean(prevTop.concluido));

    mapTopicos[topicoId] = {
      acertos: nextAc,
      erros: nextEr,
      concluido: nextConcl
    };

    const somaAcAula = Object.values(mapTopicos).reduce((acc, v) => acc + Math.max(0, Number(v?.acertos) || 0), 0);
    const somaErAula = Object.values(mapTopicos).reduce((acc, v) => acc + Math.max(0, Number(v?.erros) || 0), 0);

    const novosAcertos = Array.from({ length: somaAcAula }, (_, i) => i + 1);
    const novosErros = Array.from({ length: somaErAula }, (_, i) => i + 1);

    const updatedGabarito = {
      ...gabaritoAulas,
      [idAlvo]: {
        acertos: novosAcertos,
        erros: novosErros,
        topicos: mapTopicos
      }
    };

    localStorage.setItem('superestrategico_timer_gabarito_multi_aulas', JSON.stringify(updatedGabarito));
    localStorage.setItem('superestrategico_timer_correct_list', JSON.stringify(novosAcertos));
    localStorage.setItem('superestrategico_timer_wrong_list', JSON.stringify(novosErros));

    setGabaritoAulas(updatedGabarito);
    setAcertosMarcados(novosAcertos);
    setErrosMarcados(novosErros);

    triggerDebouncedSync('gabarito');
  };

  // Definição quantitativa de Acertos (100% isolado de Erros - com suporte a input editável direto)
  const handleSetQtdAcertos = (qtd: number, isDirectInput: boolean = false) => {
    const idAlvo = aulaGabaritoAtivaId;
    const atual = gabaritoAulas[idAlvo] || {
      acertos: acertosMarcados,
      erros: errosMarcados,
      topicos: {}
    };
    
    const safeQtd = Math.max(0, Math.floor(Number(qtd) || 0));
    const novaQtd = isDirectInput ? safeQtd : ((atual.acertos.length === safeQtd) ? Math.max(0, safeQtd - 1) : safeQtd);
    const novosAcertos = Array.from({ length: novaQtd }, (_, i) => i + 1);

    const updatedGabarito = {
      ...gabaritoAulas,
      [idAlvo]: {
        acertos: novosAcertos,
        erros: atual.erros, // PRESERVA ERROS INTACTOS
        topicos: atual.topicos
      }
    };

    localStorage.setItem('superestrategico_timer_gabarito_multi_aulas', JSON.stringify(updatedGabarito));
    localStorage.setItem('superestrategico_timer_correct_list', JSON.stringify(novosAcertos));

    setGabaritoAulas(updatedGabarito);
    setAcertosMarcados(novosAcertos);

    triggerDebouncedSync('gabarito');
  };

  // Definição quantitativa de Erros (100% isolado de Acertos - com suporte a input editável direto)
  const handleSetQtdErros = (qtd: number, isDirectInput: boolean = false) => {
    const idAlvo = aulaGabaritoAtivaId;
    const atual = gabaritoAulas[idAlvo] || {
      acertos: acertosMarcados,
      erros: errosMarcados,
      topicos: {}
    };
    
    const safeQtd = Math.max(0, Math.floor(Number(qtd) || 0));
    const novaQtd = isDirectInput ? safeQtd : ((atual.erros.length === safeQtd) ? Math.max(0, safeQtd - 1) : safeQtd);
    const novosErros = Array.from({ length: novaQtd }, (_, i) => i + 1);

    const updatedGabarito = {
      ...gabaritoAulas,
      [idAlvo]: {
        acertos: atual.acertos, // PRESERVA ACERTOS INTACTOS
        erros: novosErros,
        topicos: atual.topicos
      }
    };

    localStorage.setItem('superestrategico_timer_gabarito_multi_aulas', JSON.stringify(updatedGabarito));
    localStorage.setItem('superestrategico_timer_wrong_list', JSON.stringify(novosErros));

    setGabaritoAulas(updatedGabarito);
    setErrosMarcados(novosErros);

    triggerDebouncedSync('gabarito');
  };

  const handleToggleAcerto = (numeroQuestao: number) => handleSetQtdAcertos(numeroQuestao);
  const handleToggleErro = (numeroQuestao: number) => handleSetQtdErros(numeroQuestao);

  const handleAdicionarAulaAoFoco = (idParaAdicionar: string) => {
    if (!idParaAdicionar) return;
    const prevAulaId = aulaSelecionadaId || aulasFocoIds[0] || '';
    const baseGabarito = { ...gabaritoAulas };
    if (prevAulaId && !baseGabarito[prevAulaId] && (acertosMarcados.length > 0 || errosMarcados.length > 0)) {
      baseGabarito[prevAulaId] = { acertos: acertosMarcados, erros: errosMarcados };
    }
    if (!baseGabarito[idParaAdicionar]) {
      baseGabarito[idParaAdicionar] = { acertos: [], erros: [] };
    }

    const nextFoco = aulasFocoIds.includes(idParaAdicionar)
      ? aulasFocoIds
      : [...aulasFocoIds, idParaAdicionar];
    const nextAcertos = baseGabarito[idParaAdicionar].acertos || [];
    const nextErros = baseGabarito[idParaAdicionar].erros || [];

    localStorage.setItem('superestrategico_timer_aulas_foco_ids', JSON.stringify(nextFoco));
    localStorage.setItem('superestrategico_timer_gabarito_multi_aulas', JSON.stringify(baseGabarito));
    localStorage.setItem('superestrategico_timer_aula_selecionada_id', idParaAdicionar);
    localStorage.setItem('superestrategico_timer_correct_list', JSON.stringify(nextAcertos));
    localStorage.setItem('superestrategico_timer_wrong_list', JSON.stringify(nextErros));

    setAulasFocoIds(nextFoco);
    setGabaritoAulas(baseGabarito);
    setAulaSelecionadaId(idParaAdicionar);
    setAcertosMarcados(nextAcertos);
    setErrosMarcados(nextErros);

    triggerDebouncedSync('gabarito');
  };

  const handleRemoverAulaDoFoco = (idParaRemover: string) => {
    if (aulasFocoIds.length <= 1) {
      setToastMsg({ type: 'info', text: 'A sessão de foco deve ter pelo menos uma aula vinculada.' });
      return;
    }
    const novas = aulasFocoIds.filter(id => id !== idParaRemover);
    localStorage.setItem('superestrategico_timer_aulas_foco_ids', JSON.stringify(novas));
    setAulasFocoIds(novas);

    if (aulaSelecionadaId === idParaRemover) {
      const novaAtiva = novas[0];
      const gabAtiva = gabaritoAulas[novaAtiva] || { acertos: [], erros: [] };
      setAulaSelecionadaId(novaAtiva);
      setAcertosMarcados(gabAtiva.acertos || []);
      setErrosMarcados(gabAtiva.erros || []);
      localStorage.setItem('superestrategico_timer_aula_selecionada_id', novaAtiva);
      localStorage.setItem('superestrategico_timer_correct_list', JSON.stringify(gabAtiva.acertos || []));
      localStorage.setItem('superestrategico_timer_wrong_list', JSON.stringify(gabAtiva.erros || []));
    }
    triggerDebouncedSync('gabarito');
  };

  const handleClearGabarito = () => {
    const tituloAula = materiaAtiva?.aulas?.find(a => a.id === aulaGabaritoAtivaId)?.titulo || 'Aula';
    setConfirmDialog({
      title: 'Limpar marcações da aula?',
      message: `Deseja limpar as marcações da aula ativa (${tituloAula})?`,
      confirmLabel: 'Limpar Aula',
      tone: 'danger',
      onConfirm: () => {
        const updated = {
          ...gabaritoAulas,
          [aulaGabaritoAtivaId]: { acertos: [], erros: [] }
        };
        localStorage.setItem('superestrategico_timer_gabarito_multi_aulas', JSON.stringify(updated));
        localStorage.setItem('superestrategico_timer_correct_list', '[]');
        localStorage.setItem('superestrategico_timer_wrong_list', '[]');

        setGabaritoAulas(updated);
        setAcertosMarcados([]);
        setErrosMarcados([]);
        triggerDebouncedSync('gabarito');
      },
    });
  };

  const handleClearTodosGabaritos = () => {
    setConfirmDialog({
      title: 'Limpar todo o bloco?',
      message: 'Deseja realmente limpar as marcações de TODAS as aulas deste bloco?',
      confirmLabel: 'Limpar Tudo',
      tone: 'danger',
      onConfirm: () => {
        localStorage.setItem('superestrategico_timer_correct_list', '[]');
        localStorage.setItem('superestrategico_timer_wrong_list', '[]');
        localStorage.setItem('superestrategico_timer_gabarito_multi_aulas', '{}');
        setGabaritoAulas({});
        setAcertosMarcados([]);
        setErrosMarcados([]);
        triggerDebouncedSync('gabarito');
      },
    });
  };

  const handleToggleLimiteQuestoes = () => {
    const novoLimite = limiteQuestoes === 50 ? 100 : 50;
    setLimiteQuestoes(novoLimite);
    localStorage.setItem('superestrategico_timer_limite_questoes', novoLimite.toString());
    triggerDebouncedSync('gabarito');
  };

  // Renderizador Unificado da Registradora de Questões por Tópico com Input Editável Manual (Requisito 2, 3 e 3.1)
  const renderRegistradoraQuestoesPorTopico = (isModal: boolean = false) => {
    const aulaAtivaObj = materiaAtiva?.aulas?.find(a => a.id === aulaGabaritoAtivaId);
    const topicosAula = aulaAtivaObj?.topicos || [];
    const temTopicos = topicosAula.length > 0;
    const gabAtivo = gabaritoAulas[aulaGabaritoAtivaId] || {
      acertos: acertosAtuais,
      erros: errosAtuais,
      topicos: {}
    };
    const mapTopicosSessao = gabAtivo.topicos || {};

    // Contabilizar progresso de tópicos da aula ativa (considerando já concluídos no edital + marcados na sessão atual)
    const concluidosAulaCount = topicosAula.filter(t => {
      const entry = mapTopicosSessao[t.id];
      if (entry && entry.concluido !== undefined) return Boolean(entry.concluido);
      if (entry && ((entry.acertos || 0) + (entry.erros || 0) > 0)) return true;
      return Boolean(t.concluido);
    }).length;
    const restantesAulaCount = Math.max(0, topicosAula.length - concluidosAulaCount);
    const pctTopicosAula = temTopicos ? Math.round((concluidosAulaCount / topicosAula.length) * 100) : 0;

    // Progresso total de tópicos da disciplina ativa
    const tlMateriaAtiva = materiaAtiva ? obterLinhaDoTempoAulas(materiaAtiva, historico, aulaGabaritoAtivaId) : null;

    return (
      <div className="flex flex-col gap-3" data-testid={isModal ? 'registradora-topicos-modal' : 'registradora-topicos-inline'}>
        {/* Barra Superior de Progresso de Tópicos da Disciplina e da Aula Ativa (Requisito 1 e 2) */}
        <div className={`${isModal ? 'bg-[#0F172A]' : 'bg-[#0C0E12]'} border border-[#1E293B] p-3.5 rounded-lg space-y-2.5`}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <span className="text-[#C5A059] font-bold flex items-center gap-1.5">
              <Layers size={13} className="text-[#C5A059]" />
              Tópicos da Aula {aulaAtivaObj?.numero !== undefined ? aulaAtivaObj.numero.toString().padStart(2, '0') : '--'}:
              <strong className="text-white">
                {temTopicos ? `${concluidosAulaCount}/${topicosAula.length} concluídos (${pctTopicosAula}%)` : 'Sem subtópicos indexados'}
              </strong>
            </span>
            {temTopicos && (
              <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                restantesAulaCount === 0
                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
              }`}>
                {restantesAulaCount === 0
                  ? '✓ Todos os tópicos concluídos (pronta para avançar)'
                  : `⏳ Faltam ${restantesAulaCount} ${restantesAulaCount === 1 ? 'tópico' : 'tópicos'} (mantém nesta aula no ciclo)`}
              </span>
            )}
          </div>

          {temTopicos && (
            <div className="w-full bg-[#1E293B] rounded-full h-1.5 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  restantesAulaCount === 0 ? 'bg-emerald-400' : 'bg-[#C5A059]'
                }`}
                style={{ width: `${Math.min(100, Math.max(concluidosAulaCount > 0 ? 4 : 0, pctTopicosAula))}%` }}
              />
            </div>
          )}

          {tlMateriaAtiva && tlMateriaAtiva.totalTopicos > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-400 pt-1 border-t border-[#1E293B]/60">
              <span>Progresso de Tópicos na Disciplina ({materiaAtiva?.sigla}):</span>
              <span className="text-slate-200 font-bold">
                {tlMateriaAtiva.topicosConcluidos}/{tlMateriaAtiva.totalTopicos} tópicos ({tlMateriaAtiva.percentualTopicos}%) · faltam {tlMateriaAtiva.topicosRestantes}
              </span>
            </div>
          )}
        </div>

        {/* Lista de Registradoras Individuais por Tópico (Substitui as 50 Bolinhas — Requisito 3 / 3.1) */}
        {temTopicos ? (
          <div className={`${isModal ? 'bg-[#0F172A]' : 'bg-[#0C0E12]'} border border-[#1E293B] p-3 sm:p-4 rounded-lg space-y-2.5`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B]/70 pb-2">
              <span className="text-[11px] font-mono font-bold text-slate-200 flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-[#C5A059]" />
                Registradora de Questões por Tópico (Clique em +1 ou digite o valor manualmente)
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                Soma da Aula: <strong className="text-white">{acertosAtuais.length + errosAtuais.length} Q</strong> (
                <strong className="text-emerald-400">+{acertosAtuais.length}</strong> / <strong className="text-rose-400">-{errosAtuais.length}</strong>)
              </span>
            </div>

            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1 custom-scrollbar">
              {topicosAula.map(topico => {
                const entrySessao = mapTopicosSessao[topico.id];
                const acTopico = Math.max(0, Number(entrySessao?.acertos) || 0);
                const erTopico = Math.max(0, Number(entrySessao?.erros) || 0);
                const totTopico = acTopico + erTopico;
                const pctTopico = totTopico > 0 ? Math.round((acTopico / totTopico) * 100) : null;
                const concluidoTopico = entrySessao && entrySessao.concluido !== undefined
                  ? Boolean(entrySessao.concluido)
                  : (totTopico > 0 ? true : Boolean(topico.concluido));

                const histRes = Math.max(0, Number(topico.questoesResolvidas) || 0);
                const histAc = Math.max(0, Number(topico.questoesAcertadas) || 0);
                const histEr = Math.max(0, Number(topico.questoesErradas) || 0);

                return (
                  <div
                    key={`reg-topico-${isModal ? 'modal' : 'inline'}-${topico.id}`}
                    className={`p-2.5 sm:p-3 rounded-lg border transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 ${
                      concluidoTopico
                        ? 'bg-emerald-950/15 border-emerald-500/35'
                        : 'bg-[#08090C]/90 border-[#1E293B] hover:border-[#334155]'
                    }`}
                  >
                    {/* Coluna Esquerda: Checkbox de Conclusão do Tópico + Ordem + Título + Acumulado Anterior */}
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={concluidoTopico}
                        onChange={(e) => handleAtualizarTopicoGabarito(topico.id, { concluido: e.target.checked })}
                        className="w-5 h-5 sm:w-4 sm:h-4 mt-0.5 rounded bg-[#0C0E12] border-[#334155] text-emerald-500 accent-emerald-500 cursor-pointer shrink-0 touch-manipulation"
                        title="Marcar ou desmarcar este tópico como estudado/concluído"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#1E293B] text-[#C5A059] shrink-0">
                              Tópico {topico.ordem}
                            </span>
                            <span className={`text-xs font-medium leading-snug break-words ${
                              concluidoTopico ? 'text-emerald-200' : 'text-slate-200'
                            }`}>
                              {topico.titulo}
                            </span>
                          </div>
                          {/* Resumo compacto no topo para telas mobile */}
                          <div className="flex lg:hidden items-center gap-1 font-mono text-[10px] shrink-0">
                            <span className="text-slate-300 font-bold">{totTopico} Q</span>
                            {pctTopico !== null && (
                              <span className={pctTopico >= 70 ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                                ({pctTopico}%)
                              </span>
                            )}
                            {totTopico > 0 && (
                              <button
                                type="button"
                                onClick={() => handleAtualizarTopicoGabarito(topico.id, { acertos: 0, erros: 0 })}
                                className="text-[10px] text-slate-500 hover:text-rose-400 px-1 rounded cursor-pointer"
                                title="Zerar questões deste tópico na sessão"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </div>
                        {(histRes > 0 || topico.paginaInicio !== undefined) && (
                          <div className="flex flex-wrap items-center gap-2 mt-1 text-[10px] font-mono text-slate-400">
                            {topico.paginaInicio !== undefined && (
                              <span>p. {topico.paginaInicio}{topico.paginaFim !== undefined ? `-${topico.paginaFim}` : ''}</span>
                            )}
                            {histRes > 0 && (
                              <span className="text-slate-400">
                                Acumulado ant.: <strong className="text-slate-200">{histRes} Q</strong> (<span className="text-emerald-400">+{histAc}</span>/<span className="text-rose-400">-{histEr}</span>)
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Coluna Direita: Registradoras [Certas] e [Erradas] em Grid Responsivo no Mobile + Flex no Desktop */}
                    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 w-full lg:w-auto shrink-0">
                      {/* Registradora de CERTAS [-] [Input] [+] */}
                      <div className="flex items-center justify-between sm:justify-start gap-1 sm:gap-1.5 bg-emerald-950/25 border border-emerald-500/30 rounded-lg px-2 sm:px-1.5 py-1 min-h-[44px] sm:min-h-[36px]">
                        <span className="text-[11px] font-mono font-bold text-emerald-400 mr-0.5">C:</span>
                        <button
                          type="button"
                          onClick={() => handleAtualizarTopicoGabarito(topico.id, { acertos: Math.max(0, acTopico - 1) })}
                          className="w-11 h-11 sm:w-8 sm:h-8 min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] rounded bg-[#1E293B] hover:bg-[#334155] text-slate-200 font-mono font-bold text-base sm:text-xs flex items-center justify-center cursor-pointer touch-manipulation active:scale-90 transition-transform shrink-0"
                          aria-label={`Diminuir acertos Tópico ${topico.ordem}`}
                          title="Diminuir 1 questão certa neste tópico (-1)"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min="0"
                          max="999"
                          inputMode="numeric"
                          aria-label={`Certas Tópico ${topico.ordem}`}
                          value={acTopico}
                          onChange={(e) => {
                            const val = e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0);
                            handleAtualizarTopicoGabarito(topico.id, { acertos: val });
                          }}
                          className="w-12 sm:w-14 min-h-[44px] sm:min-h-[32px] bg-[#08090C] border border-emerald-500/40 focus:border-emerald-400 rounded px-1.5 py-0.5 text-center font-mono text-base sm:text-xs font-bold text-emerald-400 outline-none shrink-0 touch-manipulation"
                          title="Digite manualmente as questões certas deste tópico para corrigir"
                        />
                        <button
                          type="button"
                          onClick={() => handleAtualizarTopicoGabarito(topico.id, { acertos: acTopico + 1 })}
                          className="w-11 h-11 sm:w-8 sm:h-8 min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-mono font-bold text-base sm:text-xs flex items-center justify-center cursor-pointer touch-manipulation active:scale-90 transition-transform shrink-0"
                          aria-label={`Aumentar acertos Tópico ${topico.ordem}`}
                          title="Somar +1 questão certa neste tópico (+1)"
                        >
                          +
                        </button>
                      </div>

                      {/* Registradora de ERRADAS [-] [Input] [+] */}
                      <div className="flex items-center justify-between sm:justify-start gap-1 sm:gap-1.5 bg-rose-950/25 border border-rose-500/30 rounded-lg px-2 sm:px-1.5 py-1 min-h-[44px] sm:min-h-[36px]">
                        <span className="text-[11px] font-mono font-bold text-rose-400 hidden xs:inline sm:inline mr-0.5">E:</span>
                        <button
                          type="button"
                          onClick={() => handleAtualizarTopicoGabarito(topico.id, { erros: Math.max(0, erTopico - 1) })}
                          className="w-11 h-11 sm:w-8 sm:h-8 min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] rounded bg-[#1E293B] hover:bg-[#334155] text-slate-200 font-mono font-bold text-base sm:text-xs flex items-center justify-center cursor-pointer touch-manipulation active:scale-90 transition-transform shrink-0"
                          aria-label={`Diminuir erros Tópico ${topico.ordem}`}
                          title="Diminuir 1 questão errada neste tópico (-1)"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min="0"
                          max="999"
                          inputMode="numeric"
                          aria-label={`Erradas Tópico ${topico.ordem}`}
                          value={erTopico}
                          onChange={(e) => {
                            const val = e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0);
                            handleAtualizarTopicoGabarito(topico.id, { erros: val });
                          }}
                          className="w-12 sm:w-14 min-h-[44px] sm:min-h-[32px] bg-[#08090C] border border-rose-500/40 focus:border-rose-400 rounded px-1.5 py-0.5 text-center font-mono text-base sm:text-xs font-bold text-rose-400 outline-none shrink-0 touch-manipulation"
                          title="Digite manualmente as questões erradas deste tópico para corrigir"
                        />
                        <button
                          type="button"
                          onClick={() => handleAtualizarTopicoGabarito(topico.id, { erros: erTopico + 1 })}
                          className="w-11 h-11 sm:w-8 sm:h-8 min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] rounded bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 font-mono font-bold text-base sm:text-xs flex items-center justify-center cursor-pointer touch-manipulation active:scale-90 transition-transform shrink-0"
                          aria-label={`Aumentar erros Tópico ${topico.ordem}`}
                          title="Somar +1 questão errada neste tópico (+1)"
                        >
                          +
                        </button>
                      </div>

                      {/* Resumo do Tópico na Sessão (Desktop) */}
                      <div className="hidden lg:flex items-center gap-1 min-w-[68px] justify-end font-mono text-[11px]">
                        <span className="text-slate-300 font-bold">{totTopico} Q</span>
                        {pctTopico !== null && (
                          <span className={pctTopico >= 70 ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                            ({pctTopico}%)
                          </span>
                        )}
                        {totTopico > 0 && (
                          <button
                            type="button"
                            onClick={() => handleAtualizarTopicoGabarito(topico.id, { acertos: 0, erros: 0 })}
                            className="text-[10px] text-slate-500 hover:text-rose-400 px-1 rounded cursor-pointer"
                            title="Zerar questões deste tópico na sessão"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Registradora Geral da Aula (Ajuste Manual Direto / Fallback para Aulas sem Tópicos) */}
        <div className={`${isModal ? 'bg-[#0F172A]' : 'bg-[#0C0E12]'} border border-[#1E293B] p-3 sm:p-4 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-sm`}>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#C5A059]" />
            <span className="text-xs sm:text-[11px] font-mono text-slate-300 font-semibold">
              Ajuste Direto do Total da Aula ({aulaAtivaObj?.numero !== undefined ? `Aula ${aulaAtivaObj.numero.toString().padStart(2, '0')}` : 'Aula Ativa'}):
            </span>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 sm:gap-4 w-full md:w-auto">
            {/* Bloco Certas */}
            <div className="flex items-center justify-between sm:justify-start gap-1 sm:gap-1.5 bg-emerald-950/25 border border-emerald-500/30 rounded-lg px-2 sm:px-2 py-1 min-h-[44px] sm:min-h-[36px]">
              <span className="text-[11px] font-mono font-bold text-emerald-400 hidden xs:inline sm:inline mr-0.5">Certas:</span>
              <button
                type="button"
                onClick={() => handleSetQtdAcertos(Math.max(0, acertosAtuais.length - 1), true)}
                className="w-11 h-11 sm:w-8 sm:h-8 min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] rounded bg-[#1E293B] hover:bg-[#334155] text-slate-200 font-mono font-bold text-base sm:text-xs flex items-center justify-center cursor-pointer touch-manipulation active:scale-90 transition-transform"
                aria-label="Diminuir total de acertos"
                title="Diminuir acertos (-1)"
              >
                -
              </button>
              <input
                type="number"
                min="0"
                max="999"
                inputMode="numeric"
                aria-label="Total de questões certas da aula"
                value={acertosAtuais.length}
                onChange={(e) => handleSetQtdAcertos(e.target.value === '' ? 0 : (parseInt(e.target.value, 10) || 0), true)}
                className="w-12 sm:w-14 min-h-[44px] sm:min-h-[32px] bg-[#08090C] border border-emerald-500/40 rounded px-1.5 py-0.5 text-center font-mono text-base sm:text-xs font-bold text-emerald-400 outline-none touch-manipulation"
              />
              <button
                type="button"
                onClick={() => handleSetQtdAcertos(acertosAtuais.length + 1, true)}
                className="w-11 h-11 sm:w-8 sm:h-8 min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-mono font-bold text-base sm:text-xs flex items-center justify-center cursor-pointer touch-manipulation active:scale-90 transition-transform"
                aria-label="Aumentar total de acertos"
                title="Aumentar acertos (+1)"
              >
                +
              </button>
            </div>

            {/* Bloco Erradas */}
            <div className="flex items-center justify-between sm:justify-start gap-1 sm:gap-1.5 bg-rose-950/25 border border-rose-500/30 rounded-lg px-2 sm:px-2 py-1 min-h-[44px] sm:min-h-[36px]">
              <span className="text-[11px] font-mono font-bold text-rose-400 hidden xs:inline sm:inline mr-0.5">Erradas:</span>
              <button
                type="button"
                onClick={() => handleSetQtdErros(Math.max(0, errosAtuais.length - 1), true)}
                className="w-11 h-11 sm:w-8 sm:h-8 min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] rounded bg-[#1E293B] hover:bg-[#334155] text-slate-200 font-mono font-bold text-base sm:text-xs flex items-center justify-center cursor-pointer touch-manipulation active:scale-90 transition-transform"
                aria-label="Diminuir total de erros"
                title="Diminuir erros (-1)"
              >
                -
              </button>
              <input
                type="number"
                min="0"
                max="999"
                inputMode="numeric"
                aria-label="Total de questões erradas da aula"
                value={errosAtuais.length}
                onChange={(e) => handleSetQtdErros(e.target.value === '' ? 0 : (parseInt(e.target.value, 10) || 0), true)}
                className="w-12 sm:w-14 min-h-[44px] sm:min-h-[32px] bg-[#08090C] border border-rose-500/40 rounded px-1.5 py-0.5 text-center font-mono text-base sm:text-xs font-bold text-rose-400 outline-none touch-manipulation"
              />
              <button
                type="button"
                onClick={() => handleSetQtdErros(errosAtuais.length + 1, true)}
                className="w-11 h-11 sm:w-8 sm:h-8 min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] rounded bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 font-mono font-bold text-base sm:text-xs flex items-center justify-center cursor-pointer touch-manipulation active:scale-90 transition-transform"
                aria-label="Aumentar total de erros"
                title="Aumentar erros (+1)"
              >
                +
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // --- ANÁLISE DE CICLOS INTEGRADA ---
  // Obter média de metas de acordo com o bloco do concurso TCU
  const obterMetaMateria = (m: Materia): number => {
    return m.metaAcertos !== undefined ? m.metaAcertos : (['CEX', 'AFO', 'AUD'].includes(m.sigla) ? 95 : metaPadrao);
  };

  const materiaAnaliticaObjeto = materias.find(m => m.id === materiaAnaliticaId) || materias[0];

  // Coleta histórico de logs ordenados cronologicamente (antigo para novo) do assunto selecionado (ACH-F11-05)
  const logsMateriaAnalitica = historico
    .filter(log => isLogTcuLocal(log) && casarMateriaLog(materiaAnaliticaObjeto, log.materiaId))
    .slice()
    .reverse();

  // Quantas vezes o edital completo foi ciclado (ACH-F6-02 & ACH-F11-02: paridade canônica com metricasConsolidadas e ciclosFechadosBase)
  const calcularCiclosMateriaCanonico = (m: Materia, logsM: LogSessao[]): number => {
    if (!m.aulas || m.aulas.length === 0) return 0;
    const girosPorLogs = Math.min(...m.aulas.map(aula => logsM.filter(h => h.aulaId === aula.id).length));
    const concluidasCount = m.aulas.filter(a => {
      const temParcial = Boolean(
        a.topicos && a.topicos.length > 0 && a.topicos.some(t => t.concluido) && a.topicos.some(t => !t.concluido)
      );
      return a.status === StatusAula.Concluido && !temParcial;
    }).length;
    const girosStatus = concluidasCount >= m.aulas.length ? 1 : 0;
    return Math.max(girosPorLogs, girosStatus);
  };

  const metricasConsolidadasCiclo = React.useMemo(
    () => calcularMetricasConsolidadas(materias, historico, { ciclosFechadosBase, simulados, redacoes, metaPadrao }),
    [materias, historico, ciclosFechadosBase, simulados, redacoes, metaPadrao]
  );
  const vezesEditalCiclado = metricasConsolidadasCiclo.edital.vezesEditalCiclado;

  const ciclosMateria = materiaAnaliticaObjeto
    ? calcularCiclosMateriaCanonico(materiaAnaliticaObjeto, logsMateriaAnalitica)
    : 0;

  return (
    <div className="space-y-6" id="ciclo-root">
      
      {/* SELETOR DE MODO SUB ABA (CRONÔMETRO VS. PERFORMANCE DE CICLO) */}
      <div className="flex bg-[#0F172A] p-1.5 border border-[#1E293B] rounded max-w-md" id="sub-aba-selector">
        <button
          onClick={() => setSubAba('timer')}
          className={`flex-1 py-2 px-4 rounded text-xs font-bold tracking-widest uppercase flex items-center justify-center gap-2 transition-all cursor-pointer ${subAba === 'timer' ? 'bg-[#C5A059] text-black font-extrabold' : 'text-[#64748B] hover:text-[#E2E8F0]'}`}
        >
          <Timer size={14} /> Cronômetro de Foco
        </button>
        <button
          onClick={() => setSubAba('analytics')}
          className={`flex-1 py-2 px-4 rounded text-xs font-bold tracking-widest uppercase flex items-center justify-center gap-2 transition-all cursor-pointer ${subAba === 'analytics' ? 'bg-[#C5A059] text-black font-extrabold' : 'text-[#64748B] hover:text-[#E2E8F0]'}`}
        >
          <BarChart4 size={14} /> Histórico dos Ciclos
        </button>
      </div>

      {/* Banner de Aviso de Concorrência Multi-Aba */}
      {avisoMultiAba && (
        <div className="bg-amber-950/40 border border-amber-500/40 rounded p-3 text-xs text-amber-200 flex items-center justify-between gap-3 animate-fade-in shadow-md">
          <div className="flex items-center gap-2">
            <span className="text-base">⚠️</span>
            <span>
              <strong>Atenção:</strong> O cronômetro foi iniciado em outra aba ou dispositivo. Esta aba foi sincronizada e pausada para evitar dupla contagem de horas e colisão de escrita.
            </span>
          </div>
          <button
            onClick={() => setAvisoMultiAba(false)}
            className="px-2 py-1 text-[11px] bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 rounded font-semibold cursor-pointer shrink-0"
          >
            Entendido
          </button>
        </div>
      )}

      {/* RENDER SUB ABA 1: FOCO ATIVO & CRONÔMETRO + GABARITO EM TEMPO REAL INTEGRADO */}
      {subAba === 'timer' && (
        <div className="space-y-4 sm:space-y-6 animate-editorial-node w-full min-w-0 overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch w-full min-w-0 overflow-hidden" id="timer-mode-layout">
            
            {/* Seção Principal (Bento Col: Trigger Card de Foco & Cronômetro ao Vivo) */}
            <div className="lg:col-span-2 flex flex-col w-full min-w-0 overflow-hidden">
              
              {/* Trigger Card de Foco */}
              <div className="bg-[#0F172A] border border-[#1E293B] rounded p-3.5 sm:p-6 shadow-sm flex flex-col justify-between space-y-4 sm:space-y-5 flex-1 h-full w-full min-w-0 overflow-hidden" id="trigger-study-card">
                
                <div className="flex flex-wrap justify-between items-start gap-2.5 sm:gap-3" id="timer-box-header">
                  <div className="space-y-1.5 sm:space-y-2 min-w-0">
                    <span 
                      className="text-[10px] font-mono font-black uppercase tracking-widest text-[#E2E8F0] px-2 py-1 rounded inline-block"
                      style={{ backgroundColor: materiaAtiva?.cor || '#3b82f6' }}
                    >
                      Matéria Atual do Ciclo: {materiaAtiva?.sigla || 'TCU'}
                    </span>
                    <h2 className="text-xl sm:text-2xl font-display font-medium text-white mt-1 break-words">{materiaAtiva?.nome || 'Selecione uma matéria'}</h2>
                    <p className="text-xs text-[#94A3B8]">Meta recomendada de hoje: <strong className="text-[#C5A059]">{targetMinutos} minutos</strong> focados</p>
                  </div>
                  
                  <div className="flex space-x-1.5 shrink-0" id="cycle-navigation-actions">
                    <button 
                      type="button"
                      onClick={handleAnteriorItemCiclo}
                      className="bg-[#1E293B] hover:bg-[#1E293B]/80 text-[#94A3B8] hover:text-[#C5A059] px-3 py-1.5 min-h-[44px] sm:min-h-0 rounded-full text-xs font-semibold border border-[#1E293B] transition-colors cursor-pointer active:scale-[0.96] flex items-center"
                    >
                      ⬅️ Anterior
                    </button>
                    <button 
                      type="button"
                      onClick={handleProximoItemCiclo}
                      className="bg-[#1E293B] hover:bg-[#1E293B]/80 text-[#94A3B8] hover:text-[#C5A059] px-3 py-1.5 min-h-[44px] sm:min-h-0 rounded-full text-xs font-semibold border border-[#1E293B] transition-colors cursor-pointer active:scale-[0.96] flex items-center"
                    >
                      Próximo ➡️
                    </button>
                  </div>
                </div>

                {/* Escolha da Aula Ativa do Estratégia */}
                <div className="bg-[#0C0E12] border border-[#1E293B] rounded p-2.5 sm:p-4 space-y-2 sm:space-y-3 w-full min-w-0 overflow-hidden" id="lesson-linking-panel">
                  <div className="flex items-center justify-between gap-2 w-full min-w-0">
                    <label htmlFor="select-aula-estrategia" className="text-[10px] font-mono font-bold uppercase tracking-widest text-[#94A3B8] block truncate">
                      Vincular estudo ao tópico do Estratégia:
                    </label>
                    <button
                      type="button"
                      onClick={() => setDetalhesAulaAbertoMobile(prev => !prev)}
                      className="lg:hidden inline-flex items-center gap-1 text-[10px] font-mono text-[#C5A059] bg-[#1E293B] hover:bg-[#2D3748] px-3 min-h-[44px] sm:min-h-0 rounded border border-[#C5A059]/30 transition-colors shrink-0 cursor-pointer"
                    >
                      {detalhesAulaAbertoMobile ? '▲ Ocultar' : '▼ Detalhes'}
                    </button>
                  </div>

                  <div className="w-full min-w-0 max-w-full">
                    <select 
                      id="select-aula-estrategia"
                      aria-label="Vincular estudo ao tópico do Estratégia"
                      value={aulaSelecionadaId} 
                      onChange={(e) => handleSelecionarAulaAtiva(e.target.value)}
                      className="w-full max-w-full bg-[#1E293B] border border-[#2D3748] rounded px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm text-[#E2E8F0] outline-none focus:border-[#C5A059] font-sans transition-all truncate pr-7 h-11 sm:h-9"
                      style={{ maxWidth: '100%' }}
                    >
                      {(materiaAtiva?.aulas || []).map(a => {
                        const numStr = a.numero.toString().padStart(2, '0');
                        const cleanTitulo = a.titulo.replace(new RegExp(`^((?:Aula\\s*0?${a.numero}|Aula\\s*\\d+)\\s*[-–:]\\s*)+`, 'i'), '').trim();
                        // Truncate option text physically to max 34 chars so mobile browsers (Android/iOS) do not expand select width
                        const shortTitulo = cleanTitulo.length > 34 ? cleanTitulo.slice(0, 34) + '...' : cleanTitulo;
                        return (
                          <option key={a.id} value={a.id} className="bg-[#0F172A] text-[#E2E8F0]">
                            Aula {numStr} - {shortTitulo || cleanTitulo} ({a.status})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {(() => {
                    const aulaInfo = materiaAtiva?.aulas?.find(a => a.id === aulaSelecionadaId);
                    if (!aulaInfo) return null;
                    const recAula = obterMetricasReconciliadasAula(aulaInfo, historico);
                    const qResolv = recAula.questoesResolvidas;
                    const qAcert = recAula.questoesAcertadas;
                    const qErr = recAula.questoesErradas;
                    const pct = recAula.taxaAcerto;
                    const target = obterMetaMateria(materiaAtiva);

                    const tlMateriaAtiva = obterLinhaDoTempoAulas(materiaAtiva, historico, aulaSelecionadaId);
                    const gabTopicosAtiva = gabaritoAulas[aulaInfo.id]?.topicos || {};
                    const totalTopicosAula = aulaInfo.topicos?.length || 0;
                    const topicosConcluidosAula = (aulaInfo.topicos || []).filter(t => {
                      const g = gabTopicosAtiva[t.id];
                      if (g && typeof g.concluido === 'boolean') return g.concluido;
                      if (g && ((g.acertos || 0) + (g.erros || 0) > 0)) return true;
                      return Boolean(t.concluido);
                    }).length;
                    const topicosFaltantesAula = Math.max(0, totalTopicosAula - topicosConcluidosAula);

                    return (
                      <>
                        {/* Micro-Chips Informativos Mobile (Sempre visível no mobile quando recolhido) */}
                        <div className="lg:hidden flex flex-col gap-1.5 w-full min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono py-0.5">
                            <span className="bg-[#1E293B] text-[#C5A059] px-2 py-0.5 rounded border border-[#C5A059]/30 font-bold shrink-0">
                              🎯 Aula {aulaInfo.numero.toString().padStart(2, '0')}
                            </span>
                            <span className="bg-[#1E293B]/70 text-slate-300 px-2 py-0.5 rounded border border-[#1E293B] shrink-0">
                              ⏱ {targetMinutos}m hoje
                            </span>
                            {totalTopicosAula > 0 && (
                              <span className="bg-[#1E293B]/70 text-slate-200 px-2 py-0.5 rounded border border-[#1E293B] shrink-0">
                                📝 {topicosConcluidosAula}/{totalTopicosAula} tópicos{topicosConcluidosAula > 0 && topicosFaltantesAula > 0 ? ` (faltam ${topicosFaltantesAula})` : ''}
                              </span>
                            )}
                            {tlMateriaAtiva.totalTopicos > 0 && (
                              <span className="bg-emerald-950/30 text-emerald-300 px-2 py-0.5 rounded border border-emerald-500/30 shrink-0">
                                📑 {tlMateriaAtiva.topicosConcluidos}/{tlMateriaAtiva.totalTopicos} tópicos em {materiaAtiva.sigla} ({tlMateriaAtiva.percentualTopicos}%)
                              </span>
                            )}
                            <span className="bg-[#1E293B]/70 text-slate-400 capitalize px-2 py-0.5 rounded border border-[#1E293B] shrink-0">
                              {aulaInfo.status.replace('_', ' ')}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDetalhesAulaAbertoMobile(prev => !prev)}
                            className="w-full text-center py-1.5 px-2 bg-[#1E293B]/60 hover:bg-[#1E293B] text-[#C5A059] hover:text-[#d6b26a] font-mono text-[10px] font-bold uppercase tracking-wider rounded border border-[#C5A059]/25 transition-all cursor-pointer"
                          >
                            {detalhesAulaAbertoMobile ? '▲ Ocultar Estatísticas & Linha do Tempo' : '📊 Ver Estatísticas & Linha do Tempo'}
                          </button>
                        </div>

                        {/* Bloco de Estatísticas e Linha do Tempo:
                            Sempre visível no Desktop (lg:block).
                            No Mobile: abre apenas se detalhesAulaAbertoMobile for true */}
                        <div className={`${detalhesAulaAbertoMobile ? 'block' : 'hidden lg:block'} bg-[#0F172A] p-2.5 sm:p-3.5 rounded border border-[#1E293B] w-full min-w-0 space-y-2.5 overflow-hidden`} id="selected-lesson-stats">
                          {/* Última Sessão */}
                          <div className="flex flex-col sm:flex-row sm:items-center text-xs font-mono gap-1.5 sm:gap-4 border-b border-[#1E293B]/50 pb-2.5 min-w-0">
                            <span className="text-[#C5A059] font-bold sm:w-[130px] w-full shrink-0 text-[11px] sm:text-xs">Última Sessão:</span>
                            {ultimoLog ? (
                              <div className="flex flex-wrap items-center gap-1.5 sm:gap-4 flex-1 min-w-0">
                                <span className="text-[#E2E8F0] bg-[#1E293B] px-1.5 py-0.5 rounded text-[10px] font-sans font-bold sm:w-[105px] w-auto text-center shrink-0">{ultimoLog.tipo}</span>
                                {ultimoLog.questoesResolvidas > 0 ? (
                                  (() => {
                                    const pctUltimo = Math.round((ultimoLog.questoesAcertadas / ultimoLog.questoesResolvidas) * 100);
                                    return (
                                      <>
                                        <span className="text-white font-bold sm:w-[110px] w-auto shrink-0 text-[11px] sm:text-xs">{ultimoLog.questoesResolvidas} questões</span>
                                        <span className="text-emerald-400 sm:w-[90px] w-auto shrink-0 text-[11px] sm:text-xs">{ultimoLog.questoesAcertadas} acertos</span>
                                        <span className="text-rose-400 sm:w-[80px] w-auto shrink-0 text-[11px] sm:text-xs">{ultimoLog.questoesErradas} erros</span>
                                        <span className={`font-bold flex-1 text-[11px] sm:text-xs min-w-0 sm:min-w-[110px] ${pctUltimo >= target ? 'text-emerald-400' : 'text-amber-500'}`}>
                                          {pctUltimo}% aprov.
                                        </span>
                                      </>
                                    );
                                  })()
                                ) : (
                                  <>
                                    <span className="text-slate-300 font-semibold sm:w-[110px] w-auto shrink-0 text-[11px] sm:text-xs">{ultimoLog.duracaoMinutos} min</span>
                                    <span className="text-[#64748B] italic flex-1 text-[11px] sm:text-xs break-words">Nenhuma questão nesta sessão</span>
                                  </>
                                )}
                              </div>
                            ) : (
                              <span className="text-[#64748B] italic text-[11px] sm:text-xs">Você ainda não estudou esta aula.</span>
                            )}
                          </div>

                          {/* Histórico Acumulado */}
                          <div className="flex flex-col sm:flex-row sm:items-center text-xs font-mono gap-1.5 sm:gap-4 border-b border-[#1E293B]/50 pb-2.5 min-w-0">
                            <span className="text-[#64748B] font-bold sm:w-[130px] w-full shrink-0 text-[11px] sm:text-xs">Total Acumulado:</span>
                            {qResolv > 0 ? (
                              <div className="flex flex-wrap items-center gap-1.5 sm:gap-4 flex-1 min-w-0">
                                <span className="text-[#64748B] bg-[#1E293B]/65 px-1.5 py-0.5 rounded text-[10px] font-sans font-bold sm:w-[105px] w-auto text-center shrink-0">Geral</span>
                                <span className="text-white font-bold sm:w-[110px] w-auto shrink-0 text-[11px] sm:text-xs">{qResolv} questões</span>
                                <span className="text-emerald-400 sm:w-[90px] w-auto shrink-0 text-[11px] sm:text-xs">{qAcert} acertos</span>
                                <span className="text-rose-400 sm:w-[80px] w-auto shrink-0 text-[11px] sm:text-xs">{qErr} erros</span>
                                <span className={`font-bold flex-1 text-[11px] sm:text-xs min-w-0 sm:min-w-[140px] ${pct >= target ? 'text-emerald-400' : 'text-amber-500'}`}>
                                  {pct}% aprov. (Meta: {target}%)
                                </span>
                              </div>
                            ) : (
                              <span className="text-[#64748B] italic text-[11px] sm:text-xs">Nenhuma questão realizada nesta aula.</span>
                            )}
                          </div>

                          {/* Linha do Tempo de Aulas da Matéria (Estudadas Anteriormente -> Aula Atual -> Próximas Futuras) */}
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-1 w-full min-w-0" id="active-subject-lesson-timeline">
                            <div className="bg-[#0C0E12] border border-[#1E293B] rounded p-2.5 space-y-1 min-w-0 overflow-hidden">
                              <div className="flex items-center justify-between text-[10px] font-mono">
                                <span className="text-emerald-400 font-bold uppercase tracking-wider">✓ Aulas Estudadas</span>
                                <span className="text-slate-400">{tlMateriaAtiva.totalEstudadas}/{tlMateriaAtiva.totalAulas}</span>
                              </div>
                              {tlMateriaAtiva.totalTopicos > 0 && (
                                <div className="flex items-center justify-between text-[10px] font-mono border-b border-[#1E293B]/60 pb-1">
                                  <span className="text-slate-400">Progresso de Tópicos ({materiaAtiva.sigla}):</span>
                                  <span className="text-emerald-400 font-bold">
                                    {tlMateriaAtiva.topicosConcluidos}/{tlMateriaAtiva.totalTopicos} ({tlMateriaAtiva.percentualTopicos}%)
                                  </span>
                                </div>
                              )}
                              {tlMateriaAtiva.ultimaAulaEstudada ? (
                                <div className="space-y-1 min-w-0">
                                  {(() => {
                                    const uAula = tlMateriaAtiva.ultimaAulaEstudada.aula;
                                    const uNum = uAula.numero.toString().padStart(2, '0');
                                    const uClean = uAula.titulo.replace(new RegExp(`^Aula\\s*0?${uAula.numero}\\s*[-–:]\\s*`, 'i'), '').trim();
                                    return (
                                      <p className="text-[11px] font-bold text-slate-200 truncate" title={`Aula ${uNum} - ${uAula.titulo}`}>
                                        Última: Aula {uNum} - {uClean || uAula.titulo}
                                      </p>
                                    );
                                  })()}
                                  <p className="text-[10px] font-mono text-slate-400 truncate">
                                    {tlMateriaAtiva.ultimaAulaEstudada.minutosTotais}m · {tlMateriaAtiva.ultimaAulaEstudada.questoesResolvidas}Q
                                    {tlMateriaAtiva.ultimaAulaEstudada.aproveitamento !== null ? ` (${tlMateriaAtiva.ultimaAulaEstudada.aproveitamento}%)` : ''}
                                  </p>
                                  <TopicosAulaVisualizador
                                    aula={tlMateriaAtiva.ultimaAulaEstudada.aula}
                                    materiaId={materiaAtiva.id}
                                    variante="timeline"
                                    permitirConclusao={false}
                                    onEditarTopicos={() => setAulaParaEditarTopicos({ materia: materiaAtiva, aula: tlMateriaAtiva.ultimaAulaEstudada!.aula })}
                                  />
                                </div>
                              ) : (
                                <p className="text-[11px] text-slate-500 italic">
                                  Nenhuma aula concluída anteriormente (iniciando pela Aula 00).
                                </p>
                              )}
                            </div>

                            <div className="bg-[#0C0E12] border border-[#C5A059]/40 rounded p-2.5 space-y-1 min-w-0 overflow-hidden">
                              <div className="flex items-center justify-between text-[10px] font-mono">
                                <span className="text-[#C5A059] font-bold uppercase tracking-wider">🎯 Aula Atual (Meta)</span>
                                <span className="text-[#C5A059]">{targetMinutos}m hoje</span>
                              </div>
                              {tlMateriaAtiva.aulaAtual ? (
                                <div className="space-y-1 min-w-0">
                                  {(() => {
                                    const cAula = tlMateriaAtiva.aulaAtual;
                                    const cNum = cAula.numero.toString().padStart(2, '0');
                                    const cClean = cAula.titulo.replace(new RegExp(`^Aula\\s*0?${cAula.numero}\\s*[-–:]\\s*`, 'i'), '').trim();
                                    return (
                                      <p className="text-[11px] font-bold text-white truncate" title={`Aula ${cNum} - ${cAula.titulo}`}>
                                        Aula {cNum} - {cClean || cAula.titulo}
                                      </p>
                                    );
                                  })()}
                                  <p className="text-[10px] font-mono text-slate-400">
                                    Status: <span className="text-[#C5A059]">{tlMateriaAtiva.aulaAtual.status}</span>
                                  </p>
                                  <TopicosAulaVisualizador
                                    aula={tlMateriaAtiva.aulaAtual}
                                    materiaId={materiaAtiva.id}
                                    variante="timeline"
                                    destaqueDourado={true}
                                    permitirConclusao={true}
                                    onToggleTopico={(topicoId) => handleToggleTopicoAula(materiaAtiva.id, tlMateriaAtiva.aulaAtual!, topicoId)}
                                    onEditarTopicos={() => setAulaParaEditarTopicos({ materia: materiaAtiva, aula: tlMateriaAtiva.aulaAtual! })}
                                  />
                                </div>
                              ) : (
                                <p className="text-[11px] text-slate-500 italic">Edital concluído nesta matéria.</p>
                              )}
                            </div>

                            <div className="bg-[#0C0E12] border border-[#1E293B] rounded p-2.5 space-y-1 min-w-0 overflow-hidden">
                              <div className="flex items-center justify-between text-[10px] font-mono">
                                <span className="text-sky-400 font-bold uppercase tracking-wider">⏭ Próximas Aulas Futuras</span>
                                <span className="text-slate-400">{tlMateriaAtiva.aulasFuturas.length} na fila</span>
                              </div>
                              {tlMateriaAtiva.aulasFuturas.length > 0 ? (
                                <div className="space-y-1 min-w-0">
                                  <div className="space-y-0.5 min-w-0">
                                    {tlMateriaAtiva.aulasFuturas.slice(0, 2).map((af, idxAf) => {
                                      const afNum = af.numero.toString().padStart(2, '0');
                                      const afClean = af.titulo.replace(new RegExp(`^Aula\\s*0?${af.numero}\\s*[-–:]\\s*`, 'i'), '').trim();
                                      return (
                                        <p
                                          key={af.id}
                                          onClick={() => handleSelecionarAulaAtiva(af.id)}
                                          className="text-[11px] text-slate-300 hover:text-sky-300 truncate cursor-pointer transition-colors"
                                          title={`Clique para vincular Aula ${afNum} - ${af.titulo}`}
                                        >
                                          {idxAf === 0 ? 'Seguinte:' : 'Depois:'} <strong className="text-white">Aula {afNum}</strong> - {afClean || af.titulo}
                                        </p>
                                      );
                                    })}
                                  </div>
                                  {tlMateriaAtiva.aulasFuturas[0] && (
                                    <TopicosAulaVisualizador
                                      aula={tlMateriaAtiva.aulasFuturas[0]}
                                      materiaId={materiaAtiva.id}
                                      variante="compacta"
                                      permitirConclusao={false}
                                      onEditarTopicos={() => setAulaParaEditarTopicos({ materia: materiaAtiva, aula: tlMateriaAtiva.aulasFuturas[0] })}
                                    />
                                  )}
                                </div>
                              ) : (
                                <p className="text-[11px] text-slate-500 italic">Última aula do edital selecionada.</p>
                              )}
                            </div>
                          </div>
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* CRONÔMETRO SINCRONIZADO EM TEMPO REAL DIRETO NA ABA (MACBOOK <-> SMARTPHONE) */}
                <div ref={cronometroCardRef} className="bg-[#0C0E12] border border-[#C5A059]/30 rounded-xl p-4 space-y-3 shadow-inner" id="inline-live-timer-panel">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${rodando ? 'bg-emerald-400 animate-ping' : 'bg-amber-400'}`} />
                      <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#C5A059]">
                        {rodando ? 'Cronômetro Sincronizado em Execução' : 'Cronômetro Pronto / Pausado'}
                      </span>
                    </div>

                    <div className="flex space-x-1 bg-[#0F172A] p-1 rounded-lg border border-[#1E293B]" id="inline-timer-mode-toggle">
                      <button
                        type="button"
                        onClick={() => handleToggleTimerMode(false)}
                        className={`px-3 py-1.5 min-h-[44px] sm:min-h-0 sm:px-2.5 sm:py-1 rounded text-[11px] font-semibold transition-all cursor-pointer ${!modoRegressivo ? 'bg-[#1E293B] text-[#C5A059] font-bold shadow' : 'text-[#94A3B8] hover:text-[#E2E8F0]'}`}
                      >
                        Livre
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleTimerMode(true)}
                        className={`px-3 py-1.5 min-h-[44px] sm:min-h-0 sm:px-2.5 sm:py-1 rounded text-[11px] font-semibold transition-all cursor-pointer ${modoRegressivo ? 'bg-[#1E293B] text-[#C5A059] font-bold shadow' : 'text-[#94A3B8] hover:text-[#E2E8F0]'}`}
                      >
                        Alvo ({targetMinutos}m)
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 py-1">
                    <div className="text-3xl sm:text-4xl xl:text-5xl font-bold font-mono tracking-wider text-[#C5A059] bg-[#0F172A] px-3 sm:px-5 py-2.5 rounded-xl border border-[#C5A059]/30 text-center w-full sm:w-auto min-w-0 sm:min-w-[190px]">
                      {formatarTempo(segundos)}
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center justify-center sm:justify-end gap-1.5 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={handleResetCronometro}
                        className="p-3 min-w-[44px] min-h-[44px] bg-[#1E293B] hover:bg-[#2D3748] text-[#94A3B8] hover:text-rose-400 border border-[#2D3748] rounded-xl transition-all cursor-pointer active:scale-95 flex items-center justify-center shrink-0"
                        aria-label="Zerar cronômetro e gabarito"
                        title="Zerar cronômetro e gabarito"
                      >
                        <RotateCcw size={18} />
                      </button>

                      <button
                        type="button"
                        onClick={handleTogglePlay}
                        className={`px-4 py-3 min-h-[44px] rounded-xl font-extrabold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer shadow-lg text-xs uppercase tracking-wider flex-1 sm:flex-initial whitespace-nowrap ${rodando ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/20' : 'bg-[#C5A059] hover:bg-[#C5A059]/90 text-black shadow-[#C5A059]/20'}`}
                      >
                        {rodando ? (
                          <>
                            <Pause size={16} /> Pausar Foco
                          </>
                        ) : (
                          <>
                            <Play size={16} fill="currentColor" /> {segundos > 0 ? 'Retomar Foco' : 'Iniciar Foco'}
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleConcluirSessaoEstudo}
                        disabled={segundos === 0 && !modoRegressivo}
                        className="px-3.5 py-3 min-h-[44px] bg-sky-600 hover:bg-sky-500 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer active:scale-95 shadow-lg shadow-sky-600/20 uppercase tracking-wider whitespace-nowrap"
                      >
                        <CheckSquare size={16} /> Salvar
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setMostrarModalFoco(true);
                          localStorage.setItem('superestrategico_timer_modal_open', 'true');
                          triggerDebouncedSync('timer');
                        }}
                        className="px-3 py-3 min-h-[44px] bg-[#1E293B] hover:bg-[#2D3748] text-[#C5A059] border border-[#C5A059]/30 rounded-xl font-mono font-bold text-[11px] uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap"
                        title="Abrir Modo Foco em Tela Cheia"
                      >
                        Tela Cheia ⛶
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between text-[11px] font-mono text-[#94A3B8] pt-2 border-t border-[#1E293B]/60">
                    <span>Início: <strong className="text-white">{horaInicio || '--:--:--'}</strong></span>
                    {horaFim ? (
                      <span>Pausa: <strong className="text-white">{horaFim}</strong></span>
                    ) : (
                      timestampInicio && (
                        <span>Decorrido: <strong className="text-sky-300">{formatarTempo(Math.max(0, Math.floor((Date.now() - timestampInicio) / 1000)))}</strong></span>
                      )
                    )}
                  </div>
                </div>

              </div>

            </div>

            {/* Lateral de Estrutura do Ciclo & Cronograma Diário (17 Disciplinas) */}
            <div className="bg-[#0F172A] border border-[#1E293B] rounded p-4 sm:p-5 shadow-sm flex flex-col justify-between w-full min-w-0 overflow-hidden" id="cycle-flowchart-panel">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-3 mb-3">
                  <h4 className="text-sm font-display font-medium uppercase tracking-widest text-[#E2E8F0] flex items-center gap-2">
                    <ClipboardList size={16} className="text-[#C5A059]" />
                    Cronograma & Ciclo ({cicloSeguro.itens.length} Disciplinas)
                  </h4>
                  <button
                    type="button"
                    onClick={handleSincronizarComCronograma}
                    className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#1E293B] hover:bg-[#2D3748] text-[#C5A059] border border-[#C5A059]/30 text-[10px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer"
                    title="Sincronizar ordem e tempos de hoje com o Cronograma Semanal (/cronograma)"
                  >
                    <RefreshCw size={11} /> Sincronizar /cronograma
                  </button>
                </div>

                {(() => {
                  const hojeStr = getHojeBrasiliaStr();
                  let minEstudadosHoje = historico
                    .filter(h => formatarDataBrasilia(h.data) === hojeStr)
                    .reduce((acc, cur) => acc + (cur.duracaoMinutos || 0), 0);
                  try {
                    const simsRaw = typeof window !== 'undefined' ? localStorage.getItem('superestrategico_simulados') : null;
                    if (simsRaw) {
                      const sims = JSON.parse(simsRaw);
                      if (Array.isArray(sims)) {
                        sims.forEach(s => {
                          if (s && s.realizado !== false && formatarDataBrasilia(s.data) === hojeStr) {
                            minEstudadosHoje += Math.max(0, Number(s.tempoGastoMinutos ?? s.duracaoMinutos) || 0);
                          }
                        });
                      }
                    }
                    const redsRaw = typeof window !== 'undefined' ? localStorage.getItem('superestrategico_redacoes_historico') : null;
                    if (redsRaw) {
                      const reds = JSON.parse(redsRaw);
                      if (Array.isArray(reds)) {
                        reds.forEach(r => {
                          const dRed = r?.dataCriacao || r?.data;
                          if (r && dRed && formatarDataBrasilia(dRed) === hojeStr) {
                            minEstudadosHoje += Math.max(0, Number(r.tempoGastoMinutos) || 0);
                          }
                        });
                      }
                    }
                  } catch {
                    // fallback
                  }
                  const metaDia = infoPlanejamentoHoje.metaMinutosHoje || 240;

                  return (
                    <div className="bg-[#0C0E12] border border-[#1E293B] rounded p-2.5 mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="text-slate-300 flex items-center gap-1.5">
                        <Calendar size={12} className="text-[#C5A059]" />
                        Hoje: <strong className="text-white">{infoPlanejamentoHoje.diaNome}</strong>
                      </span>
                      <span className="text-slate-400">
                        Meta Diária: <strong className="text-[#C5A059]">{Math.floor(metaDia / 60)}h{metaDia % 60 > 0 ? `${metaDia % 60}m` : ''}</strong> ({minEstudadosHoje}m feitos)
                      </span>
                    </div>
                  );
                })()}

                <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1" id="cycle-steps-list">
                  {cicloSeguro.itens.map((item, index) => {
                    const itemMat = materias.find(m => m.id === item.materiaId) || materias[0];
                    const isAtivo = index === cicloSeguro.itemAtualIndice;
                    const itemMinutosSeguros = (Number.isFinite(item.tempoMinutos) && item.tempoMinutos > 0)
                      ? Math.round(item.tempoMinutos)
                      : (infoPlanejamentoHoje.temposDiarios[item.materiaId] || 90);
                    const tlItem = itemMat ? obterLinhaDoTempoAulas(itemMat, historico) : null;
                    const hojeStrItem = getHojeBrasiliaStr();
                    const minHojeMateria = historico
                      .filter(h => casarMateriaLog(itemMat, h.materiaId) && formatarDataBrasilia(h.data) === hojeStrItem)
                      .reduce((acc, cur) => acc + (cur.duracaoMinutos || (cur as any).tempoEstudoMinutos || 0), 0);

                    return (
                      <div 
                        key={item.id}
                        onClick={() => handleSelecionarItemCiclo(index)}
                        className={`p-3 rounded-sm border flex flex-col gap-2 cursor-pointer transition-all ${isAtivo ? 'border-[#C5A059] bg-[#1E293B]/50 shadow-sm' : 'border-[#1E293B]/60 bg-[#0C0E12]/60 hover:bg-[#1E293B]/30'}`}
                      >
                        <div className="flex justify-between items-center gap-2">
                          <div className="flex items-center space-x-2.5 min-w-0">
                            <span 
                              className={`w-6 h-6 rounded flex items-center justify-center font-bold font-mono text-[11px] shrink-0 ${isAtivo ? 'bg-[#C5A059] text-black' : 'bg-[#1E293B] text-[#94A3B8] border border-[#2D3748]'}`}
                            >
                              {item.Ordem}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded text-white shrink-0" style={{ backgroundColor: itemMat?.cor || '#3b82f6' }}>
                                  {itemMat?.sigla || 'TCU'}
                                </span>
                                <h5 className="text-xs font-bold text-white truncate">{itemMat?.nome || 'Matéria'}</h5>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-[10px] text-[#94A3B8] font-mono mt-0.5">
                                <span>Meta: <strong className="text-[#C5A059]">{itemMinutosSeguros}m</strong></span>
                                {minHojeMateria > 0 && (
                                  <span className="text-emerald-400">· Hoje: {minHojeMateria}m</span>
                                )}
                                {tlItem && (
                                  <span>· Aulas: <strong className="text-slate-200">{tlItem.totalEstudadas}/{tlItem.totalAulas}</strong> ({tlItem.totalConcluidas} concl.)</span>
                                )}
                                {tlItem && tlItem.totalTopicos > 0 && (
                                  <span>· Tópicos: <strong className="text-[#C5A059]">{tlItem.topicosConcluidos}/{tlItem.totalTopicos}</strong> ({tlItem.percentualTopicos}%)</span>
                                )}
                              </div>
                            </div>
                          </div>
                          
                          {isAtivo ? (
                            <span className="bg-[#C5A059]/20 text-[#C5A059] text-[9px] font-mono tracking-widest uppercase border border-[#C5A059]/30 px-2 py-0.5 rounded-sm shrink-0">
                              ATIVO AGORA
                            </span>
                          ) : minHojeMateria >= itemMinutosSeguros ? (
                            <span className="bg-emerald-500/15 text-emerald-400 text-[9px] font-mono tracking-widest uppercase border border-emerald-500/30 px-1.5 py-0.5 rounded-sm shrink-0">
                              FEITO HOJE
                            </span>
                          ) : (
                            <span 
                              className="w-2.5 h-2.5 rounded-full shrink-0" 
                              style={{ backgroundColor: itemMat?.cor }}
                            />
                          )}
                        </div>

                        {tlItem && (
                          <div className="bg-[#0F172A]/90 border border-[#1E293B]/80 rounded px-2.5 py-1.5 text-[10px] font-mono space-y-1">
                            <div className="flex items-center justify-between gap-2 truncate">
                              <span className="text-emerald-400 shrink-0">✓ Estudada Ant.:</span>
                              <div className="flex items-center gap-1.5 truncate">
                                <span className="text-slate-300 truncate">
                                  {tlItem.ultimaAulaEstudada
                                    ? `Aula ${tlItem.ultimaAulaEstudada.aula.numero.toString().padStart(2, '0')} (${tlItem.ultimaAulaEstudada.aula.titulo.replace(/^((?:Aula\s*\d+)\s*[-–:]\s*)+/i, '').trim() || tlItem.ultimaAulaEstudada.aula.titulo})`
                                    : 'Nenhuma (iniciando Aula 00)'}
                                </span>
                                {tlItem.ultimaAulaEstudada?.aula?.topicos && tlItem.ultimaAulaEstudada.aula.topicos.length > 0 && (
                                  <span className="text-[9px] bg-emerald-500/15 text-emerald-400 px-1 py-0.2 rounded border border-emerald-500/25 shrink-0">
                                    {tlItem.ultimaAulaEstudada.aula.topicos.length} tópicos
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2 truncate">
                              <span className="text-[#C5A059] font-bold shrink-0">🎯 Aula Atual:</span>
                              <div className="flex items-center gap-1.5 truncate">
                                <span className="text-white font-semibold truncate">
                                  {tlItem.aulaAtual
                                    ? `Aula ${tlItem.aulaAtual.numero.toString().padStart(2, '0')} - ${tlItem.aulaAtual.titulo.replace(/^((?:Aula\s*\d+)\s*[-–:]\s*)+/i, '').trim() || tlItem.aulaAtual.titulo}`
                                    : 'Edital Concluído'}
                                </span>
                                {tlItem.aulaAtual?.topicos && tlItem.aulaAtual.topicos.length > 0 && (
                                  <span className="text-[9px] bg-[#C5A059]/15 text-[#C5A059] px-1 py-0.2 rounded border border-[#C5A059]/30 shrink-0">
                                    {tlItem.aulaAtual.topicos.filter(t => t.concluido).length}/{tlItem.aulaAtual.topicos.length} tópicos
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2 truncate">
                              <span className="text-sky-400 shrink-0">⏭ Próx. Futura:</span>
                              <div className="flex items-center gap-1.5 truncate">
                                <span className="text-slate-400 truncate">
                                  {tlItem.proximaAulaFutura
                                    ? `Aula ${tlItem.proximaAulaFutura.numero.toString().padStart(2, '0')} - ${tlItem.proximaAulaFutura.titulo.replace(/^((?:Aula\s*\d+)\s*[-–:]\s*)+/i, '').trim() || tlItem.proximaAulaFutura.titulo}`
                                    : 'Última aula da disciplina'}
                                </span>
                                {tlItem.proximaAulaFutura?.topicos && tlItem.proximaAulaFutura.topicos.length > 0 && (
                                  <span className="text-[9px] bg-sky-500/15 text-sky-400 px-1 py-0.2 rounded border border-sky-500/25 shrink-0">
                                    {tlItem.proximaAulaFutura.topicos.length} tópicos
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 bg-[#0C0E12] rounded p-3.5 border border-[#1E293B] flex gap-2.5 text-[11px] text-[#94A3B8]" id="cycle-tip-box">
                <Sparkles size={16} className="text-[#C5A059] shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-[#C5A059] uppercase tracking-wider block mb-0.5">Regra de Ouro do Auditor</span>
                  <p className="font-normal leading-normal">As 17 disciplinas acima seguem as metas diárias do seu Cronograma Semanal. Clique em qualquer matéria para alternar o foco ou iniciar a próxima aula da fila.</p>
                </div>
              </div>
            </div>
          </div>

          {/* GABARITO EM TEMPO REAL MULTI-AULAS VISÍVEL DIRETAMENTE NA ABA CICLO (TOUCHSCREEN SMARTPHONE & MACBOOK) */}
          <div className="w-full bg-[#0F172A] border border-[#1E293B] rounded-xl p-4 md:p-6 shadow-lg space-y-4" id="inline-row-gabarito">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h4 className="text-sm font-display font-bold text-white flex items-center gap-2">
                  <CheckSquare size={16} className="text-[#C5A059]" />
                  Gabarito em Tempo Real Multi-Aulas (Sincronizado MacBook ↔ Smartphone)
                </h4>
                <p className="text-[11px] text-[#64748B]">
                  Toque nas questões certas ou erradas no Smartphone ou no MacBook — a marcação é espelhada instantaneamente sem interromper o cronômetro.
                </p>
              </div>
              
              <div className="flex flex-wrap gap-2 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={handleToggleLimiteQuestoes}
                  className="min-h-[34px] sm:min-h-0 bg-[#1E293B] hover:bg-[#2D3748] text-[#94A3B8] hover:text-[#C5A059] px-3 py-1.5 rounded-lg text-xs sm:text-[10px] font-bold font-mono border border-[#2D3748] transition-colors cursor-pointer touch-manipulation active:scale-95"
                >
                  Limite: {limiteQuestoes} Q
                </button>
                <button
                  type="button"
                  onClick={handleClearGabarito}
                  className="min-h-[34px] sm:min-h-0 bg-[#1E293B] hover:bg-[#2D3748] text-[#94A3B8] hover:text-rose-400 px-3 py-1.5 rounded-lg text-xs sm:text-[10px] font-bold font-mono border border-[#2D3748] transition-colors cursor-pointer touch-manipulation active:scale-95"
                  title="Limpar gabarito da aula ativa"
                >
                  Limpar Aula
                </button>
                {aulasFocoIds.length > 1 && (
                  <button
                    type="button"
                    onClick={handleClearTodosGabaritos}
                    className="min-h-[34px] sm:min-h-0 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 px-3 py-1.5 rounded-lg text-xs sm:text-[10px] font-bold font-mono border border-rose-500/30 transition-colors cursor-pointer touch-manipulation active:scale-95"
                    title="Limpar todas as aulas do bloco"
                  >
                    Limpar Todas
                  </button>
                )}
              </div>
            </div>

            {/* Seletor de Aulas Ativas no Bloco */}
            <div className="bg-[#0C0E12] p-3 rounded-lg border border-[#1E293B] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B]/50 pb-2">
                <span className="text-[10px] font-mono font-bold text-[#C5A059] uppercase tracking-wider flex items-center gap-1.5">
                  <span>Aulas no Bloco:</span>
                  <strong className="text-white">{aulasFocoIds.length}</strong>
                </span>

                {(() => {
                  const aulasNaoIncluidas = (materiaAtiva?.aulas || []).filter(a => !aulasFocoIds.includes(a.id));
                  if (aulasNaoIncluidas.length === 0) return null;
                  return (
                    <div className="flex items-center gap-1.5 min-w-0 max-w-full">
                      <select
                        defaultValue=""
                        aria-label="Incluir outra aula no bloco de foco"
                        onChange={(e) => {
                          if (e.target.value) {
                            handleAdicionarAulaAoFoco(e.target.value);
                            e.target.value = '';
                          }
                        }}
                        className="max-w-full min-h-[44px] sm:min-h-0 bg-[#1E293B] border border-[#2D3748] rounded px-2 py-1 text-base sm:text-[11px] text-[#E2E8F0] outline-none font-sans cursor-pointer focus:border-[#C5A059]"
                      >
                        <option value="" disabled>+ Incluir Outra Aula ao Foco...</option>
                        {aulasNaoIncluidas.map(a => (
                          <option key={a.id} value={a.id} className="bg-[#0F172A] text-white">
                            + Aula {a.numero.toString().padStart(2, '0')} - {a.titulo.replace(/^((?:Aula\s*\d+)\s*[-–:]\s*)+/i, '').trim() || a.titulo}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })()}
              </div>

              <div className="flex flex-wrap gap-2 pt-0.5">
                {aulasFocoIds.map((idAula) => {
                  const aulaObj = materiaAtiva?.aulas?.find(a => a.id === idAula);
                  const gab = gabaritoAulas[idAula] || {
                    acertos: idAula === aulaSelecionadaId ? acertosMarcados : [],
                    erros: idAula === aulaSelecionadaId ? errosMarcados : []
                  };
                  const totalQ = gab.acertos.length + gab.erros.length;
                  const isAtiva = idAula === aulaGabaritoAtivaId;

                  return (
                    <div
                      key={`inline-foco-tab-${idAula}`}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono transition-all ${
                        isAtiva
                          ? 'bg-[#1E293B] border-[#C5A059] shadow-md shadow-[#C5A059]/10'
                          : 'bg-[#0C0E12]/80 border-[#1E293B] hover:border-[#64748B]/50 hover:bg-[#1E293B]/40'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelecionarAulaAtiva(idAula)}
                        className="flex items-center gap-2 cursor-pointer text-left"
                      >
                        <span className={`w-2 h-2 rounded-full ${isAtiva ? 'bg-[#C5A059] animate-pulse' : 'bg-slate-600'}`} />
                        <span className={`font-bold ${isAtiva ? 'text-white' : 'text-slate-300'}`}>
                          Aula {aulaObj ? aulaObj.numero.toString().padStart(2, '0') : '??'}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#0C0E12] border border-[#1E293B]">
                          <strong className="text-emerald-400">+{gab.acertos.length}</strong> / <strong className="text-rose-400">-{gab.erros.length}</strong>
                          {totalQ > 0 && <span className="text-slate-400 ml-1">({totalQ}Q)</span>}
                        </span>
                      </button>

                      {aulasFocoIds.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoverAulaDoFoco(idAula);
                          }}
                          className="min-w-[28px] min-h-[28px] flex items-center justify-center text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 p-1 rounded transition-colors touch-manipulation active:scale-90"
                          title="Remover aula deste bloco"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {(() => {
                let somaQ = 0;
                let somaAc = 0;
                let somaErr = 0;
                aulasFocoIds.forEach(idAula => {
                  const gab = gabaritoAulas[idAula] || {
                    acertos: idAula === aulaSelecionadaId ? acertosMarcados : [],
                    erros: idAula === aulaSelecionadaId ? errosMarcados : []
                  };
                  somaAc += gab.acertos.length;
                  somaErr += gab.erros.length;
                  somaQ += gab.acertos.length + gab.erros.length;
                });
                const pctGeral = somaQ > 0 ? Math.round((somaAc / somaQ) * 100) : 0;
                const aulaAtivaObj = materiaAtiva?.aulas?.find(a => a.id === aulaGabaritoAtivaId);

                return (
                  <div className="flex flex-wrap items-center justify-between text-[11px] font-mono text-slate-400 pt-1 border-t border-[#1E293B]/40">
                    <span>
                      Preenchendo agora: <strong className="text-[#C5A059]">Aula {aulaAtivaObj?.numero.toString().padStart(2, '0')} - {(aulaAtivaObj?.titulo || '').replace(new RegExp(`^((?:Aula\\s*0?${aulaAtivaObj?.numero}|Aula\\s*\\d+)\\s*[-–:]\\s*)+`, 'i'), '').trim() || aulaAtivaObj?.titulo}</strong>
                    </span>
                    <span>
                      Total Geral da Sessão: <strong className="text-white">{somaQ} Q</strong> (<strong className="text-emerald-400">+{somaAc}</strong> / <strong className="text-rose-400">-{somaErr}</strong> {somaQ > 0 ? `· ${pctGeral}%` : ''})
                    </span>
                  </div>
                );
              })()}
            </div>

            {/* Registradoras Touchscreen de Acertos e Erros por Tópico da Aula Ativa (Requisito 3 / 3.1) */}
            {renderRegistradoraQuestoesPorTopico(false)}
          </div>
        </div>
      )}

      {/* RENDER SUB ABA 2: PAINEL ANALÍTICO COMPLETO DOS CICLOS */}
      {subAba === 'analytics' && (
        <div className="space-y-6 animate-editorial-node" id="analytics-mode-layout">
          
          {/* CARDS SUPERIORES DE MÉTRICA DE CICLAÇÃO */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4" id="analytics-overview-row">
            
            <div className="bg-[#0F172A] border border-[#1E293B] p-5 rounded hover:border-[#C5A059]/30 transition-all">
              <span className="text-[10px] font-mono font-bold text-[#94A3B8] uppercase tracking-widest block mb-1">Sessões Totais do Ciclo</span>
              <div className="flex items-baseline gap-2.5 mt-2">
                <p className="text-3xl font-bold font-display text-[#C5A059]">{historico.filter(isLogTcuLocal).length}</p>
                <span className="text-xs text-[#94A3B8] font-mono">blocos concluídos</span>
              </div>
              <p className="text-[11px] text-[#94A3B8] leading-relaxed mt-2 font-mono">
                Soma cumulativa de sessões em todas as 17 disciplinas.
              </p>
            </div>

            <div className="bg-[#0F172A] border border-[#1E293B] p-5 rounded hover:border-[#C5A059]/30 transition-all">
              <span className="text-[10px] font-mono font-bold text-[#94A3B8] uppercase tracking-widest block mb-1">Ciclo Cumulativo do Edital</span>
              <div className="flex items-baseline gap-2.5 mt-2">
                <p className="text-3xl font-bold font-display text-[#C5A059]">{vezesEditalCiclado}x</p>
                <span className="text-xs text-[#94A3B8] font-mono">ciclos completos</span>
              </div>
              <p className="text-[11px] text-[#94A3B8] leading-relaxed mt-2 font-mono">
                Número de vezes que todas as disciplinas foram totalmente cicladas.
              </p>
            </div>

            <div className="bg-[#0F172A] border border-[#1E293B] p-5 rounded hover:border-[#C5A059]/30 transition-all">
              <span className="text-[10px] font-mono font-bold text-[#94A3B8] uppercase tracking-widest block mb-1">Meta Regulatória TCU</span>
              <div className="flex items-baseline gap-2.5 mt-2">
                <p className="text-3xl font-bold font-display text-emerald-400">90% - 95%</p>
                <span className="text-xs text-[#94A3B8] font-mono">de acertos</span>
              </div>
              <p className="text-[11px] text-[#94A3B8] leading-relaxed mt-2 font-mono">
                Nível mínimo recomendado para disputar o topo da classificação (ajustável por disciplina).
              </p>
            </div>

          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6" id="analytics-master-grid">
            
            {/* LADO ESQUERDO: LISTA DE MATÉRIAS OUTLINE (CLICÁVEL PARA FILTRAR) */}
            <div className="lg:col-span-1 bg-[#0F172A] border border-[#1E293B] p-5 rounded flex flex-col justify-between" id="analytics-materia-picker">
              <div>
                <h4 className="text-sm font-display font-bold uppercase tracking-widest text-[#E2E8F0] pb-2.5 mb-3 border-b border-[#1E293B] flex items-center gap-1.5">
                  <Layers size={14} className="text-[#C5A059]" />
                  Ciclos por Disciplina
                </h4>
                <p className="text-xs text-[#94A3B8] mb-4 leading-relaxed">
                  Clique sobre qualquer matéria para inspecionar seus ciclos individuais e taxas de assertividade nas questões.
                </p>

                <div className="space-y-1.5 max-h-[580px] overflow-y-auto pr-1" id="materia-picker-list">
                  {materias.map(m => {
                    const logsM = historico.filter(x => isLogTcuLocal(x) && casarMateriaLog(m, x.materiaId));
                    const ciclosCount = calcularCiclosMateriaCanonico(m, logsM);
                    const isSelected = m.id === materiaAnaliticaId;
                    const tlM = obterLinhaDoTempoAulas(m, historico);
                    const minDiaM = infoPlanejamentoHoje.temposDiarios[m.id] || 90;

                    return (
                      <div
                        key={m.id}
                        onClick={() => setMateriaAnaliticaId(m.id)}
                        className={`p-2.5 rounded flex flex-col gap-1.5 cursor-pointer border transition-all ${isSelected ? 'bg-[#1E293B] border-[#C5A059] text-white shadow-md' : 'bg-[#0F172A] border-[#1E293B] hover:bg-[#1E293B]/45 text-slate-300'}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: m.cor }} />
                            <span className="text-[11px] font-mono font-semibold text-slate-400 shrink-0">[{m.sigla}]</span>
                            <span className="text-xs font-bold truncate">{m.nome}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-mono text-[10px] text-slate-400 bg-[#0C0E12] px-1.5 py-0.5 rounded border border-[#1E293B]">
                              {minDiaM}m/dia
                            </span>
                            <span className="font-mono text-[10px] font-bold bg-[#0C0E12] px-2 py-0.5 rounded text-[#C5A059]" title={`${ciclosCount} ciclos completados nesta matéria`}>
                              {ciclosCount}x
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono text-slate-400 pl-4">
                          <span>
                            Estudadas: <strong className="text-emerald-400">{tlM.totalEstudadas}/{tlM.totalAulas}</strong>
                          </span>
                          <span className="truncate">
                            Atual: <strong className="text-[#C5A059]">{tlM.aulaAtual ? `Aula ${tlM.aulaAtual.numero.toString().padStart(2, '0')}` : 'Concl.'}</strong>
                            {tlM.proximaAulaFutura && (
                              <span className="text-sky-400"> → Aula {tlM.proximaAulaFutura.numero.toString().padStart(2, '0')}</span>
                            )}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* LADO DIREITO: DETALHAMENTO & TABELA DOS CICLOS DA DISCIPLINA SELECIONADA */}
            <div className="lg:col-span-2 bg-[#0F172A] border border-[#1E293B] p-3.5 sm:p-6 min-w-0 rounded space-y-6" id="analytics-materia-detail">
              
              {/* CABEÇALHO DO DETALHAMENTO */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-[#1E293B]">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-black text-white" style={{ backgroundColor: materiaAnaliticaObjeto.cor }}>
                      {materiaAnaliticaObjeto.sigla}
                    </span>
                    <h3 className="text-lg font-display font-semibold text-white">{materiaAnaliticaObjeto.nome}</h3>
                  </div>
                  <p className="text-xs text-[#94A3B8]">
                    Cronograma de aulas estudadas anteriormente, meta atual e sequência de próximas aulas futuras
                  </p>
                </div>

                <div className="bg-[#0C0E12] border border-[#1E293B] p-2 rounded w-full grid grid-cols-3 sm:flex gap-2 sm:gap-4 shrink-0 sm:w-auto text-xs font-mono">
                  <div className="text-center">
                    <span className="text-[9px] text-[#64748B] block">META HOJE (/CRONOGRAMA)</span>
                    <span className="text-[#C5A059] font-bold">{infoPlanejamentoHoje.temposDiarios[materiaAnaliticaObjeto.id] || 90} min</span>
                  </div>
                  <div className="hidden sm:block border-r border-[#1E293B]/60" />
                  <div className="text-center">
                    <span className="text-[9px] text-[#64748B] block">META BANCA</span>
                    <span className="text-white font-bold">{obterMetaMateria(materiaAnaliticaObjeto)}% acertos</span>
                  </div>
                  <div className="hidden sm:block border-r border-[#1E293B]/60" />
                  <div className="text-center">
                    <span className="text-[9px] text-[#64748B] block">CONTAGEM CICLOS</span>
                    <span className="text-[#C5A059] font-bold">{ciclosMateria} ciclos</span>
                  </div>
                </div>
              </div>

              {/* CRONOGRAMA COMPLETO DE AULAS DA DISCIPLINA (SEMPRE VISÍVEL MESMO COM 0 CICLOS) */}
              {(() => {
                const tlAnalitica = obterLinhaDoTempoAulas(materiaAnaliticaObjeto, historico);
                const totalAulas = tlAnalitica.totalAulas;
                const aulasEstudadasCount = tlAnalitica.totalEstudadas;
                const aulasConcluidasCount = tlAnalitica.totalConcluidas;
                const pctCobertura = totalAulas > 0 ? Math.round((aulasEstudadasCount / totalAulas) * 100) : 0;
                const totalPaginasLidas = materiaAnaliticaObjeto.aulas.reduce((acc, a) => acc + (a.paginasLidas || 0), 0);
                const totalPaginas = materiaAnaliticaObjeto.aulas.reduce((acc, a) => acc + (a.paginasTotais || 0), 0);
                const metaMinDia = infoPlanejamentoHoje.temposDiarios[materiaAnaliticaObjeto.id] || 90;

                return (
                  <div className="space-y-5" id="materia-lesson-schedule-timeline">
                    {/* Barra de Cobertura Geral: Aulas + Tópicos da Disciplina (Requisito 1) */}
                    <div className="bg-[#0C0E12] border border-[#1E293B] p-4 rounded space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                        <span className="text-[#94A3B8] font-bold flex items-center gap-1.5">
                          <Layers size={13} className="text-[#C5A059]" /> Progresso de Aulas na Disciplina
                        </span>
                        <span className="text-white font-bold">
                          {aulasEstudadasCount}/{totalAulas} aulas iniciadas/estudadas ({pctCobertura}%) · <span className="text-emerald-400">{aulasConcluidasCount} concluídas</span>
                        </span>
                      </div>
                      <div className="w-full bg-[#1E293B] rounded-full h-2 overflow-hidden">
                        <div 
                          className="bg-gradient-to-r from-[#C5A059] to-emerald-400 h-2 rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(100, Math.max(aulasEstudadasCount > 0 ? 4 : 0, pctCobertura))}%` }}
                        />
                      </div>

                      {tlAnalitica.totalTopicos > 0 && (
                        <div className="pt-2 border-t border-[#1E293B]/70 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                            <span className="text-[#94A3B8] font-bold flex items-center gap-1.5">
                              <CheckCircle2 size={13} className="text-emerald-400" /> Progresso de Tópicos na Disciplina
                            </span>
                            <span className="text-white font-bold">
                              {tlAnalitica.topicosConcluidos}/{tlAnalitica.totalTopicos} tópicos concluídos ({tlAnalitica.percentualTopicos}%) · <span className="text-[#C5A059]">faltam {tlAnalitica.topicosRestantes} tópicos</span>
                            </span>
                          </div>
                          <div className="w-full bg-[#1E293B] rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-gradient-to-r from-emerald-500 to-[#C5A059] h-1.5 rounded-full transition-all duration-500"
                              style={{ width: `${Math.min(100, Math.max(tlAnalitica.topicosConcluidos > 0 ? 4 : 0, tlAnalitica.percentualTopicos))}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {totalPaginas > 0 && (
                        <div className="flex items-center justify-between text-[11px] font-mono text-[#64748B] pt-0.5">
                          <span>Páginas Lidas no Material PDF:</span>
                          <span className="text-slate-300 font-bold">
                            {totalPaginasLidas} / {totalPaginas} págs ({Math.round((totalPaginasLidas / totalPaginas) * 100)}%)
                          </span>
                        </div>
                      )}
                    </div>

                    {/* 1. AULAS ESTUDADAS ANTERIORMENTE */}
                    <div className="bg-[#0C0E12] border border-[#1E293B] rounded p-4 space-y-3" id="previously-studied-lessons-section">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-2.5">
                        <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-2">
                          <CheckCircle2 size={14} /> 1. Aulas Estudadas Anteriormente ({tlAnalitica.aulasEstudadas.length})
                        </h4>
                        <span className="text-[10px] font-mono text-slate-400">
                          Histórico consolidado de aulas concluídas ou em andamento
                        </span>
                      </div>

                      {tlAnalitica.aulasEstudadas.length === 0 ? (
                        <div className="bg-[#0F172A] border border-[#1E293B]/80 rounded p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                          <div className="space-y-0.5">
                            <p className="text-xs font-semibold text-slate-300">
                              Nenhuma aula foi estudada anteriormente nesta disciplina ({logsMateriaAnalitica.length} sessões registradas).
                            </p>
                            <p className="text-[11px] text-slate-400">
                              O seu cronograma nesta matéria começa pela <strong className="text-[#C5A059]">Aula {tlAnalitica.aulaAtual?.numero.toString().padStart(2, '0') || '00'}</strong> destacada abaixo.
                            </p>
                          </div>
                          {tlAnalitica.aulaAtual && (
                            <button
                              type="button"
                              onClick={() => handleIniciarFocoMateriaAula(materiaAnaliticaObjeto.id, tlAnalitica.aulaAtual?.id)}
                              className="px-3 py-1.5 rounded bg-[#C5A059] hover:bg-[#d6b26a] text-black font-mono font-bold text-[10px] uppercase tracking-wider shrink-0 cursor-pointer transition-all"
                            >
                              Iniciar 1ª Aula Agora →
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                          {tlAnalitica.aulasEstudadas.map(resumo => (
                            <div
                              key={resumo.aula.id}
                              className="bg-[#0F172A] border border-emerald-500/25 rounded p-3 flex flex-col gap-2"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                <div className="space-y-1 min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-mono text-[10px] font-bold">
                                      Aula {resumo.aula.numero.toString().padStart(2, '0')}
                                    </span>
                                    <span className="text-xs font-bold text-white truncate">{resumo.aula.titulo}</span>
                                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#1E293B] text-slate-300">
                                      {resumo.aula.status}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono text-slate-400">
                                    <span>Sessões: <strong className="text-white">{resumo.logsCount}x</strong></span>
                                    <span>Tempo: <strong className="text-sky-300">{resumo.minutosTotais} min</strong></span>
                                    <span>
                                      Questões: <strong className="text-white">{resumo.questoesResolvidas}</strong> (<span className="text-emerald-400">+{resumo.questoesAcertadas}</span> / <span className="text-rose-400">-{resumo.questoesErradas}</span>
                                      {resumo.aproveitamento !== null ? ` · ${resumo.aproveitamento}%` : ''})
                                    </span>
                                    {resumo.ultimaData && (
                                      <span>Último estudo: <strong className="text-slate-200">{new Date(resumo.ultimaData).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</strong></span>
                                    )}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleIniciarFocoMateriaAula(materiaAnaliticaObjeto.id, resumo.aula.id)}
                                  className="px-2.5 py-1 rounded bg-[#1E293B] hover:bg-[#2D3748] text-[#C5A059] border border-[#C5A059]/30 font-mono text-[10px] font-bold uppercase tracking-wider shrink-0 cursor-pointer transition-all self-start sm:self-auto"
                                >
                                  Revisar no Timer
                                </button>
                              </div>

                              <TopicosAulaVisualizador
                                aula={resumo.aula}
                                materiaId={materiaAnaliticaObjeto.id}
                                variante="timeline"
                                permitirConclusao={false}
                                onEditarTopicos={() => setAulaParaEditarTopicos({ materia: materiaAnaliticaObjeto, aula: resumo.aula })}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 2. AULA ATUAL / PRÓXIMA META DO CRONOGRAMA */}
                    {tlAnalitica.aulaAtual && (
                      <div className="bg-[#0C0E12] border-2 border-[#C5A059]/60 rounded p-4 space-y-3 shadow-md" id="current-target-lesson-section">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-2.5">
                          <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-[#C5A059] flex items-center gap-2">
                            <BookOpenCheck size={15} /> 2. Aula Atual / Próxima Meta do Cronograma
                          </h4>
                          <span className="px-2 py-0.5 rounded bg-[#C5A059]/20 text-[#C5A059] border border-[#C5A059]/40 font-mono text-[10px] font-bold">
                            Meta Hoje: {metaMinDia} min ({infoPlanejamentoHoje.diaNome})
                          </span>
                        </div>

                        <div className="bg-[#0F172A] border border-[#1E293B] rounded p-3.5 flex flex-col gap-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-1.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-[#C5A059] text-black font-mono text-[11px] font-black">
                                  AULA {tlAnalitica.aulaAtual.numero.toString().padStart(2, '0')}
                                </span>
                                <h5 className="text-sm font-bold text-white">{tlAnalitica.aulaAtual.titulo}</h5>
                              </div>
                              <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono text-slate-400 pt-0.5">
                                <span>Status: <strong className="text-[#C5A059]">{tlAnalitica.aulaAtual.status}</strong></span>
                                {tlAnalitica.aulaAtual.paginasTotais ? (
                                  <span>PDF: <strong className="text-white">{tlAnalitica.aulaAtual.paginasLidas || 0}/{tlAnalitica.aulaAtual.paginasTotais} págs</strong></span>
                                ) : null}
                                {tlAnalitica.aulaAtualResumo && tlAnalitica.aulaAtualResumo.minutosTotais > 0 && (
                                  <span>Já estudado nesta aula: <strong className="text-sky-300">{tlAnalitica.aulaAtualResumo.minutosTotais} min</strong></span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleIniciarFocoMateriaAula(materiaAnaliticaObjeto.id, tlAnalitica.aulaAtual?.id)}
                              className="px-4 py-2.5 rounded-lg bg-[#C5A059] hover:bg-[#d6b26a] text-black font-mono font-extrabold text-xs uppercase tracking-wider shrink-0 cursor-pointer transition-all shadow-md flex items-center gap-1.5"
                            >
                              <Play size={13} fill="currentColor" /> Estudar Esta Aula
                            </button>
                          </div>

                          <TopicosAulaVisualizador
                            aula={tlAnalitica.aulaAtual}
                            materiaId={materiaAnaliticaObjeto.id}
                            variante="timeline"
                            destaqueDourado={true}
                            permitirConclusao={true}
                            onToggleTopico={(topicoId) => handleToggleTopicoAula(materiaAnaliticaObjeto.id, tlAnalitica.aulaAtual!, topicoId)}
                            onEditarTopicos={() => setAulaParaEditarTopicos({ materia: materiaAnaliticaObjeto, aula: tlAnalitica.aulaAtual! })}
                          />
                        </div>
                      </div>
                    )}

                    {/* 3. PRÓXIMAS AULAS FUTURAS NA SEQUÊNCIA DO EDITAL */}
                    <div className="bg-[#0C0E12] border border-[#1E293B] rounded p-4 space-y-3" id="future-lessons-queue-section">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-2.5">
                        <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-sky-400 flex items-center gap-2">
                          <Calendar size={14} /> 3. Próximas Aulas Futuras na Sequência ({tlAnalitica.aulasFuturas.length} restantes)
                        </h4>
                        <span className="text-[10px] font-mono text-slate-400">
                          Fila sequencial do edital após a conclusão da Aula {tlAnalitica.aulaAtual?.numero.toString().padStart(2, '0') || '00'}
                        </span>
                      </div>

                      {tlAnalitica.aulasFuturas.length === 0 ? (
                        <p className="text-xs text-slate-400 italic py-2">
                          Não há outras aulas futuras pendentes após a aula atual nesta disciplina.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[300px] overflow-y-auto pr-1">
                          {tlAnalitica.aulasFuturas.map((aulaFut, idxFut) => (
                            <div
                              key={aulaFut.id}
                              className="bg-[#0F172A] border border-[#1E293B] hover:border-sky-500/40 rounded p-2.5 flex flex-col justify-between gap-2 transition-all"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0 space-y-0.5 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/25 shrink-0">
                                      +{idxFut + 1}ª · Aula {aulaFut.numero.toString().padStart(2, '0')}
                                    </span>
                                    <span className="text-xs font-semibold text-slate-200 truncate" title={aulaFut.titulo}>
                                      {aulaFut.titulo}
                                    </span>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleIniciarFocoMateriaAula(materiaAnaliticaObjeto.id, aulaFut.id)}
                                  className="px-2 py-1 rounded bg-[#1E293B] hover:bg-[#2D3748] text-slate-300 hover:text-[#C5A059] font-mono text-[10px] shrink-0 cursor-pointer transition-colors"
                                  title="Antecipar o estudo desta aula no Cronômetro"
                                >
                                  Focar →
                                </button>
                              </div>

                              <TopicosAulaVisualizador
                                aula={aulaFut}
                                materiaId={materiaAnaliticaObjeto.id}
                                variante="compacta"
                                permitirConclusao={false}
                                onEditarTopicos={() => setAulaParaEditarTopicos({ materia: materiaAnaliticaObjeto, aula: aulaFut })}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {logsMateriaAnalitica.length === 0 ? (
                <div className="p-4 bg-[#0C0E12] border border-[#1E293B] rounded text-center text-slate-400 text-xs font-mono" id="no-cycle-logs-state">
                  As tabelas de evolução de ciclos fechados e logs de sessões aparecerão abaixo assim que você registrar a primeira sessão de estudos nesta disciplina.
                </div>
              ) : (
                <div className="space-y-6" id="materia-cycle-logs-present">
                  {/* Ciclos de Estudo por Aula */}
                  <div className="bg-[#0C0E12] border border-[#1E293B] p-4 rounded">
                    <h5 className="text-[10px] font-mono font-bold text-[#64748B] mb-3 uppercase tracking-wide">Aproveitamento e Foco por Aula:</h5>
                    <div className="flex flex-wrap gap-1.5 max-h-[140px] overflow-y-auto pr-1 custom-scrollbar">
                      {materiaAnaliticaObjeto.aulas.map(aula => {
                        const recAula = obterMetricasReconciliadasAula(aula, logsMateriaAnalitica);
                        const contagemAula = recAula.sessoesCount;
                        const qResolv = recAula.questoesResolvidas;
                        const qPct = recAula.taxaAcerto;
                        const target = obterMetaMateria(materiaAnaliticaObjeto);
                        const isConcluida = aula.status === StatusAula.Concluido;
                        const temPaginas = aula.paginasTotais && aula.paginasTotais > 0;
                        const progressoLeitura = isConcluida 
                          ? '100%' 
                          : (aula.progressoPercentual !== undefined ? `${aula.progressoPercentual}%` : (temPaginas && aula.paginasLidas ? `${Math.round((aula.paginasLidas / (aula.paginasTotais || 1)) * 100)}%` : null));

                        let performanceStyle = 'bg-[#1E293B]/20 border-[#1E293B] text-[#64748B]';
                        if (isConcluida) {
                          performanceStyle = 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 font-bold';
                        } else if (qResolv > 0) {
                          if (qPct >= target) {
                            performanceStyle = 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 font-bold';
                          } else if (qPct >= 80) {
                            performanceStyle = 'bg-[#C5A059]/10 border-[#C5A059]/30 text-[#C5A059] font-bold';
                          } else {
                            performanceStyle = 'bg-rose-500/10 border-rose-500/30 text-rose-400 font-bold';
                          }
                        } else if (contagemAula > 0 || progressoLeitura) {
                          performanceStyle = 'bg-[#1E293B]/40 border-[#2D3748] text-slate-300';
                        }

                        return (
                          <div 
                            key={aula.id} 
                            className={`text-[11px] font-mono px-2.5 py-1 rounded border flex items-center gap-1.5 transition-all ${performanceStyle}`}
                            title={`${aula.titulo}: ${contagemAula}x estudada | ${qResolv} Q (${qPct}% acertos)${temPaginas ? ` | Pág. ${aula.paginasLidas || 0}/${aula.paginasTotais}` : ''}`}
                          >
                            <span className="font-bold">A{aula.numero.toString().padStart(2, '0')}</span>
                            <span className="w-1 h-1 rounded-full bg-slate-700" />
                            <span className="font-semibold">
                              {qResolv > 0 
                                ? `${qPct}% (${qResolv}Q)` 
                                : (progressoLeitura ? `${progressoLeitura} lido` : `${contagemAula}x`)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* TABELA DE SESSÕES CONVENIADAS POR NÚMERO DE CICLO */}
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-xs font-sans text-[#E2E8F0]">
                      <thead>
                        <tr className="border-b border-[#1E293B] text-[#64748B] text-[10px] uppercase font-mono tracking-widest text-left">
                          <th className="py-3 px-2 text-center">Nº Ciclo</th>
                          <th className="py-3 px-2">Data</th>
                          <th className="py-3 px-2 text-center">Tempo (min)</th>
                          <th className="py-3 px-2">Tipo</th>
                          <th className="py-3 px-2 text-center">Questões (Resol / Acer / Err)</th>
                          <th className="py-3 px-2 text-right">Aproveitamento</th>
                          <th className="py-3 px-2 text-center">Status Ciclo</th>
                          <th className="py-3 px-2 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E293B]/50">
                        {logsMateriaAnalitica.map((log, index) => {
                          const cycleNum = index + 1;
                          const hasQuestions = log.questoesResolvidas > 0;
                          const accPerc = hasQuestions ? Math.round((log.questoesAcertadas / log.questoesResolvidas) * 100) : 0;
                          const target = obterMetaMateria(materiaAnaliticaObjeto);
                          const isSuccess = accPerc >= target;
                          const isEditando = logEmEdicaoCicloId === log.id;

                          if (isEditando) {
                            return (
                              <tr key={log.id} className="bg-[#1E293B]/60 border-l-2 border-[#C5A059]">
                                <td className="py-3 px-2 text-center font-mono font-black text-white">
                                  <span className="bg-[#1E293B] border border-[#2D3748] px-2 py-0.5 rounded text-[10px] text-[#C5A059]">
                                    Ciclo {cycleNum}
                                  </span>
                                </td>
                                <td className="py-3 px-2 font-mono text-slate-300">
                                  {new Date(log.data).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
                                </td>
                                <td className="py-3 px-2 text-center">
                                  <input 
                                    type="number"
                                    min="1"
                                    value={editCicloDuracaoMin}
                                    onChange={(e) => setEditCicloDuracaoMin(parseInt(e.target.value) || 0)}
                                    className="w-16 bg-[#0C0E12] border border-[#2D3748] rounded p-1 text-center text-xs text-white outline-none focus:border-[#C5A059] font-mono"
                                  />m
                                </td>
                                <td className="py-3 px-2 font-medium">
                                  <span className="text-[10px] bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded font-mono">
                                    {log.tipo}
                                  </span>
                                </td>
                                <td className="py-3 px-2 text-center">
                                  <div className="flex items-center gap-1.5 justify-center">
                                    <input 
                                      type="number"
                                      min="0"
                                      title="Acertos"
                                      value={editCicloAcertos}
                                      onChange={(e) => {
                                        const ac = parseInt(e.target.value) || 0;
                                        setEditCicloAcertos(ac);
                                        setEditCicloResolv(ac + editCicloErros);
                                      }}
                                      className="w-12 bg-[#0C0E12] border border-[#2D3748] rounded p-1 text-center text-xs text-emerald-400 font-bold outline-none focus:border-[#C5A059] font-mono"
                                    />
                                    <span className="text-slate-500">/</span>
                                    <input 
                                      type="number"
                                      min="0"
                                      title="Erros"
                                      value={editCicloErros}
                                      onChange={(e) => {
                                        const er = parseInt(e.target.value) || 0;
                                        setEditCicloErros(er);
                                        setEditCicloResolv(editCicloAcertos + er);
                                      }}
                                      className="w-12 bg-[#0C0E12] border border-[#2D3748] rounded p-1 text-center text-xs text-rose-400 font-bold outline-none focus:border-[#C5A059] font-mono"
                                    />
                                    <span className="text-[10px] text-slate-400 font-mono">({editCicloResolv}Q)</span>
                                  </div>
                                </td>
                                <td className="py-3 px-2 text-right font-mono font-bold text-[13px] text-[#C5A059]">
                                  {editCicloResolv > 0 ? `${Math.round((editCicloAcertos / editCicloResolv) * 100)}%` : '-'}
                                </td>
                                <td className="py-3 px-2 text-center">
                                  <input 
                                    type="text"
                                    value={editCicloComentarios}
                                    onChange={(e) => setEditCicloComentarios(e.target.value)}
                                    placeholder="Obs..."
                                    className="w-24 bg-[#0C0E12] border border-[#2D3748] rounded p-1 text-[11px] text-slate-200 outline-none focus:border-[#C5A059]"
                                  />
                                </td>
                                <td className="py-3 px-2 text-right whitespace-nowrap">
                                  <div className="flex items-center justify-end gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onEditarLog?.(log.id, {
                                          duracaoMinutos: Math.max(1, editCicloDuracaoMin),
                                          questoesResolvidas: editCicloResolv,
                                          questoesAcertadas: editCicloAcertos,
                                          questoesErradas: editCicloErros,
                                          comentarios: editCicloComentarios
                                        });
                                        setLogEmEdicaoCicloId(null);
                                      }}
                                      className="p-1.5 bg-emerald-500/20 hover:bg-emerald-500/40 border border-emerald-500/40 text-emerald-400 rounded transition-colors"
                                      title="Salvar Alterações"
                                    >
                                      <Check size={12} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setLogEmEdicaoCicloId(null)}
                                      className="p-1.5 bg-[#1E293B] hover:bg-[#2D3748] text-slate-400 rounded transition-colors"
                                      title="Cancelar"
                                    >
                                      <X size={12} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          }

                          return (
                            <tr key={log.id} className="hover:bg-[#1E293B]/20 transition-colors">
                              {/* Ciclo Number */}
                              <td className="py-3 px-2 text-center font-mono font-black text-white">
                                <span className="bg-[#1E293B] border border-[#2D3748] px-2 py-0.5 rounded text-[10px] text-[#C5A059]">
                                  Ciclo {cycleNum}
                                </span>
                              </td>
                              
                              {/* Data de Execução */}
                              <td className="py-3 px-2 font-mono text-slate-400">
                                {new Date(log.data).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
                              </td>

                              {/* Duração em Minutos */}
                              <td className="py-3 px-2 text-center font-mono">
                                {log.duracaoMinutos}m
                              </td>

                              {/* Tipo de Sessão */}
                              <td className="py-3 px-2 font-medium">
                                <span className="text-[10px] bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded font-mono">
                                  {log.tipo}
                                </span>
                              </td>

                              {/* Estatísticas Numéricas de Questões */}
                              <td className="py-3 px-2 text-center font-mono text-[11px]">
                                {hasQuestions ? (
                                  <span className="text-slate-400">
                                    {log.questoesResolvidas} total / <strong className="text-emerald-400">+{log.questoesAcertadas}</strong> / <strong className="text-rose-400">-{log.questoesErradas}</strong>
                                  </span>
                                ) : (
                                  <span className="text-[#64748B] italic">Sem exercícios</span>
                                )}
                              </td>

                              {/* Índice em Porcentagem */}
                              <td className="py-3 px-2 text-right font-mono font-bold text-[13px] text-[#C5A059]">
                                {hasQuestions ? `${accPerc}%` : '-'}
                              </td>

                              {/* Estado Conforme Target de Acertos */}
                              <td className="py-3 px-2">
                                <div className="flex justify-center">
                                  {!hasQuestions ? (
                                    <span className="text-[9px] font-mono uppercase bg-[#1E293B] text-slate-500 px-2 py-0.5 rounded border border-slate-800">
                                      Leitura
                                    </span>
                                  ) : isSuccess ? (
                                    <span className="text-[9px] font-mono uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded font-bold">
                                      Meta Atingida
                                    </span>
                                  ) : (
                                    <span className="text-[9px] font-mono uppercase bg-amber-500/10 text-amber-500 border border-amber-500/20 px-2 py-0.5 rounded font-bold">
                                      Revisar Estudo
                                    </span>
                                  )}
                                </div>
                              </td>

                              {/* Ações: Editar e Excluir */}
                              <td className="py-3 px-2 text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setLogEmEdicaoCicloId(log.id);
                                      setEditCicloDuracaoMin(log.duracaoMinutos || 0);
                                      setEditCicloAcertos(log.questoesAcertadas || 0);
                                      setEditCicloErros(log.questoesErradas || 0);
                                      setEditCicloResolv(log.questoesResolvidas || 0);
                                      setEditCicloComentarios(log.comentarios || '');
                                    }}
                                    className="p-1.5 bg-[#1E293B] hover:bg-[#2D3748] text-slate-300 hover:text-[#C5A059] rounded border border-[#2D3748] transition-colors"
                                    title="Editar questões ou minutos desta sessão"
                                  >
                                    <Edit2 size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmDialog({
                                        title: 'Excluir registro do histórico?',
                                        message: `Deseja realmente excluir este histórico do Ciclo ${cycleNum} (${log.duracaoMinutos} min)? As métricas da aula e disciplina serão recalculadas.`,
                                        confirmLabel: 'Excluir Registro',
                                        tone: 'danger',
                                        onConfirm: () => onExcluirLog?.(log.id),
                                      });
                                    }}
                                    className="p-1.5 bg-rose-950/30 hover:bg-rose-900/60 text-rose-400 rounded border border-rose-900/50 transition-colors"
                                    aria-label="Excluir este histórico"
                                    title="Excluir este histórico"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* MINI GRÁFICO DE APRENDIZADO LINEAR ENTRE CICLOS / SESSÕES (ACH-F7-07: scroll horizontal seguro para 31+ sessões) */}
                  <div className="bg-[#0C0E12] border border-[#1E293B] p-5 rounded space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h5 className="text-xs font-display font-medium text-white flex items-center gap-1.5">
                        <LineChart size={14} className="text-[#C5A059]" /> Evolução Percentual Intercíclica
                      </h5>
                      <span className="text-[10px] font-mono text-[#94A3B8]">
                        {logsMateriaAnalitica.length} sessões registradas
                      </span>
                    </div>
                    
                    <div className="overflow-x-auto pb-2 custom-scrollbar">
                      <div className="flex items-end justify-between min-w-max h-28 pt-6 border-b border-[#1E293B] px-3 gap-1.5 font-mono select-none" id="mini-linear-bar-chart">
                        {logsMateriaAnalitica.map((log, index) => {
                          const hasQuestions = log.questoesResolvidas > 0;
                          const accPerc = hasQuestions ? Math.round((log.questoesAcertadas / log.questoesResolvidas) * 100) : 0;
                          const cycleNum = index + 1;

                          return (
                            <div key={log.id} className="flex flex-col items-center flex-1 min-w-[28px] shrink-0 group relative">
                              {/* Gráfico Bar Tooltip */}
                              <span className="absolute -top-6 text-[10px] bg-slate-900 border border-slate-700 text-[#C5A059] font-bold px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10">
                                {hasQuestions ? `S${cycleNum}: ${accPerc}%` : 'Sem Q.'}
                              </span>
                              
                              {/* Altura da Barra */}
                              <div 
                                className="w-5 bg-[#C5A059]/40 hover:bg-[#C5A059]/80 rounded-t transition-all cursor-pointer"
                                style={{ height: `${hasQuestions ? Math.max(8, Math.round(accPerc * 0.72)) : 6}px` }}
                                title={`Sessão #${cycleNum}: ${hasQuestions ? `${accPerc}% (${log.questoesAcertadas}/${log.questoesResolvidas} Q)` : 'Sem questões'}`}
                              />
                              
                              {/* Rótulo da Barra */}
                              <span className="text-[9px] text-[#64748B] mt-1.5 whitespace-nowrap">
                                {logsMateriaAnalitica.length > 14 ? `S${cycleNum}` : `Sessão ${cycleNum}`}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <p className="text-[10px] text-[#64748B] text-center italic leading-normal">
                      Passe o mouse por cima das barras verticais para visualizar o índice de cada ciclo sequenciado deste assunto Estratégia TCU. Use essa tendência analítica para verificar se o seu aproveitamento de véspera está aumentando ou diminuindo!
                    </p>
                  </div>

                </div>
              )}

            </div>

          </div>

        </div>
      )}

      {/* 3. MODAL / FORM MULTI-AULAS PARA LOGAR SESSÃO DE ESTUDOS */}
      {mostrarFormLog && (
        <div
          className="fixed inset-0 bg-[#0C0E12]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6 z-[60] animate-fade-in overflow-y-auto"
          id="study-session-log-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="study-session-log-modal-title"
        >
          <div className="bg-[#0F172A] border-t sm:border border-[#1E293B] rounded-t-2xl sm:rounded-lg w-full max-w-2xl p-4 sm:p-5 md:p-6 shadow-2xl relative my-0 sm:my-auto max-h-[92dvh] sm:max-h-[90dvh] flex flex-col safe-area-bottom">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[#1E293B] mb-4">
              <div>
                <h3 id="study-session-log-modal-title" className="text-base md:text-lg font-display font-medium text-white flex items-center gap-2">
                  <ListPlus size={20} className="text-[#C5A059]" />
                  Salvar Registro de Estudo
                </h3>
                <p className="text-xs text-[#94A3B8] font-sans mt-0.5">
                  Matéria Ativa: <strong className="text-white">{materiaAtiva?.nome}</strong> ({materiaAtiva?.sigla})
                </p>
              </div>
              <button 
                type="button" 
                onClick={() => setMostrarFormLog(false)}
                className="text-[#64748B] hover:text-white p-1 rounded transition-colors"
                title="Fechar"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitSessao} className="space-y-4 overflow-y-auto pr-1 flex-1 custom-scrollbar">
              
              {/* LISTA DE CARDS DE AULAS ESTUDADAS */}
              <div className="space-y-4">
                {sessaoAulas.map((item, index) => {
                  const aulaObj = (materiaAtiva?.aulas || []).find(a => a.id === item.aulaId);
                  const progressoCalculado = item.concluida 
                    ? 100 
                    : (item.paginasTotais && item.paginasTotais > 0 && item.paginaParou !== undefined 
                        ? Math.min(100, Math.round((item.paginaParou / item.paginasTotais) * 100)) 
                        : null);

                  return (
                    <div 
                      key={item.id} 
                      className="bg-[#0C0E12] border border-[#1E293B] hover:border-[#C5A059]/40 rounded-lg p-4 space-y-3.5 transition-all relative"
                    >
                      {/* Card Header com número e botão remover */}
                      <div className="flex items-center justify-between pb-2 border-b border-[#1E293B]/60">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-[#C5A059]/20 text-[#C5A059] border border-[#C5A059]/30 flex items-center justify-center text-[10px] font-mono font-bold">
                            {index + 1}
                          </span>
                          <span className="text-xs font-mono font-bold text-white uppercase tracking-wider">
                            Aula Estudada #{index + 1}
                          </span>
                        </div>
                        {sessaoAulas.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoverAulaItem(item.id)}
                            className="text-rose-400/70 hover:text-rose-400 p-1 rounded hover:bg-rose-500/10 transition-colors text-xs flex items-center gap-1"
                            title="Remover esta aula da sessão"
                          >
                            <Trash2 size={13} />
                            <span className="text-[10px] font-mono">Remover</span>
                          </button>
                        )}
                      </div>

                      {/* Dropdown de Aula e Tipo de Estudo */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="text-[10px] font-mono font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                            Tópico / Aula do Estratégia
                          </label>
                          <select
                            value={item.aulaId}
                            onChange={(e) => handleAtualizarAulaItem(item.id, { aulaId: e.target.value })}
                            className="w-full bg-[#1E293B] border border-[#2D3748] rounded p-2 text-base sm:text-xs text-[#E2E8F0] outline-none focus:border-[#C5A059] font-sans"
                            required
                          >
                            {(materiaAtiva?.aulas || []).map(a => (
                              <option key={a.id} value={a.id} className="bg-[#0F172A] text-[#E2E8F0]">
                                Aula {a.numero.toString().padStart(2, '0')} - {a.titulo} ({a.status})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-[10px] font-mono font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                            Tipo de Estudo
                          </label>
                          <select
                            value={item.tipo}
                            onChange={(e: any) => handleAtualizarAulaItem(item.id, { tipo: e.target.value })}
                            className="w-full bg-[#1E293B] border border-[#2D3748] rounded p-2 text-base sm:text-xs text-[#E2E8F0] outline-none focus:border-[#C5A059] font-sans"
                          >
                            <option value="Teoria (PDF)" className="bg-[#0F172A]">Teoria (PDF)</option>
                            <option value="Vídeo" className="bg-[#0F172A]">Vídeoaula</option>
                            <option value="Questões" className="bg-[#0F172A]">Questões</option>
                            <option value="Revisão" className="bg-[#0F172A]">Revisão</option>
                            <option value="Flashcards" className="bg-[#0F172A]">Flashcards</option>
                          </select>
                        </div>
                      </div>

                      {/* Tempo e Exercícios da Aula */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 bg-[#0F172A]/70 p-2.5 sm:p-3 rounded border border-[#1E293B]/70">
                        <div>
                          <label className="text-[10px] font-mono font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                            Duração (min)
                          </label>
                          <input 
                            type="number" 
                            min="1"
                            value={item.duracaoMinutos}
                            onChange={(e) => handleAtualizarAulaItem(item.id, { duracaoMinutos: parseInt(e.target.value) || 0 })}
                            className="w-full bg-[#1E293B] border border-[#2D3748] rounded p-2 text-center text-xs text-[#E2E8F0] font-mono outline-none focus:border-[#C5A059]"
                            required
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-mono font-bold text-[#94A3B8] uppercase tracking-wider block mb-1">
                            Total Questões
                          </label>
                          <input 
                            type="number" 
                            min="0"
                            value={item.questoesResolvidas}
                            onChange={(e) => handleAtualizarAulaItem(item.id, { questoesResolvidas: parseInt(e.target.value) || 0 })}
                            className="w-full bg-[#1E293B] border border-[#2D3748] rounded p-2 text-center text-xs font-semibold font-mono text-[#E2E8F0] outline-none focus:border-[#C5A059]"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-mono font-bold text-emerald-400 uppercase tracking-wider block mb-1">
                            Acertos
                          </label>
                          <input 
                            type="number" 
                            min="0"
                            value={item.questoesAcertadas}
                            onChange={(e) => handleAtualizarAulaItem(item.id, { questoesAcertadas: parseInt(e.target.value) || 0 })}
                            className="w-full bg-[#1E293B] border border-[#2D3748] rounded p-2 text-center text-xs font-semibold font-mono text-emerald-400 outline-none focus:border-[#C5A059]"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-mono font-bold text-rose-400 uppercase tracking-wider block mb-1">
                            Erros
                          </label>
                          <input 
                            type="number" 
                            min="0"
                            value={item.questoesErradas}
                            onChange={(e) => handleAtualizarAulaItem(item.id, { questoesErradas: parseInt(e.target.value) || 0 })}
                            className="w-full bg-[#1E293B] border border-[#2D3748] rounded p-2 text-center text-xs font-semibold font-mono text-rose-400 outline-none focus:border-[#C5A059]"
                          />
                        </div>
                      </div>

                      {/* Progresso de Páginas e Status da Aula */}
                      <div className="bg-[#0F172A]/40 border border-[#1E293B]/60 p-3 rounded space-y-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <label className="text-[10px] font-mono font-bold text-[#C5A059] uppercase tracking-widest block">
                            Progresso e Leitura do PDF / Aula:
                          </label>
                          
                          {/* Toggle Concluída vs Em Andamento */}
                          <div className="flex items-center gap-3">
                            <label className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border cursor-pointer select-none transition-all ${
                              item.concluida 
                                ? 'bg-emerald-950/40 border-emerald-500/60 text-emerald-400 font-bold shadow-sm shadow-emerald-900/30' 
                                : 'bg-[#1E293B]/70 border-[#334155] text-slate-300 hover:border-[#C5A059]/50'
                            }`}>
                              <input 
                                type="checkbox"
                                checked={item.concluida}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  const aulaRef = materiaAtiva?.aulas.find(a => a.id === item.aulaId);
                                  // Se marcar como concluída, marcar todos os tópicos; se desmarcar, manter como estavam
                                  let newTopMap = item.topicosConcluidosMap;
                                  if (aulaRef?.topicos && aulaRef.topicos.length > 0) {
                                    newTopMap = {};
                                    aulaRef.topicos.forEach(t => {
                                      newTopMap![t.id] = checked;
                                    });
                                  }
                                  handleAtualizarAulaItem(item.id, { 
                                    concluida: checked,
                                    topicosConcluidosMap: newTopMap 
                                  });
                                }}
                                className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                              />
                              <span className="text-xs">
                                {item.concluida ? '✓ Aula 100% Concluída' : 'Marcar Aula como Concluída'}
                              </span>
                            </label>
                          </div>
                        </div>

                        {/* Checklist Granular de Tópicos da Aula se houver tópicos indexados */}
                        {(() => {
                          const aulaRef = materiaAtiva?.aulas.find(a => a.id === item.aulaId);
                          if (!aulaRef?.topicos || aulaRef.topicos.length === 0) return null;

                          const topicos = aulaRef.topicos;
                          const total = topicos.length;
                          const concluidosCount = topicos.filter(t => {
                            if (item.topicosConcluidosMap && t.id in item.topicosConcluidosMap) {
                              return item.topicosConcluidosMap[t.id];
                            }
                            return item.concluida ? true : Boolean(t.concluido);
                          }).length;

                          return (
                            <div className="bg-[#0C0E12] border border-[#1E293B] rounded-lg p-2.5 my-2">
                              <div className="flex items-center justify-between pb-1.5 border-b border-[#1E293B] mb-2">
                                <span className="text-[10px] font-mono font-bold text-[#C5A059] uppercase tracking-wider flex items-center gap-1.5">
                                  <span>📌 Tópicos Estudados Desta Aula:</span>
                                </span>
                                <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${concluidosCount === total ? 'bg-emerald-500/20 text-emerald-400' : 'bg-[#1E293B] text-[#94A3B8]'}`}>
                                  {concluidosCount}/{total} concluídos ({Math.round((concluidosCount / total) * 100)}%)
                                </span>
                              </div>
                              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                                {topicos.map((topico, idx) => {
                                  const isChecked = item.topicosConcluidosMap && topico.id in item.topicosConcluidosMap
                                    ? Boolean(item.topicosConcluidosMap[topico.id])
                                    : (item.concluida ? true : Boolean(topico.concluido));
                                  const tqSession = item.topicosQuestoesMap?.[topico.id] || { acertos: 0, erros: 0 };
                                  const totTq = (tqSession.acertos || 0) + (tqSession.erros || 0);

                                  const handleModalTopicoQuestoesChange = (novoAc: number, novoEr: number) => {
                                    const nextQMap: Record<string, { acertos: number; erros: number }> = { ...(item.topicosQuestoesMap || {}) };
                                    nextQMap[topico.id] = { acertos: Math.max(0, novoAc), erros: Math.max(0, novoEr) };

                                    let somaAc = 0;
                                    let somaEr = 0;
                                    Object.values(nextQMap).forEach((v: { acertos: number; erros: number }) => {
                                      somaAc += v.acertos || 0;
                                      somaEr += v.erros || 0;
                                    });

                                    const currentMap = { ...(item.topicosConcluidosMap || {}) };
                                    topicos.forEach(t => {
                                      if (!(t.id in currentMap)) {
                                        currentMap[t.id] = item.concluida ? true : Boolean(t.concluido);
                                      }
                                    });
                                    if (novoAc + novoEr > 0) {
                                      currentMap[topico.id] = true;
                                    }
                                    const allDone = topicos.every(t => currentMap[t.id]);

                                    handleAtualizarAulaItem(item.id, {
                                      topicosQuestoesMap: nextQMap,
                                      topicosConcluidosMap: currentMap,
                                      concluida: allDone,
                                      questoesAcertadas: somaAc,
                                      questoesErradas: somaEr,
                                      questoesResolvidas: somaAc + somaEr
                                    });
                                  };

                                  return (
                                    <div 
                                      key={topico.id}
                                      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2 rounded transition-colors text-xs ${
                                        isChecked ? 'bg-emerald-950/20 border border-emerald-900/40 text-emerald-300' : 'bg-[#1E293B]/40 hover:bg-[#1E293B]/70 border border-transparent text-slate-300'
                                      }`}
                                    >
                                      <label className="flex items-start gap-2 cursor-pointer select-none flex-1 min-w-0">
                                        <input 
                                          type="checkbox"
                                          checked={isChecked}
                                          onChange={(e) => {
                                            const nextCheck = e.target.checked;
                                            const currentMap = { ...(item.topicosConcluidosMap || {}) };
                                            // Se o mapa não tinha os outros, inicializar a partir da aula
                                            topicos.forEach(t => {
                                              if (!(t.id in currentMap)) {
                                                currentMap[t.id] = item.concluida ? true : Boolean(t.concluido);
                                              }
                                            });
                                            currentMap[topico.id] = nextCheck;

                                            // Se todos estiverem marcados, marca a aula como 100% concluída; se não, desmarca conclusão total
                                            const allDone = topicos.every(t => currentMap[t.id]);
                                            handleAtualizarAulaItem(item.id, {
                                              topicosConcluidosMap: currentMap,
                                              concluida: allDone
                                            });
                                          }}
                                          className="w-3.5 h-3.5 mt-0.5 accent-emerald-500 rounded cursor-pointer shrink-0"
                                        />
                                        <div className="flex-1 min-w-0">
                                          <div className="font-semibold text-xs leading-tight break-words">
                                            <span className="text-[#64748B] font-mono mr-1.5">{idx + 1}.</span>
                                            {topico.titulo}
                                          </div>
                                          {(topico.paginaInicio !== undefined || (topico.tags && topico.tags.length > 0) || (topico.questoesResolvidas || 0) > 0) && (
                                            <div className="text-[10px] text-[#64748B] font-mono mt-0.5 flex flex-wrap gap-1.5 items-center">
                                              {topico.paginaInicio !== undefined && (
                                                <span>Págs {topico.paginaInicio}-{topico.paginaFim || '?'}</span>
                                              )}
                                              {(topico.questoesResolvidas || 0) > 0 && (
                                                <span className="text-slate-400">
                                                  Acum.: {topico.questoesResolvidas}Q (+{topico.questoesAcertadas || 0}/-{topico.questoesErradas || 0})
                                                </span>
                                              )}
                                              {topico.tags?.map((tg, tagI) => (
                                                <span key={tagI} className="text-[#94A3B8]">#{tg}</span>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                      </label>

                                      {/* Controles Rápidos de Questões por Tópico no Modal (Mobile & Desktop) */}
                                      <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px] self-end sm:self-center">
                                        <div className="flex items-center gap-1 bg-emerald-950/30 border border-emerald-500/30 rounded px-1.5 py-0.5">
                                          <span className="text-emerald-400 font-bold">+C:</span>
                                          <input
                                            type="number"
                                            min="0"
                                            max="999"
                                            value={tqSession.acertos || 0}
                                            onChange={(e) => {
                                              const val = e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0);
                                              handleModalTopicoQuestoesChange(val, tqSession.erros || 0);
                                            }}
                                            className="w-10 bg-[#08090C] border border-emerald-500/30 rounded px-1 py-0.5 text-center text-emerald-300 font-bold text-xs outline-none"
                                            title="Questões certas neste tópico nesta sessão"
                                          />
                                        </div>
                                        <div className="flex items-center gap-1 bg-rose-950/30 border border-rose-500/30 rounded px-1.5 py-0.5">
                                          <span className="text-rose-400 font-bold">-E:</span>
                                          <input
                                            type="number"
                                            min="0"
                                            max="999"
                                            value={tqSession.erros || 0}
                                            onChange={(e) => {
                                              const val = e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0);
                                              handleModalTopicoQuestoesChange(tqSession.acertos || 0, val);
                                            }}
                                            className="w-10 bg-[#08090C] border border-rose-500/30 rounded px-1 py-0.5 text-center text-rose-300 font-bold text-xs outline-none"
                                            title="Questões erradas neste tópico nesta sessão"
                                          />
                                        </div>
                                        {totTq > 0 && (
                                          <span className="text-slate-300 font-bold px-1">
                                            {totTq}Q
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}

                        {/* Campos de Páginas se não concluída ou para detalhamento */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                          <div>
                            <label className="text-[10px] font-mono text-[#64748B] block mb-1">
                              {item.concluida ? 'Total Lido (págs)' : 'Parou na Página:'}
                            </label>
                            <input 
                              type="number" 
                              min="0"
                              placeholder="Ex: 28"
                              value={item.paginaParou ?? ''}
                              onChange={(e) => handleAtualizarAulaItem(item.id, { paginaParou: e.target.value === '' ? undefined : parseInt(e.target.value) || 0 })}
                              className="w-full bg-[#1E293B] border border-[#2D3748] rounded p-2 text-xs font-mono text-[#E2E8F0] outline-none focus:border-[#C5A059]"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] font-mono text-[#64748B] block mb-1">
                              Total de Páginas do PDF:
                            </label>
                            <input 
                              type="number" 
                              min="1"
                              placeholder="Ex: 100"
                              value={item.paginasTotais ?? ''}
                              onChange={(e) => handleAtualizarAulaItem(item.id, { paginasTotais: e.target.value === '' ? undefined : parseInt(e.target.value) || 0 })}
                              className="w-full bg-[#1E293B] border border-[#2D3748] rounded p-2 text-xs font-mono text-[#E2E8F0] outline-none focus:border-[#C5A059]"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] font-mono text-[#64748B] block mb-1">
                              Progresso Calculado:
                            </label>
                            <div className="w-full bg-[#0C0E12] border border-[#1E293B] rounded p-2 text-xs font-mono flex items-center justify-between">
                              <span className="text-[#94A3B8]">
                                {progressoCalculado !== null ? `${progressoCalculado}%` : '—'}
                              </span>
                              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${item.concluida ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/10 text-amber-300'}`}>
                                {item.concluida ? 'Concluída' : 'Em Andamento'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Observações da Aula */}
                      <div>
                        <label className="text-[10px] font-mono font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                          Observações desta aula (opcional)
                        </label>
                        <input 
                          type="text" 
                          value={item.observacoes || ''}
                          onChange={(e) => handleAtualizarAulaItem(item.id, { observacoes: e.target.value })}
                          placeholder="Ex: Anotações da teoria, pontos que mais errou..."
                          className="w-full bg-[#1E293B] border border-[#2D3748] rounded p-2 text-xs text-[#E2E8F0] outline-none font-sans focus:border-[#C5A059]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* BOTÃO PARA ADICIONAR OUTRA AULA NA MESMA SESSÃO */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleAdicionarAulaItem}
                  className="w-full py-2.5 px-3 bg-[#1E293B]/60 hover:bg-[#1E293B] border border-dashed border-[#C5A059]/40 hover:border-[#C5A059] rounded text-xs font-mono font-bold text-[#C5A059] flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Plus size={14} />
                  + Adicionar Outra Aula Nesta Sessão (Multi-Aulas)
                </button>
              </div>

              {/* CONSOLIDAÇÃO TOTAL DA SESSÃO */}
              {(() => {
                const totalMin = sessaoAulas.reduce((acc, curr) => acc + (curr.duracaoMinutos || 0), 0);
                const totalQ = sessaoAulas.reduce((acc, curr) => acc + (curr.questoesResolvidas || 0), 0);
                const totalAc = sessaoAulas.reduce((acc, curr) => acc + (curr.questoesAcertadas || 0), 0);
                const totalErr = sessaoAulas.reduce((acc, curr) => acc + (curr.questoesErradas || 0), 0);
                const pctGeral = totalQ > 0 ? Math.round((totalAc / totalQ) * 100) : 0;

                return (
                  <div className="bg-[#0C0E12] border border-[#C5A059]/30 rounded-lg p-3 text-xs font-mono flex flex-wrap items-center justify-between gap-3 shadow-inner">
                    <div className="flex items-center gap-2">
                      <span className="text-[#C5A059] font-bold uppercase tracking-wider text-[11px]">Resumo Consolidado:</span>
                      <span className="text-white font-bold">{sessaoAulas.length} aula{sessaoAulas.length > 1 ? 's' : ''}</span>
                    </div>
                    <div className="flex items-center gap-4 text-slate-300 text-[11px]">
                      <span>Tempo Total: <strong className="text-white">{totalMin} min</strong></span>
                      <span>Exercícios: <strong className="text-white">{totalQ}</strong> (<strong className="text-emerald-400">+{totalAc}</strong> / <strong className="text-rose-400">-{totalErr}</strong> {totalQ > 0 ? `· ${pctGeral}%` : ''})</span>
                    </div>
                  </div>
                );
              })()}

              {/* Ações do Rodapé com Docking Fixo / Sticky contra oclusão de Teclado Mobile */}
              <div className="sticky bottom-0 bg-[#0F172A] -mx-4 -mb-4 px-4 py-3 sm:-mx-6 sm:-mb-6 sm:px-6 sm:py-3.5 border-t border-[#1E293B] flex flex-col-reverse sm:flex-row justify-end gap-2 z-20 shadow-2xl" id="modal-footer-actions">
                <button
                  type="button"
                  onClick={() => setMostrarFormLog(false)}
                  className="w-full sm:w-auto px-4 py-2.5 bg-[#1E293B] hover:bg-[#1E293B]/80 text-[#94A3B8] hover:text-[#E2E8F0] border border-[#2D3748] rounded text-xs font-semibold font-sans transition-colors cursor-pointer min-h-[42px] sm:min-h-0 text-center"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#C5A059] text-black font-semibold hover:bg-[#C5A059]/90 rounded text-xs font-sans transition-colors flex items-center justify-center gap-1.5 shadow-md shadow-[#C5A059]/10 cursor-pointer min-h-[42px] sm:min-h-0"
                >
                  <CheckSquare size={14} /> Salvar e Avançar Ciclo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. FOCUSED BACKDROP OVERLAY MODAL (TELA CHEIA / FULL SCREEN) */}
      {mostrarModalFoco && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-[#0C0E12] text-[#E2E8F0] w-full h-[100dvh] max-h-[100dvh] overflow-hidden animate-fade-in select-none"
          id="focused-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="focused-modal-title"
        >
          
          {/* Header Fixo da Tela Cheia */}
          <div className="border-b border-[#1E293B] px-3.5 sm:px-4 md:px-8 py-3.5 flex justify-between items-center bg-[#0F172A] shrink-0 gap-2" id="focused-fullscreen-header">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 pr-1 sm:pr-2">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75 ${rodando ? '' : 'hidden'}`}></span>
                <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${rodando ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
              </span>
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <span 
                  className="text-[10px] font-mono font-black uppercase tracking-widest text-white px-2 py-0.5 rounded shrink-0"
                  style={{ backgroundColor: materiaAtiva?.cor || '#3b82f6' }}
                >
                  {materiaAtiva?.sigla || 'TCU'}
                </span>
                <h2 id="focused-modal-title" className="text-xs sm:text-sm md:text-base font-display font-bold text-white tracking-wide truncate max-w-[150px] sm:max-w-xs md:max-w-none">
                  Modo Foco Ativo — {materiaAtiva?.nome}
                </h2>
                <span className="hidden sm:inline text-[10px] font-mono px-2 py-0.5 rounded bg-[#1E293B] text-[#C5A059] border border-[#C5A059]/30 shrink-0">
                  Ciclo de Estudos TCU
                </span>
              </div>
            </div>
            
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setMostrarModalFoco(false)}
                className="text-[#94A3B8] hover:text-white transition-all px-2.5 sm:px-3 py-1.5 bg-[#1E293B] hover:bg-[#2D3748] border border-[#2D3748] rounded-lg cursor-pointer flex items-center gap-1.5 text-xs font-semibold min-h-[36px]"
                title="Minimizar (O timer continuará rodando em background)"
              >
                <span>Minimizar</span>
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Corpo Rolável da Tela Cheia */}
          <div className="flex-1 overflow-y-auto px-4 md:px-8 py-4 space-y-4" id="focused-fullscreen-body">
            
            {/* LINHA 1: CONTEXTO DA AULA & HISTÓRICO (LARGURA TOTAL EM LINHA) */}
            <div className="w-full max-w-full min-w-0 overflow-hidden bg-[#0F172A] border border-[#1E293B] rounded-xl p-3.5 sm:p-4 md:p-5 shadow-lg space-y-3" id="modal-col-lesson">
              
              {/* Barra Superior da Aula: Navegação e Seleção de Tópico */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3 border-b border-[#1E293B]/60 pb-3">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 sm:gap-2.5 flex-1 min-w-0">
                  <span className="text-[11px] sm:text-xs font-mono font-bold text-[#C5A059] uppercase tracking-wider shrink-0">
                    Tópico do Estratégia:
                  </span>
                  <select 
                    value={aulaSelecionadaId} 
                    onChange={(e) => handleSelecionarAulaAtiva(e.target.value)}
                    className="flex-1 w-full max-w-full bg-[#0C0E12] border border-[#2D3748] rounded-lg px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm text-[#E2E8F0] outline-none focus:border-[#C5A059] font-sans transition-all truncate pr-7 h-9"
                    style={{ maxWidth: '100%' }}
                  >
                    {(materiaAtiva?.aulas || []).map(a => {
                      const numStr = a.numero.toString().padStart(2, '0');
                      const cleanTitulo = a.titulo.replace(new RegExp(`^(Aula\\s*0?${a.numero}\\s*[-–:]\\s*)+`, 'i'), '').trim();
                      const shortTitulo = cleanTitulo.length > 34 ? cleanTitulo.slice(0, 34) + '...' : cleanTitulo;
                      return (
                        <option key={a.id} value={a.id} className="bg-[#0F172A] text-[#E2E8F0]">
                          Aula {numStr} - {shortTitulo || cleanTitulo} ({a.status})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Navegação Rápida entre Matérias do Ciclo */}
                <div className="flex items-center justify-between sm:justify-start gap-2 shrink-0" id="modal-cycle-navigation">
                  <span className="text-[10px] text-[#64748B] font-mono uppercase hidden sm:inline">Matéria no Ciclo:</span>
                  <button 
                    type="button"
                    onClick={handleAnteriorItemCiclo}
                    className="flex-1 sm:flex-initial bg-[#1E293B] hover:bg-[#2D3748] text-[#94A3B8] hover:text-[#C5A059] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold border border-[#2D3748] transition-colors cursor-pointer active:scale-95 flex items-center justify-center gap-1"
                  >
                    ⬅️ Anterior
                  </button>
                  <button 
                    type="button"
                    onClick={handleProximoItemCiclo}
                    className="flex-1 sm:flex-initial bg-[#1E293B] hover:bg-[#2D3748] text-[#94A3B8] hover:text-[#C5A059] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold border border-[#2D3748] transition-colors cursor-pointer active:scale-95 flex items-center justify-center gap-1"
                  >
                    Próxima ➡️
                  </button>
                </div>
              </div>

              {/* Estatísticas da Aula em Linha Horizontal */}
              {(() => {
                const aulaInfo = materiaAtiva?.aulas?.find(a => a.id === aulaSelecionadaId);
                if (!aulaInfo) return null;
                const recAula = obterMetricasReconciliadasAula(aulaInfo, historico);
                const qResolv = recAula.questoesResolvidas;
                const qAcert = recAula.questoesAcertadas;
                const qErr = recAula.questoesErradas;
                const pct = recAula.taxaAcerto;
                const target = obterMetaMateria(materiaAtiva);

                return (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 sm:gap-3 w-full min-w-0" id="modal-lesson-stats">
                      {/* Card Sessão Anterior */}
                      <div className="bg-[#0C0E12] p-2.5 sm:p-3 rounded-lg border border-[#1E293B] flex flex-wrap items-center justify-between gap-1.5 text-xs font-mono min-w-0">
                        <span className="text-[#C5A059] font-bold shrink-0 text-[11px] sm:text-xs">Sessão Anterior:</span>
                        {ultimoLog ? (
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <span className="text-[#E2E8F0] bg-[#1E293B] px-1.5 py-0.5 rounded text-[10px] font-sans font-bold shrink-0">{ultimoLog.tipo}</span>
                            {ultimoLog.questoesResolvidas > 0 ? (
                              (() => {
                                const pctUltimo = Math.round((ultimoLog.questoesAcertadas / ultimoLog.questoesResolvidas) * 100);
                                return (
                                  <>
                                    <span className="text-white font-bold text-[11px] sm:text-xs">{ultimoLog.questoesResolvidas}Q</span>
                                    <span className="text-emerald-400 font-bold text-[11px] sm:text-xs">+{ultimoLog.questoesAcertadas}</span>
                                    <span className="text-rose-400 font-bold text-[11px] sm:text-xs">-{ultimoLog.questoesErradas}</span>
                                    <span className={`font-bold text-[11px] sm:text-xs ${pctUltimo >= target ? 'text-emerald-400' : 'text-amber-500'}`}>
                                      ({pctUltimo}%)
                                    </span>
                                  </>
                                );
                              })()
                            ) : (
                              <span className="text-slate-300 font-semibold text-[11px] sm:text-xs">{ultimoLog.duracaoMinutos} min</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#64748B] italic text-[11px]">Você ainda não estudou esta aula.</span>
                        )}
                      </div>

                      {/* Card Histórico Acumulado */}
                      <div className="bg-[#0C0E12] p-2.5 sm:p-3 rounded-lg border border-[#1E293B] flex flex-wrap items-center justify-between gap-1.5 text-xs font-mono min-w-0">
                        <span className="text-[#64748B] font-bold shrink-0 text-[11px] sm:text-xs">Total Acumulado:</span>
                        {qResolv > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <span className="text-white font-bold text-[11px] sm:text-xs">{qResolv}Q</span>
                            <span className="text-emerald-400 font-bold text-[11px] sm:text-xs">+{qAcert}</span>
                            <span className="text-rose-400 font-bold text-[11px] sm:text-xs">-{qErr}</span>
                            <span className={`font-bold text-[11px] sm:text-xs ${pct >= target ? 'text-emerald-400' : 'text-amber-500'}`}>
                              {pct}% (Meta: {target}%)
                            </span>
                          </div>
                        ) : (
                          <span className="text-[#64748B] italic text-[11px]">Nenhuma questão realizada nesta aula.</span>
                        )}
                      </div>
                    </div>

                    {/* Tópicos da Aula em Estudo no Modal com Micro-conclusão interativa */}
                    <TopicosAulaVisualizador
                      aula={aulaInfo}
                      materiaId={materiaAtiva.id}
                      variante="timeline"
                      destaqueDourado={true}
                      permitirConclusao={true}
                      onToggleTopico={(topicoId) => handleToggleTopicoAula(materiaAtiva.id, aulaInfo, topicoId)}
                      onEditarTopicos={() => setAulaParaEditarTopicos({ materia: materiaAtiva, aula: aulaInfo })}
                    />
                  </>
                );
              })()}

            </div>

            {/* LINHA 2: CRONÔMETRO & COMANDOS (LARGURA TOTAL EM LINHA) */}
            <div className="w-full bg-[#0F172A] border border-[#1E293B] rounded-xl p-4 md:p-5 shadow-lg space-y-3" id="modal-row-timer">
              
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                
                {/* Lado Esquerdo: Modo de Timer (Livre vs Alvo) */}
                <div className="grid grid-cols-2 sm:flex space-x-0 sm:space-x-1 gap-1 sm:gap-0 bg-[#0C0E12] p-1 rounded-lg border border-[#1E293B] shrink-0 w-full sm:w-auto" id="modal-timer-mode-toggle">
                  <button
                    type="button"
                    onClick={() => handleToggleTimerMode(false)}
                    className={`min-h-[38px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-md text-xs font-semibold tracking-wide transition-all cursor-pointer flex items-center justify-center text-center touch-manipulation active:scale-98 ${!modoRegressivo ? 'bg-[#1E293B] text-[#C5A059] font-bold shadow' : 'text-[#64748B] hover:text-[#E2E8F0]'}`}
                  >
                    Cronômetro Livre
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleTimerMode(true)}
                    className={`min-h-[38px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-md text-xs font-semibold tracking-wide transition-all cursor-pointer flex items-center justify-center text-center touch-manipulation active:scale-98 ${modoRegressivo ? 'bg-[#1E293B] text-[#C5A059] font-bold shadow' : 'text-[#64748B] hover:text-[#E2E8F0]'}`}
                  >
                    Temporizador Alvo ({targetMinutos}m)
                  </button>
                </div>

                {/* Centro: Display Gigante de Tempo */}
                <div className="flex items-center justify-center flex-1">
                  <div
                    role="timer"
                    aria-label="Tempo decorrido ou restante no modo foco"
                    className="text-3xl sm:text-5xl lg:text-6xl font-bold font-mono tracking-wider sm:tracking-widest text-[#C5A059] bg-[#0C0E12] px-4 sm:px-8 py-2.5 rounded-xl border border-[#C5A059]/30 text-center shadow-inner min-w-0 sm:min-w-[240px] w-full sm:w-auto"
                  >
                    {formatarTempo(segundos)}
                  </div>
                </div>

                {/* Lado Direito: Ações Principais (Zerar, Iniciar/Pausar, Salvar) */}
                <div className="grid grid-cols-3 sm:flex items-center gap-2.5 shrink-0 w-full sm:w-auto" id="modal-clock-actions">
                  <button
                    type="button"
                    onClick={handleResetCronometro}
                    className="p-3 min-w-[44px] min-h-[44px] bg-[#1E293B] hover:bg-[#2D3748] text-[#94A3B8] hover:text-rose-400 border border-[#2D3748] rounded-xl transition-all cursor-pointer active:scale-95 flex items-center justify-center"
                    aria-label="Zerar cronômetro"
                    title="Zerar cronômetro"
                  >
                    <RotateCcw size={18} />
                  </button>

                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className={`col-span-1 px-4 sm:px-6 py-3 rounded-xl text-black font-extrabold flex items-center justify-center gap-2 transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-lg text-xs uppercase tracking-wider ${rodando ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/20' : 'bg-[#C5A059] hover:bg-[#C5A059]/90 shadow-[#C5A059]/20'}`}
                  >
                    {rodando ? (
                      <>
                        <Pause size={16} /> <span className="hidden sm:inline">Pausar</span><span className="sm:hidden">Pausa</span>
                      </>
                    ) : (
                      <>
                        <Play size={16} /> <span className="hidden sm:inline">Iniciar</span><span className="sm:hidden">Play</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleConcluirSessaoEstudo}
                    disabled={segundos === 0 && !modoRegressivo}
                    className="col-span-1 px-3 sm:px-5 py-3 bg-sky-600 hover:bg-sky-500 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer active:scale-95 shadow-lg shadow-sky-600/20 uppercase tracking-wider"
                  >
                    <CheckSquare size={16} /> <span className="hidden sm:inline">Salvar Estudos</span><span className="sm:hidden">Salvar</span>
                  </button>
                </div>

              </div>

              {/* Timestamps em Linha Discreta */}
              <div className="flex flex-wrap items-center justify-between text-[11px] font-mono text-[#94A3B8] pt-2 border-t border-[#1E293B]/50" id="modal-timer-timestamps">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  Início da Sessão: <strong className="text-white">{horaInicio || '--:--:--'}</strong>
                </span>

                {timestampRetorno && (
                  <span className="flex items-center gap-1.5 text-[#C5A059]">
                    <span className="w-2 h-2 rounded-full bg-[#C5A059] animate-ping" />
                    Retorno F5: <strong className="text-white">{new Date(timestampRetorno).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</strong>
                  </span>
                )}

                {horaFim ? (
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    Pausa: <strong className="text-white">{horaFim}</strong>
                  </span>
                ) : (
                  timestampInicio && (
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-sky-400" />
                      Tempo Real Decorrido: <strong className="text-sky-300">{formatarTempo(Math.max(0, Math.floor((Date.now() - timestampInicio) / 1000)))}</strong>
                    </span>
                  )
                )}
              </div>

            </div>

            {/* LINHA 3: GABARITO MULTI-AULAS (LARGURA TOTAL EM LINHA) */}
            <div className="w-full bg-[#0F172A] border border-[#1E293B] rounded-xl p-4 md:p-5 shadow-lg space-y-4" id="modal-row-gabarito">
              
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                  <h4 className="text-sm font-display font-bold text-white flex items-center gap-2">
                    <CheckSquare size={16} className="text-[#C5A059]" />
                    Gabarito em Tempo Real Multi-Aulas
                  </h4>
                  <p className="text-[11px] text-[#64748B]">
                    Alterne entre as aulas estudadas nesta sessão e registre acertos/erros individualmente para cada uma.
                  </p>
                </div>
                
                <div className="flex flex-wrap gap-2 w-full sm:w-auto justify-end">
                  <button
                    type="button"
                    onClick={handleToggleLimiteQuestoes}
                    className="min-h-[34px] sm:min-h-0 bg-[#1E293B] hover:bg-[#2D3748] text-[#94A3B8] hover:text-[#C5A059] px-3 py-1.5 rounded-lg text-xs sm:text-[10px] font-bold font-mono border border-[#2D3748] transition-colors cursor-pointer touch-manipulation active:scale-95"
                  >
                    Limite: {limiteQuestoes} Q
                  </button>
                  <button
                    type="button"
                    onClick={handleClearGabarito}
                    className="min-h-[34px] sm:min-h-0 bg-[#1E293B] hover:bg-[#2D3748] text-[#94A3B8] hover:text-rose-400 px-3 py-1.5 rounded-lg text-xs sm:text-[10px] font-bold font-mono border border-[#2D3748] transition-colors cursor-pointer touch-manipulation active:scale-95"
                    title="Limpar gabarito da aula ativa"
                  >
                    Limpar Aula
                  </button>
                  {aulasFocoIds.length > 1 && (
                    <button
                      type="button"
                      onClick={handleClearTodosGabaritos}
                      className="min-h-[34px] sm:min-h-0 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 px-3 py-1.5 rounded-lg text-xs sm:text-[10px] font-bold font-mono border border-rose-500/30 transition-colors cursor-pointer touch-manipulation active:scale-95"
                      title="Limpar todas as aulas do bloco"
                    >
                      Limpar Todas
                    </button>
                  )}
                </div>
              </div>

              {/* Seletor de Aulas Ativas no Modo Foco (Tabs / Chips Multi-Aulas) */}
              <div className="bg-[#0C0E12] p-3 rounded-lg border border-[#1E293B] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B]/50 pb-2">
                    <span className="text-[10px] font-mono font-bold text-[#C5A059] uppercase tracking-wider flex items-center gap-1.5">
                      <span>Aulas no Bloco:</span>
                      <strong className="text-white">{aulasFocoIds.length}</strong>
                    </span>

                    {/* Dropdown para adicionar mais uma aula da matéria ao foco */}
                    {(() => {
                      const aulasNaoIncluidas = (materiaAtiva?.aulas || []).filter(a => !aulasFocoIds.includes(a.id));
                      if (aulasNaoIncluidas.length === 0) return null;
                      return (
                        <div className="w-full sm:w-auto max-w-full sm:max-w-[240px] md:max-w-xs">
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              if (e.target.value) {
                                handleAdicionarAulaAoFoco(e.target.value);
                                e.target.value = '';
                              }
                            }}
                            className="w-full max-w-full truncate bg-[#1E293B] border border-[#2D3748] rounded px-2.5 py-1.5 text-xs sm:text-[11px] text-[#E2E8F0] outline-none font-sans cursor-pointer focus:border-[#C5A059]"
                            title="Incluir mais uma aula da matéria a este bloco"
                          >
                            <option value="" disabled>+ Adicionar Aula ao Bloco...</option>
                            {aulasNaoIncluidas.map(a => (
                              <option key={a.id} value={a.id} className="bg-[#0F172A] text-white">
                                + Aula {a.numero.toString().padStart(2, '0')} - {a.titulo}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Lista de Abas de Aulas com Placar de Cada Aula */}
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    {aulasFocoIds.map((idAula) => {
                      const aulaObj = materiaAtiva?.aulas?.find(a => a.id === idAula);
                      const gab = gabaritoAulas[idAula] || {
                        acertos: idAula === aulaSelecionadaId ? acertosMarcados : [],
                        erros: idAula === aulaSelecionadaId ? errosMarcados : []
                      };
                      const totalQ = gab.acertos.length + gab.erros.length;
                      const isAtiva = (idAula === aulaGabaritoAtivaId);

                      return (
                        <div
                          key={`foco-tab-${idAula}`}
                          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono transition-all ${
                            isAtiva 
                              ? 'bg-[#1E293B] border-[#C5A059] shadow-md shadow-[#C5A059]/10' 
                              : 'bg-[#0C0E12]/80 border-[#1E293B] hover:border-[#64748B]/50 hover:bg-[#1E293B]/40'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelecionarAulaAtiva(idAula)}
                            className="flex items-center gap-2 cursor-pointer text-left"
                          >
                            <span className={`w-2 h-2 rounded-full ${isAtiva ? 'bg-[#C5A059] animate-pulse' : 'bg-slate-600'}`} />
                            <span className={`font-bold ${isAtiva ? 'text-white' : 'text-slate-300'}`}>
                              Aula {aulaObj ? aulaObj.numero.toString().padStart(2, '0') : '??'}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#0C0E12] border border-[#1E293B]">
                              <strong className="text-emerald-400">+{gab.acertos.length}</strong> / <strong className="text-rose-400">-{gab.erros.length}</strong>
                              {totalQ > 0 && <span className="text-slate-400 ml-1">({totalQ}Q)</span>}
                            </span>
                          </button>

                          {aulasFocoIds.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoverAulaDoFoco(idAula);
                              }}
                              className="min-w-[28px] min-h-[28px] flex items-center justify-center text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 p-1 rounded transition-colors touch-manipulation active:scale-90"
                              title="Remover aula deste bloco"
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Resumo Consolidado do Bloco em Tempo Real */}
                  {(() => {
                    let somaQ = 0;
                    let somaAc = 0;
                    let somaErr = 0;
                    aulasFocoIds.forEach(idAula => {
                      const gab = gabaritoAulas[idAula] || {
                        acertos: idAula === aulaSelecionadaId ? acertosMarcados : [],
                        erros: idAula === aulaSelecionadaId ? errosMarcados : []
                      };
                      somaAc += gab.acertos.length;
                      somaErr += gab.erros.length;
                      somaQ += gab.acertos.length + gab.erros.length;
                    });
                    const pctGeral = somaQ > 0 ? Math.round((somaAc / somaQ) * 100) : 0;
                    const aulaAtivaObj = materiaAtiva?.aulas?.find(a => a.id === aulaGabaritoAtivaId);

                    return (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-[11px] font-mono text-slate-400 pt-1.5 border-t border-[#1E293B]/40">
                        <div className="truncate max-w-full">
                          Preenchendo agora: <strong className="text-[#C5A059]">Aula {aulaAtivaObj?.numero.toString().padStart(2, '0')} - {(aulaAtivaObj?.titulo || '').replace(new RegExp(`^((?:Aula\\s*0?${aulaAtivaObj?.numero}|Aula\\s*\\d+)\\s*[-–:]\\s*)+`, 'i'), '').trim() || aulaAtivaObj?.titulo}</strong>
                        </div>
                        <div className="shrink-0 text-slate-300">
                          Total Geral da Sessão: <strong className="text-white">{somaQ} Q</strong> (<strong className="text-emerald-400">+{somaAc}</strong> / <strong className="text-rose-400">-{somaErr}</strong>{somaQ > 0 ? ` · ${pctGeral}%` : ''})
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Registradoras de Acertos e Erros por Tópico da Aula Ativa (Modal Tela Cheia — Requisito 3 / 3.1) */}
                {renderRegistradoraQuestoesPorTopico(true)}

              </div>

          </div>
        </div>
      )}

      {/* 5. PÍLULA FLUTUANTE DE FOCO ATIVO (MINIMIZADO — SÓ QUANDO CRONÔMETRO INLINE ESTÁ FORA DA TELA) */}
      {!mostrarModalFoco && (rodando || segundos > 0) && (!cronometroVisivel || subAba !== 'timer') && (
        <button
          type="button"
          onClick={() => setMostrarModalFoco(true)}
          className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] md:bottom-6 right-4 md:right-6 z-[45] bg-[#0F172A] border border-[#C5A059]/40 hover:border-[#C5A059] text-white px-4 md:px-5 py-2.5 md:py-3 rounded-full shadow-xl shadow-[#C5A059]/10 flex items-center gap-2.5 transition-all duration-300 hover:scale-105 active:scale-95 group touch-manipulation"
        >
          <span className="relative flex h-3 w-3">
            <span className={`animate-ping absolute inline-flex h-full w-full rounded-full bg-[#C5A059] opacity-75 ${rodando ? '' : 'hidden'}`}></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-[#C5A059]"></span>
          </span>
          <span className="font-mono text-xs sm:text-sm font-bold text-[#E2E8F0] tracking-wider">
            ⚡ Foco Ativo: <span className="text-[#C5A059]">{formatarTempo(segundos)}</span>
          </span>
        </button>
      )}

      {/* Modal de Confirmação Não-Bloqueante */}
      {confirmDialog && (
        <div
          className="fixed inset-0 z-[70] bg-[#0C0E12]/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ciclo-confirm-dialog-title"
          onClick={() => setConfirmDialog(null)}
        >
          <div
            className="bg-[#0F172A] border border-[#1E293B] rounded-xl max-w-md w-full p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h3 id="ciclo-confirm-dialog-title" className="text-base font-display font-bold text-white">
                {confirmDialog.title}
              </h3>
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white bg-[#1E293B]"
                aria-label="Fechar confirmação"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">{confirmDialog.message}</p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 min-h-[44px] sm:min-h-0 rounded-lg bg-[#1E293B] hover:bg-[#2D3748] text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = confirmDialog.onConfirm;
                  setConfirmDialog(null);
                  fn();
                }}
                className={`px-4 py-2 min-h-[44px] sm:min-h-0 rounded-lg text-xs font-bold cursor-pointer ${
                  confirmDialog.tone === 'danger'
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-[#C5A059] hover:bg-[#d6b26a] text-black'
                }`}
              >
                {confirmDialog.confirmLabel || 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Não-Bloqueante */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-4 right-4 z-[75] max-w-sm rounded-xl border px-4 py-3 shadow-2xl flex items-center gap-3 text-xs font-sans ${
            toastMsg.type === 'error'
              ? 'bg-rose-950/95 border-rose-500/50 text-rose-100'
              : toastMsg.type === 'success'
                ? 'bg-emerald-950/95 border-emerald-500/50 text-emerald-100'
                : 'bg-[#0F172A]/95 border-[#C5A059]/50 text-slate-100'
          }`}
        >
          <span className="flex-1">{toastMsg.text}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-slate-300 hover:text-white p-1"
            aria-label="Fechar aviso"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Modal de Edição Manual de Índices e Tópicos */}
      {aulaParaEditarTopicos && (
        <ModalEditarTopicosAula
          aberto={!!aulaParaEditarTopicos}
          materia={aulaParaEditarTopicos.materia}
          aula={aulaParaEditarTopicos.aula}
          onClose={() => setAulaParaEditarTopicos(null)}
          onSalvar={(aulaAtualizada) => {
            if (onAtualizarAula) {
              onAtualizarAula(aulaParaEditarTopicos.materia.id, aulaAtualizada);
            }
            setAulaParaEditarTopicos(null);
          }}
        />
      )}

    </div>
  );
}
