import React, { useState, useEffect } from 'react';
import { calcularMetricasConsolidadas, obterMetricasReconciliadasAula } from '../utils/metricasConsolidadas';
import { formatarDataBrasilia } from '../utils/dateUtils';
import { casarMateriaLog, isLogTcuLocal } from '../utils/historicoMerger';
import { obterMetaSemanalHoras, obterMetaDiariaHoras } from '../utils/cronogramaUtils';
import { 
  BookOpen, 
  CheckCircle, 
  Clock, 
  AlertTriangle, 
  Percent, 
  ThumbsUp, 
  HelpCircle,
  Calendar,
  Hourglass,
  Gauge,
  RotateCcw,
  Sliders,
  TrendingUp,
  Award,
  Zap,
  ChevronRight,
  ArrowLeft,
  Search,
  Filter,
  Edit2,
  Trash2,
  Check,
  X,
  BookMarked
} from 'lucide-react';

import { Materia, LogSessao, Simulado, RedacaoCorrigida } from '../types';
import GuiaEstudos from './GuiaEstudos';

interface StatsProps {
  materias: Materia[];
  historico: LogSessao[];
  simulados?: Simulado[];
  redacoes?: RedacaoCorrigida[];
  onSelectMateria: (materiaId: string) => void;
  inicialMostrarHistorico?: boolean;
  onToggleHistorico?: (aberto: boolean) => void;
  onReiniciarCicloAulas?: () => void;
  onEditarLog?: (logId: string, updates: Partial<LogSessao>) => void;
  onExcluirLog?: (logId: string) => void;
  onLimparHistoricoMateria?: (materiaId: string) => Promise<void> | void;
  inicialMostrarGuia?: boolean;
  onToggleGuia?: (aberto: boolean) => void;
}

