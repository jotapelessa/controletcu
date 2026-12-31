import React, { useState, useMemo, useEffect, Fragment } from 'react';
import { Materia, Aula, LogSessao, StatusAula, Simulado, RedacaoCorrigida } from '../types';
import { calcularMetricasConsolidadas } from '../utils/metricasConsolidadas';
import { getHojeBrasiliaStr } from '../utils/dateUtils';
import { casarMateriaLog, reconciliarAulasComHistoricoAtivo, KNOWN_GHOST_LOG_IDS, filtrarLogsQConcursosValidados, isGhostQConcursosLog, isLogQConcursos, isLogTcuLocal } from '../utils/historicoMerger';
import { analisarQConcursosPorEdital } from '../utils/qconcursosSyllabusAnalytics';
import { SUPERFLASH_CANONICAL_L2, getSuperFlashCanonical } from '../utils/superflashCanonical';
import { 
  BarChart3, 
  BookOpen, 
  Zap, 
  PlusCircle, 
  CheckCircle, 
  XCircle, 
  TrendingUp, 
  Layers, 
  Clock, 
  Search, 
  ChevronDown, 
  ChevronUp, 
  Save, 
  X,
  Target,
  Award,
  Sparkles,
  Calendar,
  BrainCircuit,
  AlertTriangle,
  Flame,
  ArrowUpRight,
  TrendingDown,
  Compass,
  Database,
  ExternalLink,
  Trash2,
  RotateCcw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface EstatisticasProps {
  materias: Materia[];
  historico: LogSessao[];
  simulados?: Simulado[];
  redacoes?: RedacaoCorrigida[];
  onAtualizarAula: (materiaId: string, aulaAtualizada: Aula) => void;
  onAdicionarLog: (novoLog: Omit<LogSessao, 'id'>) => void;
  onSalvarMaterias: (novasMaterias: Materia[]) => void;
}

export default function EstatisticasDesempenho({
  materias,
  historico,
  simulados = [],
  redacoes = [],
  onAtualizarAula,
  onAdicionarLog,
  onSalvarMaterias
}: EstatisticasProps) {
  // Sub-abas ativas: questoes | aulas | flashcards | qconcursos
  const [subAba, setSubAba] = useState<'questoes' | 'aulas' | 'flashcards' | 'qconcursos'>('questoes');
  const [qcMateriaExpandida, setQcMateriaExpandida] = useState<string | null>(null);
  const [aba2MateriaExpandida, setAba2MateriaExpandida] = useState<string | null>(null);
  const [purgingQc, setPurgingQc] = useState(false);
  const [purgeFeedback, setPurgeFeedback] = useState<string | null>(null);

  const handlePurgeQConcursosGhosts = async (all = false) => {
    if (!confirm(all 
      ? 'Deseja expurgar TODOS os registros do QConcursos da aplicação (limpeza completa)?' 
      : 'Deseja expurgar todos os registros fantasmas e testes do QConcursos (Português falso, Psicologia/Pedagogia em CEX e seeds)?'
    )) return;

    setPurgingQc(true);
    setPurgeFeedback(null);
    try {
      const res = await fetch('/api/qconcursos/purge-ghost-logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true, allQc: all })
      });
      const data = await res.json();
      if (data.success) {
        setPurgeFeedback(`✅ ${data.purgedCount || 0} registros expurgados com sucesso! Recarregando...`);
        // Remove também do localStorage local e sincroniza tombstones para evitar ressuscitação client-side
        try {
          const removedIds: string[] = Array.isArray(data.purgedIds) ? data.purgedIds.map(String) : [];
          const localHistStr = localStorage.getItem('superestrategico_historico');
          if (localHistStr) {
            const list = JSON.parse(localHistStr);
            if (Array.isArray(list)) {
              const cleaned = list.filter((l: any) => {
                const isQc = l && l.tipo === 'Questões' && isLogQConcursos(l);
                if (!isQc) return true;
                const shouldRemove = all || isGhostQConcursosLog(l) || removedIds.includes(String(l.id || ''));
                if (shouldRemove && l.id) removedIds.push(String(l.id));
                return !shouldRemove;
              });
              localStorage.setItem('superestrategico_historico', JSON.stringify(cleaned));
            }
          }
          if (removedIds.length > 0) {
            const existingTombRaw = localStorage.getItem('superestrategico_deleted_log_ids');
            const existingTomb = existingTombRaw ? JSON.parse(existingTombRaw) : [];
            const mergedTomb = Array.from(new Set([...(Array.isArray(existingTomb) ? existingTomb : []), ...removedIds])).slice(-2000);
            localStorage.setItem('superestrategico_deleted_log_ids', JSON.stringify(mergedTomb));
          }
          if (all) {
            localStorage.removeItem('tcu_questoes_sincronizadas_v2_6');
            localStorage.removeItem('tcu_questoes_sincronizadas_v2_7');
            localStorage.removeItem('tcu_questoes_sincronizadas_v2_8');
            localStorage.removeItem('tcu_estado_sessao_v2_6');
            localStorage.removeItem('tcu_estado_sessao_v2_7');
            localStorage.removeItem('tcu_estado_sessao_v2_8');
          }
        } catch (e) {}
        setTimeout(() => window.location.reload(), 800);
      } else {
        setPurgeFeedback(`❌ Erro: ${data.error || 'Falha ao expurgar'}`);
      }
    } catch (err: any) {
      setPurgeFeedback(`❌ Falha de rede: ${err.message}`);
    } finally {
      setPurgingQc(false);
    }
  };

  // Filtros e pesquisa
  const [busca, setBusca] = useState('');
  const [materiaSelecionadaId, setMateriaSelecionadaId] = useState<string>('todas');
  const [materiaAbertaAccordion, setMateriaAbertaAccordion] = useState<{ [id: string]: boolean }>({
    'controle_externo': true,
    'afo_dir_financeiro': false
  });
  // Controle de expansão de tópicos por aula (ACH-F15-01)
  const [aulasAbertasTopicos, setAulasAbertasTopicos] = useState<{ [aulaId: string]: boolean }>({});

  // Controle de expansão de tópicos L3 na tabela de flashcards
  const [materiasAbertasFlashcards, setMateriasAbertasFlashcards] = useState<{ [id: string]: boolean }>({});
  const toggleTopicosFlashcards = (matId: string) => {
    setMateriasAbertasFlashcards(prev => ({
      ...prev,
      [matId]: !prev[matId]
    }));
  };

  const toggleTopicosAula = (aulaId: string) => {
    setAulasAbertasTopicos(prev => ({
      ...prev,
      [aulaId]: !prev[aulaId]
    }));
  };

  // Meta de assertividade configurável pelo aluno (padrão 90% TCU, 95% para disciplinas nucleares CEX/AFO/AUD)
  const [metaAssertividade, setMetaAssertividade] = useState<number>(() => {
    try {
      const saved = typeof window !== 'undefined' ? localStorage.getItem('superestrategico_meta_assertividade') : null;
      const parsed = saved ? parseInt(saved, 10) : 90;
      return Number.isFinite(parsed) && parsed >= 50 && parsed <= 100 ? parsed : 90;
    } catch {
      return 90;
    }
  });
  const [metaAssertividadeInput, setMetaAssertividadeInput] = useState<string>(() => String(metaAssertividade));

  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem('superestrategico_meta_assertividade', String(metaAssertividade));
      }
    } catch {
      // Ignore storage errors
    }
  }, [metaAssertividade]);

  // Sincronização reativa bidirecional da meta de assertividade (cross-device / cross-component)
  useEffect(() => {
    const handleMetaSync = () => {
      try {
        const saved = localStorage.getItem('superestrategico_meta_assertividade');
        if (saved !== null) {
          const parsed = parseInt(saved, 10);
          if (Number.isFinite(parsed) && parsed >= 50 && parsed <= 100) {
            setMetaAssertividade(prev => (prev !== parsed ? parsed : prev));
            setMetaAssertividadeInput(prev => (prev !== String(parsed) ? String(parsed) : prev));
          }
        }
      } catch {
        // Ignore storage errors
      }
    };
    window.addEventListener('superestrategico_remote_sync', handleMetaSync);
    window.addEventListener('superestrategico_config_updated', handleMetaSync);
    window.addEventListener('superestrategico_dashboard_config_updated', handleMetaSync);
    return () => {
      window.removeEventListener('superestrategico_remote_sync', handleMetaSync);
      window.removeEventListener('superestrategico_config_updated', handleMetaSync);
      window.removeEventListener('superestrategico_dashboard_config_updated', handleMetaSync);
    };
  }, []);

  const handleAlterarMetaAssertividade = (rawVal: string, clampMin50 = false) => {
    const parsed = parseInt(rawVal, 10);
    if (!clampMin50) {
      setMetaAssertividadeInput(rawVal);
      if (Number.isFinite(parsed) && parsed >= 50 && parsed <= 100) {
        setMetaAssertividade(parsed);
        try {
          if (typeof window !== 'undefined') {
            localStorage.setItem('superestrategico_meta_assertividade', String(parsed));
            window.dispatchEvent(new Event('superestrategico_config_updated'));
            window.dispatchEvent(new CustomEvent('superestrategico_live_push', { detail: { scope: 'full', isExplicitUserAction: true } }));
          }
        } catch {
          // Ignore storage errors
        }
      }
      return;
    }

    const nextVal = Number.isFinite(parsed)
      ? Math.min(100, Math.max(50, parsed))
      : 90;
    setMetaAssertividadeInput(String(nextVal));
    if (nextVal !== metaAssertividade) {
      setMetaAssertividade(nextVal);
      try {
        if (typeof window !== 'undefined') {
          localStorage.setItem('superestrategico_meta_assertividade', String(nextVal));
          window.dispatchEvent(new Event('superestrategico_config_updated'));
          window.dispatchEvent(new CustomEvent('superestrategico_live_push', { detail: { scope: 'full', isExplicitUserAction: true } }));
        }
      } catch {
        // Ignore storage errors
      }
    }
  };

  // Inventário reativo sincronizado em tempo real do SuperFlash TCU (Moto G54 via Hub Local)
  const [superflashInventory, setSuperflashInventory] = useState<Record<string, any>>(() => {
    try {
      const purgeKey = 'sf_inventory_clean_v3_0';
      if (!localStorage.getItem(purgeKey)) {
        localStorage.removeItem('superflash_inventory');
        localStorage.setItem(purgeKey, 'true');
        return {};
      }
      const stored = localStorage.getItem('superflash_inventory');
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    const handler = (evt?: any) => {
      try {
        if (evt?.detail) {
          setSuperflashInventory(evt.detail);
          localStorage.setItem('superflash_inventory', JSON.stringify(evt.detail));
        } else {
          const stored = localStorage.getItem('superflash_inventory');
          if (stored) setSuperflashInventory(JSON.parse(stored));
        }
      } catch {}
    };
    window.addEventListener('superflash_inventory_updated', handler);

    // Carrega inventário canônico e consolidado do servidor tcu.local ao montar
    fetch('/api/superflash/inventory', { cache: 'no-store' })
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data && data.inventory && typeof data.inventory === 'object') {
          setSuperflashInventory(data.inventory);
          try {
            localStorage.setItem('superflash_inventory', JSON.stringify(data.inventory));
          } catch {}
        }
      })
      .catch(() => {});

    return () => window.removeEventListener('superflash_inventory_updated', handler);
  }, []);

  // Modal de Detalhes dos Subtópicos L3 da Matéria
  const [materiaDetalhesModal, setMateriaDetalhesModal] = useState<any | null>(null);
  const [modalResetFlashcardsAberto, setModalResetFlashcardsAberto] = useState(false);
  const [resetandoFlashcards, setResetandoFlashcards] = useState(false);

  const executarResetFlashcards = async () => {
    setResetandoFlashcards(true);
    try {
      const endpoints = ['/api/superflash/reset-sessions', 'http://192.168.1.247:3000/api/superflash/reset-sessions'];
      for (const ep of endpoints) {
        try {
          await fetch(ep, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: 'default' })
          });
          break;
        } catch {}
      }
      if (typeof window !== 'undefined') {
        const histRaw = localStorage.getItem('superestrategico_historico');
        let filtrado: any[] = [];
        if (histRaw) {
          try {
            const histList = JSON.parse(histRaw);
            filtrado = histList.filter((h: any) => h.tipo !== 'Flashcards' && !String(h.id || '').startsWith('superflash_'));
            localStorage.setItem('superestrategico_historico', JSON.stringify(filtrado));
          } catch {}
        }
        const tcuHistRaw = localStorage.getItem('tcu_historico');
        if (tcuHistRaw) {
          try {
            const tcuList = JSON.parse(tcuHistRaw);
            const tcuCleaned = tcuList.filter((h: any) => h.tipo !== 'Flashcards' && !String(h.id || '').startsWith('superflash_'));
            localStorage.setItem('tcu_historico', JSON.stringify(tcuCleaned));
          } catch {}
        }
        const matRaw = localStorage.getItem('superestrategico_materias');
        if (matRaw) {
          try {
            const mats = JSON.parse(matRaw);
            const saneadas = reconciliarAulasComHistoricoAtivo(mats, filtrado);
            localStorage.setItem('superestrategico_materias', JSON.stringify(saneadas));
          } catch {}
        }
        // Zera contadores analíticos no inventário de flashcards preservando as definições de baralho
        const invRaw = localStorage.getItem('superflash_inventory');
        if (invRaw) {
          try {
            const invObj = JSON.parse(invRaw);
            const zeroedInv: Record<string, any> = {};
            for (const [k, v] of Object.entries(invObj)) {
              const item: any = v;
              zeroedInv[k] = {
                ...item,
                cardsDominados: 0,
                estabilidadeMediaDias: 0,
                dificuldadeMedia: 0,
                topicosL3: Array.isArray(item?.topicosL3) ? item.topicosL3.map((top: any) => ({
                  ...top,
                  cardsDominados: 0,
                  estabilidadeMediaDias: 0,
                  dificuldadeMedia: 0,
                  cardsRevisados: 0,
                  retentionRate: 0,
                  dueCards: 0
                })) : []
              };
            }
            localStorage.setItem('superflash_inventory', JSON.stringify(zeroedInv));
            setSuperflashInventory(zeroedInv);
          } catch {}
        }
        window.dispatchEvent(new Event('superflash_inventory_updated'));
        window.dispatchEvent(new CustomEvent('superestrategico_historico_updated'));
      }
      setModalResetFlashcardsAberto(false);
      window.location.reload();
    } catch (err) {
      console.error('Erro ao resetar flashcards:', err);
    } finally {
      setResetandoFlashcards(false);
    }
  };

  // Ritmo semanal de aulas para projeção sincronizado (padrão: 6 aulas/semana)
  const [ritmoAulasSemana, setRitmoAulasSemana] = useState<number>(() => {
    const salvo = typeof window !== 'undefined' ? localStorage.getItem('superestrategico_meta_aulas_semana') : null;
    return Math.max(1, Number(salvo) || 6);
  });

  // Estado do Modal de Registro Manual de Questões
  const [modalManualAberto, setModalManualAberto] = useState(false);
  const [materiaModalId, setMateriaModalId] = useState<string>(materias[0]?.id || '');
  const [aulaModalId, setAulaModalId] = useState<string>('');
  const [qtdAcertos, setQtdAcertos] = useState<number>(0);
  const [qtdErros, setQtdErros] = useState<number>(0);
  const [duracaoMinutosModal, setDuracaoMinutosModal] = useState<number>(0);
  const [duracaoEditadaManualmente, setDuracaoEditadaManualmente] = useState<boolean>(false);
  const [dataResolucao, setDataResolucao] = useState<string>(() => getHojeBrasiliaStr());
  const [observacoesModal, setObservacoesModal] = useState<string>('');
  const [feedbackSucesso, setFeedbackSucesso] = useState<string>('');

  // Sugestão automática de tempo (~2,5 min/questão) enquanto o usuário não editar manualmente
  React.useEffect(() => {
    if (!duracaoEditadaManualmente) {
      const totalNovas = Math.max(0, Number(qtdAcertos) || 0) + Math.max(0, Number(qtdErros) || 0);
      setDuracaoMinutosModal(Math.round(totalNovas * 2.5));
    }
  }, [qtdAcertos, qtdErros, duracaoEditadaManualmente]);

  // Aulas disponíveis para o modal de lançamento
  const aulasDisponiveisModal = useMemo(() => {
    const mat = materias.find(m => m.id === materiaModalId);
    return mat ? mat.aulas : [];
  }, [materias, materiaModalId]);

  // Sincroniza primeira aula ao trocar de matéria no modal
  React.useEffect(() => {
    if (aulasDisponiveisModal.length > 0 && (!aulaModalId || !aulasDisponiveisModal.some(a => a.id === aulaModalId))) {
      setAulaModalId(aulasDisponiveisModal[0].id);
    }
  }, [materiaModalId, aulasDisponiveisModal, aulaModalId]);

  // Sincronização reativa do ritmo semanal (cross-tabs e cross-components)
  React.useEffect(() => {
    const handleConfigUpdate = () => {
      const salvo = localStorage.getItem('superestrategico_meta_aulas_semana');
      if (salvo !== null) {
        const parsed = Math.max(1, Number(salvo) || 6);
        if (parsed !== ritmoAulasSemana) {
          setRitmoAulasSemana(parsed);
        }
      }
    };
    window.addEventListener('superestrategico_config_updated', handleConfigUpdate);
    window.addEventListener('superestrategico_dashboard_config_updated', handleConfigUpdate);
    window.addEventListener('superestrategico_remote_sync', handleConfigUpdate);
    return () => {
      window.removeEventListener('superestrategico_config_updated', handleConfigUpdate);
      window.removeEventListener('superestrategico_dashboard_config_updated', handleConfigUpdate);
      window.removeEventListener('superestrategico_remote_sync', handleConfigUpdate);
    };
  }, [ritmoAulasSemana]);

  const handleAlterarRitmoAulas = (novoRitmo: number) => {
    const safe = Math.max(1, Number(novoRitmo) || 6);
    setRitmoAulasSemana(safe);
    localStorage.setItem('superestrategico_meta_aulas_semana', safe.toString());
    window.dispatchEvent(new Event('superestrategico_config_updated'));
    window.dispatchEvent(new CustomEvent('superestrategico_dashboard_config_updated', {
      detail: { meta_aulas_semana: safe }
    }));
    window.dispatchEvent(new CustomEvent('superestrategico_live_push', { detail: { scope: 'full', isExplicitUserAction: true } }));
  };

  // Alterna accordion de matéria
  const toggleAccordion = (id: string) => {
    setMateriaAbertaAccordion(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const expandirTodas = () => {
    const todos: { [id: string]: boolean } = {};
    materias.forEach(m => { todos[m.id] = true; });
    setMateriaAbertaAccordion(todos);
  };

  const recolherTodas = () => {
    setMateriaAbertaAccordion({});
  };

  // =========================================================================
  // 0. MÉTRICAS CONSOLIDADAS (FONTE ÚNICA DA VERDADE — PARIDADE 100% DASHBOARD)
  // =========================================================================
  const [ciclosFechadosBase, setCiclosFechadosBase] = useState<number>(() => {
    try {
      const saved = typeof window !== 'undefined' ? localStorage.getItem('superestrategico_edital_ciclos_fechados') : null;
      return saved ? parseInt(saved, 10) : 0;
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    const atualizarCiclosFechados = () => {
      try {
        const saved = localStorage.getItem('superestrategico_edital_ciclos_fechados');
        const parsed = saved ? parseInt(saved, 10) : 0;
        setCiclosFechadosBase(Number.isFinite(parsed) ? parsed : 0);
      } catch {
        // Ignore storage errors
      }
    };
    window.addEventListener('superestrategico_remote_sync', atualizarCiclosFechados);
    window.addEventListener('superestrategico_config_updated', atualizarCiclosFechados);
    window.addEventListener('storage', atualizarCiclosFechados);
    return () => {
      window.removeEventListener('superestrategico_remote_sync', atualizarCiclosFechados);
      window.removeEventListener('superestrategico_config_updated', atualizarCiclosFechados);
      window.removeEventListener('storage', atualizarCiclosFechados);
    };
  }, []);

  const listaRedacoes = useMemo(() => {
    if (redacoes && redacoes.length > 0) return redacoes;
    try {
      const raw = typeof window !== 'undefined' ? localStorage.getItem('superestrategico_redacoes_historico') : null;
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }, [redacoes]);

  const metricasConsolidadas = useMemo(() => {
    return calcularMetricasConsolidadas(
      materias,
      historico,
      { metaPadrao: metaAssertividade, ciclosFechadosBase },
      simulados,
      listaRedacoes
    );
  }, [materias, historico, metaAssertividade, ciclosFechadosBase, simulados, listaRedacoes]);

  // =========================================================================
  // 1. CÁLCULO GERAL E ANALÍTICO DE QUESTÕES
  // =========================================================================
  const estatisticasQuestoes = useMemo(() => {
    const totalResolvidas = metricasConsolidadas.geral.totalQuestoes;
    const totalAcertos = metricasConsolidadas.geral.totalAcertos;
    const totalErros = metricasConsolidadas.geral.totalErros;
    const taxaGlobal = metricasConsolidadas.geral.taxaAcertoGeral;

    const porMateria = materias.map(mat => {
      const consolidada = metricasConsolidadas.porMateria.find(pm => pm.id === mat.id);
      const resolvidas = consolidada ? consolidada.questoes : 0;
      const acertos = consolidada ? consolidada.acertos : 0;
      const erros = consolidada ? consolidada.erros : 0;
      const taxa = consolidada ? consolidada.taxaAcerto : 0;

      return {
        materia: mat,
        resolvidas,
        acertos,
        erros,
        taxaAcerto: taxa
      };
    });

    // Helper de reconciliação por aula (ACH-F5-08 & ACH-F11-03): reconcilia contadores da aula com o histórico de sessões
    const reconciliarQuestoesAula = (materiaId: string, aula: Aula) => {
      const matObj = materias.find(m => m.id === materiaId || casarMateriaLog(m, materiaId));
      const logsAula = (historico || []).filter(h => isLogTcuLocal(h) && (matObj ? casarMateriaLog(matObj, h.materiaId) : h.materiaId === materiaId) && h.aulaId === aula.id);
      const qResHist = logsAula.reduce((acc, l) => acc + (l.questoesResolvidas || (l as any).questoes || 0), 0);
      const qAceHist = logsAula.reduce((acc, l) => acc + (l.questoesAcertadas || (l as any).acertos || 0), 0);
      const res = Math.max(0, aula.questoesResolvidas || 0, qResHist);
      const aceBruto = qResHist >= (aula.questoesResolvidas || 0) && qResHist > 0 ? qAceHist : (aula.questoesAcertadas || 0);
      const ace = Math.min(res, Math.max(0, aceBruto));
      const err = Math.max(0, res - ace);
      const taxa = res > 0 ? Math.round((ace / res) * 100) : 0;
      return { res, ace, err, taxa };
    };

    // Helper de reconciliação analítica por tópico da aula (ACH-F15-01 / ACH-F15-02)
    const reconciliarQuestoesTopico = (materiaId: string, aula: Aula, topicoId: string) => {
      const matObj = materias.find(m => m.id === materiaId || casarMateriaLog(m, materiaId));
      const logsAula = (historico || []).filter(h => isLogTcuLocal(h) && (matObj ? casarMateriaLog(matObj, h.materiaId) : h.materiaId === materiaId) && h.aulaId === aula.id);
      
      let tQHist = 0;
      let tAHist = 0;
      let tEHist = 0;

      logsAula.forEach(l => {
        if (l.topicosQuestoes && l.topicosQuestoes[topicoId]) {
          const st = l.topicosQuestoes[topicoId];
          const a = Math.max(0, Number(st.acertos) || 0);
          const e = Math.max(0, Number(st.erros) || 0);
          const q = (st as any).resolvidas !== undefined ? Math.max(0, Number((st as any).resolvidas) || 0) : (a + e);
          tAHist += a;
          tEHist += e;
          tQHist += Math.max(q, a + e);
        } else if (l.topicoId === topicoId) {
          const a = Math.max(0, l.questoesAcertadas || 0);
          const e = Math.max(0, l.questoesErradas || 0);
          const q = Math.max(0, l.questoesResolvidas || (a + e));
          tAHist += a;
          tEHist += e;
          tQHist += q;
        } else if (aula.topicos && aula.topicos.length > 0 && !l.topicosQuestoes && !l.topicoId) {
          // Distribui equitativamente as questões do log entre os tópicos cadastrados da aula (ACH-F16-TOP)
          const numT = aula.topicos.length;
          const idxTopico = aula.topicos.findIndex(t => t.id === topicoId);
          if (idxTopico !== -1) {
            const totQ = Math.max(0, l.questoesResolvidas || ((l.questoesAcertadas || 0) + (l.questoesErradas || 0)));
            const totA = Math.max(0, l.questoesAcertadas || 0);
            const baseQ = Math.floor(totQ / numT);
            const remQ = totQ % numT;
            const qTop = baseQ + (idxTopico < remQ ? 1 : 0);

            const baseA = Math.floor(totA / numT);
            const remA = totA % numT;
            const aTop = baseA + (idxTopico < remA ? 1 : 0);

            const eTop = Math.max(0, qTop - aTop);
            tAHist += aTop;
            tEHist += eTop;
            tQHist += qTop;
          }
        }
      });

      const topicoObj = (aula.topicos || []).find(t => t.id === topicoId);
      const res = Math.max(0, topicoObj?.questoesResolvidas || 0, tQHist);
      const aceBruto = tQHist >= (topicoObj?.questoesResolvidas || 0) && tQHist > 0 ? tAHist : (topicoObj?.questoesAcertadas || 0);
      const ace = Math.min(res, Math.max(0, aceBruto));
      const err = Math.max(0, res - ace);
      const taxa = res > 0 ? Math.round((ace / res) * 100) : 0;
      return { res, ace, err, taxa };
    };

    // Identificar pontos fracos (ACH-F5-04: exclusivamente aulas com assertividade < 70% e pelo menos 4 resolvidas)
    const pontosFracos: { materia: Materia; aula: Aula; taxa: number }[] = [];
    materias.forEach(mat => {
      mat.aulas.forEach(aula => {
        const { res, taxa } = reconciliarQuestoesAula(mat.id, aula);
        if (res >= 4 && taxa < 70) {
          pontosFracos.push({ materia: mat, aula, taxa });
        }
      });
    });

    return {
      totalResolvidas,
      totalAcertos,
      totalErros,
      taxaGlobal,
      porMateria,
      pontosFracos,
      reconciliarQuestoesAula,
      reconciliarQuestoesTopico
    };
  }, [materias, historico, metricasConsolidadas]);

  // =========================================================================
  // 2. CÁLCULO GERAL E PROJEÇÕES DE AULAS
  // =========================================================================
  const estatisticasAulas = useMemo(() => {
    const totalAulasGeral = metricasConsolidadas.edital.totalAulas;
    const totalConcluidas = metricasConsolidadas.edital.aulasConcluidas;
    let totalEmAndamento = 0;
    let totalNaoIniciadas = 0;
    let totalTopicosGeral = 0;
    let totalTopicosConcluidos = 0;

    const porMateria = materias.map(mat => {
      const consolidada = metricasConsolidadas.porMateria.find(pm => pm.id === mat.id);
      const total = mat.aulas.length;
      let concluidas = 0;
      let emAndamento = 0;
      let naoIniciadas = 0;
      let totalTopicos = 0;
      let topicosConcluidos = 0;

      // ACH-F6-04: Partição exata e mutuamente exclusiva (concluidas + emAndamento + naoIniciadas === total)
      mat.aulas.forEach(a => {
        const temTopicosParciaisPendentes = Boolean(
          a.topicos &&
          a.topicos.length > 0 &&
          a.topicos.some(t => t.concluido || (t.questoesResolvidas || 0) > 0 || (t.questoesAcertadas || 0) > 0 || (t.questoesErradas || 0) > 0) &&
          a.topicos.some(t => !t.concluido)
        );
        const isConcluida = a.status === StatusAula.Concluido && !temTopicosParciaisPendentes;
        if (Array.isArray(a.topicos) && a.topicos.length > 0) {
          totalTopicos += a.topicos.length;
          topicosConcluidos += isConcluida ? a.topicos.length : a.topicos.filter(t => Boolean(t.concluido)).length;
        }
        if (isConcluida) {
          concluidas++;
        } else {
          // Isolamento estrito: apenas logs do tcu.local (nunca QConcursos ou SuperFlash) marcam aula do Edital como "Em Andamento"
          const temLogAula = historico.some(h => isLogTcuLocal(h) && casarMateriaLog(mat, h.materiaId) && h.aulaId === a.id);
          const temTopicoIniciado = Boolean(a.topicos && a.topicos.some(t => t.concluido || (t.questoesResolvidas || 0) > 0));
          const isEmAndamento =
            a.status === StatusAula.LendoPDF ||
            a.status === StatusAula.AssistindoVideo ||
            a.status === StatusAula.Revisando ||
            (a.status === StatusAula.Concluido && temTopicosParciaisPendentes) ||
            temTopicoIniciado ||
            (a.horasEstudadas || 0) > 0 ||
            (a.questoesResolvidas || 0) > 0 ||
            temLogAula;
          if (isEmAndamento) {
            emAndamento++;
          } else {
            naoIniciadas++;
          }
        }
      });

      const horas = consolidada ? consolidada.horas : mat.aulas.reduce((acc, a) => acc + (a.horasEstudadas || 0), 0);

      totalEmAndamento += emAndamento;
      totalNaoIniciadas += naoIniciadas;
      totalTopicosGeral += totalTopicos;
      totalTopicosConcluidos += topicosConcluidos;

      const percConcluido = total > 0 ? Math.round((concluidas / total) * 100) : 0;
      const percTopicosConcluido = totalTopicos > 0 ? Math.round((topicosConcluidos / totalTopicos) * 100) : percConcluido;

      return {
        materia: mat,
        total,
        concluidas,
        emAndamento,
        naoIniciadas,
        totalTopicos,
        topicosConcluidos,
        percTopicosConcluido,
        horas: parseFloat(horas.toFixed(2)),
        percConcluido
      };
    });

    const percGlobalConcluido = metricasConsolidadas.edital.percentualConcluido;
    const percGlobalTopicos = totalTopicosGeral > 0 ? Math.round((totalTopicosConcluidos / totalTopicosGeral) * 100) : percGlobalConcluido;
    const aulasRestantes = Math.max(0, totalAulasGeral - totalConcluidas);

    // Projeção de conclusão: respeita o ritmo escolhido pelo usuário e expõe o ritmo real dos últimos 7 dias como referência
    const concluidoNaSemanaReal = metricasConsolidadas.ritmo.aulasConcluidasUltimos7Dias;
    const ritmoEfetivoProjecao = Math.max(1, ritmoAulasSemana);
    const semanasNecessarias = aulasRestantes / ritmoEfetivoProjecao;
    const dataEstimadaConclusao = new Date();
    if (semanasNecessarias > 0) {
      dataEstimadaConclusao.setDate(dataEstimadaConclusao.getDate() + Math.round(semanasNecessarias * 7));
    }

    return {
      totalAulasGeral,
      totalConcluidas,
      totalEmAndamento,
      totalNaoIniciadas,
      totalTopicosGeral,
      totalTopicosConcluidos,
      percGlobalTopicos,
      aulasRestantes,
      concluidoNaSemanaReal,
      horasTotais: parseFloat(metricasConsolidadas.geral.totalHoras.toFixed(2)),
      percGlobalConcluido,
      semanasNecessarias,
      dataEstimadaConclusao: dataEstimadaConclusao.toLocaleDateString('pt-BR'),
      porMateria
    };
  }, [materias, historico, metricasConsolidadas, ritmoAulasSemana]);

  // =========================================================================
  // 3. CÁLCULO GERAL E DOMÍNIO DE FLASHCARDS (SUPERFLASH TCU FSRS-5)
  // =========================================================================
  const estatisticasFlashcards = useMemo(() => {
    const logsFlash = (historico || []).filter(l => {
      if (!l) return false;
      const isFlash = l.tipo === 'Flashcards' || String(l.id || '').startsWith('superflash_');
      if (!isFlash) return false;

      const idStr = String(l.id || '');
      // Exclui estritamente registros de simulação ou seeds antigos
      if (idStr.startsWith('log_sim_') || idStr.startsWith('sim_seeder_')) return false;

      // Requer origem comprovada do aplicativo nativo SuperFlash TCU
      const isNativeSuperFlash = (
        l.origem === 'superflash' ||
        (l as any).source === 'superflash_tcu_android' ||
        idStr.startsWith('superflash_')
      );
      return isNativeSuperFlash;
    });

    let totalSessoes = logsFlash.length;
    let questoesFlash = 0;
    let acertosFlash = 0;
    let tempoTotalMinutos = 0;

    const rawInventory: any = superflashInventory || {};

    const mapaPorMateria: { [matId: string]: { sessoes: number; minutos: number; acertos: number; totalQ: number; topicosSet: Set<string> } } = {};

    materias.forEach(m => {
      mapaPorMateria[m.id] = { sessoes: 0, minutos: 0, acertos: 0, totalQ: 0, topicosSet: new Set() };
    });

    logsFlash.forEach(l => {
      tempoTotalMinutos += (l.duracaoMinutos || 0);
      questoesFlash += (l.questoesResolvidas || 0);
      acertosFlash += (l.questoesAcertadas || 0);

      const matObj = materias.find(m => casarMateriaLog(m, l.materiaId));
      const matKey = matObj ? matObj.id : l.materiaId;

      if (mapaPorMateria[matKey]) {
        mapaPorMateria[matKey].sessoes++;
        mapaPorMateria[matKey].minutos += (l.duracaoMinutos || (l as any).tempoEstudoMinutos || 0);
        mapaPorMateria[matKey].acertos += (l.questoesAcertadas || 0);
        mapaPorMateria[matKey].totalQ += (l.questoesResolvidas || 0);
        if (l.aulaId) {
          mapaPorMateria[matKey].topicosSet.add(l.aulaId);
        }
      }
    });

    const taxaRetencaoGlobal = questoesFlash > 0 ? Math.round((acertosFlash / questoesFlash) * 100) : 0;
    let totalCardsBaralhoGlobal = 0;
    let totalTopicosL2Global = 0;

    const porMateria = materias.map(mat => {
      const dados = mapaPorMateria[mat.id] || { sessoes: 0, minutos: 0, acertos: 0, totalQ: 0, topicosSet: new Set() };
      const horas = parseFloat((dados.minutos / 60).toFixed(1));
      const taxa = dados.totalQ > 0 ? Math.round((dados.acertos / dados.totalQ) * 100) : 0;
      
      // Dados do inventário do SuperFlash TCU
      let inv: any = {};
      if (Array.isArray(rawInventory)) {
        inv = rawInventory.find((x: any) => x && (x.materiaId === mat.id || x.sigla === mat.sigla || casarMateriaLog(mat, x.materiaId))) || {};
      } else if (rawInventory && typeof rawInventory === 'object') {
        inv = rawInventory[mat.id] || 
              rawInventory[mat.sigla] || 
              rawInventory[mat.sigla?.toLowerCase()] || 
              rawInventory[mat.nome] ||
              Object.values(rawInventory).find((x: any) => x && (x.materiaId === mat.id || x.sigla === mat.sigla || casarMateriaLog(mat, x.materiaId))) || 
              {};
      }

      const canonical = SUPERFLASH_CANONICAL_L2[mat.id] || getSuperFlashCanonical(mat.id) || getSuperFlashCanonical(mat.sigla);
      const nomeSuperFlash = canonical?.nome || inv?.materiaNome || mat.nome;
      const siglaSuperFlash = canonical?.sigla || inv?.sigla || mat.sigla;

      const totalCards = (inv?.totalCards !== undefined && inv?.totalCards !== null)
        ? Math.max(0, Number(inv.totalCards))
        : (dados.totalQ > 0 ? dados.totalQ : 0);
      const topicosL3 = Array.isArray(inv?.topicosL3) ? inv.topicosL3 : [];
      const totalTopicos = (inv?.totalSubtopicosL3 !== undefined && inv?.totalSubtopicosL3 !== null)
        ? Math.max(0, Number(inv.totalSubtopicosL3))
        : (topicosL3.length > 0 ? topicosL3.length : dados.topicosSet.size);
      
      // Estabilidade FSRS-5 estrita (sem aproximações sintéticas)
      const estabilidadeFSRS = (inv?.estabilidadeMediaDias !== undefined && inv?.estabilidadeMediaDias !== null && Number(inv.estabilidadeMediaDias) > 0)
        ? `${Number(inv.estabilidadeMediaDias).toFixed(1)}d`
        : '—';

      totalCardsBaralhoGlobal += totalCards;
      totalTopicosL2Global += totalTopicos;

      let nivelDominio = 'Não Iniciado';
      let corDominio = 'text-[#64748B]';
      let badgeBg = 'bg-[#1E293B]/60 border-[#334155]';

      if (dados.totalQ > 0) {
        if (dados.sessoes >= 5 && taxa >= 85) {
          nivelDominio = 'Mestre (Consolidado)';
          corDominio = 'text-emerald-400';
          badgeBg = 'bg-emerald-950/60 border-emerald-500/40';
        } else if (dados.sessoes >= 2 && taxa >= 70) {
          nivelDominio = 'Bom (Em Fixação)';
          corDominio = 'text-[#38BDF8]';
          badgeBg = 'bg-sky-950/60 border-sky-500/40';
        } else if (dados.sessoes > 0) {
          nivelDominio = 'Necessita Reforço';
          corDominio = 'text-amber-400';
          badgeBg = 'bg-amber-950/60 border-amber-500/40';
        }
      } else if (totalCards > 0) {
        nivelDominio = 'Baralho Pronto (Aguardando SRS)';
        corDominio = 'text-blue-300';
        badgeBg = 'bg-blue-950/40 border-blue-500/30';
      }

      return {
        materia: mat,
        nomeSuperFlash,
        siglaSuperFlash,
        sessoes: dados.sessoes,
        horas,
        taxa,
        totalQ: dados.totalQ,
        totalCards,
        totalTopicos,
        topicosL3,
        estabilidadeFSRS,
        nivelDominio,
        corDominio,
        badgeBg
      };
    });

    const metaTotals = rawInventory?._meta;
    const finalTotalCardsGlobal = (metaTotals?.totalCards !== undefined && metaTotals?.totalCards !== null)
      ? Number(metaTotals.totalCards)
      : totalCardsBaralhoGlobal;
    const finalTotalTopicosGlobal = (metaTotals?.totalSubtopicosL3 !== undefined && metaTotals?.totalSubtopicosL3 !== null)
      ? Number(metaTotals.totalSubtopicosL3)
      : totalTopicosL2Global;

    return {
      totalSessoes,
      tempoHoras: parseFloat((tempoTotalMinutos / 60).toFixed(1)),
      questoesFlash,
      taxaRetencaoGlobal,
      totalCardsBaralhoGlobal: finalTotalCardsGlobal,
      totalTopicosL2Global: finalTotalTopicosGlobal,
      porMateria
    };
  }, [materias, historico, superflashInventory]);

  // =========================================================================
  // 3.1 CÁLCULO ESPECÍFICO DO QCONCURSOS (EXTENSÃO CHROME)
  // =========================================================================
  const estatisticasQConcursos = useMemo(() => {
    const logsQc = filtrarLogsQConcursosValidados(historico || []);

    let totalQuestoes = 0;
    let totalAcertos = 0;
    let totalErros = 0;
    let tempoTotalMin = 0;

    const porMateriaMap: { [matId: string]: { materia: Materia; total: number; acertos: number; erros: number; bancas: Set<string> } } = {};

    (materias || []).forEach(m => {
      if (m && m.id) {
        porMateriaMap[m.id] = { materia: m, total: 0, acertos: 0, erros: 0, bancas: new Set() };
      }
    });

    logsQc.forEach(l => {
      const q = Math.max(1, Number(l.questoesResolvidas) || 1);
      const a = Math.max(0, Number(l.questoesAcertadas) || 0);
      const e = Math.max(0, Number(l.questoesErradas) || Math.max(0, q - a));
      totalQuestoes += q;
      totalAcertos += a;
      totalErros += e;
      tempoTotalMin += (Number(l.duracaoMinutos) || 0);

      const matObj = (materias || []).find(m => casarMateriaLog(m, l.materiaId));
      const matKey = matObj ? matObj.id : String(l.materiaId || 'geral');

      if (!porMateriaMap[matKey]) {
        const isOutras = matKey === 'outras_disciplinas' || matKey === 'outras';
        porMateriaMap[matKey] = {
          materia: {
            id: matKey,
            sigla: isOutras ? 'EXT' : (matKey === 'geral' ? 'QC' : matKey.slice(0, 3).toUpperCase()),
            nome: isOutras ? 'Outras Disciplinas (Fora do Edital TCU)' : (matKey === 'geral' ? 'QConcursos Geral' : (matKey.charAt(0).toUpperCase() + matKey.slice(1))),
            cor: isOutras ? '#A855F7' : '#38BDF8',
            aulas: []
          } as Materia,
          total: 0,
          acertos: 0,
          erros: 0,
          bancas: new Set()
        };
      }

      porMateriaMap[matKey].total += q;
      porMateriaMap[matKey].acertos += a;
      porMateriaMap[matKey].erros += e;
      if (l.banca && l.banca !== 'Desconhecida' && l.banca !== 'Banca') {
        porMateriaMap[matKey].bancas.add(l.banca);
      } else if (l.comentarios) {
        const matchBanca = l.comentarios.match(/\[(.*?)\]/);
        if (matchBanca) porMateriaMap[matKey].bancas.add(matchBanca[1]);
      }
    });

    const editalAnalytics = analisarQConcursosPorEdital(materias || [], historico || []);
    const taxaGlobal = totalQuestoes > 0 ? Math.round((totalAcertos / totalQuestoes) * 100) : 0;
    const listaPorMateria = Object.values(porMateriaMap)
      .filter(item => Boolean(item && item.materia))
      .map(item => ({
        ...item,
        taxa: item.total > 0 ? Math.round((item.acertos / item.total) * 100) : 0,
        bancasStr: Array.from(item.bancas).join(', ') || '—',
        edital: editalAnalytics.porMateria[item.materia.id] || null
      }))
      .sort((a, b) => b.total - a.total);

    return {
      totalQuestoes,
      totalAcertos,
      totalErros,
      taxaGlobal,
      tempoHoras: parseFloat((tempoTotalMin / 60).toFixed(2)),
      listaPorMateria,
      recentes: [...logsQc]
        .sort((a, b) => new Date(b.data || 0).getTime() - new Date(a.data || 0).getTime())
        .slice(0, 50)
    };
  }, [materias, historico]);

  // =========================================================================
  // 4. SUBMISSÃO DO LANÇAMENTO MANUAL DE QUESTÕES
  // =========================================================================
  const handleSalvarLancamentoManual = (e: React.FormEvent) => {
    e.preventDefault();

    const mat = materias.find(m => m.id === materiaModalId);
    if (!mat) {
      alert('Selecione uma matéria válida.');
      return;
    }

    const aula = mat.aulas.find(a => a.id === aulaModalId);
    if (!aula) {
      alert('Selecione uma aula válida.');
      return;
    }

    const acertos = Math.max(0, Number(qtdAcertos) || 0);
    const erros = Math.max(0, Number(qtdErros) || 0);
    const totalNovas = acertos + erros;

    if (totalNovas === 0) {
      alert('Informe ao menos 1 questão (acerto ou erro).');
      return;
    }

    const duracaoFinal = Math.max(0, Number(duracaoMinutosModal) || 0);

    // 1. Adicionar Log no Histórico da Sessão
    // NOTA DE AUDITORIA (ACH-01): onAdicionarLog já incrementa a aula de forma atômica no App.tsx.
    // Invocação prévia de onAtualizarAula causava dupla contagem na mesma aula.
    const novoLog: Omit<LogSessao, 'id'> = {
      data: new Date(dataResolucao + 'T12:00:00').toISOString(),
      materiaId: materiaModalId,
      aulaId: aulaModalId,
      duracaoMinutos: duracaoFinal,
      questoesResolvidas: totalNovas,
      questoesAcertadas: acertos,
      questoesErradas: erros,
      tipo: 'Questões',
      comentarios: observacoesModal.trim() || `Lançamento manual: ${acertos} acertos e ${erros} erros.`
    };

    onAdicionarLog(novoLog);

    setFeedbackSucesso(`✅ Registradas ${totalNovas} questões (${acertos} acertos, ${erros} erros) em [${mat.sigla}] ${aula.titulo}!`);
    setTimeout(() => setFeedbackSucesso(''), 4500);

    setQtdAcertos(0);
    setQtdErros(0);
    setDuracaoMinutosModal(0);
    setDuracaoEditadaManualmente(false);
    setObservacoesModal('');
    setModalManualAberto(false);
  };

  const materiasFiltradas = useMemo(() => {
    return materias.filter(m => {
      const bateFiltro = materiaSelecionadaId === 'todas' || m.id === materiaSelecionadaId;
      const bateBusca = !busca.trim() || 
        m.nome.toLowerCase().includes(busca.toLowerCase()) || 
        m.sigla.toLowerCase().includes(busca.toLowerCase()) ||
        m.aulas.some(a => a.titulo.toLowerCase().includes(busca.toLowerCase()));
      return bateFiltro && bateBusca;
    });
  }, [materias, materiaSelecionadaId, busca]);

  return (
    <div className="space-y-6" id="estatisticas-desempenho-view">
      
      {/* HEADER PRINCIPAL COM DESIGN PREMIUM */}
      <div className="bg-gradient-to-r from-[#0F172A] via-[#131E35] to-[#0F172A] border border-[#1E293B] rounded-xl p-5 sm:p-6 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-[#C5A059]/10 border border-[#C5A059]/30 text-[#C5A059] rounded-lg shadow-inner">
              <BarChart3 size={28} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl sm:text-2xl font-bold font-display text-white tracking-wide">
                  Central de Estatísticas & Inteligência
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#C5A059]/20 text-[#C5A059] border border-[#C5A059]/30 font-bold uppercase tracking-widest">
                  TCU Analytics
                </span>
              </div>
              <p className="text-xs text-[#94A3B8] font-sans mt-0.5">
                Monitoramento avançado de questões, projeções de fechamento do edital e domínio por disciplina
              </p>
            </div>
          </div>
        </div>

        {/* Ações de Lançamento e Meta */}
        <div className="flex items-center gap-3 w-full md:w-auto">
          <button
            onClick={() => {
              setDuracaoEditadaManualmente(false);
              setModalManualAberto(true);
            }}
            className="w-full sm:w-auto px-4 py-2.5 bg-gradient-to-r from-[#C5A059] to-[#D4AF37] hover:from-[#B38F46] hover:to-[#C5A059] text-[#0C0E12] rounded-lg font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg cursor-pointer transform active:scale-95 touch-manipulation min-h-[42px] sm:min-h-0"
          >
            <PlusCircle size={16} />
            Lançar Questões Manualmente
          </button>
        </div>
      </div>

      {/* FEEDBACK TOAST */}
      {feedbackSucesso && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          className="bg-emerald-950/80 border border-emerald-500/40 text-emerald-200 px-4 py-3 rounded-lg text-xs flex items-center justify-between shadow-xl"
        >
          <span>{feedbackSucesso}</span>
          <button onClick={() => setFeedbackSucesso('')} className="text-emerald-400 hover:text-white">
            <X size={14} />
          </button>
        </motion.div>
      )}

      {/* SUB-NAVEGAÇÃO POR ABAS COM TRANSIÇÃO */}
      <div className="flex border-b border-[#1E293B] gap-2 overflow-x-auto no-scrollbar touch-pan-x">
        <button
          onClick={() => setSubAba('questoes')}
          className={`min-h-[44px] px-4 sm:px-5 py-2.5 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2.5 transition-all border-b-2 cursor-pointer shrink-0 whitespace-nowrap touch-manipulation active:scale-95 ${
            subAba === 'questoes'
              ? 'border-[#C5A059] text-white bg-[#0F172A]/80 shadow-md'
              : 'border-transparent text-[#64748B] hover:text-[#C5A059]'
          }`}
        >
          <Target size={16} className={subAba === 'questoes' ? 'text-[#C5A059]' : ''} />
          1. Questões & Assertividade
        </button>

        <button
          onClick={() => setSubAba('aulas')}
          className={`min-h-[44px] px-4 sm:px-5 py-2.5 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2.5 transition-all border-b-2 cursor-pointer shrink-0 whitespace-nowrap touch-manipulation active:scale-95 ${
            subAba === 'aulas'
              ? 'border-[#C5A059] text-white bg-[#0F172A]/80 shadow-md'
              : 'border-transparent text-[#64748B] hover:text-[#C5A059]'
          }`}
        >
          <BookOpen size={16} className={subAba === 'aulas' ? 'text-[#C5A059]' : ''} />
          2. Aulas & Projeção do Edital
        </button>

        <button
          onClick={() => setSubAba('flashcards')}
          className={`min-h-[44px] px-4 sm:px-5 py-2.5 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2.5 transition-all border-b-2 cursor-pointer shrink-0 whitespace-nowrap touch-manipulation active:scale-95 ${
            subAba === 'flashcards'
              ? 'border-[#C5A059] text-white bg-[#0F172A]/80 shadow-md'
              : 'border-transparent text-[#64748B] hover:text-[#C5A059]'
          }`}
        >
          <Zap size={16} className={subAba === 'flashcards' ? 'text-[#C5A059]' : ''} />
          3. Flashcards & Retenção
        </button>

        <button
          onClick={() => setSubAba('qconcursos')}
          className={`min-h-[44px] px-4 sm:px-5 py-2.5 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2.5 transition-all border-b-2 cursor-pointer shrink-0 whitespace-nowrap touch-manipulation active:scale-95 ${
            subAba === 'qconcursos'
              ? 'border-[#C5A059] text-white bg-[#0F172A]/80 shadow-md'
              : 'border-transparent text-[#64748B] hover:text-[#C5A059]'
          }`}
        >
          <Database size={16} className={subAba === 'qconcursos' ? 'text-[#C5A059]' : ''} />
          4. QConcursos (Extensão)
        </button>
      </div>

      {/* =========================================================================
          SUB-ABA 1: QUESTÕES & ASSERTIVIDADE
      ========================================================================= */}
      {subAba === 'questoes' && (
        <motion.div 
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="space-y-6"
        >
          {/* CARDS GLOBAIS DE QUESTÕES */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
            <div className="bg-[#0F172A] border border-[#1E293B] rounded-xl p-4 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/5 rounded-full blur-xl pointer-events-none" />
              <span className="text-[10px] text-[#94A3B8] uppercase font-mono tracking-wider block">Total Resolvidas</span>
              <span className="text-2xl sm:text-3xl font-bold font-mono text-white mt-1 block">
                {estatisticasQuestoes.totalResolvidas.toLocaleString('pt-BR')}
              </span>
              <span className="text-[10px] text-[#64748B] font-sans mt-0.5 block">17 Matérias TCU</span>
            </div>

            <div className="bg-[#0F172A] border border-emerald-500/20 rounded-xl p-4 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/10 rounded-full blur-xl pointer-events-none" />
              <span className="text-[10px] text-emerald-400 uppercase font-mono tracking-wider block">Total Acertos</span>
              <span className="text-2xl sm:text-3xl font-bold font-mono text-emerald-400 mt-1 block">
                {estatisticasQuestoes.totalAcertos.toLocaleString('pt-BR')}
              </span>
              <span className="text-[10px] text-emerald-500/80 font-sans mt-0.5 block">Gabaritos corretos</span>
            </div>

            <div className="bg-[#0F172A] border border-rose-500/20 rounded-xl p-4 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 w-24 h-24 bg-rose-500/10 rounded-full blur-xl pointer-events-none" />
              <span className="text-[10px] text-rose-400 uppercase font-mono tracking-wider block">Total Erros</span>
              <span className="text-2xl sm:text-3xl font-bold font-mono text-rose-400 mt-1 block">
                {estatisticasQuestoes.totalErros.toLocaleString('pt-BR')}
              </span>
              <span className="text-[10px] text-rose-500/80 font-sans mt-0.5 block">Revisão prioritária</span>
            </div>

            <div className="bg-[#0F172A] border border-[#C5A059]/30 rounded-xl p-4 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 w-24 h-24 bg-[#C5A059]/10 rounded-full blur-xl pointer-events-none" />
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-[#C5A059] uppercase font-mono tracking-wider block">Assertividade Global</span>
                <span className="text-[9px] text-[#94A3B8] font-mono">Meta: {metaAssertividade}%</span>
              </div>
              <span className="text-2xl sm:text-3xl font-bold font-mono text-[#C5A059] mt-1 block">
                {estatisticasQuestoes.taxaGlobal}%
              </span>
              <div className="w-full bg-[#1E293B] h-2 rounded-full mt-2 overflow-hidden">
                <div 
                  className={`h-full transition-all duration-500 ${
                    estatisticasQuestoes.taxaGlobal >= metaAssertividade ? 'bg-emerald-500' : (estatisticasQuestoes.taxaGlobal >= 65 ? 'bg-[#38BDF8]' : 'bg-rose-500')
                  }`}
                  style={{ width: `${estatisticasQuestoes.taxaGlobal}%` }}
                />
              </div>
            </div>
          </div>

          {/* GRÁFICO COMPARATIVO VETORIAL SVG POR MATÉRIA */}
          <div className="bg-[#0F172A] border border-[#1E293B] rounded-xl p-5 shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1E293B] pb-3">
              <div>
                <h3 className="text-sm font-bold uppercase font-mono text-white tracking-wider flex items-center gap-2">
                  <BarChart3 size={16} className="text-[#C5A059]" />
                  Gráfico de Aproveitamento por Matéria vs Meta TCU ({metaAssertividade}%)
                </h3>
                <p className="text-[11px] text-[#94A3B8]">
                  Barras comparativas calculadas em tempo real com base nas questões resolvidas em cada disciplina
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#64748B] font-mono">Ajustar Meta:</span>
                <input 
                  type="number"
                  inputMode="numeric"
                  min="50"
                  max="100"
                  value={metaAssertividadeInput}
                  onChange={e => handleAlterarMetaAssertividade(e.target.value, false)}
                  onBlur={e => handleAlterarMetaAssertividade(e.target.value, true)}
                  className="w-16 min-h-[38px] p-2 bg-[#0C0E12] border border-[#1E293B] rounded text-center text-xs font-mono text-[#C5A059] font-bold focus:outline-none touch-manipulation"
                />
                <span className="text-xs text-[#C5A059]">%</span>
              </div>
            </div>

            {/* GRÁFICO SVG BARRAS HORIZONTAIS DINÂMICAS */}
            <div className="space-y-3 pt-2">
              {estatisticasQuestoes.porMateria.map(item => {
                const perc = item.taxaAcerto;
                const metaMateria = item.materia.metaAcertos !== undefined
                  ? item.materia.metaAcertos
                  : (['CEX', 'AFO', 'AUD'].includes(item.materia.sigla) ? 95 : metaAssertividade);
                const acimaMeta = perc >= metaMateria;
                const semDados = item.resolvidas === 0;

                return (
                  <div key={item.materia.id} className="group">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <div className="flex items-center gap-2 min-w-0 flex-1 mr-2">
                        <span className="w-12 font-mono font-bold text-[10px] text-[#C5A059] bg-[#C5A059]/10 border border-[#C5A059]/20 px-1 py-0.5 rounded text-center shrink-0">
                          {item.materia.sigla}
                        </span>
                        <span className="font-semibold text-white group-hover:text-[#C5A059] transition-colors truncate min-w-0">
                          {item.materia.nome}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 font-mono text-xs shrink-0">
                        <span className="text-[#64748B] text-[11px] hidden sm:inline">
                          {item.acertos}/{item.resolvidas} certas (Meta: {metaMateria}%)
                        </span>
                        <span className={`font-bold ${semDados ? 'text-[#64748B]' : (acimaMeta ? 'text-emerald-400' : (perc >= 65 ? 'text-[#38BDF8]' : 'text-rose-400'))}`}>
                          {semDados ? 'Sem questões' : `${perc}%`}
                        </span>
                      </div>
                    </div>

                    {/* Barra de Progresso SVG Estilizada */}
                    <div className="w-full bg-[#0C0E12] h-3 rounded-full overflow-hidden border border-[#1E293B] relative">
                      {/* Marcador da Meta Específica da Matéria */}
                      <div 
                        className="absolute top-0 bottom-0 w-0.5 bg-[#C5A059] z-10 opacity-70"
                        style={{ left: `${metaMateria}%` }}
                        title={`Meta TCU (${item.materia.sigla}): ${metaMateria}%`}
                      />
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${perc}%` }}
                        transition={{ duration: 0.6, ease: 'easeOut' }}
                        className={`h-full ${
                          semDados ? 'bg-transparent' : (acimaMeta ? 'bg-gradient-to-r from-emerald-600 to-emerald-400' : (perc >= 65 ? 'bg-gradient-to-r from-sky-600 to-sky-400' : 'bg-gradient-to-r from-rose-600 to-rose-400'))
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* DIAGNÓSTICO DE PONTOS FRACOS (ALERTAS INTELIGENTES) */}
          {estatisticasQuestoes.pontosFracos.length > 0 && (
            <div className="bg-rose-950/20 border border-rose-500/30 rounded-xl p-4 sm:p-5">
              <div className="flex items-center gap-2 mb-3 text-rose-400 font-bold uppercase font-mono text-xs">
                <AlertTriangle size={16} />
                Radar de Pontos Fracos (Aulas que precisam de revisão urgente)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                {estatisticasQuestoes.pontosFracos.slice(0, 6).map((pf, idx) => (
                  <div key={idx} className="bg-[#0C0E12] border border-rose-500/20 rounded-lg p-3 flex items-center justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0 mb-0.5">
                        <span className="text-[10px] font-mono px-1.5 py-0.5 bg-rose-500/20 text-rose-300 rounded font-bold shrink-0">
                          {pf.materia.sigla}
                        </span>
                        <span className="text-xs font-semibold text-white truncate min-w-0" title={pf.aula.titulo}>{pf.aula.titulo}</span>
                      </div>
                      <div className="text-[10px] text-[#94A3B8] font-mono">
                        {pf.aula.questoesAcertadas}/{pf.aula.questoesResolvidas} acertos ({pf.aula.questoesErradas} erros)
                      </div>
                    </div>
                    <span className="text-xs font-mono font-bold text-rose-400 bg-rose-950/60 px-2 py-1 rounded shrink-0">
                      {pf.taxa}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* BARRA DE FILTROS & AÇÕES */}
          <div className="bg-[#0F172A] border border-[#1E293B] rounded-xl p-3 sm:p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shadow-sm">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="text"
                  value={busca}
                  onChange={e => setBusca(e.target.value)}
                  placeholder="Buscar matéria ou aula..."
                  className="w-full min-h-[42px] sm:min-h-0 pl-9 pr-3 py-2 bg-[#0C0E12] border border-[#1E293B] rounded-lg text-xs text-[#E2E8F0] placeholder-[#64748B] focus:border-[#C5A059] focus:outline-none"
                />
              </div>

              <select
                value={materiaSelecionadaId}
                onChange={e => setMateriaSelecionadaId(e.target.value)}
                className="w-full sm:w-auto min-h-[42px] sm:min-h-0 py-2 px-3 bg-[#0C0E12] border border-[#1E293B] rounded-lg text-xs text-[#E2E8F0] focus:border-[#C5A059] focus:outline-none cursor-pointer"
              >
                <option value="todas">Todas as Matérias (17)</option>
                {materias.map(m => (
                  <option key={m.id} value={m.id}>[{m.sigla}] {m.nome}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button
                onClick={expandirTodas}
                className="flex-1 sm:flex-none min-h-[38px] px-3.5 py-1.5 bg-[#1E293B] hover:bg-[#283548] text-[#94A3B8] hover:text-white rounded text-[11px] font-mono transition-all cursor-pointer touch-manipulation active:scale-95 flex items-center justify-center"
              >
                Expandir Todas
              </button>
              <button
                onClick={recolherTodas}
                className="flex-1 sm:flex-none min-h-[38px] px-3.5 py-1.5 bg-[#1E293B] hover:bg-[#283548] text-[#94A3B8] hover:text-white rounded text-[11px] font-mono transition-all cursor-pointer touch-manipulation active:scale-95 flex items-center justify-center"
              >
                Recolher
              </button>
            </div>
          </div>

          {/* LISTA HIERÁRQUICA: MATÉRIAS E AULAS COM MINI-GRÁFICOS */}
          <div className="space-y-4">
            {materiasFiltradas.map(materia => {
              const statMat = estatisticasQuestoes.porMateria.find(pm => pm.materia.id === materia.id) || {
                resolvidas: 0,
                acertos: 0,
                erros: 0,
                taxaAcerto: 0
              };
              const isAberta = !!materiaAbertaAccordion[materia.id];

              // Questões oriundas de simulados nesta matéria (ACH-F13-06)
              const simQuestoesMat = (simulados || []).reduce((acc, sim) => {
                const perf = sim.desempenhoPorMateria?.[materia.id];
                return acc + (perf?.questoes || 0);
              }, 0);

              return (
                <div key={materia.id} className="bg-[#0F172A] border border-[#1E293B] rounded-xl overflow-hidden shadow-sm">
                  {/* Cabeçalho Accordion */}
                  <div
                    role="button"
                    tabIndex={0}
                    aria-expanded={isAberta}
                    onClick={() => toggleAccordion(materia.id)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleAccordion(materia.id); } }}
                    className="p-4 bg-[#1E293B]/40 hover:bg-[#1E293B]/70 cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors touch-manipulation active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-bold px-2 py-1 bg-[#C5A059]/20 border border-[#C5A059]/30 text-[#C5A059] rounded shrink-0">
                        {materia.sigla}
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-bold text-sm text-white truncate">{materia.nome}</h3>
                        <span className="text-[11px] text-[#64748B]">{materia.aulas.length} aulas cadastradas</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5 sm:gap-6 w-full md:w-auto">
                      <div className="text-right">
                        <span className="text-[10px] text-[#94A3B8] block uppercase font-mono">Resolvidas</span>
                        <span className="text-xs font-mono font-bold text-white">
                          {statMat.resolvidas}
                          {simQuestoesMat > 0 && (
                            <span className="text-[9px] text-[#64748B] block font-sans font-normal">
                              ({Math.max(0, statMat.resolvidas - simQuestoesMat)} aulas + {simQuestoesMat} sim)
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-emerald-400 block uppercase font-mono">Acertos</span>
                        <span className="text-xs font-mono font-bold text-emerald-400">{statMat.acertos}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-rose-400 block uppercase font-mono">Erros</span>
                        <span className="text-xs font-mono font-bold text-rose-400">{statMat.erros}</span>
                      </div>
                      <div className="text-right min-w-[75px]">
                        <span className="text-[10px] text-[#C5A059] block uppercase font-mono">Aproveitamento</span>
                        {(() => {
                          const metaMatAccordion = materia.metaAcertos !== undefined
                            ? materia.metaAcertos
                            : (['CEX', 'AFO', 'AUD'].includes(materia.sigla) ? 95 : metaAssertividade);
                          return (
                            <span className={`text-xs font-mono font-bold ${
                              statMat.taxaAcerto >= metaMatAccordion ? 'text-emerald-400' : (statMat.taxaAcerto >= 65 ? 'text-[#38BDF8]' : (statMat.resolvidas === 0 ? 'text-[#64748B]' : 'text-rose-400'))
                            }`}>
                              {statMat.resolvidas === 0 ? '—' : `${statMat.taxaAcerto}%`}
                            </span>
                          );
                        })()}
                      </div>

                      <div className="text-[#64748B] p-1 flex items-center justify-center">
                        {isAberta ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                      </div>
                    </div>
                  </div>

                  {/* Tabela de Aulas com Mini-Gráfico */}
                  {isAberta && (
                    <div className="relative border-t border-[#1E293B]">
                      {/* MOB-UI-02: Indicador tátil de rolagem horizontal em telas móveis */}
                      <div className="md:hidden flex items-center justify-between px-3 py-1.5 bg-[#0C0E12] border-b border-[#1E293B]/60 text-[10px] font-mono text-[#64748B]">
                        <span>↔️ Deslize para ver métricas</span>
                        <span className="text-[#C5A059] font-bold">Ações à direita ➔</span>
                      </div>
                      <div className="overflow-x-auto touch-pan-x">
                        <table className="w-full min-w-[620px] text-left text-xs">
                        <thead className="bg-[#0C0E12] text-[#94A3B8] uppercase font-mono text-[10px] border-b border-[#1E293B]">
                          <tr>
                            <th className="py-2.5 px-3 sm:px-4 sticky left-0 z-20 bg-[#0C0E12] border-r border-[#1E293B]/80 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.7)] min-w-[170px] sm:min-w-0">
                              Aula / Tópico Oficial TCU
                            </th>
                            <th className="py-2.5 px-3 text-center">Status</th>
                            <th className="py-2.5 px-3 text-right">Resolvidas</th>
                            <th className="py-2.5 px-3 text-right">Acertos</th>
                            <th className="py-2.5 px-3 text-right">Erros</th>
                            <th className="py-2.5 px-4 text-right">Aproveitamento</th>
                            <th className="py-2.5 px-3 text-center">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1E293B]/60">
                          {materia.aulas.map(aula => {
                            const { res, ace, err, taxa } = estatisticasQuestoes.reconciliarQuestoesAula(materia.id, aula);
                            const temTopicos = Array.isArray(aula.topicos) && aula.topicos.length > 0;
                            const isTopicosAberto = !!aulasAbertasTopicos[aula.id];

                            return (
                              <Fragment key={aula.id}>
                                <tr className="hover:bg-[#1E293B]/20 transition-colors">
                                  <td className="py-3 px-3 sm:px-4 font-sans text-white sticky left-0 z-10 bg-[#0F172A] border-r border-[#1E293B]/80 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.7)] min-w-[170px] sm:min-w-0">
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0 flex-1">
                                        <div className="font-semibold text-[#E2E8F0] line-clamp-2 text-xs" title={aula.titulo}>{aula.titulo}</div>
                                        <div className="text-[10px] text-[#64748B] font-mono">Código: {aula.id}</div>
                                      </div>
                                      {temTopicos && (
                                        <button
                                          type="button"
                                          onClick={() => toggleTopicosAula(aula.id)}
                                          className="inline-flex items-center gap-1.5 px-2.5 py-1 mt-0.5 rounded bg-[#1E293B] hover:bg-[#38BDF8]/20 hover:text-[#38BDF8] text-[#94A3B8] text-[11px] sm:text-[10px] font-mono transition-all cursor-pointer shrink-0 min-h-[32px] sm:min-h-0 touch-manipulation active:scale-95"
                                          title={isTopicosAberto ? "Ocultar detalhamento de tópicos" : "Ver detalhamento por tópico"}
                                        >
                                          {isTopicosAberto ? <ChevronUp className="w-3.5 h-3.5 text-[#38BDF8]" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                          <span>{isTopicosAberto ? 'Fechar' : `Tópicos (${aula.topicos!.length})`}</span>
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                  <td className="py-3 px-3 text-center">
                                    <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-mono ${
                                      aula.status === StatusAula.Concluido ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/30' :
                                      aula.status === StatusAula.LendoPDF ? 'bg-sky-950 text-sky-400 border border-sky-500/30' :
                                      aula.status === StatusAula.AssistindoVideo ? 'bg-amber-950 text-amber-400 border border-amber-500/30' :
                                      aula.status === StatusAula.Revisando ? 'bg-purple-950 text-purple-400 border border-purple-500/30' :
                                      'bg-slate-900 text-slate-500'
                                    }`}>
                                      {aula.status || 'Não Iniciado'}
                                    </span>
                                  </td>
                                  <td className="py-3 px-3 text-right font-mono text-white font-bold">{res}</td>
                                  <td className="py-3 px-3 text-right font-mono text-emerald-400 font-bold">{ace}</td>
                                  <td className="py-3 px-3 text-right font-mono text-rose-400 font-bold">{err}</td>
                                  <td className="py-3 px-4 text-right">
                                    {(() => {
                                      const metaAula = materia.metaAcertos !== undefined
                                        ? materia.metaAcertos
                                        : (['CEX', 'AFO', 'AUD'].includes(materia.sigla) ? 95 : metaAssertividade);
                                      return (
                                        <div className="flex items-center justify-end gap-2">
                                          <div className="w-20 bg-[#1E293B] h-2 rounded-full overflow-hidden hidden sm:block">
                                            <div 
                                              className={`h-full ${
                                                taxa >= metaAula ? 'bg-emerald-400' : (taxa >= 65 ? 'bg-[#38BDF8]' : (res === 0 ? 'bg-transparent' : 'bg-rose-400'))
                                              }`}
                                              style={{ width: `${taxa}%` }}
                                            />
                                          </div>
                                          <span className={`font-mono font-bold ${
                                            taxa >= metaAula ? 'text-emerald-400' : (taxa >= 65 ? 'text-[#38BDF8]' : (res === 0 ? 'text-[#64748B]' : 'text-rose-400'))
                                          }`}>
                                            {res > 0 ? `${taxa}%` : '—'}
                                          </span>
                                        </div>
                                      );
                                    })()}
                                  </td>
                                  <td className="py-3 px-3 text-center">
                                    <button
                                      onClick={() => {
                                        setMateriaModalId(materia.id);
                                        setAulaModalId(aula.id);
                                        setModalManualAberto(true);
                                      }}
                                      className="min-h-[38px] sm:min-h-0 min-w-[64px] px-3 py-1.5 bg-[#1E293B] hover:bg-[#C5A059]/20 hover:text-[#C5A059] text-[#94A3B8] rounded text-xs sm:text-[10px] font-mono transition-colors cursor-pointer active:scale-95 touch-manipulation inline-flex items-center justify-center font-semibold"
                                      title="Lançar questões nesta aula"
                                    >
                                      + Lançar
                                    </button>
                                  </td>
                                </tr>

                                {/* Sub-painel detalhado de tópicos com soma acumulada contínua multiciclos (ACH-F15-01) */}
                                {isTopicosAberto && temTopicos && (
                                  <tr className="bg-[#0B0F17]/95 border-b border-[#1E293B]">
                                    <td colSpan={7} className="p-2 sm:p-4">
                                      <div className="bg-[#0D131F] border border-[#1E293B] rounded-lg p-2.5 sm:p-3 space-y-2 sticky left-0 max-w-[calc(100vw-2.5rem)] sm:max-w-none shadow-md">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between text-[11px] font-mono text-[#94A3B8] border-b border-[#1E293B]/70 pb-2 gap-1">
                                          <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                                            <Layers className="w-3.5 h-3.5 text-[#38BDF8]" />
                                            Detalhamento por Tópico Oficial ({aula.topicos!.length} tópicos cadastrados)
                                          </span>
                                          <span className="text-[10px] text-slate-500">
                                            Soma acumulada contínua multiciclos
                                          </span>
                                        </div>
                                        <div className="space-y-1.5">
                                          {aula.topicos!.map(topico => {
                                            const { res: tRes, ace: tAce, err: tErr, taxa: tTaxa } = estatisticasQuestoes.reconciliarQuestoesTopico(materia.id, aula, topico.id);
                                            const metaAula = materia.metaAcertos !== undefined
                                              ? materia.metaAcertos
                                              : (['CEX', 'AFO', 'AUD'].includes(materia.sigla) ? 95 : metaAssertividade);

                                            return (
                                              <div
                                                key={topico.id}
                                                className="flex flex-col sm:flex-row sm:items-center justify-between p-2 sm:p-2.5 rounded bg-[#131B2E]/60 border border-[#1E293B]/50 hover:border-slate-700 transition-colors gap-2"
                                              >
                                                <div className="flex-1 min-w-0">
                                                  <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#1E293B] text-slate-400">
                                                      Tópico {topico.ordem}
                                                    </span>
                                                    {topico.concluido && (
                                                      <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-emerald-950/80 text-emerald-400 border border-emerald-500/30">
                                                        ✓ Concluído
                                                      </span>
                                                    )}
                                                    <span className="text-xs font-medium text-slate-200">
                                                      {topico.titulo}
                                                    </span>
                                                  </div>
                                                  {topico.paginaInicio !== undefined && topico.paginaFim !== undefined && (
                                                    <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                                                      Páginas {topico.paginaInicio} a {topico.paginaFim}
                                                    </div>
                                                  )}
                                                </div>

                                                <div className="flex items-center gap-3 sm:gap-4 text-xs font-mono shrink-0 justify-between sm:justify-end">
                                                  <div className="flex items-center gap-2.5 text-[11px]">
                                                    <span className="text-slate-400">Res: <strong className="text-white font-bold">{tRes}</strong></span>
                                                    <span className="text-slate-400">Acertos: <strong className="text-emerald-400 font-bold">{tAce}</strong></span>
                                                    <span className="text-slate-400">Erros: <strong className="text-rose-400 font-bold">{tErr}</strong></span>
                                                  </div>

                                                  <div className="flex items-center gap-1.5 w-24 sm:w-28 justify-end">
                                                    <div className="w-14 sm:w-16 bg-[#1E293B] h-1.5 rounded-full overflow-hidden hidden sm:block">
                                                      <div
                                                        className={`h-full ${
                                                          tTaxa >= metaAula ? 'bg-emerald-400' : (tTaxa >= 65 ? 'bg-[#38BDF8]' : (tRes === 0 ? 'bg-transparent' : 'bg-rose-400'))
                                                        }`}
                                                        style={{ width: `${tTaxa}%` }}
                                                      />
                                                    </div>
                                                    <span className={`text-[11px] font-bold ${
                                                      tTaxa >= metaAula ? 'text-emerald-400' : (tTaxa >= 65 ? 'text-[#38BDF8]' : (tRes === 0 ? 'text-[#64748B]' : 'text-rose-400'))
                                                    }`}>
                                                      {tRes > 0 ? `${tTaxa}%` : '—'}
                                                    </span>
                                                  </div>
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* =========================================================================
          SUB-ABA 2: AULAS & PROJEÇÃO DO EDITAL
      ========================================================================= */}
      {subAba === 'aulas' && (
        <motion.div 
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="space-y-6"
        >
          {/* CARDS GLOBAIS DE AULAS */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
            <div className="bg-[#0F172A] border border-[#1E293B] rounded-xl p-4 shadow-sm">
              <span className="text-[10px] text-[#94A3B8] uppercase font-mono tracking-wider block">Total de Aulas</span>
              <span className="text-2xl sm:text-3xl font-bold font-mono text-white mt-1 block">
                {estatisticasAulas.totalAulasGeral}
              </span>
              <span className="text-[10px] text-[#64748B] font-sans mt-0.5 block">17 matérias TCU</span>
            </div>

            <div className="bg-[#0F172A] border border-emerald-500/20 rounded-xl p-4 shadow-sm">
              <span className="text-[10px] text-emerald-400 uppercase font-mono tracking-wider block">Aulas Concluídas</span>
              <span className="text-2xl sm:text-3xl font-bold font-mono text-emerald-400 mt-1 block">
                {estatisticasAulas.totalConcluidas}
              </span>
              <span className="text-[10px] text-emerald-500/80 font-sans mt-0.5 block">
                {estatisticasAulas.percGlobalConcluido}% aulas · {estatisticasAulas.totalTopicosConcluidos}/{estatisticasAulas.totalTopicosGeral} tópicos ({estatisticasAulas.percGlobalTopicos}%)
              </span>
            </div>

            <div className="bg-[#0F172A] border border-sky-500/20 rounded-xl p-4 shadow-sm">
              <span className="text-[10px] text-sky-400 uppercase font-mono tracking-wider block">Em Andamento</span>
              <span className="text-2xl sm:text-3xl font-bold font-mono text-sky-400 mt-1 block">
                {estatisticasAulas.totalEmAndamento}
              </span>
              <span className="text-[10px] text-sky-500/80 font-sans mt-0.5 block">PDF ou Vídeo ativo</span>
            </div>

            <div className="bg-[#0F172A] border border-[#C5A059]/30 rounded-xl p-4 shadow-sm">
              <span className="text-[10px] text-[#C5A059] uppercase font-mono tracking-wider block">Horas Acumuladas</span>
              <span className="text-2xl sm:text-3xl font-bold font-mono text-[#C5A059] mt-1 block">
                {estatisticasAulas.horasTotais.toFixed(2)}h
              </span>
              <span className="text-[10px] text-[#64748B] font-sans mt-0.5 block">Tempo líquido registrado</span>
            </div>
          </div>

          {/* CALCULADORA DE PROJEÇÃO DE RETA FINAL */}
          <div className="bg-gradient-to-r from-[#0F172A] to-[#1E293B]/70 border border-[#C5A059]/30 rounded-xl p-5 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1E293B] pb-3">
              <div className="flex items-center gap-2.5">
                <Compass size={22} className="text-[#C5A059]" />
                <div>
                  <h3 className="text-sm font-bold uppercase font-mono text-white tracking-wider">
                    Calculadora & Projeção de Fechamento do Edital
                  </h3>
                  <p className="text-[11px] text-[#94A3B8]">
                    Estimativa matemática de quando você finalizará 100% das {estatisticasAulas.totalAulasGeral} aulas
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-[#94A3B8] font-mono">Ritmo Semanal:</span>
                <input 
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="500"
                  value={ritmoAulasSemana}
                  onChange={e => handleAlterarRitmoAulas(parseInt(e.target.value) || 1)}
                  className="w-16 min-h-[38px] p-2 bg-[#0C0E12] border border-[#1E293B] rounded text-center text-xs font-mono text-[#C5A059] font-bold focus:outline-none touch-manipulation"
                />
                <span className="text-xs text-[#94A3B8]">aulas/sem</span>
                {estatisticasAulas.concluidoNaSemanaReal > 0 && (
                  <button
                    type="button"
                    onClick={() => handleAlterarRitmoAulas(estatisticasAulas.concluidoNaSemanaReal)}
                    className="px-2 py-1 rounded bg-[#0C0E12] border border-[#334155] hover:border-[#38BDF8] text-[10px] font-mono text-[#38BDF8] cursor-pointer transition-colors"
                    title="Aplicar seu ritmo real concluído nos últimos 7 dias"
                  >
                    Real 7d: {estatisticasAulas.concluidoNaSemanaReal}/sem
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-[#0C0E12] border border-[#1E293B] rounded-lg p-3.5">
                <span className="text-[10px] text-[#94A3B8] uppercase font-mono block">Aulas Restantes</span>
                <span className="text-xl font-bold font-mono text-white mt-1 block">
                  {estatisticasAulas.aulasRestantes} aulas
                </span>
              </div>

              <div className="bg-[#0C0E12] border border-[#1E293B] rounded-lg p-3.5">
                <span className="text-[10px] text-[#94A3B8] uppercase font-mono block">Tempo Necessário</span>
                <span className="text-xl font-bold font-mono text-[#38BDF8] mt-1 block">
                  ~{Number(estatisticasAulas.semanasNecessarias).toFixed(1)} sem
                </span>
                <span className="text-[10px] text-[#64748B] mt-0.5 block font-mono">
                  ~{(estatisticasAulas.semanasNecessarias / 4.345).toFixed(1)} meses
                </span>
              </div>

              <div className="bg-[#0C0E12] border border-emerald-500/30 rounded-lg p-3.5">
                <span className="text-[10px] text-emerald-400 uppercase font-mono block">Data Estimada de Fechamento</span>
                <span className="text-xl font-bold font-mono text-emerald-400 mt-1 block">
                  {estatisticasAulas.dataEstimadaConclusao}
                </span>
              </div>
            </div>
          </div>

          {/* DISTRIBUIÇÃO VISUAL DE STATUS (BARRAS EMPILHADAS) */}
          <div className="bg-[#0F172A] border border-[#1E293B] rounded-xl p-5 shadow-lg space-y-3">
            <h3 className="text-sm font-bold uppercase font-mono text-white tracking-wider flex items-center gap-2">
              <Layers size={16} className="text-[#C5A059]" />
              Distribuição Geral de Status das {estatisticasAulas.totalAulasGeral} Aulas
            </h3>

            <div className="w-full bg-[#0C0E12] h-6 rounded-lg overflow-hidden flex border border-[#1E293B]">
              <div 
                className="bg-emerald-500 h-full transition-all"
                style={{ width: `${(estatisticasAulas.totalConcluidas / estatisticasAulas.totalAulasGeral) * 100}%` }}
                title={`Concluídas: ${estatisticasAulas.totalConcluidas}`}
              />
              <div 
                className="bg-sky-500 h-full transition-all"
                style={{ width: `${(estatisticasAulas.totalEmAndamento / estatisticasAulas.totalAulasGeral) * 100}%` }}
                title={`Em Andamento: ${estatisticasAulas.totalEmAndamento}`}
              />
              <div 
                className="bg-slate-700 h-full transition-all"
                style={{ width: `${(estatisticasAulas.totalNaoIniciadas / estatisticasAulas.totalAulasGeral) * 100}%` }}
                title={`Não Iniciadas: ${estatisticasAulas.totalNaoIniciadas}`}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 text-xs font-mono pt-1 text-[#94A3B8]">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" />
                <span>Concluídas: {estatisticasAulas.totalConcluidas} ({estatisticasAulas.percGlobalConcluido}%)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-sky-500 inline-block" />
                <span>Em Andamento: {estatisticasAulas.totalEmAndamento}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-slate-700 inline-block" />
                <span>Não Iniciadas: {estatisticasAulas.totalNaoIniciadas}</span>
              </div>
            </div>
          </div>

          {/* GRID DE MATÉRIAS: COBERTURA DO EDITAL */}
          <div className="bg-[#0F172A] border border-[#1E293B] rounded-xl p-5 shadow-lg space-y-4">
            <h3 className="text-sm font-bold uppercase font-mono text-white tracking-wider flex items-center gap-2">
              <BookOpen size={16} className="text-[#C5A059]" />
              Avanço Detalhado por Disciplina
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {estatisticasAulas.porMateria.map(item => {
                const isExpanded = aba2MateriaExpandida === item.materia.id;
                const aulasComTopicos = (item.materia.aulas || []).filter(a => Array.isArray(a.topicos) && a.topicos.length > 0);
                return (
                <div key={item.materia.id} className="bg-[#0C0E12] border border-[#1E293B] rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0 flex-1 mr-2">
                      <span className="px-1.5 py-0.5 bg-[#C5A059]/20 text-[#C5A059] rounded font-mono text-[10px] font-bold shrink-0">
                        {item.materia.sigla}
                      </span>
                      <span className="font-semibold text-xs text-white truncate min-w-0" title={item.materia.nome}>
                        {item.materia.nome}
                      </span>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#C5A059] shrink-0">{item.percConcluido}%</span>
                  </div>

                  <div className="w-full bg-[#1E293B] h-2.5 rounded-full overflow-hidden">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${item.percConcluido}%` }}
                      transition={{ duration: 0.5, ease: 'easeOut' }}
                      className="bg-[#C5A059] h-full"
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-mono text-[#64748B] gap-2">
                    <span className="truncate">
                      {item.concluidas} de {item.total} concluídas
                      {item.emAndamento > 0 ? <span className="text-sky-400"> · {item.emAndamento} em andamento</span> : null}
                    </span>
                    <span className="shrink-0">{item.horas}h líquidas</span>
                  </div>

                  {item.totalTopicos > 0 && (
                    <div className="pt-1.5 border-t border-[#1E293B]/70 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-mono text-[#94A3B8]">
                        <span>Progressão por Tópicos: <strong className="text-[#38BDF8]">{item.topicosConcluidos}/{item.totalTopicos} ({item.percTopicosConcluido}%)</strong></span>
                        {aulasComTopicos.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setAba2MateriaExpandida(isExpanded ? null : item.materia.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1E293B] hover:bg-[#334155] text-[#38BDF8] text-[10px] font-sans font-semibold cursor-pointer transition-colors"
                          >
                            {isExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                            {isExpanded ? 'Ocultar Tópicos' : 'Ver Tópicos'}
                          </button>
                        )}
                      </div>
                      <div className="w-full bg-[#1E293B] h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-sky-500 h-full transition-all"
                          style={{ width: `${item.percTopicosConcluido}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {isExpanded && aulasComTopicos.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-[#1E293B] space-y-2 max-h-56 overflow-y-auto pr-1">
                      {aulasComTopicos.map(aula => {
                        const tops = aula.topicos || [];
                        const concT = tops.filter(t => Boolean(t.concluido)).length;
                        return (
                          <div key={aula.id} className="bg-[#0F172A]/80 border border-[#1E293B] rounded-lg p-2 space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-semibold text-white gap-2">
                              <span className="truncate">{aula.titulo}</span>
                              <span className={`font-mono text-[10px] shrink-0 ${concT === tops.length ? 'text-emerald-400' : 'text-[#94A3B8]'}`}>
                                {concT}/{tops.length} tóp.
                              </span>
                            </div>
                            <div className="space-y-0.5 pl-1">
                              {tops.map(tp => {
                                const qTot = tp.questoesResolvidas || 0;
                                const qAc = tp.questoesAcertadas || 0;
                                const pctTp = qTot > 0 ? Math.round((qAc / qTot) * 100) : null;
                                return (
                                  <div key={tp.id} className="flex items-center justify-between text-[10px] gap-2">
                                    <span className={`truncate ${tp.concluido ? 'text-emerald-400' : 'text-[#94A3B8]'}`}>
                                      {tp.concluido ? '✓' : '○'} {tp.titulo}
                                    </span>
                                    {qTot > 0 && (
                                      <span className="font-mono text-[9px] text-[#38BDF8] shrink-0">
                                        {qAc}/{qTot} Q ({pctTp}%)
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                );
              })}
            </div>
          </div>
        </motion.div>
      )}

      {/* =========================================================================
          SUB-ABA 3: FLASHCARDS & RETENÇÃO
      ========================================================================= */}
      {subAba === 'flashcards' && (
        <motion.div 
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="space-y-6"
        >
          {/* CARDS GLOBAIS DE FLASHCARDS (SUPERFLASH TCU FSRS-5) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
            <div className="bg-[#0F172A] border border-[#C5A059]/30 rounded-xl p-4 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 w-20 h-20 bg-[#C5A059]/10 rounded-full blur-xl pointer-events-none" />
              <span className="text-[10px] text-[#C5A059] uppercase font-mono tracking-wider block">Total Flashcards</span>
              <span className="text-2xl sm:text-3xl font-bold font-mono text-white mt-1 block">
                {estatisticasFlashcards.totalCardsBaralhoGlobal.toLocaleString('pt-BR')}
              </span>
              <span className="text-[10px] text-[#94A3B8] font-sans mt-0.5 block">17 Baralhos TCU</span>
            </div>

            <div className="bg-[#0F172A] border border-blue-500/20 rounded-xl p-4 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 w-20 h-20 bg-blue-500/10 rounded-full blur-xl pointer-events-none" />
              <span className="text-[10px] text-blue-400 uppercase font-mono tracking-wider block">Tópicos / L2 Cobertos</span>
              <span className="text-2xl sm:text-3xl font-bold font-mono text-white mt-1 block">
                {estatisticasFlashcards.totalTopicosL2Global}
              </span>
              <span className="text-[10px] text-blue-400/80 font-sans mt-0.5 block">Subtópicos ativos</span>
            </div>

            <div className="bg-[#0F172A] border border-purple-500/20 rounded-xl p-4 shadow-sm">
              <span className="text-[10px] text-purple-400 uppercase font-mono tracking-wider block">Sessões Realizadas</span>
              <span className="text-2xl sm:text-3xl font-bold font-mono text-purple-400 mt-1 block">
                {estatisticasFlashcards.totalSessoes}
              </span>
              <span className="text-[10px] text-purple-500/80 font-sans mt-0.5 block">
                {estatisticasFlashcards.questoesFlash} cards respondidos
              </span>
            </div>

            <div className="bg-[#0F172A] border border-sky-500/20 rounded-xl p-4 shadow-sm">
              <span className="text-[10px] text-sky-400 uppercase font-mono tracking-wider block">Horas em Flashcards</span>
              <span className="text-2xl sm:text-3xl font-bold font-mono text-sky-400 mt-1 block">
                {estatisticasFlashcards.tempoHoras}h
              </span>
              <span className="text-[10px] text-sky-500/80 font-sans mt-0.5 block">Tempo líquido SRS</span>
            </div>

            <div className="bg-[#0F172A] border border-emerald-500/20 rounded-xl p-4 shadow-sm col-span-2 sm:col-span-1">
              <span className="text-[10px] text-emerald-400 uppercase font-mono tracking-wider block">Retenção FSRS-5</span>
              <span className="text-2xl sm:text-3xl font-bold font-mono text-emerald-400 mt-1 block">
                {estatisticasFlashcards.questoesFlash > 0 ? `${estatisticasFlashcards.taxaRetencaoGlobal}%` : '—'}
              </span>
              <span className="text-[10px] text-emerald-500/80 font-sans mt-0.5 block">
                {estatisticasFlashcards.questoesFlash > 0 ? 'Média de retenção ativa' : 'Nenhuma sessão ativa'}
              </span>
            </div>
          </div>

          {/* BANNER DO APP PROPRIO GEMINI & RESET DE TESTES */}
          <div className="bg-gradient-to-r from-[#0F172A] to-[#1E293B] border border-[#C5A059]/40 rounded-xl p-5 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="p-3 bg-[#C5A059]/10 border border-[#C5A059]/30 text-[#C5A059] rounded-lg shrink-0">
                <Sparkles size={24} />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white">Hub de Sincronização SuperFlash TCU (Android FSRS-5)</h4>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Telemetria conectada diretamente ao seu aplicativo mobile nativo. As métricas de repetição espaçada alimentam as estatísticas do painel e o diagnóstico tático do Mentor IA Gemini.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
              <button
                onClick={() => setModalResetFlashcardsAberto(true)}
                className="px-3.5 py-2 bg-rose-950/60 hover:bg-rose-900 border border-rose-500/40 text-rose-300 hover:text-white rounded-lg text-xs font-mono font-bold flex items-center gap-2 transition-all cursor-pointer shadow-sm active:scale-95"
                title="Zerar sessões de teste para reiniciar estudos reais com acertos e erros limpos"
              >
                <Trash2 size={14} className="text-rose-400" />
                <span>Resetar Histórico de Teste</span>
              </button>
            </div>
          </div>

          {/* TABELA DE DOMÍNIO DE FLASHCARDS POR MATÉRIA (DUAL VIEW: CARDS MOBILE + TABELA DESKTOP) */}
          <div className="bg-[#0F172A] border border-[#1E293B] rounded-xl overflow-hidden shadow-lg">
            <div className="p-4 bg-[#1E293B]/40 border-b border-[#1E293B] flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase font-mono text-white tracking-wider flex items-center gap-2">
                <Award size={15} className="text-[#C5A059]" />
                Nível de Domínio, Inventário e Retenção por Matéria
              </h3>
              <span className="text-[10px] text-[#94A3B8] font-mono">17 Disciplinas TCU</span>
            </div>

            {/* VISUALIZAÇÃO MOBILE (CARDS NATIVOS TOUCH-FRIENDLY SEM SCROLL HORIZONTAL) */}
            <div className="md:hidden divide-y divide-[#1E293B]/60 p-3 space-y-2.5" id="flashcards-mobile-cards">
              {estatisticasFlashcards.porMateria.map(item => {
                const aberto = !!materiasAbertasFlashcards[item.materia.id];
                const temL3 = item.topicosL3 && item.topicosL3.length > 0;
                return (
                  <div key={`flash-card-${item.materia.id}`} className="bg-[#0C0E12] border border-[#1E293B] p-3.5 rounded-xl space-y-2.5 transition-all">
                    <div className="flex items-center justify-between gap-2 border-b border-[#1E293B]/60 pb-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1 mr-2">
                        <span className="px-1.5 py-0.5 bg-[#C5A059]/20 text-[#C5A059] rounded font-mono text-[10px] font-bold shrink-0">
                          {item.siglaSuperFlash || item.materia.sigla}
                        </span>
                        <span className="font-semibold text-xs text-white truncate min-w-0">{item.nomeSuperFlash || item.materia.nome}</span>
                      </div>
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-mono font-bold border shrink-0 ${item.badgeBg} ${item.corDominio}`}>
                        {item.nivelDominio}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 text-center font-mono text-[10px]">
                      <div className="bg-[#1E293B]/40 p-2 rounded">
                        <span className="text-[8px] text-[#94A3B8] block uppercase">Total Cards</span>
                        <strong className="text-white text-xs">{item.totalCards > 0 ? item.totalCards.toLocaleString('pt-BR') : '—'}</strong>
                      </div>
                      <div className="bg-[#1E293B]/40 p-2 rounded">
                        <span className="text-[8px] text-[#94A3B8] block uppercase">Tópicos L3</span>
                        <strong className="text-[#38BDF8] text-xs">{item.totalTopicos > 0 ? item.totalTopicos : '—'}</strong>
                      </div>
                      <div className="bg-[#1E293B]/40 p-2 rounded">
                        <span className="text-[8px] text-[#94A3B8] block uppercase">Cards Estudados</span>
                        <strong className="text-purple-300 text-xs">{item.totalQ}</strong>
                      </div>
                      <div className="bg-[#1E293B]/40 p-2 rounded">
                        <span className="text-[8px] text-[#94A3B8] block uppercase">Sessões</span>
                        <strong className="text-white text-xs">{item.sessoes}</strong>
                      </div>
                      <div className="bg-[#1E293B]/40 p-2 rounded">
                        <span className="text-[8px] text-[#94A3B8] block uppercase">Horas</span>
                        <strong className="text-white text-xs">{item.horas}h</strong>
                      </div>
                      <div className="bg-[#1E293B]/40 p-2 rounded">
                        <span className="text-[8px] text-[#94A3B8] block uppercase">Retenção / FSRS</span>
                        <strong className="text-emerald-400 text-xs font-bold">
                          {item.totalQ > 0 ? `${item.taxa}%` : (item.sessoes > 0 ? '—' : '0%')}
                        </strong>
                      </div>
                    </div>

                    {temL3 && (
                      <div className="pt-1 flex gap-2">
                        <button
                          onClick={() => toggleTopicosFlashcards(item.materia.id)}
                          className="flex-1 py-1.5 px-2 bg-[#1E293B]/60 hover:bg-[#1E293B] border border-[#334155]/60 rounded-lg text-[10px] font-mono text-[#38BDF8] flex items-center justify-center gap-1 cursor-pointer transition-colors"
                        >
                          {aberto ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                          {aberto ? 'Fechar L3' : `Expandir L3 (${item.totalTopicos})`}
                        </button>
                        <button
                          onClick={() => setMateriaDetalhesModal(item)}
                          className="py-1.5 px-3 bg-[#38BDF8]/15 hover:bg-[#38BDF8]/25 border border-[#38BDF8]/40 rounded-lg text-[10px] font-mono font-bold text-[#38BDF8] flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Layers size={13} /> Detalhes
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* VISUALIZAÇÃO DESKTOP: TABELA COMPLETA COM TODAS AS COLUNAS (>= 768px) */}
            <div className="hidden md:block overflow-x-auto touch-pan-x" id="flashcards-desktop-table">
              {/* MOB-UI-02: Indicador tátil de rolagem horizontal em telas móveis e tablets */}
              <div className="md:hidden flex items-center justify-between px-3 py-1.5 bg-[#0C0E12] border-b border-[#1E293B]/60 text-[10px] font-mono text-[#64748B]">
                <span>↔️ Deslize para ver todas as colunas</span>
                <span className="text-[#C5A059] font-bold">Domínio ➔</span>
              </div>
              <table className="w-full min-w-[850px] text-left text-xs">
                <thead className="bg-[#0C0E12] text-[#94A3B8] uppercase font-mono text-[10px] border-b border-[#1E293B]">
                  <tr>
                    <th className="py-3 px-4">Matéria</th>
                    <th className="py-3 px-3 text-center">Total Flashcards</th>
                    <th className="py-3 px-3 text-center">Tópicos (L3)</th>
                    <th className="py-3 px-3 text-center">Cards Estudados</th>
                    <th className="py-3 px-3 text-center">Sessões</th>
                    <th className="py-3 px-3 text-center">Horas</th>
                    <th className="py-3 px-3 text-center">Taxa Acerto</th>
                    <th className="py-3 px-3 text-center">Estabilidade FSRS</th>
                    <th className="py-3 px-3 text-center">Nível de Domínio</th>
                    <th className="py-3 px-4 text-center">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/60 font-mono">
                  {estatisticasFlashcards.porMateria.map(item => {
                    const aberto = !!materiasAbertasFlashcards[item.materia.id];
                    const temL3 = item.topicosL3 && item.topicosL3.length > 0;
                    return (
                      <Fragment key={item.materia.id}>
                        <tr className="hover:bg-[#1E293B]/20 transition-colors">
                          <td className="py-3 px-4 font-sans text-white font-semibold">
                            <div className="flex items-center gap-2">
                              {temL3 && (
                                <button
                                  onClick={() => toggleTopicosFlashcards(item.materia.id)}
                                  className="p-1 text-[#38BDF8] hover:text-white hover:bg-[#1E293B] rounded transition-colors cursor-pointer"
                                  title={aberto ? 'Ocultar subtópicos L3' : 'Expandir subtópicos L3'}
                                >
                                  {aberto ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                </button>
                              )}
                              <span className="px-1.5 py-0.5 bg-[#C5A059]/20 text-[#C5A059] rounded font-mono text-[10px] mr-1">
                                {item.siglaSuperFlash || item.materia.sigla}
                              </span>
                              <span className="truncate">{item.nomeSuperFlash || item.materia.nome}</span>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center text-white font-bold">
                            {item.totalCards > 0 ? item.totalCards.toLocaleString('pt-BR') : '—'}
                          </td>
                          <td className="py-3 px-3 text-center text-[#38BDF8] font-bold">
                            {item.totalTopicos > 0 ? item.totalTopicos : '—'}
                          </td>
                          <td className="py-3 px-3 text-center text-purple-300 font-bold">
                            {item.totalQ}
                          </td>
                          <td className="py-3 px-3 text-center text-white">{item.sessoes}</td>
                          <td className="py-3 px-3 text-center text-[#94A3B8]">{item.horas}h</td>
                          <td className="py-3 px-3 text-center font-bold text-emerald-400">
                            {item.totalQ > 0 ? `${item.taxa}%` : (item.sessoes > 0 ? '—' : '0%')}
                          </td>
                          <td className="py-3 px-3 text-center text-[#C5A059] font-bold">
                            {item.estabilidadeFSRS}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold border ${item.badgeBg} ${item.corDominio}`}>
                              {item.nivelDominio}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            {temL3 ? (
                              <button
                                onClick={() => setMateriaDetalhesModal(item)}
                                className="px-2.5 py-1.5 bg-[#1E293B] hover:bg-[#38BDF8]/20 text-[#38BDF8] hover:text-white border border-[#38BDF8]/40 rounded-lg text-[11px] font-mono font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-95"
                                title="Abrir painel detalhado de subtópicos L3"
                              >
                                <Layers size={13} />
                                <span>Detalhes L3 ({item.totalTopicos})</span>
                              </button>
                            ) : (
                              <span className="text-[#64748B] text-[10px]">—</span>
                            )}
                          </td>
                        </tr>

                        {/* ACCORDION DE SUBTÓPICOS L3 DA DISCIPLINA */}
                        {aberto && temL3 && (
                          <tr className="bg-[#080A0E]">
                            <td colSpan={10} className="p-4 border-b border-[#1E293B]">
                              <div className="space-y-2">
                                <div className="flex items-center justify-between text-xs font-mono text-[#94A3B8] border-b border-[#1E293B]/80 pb-2">
                                  <span className="font-bold text-[#38BDF8] flex items-center gap-1.5">
                                    <Layers size={14} /> Subtópicos Canônicos (L3) de [{item.siglaSuperFlash || item.materia.sigla}] {item.nomeSuperFlash || item.materia.nome}
                                  </span>
                                  <span className="text-[11px] text-[#64748B]">
                                    Total: {item.topicosL3.length} tópicos mapeados no SuperFlash
                                  </span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                                  {item.topicosL3.map((top, idx) => (
                                    <div key={`${item.materia.id}-l3-${idx}`} className="p-2.5 bg-[#0F172A]/80 border border-[#1E293B] rounded-lg space-y-1">
                                      <div className="flex items-start justify-between gap-2">
                                        <span className="font-sans text-xs text-white font-medium line-clamp-2">
                                          {top?.topicoL3 || 'Subtópico'}
                                        </span>
                                        <span className="px-1.5 py-0.5 bg-[#38BDF8]/10 text-[#38BDF8] rounded font-mono text-[10px] font-bold shrink-0">
                                          {top?.totalCards ?? 0} cards
                                        </span>
                                      </div>
                                      <div className="flex items-center justify-between text-[10px] font-mono text-[#94A3B8] pt-1 border-t border-[#1E293B]/40">
                                        <span>Retenção: <strong className={(top?.retentionRate ?? 0) >= 80 ? 'text-emerald-400' : 'text-amber-400'}>{(top?.retentionRate ?? 0) > 0 ? `${top.retentionRate}%` : '—'}</strong></span>
                                        <span>A Revisar: <strong className={(top?.dueCards ?? 0) > 0 ? 'text-amber-400' : 'text-slate-400'}>{top?.dueCards ?? 0}</strong></span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </motion.div>
      )}

      {/* =========================================================================
          SUB-ABA 4: QCONCURSOS (EXTENSÃO CHROME)
      ========================================================================= */}
      {subAba === 'qconcursos' && (
        <motion.div 
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="space-y-6"
        >
          {/* CARDS DE RESUMO DO QCONCURSOS */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-[#0F172A] border border-[#1E293B] p-4 rounded-xl space-y-1">
              <span className="text-[#94A3B8] uppercase font-mono text-[10px] flex items-center gap-1.5">
                <Database size={14} className="text-[#38BDF8]" /> Total Resolvidas (QC)
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono text-white">
                  {estatisticasQConcursos.totalQuestoes.toLocaleString('pt-BR')}
                </span>
                <span className="text-[10px] text-[#64748B] font-mono">extensão</span>
              </div>
            </div>

            <div className="bg-[#0F172A] border border-[#1E293B] p-4 rounded-xl space-y-1">
              <span className="text-[#94A3B8] uppercase font-mono text-[10px] flex items-center gap-1.5">
                <Target size={14} className="text-emerald-400" /> Taxa de Assertividade
              </span>
              <div className="flex items-baseline gap-2">
                <span className={`text-2xl font-bold font-mono ${
                  estatisticasQConcursos.taxaGlobal >= 80 ? 'text-emerald-400' : 
                  estatisticasQConcursos.taxaGlobal >= 60 ? 'text-[#C5A059]' : 'text-rose-400'
                }`}>
                  {estatisticasQConcursos.taxaGlobal}%
                </span>
                <span className="text-[10px] text-[#64748B] font-mono">global</span>
              </div>
            </div>

            <div className="bg-[#0F172A] border border-[#1E293B] p-4 rounded-xl space-y-1">
              <span className="text-[#94A3B8] uppercase font-mono text-[10px] flex items-center gap-1.5">
                <CheckCircle size={14} className="text-emerald-400" /> Acertos vs Erros
              </span>
              <div className="flex items-baseline gap-2 font-mono">
                <span className="text-2xl font-bold text-emerald-400">{estatisticasQConcursos.totalAcertos}</span>
                <span className="text-sm text-[#64748B]">/</span>
                <span className="text-lg font-bold text-rose-400">{estatisticasQConcursos.totalErros}</span>
              </div>
            </div>

            <div className="bg-[#0F172A] border border-[#1E293B] p-4 rounded-xl space-y-1">
              <span className="text-[#94A3B8] uppercase font-mono text-[10px] flex items-center gap-1.5">
                <Clock size={14} className="text-[#C5A059]" /> Tempo Dedicado (QC)
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono text-white">
                  {estatisticasQConcursos.tempoHoras}h
                </span>
                <span className="text-[10px] text-[#64748B] font-mono">registrado</span>
              </div>
            </div>
          </div>

          {/* STATUS DA EXTENSÃO & INSTRUÇÕES */}
          <div className="p-4 bg-[#0F172A]/70 border border-[#1E293B] rounded-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs">
            <div className="space-y-1">
              <h4 className="font-bold text-white flex items-center gap-2">
                <Sparkles size={16} className="text-[#C5A059]" /> Captura Automática QConcursos Ativa
              </h4>
              <p className="text-[#94A3B8]">
                A extensão do Chrome envia automaticamente cada resolução para <code className="text-[#38BDF8] bg-[#0C0E12] px-1 py-0.5 rounded">http://tcu.local/api/qconcursos/ingest</code> via rede local ou Tailscale.
              </p>
              {purgeFeedback && (
                <p className="text-[11px] font-semibold text-emerald-400 mt-1 animate-pulse">
                  {purgeFeedback}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={() => handlePurgeQConcursosGhosts(false)}
                disabled={purgingQc}
                className="px-3 py-1.5 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer shadow-sm"
                title="Expurgar os 1.177 registros indevidos de falso positivo em Português, testes em CEX e seeds"
              >
                <Trash2 size={13} />
                {purgingQc ? 'Expurgando...' : 'Limpar Falsos Positivos & Testes'}
              </button>
              <button
                onClick={() => handlePurgeQConcursosGhosts(true)}
                disabled={purgingQc}
                className="px-3 py-1.5 bg-[#1E293B] hover:bg-rose-950/40 border border-[#334155] hover:border-rose-500/40 text-[#94A3B8] hover:text-rose-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer shadow-sm"
                title="Zerar completamente todas as questões da extensão e começar do zero limpo"
              >
                <RotateCcw size={13} />
                Zerar Histórico QC
              </button>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-950/60 border border-emerald-500/40 text-emerald-400 rounded-full font-mono text-[10px]">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span> Endpoint Pronto
              </span>
            </div>
          </div>

          {/* TABELA DE DESEMPENHO POR MATÉRIA NO QCONCURSOS */}
          <div className="bg-[#0F172A] border border-[#1E293B] rounded-xl overflow-hidden shadow-lg">
            <div className="p-4 border-b border-[#1E293B] flex items-center justify-between">
              <div>
                <h3 className="font-bold text-white text-sm font-display flex items-center gap-2">
                  <Target size={16} className="text-[#C5A059]" /> Assertividade por Disciplina no QConcursos
                </h3>
                <p className="text-[#94A3B8] text-xs mt-0.5">
                  Taxas calculadas a partir das questões resolvidas diretamente na plataforma
                </p>
              </div>
            </div>

            <div className="overflow-x-auto touch-pan-x">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0C0E12] text-[#94A3B8] uppercase font-mono text-[10px] border-b border-[#1E293B]">
                  <tr>
                    <th className="py-3 px-4">Disciplina</th>
                    <th className="py-3 px-3 text-center">Resolvidas</th>
                    <th className="py-3 px-3 text-center">Acertos</th>
                    <th className="py-3 px-3 text-center">Erros</th>
                    <th className="py-3 px-3 text-center">Assertividade</th>
                    <th className="py-3 px-3 text-center">Cobertura (/material)</th>
                    <th className="py-3 px-4 text-center">Bancas</th>
                    <th className="py-3 px-3 text-center">Aulas/Tópicos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/60 font-mono">
                  {estatisticasQConcursos.listaPorMateria.map((item, idx) => {
                    const matKey = item.materia?.id || `qc-unknown-${idx}`;
                    const ed = item.edital;
                    const isExpanded = qcMateriaExpandida === matKey;
                    const concentrado = ed && ed.total >= 10 && ed.totalAulas > 1 && ed.concentracaoMaxAulaPct >= 60;
                    return (
                      <Fragment key={`qc-mat-${matKey}`}>
                        <tr className="hover:bg-[#1E293B]/20 transition-colors">
                          <td className="py-3 px-4 font-sans text-white font-semibold">
                            <span className="px-1.5 py-0.5 bg-[#C5A059]/20 text-[#C5A059] rounded font-mono text-[10px] mr-2">
                              {item.materia?.sigla || 'QC'}
                            </span>
                            {item.materia?.nome || 'Disciplina Geral'}
                          </td>
                          <td className="py-3 px-3 text-center text-white font-bold">
                            {item.total > 0 ? item.total : '—'}
                          </td>
                          <td className="py-3 px-3 text-center text-emerald-400 font-bold">
                            {item.acertos > 0 ? item.acertos : '—'}
                          </td>
                          <td className="py-3 px-3 text-center text-rose-400 font-bold">
                            {item.erros > 0 ? item.erros : '—'}
                          </td>
                          <td className="py-3 px-3 text-center">
                            {item.total > 0 ? (
                              <div className="flex items-center justify-center gap-2">
                                <span className={`font-bold ${
                                  item.taxa >= 80 ? 'text-emerald-400' :
                                  item.taxa >= 60 ? 'text-[#C5A059]' : 'text-rose-400'
                                }`}>
                                  {item.taxa}%
                                </span>
                                <div className="w-16 h-1.5 bg-[#1E293B] rounded-full overflow-hidden hidden sm:block">
                                  <div 
                                    className={`h-full ${
                                      item.taxa >= 80 ? 'bg-emerald-500' :
                                      item.taxa >= 60 ? 'bg-[#C5A059]' : 'bg-rose-500'
                                    }`} 
                                    style={{ width: `${item.taxa}%` }}
                                  />
                                </div>
                              </div>
                            ) : (
                              <span className="text-[#64748B]">Sem dados</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center">
                            {ed && ed.totalAulas > 0 ? (
                              <div className="flex flex-col items-center gap-0.5">
                                <span className="text-[11px] font-bold text-[#38BDF8]">
                                  {ed.aulasTestadas}/{ed.totalAulas} aulas ({ed.coberturaAulasPct}%)
                                </span>
                                {concentrado && (
                                  <span
                                    className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-sans"
                                    title={`${ed.concentracaoMaxAulaPct}% das questões concentradas em ${ed.aulaMaisConcentrada?.titulo || '1 aula'}`}
                                  >
                                    ⚠️ {ed.concentracaoMaxAulaPct}% em 1 aula
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[#64748B]">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center text-[10px] text-[#94A3B8]">
                            {item.bancasStr}
                          </td>
                          <td className="py-3 px-3 text-center">
                            {ed && ed.totalAulas > 0 ? (
                              <button
                                type="button"
                                onClick={() => setQcMateriaExpandida(isExpanded ? null : matKey)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1E293B] hover:bg-[#334155] text-[#38BDF8] text-[10px] font-sans font-semibold cursor-pointer transition-colors"
                              >
                                {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                                {isExpanded ? 'Ocultar' : 'Raio-X'}
                              </button>
                            ) : (
                              <span className="text-[#64748B]">—</span>
                            )}
                          </td>
                        </tr>
                        {isExpanded && ed && (
                          <tr className="bg-[#090D16]/90">
                            <td colSpan={8} className="p-4 font-sans text-xs">
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <div className="bg-[#0F172A] border border-rose-500/30 rounded-lg p-3 space-y-2">
                                  <div className="font-bold text-rose-400 text-[11px] uppercase flex items-center justify-between">
                                    <span>🔴 Críticas (&lt; 60%)</span>
                                    <span>{ed.aulasCriticas.length}</span>
                                  </div>
                                  {ed.aulasCriticas.length === 0 ? (
                                    <p className="text-[11px] text-[#64748B]">Nenhuma aula crítica nesta disciplina.</p>
                                  ) : (
                                    <div className="space-y-1.5 max-h-44 overflow-y-auto">
                                      {ed.aulasCriticas.map(au => (
                                        <div key={au.aulaId} className="text-[11px] border-b border-[#1E293B] pb-1">
                                          <div className="flex justify-between text-white font-semibold gap-2">
                                            <span className="truncate">{au.titulo}</span>
                                            <span className="text-rose-400 shrink-0">{au.taxa}% ({au.acertos}/{au.total})</span>
                                          </div>
                                          {au.topicos.filter(t => t.total > 0).map(tp => (
                                            <div key={tp.topicoId} className="text-[10px] text-[#94A3B8] flex justify-between pl-2 mt-0.5">
                                              <span className="truncate">↳ {tp.titulo}</span>
                                              <span className="shrink-0">{tp.taxa}% ({tp.acertos}/{tp.total})</span>
                                            </div>
                                          ))}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                <div className="bg-[#0F172A] border border-emerald-500/30 rounded-lg p-3 space-y-2">
                                  <div className="font-bold text-emerald-400 text-[11px] uppercase flex items-center justify-between">
                                    <span>🟢 Fortes &amp; Atenção (≥ 60%)</span>
                                    <span>{ed.aulasFortes.length + ed.aulasAtencao.length}</span>
                                  </div>
                                  {ed.aulasFortes.length + ed.aulasAtencao.length === 0 ? (
                                    <p className="text-[11px] text-[#64748B]">Nenhuma aula testada ≥ 60% ainda.</p>
                                  ) : (
                                    <div className="space-y-1.5 max-h-44 overflow-y-auto">
                                      {[...ed.aulasFortes, ...ed.aulasAtencao].map(au => (
                                        <div key={au.aulaId} className="text-[11px] border-b border-[#1E293B] pb-1">
                                          <div className="flex justify-between text-white font-semibold gap-2">
                                            <span className="truncate">{au.titulo}</span>
                                            <span className={`shrink-0 ${au.status === 'DOMINADO' ? 'text-emerald-400' : 'text-amber-400'}`}>
                                              {au.taxa}% ({au.acertos}/{au.total})
                                            </span>
                                          </div>
                                          {au.topicos.filter(t => t.total > 0).map(tp => (
                                            <div key={tp.topicoId} className="text-[10px] text-[#94A3B8] flex justify-between pl-2 mt-0.5">
                                              <span className="truncate">↳ {tp.titulo}</span>
                                              <span className="shrink-0">{tp.taxa}% ({tp.acertos}/{tp.total})</span>
                                            </div>
                                          ))}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                <div className="bg-[#0F172A] border border-slate-700 rounded-lg p-3 space-y-2">
                                  <div className="font-bold text-[#94A3B8] text-[11px] uppercase flex items-center justify-between">
                                    <span>⚪ Pontos Cegos (/material)</span>
                                    <span>{ed.aulasNaoTestadas.length} aulas (0 Q)</span>
                                  </div>
                                  {ed.aulasNaoTestadas.length === 0 ? (
                                    <p className="text-[11px] text-emerald-400">100% das aulas já possuem questões no QConcursos!</p>
                                  ) : (
                                    <div className="space-y-1 max-h-44 overflow-y-auto">
                                      {ed.aulasNaoTestadas.slice(0, 10).map(au => (
                                        <div key={au.aulaId} className="text-[11px] text-[#94A3B8] truncate">
                                          • {au.titulo}
                                        </div>
                                      ))}
                                      {ed.aulasNaoTestadas.length > 10 && (
                                        <div className="text-[10px] text-[#64748B] italic">
                                          + {ed.aulasNaoTestadas.length - 10} aula(s) ainda sem questões...
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* HISTÓRICO DAS ÚLTIMAS QUESTÕES RESOLVIDAS NA EXTENSÃO */}
          <div className="bg-[#0F172A] border border-[#1E293B] rounded-xl overflow-hidden shadow-lg">
            <div className="p-4 border-b border-[#1E293B] flex items-center justify-between">
              <div>
                <h3 className="font-bold text-white text-sm font-display flex items-center gap-2">
                  <Clock size={16} className="text-[#38BDF8]" /> Últimas Questões Capturadas pela Extensão
                </h3>
                <p className="text-[#94A3B8] text-xs mt-0.5">
                  Registro em tempo real de acertos e erros enviados pelo navegador
                </p>
              </div>
              <span className="text-xs font-mono text-[#64748B]">
                {estatisticasQConcursos.recentes.length} itens
              </span>
            </div>

            {estatisticasQConcursos.recentes.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#94A3B8] space-y-2">
                <Database size={32} className="mx-auto text-[#64748B] opacity-60" />
                <p>Nenhuma questão capturada pelo QConcursos ainda.</p>
                <p className="text-[10px] text-[#64748B]">
                  Abra uma questão no QConcursos com a extensão ativada e resolva-a para ver o feed em tempo real aqui!
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#1E293B]/60 max-h-[480px] overflow-y-auto">
                {estatisticasQConcursos.recentes.map(log => {
                  const acertou = (log.questoesAcertadas || 0) > 0;
                  const dataFmt = new Date(log.data).toLocaleString('pt-BR', {
                    timeZone: 'America/Sao_Paulo',
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit'
                  });
                  const matMapeada = (materias || []).find(m => casarMateriaLog(m, log.materiaId));
                  const aulaMapeada = matMapeada?.aulas?.find(a => a.id === log.aulaId);

                  // Extrai metadados do log ou de comentários
                  const qCode = log.questionId || (log.comentarios ? (log.comentarios.match(/\b(Q\d{4,8})\b/i)?.[1] || '') : '') || log.id;
                  const numLimpo = qCode.replace(/\D/g, '');
                  const qcUrl = numLimpo && numLimpo.length >= 4 ? `https://www.qconcursos.com/questoes-de-concursos/questoes/${numLimpo}` : null;
                  
                  const isForaEdital = log.materiaId === 'outras_disciplinas' || log.materiaId === 'outras' || (log as any).materiaSigla === 'EXT';
                  const materiaNomeExibicao = log.disciplinaQC || (isForaEdital ? 'Outras Disciplinas' : (log.materiaId ? log.materiaId.replace(/_/g, ' ') : 'Geral'));
                  
                  // Extração limpa e estruturada de tópicos múltiplos
                  let topicosLista: string[] = [];
                  if (Array.isArray(log.topicosQC) && log.topicosQC.length > 0) {
                    topicosLista = log.topicosQC;
                  } else if (log.comentarios) {
                    const semPrefixo = log.comentarios.replace(/^QConcursos.*?: /, '').replace(/^\[.*?\]\s*/, '');
                    if (semPrefixo) {
                      topicosLista = semPrefixo.split(/\s*>\s*|\s*›\s*/).filter(Boolean);
                    }
                  }

                  return (
                    <div key={log.id} className="p-3.5 hover:bg-[#1E293B]/20 transition-colors flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs border-b border-[#1E293B]/40 last:border-0">
                      <div className="flex items-start gap-3 min-w-0 w-full sm:w-auto flex-1">
                        <div className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${acertou ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-500/30' : 'bg-rose-950/60 text-rose-400 border border-rose-500/30'}`}>
                          {acertou ? <CheckCircle size={16} /> : <XCircle size={16} />}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          {/* LINHA 1: METADADOS PRINCIPAIS */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            {qcUrl ? (
                              <a href={qcUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-[#38BDF8] hover:underline font-mono bg-[#38BDF8]/10 px-2 py-0.5 rounded border border-[#38BDF8]/20">
                                {qCode} ↗
                              </a>
                            ) : (
                              <span className="font-bold text-white font-mono bg-[#1E293B] px-2 py-0.5 rounded">{qCode}</span>
                            )}

                            {log.banca && log.banca !== 'Desconhecida' && log.banca !== 'Banca' && (
                              <span className="px-1.5 py-0.5 bg-[#C5A059]/15 text-[#C5A059] border border-[#C5A059]/40 rounded font-mono text-[10px] font-semibold">
                                {log.banca}
                              </span>
                            )}

                            {log.ano && (
                              <span className="px-1.5 py-0.5 bg-[#1E293B] text-[#94A3B8] border border-[#334155] rounded font-mono text-[10px]">
                                {log.ano}
                              </span>
                            )}

                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${isForaEdital ? 'bg-purple-950/50 text-purple-300 border-purple-500/30' : 'bg-[#C5A059]/10 text-[#C5A059] border-[#C5A059]/30'}`}>
                              {isForaEdital ? 'Fora do Edital' : 'Edital TCU'}
                            </span>

                            {log.aulaId && (
                              <span
                                className="px-1.5 py-0.5 bg-[#0C0E12] text-[#38BDF8] border border-[#38BDF8]/30 rounded font-mono text-[10px] truncate max-w-[200px]"
                                title={aulaMapeada?.titulo || log.aulaId}
                              >
                                {aulaMapeada ? `${log.aulaId} · ${aulaMapeada.titulo}` : log.aulaId}
                              </span>
                            )}

                            {log.orgao && (
                              <span className="text-[#94A3B8] text-[10px] truncate max-w-[220px] flex items-center gap-1" title={log.orgao}>
                                🏛️ {log.orgao}
                              </span>
                            )}

                            {log.cargo && (
                              <span className="text-[#64748B] text-[10px] truncate max-w-[180px] flex items-center gap-1" title={log.cargo}>
                                💼 {log.cargo}
                              </span>
                            )}
                          </div>

                          {/* LINHA 2: DISCIPLINA E TÓPICOS GRANULARES */}
                          <div className="text-[11px] text-[#CBD5E1] flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-white capitalize bg-[#1E293B]/80 px-1.5 py-0.5 rounded">
                              📚 {materiaNomeExibicao}
                            </span>
                            {topicosLista.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-1">
                                {topicosLista.map((top, idx) => (
                                  <span key={idx} className="flex items-center gap-1 text-[#94A3B8] bg-[#0C0E12] px-1.5 py-0.5 rounded border border-[#1E293B]/60 text-[10px]">
                                    {idx > 0 && <span className="text-[#64748B]">›</span>}
                                    {top}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[#64748B] text-[10px]">
                                {log.aulaId}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 font-mono text-[10px] text-[#64748B] self-end sm:self-auto space-y-0.5">
                        <div>{dataFmt}</div>
                        <div className={`text-[11px] font-bold ${acertou ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {acertou ? '+1 Acerto' : '+1 Erro'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* =========================================================================
          MODAL: LANÇAMENTO MANUAL RÁPIDO DE QUESTÕES
      ========================================================================= */}
      {modalManualAberto && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-[#0F172A] border border-[#1E293B] rounded-xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-4 sm:p-6 shadow-2xl space-y-5 animate-scale-in my-auto">
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <div className="flex items-center gap-2">
                <PlusCircle size={20} className="text-[#C5A059]" />
                <h3 className="font-bold text-base text-white font-display">Lançamento Manual de Questões</h3>
              </div>
              <button
                onClick={() => setModalManualAberto(false)}
                className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg hover:bg-[#1E293B] text-[#94A3B8] hover:text-white transition-colors cursor-pointer touch-manipulation active:scale-95"
                title="Fechar modal"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSalvarLancamentoManual} className="space-y-4 text-xs font-sans">
              <div>
                <label className="block text-[#94A3B8] uppercase font-mono text-[10px] mb-1">
                  Matéria:
                </label>
                <select
                  value={materiaModalId}
                  onChange={e => setMateriaModalId(e.target.value)}
                  className="w-full p-2.5 bg-[#0C0E12] border border-[#1E293B] rounded-lg text-[#E2E8F0] focus:border-[#C5A059] focus:outline-none"
                >
                  {materias.map(m => (
                    <option key={m.id} value={m.id}>
                      [{m.sigla}] {m.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[#94A3B8] uppercase font-mono text-[10px] mb-1">
                  Aula / Assunto do Estratégia TCU:
                </label>
                <select
                  value={aulaModalId}
                  onChange={e => setAulaModalId(e.target.value)}
                  className="w-full p-2.5 bg-[#0C0E12] border border-[#1E293B] rounded-lg text-[#E2E8F0] focus:border-[#C5A059] focus:outline-none"
                >
                  {aulasDisponiveisModal.map(a => (
                    <option key={a.id} value={a.id}>
                      {a.titulo}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-emerald-950/20 border border-emerald-500/30 rounded-lg p-3">
                  <label className="block text-emerald-400 font-bold uppercase font-mono text-[10px] mb-1 flex items-center gap-1">
                    <CheckCircle size={12} /> Questões Certas:
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={qtdAcertos}
                    onChange={e => setQtdAcertos(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full min-h-[42px] sm:min-h-0 p-2 bg-[#0C0E12] border border-emerald-500/40 rounded font-mono font-bold text-base text-emerald-400 focus:outline-none touch-manipulation"
                    placeholder="0"
                    required
                  />
                </div>

                <div className="bg-rose-950/20 border border-rose-500/30 rounded-lg p-3">
                  <label className="block text-rose-400 font-bold uppercase font-mono text-[10px] mb-1 flex items-center gap-1">
                    <XCircle size={12} /> Questões Erradas:
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={qtdErros}
                    onChange={e => setQtdErros(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full min-h-[42px] sm:min-h-0 p-2 bg-[#0C0E12] border border-rose-500/40 rounded font-mono font-bold text-base text-rose-400 focus:outline-none touch-manipulation"
                    placeholder="0"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#94A3B8] uppercase font-mono text-[10px] mb-1 flex items-center gap-1">
                    <Calendar size={12} /> Data da Resolução:
                  </label>
                  <input
                    type="date"
                    value={dataResolucao}
                    onChange={e => setDataResolucao(e.target.value)}
                    className="w-full p-2 bg-[#0C0E12] border border-[#1E293B] rounded-lg font-mono text-[#E2E8F0] focus:border-[#C5A059] focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[#94A3B8] uppercase font-mono text-[10px] mb-1 flex items-center gap-1">
                    <Clock size={12} /> Tempo Gasto (min):
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={duracaoMinutosModal}
                    onChange={e => {
                      setDuracaoEditadaManualmente(true);
                      const parsed = parseInt(e.target.value, 10);
                      setDuracaoMinutosModal(Number.isFinite(parsed) ? Math.max(0, parsed) : 0);
                    }}
                    className="w-full p-2 bg-[#0C0E12] border border-[#1E293B] rounded-lg font-mono text-[#E2E8F0] focus:border-[#C5A059] focus:outline-none"
                    placeholder="0"
                    required
                  />
                  <span className="block text-[9px] text-[#64748B] font-mono mt-1">
                    Sugestão ~2,5 min/questão (0 = sem tempo)
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-[#94A3B8] uppercase font-mono text-[10px] mb-1">
                  Comentários / Observações (Opcional):
                </label>
                <input
                  type="text"
                  value={observacoesModal}
                  onChange={e => setObservacoesModal(e.target.value)}
                  placeholder="Ex: Bateria FGV 2024 / QConcursos"
                  className="w-full p-2 bg-[#0C0E12] border border-[#1E293B] rounded-lg text-[#E2E8F0] focus:border-[#C5A059] focus:outline-none"
                />
              </div>

              <div className="pt-3 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-3 border-t border-[#1E293B]">
                <button
                  type="button"
                  onClick={() => setModalManualAberto(false)}
                  className="w-full sm:w-auto px-4 py-2.5 bg-[#1E293B] hover:bg-[#283548] text-[#94A3B8] rounded-lg font-bold uppercase text-[11px] transition-colors cursor-pointer text-center min-h-[44px]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#C5A059] hover:bg-[#B38F46] text-[#0C0E12] rounded-lg font-bold uppercase text-[11px] transition-colors flex items-center justify-center gap-1.5 shadow-md cursor-pointer min-h-[44px]"
                >
                  <Save size={14} /> Salvar Questões
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE DETALHES DE SUBTÓPICOS L3 */}
      {materiaDetalhesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#0F172A] border border-[#C5A059]/40 w-full max-w-2xl rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-start justify-between gap-3 border-b border-[#1E293B] pb-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="px-2 py-1 bg-[#C5A059]/20 text-[#C5A059] rounded font-mono text-xs font-bold">
                  {materiaDetalhesModal.siglaSuperFlash || materiaDetalhesModal.materia.sigla}
                </span>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white font-display">
                    {materiaDetalhesModal.nomeSuperFlash || materiaDetalhesModal.materia.nome}
                  </h3>
                  <p className="text-xs text-[#94A3B8] font-mono mt-0.5">
                    {materiaDetalhesModal.totalCards.toLocaleString('pt-BR')} Flashcards • {materiaDetalhesModal.totalTopicos} Subtópicos (L3)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setMateriaDetalhesModal(null)}
                className="p-1.5 text-[#94A3B8] hover:text-white hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* RESUMO RÁPIDO NO TOPO DO MODAL */}
            <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs shrink-0">
              <div className="bg-[#0C0E12] border border-[#1E293B] p-2.5 rounded-lg">
                <span className="text-[10px] text-[#94A3B8] block uppercase">Cards Totais</span>
                <strong className="text-white text-sm">{materiaDetalhesModal.totalCards.toLocaleString('pt-BR')}</strong>
              </div>
              <div className="bg-[#0C0E12] border border-[#1E293B] p-2.5 rounded-lg">
                <span className="text-[10px] text-[#94A3B8] block uppercase">Retenção Estimada</span>
                <strong className="text-emerald-400 text-sm font-bold">
                  {materiaDetalhesModal.totalQ > 0 ? `${materiaDetalhesModal.taxa}%` : '—'}
                </strong>
              </div>
              <div className="bg-[#0C0E12] border border-[#1E293B] p-2.5 rounded-lg">
                <span className="text-[10px] text-[#94A3B8] block uppercase">Estabilidade FSRS</span>
                <strong className="text-[#C5A059] text-sm font-bold">{materiaDetalhesModal.estabilidadeFSRS}</strong>
              </div>
            </div>

            {/* LISTA ROLÁVEL DE SUBTÓPICOS L3 */}
            <div className="overflow-y-auto space-y-2 pr-1 divide-y divide-[#1E293B]/60 flex-1 font-mono text-xs">
              {materiaDetalhesModal.topicosL3 && materiaDetalhesModal.topicosL3.length > 0 ? (
                materiaDetalhesModal.topicosL3.map((top: any, idx: number) => (
                  <div key={`modal-l3-${idx}`} className="pt-2.5 first:pt-0 pb-2 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-white font-sans text-xs font-semibold flex-1">
                        {top?.topicoL3 || `Subtópico ${idx + 1}`}
                      </span>
                      <span className="px-2 py-0.5 bg-[#38BDF8]/15 text-[#38BDF8] border border-[#38BDF8]/30 rounded font-bold text-[11px] shrink-0">
                        {top?.totalCards ?? 0} cards
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#94A3B8] bg-[#0C0E12]/80 px-2.5 py-1.5 rounded border border-[#1E293B]/40">
                      <span>A Revisar: <strong className={(top?.dueCards ?? 0) > 0 ? 'text-amber-400' : 'text-slate-400'}>{top?.dueCards ?? 0}</strong></span>
                      <span>Dominados: <strong className="text-purple-300">{top?.cardsDominados ?? 0}</strong></span>
                      <span>Retenção: <strong className={(top?.retentionRate ?? 0) >= 80 ? 'text-emerald-400' : 'text-amber-400'}>{(top?.retentionRate ?? 0) > 0 ? `${top.retentionRate}%` : '—'}</strong></span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-8 text-center text-[#64748B] font-sans text-xs">
                  Nenhum subtópico detalhado recebido ainda para esta disciplina.
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[#1E293B] flex justify-end shrink-0">
              <button
                onClick={() => setMateriaDetalhesModal(null)}
                className="px-5 py-2 bg-[#1E293B] hover:bg-[#334155] text-white rounded-lg text-xs font-bold uppercase transition-colors cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE RESET DE SESSÕES DE FLASHCARDS */}
      {modalResetFlashcardsAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#0F172A] border border-rose-500/40 w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-400 border-b border-[#1E293B] pb-3">
              <div className="p-2.5 bg-rose-950/60 border border-rose-500/40 rounded-xl">
                <Trash2 size={22} />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Resetar Histórico de Flashcards</h3>
                <p className="text-xs text-[#94A3B8]">Zerar sessões de teste para reiniciar estudos reais</p>
              </div>
            </div>

            <p className="text-xs text-[#CBD5E1] leading-relaxed">
              Deseja resetar todas as sessões e resoluções de <strong>Flashcards</strong> gravadas até agora?
            </p>
            <div className="p-3 bg-amber-950/30 border border-amber-500/30 rounded-lg text-xs text-amber-300 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle size={14} /> O que acontece:
              </p>
              <ul className="list-disc list-inside space-y-0.5 text-[11px] text-[#E2E8F0]">
                <li>As sessões de teste serão excluídas.</li>
                <li>Os cartões acertados/errados em testes voltarão ao estado virgem.</li>
                <li><strong>O inventário de 995 cards em AFO e todas as matérias será 100% mantido!</strong></li>
              </ul>
            </div>

            <div className="pt-3 flex items-center justify-end gap-3 border-t border-[#1E293B]">
              <button
                type="button"
                onClick={() => setModalResetFlashcardsAberto(false)}
                disabled={resetandoFlashcards}
                className="px-4 py-2 bg-[#1E293B] hover:bg-[#283548] text-[#94A3B8] rounded-lg text-xs font-bold uppercase transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={executarResetFlashcards}
                disabled={resetandoFlashcards}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-mono font-bold uppercase transition-colors flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
              >
                <Trash2 size={14} />
                <span>{resetandoFlashcards ? 'Resetando...' : 'Confirmar Reset'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
