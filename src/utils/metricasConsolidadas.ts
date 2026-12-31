/**
 * Fonte Única da Verdade para Métricas Consolidadas de Estudos do TCU Auditor.
 * Garante invariantes matemáticas estritas:
 *  1. totalQuestoes === totalAcertos + totalErros (para o todo e por matéria)
 *  2. Fuso horário de Brasília (America/Sao_Paulo) para agrupamento diário/semanal/mensal
 *  3. Paridade 100% idêntica entre Painel Geral, Estatísticas e IA Coach
 */

import { Materia, Aula, LogSessao, Simulado, RedacaoCorrigida } from '../types.ts';
import { getHojeBrasiliaStr, formatarDataBrasilia, calcularDiferencaDiasBrasilia } from './dateUtils.ts';
import { isLogTcuLocal } from './historicoMerger.ts';

export { isLogTcuLocal };

export interface MetricaPeriodo {
  horas: number;
  questoes: number;
  acertos: number;
  erros: number;
  taxaAcerto: number;
}

export interface MetricaMateriaConsolidada {
  id: string;
  nome: string;
  sigla: string;
  cor: string;
  horas: number;
  questoes: number;
  acertos: number;
  erros: number;
  taxaAcerto: number;
  aulasQuantidade: number;
  aulasConcluidas: number;
  percentualConcluido: number;
  metaAcertos: number;
  ciclosContagem: number;
}

export interface MetricasConsolidadas {
  geral: {
    totalHoras: number;
    totalQuestoes: number;
    totalAcertos: number;
    totalErros: number;
    taxaAcertoGeral: number;
  };
  edital: {
    totalAulas: number;
    aulasConcluidas: number;
    percentualConcluido: number;
    vezesEditalCiclado: number;
    ciclosFechadosBase: number;
  };
  periodizadas: {
    hoje: MetricaPeriodo;
    ultimos7Dias: MetricaPeriodo;
    ultimos30Dias: MetricaPeriodo;
  };
  ritmo: {
    aulasConcluidasUltimos7Dias: number;
    aulasRestantes: number;
  };
  porMateria: MetricaMateriaConsolidada[];
}

export interface OpcoesCalculoMetricas {
  hojeReferenciaStr?: string;
  metaPadrao?: number;
  simulados?: Simulado[];
  redacoes?: RedacaoCorrigida[];
  ciclosFechadosBase?: number;
}

export const MATERIAS_P1_SIGLAS = new Set(['POR', 'ING', 'RLM', 'EST', 'CEX', 'CON', 'ADM', 'CIV', 'CPC', 'PEN']);
export const MATERIAS_P1_IDS = new Set([
  'portugues_redacao', 'lingua_inglesa', 'raciocinio_logico', 'estatistica',
  'controle_externo', 'dir_constitucional', 'dir_administrativo',
  'direito_civil', 'direito_processual_civil', 'direito_penal'
]);

export function isMateriaP1(materiaOrId: { id?: string; sigla?: string } | string, sigla?: string): boolean {
  if (!materiaOrId) return false;
  const idStr = typeof materiaOrId === 'string' ? materiaOrId : (materiaOrId.id || '');
  const siglaStr = sigla || (typeof materiaOrId === 'object' ? materiaOrId.sigla : '');
  
  if (MATERIAS_P1_IDS.has(idStr.toLowerCase())) return true;
  if (MATERIAS_P1_SIGLAS.has(idStr.toUpperCase())) return true;
  if (siglaStr && MATERIAS_P1_SIGLAS.has(siglaStr.toUpperCase())) return true;
  return false;
}

export interface ResultadoCorteTCU {
  p1Pct: number | null;
  p2Pct: number | null;
  globalPct: number;
  passouP1: boolean;
  passouP2: boolean;
  passouGlobal: boolean;
  classificado: boolean;
  statusTexto: string;
}

