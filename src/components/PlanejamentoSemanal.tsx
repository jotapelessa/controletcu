import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Materia, StatusAula, Aula, LogSessao, LogSessaoBatchItem, CicloEstudo, Simulado, RedacaoCorrigida } from '../types';
import { 
  Calendar, 
  Clock, 
  Sliders, 
  Sparkles, 
  BookOpen, 
  Info, 
  Layers, 
  CheckCircle2, 
  Calculator, 
  TrendingUp, 
  Plus, 
  Trash2, 
  Check, 
  Play, 
  HelpCircle, 
  AlertTriangle, 
  Settings, 
  Shuffle, 
  FileText 
} from 'lucide-react';
import { ajustarEMesclarCiclo, obterLinhaDoTempoAulas } from '../data';
import { obterIndiceDiaHojeBrasilia, calcularHorasSemanaAtual, obterMetaSemanalHoras, calcularComparativoSemanalPorMateria } from '../utils/cronogramaUtils';
import { obterMetricasReconciliadasAula } from '../utils/metricasConsolidadas';
import { getHojeBrasiliaStr } from '../utils/dateUtils';

interface PlanejamentoProps {
  materias: Materia[];
  ciclo?: CicloEstudo;
  historico?: LogSessao[];
  simulados?: Simulado[];
  redacoes?: RedacaoCorrigida[];
  onAtualizarAula: (materiaId: string, aulaAtualizada: Aula) => void;
  onAdicionarLog: (novoLog: Omit<LogSessao, 'id'> | LogSessaoBatchItem) => void;
  onSalvarCiclo?: (novoCiclo: CicloEstudo) => void;
}

interface PlanejamentoConfig {
  cargaHorariaSemanal: number;
  tipoMeta: 'semanal' | 'diaria';
  metaHorasDiaria: number;
  diasAtivos: boolean[]; // 7 itens, Segunda=0, Domingo=6
  tipoDivisao: 'igual' | 'peso' | 'blocos';
  tamanhoBlocoMinutos: number; // 60, 90, 120
  pesoMaterias: { [materiaId: string]: number };
  materiasAtivas: string[];
  distribuicaoDias: { [diaIndex: number]: string[] }; // dia (0-6) -> lista de materiaId
  maxMateriasPorDia?: number;
  tempoPorDia?: { [diaIndex: number]: number };
  // Override manual por matéria (minutos/semana). Se presente, sobrepõe o cálculo automático.
  minutosCustomizados?: { [materiaId: string]: number };
}

const DIAS_NOMES = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
  'Domingo'
];

