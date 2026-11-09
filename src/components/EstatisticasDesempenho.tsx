import React, { useState, useMemo, useEffect, Fragment } from 'react';
import { Materia, Aula, LogSessao, StatusAula, Simulado, RedacaoCorrigida } from '../types';
import { calcularMetricasConsolidadas } from '../utils/metricasConsolidadas';
import { getHojeBrasiliaStr } from '../utils/dateUtils';
import { casarMateriaLog } from '../utils/historicoMerger';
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
  Trash2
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
  const [metaAssertividade, setMetaAssertividade] = useState<number>(90);

  // Inventário reativo sincronizado em tempo real do SuperFlash TCU (Moto G54 via Hub Local)
  const [superflashInventory, setSuperflashInventory] = useState<Record<string, any>>(() => {
    try {
      const stored = localStorage.getItem('superflash_inventory');
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    const handler = () => {
      try {
        const stored = localStorage.getItem('superflash_inventory');
        if (stored) setSuperflashInventory(JSON.parse(stored));
      } catch {}
    };
    window.addEventListener('superflash_inventory_updated', handler);

    // Carrega inventário canônico e consolidado do servidor tcu.local ao montar
    fetch('/api/superflash/inventory', { cache: 'no-store' })
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data && data.inventory && Object.keys(data.inventory).length > 0) {
          setSuperflashInventory(prev => ({ ...prev, ...data.inventory }));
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
        if (histRaw) {
          try {
            const histList = JSON.parse(histRaw);
            const filtrado = histList.filter((h: any) => h.tipo !== 'Flashcards');
            localStorage.setItem('superestrategico_historico', JSON.stringify(filtrado));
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

  // Ritmo semanal de aulas para projeção sincronizado (padrão: 284 aulas/semana)
  const [ritmoAulasSemana, setRitmoAulasSemana] = useState<number>(() => {
    const salvo = typeof window !== 'undefined' ? localStorage.getItem('superestrategico_meta_aulas_semana') : null;
    return Math.max(1, Number(salvo) || 284);
  });

  // Estado do Modal de Registro Manual de Questões
  const [modalManualAberto, setModalManualAberto] = useState(false);
  const [materiaModalId, setMateriaModalId] = useState<string>(materias[0]?.id || '');
  const [aulaModalId, setAulaModalId] = useState<string>('');
  const [qtdAcertos, setQtdAcertos] = useState<number>(0);
  const [qtdErros, setQtdErros] = useState<number>(0);
  const [dataResolucao, setDataResolucao] = useState<string>(() => getHojeBrasiliaStr());
  const [observacoesModal, setObservacoesModal] = useState<string>('');
  const [feedbackSucesso, setFeedbackSucesso] = useState<string>('');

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
        const parsed = Math.max(1, Number(salvo) || 284);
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
    const safe = Math.max(1, Number(novoRitmo) || 284);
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
  const ciclosFechadosBase = useMemo(() => {
    try {
      const saved = typeof window !== 'undefined' ? localStorage.getItem('superestrategico_edital_ciclos_fechados') : null;
      return saved ? parseInt(saved, 10) : 0;
    } catch {
      return 0;
    }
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
      const logsAula = (historico || []).filter(h => (matObj ? casarMateriaLog(matObj, h.materiaId) : h.materiaId === materiaId) && h.aulaId === aula.id);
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
      const logsAula = (historico || []).filter(h => (matObj ? casarMateriaLog(matObj, h.materiaId) : h.materiaId === materiaId) && h.aulaId === aula.id);
      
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

    const porMateria = materias.map(mat => {
      const consolidada = metricasConsolidadas.porMateria.find(pm => pm.id === mat.id);
      const total = mat.aulas.length;
      let concluidas = 0;
      let emAndamento = 0;
      let naoIniciadas = 0;

      // ACH-F6-04: Partição exata e mutuamente exclusiva (concluidas + emAndamento + naoIniciadas === total)
      mat.aulas.forEach(a => {
        const temTopicosParciaisPendentes = Boolean(
          a.topicos &&
          a.topicos.length > 0 &&
          a.topicos.some(t => t.concluido) &&
          a.topicos.some(t => !t.concluido)
        );
        const isConcluida = a.status === StatusAula.Concluido && !temTopicosParciaisPendentes;
        if (isConcluida) {
          concluidas++;
        } else {
          const temLogAula = historico.some(h => casarMateriaLog(mat, h.materiaId) && h.aulaId === a.id);
          const temTopicoIniciado = Boolean(a.topicos && a.topicos.some(t => t.concluido));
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

      const percConcluido = consolidada ? consolidada.percentualConcluido : (total > 0 ? Math.round((concluidas / total) * 100) : 0);

      return {
        materia: mat,
        total,
        concluidas,
        emAndamento,
        naoIniciadas,
        horas: parseFloat(horas.toFixed(1)),
        percConcluido
      };
    });

    const percGlobalConcluido = metricasConsolidadas.edital.percentualConcluido;
    const aulasRestantes = Math.max(0, totalAulasGeral - totalConcluidas);

    // Projeção de conclusão (ACH-31 / ACH-F6-05: usa velocidade real dos últimos 7 dias em paridade com DashboardStats)
    const concluidoNaSemanaReal = metricasConsolidadas.ritmo.aulasConcluidasUltimos7Dias;
    const ritmoEfetivoProjecao = concluidoNaSemanaReal > 0 ? concluidoNaSemanaReal : ritmoAulasSemana;
    const semanasNecessarias = ritmoEfetivoProjecao > 0 ? (aulasRestantes / ritmoEfetivoProjecao) : 0;
    const dataEstimadaConclusao = new Date();
    if (semanasNecessarias > 0) {
      dataEstimadaConclusao.setDate(dataEstimadaConclusao.getDate() + Math.round(semanasNecessarias * 7));
    }


    return {
      totalAulasGeral,
      totalConcluidas,
      totalEmAndamento,
      totalNaoIniciadas,
      aulasRestantes,
      horasTotais: parseFloat(metricasConsolidadas.geral.totalHoras.toFixed(1)),
      percGlobalConcluido,
      semanasNecessarias,
      dataEstimadaConclusao: dataEstimadaConclusao.toLocaleDateString('pt-BR'),
      porMateria
    };
  }, [materias, metricasConsolidadas, ritmoAulasSemana]);

  // =========================================================================
  // 3. CÁLCULO GERAL E DOMÍNIO DE FLASHCARDS (SUPERFLASH TCU FSRS-5)
  // =========================================================================
  const estatisticasFlashcards = useMemo(() => {
    const logsFlash = historico.filter(l => l.tipo === 'Flashcards' || l.tipo === 'Revisão');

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

      const totalCards = Number(inv?.totalCards) || (dados.totalQ > 0 ? Math.max(dados.totalQ, 100) : 0);
      const topicosL3 = Array.isArray(inv?.topicosL3) ? inv.topicosL3 : [];
      const totalTopicos = Number(inv?.totalSubtopicosL3 || topicosL3.length || inv?.totalTopicosL2) || (dados.topicosSet.size > 0 ? dados.topicosSet.size : 0);
      const estabilidadeFSRS = inv?.estabilidadeMediaDias 
        ? `${Number(inv.estabilidadeMediaDias).toFixed(1)}d`
        : (dados.sessoes > 0 ? `${(Math.min(30, 2 + dados.sessoes * 1.5)).toFixed(1)}d` : '—');

      totalCardsBaralhoGlobal += totalCards;
      totalTopicosL2Global += totalTopicos;

      let nivelDominio = 'Não Iniciado';
      let corDominio = 'text-[#64748B]';
      let badgeBg = 'bg-[#1E293B]/60 border-[#334155]';

      if (dados.totalQ > 0 || totalCards > 0) {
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
        } else {
          nivelDominio = 'Baralho Importado (Pendente)';
          corDominio = 'text-purple-300';
          badgeBg = 'bg-purple-950/40 border-purple-500/30';
        }
      }

      return {
        materia: mat,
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

    return {
      totalSessoes,
      tempoHoras: parseFloat((tempoTotalMinutos / 60).toFixed(1)),
      questoesFlash,
      taxaRetencaoGlobal,
      totalCardsBaralhoGlobal,
      totalTopicosL2Global,
      porMateria
    };
  }, [materias, historico, superflashInventory]);

  // =========================================================================
  // 3.1 CÁLCULO ESPECÍFICO DO QCONCURSOS (EXTENSÃO CHROME)
  // =========================================================================
  const estatisticasQConcursos = useMemo(() => {
    const logsQc = (historico || []).filter(l => 
      l && l.tipo === 'Questões' && (
        String(l.id || '').startsWith('qc_') || 
        String(l.comentarios || '').toLowerCase().includes('qconcursos') ||
        (l as any).origem === 'qconcursos'
      )
    );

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
        porMateriaMap[matKey] = {
          materia: {
            id: matKey,
            sigla: matKey === 'geral' ? 'QC' : matKey.slice(0, 3).toUpperCase(),
            nome: matKey === 'geral' ? 'QConcursos Geral' : (matKey.charAt(0).toUpperCase() + matKey.slice(1)),
            cor: '#38BDF8',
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
      if (l.comentarios) {
        const matchBanca = l.comentarios.match(/\[(.*?)\]/);
        if (matchBanca) porMateriaMap[matKey].bancas.add(matchBanca[1]);
      }
    });

    const taxaGlobal = totalQuestoes > 0 ? Math.round((totalAcertos / totalQuestoes) * 100) : 0;
    const listaPorMateria = Object.values(porMateriaMap)
      .filter(item => Boolean(item && item.materia))
      .map(item => ({
        ...item,
        taxa: item.total > 0 ? Math.round((item.acertos / item.total) * 100) : 0,
        bancasStr: Array.from(item.bancas).join(', ') || 'Cebraspe / FGV'
      }))
      .sort((a, b) => b.total - a.total);

    return {
      totalQuestoes,
      totalAcertos,
      totalErros,
      taxaGlobal,
      tempoHoras: parseFloat((tempoTotalMin / 60).toFixed(1)),
      listaPorMateria,
      recentes: logsQc.slice(-50).reverse()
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

    // 1. Adicionar Log no Histórico da Sessão
    // NOTA DE AUDITORIA (ACH-01): onAdicionarLog já incrementa a aula de forma atômica no App.tsx.
    // Invocação prévia de onAtualizarAula causava dupla contagem na mesma aula.
    const novoLog: Omit<LogSessao, 'id'> = {
      data: new Date(dataResolucao + 'T12:00:00').toISOString(),
      materiaId: materiaModalId,
      aulaId: aulaModalId,
      duracaoMinutos: Math.round(totalNovas * 2.5),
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
            onClick={() => setModalManualAberto(true)}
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
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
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
                  value={metaAssertividade}
                  onChange={e => setMetaAssertividade(parseInt(e.target.value) || 80)}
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
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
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
                {estatisticasAulas.percGlobalConcluido}% de cobertura total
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
                {estatisticasAulas.horasTotais}h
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
                    Estimativa matemática de quando você finalizará 100% das 284 aulas
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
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
              Distribuição Geral de Status das 284 Aulas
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
              {estatisticasAulas.porMateria.map(item => (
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

                  <div className="flex items-center justify-between text-[11px] font-mono text-[#64748B]">
                    <span>{item.concluidas} de {item.total} aulas concluídas</span>
                    <span>{item.horas}h líquidas</span>
                  </div>
                </div>
              ))}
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
                {estatisticasFlashcards.questoesFlash > 0 ? `${estatisticasFlashcards.taxaRetencaoGlobal}%` : (estatisticasFlashcards.totalSessoes > 0 ? '—' : '0%')}
              </span>
              <span className="text-[10px] text-emerald-500/80 font-sans mt-0.5 block">
                {estatisticasFlashcards.questoesFlash > 0 ? 'Média de retenção ativa' : 'Nenhuma sessão'}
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
                          {item.materia.sigla}
                        </span>
                        <span className="font-semibold text-xs text-white truncate min-w-0">{item.materia.nome}</span>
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
                                {item.materia.sigla}
                              </span>
                              <span className="truncate">{item.materia.nome}</span>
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
                                    <Layers size={14} /> Subtópicos Canônicos (L3) de [{item.materia.sigla}] {item.materia.nome}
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
                <span className="text-[10px] text-[#64748B] font-mono">Cebraspe/FGV</span>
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
                A extensão do Chrome envia automaticamente cada resolução para <code className="text-[#38BDF8] bg-[#0C0E12] px-1 py-0.5 rounded">http://tcu.local/api/questoes</code> via rede local ou Tailscale.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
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
                    <th className="py-3 px-4 text-center">Bancas Registradas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/60 font-mono">
                  {estatisticasQConcursos.listaPorMateria.map((item, idx) => {
                    const matKey = item.materia?.id || `qc-unknown-${idx}`;
                    return (
                      <tr key={`qc-mat-${matKey}`} className="hover:bg-[#1E293B]/20 transition-colors">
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
                        <td className="py-3 px-4 text-center text-[10px] text-[#94A3B8]">
                          {item.bancasStr}
                        </td>
                      </tr>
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
                    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
                  });
                  return (
                    <div key={log.id} className="p-3.5 hover:bg-[#1E293B]/20 transition-colors flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`p-1.5 rounded-lg shrink-0 ${acertou ? 'bg-emerald-950/60 text-emerald-400' : 'bg-rose-950/60 text-rose-400'}`}>
                          {acertou ? <CheckCircle size={16} /> : <XCircle size={16} />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-white truncate">
                              {log.materiaId}
                            </span>
                            <span className="text-[10px] font-mono text-[#64748B]">
                              {log.aulaId}
                            </span>
                          </div>
                          {log.comentarios && (
                            <p className="text-[11px] text-[#94A3B8] truncate mt-0.5">
                              {log.comentarios}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono text-[10px] text-[#64748B]">
                        <span>{dataFmt}</span>
                        <div className="text-[9px] text-[#38BDF8]">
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
                  {materiaDetalhesModal.materia.sigla}
                </span>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white font-display">
                    {materiaDetalhesModal.materia.nome}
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