export function avaliarCorteTCU(
  p1Acertos: number,
  p1Questoes: number,
  p2Acertos: number,
  p2Questoes: number,
  totalAcertosGlobal?: number,
  totalQuestoesGlobal?: number
): ResultadoCorteTCU {
  const p1Pct = p1Questoes > 0 ? Math.round((p1Acertos / p1Questoes) * 100) : null;
  const p2Pct = p2Questoes > 0 ? Math.round((p2Acertos / p2Questoes) * 100) : null;

  const totalAcertos = totalAcertosGlobal !== undefined ? totalAcertosGlobal : (p1Acertos + p2Acertos);
  const totalQuestoes = totalQuestoesGlobal !== undefined ? totalQuestoesGlobal : (p1Questoes + p2Questoes);
  const globalPct = totalQuestoes > 0 ? Math.round((totalAcertos / totalQuestoes) * 100) : 0;

  const avaliouAmbas = p1Questoes > 0 && p2Questoes > 0;
  const apenasP1 = p1Questoes > 0 && p2Questoes === 0;
  const apenasP2 = p2Questoes > 0 && p1Questoes === 0;

  const passouP1 = p1Pct !== null && p1Pct >= 50;
  const passouP2 = p2Pct !== null && p2Pct >= 50;
  const passouGlobal = globalPct >= 60;

  let classificado = false;
  let statusTexto = '';

  if (avaliouAmbas) {
    classificado = passouP1 && passouP2 && passouGlobal;
    if (classificado) {
      statusTexto = '🏆 Habilitado TCU (P1≥50%, P2≥50%, Global≥60%)';
    } else {
      const motivos: string[] = [];
      if (!passouP1) motivos.push('P1 < 50%');
      if (!passouP2) motivos.push('P2 < 50%');
      if (!passouGlobal) motivos.push('Global < 60%');
      statusTexto = `⚠️ Eliminado no Corte TCU (${motivos.join(', ')})`;
    }
  } else if (apenasP1) {
    classificado = passouP1;
    statusTexto = passouP1 ? '✓ P1 Aprovado (≥50%)' : '⚠️ P1 Reprovado (<50%)';
  } else if (apenasP2) {
    classificado = passouP2;
    statusTexto = passouP2 ? '✓ P2 Aprovado (≥50%)' : '⚠️ P2 Reprovado (<50%)';
  } else {
    classificado = passouGlobal;
    statusTexto = passouGlobal ? '✓ Simulado Aprovado (≥60%)' : '⚠️ Simulado Reprovado (<60%)';
  }

  return {
    p1Pct,
    p2Pct,
    globalPct,
    passouP1,
    passouP2,
    passouGlobal,
    classificado,
    statusTexto
  };
}