export default function PlanejamentoSemanal({
  materias,
  ciclo,
  historico = [],
  simulados = [],
  redacoes = [],
  onAtualizarAula,
  onAdicionarLog,
  onSalvarCiclo
}: PlanejamentoProps) {
  // Configuração inicial com localStorage ou padrões inteligentes
  const [config, setConfig] = useState<PlanejamentoConfig>(() => {
    const saved = localStorage.getItem('superestrategico_planejamento_semanal');
    
    // Padrões iniciais de pesos
    const pesosIniciais: { [materiaId: string]: number } = {};
    materias.forEach(m => {
      if (m.id === 'controle_externo' || m.id === 'afo_dir_financeiro') pesosIniciais[m.id] = 5;
      else if (m.id === 'analise_dados_ti' || m.id === 'auditoria_gov' || m.id === 'contabilidade_publica') pesosIniciais[m.id] = 4;
      else if (m.id === 'dir_constitucional' || m.id === 'dir_administrativo' || m.id === 'contabilidade_geral') pesosIniciais[m.id] = 3;
      else pesosIniciais[m.id] = 2;
    });

    const temposIniciais: { [diaIndex: number]: number } = {
      0: 300, 1: 300, 2: 300, 3: 300, 4: 300, 5: 300, 6: 0
    };

    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (!parsed.diasAtivos || !Array.isArray(parsed.diasAtivos) || parsed.diasAtivos.length !== 7) {
          parsed.diasAtivos = [true, true, true, true, true, true, false];
        }
        // Garantias de migração de esquema
        if (!parsed.distribuicaoDias) parsed.distribuicaoDias = {};
        if (!parsed.pesoMaterias) parsed.pesoMaterias = pesosIniciais;
        if (!parsed.materiasAtivas) parsed.materiasAtivas = materias.map(m => m.id);
        if (parsed.maxMateriasPorDia === undefined) parsed.maxMateriasPorDia = 17;
        if (!parsed.minutosCustomizados) parsed.minutosCustomizados = {};
        parsed.cargaHorariaSemanal = obterMetaSemanalHoras(parsed);
        if (!parsed.tempoPorDia) {
          parsed.tempoPorDia = {};
          const totalAtivos = parsed.diasAtivos ? parsed.diasAtivos.filter(Boolean).length : 6;
          const minsPorDia = totalAtivos > 0 ? Math.round(parsed.cargaHorariaSemanal * 60 / totalAtivos) : 300;
          parsed.diasAtivos?.forEach((ativo: boolean, idx: number) => {
            parsed.tempoPorDia[idx] = ativo ? minsPorDia : 0;
          });
        }
        return parsed;
      } catch (e) {
        // Fallback se corrompido
      }
    }

    // Distribuição inicial recomendada (Segunda a Sábado ativa)
    const distribuicaoInicial: { [diaIndex: number]: string[] } = {
      0: ['controle_externo', 'dir_constitucional'],
      1: ['afo_dir_financeiro', 'dir_administrativo'],
      2: ['auditoria_gov', 'analise_dados_ti'],
      3: ['contabilidade_publica', 'portugues_redacao'],
      4: ['controle_externo', 'afo_dir_financeiro'],
      5: ['contabilidade_geral', 'economia_setor_p'],
      6: [] // Domingo livre ou simulados
    };

    return {
      cargaHorariaSemanal: 30,
      tipoMeta: 'semanal',
      metaHorasDiaria: 5,
      diasAtivos: [true, true, true, true, true, true, false], // Seg a Sáb
      tipoDivisao: 'peso',
      tamanhoBlocoMinutos: 90,
      pesoMaterias: pesosIniciais,
      materiasAtivas: materias.map(m => m.id),
      distribuicaoDias: distribuicaoInicial,
      maxMateriasPorDia: 17,
      tempoPorDia: temposIniciais,
      minutosCustomizados: {}
    };
  });

  const isRemoteUpdatingRef = useRef(false);

  // Escutar atualizações remotas de planejamento (SSE e Supabase Cross-Device)
  useEffect(() => {
    const handleRemoteUpdate = () => {
      try {
        const raw = localStorage.getItem('superestrategico_planejamento_semanal');
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const currentStr = JSON.stringify(config);
          if (raw !== currentStr) {
            isRemoteUpdatingRef.current = true;
            setConfig(parsed);
          }
        }
      } catch (err) {
        console.warn('Erro ao processar atualização remota do planejamento:', err);
      }
    };

    window.addEventListener('superestrategico_planejamento_updated', handleRemoteUpdate);
    window.addEventListener('superestrategico_remote_sync', handleRemoteUpdate);
    window.addEventListener('storage', handleRemoteUpdate);
    return () => {
      window.removeEventListener('superestrategico_planejamento_updated', handleRemoteUpdate);
      window.removeEventListener('superestrategico_remote_sync', handleRemoteUpdate);
      window.removeEventListener('storage', handleRemoteUpdate);
    };
  }, [config]);

  // Salvar configurações sempre que houver mudanças locais
  useEffect(() => {
    if (isRemoteUpdatingRef.current) {
      isRemoteUpdatingRef.current = false;
      return;
    }
    const currentRaw = localStorage.getItem('superestrategico_planejamento_semanal');
    const novoJson = JSON.stringify(config);
    if (currentRaw !== novoJson) {
      localStorage.setItem('superestrategico_planejamento_semanal', novoJson);
      window.dispatchEvent(new Event('superestrategico_config_updated'));
    }
  }, [config]);

  // Estados locais para interatividades
  const [diaAtivoEdicao, setDiaAtivoEdicao] = useState<number | null>(null);
  const [aulaParaLog, setAulaParaLog] = useState<{ materiaId: string; aula: Aula } | null>(null);
  const [numAcertos, setNumAcertos] = useState(0);
  const [numErros, setNumErros] = useState(0);
  const [tempoMinutosLog, setTempoMinutosLog] = useState(90);
  const [tipoEstudoLog, setTipoEstudoLog] = useState<'Teoria (PDF)' | 'Vídeo' | 'Questões' | 'Revisão' | 'Flashcards'>('Teoria (PDF)');
  const [concluirAulaLog, setConcluirAulaLog] = useState<boolean>(false);
  const [mensagemSucesso, setMensagemSucesso] = useState('');
  // Estado para edição inline de horas manuais (materiaId -> valor digitado em minutos/sem)
  const [editandoMinutos, setEditandoMinutos] = useState<{ [materiaId: string]: string }>({});
  const [flashOK, setFlashOK] = useState<{ [materiaId: string]: boolean }>({});

  // 1. CÁLCULO GERAL DO TEMPO DISPONÍVEL (BLINDADO CONTRA NaN)
  const totalDiasEstudo = Math.max(1, config.diasAtivos.filter(Boolean).length);
  
  // Carga semanal validada com fallback defensivo para 30h (ACH-11)
  const cargaSemanalSegura = (Number.isFinite(config.cargaHorariaSemanal) && config.cargaHorariaSemanal > 0)
    ? config.cargaHorariaSemanal
    : 30;

  const hojeBrasiliaIdx = useMemo(() => obterIndiceDiaHojeBrasilia(), []);
  const resumoSemana = useMemo(
    () => calcularHorasSemanaAtual(historico || [], undefined, simulados, redacoes),
    [historico, simulados, redacoes]
  );


  // Garantir sincronização perfeita do buffer tempoPorDia com os dias ativos sem valores NaN
  const tempoPorDiaCorreto = { ...(config.tempoPorDia || {}) };
  let totalMinutosSemanaisCalculados = 0;
  const minutosPorDiaPadrao = Math.round((cargaSemanalSegura * 60) / totalDiasEstudo);
  
  config.diasAtivos.forEach((ativo, idx) => {
    if (!ativo) {
      tempoPorDiaCorreto[idx] = 0;
    } else {
      const val = tempoPorDiaCorreto[idx];
      if (!Number.isFinite(val) || val <= 0) {
        tempoPorDiaCorreto[idx] = minutosPorDiaPadrao;
      }
      totalMinutosSemanaisCalculados += tempoPorDiaCorreto[idx];
    }
  });

  const minutosSemanaisTotais = Number.isFinite(totalMinutosSemanaisCalculados) && totalMinutosSemanaisCalculados > 0
    ? totalMinutosSemanaisCalculados
    : cargaSemanalSegura * 60;
  const horasSemanaisCalculadas = minutosSemanaisTotais / 60;
  const horasDiariasCalculadas = totalDiasEstudo > 0 ? (horasSemanaisCalculadas / totalDiasEstudo) : 0;

  // 2. DISTRIBUIÇÃO DO TEMPO ENTRE AS MATÉRIAS ATIVAS
  const materiasSelecionadas = materias.filter(m => config.materiasAtivas.includes(m.id));
  
  interface MateriaCalculada {
    materia: Materia;
    minutosSemanais: number;
    minutosDiarios: number;
    porcentagem: number;
    peso: number;
    sessoesSemanais: number;
    isCustom: boolean; // override manual ativo?
  }

  // Calcula os minutos automáticos (sem overrides) com proteção total contra divisão por zero ou NaN
  let materiasComTempoAuto: Omit<MateriaCalculada, 'isCustom'>[] = [];

  if (materiasSelecionadas.length > 0 && minutosSemanaisTotais > 0) {
    if (config.tipoDivisao === 'igual') {
      const minutosPorMateria = minutosSemanaisTotais / materiasSelecionadas.length;
      materiasComTempoAuto = materiasSelecionadas.map(m => ({
        materia: m,
        minutosSemanais: Math.round(minutosPorMateria),
        minutosDiarios: Math.round(minutosPorMateria / totalDiasEstudo),
        porcentagem: 100 / materiasSelecionadas.length,
        peso: Number.isFinite(config.pesoMaterias[m.id]) ? config.pesoMaterias[m.id] : 3,
        sessoesSemanais: Math.max(1, Math.round(minutosPorMateria / (config.tamanhoBlocoMinutos || 90)))
      }));
    } else if (config.tipoDivisao === 'peso') {
      const somaPesosCalculada = materiasSelecionadas.reduce((acc, m) => acc + (Number.isFinite(config.pesoMaterias[m.id]) ? config.pesoMaterias[m.id] : 3), 0);
      const somaPesos = somaPesosCalculada > 0 ? somaPesosCalculada : materiasSelecionadas.length * 3;

      materiasComTempoAuto = materiasSelecionadas.map(m => {
        const peso = Number.isFinite(config.pesoMaterias[m.id]) ? config.pesoMaterias[m.id] : 3;
        const proporcao = peso / somaPesos;
        const minutosMateria = minutosSemanaisTotais * proporcao;
        const minDia = minutosMateria / totalDiasEstudo;
        return ({
          materia: m,
          minutosSemanais: Math.round(minutosMateria),
          minutosDiarios: Math.round(minDia),
          porcentagem: proporcao * 100,
          peso,
          sessoesSemanais: Math.max(1, Math.round(minutosMateria / (config.tamanhoBlocoMinutos || 90)))
        });
      });
    } else { // Por Blocos de tempo fixos
      const tamanhoBloco = config.tamanhoBlocoMinutos || 90;
      const totalBlocos = Math.max(1, Math.floor(minutosSemanaisTotais / tamanhoBloco));
      const somaPesosCalculada = materiasSelecionadas.reduce((acc, m) => acc + (Number.isFinite(config.pesoMaterias[m.id]) ? config.pesoMaterias[m.id] : 3), 0);
      const somaPesos = somaPesosCalculada > 0 ? somaPesosCalculada : materiasSelecionadas.length * 3;
      
      let blocosAtribuidos = 0;
      const blocosBrutos = materiasSelecionadas.map(m => {
        const peso = Number.isFinite(config.pesoMaterias[m.id]) ? config.pesoMaterias[m.id] : 3;
        const proporcao = peso / somaPesos;
        const blocosIdeal = totalBlocos * proporcao;
        const blocosArredondado = Math.floor(blocosIdeal);
        blocosAtribuidos += blocosArredondado;
        return { m, peso, ideal: blocosIdeal, real: blocosArredondado };
      });

      let blocosRestantes = totalBlocos - blocosAtribuidos;
      const blocosOrdenados = [...blocosBrutos].sort((a, b) => (b.ideal - b.real) - (a.ideal - a.real));
      for (let i = 0; i < blocosRestantes; i++) {
        const item = blocosOrdenados[i % blocosOrdenados.length];
        if (item) item.real += 1;
      }

      materiasComTempoAuto = blocosBrutos.map(item => {
        const minsMateria = item.real * tamanhoBloco;
        return ({
          materia: item.m,
          minutosSemanais: minsMateria,
          minutosDiarios: Math.round(minsMateria / totalDiasEstudo),
          porcentagem: (minsMateria / (minutosSemanaisTotais || 1)) * 100,
          peso: item.peso,
          sessoesSemanais: Math.max(1, item.real)
        });
      });
    }
  }

  // Aplica overrides manuais por matéria
  const minutosCustomizados = config.minutosCustomizados || {};
  const materiasComTempo: MateriaCalculada[] = materiasComTempoAuto.map(mc => {
    const custom = minutosCustomizados[mc.materia.id];
    const mins = (custom !== undefined && Number.isFinite(custom) && custom >= 0) ? custom : mc.minutosSemanais;
    const minsDia = Number.isFinite(mins) ? mins / totalDiasEstudo : mc.minutosDiarios;
    return {
      ...mc,
      minutosSemanais: Number.isFinite(mins) ? mins : mc.minutosSemanais,
      minutosDiarios: Number.isFinite(minsDia) ? minsDia : mc.minutosDiarios,
      porcentagem: mins, // Será recalculado abaixo com base no total real
      isCustom: custom !== undefined
    };
  });

  // Recalcular porcentagens com base no total efetivo (com overrides)
  const totalMinutosEfetivos = materiasComTempo.reduce((s, mc) => s + (Number.isFinite(mc.minutosSemanais) ? mc.minutosSemanais : 0), 0);
  materiasComTempo.forEach(mc => {
    mc.porcentagem = totalMinutosEfetivos > 0 ? (mc.minutosSemanais / totalMinutosEfetivos) * 100 : 0;
  });

  // AUD-07: Comparativo Planejado × Realizado na Semana por Matéria (fuso Brasília + casarMateriaLog)
  const comparativoSemanal = useMemo(() => {
    const mapaPlanejado: Record<string, number> = {};
    materiasComTempo.forEach(mc => {
      mapaPlanejado[mc.materia.id] = mc.minutosSemanais;
    });
    return calcularComparativoSemanalPorMateria(
      materias,
      mapaPlanejado,
      historico || [],
      undefined,
      redacoes || []
    );
  }, [materias, materiasComTempo, historico, redacoes]);

  // SINCRONIZAÇÃO AUTOMÁTICA CONTÍNUA COM O CICLO DE ESTUDOS (100% BLINDADA CONTRA NaN E CICLOS TRUNCADOS)
  // Garante as 17 matérias no ciclo e atualiza tempoMinutos de cada slot com a meta diária calculada no cronograma
  const sincronizarMetasComCiclo = (cicloBase?: CicloEstudo | null, forcarOrdem = false) => {
    let targetCiclo = cicloBase || ciclo;
    if (!targetCiclo) {
      try {
        const raw = localStorage.getItem('superestrategico_ciclo');
        if (raw) targetCiclo = JSON.parse(raw);
      } catch (e) {
        console.error("Erro ao ler ciclo do localStorage:", e);
      }
    }
    if (materias.length === 0 || materiasComTempo.length === 0) return;

    const cicloReparado = ajustarEMesclarCiclo(targetCiclo, materias, config, forcarOrdem);
    let houveAlteracao = !targetCiclo || !targetCiclo.itens || targetCiclo.itens.length !== cicloReparado.itens.length || forcarOrdem;

    const novosItens = cicloReparado.itens.map((item, idx) => {
      const mc = materiasComTempo.find(m => m.materia.id === item.materiaId);
      
      // Fallback seguro baseado no peso da disciplina se mc não for encontrado ou tiver valor inválido
      let minutosCalculados = mc?.minutosDiarios;
      if (!Number.isFinite(minutosCalculados) || (minutosCalculados || 0) <= 0) {
        const peso = (config.pesoMaterias && Number.isFinite(config.pesoMaterias[item.materiaId])) ? config.pesoMaterias[item.materiaId] : 3;
        const somaPesosCalculada = materias.reduce((acc, m) => acc + (Number.isFinite(config.pesoMaterias?.[m.id]) ? config.pesoMaterias[m.id] : 3), 0) || 1;
        minutosCalculados = Math.round((peso / somaPesosCalculada) * ((cargaSemanalSegura * 60) / totalDiasEstudo));
      }

      // Meta diária calculada no cronograma arredondada (mínimo de 15 minutos, garantia de inteiro finito)
      const tempoAlvo = (Number.isFinite(minutosCalculados) && (minutosCalculados || 0) >= 15)
        ? Math.round(minutosCalculados!)
        : 60;

      const origItem = targetCiclo?.itens?.[idx];
      if (!origItem || origItem.materiaId !== item.materiaId || origItem.tempoMinutos !== tempoAlvo || !Number.isFinite(origItem.tempoMinutos)) {
        houveAlteracao = true;
      }

      return {
        ...item,
        tempoMinutos: tempoAlvo
      };
    });

    if (houveAlteracao) {
      const cicloAtualizado = {
        ...cicloReparado,
        itens: novosItens
      };

      // Gravação direta síncrona no localStorage para garantir persistência imediata
      try {
        localStorage.setItem('superestrategico_ciclo', JSON.stringify(cicloAtualizado));
        localStorage.setItem('superestrategico_last_sync_time_raw', Date.now().toString());
        window.dispatchEvent(new Event('superestrategico_ciclo_updated'));
        window.dispatchEvent(new Event('superestrategico_planejamento_updated'));
      } catch (e) {
        console.error("Erro ao salvar ciclo síncrono:", e);
      }

      if (onSalvarCiclo) {
        onSalvarCiclo(cicloAtualizado);
      }
    }
  };

  useEffect(() => {
    sincronizarMetasComCiclo();
  }, [config.cargaHorariaSemanal, config.metaHorasDiaria, config.tipoMeta, config.diasAtivos, config.tipoDivisao, config.pesoMaterias, config.minutosCustomizados, config.distribuicaoDias, materiasComTempo.length]);

  // Funções de controle de override manual
  const setMinutosCustom = (materiaId: string, valor: number) => {
    setConfig(prev => ({
      ...prev,
      minutosCustomizados: { ...(prev.minutosCustomizados || {}), [materiaId]: Math.max(0, Math.min(10080, valor)) }
    }));
    setFlashOK(prev => ({ ...prev, [materiaId]: true }));
    setTimeout(() => setFlashOK(prev => ({ ...prev, [materiaId]: false })), 1200);
  };

  const resetMinutosCustom = () => {
    setConfig(prev => ({ ...prev, minutosCustomizados: {} }));
    setEditandoMinutos({});
  };

  const temAlgumCustom = Object.keys(minutosCustomizados).length > 0;
  const diferencaMinutos = totalMinutosEfetivos - minutosSemanaisTotais;

  // 3. INTELIGÊNCIA DE AUTO-DISTRIBUIÇÃO DOS DIAS
  const handleAutoDistribuir = () => {
    if (materiasSelecionadas.length === 0 || totalDiasEstudo === 0) {
      alert("Selecione pelo menos um dia ativo de estudo e uma matéria.");
      return;
    }

    const novaDistribuicao: { [diaIndex: number]: string[] } = {
      0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: []
    };

    const diasAtivosIndices: number[] = [];
    config.diasAtivos.forEach((ativo, idx) => {
      if (ativo) diasAtivosIndices.push(idx);
    });

    const limiteMaterias = config.maxMateriasPorDia || 17;

    // Ordenar matérias por prioridade decrescente de peso/carga para estruturação visual consistente
    const materiasOrdenadasPorPeso = [...materiasComTempo].sort((a, b) => {
      if (b.peso !== a.peso) return b.peso - a.peso;
      return b.minutosSemanais - a.minutosSemanais;
    });

    // CASO 1: O limite diário configurado comporta todas as matérias selecionadas (ex: limite = 17)
    // Garante que 100% das matérias ativas estejam presentes em TODOS os dias ativos da semana
    if (limiteMaterias >= materiasSelecionadas.length) {
      diasAtivosIndices.forEach(dia => {
        novaDistribuicao[dia] = materiasOrdenadasPorPeso.map(mc => mc.materia.id);
      });
    } else {
      // CASO 2: O limite diário é menor que o total de matérias (ex: limite = 4 matérias/dia para 17 matérias)
      // Distribui de forma equilibrada sem repetição no mesmo dia, garantindo cotas de aparição proporcionais ao peso
      const totalSlotsSemana = diasAtivosIndices.length * limiteMaterias;
      const somaPesos = materiasOrdenadasPorPeso.reduce((s, mc) => s + (mc.peso || 3), 0);

      interface ItemPool {
        materiaId: string;
        peso: number;
        prioridade: number;
      }

      const pool: ItemPool[] = [];
      materiasOrdenadasPorPeso.forEach(mc => {
        // Cota de aparições na semana com base no peso (mínimo 1 aparição)
        const cota = Math.max(1, Math.min(diasAtivosIndices.length, Math.round(((mc.peso || 3) / (somaPesos || 1)) * totalSlotsSemana)));
        for (let i = 0; i < cota; i++) {
          pool.push({
            materiaId: mc.materia.id,
            peso: mc.peso,
            prioridade: mc.peso * 10 - i * 2
          });
        }
      });

      pool.sort((a, b) => b.prioridade - a.prioridade);

      // Distribuir slots evitando matérias repetidas no mesmo dia
      pool.forEach(item => {
        let melhorDia = -1;
        let menorQtd = Infinity;
        for (const dia of diasAtivosIndices) {
          if (!novaDistribuicao[dia].includes(item.materiaId) && novaDistribuicao[dia].length < limiteMaterias) {
            if (novaDistribuicao[dia].length < menorQtd) {
              menorQtd = novaDistribuicao[dia].length;
              melhorDia = dia;
            }
          }
        }
        if (melhorDia !== -1) {
          novaDistribuicao[melhorDia].push(item.materiaId);
        }
      });

      // Preencher eventuais lacunas restantes até o limite com as matérias prioritárias ainda ausentes no dia
      diasAtivosIndices.forEach(dia => {
        if (novaDistribuicao[dia].length < limiteMaterias) {
          for (const mc of materiasOrdenadasPorPeso) {
            if (!novaDistribuicao[dia].includes(mc.materia.id) && novaDistribuicao[dia].length < limiteMaterias) {
              novaDistribuicao[dia].push(mc.materia.id);
            }
          }
        }
      });
    }

    setConfig(prev => ({
      ...prev,
      distribuicaoDias: novaDistribuicao
    }));

    // Sincronizar explicitamente os tempos no ciclo no momento da auto-distribuição
    sincronizarMetasComCiclo();

    setMensagemSucesso("📆 Cronograma distribuído e metas diárias sincronizadas com o Ciclo de Estudos!");
    setTimeout(() => setMensagemSucesso(''), 5000);
  };

  // Funções de controle auxiliares
  const toggleDiaAtivo = (index: number) => {
    const novosDias = [...config.diasAtivos];
    novosDias[index] = !novosDias[index];
    
    const novaDist = { ...config.distribuicaoDias };
    if (!novosDias[index]) {
      novaDist[index] = [];
    }

    setConfig(prev => ({
      ...prev,
      diasAtivos: novosDias,
      distribuicaoDias: novaDist
    }));
  };

  const toggleMateriaAtiva = (id: string) => {
    const novasMat = config.materiasAtivas.includes(id)
      ? config.materiasAtivas.filter(mId => mId !== id)
      : [...config.materiasAtivas, id];
    
    setConfig(prev => ({
      ...prev,
      materiasAtivas: novasMat
    }));
  };

  const setPesoMateria = (id: string, peso: number) => {
    setConfig(prev => ({
      ...prev,
      pesoMaterias: {
        ...prev.pesoMaterias,
        [id]: peso
      }
    }));
  };

  // Editar as matérias de um dia específico manualmente
  const abrirEdicaoDia = (diaIndex: number) => {
    setDiaAtivoEdicao(diaIndex === diaAtivoEdicao ? null : diaIndex);
  };

  const toggleMateriaNoDia = (diaIndex: number, materiaId: string) => {
    const listaAtual = config.distribuicaoDias[diaIndex] || [];
    const novaLista = listaAtual.includes(materiaId)
      ? listaAtual.filter(id => id !== materiaId)
      : [...listaAtual, materiaId];

    setConfig(prev => ({
      ...prev,
      distribuicaoDias: {
        ...prev.distribuicaoDias,
        [diaIndex]: novaLista.slice(0, config.maxMateriasPorDia || 17)
      }
    }));
  };

  // Obter o tempo planejado de uma matéria em um dia específico de forma matematicamente sincronizada com o Card 3 e o Ciclo (ACH-F5-11)
  const obterTempoMateriaNoDia = (materiaId: string, diaIdx: number, materiasDiaIds: string[]): number => {
    if (!config.diasAtivos[diaIdx]) return 0;
    if (!materiasDiaIds.includes(materiaId)) return 0;
    
    const tempoDiaMinutos = (Number.isFinite(tempoPorDiaCorreto[diaIdx]) && tempoPorDiaCorreto[diaIdx] > 0)
      ? tempoPorDiaCorreto[diaIdx]
      : Math.round((cargaSemanalSegura * 60) / totalDiasEstudo);

    const mc = materiasComTempo.find(x => x.materia.id === materiaId);

    // Se todas as matérias selecionadas estão no dia e o tempo do dia é o padrão diário, usa exatamente o minutosDiarios do Card 3
    if (mc && materiasDiaIds.length === materiasSelecionadas.length && Math.abs(tempoDiaMinutos - Math.round(horasDiariasCalculadas * 60)) <= 2) {
      return Math.round(mc.minutosDiarios);
    }

    if (config.tipoDivisao === 'igual') {
      const divisor = materiasDiaIds.length || 1;
      return Math.round(tempoDiaMinutos / divisor);
    } else {
      // Usa a proporção dos minutosSemanais já calculados no Card 3 (respeitando modo 'blocos' e 'minutosCustomizados')
      const pesoBase = mc ? mc.minutosSemanais : (Number.isFinite(config.pesoMaterias[materiaId]) ? config.pesoMaterias[materiaId] : 3);
      const somaBaseDia = materiasDiaIds.reduce((acc, id) => {
        const itemMc = materiasComTempo.find(x => x.materia.id === id);
        return acc + (itemMc ? itemMc.minutosSemanais : (Number.isFinite(config.pesoMaterias[id]) ? config.pesoMaterias[id] : 3));
      }, 0) || 1;
      const minCalculados = (pesoBase / somaBaseDia) * tempoDiaMinutos;
      return Number.isFinite(minCalculados) ? Math.round(minCalculados) : 60;
    }
  };

  // Obter a primeira aula não concluída usando a Linha do Tempo Unificada (ACH-F5-10)
  const obterProximaAula = (materiaId: string): Aula | null => {
    const m = materias.find(x => x.id === materiaId);
    if (!m) return null;
    const tl = obterLinhaDoTempoAulas(m, historico);
    if (tl.totalConcluidas >= tl.totalAulas && tl.totalAulas > 0) return null;
    return tl.aulaAtual || m.aulas.find(a => a.status !== StatusAula.Concluido) || null;
  };

  // Helper para formatar tempo amigável
  const formatarTempo = (minutos: number) => {
    const h = Math.floor(minutos / 60);
    const m = Math.round(minutos % 60);
    if (h === 0) return `${m} min`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
  };

  // Lógica para registrar uma sessão rápida diretamente do cronograma (ACH-F7-05)
  const abrirSessaoRapidaLog = (materiaId: string, aula: Aula, tempoMinutosDefault?: number) => {
    setAulaParaLog({ materiaId, aula });
    setNumAcertos(0);
    setNumErros(0);
    setTempoMinutosLog(tempoMinutosDefault || config.tamanhoBlocoMinutos);
    setTipoEstudoLog('Teoria (PDF)');
    setConcluirAulaLog(aula.status === StatusAula.Concluido);
  };

  const handleSalvarSessaoRapida = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aulaParaLog) return;

    onAdicionarLog({
      log: {
        data: new Date().toISOString(),
        materiaId: aulaParaLog.materiaId,
        aulaId: aulaParaLog.aula.id,
        duracaoMinutos: tempoMinutosLog,
        questoesResolvidas: Math.max(0, numAcertos) + Math.max(0, numErros),
        questoesAcertadas: Math.max(0, numAcertos),
        questoesErradas: Math.max(0, numErros),
        tipo: tipoEstudoLog,
        progressoPercentual: concluirAulaLog ? 100 : Math.max(50, aulaParaLog.aula.progressoPercentual || 0),
        comentarios: `Estudo concluído via Planejador Semanal.`
      },
      aulaUpdate: {
        materiaId: aulaParaLog.materiaId,
        aulaId: aulaParaLog.aula.id,
        status: concluirAulaLog ? StatusAula.Concluido : StatusAula.LendoPDF,
        progressoPercentual: concluirAulaLog ? 100 : Math.max(50, aulaParaLog.aula.progressoPercentual || 0),
        topicos: concluirAulaLog && aulaParaLog.aula.topicos
          ? aulaParaLog.aula.topicos.map(t => ({ ...t, concluido: true }))
          : aulaParaLog.aula.topicos
      }
    });

    setAulaParaLog(null);
    setMensagemSucesso(`✅ Sessão de estudo para "${aulaParaLog.aula.titulo}" registrada com sucesso!`);
    setTimeout(() => setMensagemSucesso(''), 4000);
  };

  const concluirDefinitivamente = (materiaId: string, aula: Aula) => {
    if (confirm(`Deseja marcar a Aula "${aula.titulo}" como CONCLUÍDA de forma definitiva no seu edital Estratégia?`)) {
      const aulaAtualizada: Aula = {
        ...aula,
        status: StatusAula.Concluido,
        progressoPercentual: 100,
        topicos: aula.topicos ? aula.topicos.map(t => ({ ...t, concluido: true })) : aula.topicos,
        dataConclusao: getHojeBrasiliaStr()
      };
      onAtualizarAula(materiaId, aulaAtualizada);
      
      setMensagemSucesso(`🏆 Aula marcada como concluída com sucesso!`);
      setTimeout(() => setMensagemSucesso(''), 4000);
    }
  };

  return (
    <div className="space-y-8" id="planejador-root">
      
      {/* ALERTA DE SUCESSO FLUTUANTE DE RÁPIDO DISMISS */}
      {mensagemSucesso && (
        <div className="bg-[#1E293B] border border-[#C5A059] p-4 rounded text-xs text-[#C5A059] flex items-center gap-2.5 shadow-xl animate-scale-up" id="planejador-notif-success">
          <CheckCircle2 size={16} />
          <span className="font-semibold text-white">{mensagemSucesso}</span>
        </div>
      )}

      {/* QUADRO GERAL: CONFIGURAÇÃO DO MODELO DE ESTUDO */}
      <div className="flex flex-col space-y-6 w-full min-w-0" id="planning-dashboard-container">

          {/* CARD 1: CARGA HORÁRIA E METAS */}
          <div className="bg-[#0F172A] border border-[#1E293B] p-4 sm:p-6 rounded-xl shadow-sm space-y-5" id="card-horaria-config">
            <h2 className="text-sm font-display font-medium text-[#C5A059] border-b border-[#1E293B] pb-3 flex items-center gap-2">
              <Calculator size={18} /> Configure sua Rotina Semanal
            </h2>

            <div className="space-y-4">
              {/* Seletor de Tipo de Meta */}
              <div className="grid grid-cols-2 gap-2 bg-[#0C0E12] p-1 rounded border border-[#1E293B]">
                <button
                  type="button"
                  onClick={() => setConfig(prev => ({ ...prev, tipoMeta: 'semanal' }))}
                  className={`py-2 text-xs font-semibold rounded-sm transition-all ${config.tipoMeta === 'semanal' ? 'bg-[#1E293B] text-white shadow-xs' : 'text-[#64748B] hover:text-[#E2E8F0]'}`}
                >
                  Meta por Semana (Carga total)
                </button>
                <button
                  type="button"
                  onClick={() => setConfig(prev => ({ ...prev, tipoMeta: 'diaria' }))}
                  className={`py-2 text-xs font-semibold rounded-sm transition-all ${config.tipoMeta === 'diaria' ? 'bg-[#1E293B] text-white shadow-xs' : 'text-[#64748B] hover:text-[#E2E8F0]'}`}
                >
                  Meta Foco por Dia
                </button>
              </div>

              {/* Slider da Carga Horária */}
              {config.tipoMeta === 'semanal' ? (
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-[#94A3B8] font-medium">Carga Horária Semanal:</span>
                    <strong className="text-white text-sm font-mono">{config.cargaHorariaSemanal} horas / semana</strong>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="168"
                    step="1"
                    value={config.cargaHorariaSemanal}
                    onChange={(e) => {
                      const novaCarga = parseInt(e.target.value);
                      const totalAtivos = config.diasAtivos.filter(Boolean).length;
                      const novosMinutosPorDia = totalAtivos > 0 ? Math.round(novaCarga * 60 / totalAtivos) : 0;
                      const novoTempoPorDia = { ...config.tempoPorDia };
                      config.diasAtivos.forEach((ativo, idx) => {
                        novoTempoPorDia[idx] = ativo ? novosMinutosPorDia : 0;
                      });
                      setConfig(prev => ({
                        ...prev,
                        cargaHorariaSemanal: novaCarga,
                        tempoPorDia: novoTempoPorDia
                      }));
                    }}
                    className="w-full h-1.5 bg-[#0C0E12] rounded-lg appearance-none cursor-pointer accent-[#C5A059]"
                  />
                  <div className="flex flex-wrap gap-1 justify-between text-[10px] text-[#64748B]">
                    <span>Trabalho<span className="hidden sm:inline">/Pouco Tempo</span> (15h)</span>
                    <span>Regular (40h)</span>
                    <span>Meta Monstro<span className="hidden sm:inline"> Máxima</span> (168h)</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-[#94A3B8] font-medium">Meta diária de estudos:</span>
                    <strong className="text-white text-sm font-mono">{config.metaHorasDiaria} horas / dia</strong>
                  </div>
                  <input
                     type="range"
                     min="1"
                     max="24"
                     step="0.5"
                     value={config.metaHorasDiaria}
                     onChange={(e) => {
                       const novaMeta = parseFloat(e.target.value);
                       const novosMinutos = Math.round(novaMeta * 60);
                       const novoTempoPorDia = { ...config.tempoPorDia };
                       config.diasAtivos.forEach((ativo, idx) => {
                         novoTempoPorDia[idx] = ativo ? novosMinutos : 0;
                       });
                       setConfig(prev => ({
                         ...prev,
                         metaHorasDiaria: novaMeta,
                         tempoPorDia: novoTempoPorDia
                       }));
                     }}
                     className="w-full h-1.5 bg-[#0C0E12] rounded-lg appearance-none cursor-pointer accent-[#C5A059]"
                   />
                  <div className="flex flex-wrap gap-1 justify-between text-[10px] text-[#64748B]">
                    <span><span className="hidden sm:inline">Concurseiro </span>Trabalhador (3h)</span>
                    <span>Padrão<span className="hidden sm:inline"> Exclusivo</span> (8h)</span>
                    <span>Foco Extremo<span className="hidden sm:inline"> Máximo</span> (24h)</span>
                  </div>
                </div>
              )}

              {/* Checkboxes de Dias de Estudo */}
              <div className="space-y-2 pt-2">
                <span className="text-xs text-[#94A3B8] font-medium block">Dias Ativos que Você Vai Estudar:</span>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1">
                  {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((letra, idx) => {
                    const ativo = config.diasAtivos[idx];
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => toggleDiaAtivo(idx)}
                        className={`min-h-[44px] py-2 rounded-sm border font-mono font-bold text-xs flex flex-col items-center justify-center cursor-pointer transition-all touch-manipulation active:scale-95 ${ativo ? 'bg-[#C5A059]/10 text-[#C5A059] border-[#C5A059]/40 shadow-xs' : 'bg-[#0C0E12] text-[#475569] border-[#1E293B]'}`}
                        title={DIAS_NOMES[idx]}
                      >
                        <span>{letra}</span>
                        <span className="text-[7px] uppercase mt-0.5 font-sans font-light">
                          {idx === 0 ? 'Seg' : idx === 1 ? 'Ter' : idx === 2 ? 'Qua' : idx === 3 ? 'Qui' : idx === 4 ? 'Sex' : idx === 5 ? 'Sáb' : 'Dom'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Informações Calculadas Diárias */}
              <div className="bg-[#0C0E12] border border-[#1E293B] p-3 text-xs flex gap-3 items-center justify-between" id="calcs-box">
                <div className="flex items-center gap-2">
                  <Clock size={16} className="text-[#C5A059] shrink-0" />
                  <span className="text-[#94A3B8] font-sans">Ritmo Planejado:</span>
                </div>
                <div className="text-right">
                  <span className="font-bold text-white text-xs block">{formatarTempo(minutosSemanaisTotais)} por semana</span>
                  <span className="text-[10px] text-[#64748B] block">Media diária: {horasDiariasCalculadas.toFixed(1)} horas</span>
                </div>
              </div>

              {/* ACH-32: Cumprimento na Semana Atual (Estudo + Simulados + Redações) */}
              <div className="bg-[#0C0E12] border border-[#1E293B] p-3 text-xs space-y-2 rounded-sm" id="progresso-semana-box">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                    <span className="text-[#94A3B8] font-sans">Realizado na Semana:</span>
                  </div>
                  <div className="text-right">
                    <strong className="text-emerald-400 font-mono text-xs block">
                      {resumoSemana.horasRealizadas.toFixed(2)}h de {cargaSemanalSegura}h ({Math.min(100, Math.round((resumoSemana.horasRealizadas / cargaSemanalSegura) * 100))}%)
                    </strong>
                    <span className="text-[10px] text-[#64748B] block font-mono">
                      {resumoSemana.questoesResolvidas} questões ({resumoSemana.taxaAcerto}% acertos)
                    </span>
                  </div>
                </div>
                <div className="w-full bg-[#1E293B] h-1.5 rounded-full overflow-hidden">
                  <div 
                    className="bg-emerald-500 h-full rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.round((resumoSemana.horasRealizadas / cargaSemanalSegura) * 100))}%` }}
                  />
                </div>
              </div>

            </div>
          </div>

          {/* CARD 3: REPARTIÇÃO DOS MINUTOS E HORAS — COM EDIÇÃO MANUAL */}
          <div className="bg-[#0F172A] border border-[#1E293B] p-4 sm:p-6 rounded-xl shadow-sm space-y-4" id="card-distribuicao-graficos">
            <h3 className="text-sm font-display font-medium text-white flex items-center justify-between pb-3 border-b border-[#1E293B]">
              <span className="flex items-center gap-2"><TrendingUp size={18} className="text-[#C5A059]" /> Repartição Matemática do Tempo</span>
              <span className="text-xs text-[#94A3B8] font-mono">{materiasSelecionadas.length} de {materias.length} Ativas</span>
            </h3>

            {/* BARRA DE STATUS: tempo total personalizado vs disponível */}
            {materiasComTempo.length > 0 && (
              <div className={`flex items-center justify-between text-[11px] px-3 py-2 rounded border ${
                temAlgumCustom
                  ? diferencaMinutos > 30
                    ? 'bg-red-950/40 border-red-800/50 text-red-400'
                    : diferencaMinutos < -30
                      ? 'bg-blue-950/40 border-blue-800/50 text-blue-400'
                      : 'bg-emerald-950/40 border-emerald-800/50 text-emerald-400'
                  : 'bg-[#0C0E12] border-[#1E293B] text-[#64748B]'
              }`}>
                <span className="font-mono">
                  {temAlgumCustom ? '✏️ Ajuste manual ativo —' : '⚙️ Automático —'} Total distribuído:{' '}
                  <strong className="text-white">{formatarTempo(totalMinutosEfetivos)}</strong>
                </span>
                <span className="font-mono">
                  Disponível: <strong className="text-white">{formatarTempo(minutosSemanaisTotais)}</strong>
                  {temAlgumCustom && (
                    <span className={`ml-2 font-bold ${
                      Math.abs(diferencaMinutos) <= 30 ? 'text-emerald-400' :
                      diferencaMinutos > 0 ? 'text-red-400' : 'text-blue-400'
                    }`}>
                      ({diferencaMinutos > 0 ? '+' : ''}{formatarTempo(Math.abs(diferencaMinutos))}{diferencaMinutos > 0 ? ' excede' : ' sobra'})
                    </span>
                  )}
                </span>
              </div>
            )}

            {materiasComTempo.length > 0 ? (
              <div className="space-y-1" id="visual-repartition-grid">
                {/* Cabeçalho */}
                <div className="grid grid-cols-[1fr_auto] gap-2 text-[10px] font-mono border-b border-[#1E293B] pb-2 text-[#64748B] uppercase tracking-wider">
                  <span>Matéria Selecionada</span>
                  <span className="text-right pr-1">Tempo Semana / Dia</span>
                </div>

                <div className="space-y-2.5 pr-1 pt-1">
                  {materiasComTempo.map(mc => {
                    const isEdit = editandoMinutos[mc.materia.id] !== undefined;
                    const isFlash = flashOK[mc.materia.id];
                    return (
                      <div
                        key={mc.materia.id}
                        className={`space-y-1 p-2 rounded border transition-all ${
                          isFlash
                            ? 'border-emerald-500/60 bg-emerald-950/20'
                            : mc.isCustom
                              ? 'border-[#C5A059]/30 bg-[#C5A059]/5'
                              : 'border-transparent'
                        }`}
                        id={`row-repart-${mc.materia.id}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          {/* Matéria Info */}
                          <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: mc.materia.cor }} />
                            <span className="font-bold text-white text-xs shrink-0">{mc.materia.sigla}</span>
                            <span className="text-[#94A3B8] text-[11px] truncate">{mc.materia.nome}</span>
                            {mc.isCustom && (
                              <span className="text-[9px] font-black uppercase tracking-widest px-1 py-0.5 rounded bg-[#C5A059]/20 text-[#C5A059] shrink-0">Manual</span>
                            )}
                          </div>

                          {/* Controle de tempo — toggle entre display e input */}
                          {isEdit ? (
                            <form
                              className="flex items-center gap-1 shrink-0"
                              onSubmit={(e) => {
                                e.preventDefault();
                                const val = parseInt(editandoMinutos[mc.materia.id] || '0', 10);
                                if (!isNaN(val)) setMinutosCustom(mc.materia.id, val);
                                setEditandoMinutos(prev => { const n = {...prev}; delete n[mc.materia.id]; return n; });
                              }}
                            >
                              <input
                                type="number"
                                min="0"
                                max="10080"
                                step="5"
                                autoFocus
                                value={editandoMinutos[mc.materia.id]}
                                onChange={(e) => setEditandoMinutos(prev => ({ ...prev, [mc.materia.id]: e.target.value }))}
                                onBlur={(e) => {
                                  const val = parseInt(e.target.value || '0', 10);
                                  if (!isNaN(val)) setMinutosCustom(mc.materia.id, val);
                                  setEditandoMinutos(prev => { const n = {...prev}; delete n[mc.materia.id]; return n; });
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') {
                                    setEditandoMinutos(prev => { const n = {...prev}; delete n[mc.materia.id]; return n; });
                                  }
                                }}
                                className="w-[72px] bg-[#0C0E12] border border-[#C5A059] rounded px-2 py-1 text-base sm:text-xs text-white font-mono outline-none focus:ring-1 focus:ring-[#C5A059]"
                                placeholder="min/sem"
                                title="Minutos por semana"
                              />
                              <span className="text-[#64748B] text-[10px] font-mono">min/sem</span>
                              <button type="submit" className="text-emerald-400 hover:text-emerald-300 transition-colors" title="Confirmar">
                                <Check size={13} />
                              </button>
                            </form>
                          ) : (
                            <button
                              type="button"
                              className="flex items-center gap-1.5 group cursor-pointer shrink-0"
                              title="Clique para ajustar manualmente"
                              onClick={() => setEditandoMinutos(prev => ({
                                ...prev,
                                [mc.materia.id]: String(Math.round(mc.minutosSemanais))
                              }))}
                            >
                              <div className="font-mono text-xs text-right">
                                <span className="text-[#C5A059] font-semibold">{formatarTempo(mc.minutosSemanais)}/sem</span>
                                <span className="text-[#64748B] block text-[10px]">({formatarTempo(mc.minutosDiarios)}/dia)</span>
                              </div>
                              <span className="text-[#475569] group-hover:text-[#C5A059] transition-colors" title="Editar">
                                <Settings size={12} />
                              </span>
                            </button>
                          )}
                        </div>

                        {/* Barra de Progresso */}
                        <div className="w-full bg-[#0C0E12] h-1.5 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${Math.min(100, mc.porcentagem)}%`, backgroundColor: mc.materia.cor }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Rodapé: botão de reset */}
                {temAlgumCustom && (
                  <div className="pt-2 border-t border-[#1E293B] flex justify-end">
                    <button
                      type="button"
                      onClick={resetMinutosCustom}
                      className="flex items-center gap-1.5 text-[11px] text-[#64748B] hover:text-red-400 transition-colors cursor-pointer"
                    >
                      <Trash2 size={11} /> Resetar todos os ajustes manuais
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center py-6 text-[#64748B] text-xs">
                Selecione matérias ativas ao lado para simular a divisão de minutos.
              </div>
            )}
          </div>

          {/* CARD 2: ASSUNTOS, ESCOPO E PESOS DAS MATÉRIAS */}
          <div className="bg-[#0F172A] border border-[#1E293B] p-4 sm:p-6 rounded-xl shadow-sm space-y-4" id="card-pesos-config">
            <h3 className="text-sm font-display font-medium text-[#C5A059] border-b border-[#1E293B] pb-3 flex items-center gap-2">
              <Sliders size={18} /> Escopo & Peso das Disciplinas
            </h3>

            {/* Selector de Modo de Divisão */}
            <div className="space-y-1">
              <label className="text-[10px] font-mono font-bold text-[#64748B] uppercase tracking-wider block">Método de Distribuição de Carga:</label>
              <select
                value={config.tipoDivisao}
                onChange={(e: any) => setConfig(prev => ({ ...prev, tipoDivisao: e.target.value }))}
                className="w-full bg-[#0C0E12] border border-[#1E293B] rounded p-2 text-xs text-[#E2E8F0] outline-none focus:border-[#C5A059] transition-colors"
              >
                <option value="igual">Divisão Igualitária (Tempo idêntico para todas)</option>
                <option value="peso">Por Importância/Peso (Foca mais no que cai mais)</option>
                <option value="blocos">Por Blocos Fixos (Sessões segmentadas e rotativas)</option>
              </select>
            </div>

            {/* Se for Blocos, configurar o tamanho do Bloco */}
            {config.tipoDivisao === 'blocos' && (
              <div className="space-y-1 pt-1.5 animate-slide-up">
                <label className="text-[10px] font-mono font-bold text-[#64748B] uppercase tracking-wider block">Tamanho fixo de cada Bloco (minutos):</label>
                <select
                  value={config.tamanhoBlocoMinutos}
                  onChange={(e: any) => setConfig(prev => ({ ...prev, tamanhoBlocoMinutos: parseInt(e.target.value) }))}
                  className="w-full bg-[#0C0E12] border border-[#1E293B] rounded p-2 text-xs text-[#E2E8F0] outline-none"
                >
                  <option value={45}>45 minutos (Sessões rápidas)</option>
                  <option value={60}>60 minutos (1 hora / padrão de foco)</option>
                  <option value={90}>90 minutos (1.5 horas / recomendado Estratégia)</option>
                  <option value={120}>120 minutos (2 horas / simulação de prova)</option>
                </select>
              </div>
            )}

            {/* NOVO: Limite Máximo de Matérias por Dia */}
            <div className="space-y-1.5 pt-1.5 border-t border-[#1E293B]/60">
              <div className="flex justify-between items-center">
                <label className="text-[10px] font-mono font-bold text-[#64748B] uppercase tracking-wider block">Máximo de Matérias/Dia na Auto-distribuição:</label>
                <span className="text-[#C5A059] text-xs font-mono font-bold">{config.maxMateriasPorDia || 17} disciplinas</span>
              </div>
              <input
                type="range"
                min="1"
                max="17"
                step="1"
                value={config.maxMateriasPorDia || 17}
                onChange={(e) => setConfig(prev => ({ ...prev, maxMateriasPorDia: parseInt(e.target.value) }))}
                className="w-full h-1 bg-[#0C0E12] rounded-lg appearance-none cursor-pointer accent-[#C5A059]"
              />
              <p className="text-[9px] text-[#64748B] leading-normal">
                Permite focar em poucas matérias ou em até todas as 17 matérias ativas ao mesmo tempo por dia (nem que seja 50 minutos para cada).
              </p>
            </div>

            {/* Checkbox de Matérias Ativas com Slides de Pesos */}
            <div className="space-y-2 pt-2">
              <div className="flex justify-between text-xs font-semibold text-[#94A3B8]">
                <span>Selecione as Matérias Ativas:</span>
                <span>Peso (De 1 a 5)</span>
              </div>

              <div className="space-y-2 select-none" id="materias-weight-list">
                {materias.map(m => {
                  const ativa = config.materiasAtivas.includes(m.id);
                  const peso = config.pesoMaterias[m.id] || 3;
                  return (
                    <div 
                      key={m.id} 
                      className={`p-2 rounded border flex flex-col gap-2 transition-all ${ativa ? 'bg-[#0C0E12]/50 border-[#1E293B]' : 'bg-[#0C0E12]/10 border-[#1E293B]/30 opacity-50'}`}
                    >
                      <div className="flex items-center justify-between">
                        <label className="flex items-center space-x-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={ativa}
                            onChange={() => toggleMateriaAtiva(m.id)}
                            className="rounded border-[#1E293B] text-[#C5A059] focus:ring-[#C5A059] bg-[#0C0E12]"
                          />
                          <span className="text-[10px] uppercase font-black px-1 py-0.5 rounded text-black font-mono shadow-xs" style={{ backgroundColor: m.cor }}>
                            {m.sigla}
                          </span>
                          <span className="text-xs font-bold text-white max-w-[170px] truncate">{m.nome}</span>
                        </label>

                        {ativa && (
                          <div className="flex items-center space-x-1">
                            {[1, 2, 3, 4, 5].map((estrela) => (
                              <button
                                key={estrela}
                                type="button"
                                onClick={() => setPesoMateria(m.id, estrela)}
                                className={`text-[11px] font-bold ${estrela <= peso ? 'text-[#C5A059]' : 'text-[#475569]'} hover:scale-125 transition-transform`}
                              >
                                ★
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>

          {/* CARD 4: CRONOGRAMA DE ESCALA DE ESTUDOS DE 7 DIAS */}
          <div className="bg-[#0F172A] border border-[#1E293B] p-4 sm:p-6 rounded-xl shadow-sm space-y-4" id="card-cronograma-semanal">
            
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 pb-3 border-b border-[#1E293B]">
              <div>
                <h3 className="text-sm font-display font-medium text-white flex items-center gap-2">
                  <Calendar size={18} className="text-[#C5A059]" /> Calendário Semanal Integrado
                </h3>
                <p className="text-[11px] text-[#64748B]">Organize o que estudar cada dia de acordo com as aulas reais pendentes.</p>
              </div>

              <div className="flex gap-2 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={handleAutoDistribuir}
                  className="w-full sm:w-auto px-4 py-2 bg-[#C5A059] hover:bg-[#C5A059]/90 text-black font-bold text-xs flex items-center justify-center gap-1.5 rounded-lg cursor-pointer transition-all active:scale-95 touch-manipulation min-h-[40px] sm:min-h-0"
                  title="Alocar com algoritmo com base nos pesos das matérias"
                >
                  <Shuffle size={13} /> Auto-Distribuir
                </button>
              </div>
            </div>

            {/* GRID SEMANAL DOS 7 DIAS */}
            <div className="space-y-4" id="7-days-selector-grid">
              {DIAS_NOMES.map((nomeDia, diaIdx) => {
                const ativo = config.diasAtivos[diaIdx];
                const materiasDiaIds = config.distribuicaoDias[diaIdx] || [];
                const editandoEsteDia = diaAtivoEdicao === diaIdx;
                const ehHoje = diaIdx === hojeBrasiliaIdx;

                return (
                  <div 
                    key={diaIdx} 
                    className={`border transition-all rounded overflow-hidden shadow-xs ${
                      ehHoje
                        ? 'border-[#C5A059]/60 ring-1 ring-[#C5A059]/30 bg-[#0C0E12]/80'
                        : (ativo ? 'bg-[#0C0E12]/40 border-[#1E293B]' : 'bg-[#000000]/10 border-[#1E293B]/20 opacity-40')
                    }`}
                  >
                    {/* Cabeçalho do Dia */}
                    <div className={`p-3.5 flex justify-between items-center border-b border-[#1E293B]/50 ${ehHoje ? 'bg-[#C5A059]/10' : 'bg-[#0F172A]/80'}`}>
                      <div className="flex items-center space-x-3">
                        <div className={`w-2 h-2 rounded-full ${ehHoje ? 'bg-[#C5A059] animate-pulse' : (ativo ? 'bg-[#C5A059]' : 'bg-[#475569]')}`} />
                        <h4 className={`text-xs font-bold leading-none flex items-center gap-1.5 ${ativo ? 'text-white' : 'text-[#64748B]'}`}>
                          {nomeDia}
                          {ehHoje && (
                            <span className="text-[8px] font-mono font-bold uppercase tracking-wider text-black bg-[#C5A059] px-1.5 py-0.5 rounded">
                              Hoje
                            </span>
                          )}
                        </h4>
                        {ativo && (
                          <span className="text-[9px] font-mono text-[#64748B] bg-[#1E293B] px-1.5 py-0.5 rounded border border-[#1E293B]">
                            {materiasDiaIds.length} matérias
                          </span>
                        )}
                      </div>

                      <div className="flex items-center space-x-2">
                        {ativo && (
                          <button
                            type="button"
                            onClick={() => abrirEdicaoDia(diaIdx)}
                            className={`px-3 py-1.5 min-h-[34px] rounded-md text-xs font-serif italic border transition-colors cursor-pointer touch-manipulation active:scale-95 flex items-center justify-center ${editandoEsteDia ? 'bg-[#C5A059]/10 text-[#C5A059] border-[#C5A059]/40' : 'bg-[#1E293B] text-[#94A3B8] border-[#2D3748] hover:text-white'}`}
                          >
                            {editandoEsteDia ? 'Fechar' : 'Ajustar Matérias'}
                          </button>
                        )}
                        <span className="text-[10px] font-mono font-bold text-[#64748B]">
                          {ativo ? 'Ativo' : 'Folga/Revisão'}
                        </span>
                      </div>
                    </div>

                    {/* Conteúdo do Dia: Editar Matérias (Checklist manual de Atribuição) */}
                    {editandoEsteDia && ativo && (
                      <div className="p-3 bg-[#0C0E12] border-b border-[#1E293B]/50 animate-slide-up">
                        <p className="text-[10px] text-[#94A3B8] mb-2 font-sans">Selecione quais disciplinas agendar para o seu estudo de {nomeDia}:</p>
                        <div className="flex flex-wrap gap-2">
                          {materiasSelecionadas.map(m => {
                            const inserida = materiasDiaIds.includes(m.id);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => toggleMateriaNoDia(diaIdx, m.id)}
                                className={`px-2.5 py-1.5 min-h-[34px] rounded-md text-xs font-mono font-bold border transition-all cursor-pointer flex items-center gap-1 touch-manipulation active:scale-95 ${inserida ? 'bg-white text-black border-white' : 'bg-[#1E293B] text-[#94A3B8] border-[#2D3748] hover:text-white'}`}
                                style={{ borderLeft: inserida ? `3px solid ${m.cor}` : `3px solid ${m.cor}` }}
                              >
                                {inserida && <Check size={10} />}
                                {m.sigla}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* NOVO: Ajuste de Tempo Diário Manual */}
                    {ativo && (
                      <div className="px-3.5 py-2.5 bg-[#0C0E12]/80 border-b border-[#1E293B]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2">
                          <Clock size={12} className="text-[#C5A059]" />
                          <span className="text-[11px] font-sans text-[#94A3B8]">Carga diária deste dia:</span>
                          <strong className="text-white text-xs font-mono">{formatarTempo(tempoPorDiaCorreto[diaIdx] || 0)}</strong>
                        </div>
                        <div className="flex items-center gap-3 w-full sm:w-auto">
                          <input
                            type="range"
                            min="30"
                            max="1440"
                            step="15"
                            value={tempoPorDiaCorreto[diaIdx] || 300}
                            onChange={(e) => {
                              const novosMinutos = parseInt(e.target.value);
                              const novosTempos = { ...tempoPorDiaCorreto, [diaIdx]: novosMinutos };
                              
                              let somaCargaMinutos = 0;
                              config.diasAtivos.forEach((a, index) => {
                                somaCargaMinutos += a ? (index === diaIdx ? novosMinutos : (tempoPorDiaCorreto[index] || 300)) : 0;
                              });
                              
                              setConfig(prev => ({
                                ...prev,
                                tempoPorDia: novosTempos,
                                cargaHorariaSemanal: Math.round(somaCargaMinutos / 60)
                              }));
                            }}
                            className="h-2 sm:h-1 py-3 sm:py-2 min-h-[38px] sm:min-h-0 bg-transparent rounded-lg appearance-none cursor-pointer accent-[#C5A059] flex-1 sm:w-40 touch-pan-x"
                          />
                          <div className="flex gap-1 shrink-0">
                            {[120, 240, 360, 480].map((mins) => (
                              <button
                                key={mins}
                                type="button"
                                onClick={() => {
                                  const novosTempos = { ...tempoPorDiaCorreto, [diaIdx]: mins };
                                  let somaCargaMinutos = 0;
                                  config.diasAtivos.forEach((a, index) => {
                                    somaCargaMinutos += a ? (index === diaIdx ? mins : (tempoPorDiaCorreto[index] || 300)) : 0;
                                  });
                                  setConfig(prev => ({
                                    ...prev,
                                    tempoPorDia: novosTempos,
                                    cargaHorariaSemanal: Math.round(somaCargaMinutos / 60)
                                  }));
                                }}
                                className={`min-w-[34px] min-h-[34px] px-2 py-1 rounded-md text-xs font-mono border transition-all cursor-pointer touch-manipulation active:scale-95 flex items-center justify-center ${tempoPorDiaCorreto[diaIdx] === mins ? 'bg-[#C5A059] text-black border-[#C5A059] font-bold' : 'bg-[#1E293B] text-[#64748B] border-[#2D3748] hover:text-[#94A3B8]'}`}
                              >
                                {mins / 60}h
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Matérias Listadas no Dia */}
                    {ativo && (
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 p-3.5 bg-[#0C0E12]/20 items-stretch">
                        {materiasDiaIds.length > 0 ? (
                          materiasDiaIds.map(mId => {
                            const mc = materiasComTempo.find(x => x.materia.id === mId);
                            const m = mc?.materia || materias.find(x => x.id === mId);
                            if (!m) return null;

                            // Pesquisa da proxima aula real pendente no edital do Estratégia e linha do tempo completa
                            const proximaAula = obterProximaAula(m.id);
                            const tlMat = obterLinhaDoTempoAulas(m, historico);
                            const limparPrefixoAula = (titulo: string) =>
                              titulo.replace(/^((?:Aula\s*\d+(?:\.\d+)?)\s*[-–:]\s*)+/i, '').trim() || titulo;

                            return (
                              <div key={m.id} className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-3.5 h-full flex flex-col justify-between gap-3 text-xs min-w-0">
                                
                                {/* Info da Matéria */}
                                <div className="space-y-2 min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-[9px] font-mono font-black uppercase px-1.5 py-0.5 rounded text-black shadow-xs" style={{ backgroundColor: m.cor }}>
                                      {m.sigla}
                                    </span>
                                    <h5 className="font-bold text-white truncate max-w-[180px]">{m.nome}</h5>
                                    <span className="text-[10px] text-[#C5A059] font-mono font-bold font-sans">
                                      ⏱️ {formatarTempo(obterTempoMateriaNoDia(m.id, diaIdx, materiasDiaIds))}
                                    </span>
                                    <span className="text-[9px] font-mono text-slate-400 bg-[#0C0E12] px-1.5 py-0.5 rounded border border-[#1E293B]">
                                      {tlMat.totalEstudadas}/{tlMat.totalAulas} aulas
                                    </span>
                                    {tlMat.totalTopicos > 0 && (
                                      <span className="text-[9px] font-mono text-indigo-300 bg-indigo-500/10 px-1.5 py-0.5 rounded border border-indigo-500/20" title={`Progresso de Tópicos na Disciplina: ${tlMat.topicosConcluidos} concluídos de ${tlMat.totalTopicos} (faltam ${tlMat.topicosRestantes})`}>
                                        📑 {tlMat.topicosConcluidos}/{tlMat.totalTopicos} tópicos ({tlMat.percentualTopicos}%)
                                      </span>
                                    )}
                                  </div>

                                  {/* LINHA DO TEMPO DE AULAS (ANTERIOR -> ATUAL -> FUTURA) */}
                                  {proximaAula ? (
                                    <div className="flex flex-col gap-1 pl-2 border-l-2 border-[#1E293B] text-[10px] font-mono">
                                      <div className="flex items-center gap-1.5 text-slate-400 truncate min-w-0">
                                        <span className="text-emerald-400 font-bold shrink-0">✓ Anterior:</span>
                                        <span className="truncate" title={tlMat.ultimaAulaEstudada ? `Aula ${tlMat.ultimaAulaEstudada.aula.numero.toString().padStart(2, '0')} - ${limparPrefixoAula(tlMat.ultimaAulaEstudada.aula.titulo)}` : 'Nenhuma aula concluída ainda'}>
                                          {tlMat.ultimaAulaEstudada
                                            ? `Aula ${tlMat.ultimaAulaEstudada.aula.numero.toString().padStart(2, '0')} (${limparPrefixoAula(tlMat.ultimaAulaEstudada.aula.titulo)})`
                                            : 'Nenhuma (iniciando da Aula 00)'}
                                        </span>
                                      </div>

                                      <div className="flex items-center gap-1.5 text-[#E2E8F0] truncate min-w-0">
                                        <span className="text-[#C5A059] font-bold shrink-0">🎯 Atual:</span>
                                        <span className="font-sans font-semibold text-white truncate" title={`Aula ${proximaAula.numero.toString().padStart(2, '0')} - ${limparPrefixoAula(proximaAula.titulo)}`}>
                                          Aula {proximaAula.numero.toString().padStart(2, '0')} - {limparPrefixoAula(proximaAula.titulo)}
                                        </span>
                                        {Array.isArray(proximaAula.topicos) && proximaAula.topicos.length > 0 && (() => {
                                          const totT = proximaAula.topicos.length;
                                          const concT = proximaAula.topicos.filter(t => t.concluido).length;
                                          const restT = totT - concT;
                                          return concT > 0 && restT > 0 ? (
                                            <span className="text-[9px] font-mono text-amber-300 bg-amber-500/15 border border-amber-500/30 px-1 py-0.5 rounded shrink-0">
                                              {concT}/{totT} tópicos (faltam {restT})
                                            </span>
                                          ) : null;
                                        })()}
                                      </div>

                                      <div className="flex items-center gap-1.5 text-slate-400 truncate min-w-0">
                                        <span className="text-sky-400 font-bold shrink-0">⏭ Próxima:</span>
                                        <span className="truncate" title={tlMat.proximaAulaFutura ? `Aula ${tlMat.proximaAulaFutura.numero.toString().padStart(2, '0')} - ${limparPrefixoAula(tlMat.proximaAulaFutura.titulo)}` : 'Última aula da disciplina'}>
                                          {tlMat.proximaAulaFutura
                                            ? `Aula ${tlMat.proximaAulaFutura.numero.toString().padStart(2, '0')} - ${limparPrefixoAula(tlMat.proximaAulaFutura.titulo)}`
                                            : 'Última aula do edital nesta matéria'}
                                        </span>
                                      </div>

                                      <div className="flex items-center gap-2 mt-0.5 text-[9px] text-[#94A3B8]">
                                        <span className="uppercase text-[8px] bg-[#1E293B] px-1 rounded font-mono font-bold text-[#94A3B8]">{proximaAula.status}</span>
                                        <span>•</span>
                                        <span>{obterMetricasReconciliadasAula(proximaAula, historico).horasEstudadas.toFixed(1)}h acumuladas</span>
                                      </div>
                                    </div>
                                  ) : (
                                    <p className="text-[11px] text-emerald-400 font-sans pl-1.5 border-l-2 border-emerald-950/20 font-bold flex items-center gap-1">
                                      <CheckCircle2 size={11} /> Matéria 100% Concluída no Estratégia! ({tlMat.totalConcluidas}/{tlMat.totalAulas} aulas)
                                    </p>
                                  )}
                                </div>

                                {/* Ações rápidas de Estudo */}
                                {proximaAula && (
                                  <div className="flex items-center justify-end gap-1.5 mt-auto pt-2 border-t border-[#1E293B]/60">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const tempoPla = obterTempoMateriaNoDia(m.id, diaIdx, materiasDiaIds);
                                        abrirSessaoRapidaLog(m.id, proximaAula, Math.round(tempoPla));
                                      }}
                                      className="px-2.5 py-1.5 bg-[#1E293B] hover:bg-[#1E293B]/90 text-[#C5A059] hover:text-[#C5A059]/90 border border-[#2D3748] rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-all"
                                      title="Lançar horas estudadas nesta aula"
                                    >
                                      <Play size={10} className="fill-current text-[#C5A059]" /> Registrar Estudo
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => concluirDefinitivamente(m.id, proximaAula)}
                                      className="p-1.5 hover:bg-[#1E293B] text-[#475569] hover:text-[#C5A059] border border-transparent hover:border-[#1E293B] rounded cursor-pointer transition-colors"
                                      title="Marcar como CONCLUÍDO diretamente"
                                    >
                                      <Check size={14} className="stroke-[3]" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })
                        ) : (
                          <div className="p-4 text-center text-xs text-[#64748B]">
                            Nenhuma aula agendada. Clique em "Ajustar Matérias" para montar o cronograma do dia.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* CARD 3.5 (AUD-07): COMPARATIVO PLANEJADO × REALIZADO NA SEMANA POR MATÉRIA */}
          <div className="bg-[#0F172A] border border-[#1E293B] p-4 sm:p-6 rounded-xl shadow-sm space-y-4" id="card-comparativo-semanal-materias">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#1E293B]">
              <h3 className="text-sm font-display font-medium text-white flex items-center gap-2">
                <CheckCircle2 size={18} className="text-emerald-400" /> Planejado × Realizado na Semana por Matéria
              </h3>
              <span className="text-[11px] text-[#94A3B8] font-mono">
                {comparativoSemanal.inicioSemanaStr.slice(5).split('-').reverse().join('/')} a {comparativoSemanal.fimSemanaStr.slice(5).split('-').reverse().join('/')} •{' '}
                <strong className="text-emerald-400">{formatarTempo(comparativoSemanal.totalMinutosRealizados)}</strong>
                {' / '}
                <strong className="text-white">{formatarTempo(comparativoSemanal.totalMinutosPlanejados)}</strong>
              </span>
            </div>

            {comparativoSemanal.itens.length > 0 ? (
              <div className="space-y-2">
                <div className="grid grid-cols-[minmax(0,1fr)_56px_56px_74px] sm:grid-cols-[minmax(0,1fr)_82px_82px_96px] gap-2 text-[10px] font-mono border-b border-[#1E293B] pb-2 text-[#64748B] uppercase tracking-wider">
                  <span>Matéria</span>
                  <span className="text-right">Planejado</span>
                  <span className="text-right">Realizado</span>
                  <span className="text-right">Saldo</span>
                </div>

                <div className="divide-y divide-[#1E293B]/40">
                  {comparativoSemanal.itens.map(item => {
                    const atingiuMeta = item.minutosPlanejados > 0 && item.minutosRealizados >= item.minutosPlanejados;
                    const diffAbs = Math.abs(item.diferencaMinutos);
                    const barraPct = Math.min(100, item.percentualCumprido);
                    return (
                      <div key={item.materiaId} className="py-2 space-y-1.5" id={`row-comparativo-${item.materiaId}`}>
                        <div className="grid grid-cols-[minmax(0,1fr)_56px_56px_74px] sm:grid-cols-[minmax(0,1fr)_82px_82px_96px] gap-2 items-center text-xs">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.cor }} />
                            <span className="font-bold text-white shrink-0">{item.sigla}</span>
                            <span className="text-[#94A3B8] text-[11px] truncate">{item.nome}</span>
                          </div>
                          <span className="text-right font-mono text-[#CBD5E1] text-[11px] whitespace-nowrap">
                            {formatarTempo(item.minutosPlanejados)}
                          </span>
                          <span className={`text-right font-mono font-bold text-[11px] whitespace-nowrap ${item.minutosRealizados > 0 ? 'text-emerald-400' : 'text-[#64748B]'}`}>
                            {formatarTempo(item.minutosRealizados)}
                          </span>
                          <span className={`text-right font-mono text-[10px] font-bold leading-tight whitespace-nowrap ${
                            atingiuMeta
                              ? 'text-emerald-400'
                              : item.diferencaMinutos < 0
                                ? 'text-amber-400'
                                : 'text-[#94A3B8]'
                          }`}>
                            {item.diferencaMinutos >= 0 ? '+' : '-'}{formatarTempo(diffAbs)}
                            <span className="block sm:inline sm:ml-1 text-[9px] sm:text-[10px] opacity-80">({item.percentualCumprido}%)</span>
                          </span>
                        </div>
                        <div className="w-full bg-[#0C0E12] h-1 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${atingiuMeta ? 'bg-emerald-500' : ''}`}
                            style={{
                              width: `${barraPct}%`,
                              backgroundColor: atingiuMeta ? undefined : item.cor
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="text-center py-4 text-[#64748B] text-xs">
                Nenhuma matéria planejada ou estudada nesta semana ainda.
              </div>
            )}
          </div>

      </div>

      {/* MODAL DE REGISTRO RÁPIDO DO CRONOGRAMA */}
      {aulaParaLog && (
        <div className="fixed inset-0 bg-[#0C0E12]/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-fade-in overflow-y-auto" id="cronograma-rapido-modal">
          <div className="bg-[#0F172A] border border-[#1E293B] rounded-sm max-w-md w-full max-h-[90dvh] overflow-y-auto p-4 sm:p-6 shadow-2xl relative space-y-4 animate-scale-up my-auto">
            
            <div className="flex justify-between items-start border-b border-[#1E293B] pb-3">
              <div>
                <span className="text-[9px] uppercase font-mono font-bold bg-[#1E293B] border border-[#2D3748] text-[#C5A059] px-1.5 py-0.5 rounded">Sessão Direta</span>
                <h3 className="text-sm font-display font-bold text-white mt-1.5">Registrar Estudo do Cronograma</h3>
              </div>
              <button 
                onClick={() => setAulaParaLog(null)}
                className="text-[#64748B] hover:text-white font-bold font-sans cursor-pointer text-sm"
              >
                ✕
              </button>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] text-[#64748B] font-mono block">CONTEÚDO ALVO:</span>
              <p className="text-xs font-bold text-white font-sans">{aulaParaLog.aula.titulo}</p>
            </div>

            <form onSubmit={handleSalvarSessaoRapida} className="space-y-4">
              
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] font-mono font-bold text-[#64748B] uppercase block">Duração (Minutos)</label>
                  <input 
                    type="number" 
                    min="1"
                    value={tempoMinutosLog}
                    onChange={(e) => setTempoMinutosLog(parseInt(e.target.value) || 0)}
                    className="w-full bg-[#0C0E12] border border-[#2D3748] rounded px-3 py-2 text-base sm:text-xs font-bold font-mono text-white outline-none focus:border-[#C5A059]"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] font-mono font-bold text-[#64748B] uppercase block">Formato de Estudo</label>
                  <select
                    value={tipoEstudoLog}
                    onChange={(e: any) => setTipoEstudoLog(e.target.value)}
                    className="w-full bg-[#0C0E12] border border-[#2D3748] rounded px-3 py-2 text-base sm:text-xs text-[#E2E8F0] outline-none"
                  >
                    <option value="Teoria (PDF)">Teoria (PDF)</option>
                    <option value="Vídeo">Vídeo Aula</option>
                    <option value="Questões">Questões de Fixação</option>
                    <option value="Revisão">Revisão Periódica</option>
                    <option value="Flashcards">Flashcards</option>
                  </select>
                </div>
              </div>

              {/* Permitir adicionar acertos / erros em qualquer formato de estudo + opção de concluir aula (ACH-F7-05) */}
              <div className="grid grid-cols-2 gap-3 bg-[#0C0E12] p-3 rounded border border-[#1E293B]">
                <div className="space-y-1">
                  <label className="text-[9px] font-mono font-bold text-emerald-400 uppercase block">Questões Certas (Opcional)</label>
                  <input 
                    type="number" 
                    min="0"
                    value={numAcertos}
                    onChange={(e) => setNumAcertos(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full bg-[#1E293B] border border-[#2D3748] rounded p-1.5 text-base sm:text-xs text-center font-bold font-mono text-emerald-400 focus:border-[#C5A059] outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] font-mono font-bold text-rose-400 uppercase block">Questões Erradas (Opcional)</label>
                  <input 
                    type="number" 
                    min="0"
                    value={numErros}
                    onChange={(e) => setNumErros(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full bg-[#1E293B] border border-[#2D3748] rounded p-1.5 text-base sm:text-xs text-center font-bold font-mono text-rose-400 focus:border-[#C5A059] outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 bg-[#0C0E12] p-3 rounded border border-[#1E293B] cursor-pointer hover:border-[#C5A059]/40 transition-colors">
                <input
                  type="checkbox"
                  checked={concluirAulaLog}
                  onChange={(e) => setConcluirAulaLog(e.target.checked)}
                  className="rounded border-[#2D3748] text-[#C5A059] focus:ring-[#C5A059] bg-[#1E293B]"
                />
                <span className="text-xs font-semibold text-white">
                  Marcar esta aula como <strong className="text-emerald-400">CONCLUÍDA</strong> definitivamente
                </span>
              </label>

              <div className="bg-[#0C0E12] p-3 text-[10px] text-[#64748B] border border-[#1E293B] rounded font-sans leading-relaxed flex items-start gap-1.5">
                <Info size={14} className="text-[#C5A059] shrink-0 mt-0.5" />
                <p>Salvar este registro atualizará suas estatísticas gerais no Painel, somará horas estudadas no material e lançará o log de histórico local.</p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAulaParaLog(null)}
                  className="px-4 py-2 bg-[#1E293B] border border-[#2D3748] text-[#94A3B8] hover:text-white rounded text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#C5A059] hover:bg-[#C5A059]/90 text-black rounded text-xs font-bold cursor-pointer transition-colors"
                >
                  Confirmar Estudo
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
}