export default function DashboardStats({ 
  materias, 
  historico, 
  simulados = [], 
  redacoes = [], 
  onSelectMateria, 
  inicialMostrarHistorico = false, 
  onToggleHistorico, 
  onReiniciarCicloAulas,
  onEditarLog,
  onExcluirLog,
  onLimparHistoricoMateria,
  inicialMostrarGuia = false,
  onToggleGuia
}: StatsProps) {
  // Estado para Edição Inline de Log no Histórico
  const [logEmEdicaoId, setLogEmEdicaoId] = useState<string | null>(null);
  const [editDuracaoMin, setEditDuracaoMin] = useState<number>(0);
  const [editQAcertos, setEditQAcertos] = useState<number>(0);
  const [editQErros, setEditQErros] = useState<number>(0);
  const [editQResolv, setEditQResolv] = useState<number>(0);
  const [editComentarios, setEditComentarios] = useState<string>('');
  // --- 1. ESTADOS DO TIMER DA PROVA & PROJEÇÃO ---
  const [dataProva, setDataProva] = useState<string>(() => {
    return localStorage.getItem('superestrategico_data_prova') || '2027-06-29T13:00:00';
  });
  const [showEditDate, setShowEditDate] = useState(false);
  const [tempDate, setTempDate] = useState(dataProva.split('T')[0]);
  const [countdownStr, setCountdownStr] = useState('');
  
  // Meta de aulas concluídas por semana para simulação (padrão: 6 aulas/semana, blindada contra zero ou nulo)
  const [metaAulasSemana, setMetaAulasSemana] = useState<number>(() => {
    const saved = localStorage.getItem('superestrategico_meta_aulas_semana');
    return Math.max(1, Number(saved) || 6);
  });

  // Ciclos completos do edital fechados persistidos na nuvem/localStorage (padrão 0)
  const [ciclosFechadosBase, setCiclosFechadosBase] = useState<number>(() => {
    const saved = localStorage.getItem('superestrategico_edital_ciclos_fechados');
    return saved ? parseInt(saved, 10) : 0;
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
  const [planejamentoTick, setPlanejamentoTick] = useState<number>(0);
  const [limiteLogsVisiveis, setLimiteLogsVisiveis] = useState<number>(100);

  // Reatividade em tempo real às atualizações remotas de configurações (Cross-Device)
  useEffect(() => {
    const handleRemoteUpdate = () => {
      setPlanejamentoTick(t => t + 1);
      const savedData = localStorage.getItem('superestrategico_data_prova');
      if (savedData && savedData !== dataProva) {
        setDataProva(savedData);
        setTempDate(savedData.split('T')[0]);
      }
      const savedMeta = localStorage.getItem('superestrategico_meta_aulas_semana');
      if (savedMeta !== null) {
        const parsed = Math.max(1, Number(savedMeta) || 6);
        if (parsed !== metaAulasSemana) {
          setMetaAulasSemana(parsed);
        }
      }
      const savedCiclos = localStorage.getItem('superestrategico_edital_ciclos_fechados');
      if (savedCiclos) {
        const parsedCiclos = parseInt(savedCiclos, 10);
        if (!isNaN(parsedCiclos) && parsedCiclos !== ciclosFechadosBase) {
          setCiclosFechadosBase(parsedCiclos);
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
    };

    window.addEventListener('superestrategico_planejamento_updated', handleRemoteUpdate);
    window.addEventListener('superestrategico_dashboard_config_updated', handleRemoteUpdate);
    window.addEventListener('superestrategico_config_updated', handleRemoteUpdate);
    window.addEventListener('superestrategico_remote_sync', handleRemoteUpdate);
    return () => {
      window.removeEventListener('superestrategico_planejamento_updated', handleRemoteUpdate);
      window.removeEventListener('superestrategico_dashboard_config_updated', handleRemoteUpdate);
      window.removeEventListener('superestrategico_config_updated', handleRemoteUpdate);
      window.removeEventListener('superestrategico_remote_sync', handleRemoteUpdate);
    };
  }, [dataProva, metaAulasSemana, ciclosFechadosBase, metaPadrao]);

  const handleIncrementarCicloEdital = () => {
    const confirmar = typeof window !== 'undefined'
      ? window.confirm("Parabéns pelo fechamento de 100% do Edital do TCU! 🎉\n\nDeseja registrar +1 ciclo e reiniciar os status das aulas para 'Não Iniciado' para o próximo ciclo? (Todo o seu histórico de horas, sessões e questões será 100% preservado!)")
      : true;

    if (!confirmar) return;

    const novoCiclo = ciclosFechadosBase + 1;
    setCiclosFechadosBase(novoCiclo);
    localStorage.setItem('superestrategico_edital_ciclos_fechados', novoCiclo.toString());
    window.dispatchEvent(new Event('superestrategico_config_updated'));
    window.dispatchEvent(new CustomEvent('superestrategico_dashboard_config_updated', {
      detail: { edital_ciclos_fechados: novoCiclo }
    }));
    window.dispatchEvent(new CustomEvent('superestrategico_live_push', { detail: { scope: 'full', isExplicitUserAction: true } }));

    if (onReiniciarCicloAulas) {
      onReiniciarCicloAulas();
    }
  };

  // --- ESTADOS DO HISTÓRICO EXPANDIDO ---
  const [mostrarHistoricoCompleto, setMostrarHistoricoCompleto] = useState(inicialMostrarHistorico);

  useEffect(() => {
    setMostrarHistoricoCompleto(inicialMostrarHistorico);
  }, [inicialMostrarHistorico]);

  const alternarHistorico = (aberto: boolean) => {
    setMostrarHistoricoCompleto(aberto);
    onToggleHistorico?.(aberto);
  };

  // --- SUBVISÃO DO GUIA DE ESTUDOS (sem aba no menu, rota /guia) ---
  const [mostrarGuia, setMostrarGuia] = useState(inicialMostrarGuia);

  useEffect(() => {
    setMostrarGuia(inicialMostrarGuia);
  }, [inicialMostrarGuia]);

  const alternarGuia = (aberto: boolean) => {
    setMostrarGuia(aberto);
    onToggleGuia?.(aberto);
  };

  const [abaHistorico, setAbaHistorico] = useState<'semanas' | 'materias' | 'logs'>('semanas');
  const [materiaFiltro, setMateriaFiltro] = useState<string>('all');
  const [tipoFiltro, setTipoFiltro] = useState<string>('all');
  const [buscaLog, setBuscaLog] = useState<string>('');
  const [isLimpandoMateria, setIsLimpandoMateria] = useState<boolean>(false);

  // Atualizar contagem regressiva ao vivo
  useEffect(() => {
    const tick = () => {
      const probe = new Date(dataProva);
      const agora = new Date();
      const diff = probe.getTime() - agora.getTime();

      if (diff <= 0) {
        setCountdownStr('PROVA EM ANDAMENTO / CONCLUÍDA');
        return;
      }

      const d = Math.floor(diff / (1000 * 60 * 60 * 24));
      const h = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const s = Math.floor((diff % (1000 * 60)) / 1000);

      setCountdownStr(`${d}d ${h.toString().padStart(2, '0')}h ${m.toString().padStart(2, '0')}m ${s.toString().padStart(2, '0')}s`);
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [dataProva]);

  const handleSalvarNovaData = () => {
    const novaDataComHora = `${tempDate}T13:00:00`;
    setDataProva(novaDataComHora);
    localStorage.setItem('superestrategico_data_prova', novaDataComHora);
    setShowEditDate(false);
    window.dispatchEvent(new Event('superestrategico_config_updated'));
    window.dispatchEvent(new CustomEvent('superestrategico_live_push', { detail: { scope: 'full', isExplicitUserAction: true } }));
  };

  const handleSalvarMetaAulas = (val: number) => {
    const safeVal = Math.max(1, Number(val) || 6);
    setMetaAulasSemana(safeVal);
    localStorage.setItem('superestrategico_meta_aulas_semana', safeVal.toString());
    window.dispatchEvent(new Event('superestrategico_config_updated'));
    window.dispatchEvent(new CustomEvent('superestrategico_live_push', { detail: { scope: 'full', isExplicitUserAction: true } }));
  };

  const listaRedacoes = (redacoes && redacoes.length > 0) ? redacoes : (() => {
    try {
      const raw = typeof window !== 'undefined' ? localStorage.getItem('superestrategico_redacoes_historico') : null;
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  })();

  const metricasConsolidadas = calcularMetricasConsolidadas(materias, historico, { ciclosFechadosBase, metaPadrao }, simulados, listaRedacoes);

  const {
    totalHoras,
    totalQuestoes,
    totalAcertos,
    totalErros,
    taxaAcertoGeral: percentualGeralAcertos
  } = metricasConsolidadas.geral;

  const {
    totalAulas,
    aulasConcluidas: concluidasAulas,
    percentualConcluido: percentualEdital,
    vezesEditalCiclado
  } = metricasConsolidadas.edital;

  const materiasPerformance = metricasConsolidadas.porMateria;

  const horasHoje = metricasConsolidadas.periodizadas.hoje.horas;
  const questoesHoje = metricasConsolidadas.periodizadas.hoje.questoes;
  const acertosHoje = metricasConsolidadas.periodizadas.hoje.acertos;

  const horasSemana = metricasConsolidadas.periodizadas.ultimos7Dias.horas;
  const questoesSemana = metricasConsolidadas.periodizadas.ultimos7Dias.questoes;
  const acertosSemana = metricasConsolidadas.periodizadas.ultimos7Dias.acertos;
  const percentualAcertosSemana = metricasConsolidadas.periodizadas.ultimos7Dias.taxaAcerto;

  const horasMes = metricasConsolidadas.periodizadas.ultimos30Dias.horas;

  // ACH-F6-07 & ACH-F7-02: Denominadores dinâmicos para barras de Horas Periodizadas sincronizados com o Cronograma Semanal
  const planejamentoSalvo = React.useMemo(() => {
    try {
      if (typeof window === 'undefined') return null;
      const raw =
        localStorage.getItem('superestrategico_planejamento_semanal') ||
        localStorage.getItem('superestrategico_planejamento_semanal_v1');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, [historico, planejamentoTick]);
  const metaSemanalHorasBarra = Math.max(1, obterMetaSemanalHoras(planejamentoSalvo));
  const metaDiariaHorasBarra = Math.max(0.5, obterMetaDiariaHoras(planejamentoSalvo));
  const metaMensalHorasBarra = Math.max(4, Number(((metaSemanalHorasBarra / 7) * 30).toFixed(1)));

  // --- 4. VELOCIDADE DE CONCLUSÃO DO EDITAL (META ESCOLHIDA VS RITMO REAL DE REFERÊNCIA) ---
  // Aulas concluídas nos últimos 7 dias via SSOT canônico (metricasConsolidadas)
  const concluidoNaSemanaReal = metricasConsolidadas.ritmo.aulasConcluidasUltimos7Dias;

  const aulasRestantes = Math.max(0, totalAulas - concluidasAulas);

  // Projeção baseada em Ritmo Real dos últimos 7 dias (referência/comparação)
  const semanasFaltantesReal = concluidoNaSemanaReal > 0 ? (aulasRestantes / concluidoNaSemanaReal) : 0;
  const mesesFaltantesReal = semanasFaltantesReal / 4.345;
  const dataEstimadaEditalReal = new Date();
  if (semanasFaltantesReal > 0) {
    dataEstimadaEditalReal.setDate(dataEstimadaEditalReal.getDate() + Math.round(semanasFaltantesReal * 7));
  }

  // Projeção principal baseada na meta escolhida pelo usuário (unificada com /estatisticas)
  const ritmoEfetivoProjecao = Math.max(1, metaAulasSemana);
  const semanasFaltantesSimulado = aulasRestantes / ritmoEfetivoProjecao;
  const mesesFaltantesSimulado = semanasFaltantesSimulado / 4.345;
  const dataEstimadaEditalSimulado = new Date();
  if (semanasFaltantesSimulado > 0) {
    dataEstimadaEditalSimulado.setDate(dataEstimadaEditalSimulado.getDate() + Math.round(semanasFaltantesSimulado * 7));
  }

  // Seleção ativa unificada com /estatisticas (meta escolhida pelo usuário; ritmo real exibido como referência)
  const semanasFaltantesProjecao = semanasFaltantesSimulado;
  const mesesFaltantesProjecao = mesesFaltantesSimulado;
  const dataEstimadaEdital = dataEstimadaEditalSimulado;

  // --- 5. ESTATÍSTICA DE CICLOS DO EDITAL COMPLETO ---
  // Um ciclo ideal do edital consiste em 17 disciplinas cicladas.
  // Podemos expressar que o edital foi "ciclado" à medida que as matérias tiveram logs associados.
  const totalGeralCiclosSessoes = (historico || []).filter(isLogTcuLocal).length;
  // Quantas vezes o edital completo foi ciclado (obtido do motor consolidado de ciclos sucessivos)
  // vezesEditalCiclado já vem calculado em metricasConsolidadas.edital

  // Encontrar matérias mais vs menos cicladas e controle das não estudadas (ACH-F5-09)
  const performanceOrdenadaPorCiclos = [...materiasPerformance].sort((a, b) => {
    if (b.ciclosContagem !== a.ciclosContagem) return b.ciclosContagem - a.ciclosContagem;
    if (b.percentualConcluido !== a.percentualConcluido) return b.percentualConcluido - a.percentualConcluido;
    return b.horas - a.horas;
  });
  const maisCiclada = performanceOrdenadaPorCiclos[0];
  const menosCiclada = performanceOrdenadaPorCiclos[performanceOrdenadaPorCiclos.length - 1];

  const materiasNaoSincronizadas = materiasPerformance.filter(
    m => m.ciclosContagem === 0 && m.horas === 0 && m.questoes === 0 && m.aulasConcluidas === 0
  );
  const numMateriasNaoSincronizadas = materiasNaoSincronizadas.length;

  // --- CÁLCULOS DO HISTÓRICO COMPLETO ---
  // Agrupar logs + simulados + redações por semana (segunda a domingo) estritamente no fuso de Brasília (ACH-F5-05 & ACH-F7-06)
  const logsPorSemana: { 
    [semanaStr: string]: { 
      logs: LogSessao[]; 
      inicio: Date; 
      fim: Date; 
      horasTotal: number;
      questoesResolvidas: number;
      questoesAcertadas: number;
      materiasEstudadas: { [materiaId: string]: { sessions: number; sigla: string; cor: string; nome: string } }
    } 
  } = {};

  const obterOuCriarSemana = (dataRaw: string | undefined) => {
    if (!dataRaw) return null;
    const dataCivil = formatarDataBrasilia(dataRaw);
    if (!dataCivil || !/^\d{4}-\d{2}-\d{2}$/.test(dataCivil)) return null;
    const [ano, mes, dia] = dataCivil.split('-').map(Number);
    const dateObj = new Date(ano, mes - 1, dia, 12, 0, 0);
    if (isNaN(dateObj.getTime())) return null;

    const diaSemana = dateObj.getDay();
    const diffParaSegunda = dateObj.getDate() - diaSemana + (diaSemana === 0 ? -6 : 1);
    const segunda = new Date(dateObj);
    segunda.setDate(diffParaSegunda);
    segunda.setHours(0, 0, 0, 0);

    const domingo = new Date(segunda);
    domingo.setDate(segunda.getDate() + 6);
    domingo.setHours(23, 59, 59, 999);

    const f = (d: Date) => `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}`;
    const semanaKey = `Semana de ${f(segunda)} a ${f(domingo)}`;

    if (!logsPorSemana[semanaKey]) {
      logsPorSemana[semanaKey] = {
        logs: [],
        inicio: segunda,
        fim: domingo,
        horasTotal: 0,
        questoesResolvidas: 0,
        questoesAcertadas: 0,
        materiasEstudadas: {}
      };
    }
    return logsPorSemana[semanaKey];
  };

  (historico || []).filter(isLogTcuLocal).forEach(log => {
    const dataCivil = formatarDataBrasilia(log.data);
    const item = obterOuCriarSemana(dataCivil);
    if (!item) return;

    item.logs.push(log);
    item.horasTotal += (log.duracaoMinutos || 0) / 60;
    const ac = Math.max(0, log.questoesAcertadas || 0);
    const er = Math.max(0, log.questoesErradas || 0);
    const res = (ac + er > 0) ? (ac + er) : Math.max(0, log.questoesResolvidas || 0);
    item.questoesResolvidas += res;
    item.questoesAcertadas += Math.min(res, ac);

    // Achar matéria (casamento canônico por ID, sigla ou nome normalizado — AUD-04)
    const mat = materias.find(m => casarMateriaLog(m, log.materiaId));
    if (mat) {
      if (!item.materiasEstudadas[mat.id]) {
        item.materiasEstudadas[mat.id] = {
          sessions: 0,
          sigla: mat.sigla,
          cor: mat.cor,
          nome: mat.nome
        };
      }
      item.materiasEstudadas[mat.id].sessions++;
    }
  });

  // Incorporar Simulados realizados na evolução semanal (ACH-F7-06)
  (simulados || []).forEach(sim => {
    if (!sim || sim.realizado === false) return;
    const ac = Math.max(0, sim.questoesAcertadas || 0);
    const er = Math.max(0, sim.questoesErradas || 0);
    const simMin = Math.max(0, sim.tempoGastoMinutos || (sim as any).duracaoMinutos || 0);
    if (ac + er <= 0 && simMin <= 0) return;
    const item = obterOuCriarSemana(sim.data);
    if (!item) return;
    item.horasTotal += simMin / 60;
    item.questoesResolvidas += ac + er;
    item.questoesAcertadas += ac;
  });

  // Incorporar Redações corrigidas na evolução semanal (ACH-F7-06)
  (listaRedacoes || []).forEach(red => {
    const dataRed = red?.dataCriacao || (red as any)?.data;
    if (!red || !dataRed) return;
    const item = obterOuCriarSemana(dataRed);
    if (!item) return;
    item.horasTotal += Math.max(0, red.tempoGastoMinutos || 0) / 60;
  });

  // Ordenar semanas decrescente
  const semanasGerais = Object.keys(logsPorSemana).sort((a, b) => {
    return logsPorSemana[b].inicio.getTime() - logsPorSemana[a].inicio.getTime();
  });

  // Filtro de logs brutos com busca rápida e suporte a aliases canônicos
  const logsFiltrados = historico.filter(log => {
    if (!log) return false;
    if (materiaFiltro !== 'all') {
      const matAlvo = materias.find(m => m.id === materiaFiltro);
      const siglaUpper = matAlvo?.sigla?.toUpperCase();
      const match = log.materiaId === materiaFiltro ||
        (siglaUpper && log.materiaId?.toUpperCase() === siglaUpper) ||
        (materiaFiltro === 'direito_processual_civil' && ['cpc', 'dir_proc_civil', 'dir_processual_civil'].includes(log.materiaId?.toLowerCase()));
      if (!match) return false;
    }
    if (tipoFiltro !== 'all' && log.tipo !== tipoFiltro) return false;
    if (buscaLog.trim()) {
      const term = buscaLog.toLowerCase();
      const mat = materias.find(m => m.id === log.materiaId || (m.sigla && m.sigla.toUpperCase() === log.materiaId?.toUpperCase()));
      const aulaLog = mat?.aulas?.find(a => a.id === log.aulaId);
      const combined = `${mat?.nome || ''} ${mat?.sigla || ''} ${aulaLog?.titulo || ''} ${log.aulaId || ''} ${log.comentarios || ''} ${log.tipo || ''}`.toLowerCase();
      if (!combined.includes(term)) return false;
    }
    return true;
  });

  // Se o histórico completo carregar, renderiza este painel dedicado imperial:
  if (mostrarHistoricoCompleto) {
    return (
      <div className="space-y-6 animate-editorial-node" id="historico-completo-root">
        {/* CABEÇALHO IMPERIAL DO HISTÓRICO */}
        <div className="bg-[#0F172A] border border-[#1E293B] p-6 rounded relative overflow-hidden" id="historico-header-imperial">
          <div className="absolute right-0 top-0 w-24 h-24 bg-[#C5A059]/10 rounded-full blur-2xl pointer-events-none"></div>
          
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <button
              onClick={() => alternarHistorico(false)}
              className="text-xs text-[#C5A059] hover:text-white bg-[#1E293B] border border-[#1E293B] hover:border-[#C5A059]/40 px-3 py-1.5 rounded transition-all flex items-center gap-2 cursor-pointer font-sans"
            >
              <ArrowLeft size={14} /> Voltar ao Cockpit Geral
            </button>
            <span className="text-[10px] bg-[#C5A059]/10 text-[#C5A059] border border-[#C5A059]/20 px-2.5 py-0.5 rounded font-mono font-bold tracking-widest uppercase">
              Relatório Geral Retroativo
            </span>
          </div>

          <div className="mt-4">
            <h2 className="text-xl font-display font-bold text-white tracking-tight flex items-center gap-2.5">
              <RotateCcw size={22} className="text-[#C5A059]" /> Histórico & Controle de Ciclos Completo
            </h2>
            <p className="text-xs text-[#94A3B8] max-w-3xl mt-1 leading-relaxed">
              Analise de forma agregada a evolução dos seus ciclos semanais do TCU. Controle o aproveitamento de questões por bloco, rastreie o cumprimento do edital por matéria e confira cada sessão retroativamente de forma sincronizada com o material Estratégia.
            </p>
          </div>

          {/* GRID DE STATS RESUMIDAS */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 items-stretch mt-6">
            <div className="bg-[#0C0E12] border border-[#1E293B] p-2.5 sm:p-4 rounded text-center">
              <span className="text-[9px] sm:text-[10px] text-[#64748B] uppercase tracking-wider block font-mono">Sessões Realizadas</span>
              <span className="text-xs sm:text-sm font-bold text-white font-mono mt-1 block">{totalGeralCiclosSessoes} blocos</span>
              <span className="text-[8px] sm:text-[9px] text-[#C5A059] mt-0.5 block truncate">acumulado histórico</span>
            </div>
            
            <div className="bg-[#0C0E12] border border-[#1E293B] p-2.5 sm:p-4 rounded text-center">
              <span className="text-[9px] sm:text-[10px] text-[#64748B] uppercase tracking-wider block font-mono">Edital Ciclado</span>
              <span className="text-xs sm:text-sm font-bold text-[#C5A059] font-mono mt-1 block">{vezesEditalCiclado}x</span>
              <span className="text-[8px] sm:text-[9px] text-[#94A3B8] mt-0.5 block truncate">
                {concluidasAulas >= totalAulas && totalAulas > 0 ? '100% concluído' : `${percentualEdital}% do edital`}
              </span>
            </div>

            <div className="bg-[#0C0E12] border border-[#1E293B] p-2.5 sm:p-4 rounded text-center">
              <span className="text-[9px] sm:text-[10px] text-[#64748B] uppercase tracking-wider block font-mono">Aproveitamento</span>
              <span className="text-xs sm:text-sm font-bold text-emerald-400 font-mono mt-1 block">
                {percentualGeralAcertos > 0 ? `${percentualGeralAcertos}%` : 'N/A'}
              </span>
              <span className="text-[8px] sm:text-[9px] text-slate-400 mt-0.5 block truncate">{totalQuestoes} Q resolvidas</span>
            </div>

            <div className="bg-[#0C0E12] border border-[#1E293B] p-2.5 sm:p-4 rounded text-center border-l-2 border-l-[#C5A059]">
              <span className="text-[10px] text-[#64748B] uppercase tracking-wider block font-mono">Carga Horária Acumulada</span>
              <span className="text-sm font-bold text-white font-mono mt-1 block">{totalHoras.toFixed(2)}h</span>
              <span className="text-[9px] text-emerald-500 mt-0.5 block">sincronizado com o cronograma</span>
            </div>
          </div>
        </div>

        {/* INTEGRATED TABS SELECTOR */}
        <div className="border-b border-[#1E293B] flex gap-2 overflow-x-auto no-scrollbar whitespace-nowrap touch-pan-x pb-px" id="historico-tabs">
          <button
            onClick={() => setAbaHistorico('semanas')}
            className={`min-h-[44px] px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition-all border-b-2 cursor-pointer shrink-0 touch-manipulation active:scale-95 flex items-center justify-center ${abaHistorico === 'semanas' ? 'border-[#C5A059] text-white bg-[#0F172A]' : 'border-transparent text-[#64748B] hover:text-[#C5A059]'}`}
          >
            📅 Evolução por Semanas
          </button>
          
          <button
            onClick={() => setAbaHistorico('materias')}
            className={`min-h-[44px] px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition-all border-b-2 cursor-pointer shrink-0 touch-manipulation active:scale-95 flex items-center justify-center ${abaHistorico === 'materias' ? 'border-[#C5A059] text-white bg-[#0F172A]' : 'border-transparent text-[#64748B] hover:text-[#C5A059]'}`}
          >
            🧪 Ciclos por Disciplina
          </button>

          <button
            onClick={() => setAbaHistorico('logs')}
            className={`min-h-[44px] px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition-all border-b-2 cursor-pointer shrink-0 touch-manipulation active:scale-95 flex items-center justify-center ${abaHistorico === 'logs' ? 'border-[#C5A059] text-white bg-[#0F172A]' : 'border-transparent text-[#64748B] hover:text-[#C5A059]'}`}
          >
            📝 Histórico de Logs Individuais
          </button>
        </div>

        {/* TAB 1: EVOLUÇÃO POR SEMANAS */}
        {abaHistorico === 'semanas' && (
          <div className="space-y-4" id="aba-historico-semanas">
            <h3 className="text-xs font-display font-medium text-white uppercase tracking-wider flex items-center gap-1.5">
              <Calendar size={14} className="text-[#C5A059]" /> Histórico de Estudos Agrupado por Semana
            </h3>
            
            {semanasGerais.length === 0 ? (
              <div className="bg-[#0F172A] border border-[#1E293B] p-8 rounded text-center">
                <p className="text-xs text-[#94A3B8]">Nenhuma sessão de estudo registrada até o momento.</p>
                <p className="text-[11px] text-[#64748B] mt-1">Abra o cronômetro no menu "Ciclo de Estudo" e realize sessões para registrar ciclos.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {semanasGerais.map(weekStr => {
                  const item = logsPorSemana[weekStr];
                  const acertosPct = item.questoesResolvidas > 0 ? Math.round((item.questoesAcertadas / item.questoesResolvidas) * 100) : 0;
                  
                  return (
                    <div key={weekStr} className="bg-[#0F172A] border border-[#1E293B] p-5 rounded hover:border-[#C5A059]/35 transition-colors duration-200">
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#1E293B]/60 pb-3 mb-4">
                        <div>
                          <h4 className="text-xs font-bold text-white font-mono">{weekStr}</h4>
                          <span className="text-[10px] text-[#64748B] font-mono">
                            Período de segunda a domingo
                          </span>
                        </div>
                        
                        <div className="flex flex-wrap gap-2 font-mono text-[9px]">
                          <span className="bg-[#1E293B] text-slate-300 px-2 py-1 border border-[#2D3748] rounded">
                            ⏱️ {item.horasTotal.toFixed(1)}h líquidas
                          </span>
                          <span className="bg-[#1E293B] text-slate-300 px-2 py-1 border border-[#2D3748] rounded">
                            🔄 {item.logs.length} blocos focados
                          </span>
                          <span className="bg-[#1E293B] text-emerald-400 px-2 py-1 border border-emerald-500/20 rounded">
                            🎯 {item.questoesResolvidas} Q ({acertosPct}% acertos)
                          </span>
                        </div>
                      </div>

                      {/* DISCIPLINAS ESTUDADAS NA SEMANA */}
                      <div>
                        <h5 className="text-[10px] text-[#64748B] uppercase font-mono tracking-widest mb-2 font-bold">Matérias cicle-avançadas nesta Semana:</h5>
                        <div className="flex flex-wrap gap-2.5">
                          {Object.values(item.materiasEstudadas).map(matStudied => (
                            <div 
                              key={matStudied.sigla}
                              className="px-2.5 py-1.5 bg-[#0C0E12] border border-[#1E293B] hover:border-[#C5A059]/30 rounded flex items-center gap-2 text-xs font-mono transition-colors"
                              title={matStudied.nome}
                            >
                              <span className="w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: matStudied.cor }} />
                              <span className="font-bold text-white">{matStudied.sigla}</span>
                              <span className="text-[#64748B] font-black bg-[#1E293B] px-1.5 py-0.5 rounded text-[9px]">
                                {matStudied.sessions}x
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: CICLOS POR DISCIPLINA */}
        {abaHistorico === 'materias' && (
          <div className="space-y-4" id="aba-historico-materias">
            <h3 className="text-xs font-display font-medium text-white uppercase tracking-wider flex items-center gap-1.5">
              <BookOpen size={14} className="text-[#C5A059]" /> Estatísticas de Ciclos Detalhadas por Disciplina
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {materiasPerformance.map(m => {
                const mPerc = m.questoes > 0 ? Math.round((m.acertos / m.questoes) * 100) : 0;
                // Filtrar logs e ordená-los por data decrescente
                const logsMateria = historico
                  .filter(l => isLogTcuLocal(l) && casarMateriaLog(m, l.materiaId))
                  .sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());

                return (
                  <div key={m.id} className="bg-[#0F172A] border border-[#1E293B] p-5 rounded hover:border-[#C5A059]/35 transition-all">
                    {/* Linha superior */}
                    <div className="flex justify-between items-start gap-2 border-b border-[#1E293B]/60 pb-3 mb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 text-[10px] font-mono font-black rounded text-white" style={{ backgroundColor: m.cor }}>
                            {m.sigla}
                          </span>
                          <h4 className="text-xs font-bold text-white truncate max-w-[200px]">{m.nome}</h4>
                        </div>
                        <div className="text-[10px] text-[#64748B] mt-0.5 font-mono">
                          Progresso do Edital: <strong className="text-white">{m.aulasConcluidas}/{m.aulasQuantidade} aulas ({m.aulasQuantidade > 0 ? Math.round((m.aulasConcluidas / m.aulasQuantidade) * 100) : 0}%)</strong>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] font-mono font-bold text-[#C5A059] bg-[#C5A059]/10 border border-[#C5A059]/20 px-2 py-0.5 rounded">
                          {m.ciclosContagem}x Ciclos
                        </span>
                      </div>
                    </div>

                    {/* Resumão da performance */}
                    <div className="grid grid-cols-3 gap-2 text-center bg-[#0C0E12] border border-[#1E293B]/60 p-2 rounded font-mono text-[10px] mb-4">
                      <div>
                        <span className="text-[#64748B] block text-[9px] uppercase tracking-wider">Líquidas</span>
                        <span className="text-white font-bold">{m.horas.toFixed(2)}h</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block text-[9px] uppercase tracking-wider">Questões</span>
                        <span className="text-slate-300 font-bold">{m.questoes} Q</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block text-[9px] uppercase tracking-wider">Precisão</span>
                        <span className={`font-bold ${mPerc >= m.metaAcertos ? 'text-emerald-400' : 'text-amber-500'}`}>
                          {m.questoes > 0 ? `${mPerc}%` : '-'}
                        </span>
                      </div>
                    </div>

                    {/* Ciclos por Aula */}
                    <div className="mb-4">
                      <h5 className="text-[9px] font-mono font-bold text-[#64748B] mb-2 uppercase tracking-wide">Aproveitamento e Foco por Aula:</h5>
                      <div className="flex flex-wrap gap-1.5 max-h-none sm:max-h-[80px] sm:overflow-y-auto pr-1 no-scrollbar">
                        {m.aulasQuantidade > 0 ? (
                          // Find default material corresponding to this performance subject to map over its actual structure
                          (() => {
                            const fullMateria = materias.find(x => x.id === m.id);
                            return (fullMateria?.aulas || []).map(aula => {
                              const recAula = obterMetricasReconciliadasAula(aula, logsMateria);
                              const contagemAula = recAula.sessoesCount;
                              const qResolv = recAula.questoesResolvidas;
                              const qPct = recAula.taxaAcerto;
                              
                              let performanceColor = 'text-[#64748B] border-[#1E293B] bg-[#0C0E12]';
                              if (qResolv > 0) {
                                if (qPct >= m.metaAcertos) {
                                  performanceColor = 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 font-bold';
                                } else if (qPct >= 80) {
                                  performanceColor = 'bg-[#C5A059]/10 border-[#C5A059]/30 text-[#C5A059] font-bold';
                                } else {
                                  performanceColor = 'bg-rose-500/10 border-rose-500/30 text-rose-400 font-bold';
                                }
                              } else if (contagemAula > 0) {
                                  performanceColor = 'bg-[#1E293B]/40 border-[#2D3748] text-slate-300';
                              }

                              return (
                                <span 
                                  key={aula.id} 
                                  className={`text-[9px] font-mono px-2 py-0.5 rounded border transition-all ${performanceColor}`}
                                  title={`${aula.titulo}: ${contagemAula}x estudada | ${qResolv} Q (${qPct}% acertos)`}
                                >
                                  A{aula.numero.toString().padStart(2, '0')}: {qResolv > 0 ? `${qPct}% (${qResolv}Q)` : `${contagemAula}x`}
                                </span>
                              );
                            });
                          })()
                        ) : (
                          <span className="text-[9px] italic text-[#64748B]">Nenhuma aula vinculada.</span>
                        )}
                      </div>
                    </div>

                    {/* Historial de logs dessa matéria (Últimos 3) */}
                    <div>
                      <h5 className="text-[9px] font-mono font-bold text-[#64748B] mb-2 uppercase tracking-wide">Logs Recentes do Ciclo:</h5>
                      {logsMateria.length === 0 ? (
                        <p className="text-[9px] italic text-[#64748B]">Nenhuma sessão de estudo cadastrada nesta matéria.</p>
                      ) : (
                        <div className="space-y-1.5 max-h-[140px] overflow-y-auto no-scrollbar">
                          {logsMateria.slice(0, 3).map(log => (
                            <div key={log.id} className="text-[10px] bg-[#1E293B]/30 border border-[#1E293B] p-2 rounded flex justify-between items-center gap-2">
                              <div>
                                <span className="bg-[#1D4ED8]/40 border border-[#1D4ED8]/60 text-sky-300 text-[8px] font-bold px-1 py-0.2 rounded uppercase mr-1.5 whitespace-nowrap">
                                  {log.tipo}
                                </span>
                                <span className="text-slate-300">
                                  {formatarDataBrasilia(log.data).split('-').reverse().join('/')} • {log.duracaoMinutos} min
                                </span>
                              </div>
                              {log.questoesResolvidas > 0 && (
                                <span className="text-emerald-400 font-mono text-[9px] shrink-0">
                                  +{log.questoesAcertadas}/{log.questoesResolvidas}Q
                                </span>
                              )}
                            </div>
                          ))}
                          {logsMateria.length > 3 && (
                            <div className="text-center text-[9px] text-[#64748B] mt-1">
                              e mais {logsMateria.length - 3} sessões registradas...
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: HISTÓRICO DE LOGS INDIVIDUAIS */}
        {abaHistorico === 'logs' && (
          <div className="space-y-4" id="aba-historico-logs">
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 border-b border-[#1E293B] pb-3">
              <h3 className="text-sm font-display font-medium text-white uppercase tracking-wider flex items-center gap-1.5">
                <Sliders size={14} className="text-[#C5A059]" /> Registros de logs individuais filtrados
              </h3>
              
              {/* Filtros em linha e busca rápida */}
              <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                {/* Campo de Busca Rápida */}
                <div className="relative flex-1 sm:flex-none sm:w-56">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    value={buscaLog}
                    onChange={(e) => setBuscaLog(e.target.value)}
                    placeholder="Buscar matéria, aula, nota..."
                    className="w-full pl-8 pr-2.5 py-1.5 bg-[#0C0E12] border border-[#1E293B] rounded text-xs text-white placeholder-slate-500 outline-none focus:border-[#C5A059] font-sans"
                  />
                  {buscaLog && (
                    <button
                      type="button"
                      onClick={() => setBuscaLog('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {/* Filtro de matéria */}
                <select
                  value={materiaFiltro}
                  onChange={(e) => setMateriaFiltro(e.target.value)}
                  className="bg-[#0C0E12] border border-[#1E293B] rounded text-xs text-white px-2.5 py-1.5 outline-none focus:border-[#C5A059] font-mono cursor-pointer max-w-[200px] truncate"
                >
                  <option value="all">Todas as Matérias ({historico.length})</option>
                  {materias.map(m => {
                    const countMat = historico.filter(l => {
                      if (!l) return false;
                      return l.materiaId === m.id || (m.sigla && l.materiaId?.toUpperCase() === m.sigla.toUpperCase()) ||
                        (m.id === 'direito_processual_civil' && ['cpc', 'dir_proc_civil', 'dir_processual_civil'].includes(l.materiaId?.toLowerCase()));
                    }).length;
                    return (
                      <option key={m.id} value={m.id}>
                        {m.sigla} - {m.nome} ({countMat})
                      </option>
                    );
                  })}
                </select>

                {/* Filtro de tipo */}
                <select
                  value={tipoFiltro}
                  onChange={(e) => setTipoFiltro(e.target.value)}
                  className="bg-[#0C0E12] border border-[#1E293B] rounded text-xs text-white px-2.5 py-1.5 outline-none focus:border-[#C5A059] font-mono cursor-pointer"
                >
                  <option value="all">Todos os Tipos</option>
                  <option value="Teoria (PDF)">Teoria (PDF)</option>
                  <option value="Vídeo">Vídeo</option>
                  <option value="Questões">Questões</option>
                  <option value="Revisão">Revisão</option>
                  <option value="Flashcards">Flashcards</option>
                </select>

                {/* Botão de Purgar/Zerar Disciplina Selecionada */}
                {materiaFiltro !== 'all' && onLimparHistoricoMateria && (
                  <button
                    type="button"
                    disabled={isLimpandoMateria}
                    onClick={async () => {
                      const matObj = materias.find(m => m.id === materiaFiltro);
                      const matNome = matObj ? `${matObj.sigla} - ${matObj.nome}` : materiaFiltro;
                      if (window.confirm(`⚠️ ATENÇÃO: Deseja apagar TODOS os registros de estudo e zerar contadores de aulas da disciplina "${matNome}"?\n\nIsso removerá os registros do histórico, persistirá tombstones e garantirá que nenhum contador órfão ressuscite no Desktop ou Mobile.`)) {
                        try {
                          setIsLimpandoMateria(true);
                          await onLimparHistoricoMateria(materiaFiltro);
                        } finally {
                          setIsLimpandoMateria(false);
                        }
                      }
                    }}
                    className="px-2.5 py-1.5 bg-rose-950/40 hover:bg-rose-900/60 border border-rose-800/60 text-rose-300 hover:text-rose-100 rounded text-xs font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                    title="Apagar todos os registros e zerar contadores desta matéria"
                  >
                    <Trash2 size={13} className="text-rose-400" />
                    <span>{isLimpandoMateria ? 'Limpando...' : 'Zerar Matéria'}</span>
                  </button>
                )}
              </div>
            </div>

            {logsFiltrados.length === 0 ? (
              <div className="bg-[#0F172A] border border-[#1E293B] p-10 rounded text-center">
                <p className="text-xs text-[#94A3B8]">Nenhum registro de ciclo corresponde aos filtros selecionados.</p>
              </div>
            ) : (
              <div className="bg-[#0F172A] border border-[#1E293B] rounded overflow-hidden">
                {/* 1. VISUALIZAÇÃO EM CARDS MOBILE NATIVOS (< 768px - Sem scroll horizontal) */}
                <div className="md:hidden divide-y divide-[#1E293B]">
                  {logsFiltrados.slice(0, limiteLogsVisiveis).map(log => {
                    const mat = materias.find(m => m.id === log.materiaId || (m.sigla && m.sigla.toUpperCase() === log.materiaId?.toUpperCase()));
                    const aulaLog = mat?.aulas?.find(a => a.id === log.aulaId);
                    const isEditando = logEmEdicaoId === log.id;

                    if (isEditando) {
                      return (
                        <div key={log.id} className="p-3.5 bg-[#1E293B]/70 border-l-4 border-[#C5A059] space-y-3 font-sans">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-white font-mono">
                              {mat?.sigla} • Editando Registro
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {formatarDataBrasilia(log.data).split('-').reverse().join('/')}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <label className="text-[10px] text-slate-400 block mb-1">Duração (min):</label>
                              <input
                                type="number"
                                min="1"
                                value={editDuracaoMin}
                                onChange={(e) => setEditDuracaoMin(parseInt(e.target.value) || 0)}
                                className="w-full bg-[#0C0E12] border border-[#2D3748] rounded p-1.5 text-center text-xs text-white outline-none focus:border-[#C5A059]"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-slate-400 block mb-1">Questões (Ac/Er):</label>
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min="0"
                                  placeholder="Ac"
                                  value={editQAcertos}
                                  onChange={(e) => {
                                    const ac = parseInt(e.target.value) || 0;
                                    setEditQAcertos(ac);
                                    setEditQResolv(ac + editQErros);
                                  }}
                                  className="w-1/2 bg-[#0C0E12] border border-[#2D3748] rounded p-1.5 text-center text-xs text-emerald-400 font-bold outline-none focus:border-[#C5A059]"
                                />
                                <input
                                  type="number"
                                  min="0"
                                  placeholder="Er"
                                  value={editQErros}
                                  onChange={(e) => {
                                    const er = parseInt(e.target.value) || 0;
                                    setEditQErros(er);
                                    setEditQResolv(editQAcertos + er);
                                  }}
                                  className="w-1/2 bg-[#0C0E12] border border-[#2D3748] rounded p-1.5 text-center text-xs text-rose-400 font-bold outline-none focus:border-[#C5A059]"
                                />
                              </div>
                            </div>
                          </div>

                          <div>
                            <label className="text-[10px] text-slate-400 block mb-1">Comentários:</label>
                            <input
                              type="text"
                              value={editComentarios}
                              onChange={(e) => setEditComentarios(e.target.value)}
                              placeholder="Observações da sessão..."
                              className="w-full bg-[#0C0E12] border border-[#2D3748] rounded p-1.5 text-xs text-white outline-none focus:border-[#C5A059]"
                            />
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setLogEmEdicaoId(null)}
                              className="px-3 py-1.5 bg-[#1E293B] hover:bg-[#2D3748] text-slate-300 rounded text-xs font-medium"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onEditarLog?.(log.id, {
                                  duracaoMinutos: Math.max(1, editDuracaoMin),
                                  questoesResolvidas: editQResolv,
                                  questoesAcertadas: editQAcertos,
                                  questoesErradas: editQErros,
                                  comentarios: editComentarios
                                });
                                setLogEmEdicaoId(null);
                              }}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-bold flex items-center gap-1.5 shadow"
                            >
                              <Check size={14} /> Salvar
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={log.id} className="p-3.5 space-y-2 hover:bg-[#1E293B]/20 transition-colors">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-black text-white shrink-0" style={{ backgroundColor: mat?.cor || '#1D4ED8' }}>
                              {mat?.sigla || 'TCU'}
                            </span>
                            <span className="text-white text-xs font-semibold truncate">
                              {mat?.nome}
                            </span>
                          </div>
                          
                          {/* Ações Mobile de Toque Fácil */}
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setLogEmEdicaoId(log.id);
                                setEditDuracaoMin(log.duracaoMinutos || 0);
                                setEditQAcertos(log.questoesAcertadas || 0);
                                setEditQErros(log.questoesErradas || 0);
                                setEditQResolv(log.questoesResolvidas || 0);
                                setEditComentarios(log.comentarios || '');
                              }}
                              className="p-2 bg-[#1E293B] hover:bg-[#2D3748] text-slate-300 hover:text-[#C5A059] rounded border border-[#2D3748] transition-colors touch-manipulation min-w-[34px] min-h-[34px] flex items-center justify-center"
                              title="Editar registro"
                            >
                              <Edit2 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`Deseja realmente excluir este registro (${mat?.sigla || 'TCU'} - ${log.duracaoMinutos} min)? As métricas serão recalculadas.`)) {
                                  onExcluirLog?.(log.id);
                                }
                              }}
                              className="p-2 bg-rose-950/40 hover:bg-rose-900/60 text-rose-400 rounded border border-rose-900/50 transition-colors touch-manipulation min-w-[34px] min-h-[34px] flex items-center justify-center"
                              title="Excluir registro"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>

                        {aulaLog && (
                          <div className="text-[11px] text-[#C5A059] font-mono truncate">
                            Aula {aulaLog.numero.toString().padStart(2, '0')} — {aulaLog.titulo}
                          </div>
                        )}

                        <div className="flex items-center justify-between text-xs font-mono pt-1">
                          <div className="flex items-center gap-2">
                            <span className="px-1.5 py-0.5 bg-[#1E293B] text-[#A3E635] text-[10px] font-bold rounded">
                              {log.tipo}
                            </span>
                            <span className="text-white font-bold">
                              {log.duracaoMinutos} min
                            </span>
                          </div>

                          <div>
                            {log.questoesResolvidas > 0 ? (
                              <span className="text-emerald-400 font-bold">
                                {log.questoesAcertadas}/{log.questoesResolvidas} Q ({Math.round((log.questoesAcertadas / log.questoesResolvidas) * 100)}%)
                              </span>
                            ) : (
                              <span className="text-[#64748B] text-[10px] italic">Sem questões</span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
                          <span className="truncate max-w-[200px]">
                            {log.comentarios || <span className="italic text-slate-500">Sem observações</span>}
                          </span>
                          <span className="shrink-0 font-mono text-slate-500">
                            {formatarDataBrasilia(log.data).split('-').reverse().join('/')} {log.data.includes('T') ? new Date(log.data).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'}) : ''}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 2. VISUALIZAÇÃO EM TABELA DESKTOP (>= 768px) */}
                <div className="hidden md:block overflow-x-auto no-scrollbar">
                  <table className="min-w-[620px] w-full text-xs text-[#E2E8F0]">
                    <thead>
                      <tr className="border-b border-[#1E293B] bg-[#0C0E12] text-[#64748B] text-[10px] text-left uppercase tracking-widest font-mono">
                        <th className="py-3 px-4">Data</th>
                        <th className="py-3 px-4">Matéria</th>
                        <th className="py-3 px-4">Recurso/Tipo</th>
                        <th className="py-3 px-4 text-center">Duração</th>
                        <th className="py-3 px-4 text-center">Questões</th>
                        <th className="py-3 px-4">Comentários anotados</th>
                        <th className="py-3 px-4 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E293B]/60 font-mono font-medium">
                      {logsFiltrados.slice(0, limiteLogsVisiveis).map(log => {
                        const mat = materias.find(m => m.id === log.materiaId || (m.sigla && m.sigla.toUpperCase() === log.materiaId?.toUpperCase()));
                        const aulaLog = mat?.aulas?.find(a => a.id === log.aulaId);
                        const isEditando = logEmEdicaoId === log.id;
                        
                        if (isEditando) {
                          return (
                            <tr key={log.id} className="bg-[#1E293B]/60 border-l-2 border-[#C5A059]">
                              <td className="py-3 px-4 whitespace-nowrap text-slate-300">
                                {new Date(log.data).toLocaleDateString('pt-BR')} {new Date(log.data).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'})}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <div className="flex flex-col gap-0.5">
                                  <div>
                                    <span className="px-1.5 py-0.2 rounded text-[9px] font-black text-white mr-1.5" style={{ backgroundColor: mat?.cor }}>
                                      {mat?.sigla || 'TCU'}
                                    </span>
                                    <span className="text-white text-xs font-sans font-semibold">{mat?.nome}</span>
                                  </div>
                                  {aulaLog && (
                                    <span className="text-[10px] text-[#C5A059] font-mono truncate max-w-[240px]">
                                      Aula {aulaLog.numero.toString().padStart(2, '0')} — {aulaLog.titulo}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap text-[#A3E635] text-[10px]">
                                {log.tipo}
                              </td>
                              <td className="py-3 px-2 text-center whitespace-nowrap">
                                <input 
                                  type="number"
                                  min="1"
                                  value={editDuracaoMin}
                                  onChange={(e) => setEditDuracaoMin(parseInt(e.target.value) || 0)}
                                  className="w-16 bg-[#0C0E12] border border-[#2D3748] rounded p-1 text-center text-xs text-white outline-none focus:border-[#C5A059]"
                                /> min
                              </td>
                              <td className="py-3 px-2 whitespace-nowrap">
                                <div className="flex items-center gap-1.5 justify-center">
                                  <input 
                                    type="number"
                                    min="0"
                                    placeholder="Ac"
                                    title="Acertos"
                                    value={editQAcertos}
                                    onChange={(e) => {
                                      const ac = parseInt(e.target.value) || 0;
                                      setEditQAcertos(ac);
                                      setEditQResolv(ac + editQErros);
                                    }}
                                    className="w-12 bg-[#0C0E12] border border-[#2D3748] rounded p-1 text-center text-xs text-emerald-400 font-bold outline-none focus:border-[#C5A059]"
                                  />
                                  <span className="text-slate-500">/</span>
                                  <input 
                                    type="number"
                                    min="0"
                                    placeholder="Er"
                                    title="Erros"
                                    value={editQErros}
                                    onChange={(e) => {
                                      const er = parseInt(e.target.value) || 0;
                                      setEditQErros(er);
                                      setEditQResolv(editQAcertos + er);
                                    }}
                                    className="w-12 bg-[#0C0E12] border border-[#2D3748] rounded p-1 text-center text-xs text-rose-400 font-bold outline-none focus:border-[#C5A059]"
                                  />
                                  <span className="text-[10px] text-slate-400 font-mono">({editQResolv} tot)</span>
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <input 
                                  type="text"
                                  value={editComentarios}
                                  onChange={(e) => setEditComentarios(e.target.value)}
                                  placeholder="Observações do ciclo..."
                                  className="w-full bg-[#0C0E12] border border-[#2D3748] rounded p-1 text-xs text-slate-200 outline-none focus:border-[#C5A059]"
                                />
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onEditarLog?.(log.id, {
                                        duracaoMinutos: Math.max(1, editDuracaoMin),
                                        questoesResolvidas: editQResolv,
                                        questoesAcertadas: editQAcertos,
                                        questoesErradas: editQErros,
                                        comentarios: editComentarios
                                      });
                                      setLogEmEdicaoId(null);
                                    }}
                                    className="p-1.5 bg-emerald-500/20 hover:bg-emerald-500/40 border border-emerald-500/40 text-emerald-400 rounded transition-colors"
                                    title="Salvar Alterações"
                                  >
                                    <Check size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setLogEmEdicaoId(null)}
                                    className="p-1.5 bg-[#1E293B] hover:bg-[#2D3748] text-slate-400 rounded transition-colors"
                                    title="Cancelar"
                                  >
                                    <X size={13} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        }

                        return (
                          <tr key={log.id} className="hover:bg-[#1E293B]/20 transition-colors">
                            <td className="py-3 px-4 whitespace-nowrap text-slate-300">
                              {formatarDataBrasilia(log.data).split('-').reverse().join('/')} {log.data.includes('T') ? new Date(log.data).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'}) : ''}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="flex flex-col gap-0.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="px-1.5 py-0.2 rounded text-[9px] font-black text-white" style={{ backgroundColor: mat?.cor }}>
                                    {mat?.sigla || 'TCU'}
                                  </span>
                                  <span className="text-white text-xs font-sans font-semibold">{mat?.nome}</span>
                                </div>
                                {aulaLog && (
                                  <span className="text-[10px] text-[#C5A059] font-mono truncate max-w-[240px]" title={`Aula ${aulaLog.numero.toString().padStart(2, '0')} — ${aulaLog.titulo}`}>
                                    Aula {aulaLog.numero.toString().padStart(2, '0')} — {aulaLog.titulo}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className="px-2 py-0.5 bg-[#1E293B] border border-[#2D3748] rounded text-[10px] text-[#A3E635] font-bold">
                                {log.tipo}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center whitespace-nowrap text-white font-bold">
                              {log.duracaoMinutos} min
                            </td>
                            <td className="py-3 px-4 text-center whitespace-nowrap font-bold">
                              {log.questoesResolvidas > 0 ? (
                                <span className="text-emerald-400">
                                  {log.questoesAcertadas} acf / {log.questoesResolvidas} res.
                                </span>
                              ) : (
                                <span className="text-[#64748B] italic text-[10px]">Sem questões</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs font-sans text-[#94A3B8] max-w-sm truncate" title={log.comentarios}>
                              {log.comentarios || <span className="text-[#64748B] italic">Nenhuma anotação</span>}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setLogEmEdicaoId(log.id);
                                    setEditDuracaoMin(log.duracaoMinutos || 0);
                                    setEditQAcertos(log.questoesAcertadas || 0);
                                    setEditQErros(log.questoesErradas || 0);
                                    setEditQResolv(log.questoesResolvidas || 0);
                                    setEditComentarios(log.comentarios || '');
                                  }}
                                  className="p-1.5 bg-[#1E293B] hover:bg-[#2D3748] text-slate-300 hover:text-[#C5A059] rounded border border-[#2D3748] transition-colors"
                                  title="Editar minutos ou questões deste registro"
                                >
                                  <Edit2 size={12} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (confirm(`Deseja realmente excluir este registro de estudos (${mat?.sigla || 'TCU'} - ${log.duracaoMinutos} min)? As métricas serão recalculadas.`)) {
                                      onExcluirLog?.(log.id);
                                    }
                                  }}
                                  className="p-1.5 bg-rose-950/30 hover:bg-rose-900/60 text-rose-400 rounded border border-rose-900/50 transition-colors"
                                  title="Excluir este registro"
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
                {logsFiltrados.length > limiteLogsVisiveis && (
                  <div className="p-3 bg-[#0C0E12] border-t border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                    <span className="text-[#94A3B8]">
                      Exibindo <strong className="text-white">{limiteLogsVisiveis}</strong> de <strong className="text-[#C5A059]">{logsFiltrados.length}</strong> registros
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setLimiteLogsVisiveis(prev => prev + 100)}
                        className="px-3 py-1.5 bg-[#1E293B] hover:bg-[#2D3748] text-[#C5A059] rounded border border-[#C5A059]/30 font-bold cursor-pointer transition-colors"
                      >
                        + Mostrar mais 100
                      </button>
                      <button
                        type="button"
                        onClick={() => setLimiteLogsVisiveis(logsFiltrados.length)}
                        className="px-3 py-1.5 bg-[#C5A059]/15 hover:bg-[#C5A059]/30 text-white rounded border border-[#C5A059]/40 font-bold cursor-pointer transition-colors"
                      >
                        Ver todos ({logsFiltrados.length})
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-editorial-node" id="dashboard-stats-root">
      
      {/* ----------------- SEÇÃO 1: BANNER IMPERIAL DE BOAS-VINDAS & TIMER DA PROVA ----------------- */}
      <div className="bg-[#0F172A] border border-[#1E293B] p-4 sm:p-6 rounded flex flex-col md:flex-row justify-between items-start md:items-center gap-6" id="welcome-countdown-banner">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] bg-[#C5A059]/20 text-[#C5A059] border border-[#C5A059]/40 px-2.5 py-0.5 rounded font-mono font-bold tracking-widest uppercase">
              PLANO DE ESTUDOS - SUPERESTRATEGICO
            </span>
            <button
              type="button"
              onClick={() => alternarGuia(true)}
              id="card-guia-estudos"
              className="inline-flex items-center gap-1.5 text-[10px] bg-[#C5A059]/15 hover:bg-[#C5A059]/30 text-[#C5A059] hover:text-white border border-[#C5A059]/40 hover:border-[#C5A059] px-2.5 py-0.5 rounded font-mono font-bold transition-all cursor-pointer active:scale-95 shadow-sm"
              title="Abrir o Guia de Estudos do Método Controle 3.0"
            >
              <BookMarked size={11} className="text-[#C5A059]" />
              <span>Guia de Estudos (Método 3.0)</span>
            </button>
          </div>
          <h2 className="text-xl font-display font-medium text-white tracking-tight mt-1">Bem-vindo ao seu Cockpit de Alta Performance</h2>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Seu progresso é consolidado com base na bibliografia do Estratégia e critérios da banca do concurso.
          </p>
        </div>

        {/* TIMER REGRESSIVO ATÉ A PROVA */}
        <div className="bg-[#0C0E12] border border-[#1E293B] p-4 rounded flex flex-col items-center justify-center w-full md:w-auto min-w-[260px] relative hover:border-[#C5A059]/30 transition-all">
          <div className="flex items-center justify-between w-full mb-1">
            <span className="text-[9px] font-mono font-bold text-[#64748B] uppercase tracking-wider flex items-center gap-1">
              <Hourglass size={10} className="text-[#C5A059]" /> Regressiva até a Prova
            </span>
            <button 
              onClick={() => setShowEditDate(!showEditDate)}
              className="text-[9px] text-[#C5A059] hover:underline cursor-pointer flex items-center gap-1 font-mono hover:text-white"
            >
              [Editar Data]
            </button>
          </div>

          {showEditDate ? (
            <div className="flex items-center gap-1.5 mt-1.5 w-full">
              <input 
                type="date"
                value={tempDate}
                onChange={(e) => setTempDate(e.target.value)}
                className="bg-[#1E293B] text-white text-xs p-1 rounded border border-[#C5A059]/40 w-full outline-none focus:border-[#C5A059]"
              />
              <button 
                onClick={handleSalvarNovaData}
                className="bg-[#C5A059] text-black font-bold text-[10px] px-2 py-1 rounded hover:bg-white"
              >
                Salvar
              </button>
            </div>
          ) : (
            <>
              <h3 className="text-xl font-bold font-mono tracking-widest text-[#C5A059] mt-0.5" id="prova-live-countdown">
                {countdownStr}
              </h3>
              <p className="text-[9px] text-[#64748B] font-mono text-center leading-none mt-1">
                Data do exame cadastrada: {new Date(dataProva).toLocaleDateString('pt-BR')} às 13h
              </p>
            </>
          )}
        </div>
      </div>

      {/* ----------------- SEÇÃO 2: GRID DE MÉTRICAS PRINCIPAIS (4 CARDS) ----------------- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" id="metric-cards-grid">
        
        {/* Card Horas */}
        <div className="bg-[#0F172A] border border-[#1E293B] rounded p-5 shadow-sm flex items-center space-x-4 hover:border-[#C5A059]/40 transition-colors duration-200" id="card-horas">
          <div className="p-3 bg-[#1E293B] text-[#C5A059] border border-[#C5A059]/30 rounded">
            <Clock size={22} />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Tempo de Estudo</p>
            <h3 className="text-3xl font-display font-bold text-[#C5A059] mt-1">{totalHoras.toFixed(2)}<span className="text-xs font-sans text-[#94A3B8] ml-0.5">h</span></h3>
            <span className="text-[10px] text-[#475569] font-mono uppercase tracking-wider">Acumulado das Planilhas</span>
          </div>
        </div>

        {/* Card Percentual de Edital */}
        <div className="bg-[#0F172A] border border-[#1E293B] rounded p-5 shadow-sm flex items-center space-x-4 hover:border-[#C5A059]/40 transition-colors duration-200" id="card-edital">
          <div className="p-3 bg-[#1E293B] text-[#C5A059] border border-[#C5A059]/30 rounded">
            <BookOpen size={22} />
          </div>
          <div className="flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Progresso do Edital</p>
            <div className="flex items-baseline space-x-2 mt-0.5">
              <h3 className="text-3xl font-display font-bold text-white mt-1">{percentualEdital}%</h3>
              <span className="text-[10px] text-[#94A3B8] font-mono">({concluidasAulas}/{totalAulas} aulas)</span>
            </div>
            <div className="w-full bg-[#1E293B] h-1.5 rounded-full mt-2.5 overflow-hidden">
              <div 
                className="bg-gradient-to-r from-[#C5A059] to-emerald-500 h-full rounded-full transition-all duration-500" 
                style={{ width: `${percentualEdital}%` }}
              />
            </div>
          </div>
        </div>

        {/* Card Questões Resolvidas */}
        <div className="bg-[#0F172A] border border-[#1E293B] rounded p-5 shadow-sm flex items-center space-x-4 hover:border-[#C5A059]/40 transition-colors duration-200" id="card-questoes">
          <div className="p-3 bg-[#1E293B] text-[#C5A059] border border-[#C5A059]/30 rounded">
            <HelpCircle size={22} />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Desempenho de Questões</p>
            <h3 className="text-3xl font-display font-bold text-[#C5A059] mt-1">{totalQuestoes}</h3>
            <div className="text-[10px] text-[#94A3B8] flex flex-col font-mono mt-1 space-y-0.5">
              <span className="flex items-center gap-1">
                <ThumbsUp size={10} className="text-emerald-500" /> {totalAcertos} ac | {totalErros} er (Geral)
              </span>
              <span className="text-[10px] text-[#C5A059] font-bold">
                Hoje: {questoesHoje} Q ({acertosHoje} ac | {questoesHoje - acertosHoje} er)
              </span>
            </div>
          </div>
        </div>

        {/* Card Taxa de Acertos */}
        <div className="bg-[#0F172A] border border-[#1E293B] rounded p-5 shadow-sm flex items-center space-x-4 hover:border-[#C5A059]/40 transition-colors duration-200" id="card-taxa">
          <div className="p-3 bg-[#1E293B] text-[#C5A059] border border-[#C5A059]/30 rounded">
            <Percent size={22} />
          </div>
          <div className="flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Média Geral Acertos</p>
            <h3 className="text-3xl font-display font-bold text-[#C5A059] mt-1">{percentualGeralAcertos}%</h3>
            <span className={`text-[10px] font-bold uppercase tracking-wider ${percentualGeralAcertos >= 90 ? 'text-emerald-400' : 'text-amber-500'}`}>
              {percentualGeralAcertos >= 90 ? '🎯 Meta Atingida' : '⚠️ Meta: >= 90%'}
            </span>
          </div>
        </div>

      </div>

      {/* ----------------- SEÇÃO 3: NOVO GRID DE PROJEÇÕES E CICLOS (MECANISMO NOVO) ----------------- */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4" id="novos-graficos-projecoes-seccao">
        
        {/* CARD PROJEÇÃO DE CONCLUSÃO (RITMO SEMANAL) */}
        <div className="bg-[#0F172A] border border-[#1E293B] p-5 rounded flex flex-col justify-between" id="card-projecao-fechamento">
          <div>
            <div className="flex justify-between items-center border-b border-[#1E293B] pb-2.5 mb-3.5">
              <span className="text-xs font-display font-medium text-[#C5A059] uppercase tracking-wider flex items-center gap-1.5">
                <Gauge size={14} /> Projeção de Fechamento do Edital
              </span>
              <span className="text-[9px] font-mono bg-[#C5A059]/10 text-[#C5A059] border border-[#C5A059]/20 px-1.5 py-0.5 rounded uppercase font-bold">
                PROJEÇÃO DUPLA
              </span>
            </div>

            <p className="text-xs text-[#94A3B8] leading-relaxed mb-4">
              Aulas restantes para fechar todo o edital do TCU: <strong className="text-white">{aulasRestantes} aulas</strong>.
            </p>

            <div className="bg-[#0C0E12] border border-[#1E293B] p-3 rounded space-y-2.5 shadow-inner">
              <div className="flex justify-between items-center text-xs">
                <span className="text-[#64748B]">Ritmo Real (últimos 7 dias):</span>
                <span className="font-mono font-bold text-white">{concluidoNaSemanaReal} aulas/semana</span>
              </div>
              
              <div className="flex justify-between items-start text-xs pt-2 border-t border-[#1E293B]/40 gap-2">
                <span className="text-[#64748B]">Previsão pelo Ritmo Real:</span>
                <span className="font-mono font-bold text-right">
                  {concluidoNaSemanaReal > 0 ? (
                    <span className="text-emerald-400">
                      ~{semanasFaltantesReal.toFixed(1)} sem ({mesesFaltantesReal.toFixed(1)} meses)
                      <span className="block text-[9px] text-[#94A3B8] font-normal">Data: {dataEstimadaEditalReal.toLocaleDateString('pt-BR')}</span>
                    </span>
                  ) : (
                    <span className="text-amber-500 italic block">Indeterminada (Estude para calcular)</span>
                  )}
                </span>
              </div>

              <div className="flex justify-between items-start text-xs pt-2 border-t border-[#1E293B]/40 gap-2">
                <span className="text-[#64748B]">Previsão pelo Simulador:</span>
                <span className="font-mono font-bold text-sky-400 text-right">
                  ~{semanasFaltantesSimulado.toFixed(1)} sem ({mesesFaltantesSimulado.toFixed(1)} meses)
                  <span className="block text-[9px] text-[#94A3B8] font-normal">Data: {dataEstimadaEditalSimulado.toLocaleDateString('pt-BR')}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#1E293B]/60 space-y-2">
            <div className="flex items-center justify-between text-[10px] font-mono font-bold text-[#64748B] uppercase">
              <span>Simulado de Ritmo Semanal:</span>
              <span className="text-[#C5A059]">{metaAulasSemana} aulas por semana</span>
            </div>
            
            <div className="flex items-center gap-3">
              <input 
                type="range"
                min="1"
                max="500"
                value={metaAulasSemana}
                onChange={(e) => handleSalvarMetaAulas(parseInt(e.target.value))}
                className="w-full accent-[#C5A059] cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* CARD INTEGRAÇÃO DE CICLOS DO EDITAL */}
        <div className="bg-[#0F172A] border border-[#1E293B] p-5 rounded flex flex-col justify-between" id="card-controle-de-ciclos">
          <div>
            <div className="flex justify-between items-center border-b border-[#1E293B] pb-2.5 mb-3.5">
              <span className="text-xs font-display font-medium text-[#C5A059] uppercase tracking-wider flex items-center gap-1.5">
                <RotateCcw size={14} /> Ciclos Realizados do Edital
              </span>
              <button 
                onClick={() => alternarHistorico(true)}
                className="text-[9px] font-mono bg-[#C5A059]/10 text-[#C5A059] border border-[#C5A059]/20 hover:bg-[#C5A059]/30 hover:text-white px-2 py-0.5 rounded uppercase font-bold cursor-pointer transition-all"
                title="Ver Histórico Completo de Ciclos"
              >
                Histórico
              </button>
            </div>

            <p className="text-xs text-[#94A3B8] leading-relaxed mb-4">
              Cada log de 90 minutos de foco se reverte no avanço dos ciclos individuais de matérias.
            </p>

            <div className="bg-[#0C0E12] border border-[#1E293B] p-3.5 rounded space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-xs text-[#64748B]">Sessões de Estudo Coordenadas:</span>
                <span className="text-xs font-mono font-bold text-white">{totalGeralCiclosSessoes} blocos</span>
              </div>
              <div className="flex justify-between items-center border-t border-[#1E293B]/60 pt-1.5" title="Contador de ciclos completos fechados do edital">
                <span className="text-xs text-[#64748B]">Vezes que Ciclei o Edital:</span>
                <span className="text-xs font-mono font-bold text-[#C5A059]">{vezesEditalCiclado}x do edital</span>
              </div>
            </div>

            {concluidasAulas >= totalAulas && totalAulas > 0 && (
              <button
                onClick={handleIncrementarCicloEdital}
                className="mt-3 w-full bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/50 text-emerald-400 hover:text-emerald-300 font-bold py-2.5 px-3 rounded text-xs transition-all flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                🎉 Edital Fechado! Iniciar Próximo Ciclo (+1 Ciclo)
              </button>
            )}
          </div>

          {maisCiclada && (
            <div className="space-y-1.5 text-[10px] pt-3 border-t border-[#1E293B]/60 font-mono">
              <div className="flex justify-between items-center">
                <span className="text-[#64748B]">Disciplina Mais Sincronizada:</span>
                <span className="text-emerald-400 font-bold">{maisCiclada.sigla} ({maisCiclada.ciclosContagem}x)</span>
              </div>
              {numMateriasNaoSincronizadas > 0 ? (
                <div className="flex justify-between items-start gap-1 pb-0.5">
                  <span className="text-[#64748B] shrink-0">Disciplinas sem Ciclo ({numMateriasNaoSincronizadas}):</span>
                  <span className="text-rose-400 font-bold text-right truncate max-w-[130px]" title={materiasNaoSincronizadas.map(m => m.sigla).join(', ')}>
                    {materiasNaoSincronizadas.slice(0, 3).map(m => m.sigla).join(', ')}
                    {numMateriasNaoSincronizadas > 3 ? '...' : ''}
                  </span>
                </div>
              ) : (
                <div className="flex justify-between items-center">
                  <span className="text-[#64748B]">Disciplina Menos Sincronizada:</span>
                  <span className="text-rose-400 font-bold">{menosCiclada ? `${menosCiclada.sigla} (${menosCiclada.ciclosContagem}x)` : '0x'}</span>
                </div>
              )}
            </div>
          )}

          <button
            onClick={() => alternarHistorico(true)}
            className="mt-4 w-full bg-[#1E293B]/60 hover:bg-[#1E293B] border border-[#1E293B] hover:border-[#C5A059]/30 text-[#C5A059] hover:text-white transition-all rounded py-2 text-xs font-display font-bold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
          >
            <RotateCcw size={13} /> Ver Painel Detalhado de Ciclos →
          </button>
        </div>

        {/* CARD DISTRIBUIÇÃO COMPARATIVA DE TEMPO */}
        <div className="bg-[#0F172A] border border-[#1E293B] p-5 rounded flex flex-col justify-between" id="card-distribuicao-tempo-periodizado">
          <div>
            <div className="flex justify-between items-center border-b border-[#1E293B] pb-2.5 mb-3.5">
              <span className="text-xs font-display font-medium text-[#C5A059] uppercase tracking-wider flex items-center gap-1.5">
                <TrendingUp size={14} /> Distribuição de Horas Periodizadas
              </span>
              <span className="text-[9px] font-mono bg-[#C5A059]/10 text-[#C5A059] border border-[#C5A059]/20 px-1.5 py-0.5 rounded uppercase">
                Período
              </span>
            </div>

            <p className="text-xs text-[#94A3B8] leading-relaxed mb-3">
              Gráfico comparativo horizontal de tempo estudado em diferentes janelas de foco ativo:
            </p>

            <div className="space-y-2.5 pt-1">
              {/* Hoje */}
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-mono">
                  <span className="text-white font-bold flex items-center gap-1"><Zap size={10} className="text-amber-500" /> Hoje</span>
                  <span className="text-[#C5A059]">{horasHoje.toFixed(2)}h</span>
                </div>
                <div className="w-full bg-[#1E293B] h-1.5 rounded overflow-hidden">
                  <div className="bg-amber-500 h-full rounded transition-all duration-300" style={{ width: `${Math.min(100, (horasHoje / metaDiariaHorasBarra) * 100)}%` }} />
                </div>
              </div>

              {/* Semana */}
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-mono">
                  <span className="text-[#94A3B8]">Últimos 7 dias</span>
                  <span className="text-white">{horasSemana.toFixed(2)}h</span>
                </div>
                <div className="w-full bg-[#1E293B] h-1.5 rounded overflow-hidden">
                  <div className="bg-[#C5A059] h-full rounded transition-all duration-300" style={{ width: `${Math.min(100, (horasSemana / metaSemanalHorasBarra) * 100)}%` }} />
                </div>
              </div>

              {/* Mes */}
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-mono">
                  <span className="text-[#64748B]">Últimos 30 dias</span>
                  <span className="text-white">{horasMes.toFixed(2)}h</span>
                </div>
                <div className="w-full bg-[#1E293B] h-1.5 rounded overflow-hidden">
                  <div className="bg-sky-500 h-full rounded transition-all duration-300" style={{ width: `${Math.min(100, (horasMes / metaMensalHorasBarra) * 100)}%` }} />
                </div>
              </div>
            </div>
          </div>

          <div className="text-[10px] text-[#64748B] font-mono pt-3 border-t border-[#1E293B]/60 text-center flex items-center justify-between">
            <span>Resolvidas esta semana:</span>
            {questoesSemana > 0 ? (
              <span className="text-emerald-400 font-bold">{questoesSemana} Q ({percentualAcertosSemana}% acertos)</span>
            ) : (
              <span className="text-rose-400 font-bold">Nenhuma questão</span>
            )}
          </div>
        </div>

      </div>

      {/* ----------------- SEÇÃO 4: GRID DE DETALHAMENTO DE MATÉRIAS E TABELA DE ACERTOS ----------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6" id="dashboard-details-section">
        
        {/* Gráfico / Quadro de Cobertura do Edital (Estratégia) */}
        <div className="bg-[#0F172A] border border-[#1E293B] rounded p-6 shadow-sm lg:col-span-1 flex flex-col" id="materia-progress-panel">
          <h4 className="text-sm font-display font-bold uppercase tracking-widest text-[#E2E8F0] mb-5 border-b border-[#1E293B] pb-3 flex items-center gap-2">
            <CheckCircle size={16} className="text-[#C5A059]" />
            Progresso por Matéria
          </h4>
          <div className="space-y-4 flex-1" id="materia-progress-list">
            {materiasPerformance.map(m => {
              const percMateria = m.aulasQuantidade > 0 
                ? Math.round((m.aulasConcluidas / m.aulasQuantidade) * 100) 
                : 0;

              return (
                <div 
                  key={m.id} 
                  className="space-y-1.5 cursor-pointer hover:bg-[#1E293B]/40 p-2 rounded transition-colors"
                  onClick={() => onSelectMateria(m.id)}
                >
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-semibold text-[#E2E8F0] flex items-center gap-2 text-[11px] sm:text-xs">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.cor }} />
                      {m.sigla} - <span className="font-normal text-[#94A3B8] truncate max-w-[130px]">{m.nome}</span>
                    </span>
                    <span className="font-medium font-mono text-[#C5A059]">
                      {m.aulasConcluidas}/{m.aulasQuantidade} ({percMateria}%)
                    </span>
                  </div>
                  <div className="w-full bg-[#1E293B]/80 h-2 rounded overflow-hidden border border-[#1E293B]">
                    <div 
                      className="h-full rounded-full transition-all duration-300"
                      style={{ 
                        width: `${percMateria}%`, 
                        backgroundColor: m.cor 
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Estatísticas de Exercícios por Matéria (Questões Acertadas e Erradas) */}
        <div className="bg-[#0F172A] border border-[#1E293B] rounded min-w-0 p-4 sm:p-6 shadow-sm lg:col-span-2" id="materia-accuracy-panel">
          <h4 className="text-sm font-display font-bold uppercase tracking-widest text-[#E2E8F0] mb-5 border-b border-[#1E293B] pb-3 flex items-center gap-2">
            <Percent size={16} className="text-[#C5A059]" />
            Índice de Acertos e Erros por Disciplina (TCU Target)
          </h4>

          {/* VISUALIZAÇÃO DESKTOP: TABELA COMPLETA */}
          <div className="hidden md:block overflow-x-auto" id="accuracy-table-container">
            <table className="min-w-[540px] w-full text-[#E2E8F0] text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#1E293B] text-[#64748B] text-[10px] sm:text-xs text-left uppercase tracking-widest font-mono">
                  <th className="py-3 px-3">Matéria</th>
                  <th className="py-3 px-3 text-center">Resolvidas</th>
                  <th className="py-3 px-3 text-center text-emerald-400">Acertos</th>
                  <th className="py-3 px-3 text-center text-rose-400">Erros</th>
                  <th className="py-3 px-3 text-right">Índice</th>
                  <th className="py-3 px-3 text-center">Contagem de Ciclos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]/50 font-medium">
                {materiasPerformance.map(m => {
                  const mPerc = m.questoes > 0 ? Math.round((m.acertos / m.questoes) * 100) : 0;
                  
                  return (
                    <tr 
                      key={m.id} 
                      className="hover:bg-[#1E293B]/30 transition-colors cursor-pointer"
                      onClick={() => onSelectMateria(m.id)}
                    >
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2.5">
                          <span className="px-1.5 py-0.5 text-[9px] font-mono font-black rounded text-white" style={{ backgroundColor: m.cor }}>
                            {m.sigla}
                          </span>
                          <span className="font-semibold text-white truncate max-w-[150px] sm:max-w-xs">{m.nome}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono text-[#94A3B8]">{m.questoes}</td>
                      <td className="py-3.5 px-3 text-center font-mono text-emerald-400">+{m.acertos}</td>
                      <td className="py-3.5 px-3 text-center font-mono text-rose-400">-{m.erros}</td>
                      <td className="py-3.5 px-3 text-right font-mono font-bold text-[#C5A059] text-[13px]">
                        {m.questoes > 0 ? `${mPerc}%` : '-'}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono font-bold">
                        <span className="px-2.5 py-1 bg-[#1E293B] text-slate-300 border border-[#2D3748] rounded text-[10px]">
                          {m.ciclosContagem}x
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* VISUALIZAÇÃO MOBILE (CARD LIST RESPONSIVO E TOUCH-FRIENDLY SEM SCROLL HORIZONTAL) */}
          <div className="md:hidden space-y-2.5" id="accuracy-mobile-card-list">
            {materiasPerformance.map(m => {
              const mPerc = m.questoes > 0 ? Math.round((m.acertos / m.questoes) * 100) : 0;
              const metaAtingida = m.questoes > 0 && mPerc >= m.metaAcertos;

              return (
                <div
                  key={`mobile-card-${m.id}`}
                  onClick={() => onSelectMateria(m.id)}
                  className="bg-[#0C0E12] border border-[#1E293B] hover:border-[#C5A059]/40 p-3.5 rounded-xl transition-all active:scale-[0.98] cursor-pointer touch-manipulation"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#1E293B]/60">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-1.5 py-0.5 text-[9px] font-mono font-black rounded text-white shrink-0" style={{ backgroundColor: m.cor }}>
                        {m.sigla}
                      </span>
                      <span className="font-semibold text-xs text-white truncate">{m.nome}</span>
                    </div>
                    <span className="text-[10px] font-mono font-bold text-[#C5A059] bg-[#C5A059]/10 border border-[#C5A059]/20 px-2 py-0.5 rounded shrink-0">
                      {m.ciclosContagem}x Ciclos
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-2 text-center font-mono text-[10px]">
                    <div className="bg-[#1E293B]/40 p-1.5 rounded">
                      <span className="text-[8px] text-[#64748B] block uppercase">Resolvidas</span>
                      <strong className="text-white text-xs">{m.questoes}</strong>
                    </div>
                    <div className="bg-[#1E293B]/40 p-1.5 rounded">
                      <span className="text-[8px] text-emerald-400 block uppercase">Acertos</span>
                      <strong className="text-emerald-400 text-xs">+{m.acertos}</strong>
                    </div>
                    <div className="bg-[#1E293B]/40 p-1.5 rounded">
                      <span className="text-[8px] text-rose-400 block uppercase">Erros</span>
                      <strong className="text-rose-400 text-xs">-{m.erros}</strong>
                    </div>
                    <div className="bg-[#1E293B]/40 p-1.5 rounded">
                      <span className="text-[8px] text-[#64748B] block uppercase">Aproveit.</span>
                      <strong className={`text-xs ${metaAtingida ? 'text-emerald-400' : m.questoes > 0 ? 'text-amber-400' : 'text-slate-400'}`}>
                        {m.questoes > 0 ? `${mPerc}%` : '-'}
                      </strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          
          <div className="bg-[#0C0E12] border border-[#1E293B] p-4 rounded mt-4 text-[11px] text-[#94A3B8] leading-relaxed flex items-start gap-2.5">
            <AlertTriangle size={15} className="text-[#C5A059] shrink-0 mt-0.5" />
            <p>
              <strong>Critério TCU de Desempenho</strong>: Devido ao nível extremo do concurso e rigor da banca do concurso, o índice mínimo recomendado para aprovação é de <strong className="text-white">90% de acertos</strong> nas matérias básicas e de <strong className="text-white">95%</strong> no bloco de Auditoria, Controle Externo (CEX) e AFO (ou conforme configurado no Painel de Metas). Matérias marcadas com <span className="text-rose-400 font-bold">Atenção</span> devem ser repensadas no ciclo de revisão ativa e diagnósticos da IA.
            </p>
          </div>
        </div>

      </div>

      {/* MODAL / SUBVISÃO OVERLAY DO GUIA DE ESTUDOS (PRESERVA O COCKPIT 100% MONTADO) */}
      {mostrarGuia && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-fade-in"
          id="guia-estudos-modal-overlay"
        >
          <div className="bg-[#0C0E12] border border-[#1E293B] rounded-2xl w-full max-w-6xl max-h-[94vh] flex flex-col shadow-2xl overflow-hidden relative">
            {/* Barra superior de controle do modal */}
            <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 bg-[#0F172A] border-b border-[#1E293B] shrink-0">
              <div className="flex items-center gap-2">
                <BookMarked size={16} className="text-[#C5A059]" />
                <span className="font-display font-bold text-white text-xs sm:text-sm uppercase tracking-wider">
                  Guia de Estudos Estratégico (TCU Controle 3.0)
                </span>
              </div>
              <button
                type="button"
                onClick={() => alternarGuia(false)}
                className="px-3 py-1.5 bg-[#1E293B] hover:bg-rose-950/60 text-slate-300 hover:text-rose-400 border border-[#2D3748] hover:border-rose-500/40 rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                title="Fechar Guia e Retornar ao Cockpit"
              >
                <X size={14} /> Fechar Guia
              </button>
            </div>

            {/* Conteúdo rolável do Guia */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-6 custom-scrollbar">
              <GuiaEstudos onVoltar={() => alternarGuia(false)} materias={materias} />
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