export function calcularMetricasConsolidadas(
  materias: Materia[] = [],
  historico: LogSessao[] = [],
  opcoes: OpcoesCalculoMetricas = {},
  simulados: Simulado[] = [],
  redacoes: RedacaoCorrigida[] = []
): MetricasConsolidadas {
  // Tríade de Isolamento: o Painel e as Métricas do TCU Local utilizam apenas o histórico local
  const historicoLocal = (historico || []).filter(isLogTcuLocal);
  const hojeStr = opcoes.hojeReferenciaStr || getHojeBrasiliaStr();
  const todosSimulados = (simulados && simulados.length > 0) ? simulados : (opcoes.simulados || []);
  const listaSimulados = todosSimulados.filter(sim => Boolean(sim) && sim.realizado !== false && ((sim.questoesAcertadas || 0) > 0 || (sim.questoesErradas || 0) > 0));
  const listaRedacoes = (redacoes && redacoes.length > 0) ? redacoes : (opcoes.redacoes || []);
  const ciclosBasePersistidos = Math.max(0, opcoes.ciclosFechadosBase || 0);

  let totalAulasGeral = 0;
  let aulasConcluidasGeral = 0;
  let somaHorasExatasMaterias = 0;
  const aulasConcluidasIds = new Set<string>();
  const aulasConcluidas7dSet = new Set<string>();
  const primeiraDataConclusaoMap = new Map<string, string>();
  const ultimaDataLogPorAulaMap = new Map<string, string>();

  const ALIAS_MATERIA_ID: Record<string, string> = {
    cex: 'controle_externo',
    dir_const: 'dir_constitucional',
    const: 'dir_constitucional',
    con: 'dir_constitucional',
    dir_adm: 'dir_administrativo',
    adm: 'dir_administrativo',
    aud: 'auditoria_gov',
    afo: 'afo_dir_financeiro',
    cpb: 'contabilidade_publica',
    cge: 'contabilidade_geral',
    ti_dados: 'analise_dados_ti',
    ti: 'analise_dados_ti',
    economia: 'economia_setor_p',
    economia_financas: 'economia_setor_p',
    eco: 'economia_setor_p',
    portugues: 'portugues_redacao',
    por: 'portugues_redacao',
    ingles: 'lingua_inglesa',
    ing: 'lingua_inglesa',
    rlm: 'raciocinio_logico',
    est: 'estatistica',
    dir_civil: 'direito_civil',
    civ: 'direito_civil',
    dir_processual_civil: 'direito_processual_civil',
    dir_proc_civil: 'direito_processual_civil',
    cpc: 'direito_processual_civil',
    dir_penal: 'direito_penal',
    pen: 'direito_penal',
    adm_publica: 'administracao_publica',
    pub: 'administracao_publica'
  };
  const resolveMateriaId = (rawId?: string): string => {
    if (!rawId) return '';
    return ALIAS_MATERIA_ID[rawId.toLowerCase()] || ALIAS_MATERIA_ID[rawId] || rawId;
  };

  // 1. Processar matérias e suas aulas com reconciliação matemática (incorporando simulados e redações)
  const porMateria: MetricaMateriaConsolidada[] = materias.map(m => {
    let horasAulas = 0;
    let questoesAulas = 0;
    let acertosAulas = 0;
    let errosAulas = 0;
    let concluidasMat = 0;

    (m.aulas || []).forEach(a => {
      totalAulasGeral++;
      const temTopicosParciaisPendentes = Boolean(
        a.topicos &&
        a.topicos.length > 0 &&
        a.topicos.some(t => t.concluido || (t.questoesResolvidas || 0) > 0 || (t.questoesAcertadas || 0) > 0 || (t.questoesErradas || 0) > 0) &&
        a.topicos.some(t => !t.concluido)
      );
      if (a.status === 'Concluído' && !temTopicosParciaisPendentes) {
        concluidasMat++;
        aulasConcluidasGeral++;
        if (a.id) {
          const chaveAula = `${m.id}::${a.id}`;
          aulasConcluidasIds.add(chaveAula);
          if (a.dataConclusao) {
            const dataConclStr = formatarDataBrasilia(a.dataConclusao);
            if (dataConclStr) {
              primeiraDataConclusaoMap.set(chaveAula, dataConclStr);
            }
          }
        }
      }
      horasAulas += (a.horasEstudadas || 0);
      questoesAulas += (a.questoesResolvidas || 0);
      acertosAulas += (a.questoesAcertadas || 0);
      errosAulas += (a.questoesErradas || 0);
    });

    const histMateria = historicoLocal.filter(h => resolveMateriaId(h.materiaId) === m.id || h.materiaId === m.sigla);
    const mMinutosHist = histMateria.reduce((acc, curr) => acc + (curr.duracaoMinutos || (curr as any).tempoEstudoMinutos || 0), 0);
    const mHorasHist = mMinutosHist / 60;
    const mQuestHist = histMateria.reduce((acc, curr) => acc + (curr.questoesResolvidas || (curr as any).questoes || 0), 0);
    const mAcertHist = histMateria.reduce((acc, curr) => acc + (curr.questoesAcertadas || (curr as any).acertos || 0), 0);
    const mErrHist = histMateria.reduce((acc, curr) => acc + (curr.questoesErradas || (curr as any).erros || 0), 0);

    // Redações vinculadas a esta matéria
    const redMateria = listaRedacoes.filter(r => r.materiaId === m.id);
    const redHorasMat = redMateria.reduce((acc, r) => acc + ((r.tempoGastoMinutos || 0) / 60), 0);

    // ACH-F5-01: Evita inflação por resíduo de toFixed(2) acumulado nas aulas quando o histórico contém todas as sessões
    const toleranciaArredondamento = Math.max(0.02, histMateria.length * 0.005);
    const horasBase = (mHorasHist > 0 && horasAulas > mHorasHist && (horasAulas - mHorasHist) <= toleranciaArredondamento)
      ? mHorasHist
      : Math.max(horasAulas, mHorasHist);
    const horasExataMat = horasBase + redHorasMat;
    somaHorasExatasMaterias += horasExataMat;
    const horasFinal = Number(horasExataMat.toFixed(2));

    // Reconciliação base das aulas e histórico
    let baseQuestoes: number;
    let baseAcertos: number;
    let baseErros: number;

    if (mQuestHist >= questoesAulas && mQuestHist > 0) {
      baseQuestoes = mQuestHist;
      baseAcertos = mAcertHist;
      baseErros = mErrHist > 0 ? mErrHist : Math.max(0, baseQuestoes - baseAcertos);
    } else {
      baseQuestoes = questoesAulas;
      baseAcertos = acertosAulas;
      baseErros = errosAulas > 0 ? errosAulas : Math.max(0, baseQuestoes - baseAcertos);
    }

    // Questões de simulados para esta matéria (ACH-08 / ACH-11)
    let simQuestoes = 0;
    let simAcertos = 0;
    let simErros = 0;

    for (const sim of listaSimulados) {
      if (!sim.desempenhoPorMateria || typeof sim.desempenhoPorMateria !== 'object') continue;

      const perfDireto = sim.desempenhoPorMateria[m.id];
      if (perfDireto) {
        const q = Math.max(0, perfDireto.questoes || 0);
        const a = Math.min(q, Math.max(0, (perfDireto as any).questoesAcertadas !== undefined ? (perfDireto as any).questoesAcertadas : (perfDireto.acertos || 0)));
        const e = Math.max(0, q - a);
        simQuestoes += q;
        simAcertos += a;
        simErros += e;
      }

      for (const [key, perfMat] of Object.entries(sim.desempenhoPorMateria)) {
        if (key === m.id || !perfMat) continue;
        if (resolveMateriaId(key) === m.id || (m.sigla && key.toUpperCase() === m.sigla.toUpperCase())) {
          const q = Math.max(0, perfMat.questoes || 0);
          const a = Math.min(q, Math.max(0, (perfMat as any).questoesAcertadas !== undefined ? (perfMat as any).questoesAcertadas : (perfMat.acertos || 0)));
          const e = Math.max(0, q - a);
          simQuestoes += q;
          simAcertos += a;
          simErros += e;
        }
      }
    }

    let questoesFinal = Math.max(0, baseQuestoes + simQuestoes);
    let acertosFinal = Math.min(questoesFinal, Math.max(0, baseAcertos + simAcertos));
    let errosFinal = Math.max(0, questoesFinal - acertosFinal);

    const taxaAcerto = questoesFinal > 0
      ? Math.round((acertosFinal / questoesFinal) * 100)
      : 0;

    const totalAulasMat = m.aulas ? m.aulas.length : 0;
    const percentualConcluido = totalAulasMat > 0
      ? Math.round((concluidasMat / totalAulasMat) * 100)
      : 0;

    const metaPadrao = opcoes.metaPadrao ?? 90;
    const metaAcertos = m.metaAcertos !== undefined
      ? m.metaAcertos
      : (['CEX', 'AFO', 'AUD'].includes(m.sigla) ? 95 : metaPadrao);

    // ACH-F6-02: Contagem canônica de giros/ciclos da matéria: combina giros completos no histórico por aula com status de conclusão
    const girosPorLogs = totalAulasMat > 0
      ? Math.min(...(m.aulas || []).map(aula => histMateria.filter(h => h.aulaId === aula.id).length))
      : 0;
    const girosStatus = (concluidasMat >= totalAulasMat && totalAulasMat > 0) ? 1 : 0;
    const ciclosContagem = ciclosBasePersistidos + Math.max(girosPorLogs, girosStatus);

    return {
      id: m.id,
      nome: m.nome,
      sigla: m.sigla,
      cor: m.cor,
      horas: horasFinal,
      questoes: questoesFinal,
      acertos: acertosFinal,
      erros: errosFinal,
      taxaAcerto,
      aulasQuantidade: totalAulasMat,
      aulasConcluidas: concluidasMat,
      percentualConcluido,
      metaAcertos,
      ciclosContagem
    };
  });

  // 2. Totais Gerais
  const redSemMateriaHoras = listaRedacoes
    .filter(r => !r.materiaId || !materias.some(m => m.id === r.materiaId))
    .reduce((acc, r) => acc + ((r.tempoGastoMinutos || 0) / 60), 0);

  const simHorasTotais = listaSimulados.reduce((acc, s) => acc + ((s.tempoGastoMinutos || 0) / 60), 0);

  const totalHoras = Number((somaHorasExatasMaterias + redSemMateriaHoras + simHorasTotais).toFixed(2));
  const totalQuestoes = Math.max(0, porMateria.reduce((acc, m) => acc + m.questoes, 0));
  const totalAcertos = Math.min(totalQuestoes, Math.max(0, porMateria.reduce((acc, m) => acc + m.acertos, 0)));
  const totalErros = Math.max(0, totalQuestoes - totalAcertos);

  const taxaAcertoGeral = totalQuestoes > 0
    ? Math.round((totalAcertos / totalQuestoes) * 100)
    : 0;

  const percentualEditalGeral = totalAulasGeral > 0
    ? Math.round((aulasConcluidasGeral / totalAulasGeral) * 100)
    : 0;

  // 3. Métricas Periodizadas (Hoje, 7 dias, 30 dias) usando o fuso de Brasília (apenas histórico local)
  const hoje: MetricaPeriodo = { horas: 0, questoes: 0, acertos: 0, erros: 0, taxaAcerto: 0 };
  const ultimos7Dias: MetricaPeriodo = { horas: 0, questoes: 0, acertos: 0, erros: 0, taxaAcerto: 0 };
  const ultimos30Dias: MetricaPeriodo = { horas: 0, questoes: 0, acertos: 0, erros: 0, taxaAcerto: 0 };

  historicoLocal.forEach(log => {
    const dataLogBrasilia = formatarDataBrasilia(log.data);
    const diffDias = calcularDiferencaDiasBrasilia(log.data, hojeStr);
    const logH = (log.duracaoMinutos || (log as any).tempoEstudoMinutos || 0) / 60;
    const qResolv = log.questoesResolvidas || (log as any).questoes || 0;
    const qAcert = log.questoesAcertadas || (log as any).acertos || 0;
    const qErr = log.questoesErradas !== undefined ? log.questoesErradas : ((log as any).erros !== undefined ? (log as any).erros : Math.max(0, qResolv - qAcert));

    // Filtro Hoje
    if (dataLogBrasilia === hojeStr) {
      hoje.horas += logH;
      hoje.questoes += qResolv;
      hoje.acertos += qAcert;
      hoje.erros += qErr;
    }

    // Filtro 7 Dias Civis Exatos (ACH-F5-02: diffDias >= 0 e < 7 => 0..6 = 7 dias)
    if (diffDias >= 0 && diffDias < 7) {
      ultimos7Dias.horas += logH;
      ultimos7Dias.questoes += qResolv;
      ultimos7Dias.acertos += qAcert;
      ultimos7Dias.erros += qErr;
    }

    // ACH-F6-05 & AUD-N24: Rastreia a primeira data civil de conclusão real (log >= 100% ou dataConclusao da aula) sem sobrescrever com logs parciais anteriores
    const matCanonLog = resolveMateriaId(log.materiaId);
    const chaveAula = `${matCanonLog}::${log.aulaId || ''}`;
    if (dataLogBrasilia && log.aulaId) {
      if (log.progressoPercentual !== undefined && log.progressoPercentual >= 100) {
        const prevData = primeiraDataConclusaoMap.get(chaveAula);
        if (!prevData || dataLogBrasilia < prevData) {
          primeiraDataConclusaoMap.set(chaveAula, dataLogBrasilia);
        }
      } else if (aulasConcluidasIds.has(chaveAula)) {
        const prevUlt = ultimaDataLogPorAulaMap.get(chaveAula);
        if (!prevUlt || dataLogBrasilia > prevUlt) {
          ultimaDataLogPorAulaMap.set(chaveAula, dataLogBrasilia);
        }
      }
    }

    // Filtro 30 Dias Civis Exatos (ACH-F5-02: diffDias >= 0 e < 30 => 0..29 = 30 dias)
    if (diffDias >= 0 && diffDias < 30) {
      ultimos30Dias.horas += logH;
      ultimos30Dias.questoes += qResolv;
      ultimos30Dias.acertos += qAcert;
      ultimos30Dias.erros += qErr;
    }
  });

  // Fallback para aulas marcadas manualmente como Concluído sem dataConclusao e sem log >= 100%
  aulasConcluidasIds.forEach(chaveAula => {
    if (!primeiraDataConclusaoMap.has(chaveAula)) {
      const dataFallback = ultimaDataLogPorAulaMap.get(chaveAula);
      if (dataFallback) {
        primeiraDataConclusaoMap.set(chaveAula, dataFallback);
      }
    }
  });

  primeiraDataConclusaoMap.forEach((dataPrimeiraConcl, chaveAula) => {
    const diffConcl = calcularDiferencaDiasBrasilia(dataPrimeiraConcl, hojeStr);
    if (diffConcl >= 0 && diffConcl < 7) {
      aulasConcluidas7dSet.add(chaveAula);
    }
  });

  const aulasConcluidasUltimos7Dias = aulasConcluidas7dSet.size;

  // Integrar Simulados nas métricas periodizadas
  listaSimulados.forEach(sim => {
    if (!sim || !sim.data) return;
    const dataSimBrasilia = formatarDataBrasilia(sim.data);
    const diffDias = calcularDiferencaDiasBrasilia(sim.data, hojeStr);
    const qResolv = Math.max(0, sim.totalQuestoes || 0);
    const qAcert = Math.min(qResolv, Math.max(0, sim.questoesAcertadas || 0));
    const qErr = Math.max(0, qResolv - qAcert);
    const simH = ((sim.tempoGastoMinutos || 0) / 60);

    if (dataSimBrasilia === hojeStr) {
      hoje.horas += simH;
      hoje.questoes += qResolv;
      hoje.acertos += qAcert;
      hoje.erros += qErr;
    }
    if (diffDias >= 0 && diffDias < 7) {
      ultimos7Dias.horas += simH;
      ultimos7Dias.questoes += qResolv;
      ultimos7Dias.acertos += qAcert;
      ultimos7Dias.erros += qErr;
    }
    if (diffDias >= 0 && diffDias < 30) {
      ultimos30Dias.horas += simH;
      ultimos30Dias.questoes += qResolv;
      ultimos30Dias.acertos += qAcert;
      ultimos30Dias.erros += qErr;
    }
  });

  // Integrar Redações nas métricas periodizadas
  listaRedacoes.forEach(red => {
    const dataRed = red?.dataCriacao || (red as any)?.data;
    if (!red || !dataRed) return;
    const dataRedBrasilia = formatarDataBrasilia(dataRed);
    const diffDias = calcularDiferencaDiasBrasilia(dataRed, hojeStr);
    const redH = ((red.tempoGastoMinutos || 0) / 60);

    if (dataRedBrasilia === hojeStr) {
      hoje.horas += redH;
    }
    if (diffDias >= 0 && diffDias < 7) {
      ultimos7Dias.horas += redH;
    }
    if (diffDias >= 0 && diffDias < 30) {
      ultimos30Dias.horas += redH;
    }
  });

  const arredondarPeriodo = (p: MetricaPeriodo) => {
    p.horas = Number(p.horas.toFixed(2));
    p.questoes = Math.max(0, p.questoes);
    p.acertos = Math.min(p.questoes, Math.max(0, p.acertos));
    p.erros = Math.max(0, p.questoes - p.acertos);
    p.taxaAcerto = p.questoes > 0 ? Math.round((p.acertos / p.questoes) * 100) : 0;
  };

  arredondarPeriodo(hoje);
  arredondarPeriodo(ultimos7Dias);
  arredondarPeriodo(ultimos30Dias);

  const aulasRestantes = Math.max(0, totalAulasGeral - aulasConcluidasGeral);

  return {
    geral: {
      totalHoras,
      totalQuestoes,
      totalAcertos,
      totalErros,
      taxaAcertoGeral
    },
    edital: {
      totalAulas: totalAulasGeral,
      aulasConcluidas: aulasConcluidasGeral,
      percentualConcluido: percentualEditalGeral,
      vezesEditalCiclado: ciclosBasePersistidos + (totalAulasGeral > 0 && aulasConcluidasGeral >= totalAulasGeral ? 1 : 0),
      ciclosFechadosBase: ciclosBasePersistidos
    },
    periodizadas: {
      hoje,
      ultimos7Dias,
      ultimos30Dias
    },
    ritmo: {
      aulasConcluidasUltimos7Dias,
      aulasRestantes
    },
    porMateria
  };
}

export interface MetricaAulaReconciliada {
  horasEstudadas: number;
  questoesResolvidas: number;
  questoesAcertadas: number;
  questoesErradas: number;
  taxaAcerto: number;
  sessoesCount: number;
}

/**
 * Reconcilia os contadores de uma Aula individual com os registros do histórico de sessões (SSOT por aulaId).
 * Garante a invariante estrita questoesResolvidas === questoesAcertadas + questoesErradas
 * mesmo quando os logs vierem da nuvem ou os contadores da aula estiverem defasados.
 */
export function obterMetricasReconciliadasAula(
  aula: Aula | null | undefined,
  historico: LogSessao[] = []
): MetricaAulaReconciliada {
  if (!aula) {
    return {
      horasEstudadas: 0,
      questoesResolvidas: 0,
      questoesAcertadas: 0,
      questoesErradas: 0,
      taxaAcerto: 0,
      sessoesCount: 0
    };
  }

  const logsAula = (historico || []).filter(l => isLogTcuLocal(l) && l.aulaId === aula.id);
  const sessoesCount = logsAula.length;

  let horasLogs = 0;
  let acertosLogs = 0;
  let errosLogs = 0;
  let questoesLogs = 0;

  logsAula.forEach(l => {
    horasLogs += Math.max(0, l.duracaoMinutos || 0) / 60;
    const ac = Math.max(0, l.questoesAcertadas || 0);
    const er = Math.max(0, l.questoesErradas || 0);
    const res = Math.max(0, l.questoesResolvidas || 0);
    const qNorm = (ac + er > 0) ? (ac + er) : res;
    const acNorm = Math.min(qNorm, ac);
    const erNorm = Math.max(0, qNorm - acNorm);

    acertosLogs += acNorm;
    errosLogs += erNorm;
    questoesLogs += qNorm;
  });

  const acAula = Math.max(0, aula.questoesAcertadas || 0);
  const erAula = Math.max(0, aula.questoesErradas || 0);
  const resAula = Math.max(0, aula.questoesResolvidas || 0);
  const qAulaNorm = (acAula + erAula > 0) ? (acAula + erAula) : resAula;
  const acAulaNorm = Math.min(qAulaNorm, acAula);
  const erAulaNorm = Math.max(0, qAulaNorm - acAulaNorm);

  const usarLogsQuestoes = questoesLogs >= qAulaNorm && sessoesCount > 0;
  const questoesResolvidas = usarLogsQuestoes ? questoesLogs : qAulaNorm;
  const questoesAcertadas = usarLogsQuestoes ? acertosLogs : acAulaNorm;
  const questoesErradas = usarLogsQuestoes ? errosLogs : erAulaNorm;

  const horasAula = Math.max(0, aula.horasEstudadas || 0);
  const horasEstudadas = Number(Math.max(horasLogs, horasAula).toFixed(2));
  const taxaAcerto = questoesResolvidas > 0 ? Math.round((questoesAcertadas / questoesResolvidas) * 100) : 0;

  return {
    horasEstudadas,
    questoesResolvidas,
    questoesAcertadas,
    questoesErradas,
    taxaAcerto,
    sessoesCount
  };
}

