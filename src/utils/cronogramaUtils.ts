/**
 * Utilitários para o Cronograma e Planejamento Semanal de Estudos do TCU Auditor.
 * Fonte única para resolução de fuso horário de Brasília (Segunda a Domingo),
 * cálculo de horas cumpridas na semana corrente e meta de carga horária.
 */

import { LogSessao, Materia, Simulado, RedacaoCorrigida } from '../types.ts';
import { getHojeBrasiliaStr, formatarDataBrasilia } from './dateUtils.ts';
import { casarMateriaLog, isLogTcuLocal } from './historicoMerger.ts';

/**
 * Retorna o índice do dia de hoje no fuso de Brasília:
 * 0 = Segunda-feira, 1 = Terça-feira, ..., 6 = Domingo
 */
export function obterIndiceDiaHojeBrasilia(hojeRefStr?: string): number {
  const hojeStr = hojeRefStr || getHojeBrasiliaStr();
  const [ano, mes, dia] = hojeStr.split('-').map(Number);
  const data = new Date(ano, mes - 1, dia);
  const jsDay = data.getDay(); // 0 = Domingo, 1 = Segunda, ...
  return (jsDay + 6) % 7;
}

/**
 * Retorna a meta de horas semanal configurada, com fallback seguro para 30h.
 * Corrige ACH-11 e ACH-F6-03 (suporta cargaHorariaSemanal, horasMetaSemanal, tipoMeta === 'diaria' e soma de tempoPorDia).
 */
export function obterMetaSemanalHoras(planejamentoSemanal?: any): number {
  if (!planejamentoSemanal || typeof planejamentoSemanal !== 'object') {
    return 30;
  }
  if (planejamentoSemanal.tipoMeta === 'diaria' && Number(planejamentoSemanal.metaHorasDiaria) > 0) {
    const diasCount = Array.isArray(planejamentoSemanal.diasAtivos) && planejamentoSemanal.diasAtivos.length > 0
      ? (planejamentoSemanal.diasAtivos.filter((d: any) => (typeof d === 'number' ? Number.isFinite(d) : Boolean(d))).length || 7)
      : 7;
    return Number((Number(planejamentoSemanal.metaHorasDiaria) * diasCount).toFixed(2));
  }
  const meta = planejamentoSemanal.cargaHorariaSemanal ?? planejamentoSemanal.horasMetaSemanal;
  const num = Number(meta);
  if (Number.isFinite(num) && num > 0) {
    return num;
  }
  if (planejamentoSemanal.tempoPorDia && typeof planejamentoSemanal.tempoPorDia === 'object') {
    const somaMin = Object.values(planejamentoSemanal.tempoPorDia).reduce<number>(
      (acc, v) => acc + (Number(v) || 0),
      0
    );
    if (somaMin > 0) {
      return Number((somaMin / 60).toFixed(2));
    }
  }
  return 30;
}

/**
 * Retorna a meta de horas diária configurada (ACH-F6-07), com fallback seguro baseado na meta semanal / dias ativos.
 */
export function obterMetaDiariaHoras(planejamentoSemanal?: any): number {
  const metaSemanal = obterMetaSemanalHoras(planejamentoSemanal);
  if (planejamentoSemanal && typeof planejamentoSemanal === 'object') {
    if (planejamentoSemanal.tipoMeta === 'diaria' && Number(planejamentoSemanal.metaHorasDiaria) > 0) {
      return Number(planejamentoSemanal.metaHorasDiaria);
    }
    const diasCount = Array.isArray(planejamentoSemanal.diasAtivos) && planejamentoSemanal.diasAtivos.length > 0
      ? (planejamentoSemanal.diasAtivos.filter((d: any) => (typeof d === 'number' ? Number.isFinite(d) : Boolean(d))).length || 7)
      : 7;
    return Number((metaSemanal / diasCount).toFixed(2));
  }
  return Number((metaSemanal / 7).toFixed(2));
}

export interface ResumoSemanaAtual {
  horasRealizadas: number;
  questoesResolvidas: number;
  acertos: number;
  erros: number;
  taxaAcerto: number;
  inicioSemanaStr: string;
  fimSemanaStr: string;
}

/**
 * Retorna a data (Date) de início da semana corrente (Segunda-feira) no fuso de Brasília.
 */
export function obterInicioSemanaBrasilia(hojeRefStr?: string): Date {
  const hojeStr = hojeRefStr || getHojeBrasiliaStr();
  const [ano, mes, dia] = hojeStr.split('-').map(Number);
  const dataHoje = new Date(ano, mes - 1, dia);
  const indiceHoje = (dataHoje.getDay() + 6) % 7; // 0 = Seg, ..., 6 = Dom
  const dataInicio = new Date(dataHoje);
  dataInicio.setDate(dataHoje.getDate() - indiceHoje);
  dataInicio.setHours(0, 0, 0, 0);
  return dataInicio;
}

/**
 * Calcula a carga horária e questões realizadas na semana corrente (Segunda-feira a Domingo),
 * estritamente no fuso de Brasília.
 * Integra sessões de estudo, simulados e redações discursivas (ACH-32).
 */
export function calcularHorasSemanaAtual(
  historico: LogSessao[] = [],
  hojeRefStrOuSimulados?: string | Simulado[],
  simuladosOuRedacoes?: Simulado[] | RedacaoCorrigida[],
  redacoesOpt?: RedacaoCorrigida[]
): ResumoSemanaAtual {
  let hojeRefStr: string | undefined = undefined;
  let simulados: Simulado[] = [];
  let redacoes: RedacaoCorrigida[] = [];

  if (typeof hojeRefStrOuSimulados === 'string') {
    hojeRefStr = hojeRefStrOuSimulados;
    simulados = Array.isArray(simuladosOuRedacoes) ? (simuladosOuRedacoes as Simulado[]) : [];
    redacoes = Array.isArray(redacoesOpt) ? redacoesOpt : [];
  } else if (Array.isArray(hojeRefStrOuSimulados)) {
    simulados = hojeRefStrOuSimulados;
    redacoes = Array.isArray(simuladosOuRedacoes) ? (simuladosOuRedacoes as RedacaoCorrigida[]) : [];
  } else {
    simulados = Array.isArray(simuladosOuRedacoes) ? (simuladosOuRedacoes as Simulado[]) : [];
    redacoes = Array.isArray(redacoesOpt) ? redacoesOpt : [];
  }

  const dataInicio = obterInicioSemanaBrasilia(hojeRefStr);

  // Domingo da semana atual
  const dataFim = new Date(dataInicio);
  dataFim.setDate(dataInicio.getDate() + 6);

  const formatISO = (d: Date): string => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const inicioSemanaStr = formatISO(dataInicio);
  const fimSemanaStr = formatISO(dataFim);

  let minutosTotais = 0;
  let questoes = 0;
  let acertos = 0;
  let erros = 0;

  for (const log of (historico || []).filter(isLogTcuLocal)) {
    if (!log || !log.data) continue;
    const dataLog = formatarDataBrasilia(log.data);
    if (dataLog >= inicioSemanaStr && dataLog <= fimSemanaStr) {
      minutosTotais += (log.duracaoMinutos || (log as any).tempoEstudoMinutos || 0);
      questoes += (log.questoesResolvidas || (log as any).questoes || 0);
      acertos += (log.questoesAcertadas || (log as any).acertos || 0);
      erros += (log.questoesErradas || (log as any).erros || 0);
    }
  }

  // ACH-32: Incluir simulados realizados na semana corrente
  for (const sim of simulados || []) {
    if (!sim || !sim.data || sim.realizado === false) continue;
    const dataSim = formatarDataBrasilia(sim.data);
    if (dataSim >= inicioSemanaStr && dataSim <= fimSemanaStr) {
      minutosTotais += (sim.tempoGastoMinutos || 0);
      const q = sim.totalQuestoes || ((sim.questoesAcertadas || 0) + (sim.questoesErradas || 0));
      const a = sim.questoesAcertadas || 0;
      const e = sim.questoesErradas !== undefined ? sim.questoesErradas : Math.max(0, q - a);
      questoes += q;
      acertos += a;
      erros += e;
    }
  }

  // ACH-32: Incluir redações discursivas realizadas na semana corrente
  for (const red of redacoes || []) {
    if (!red) continue;
    const dataRedRaw = red.dataCriacao || (red as any).data;
    if (!dataRedRaw) continue;
    const dataRed = formatarDataBrasilia(dataRedRaw);
    if (dataRed >= inicioSemanaStr && dataRed <= fimSemanaStr) {
      minutosTotais += (red.tempoGastoMinutos || 0);
    }
  }

  const horasRealizadas = Number((minutosTotais / 60).toFixed(2));
  if (acertos + erros !== questoes) {
    erros = Math.max(0, questoes - acertos);
  }
  const taxaAcerto = questoes > 0 ? Math.round((acertos / questoes) * 100) : 0;

  return {
    horasRealizadas,
    questoesResolvidas: questoes,
    acertos,
    erros,
    taxaAcerto,
    inicioSemanaStr,
    fimSemanaStr
  };
}

export interface ComparativoSemanalMateria {
  materiaId: string;
  sigla: string;
  nome: string;
  cor: string;
  minutosPlanejados: number;
  horasPlanejadas: number;
  minutosRealizados: number;
  horasRealizadas: number;
  diferencaMinutos: number;
  percentualCumprido: number;
  questoesResolvidas: number;
  questoesAcertadas: number;
}

export interface ComparativoSemanalResultado {
  inicioSemanaStr: string;
  fimSemanaStr: string;
  totalMinutosPlanejados: number;
  totalMinutosRealizados: number;
  itens: ComparativoSemanalMateria[];
}

/**
 * Calcula o comparativo Planejado × Realizado na semana corrente (Segunda a Domingo, fuso Brasília)
 * por matéria, usando casarMateriaLog e isLogTcuLocal (AUD-07).
 */
export function calcularComparativoSemanalPorMateria(
  materias: Materia[] = [],
  minutosPlanejadosPorMateria: Record<string, number> = {},
  historico: LogSessao[] = [],
  hojeRefStr?: string,
  redacoes: RedacaoCorrigida[] = []
): ComparativoSemanalResultado {
  const dataInicio = obterInicioSemanaBrasilia(hojeRefStr);
  const dataFim = new Date(dataInicio);
  dataFim.setDate(dataInicio.getDate() + 6);

  const formatISO = (d: Date): string => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const inicioSemanaStr = formatISO(dataInicio);
  const fimSemanaStr = formatISO(dataFim);

  const realizadosPorMateria: Record<string, { minutos: number; questoes: number; acertos: number }> = {};
  for (const m of materias) {
    realizadosPorMateria[m.id] = { minutos: 0, questoes: 0, acertos: 0 };
  }

  for (const log of (historico || []).filter(isLogTcuLocal)) {
    if (!log || !log.data) continue;
    const dataLog = formatarDataBrasilia(log.data);
    if (dataLog < inicioSemanaStr || dataLog > fimSemanaStr) continue;

    const mat = materias.find(m => casarMateriaLog(m, log.materiaId));
    if (!mat) continue;

    const mins = Math.max(0, Number(log.duracaoMinutos || (log as any).tempoEstudoMinutos || 0));
    const q = Math.max(0, Number(log.questoesResolvidas || (log as any).questoes || 0));
    const a = Math.min(q, Math.max(0, Number(log.questoesAcertadas || (log as any).acertos || 0)));

    realizadosPorMateria[mat.id].minutos += mins;
    realizadosPorMateria[mat.id].questoes += q;
    realizadosPorMateria[mat.id].acertos += a;
  }

  for (const red of redacoes || []) {
    if (!red || !red.materiaId) continue;
    const dataRedRaw = red.dataCriacao || (red as any).data;
    if (!dataRedRaw) continue;
    const dataRed = formatarDataBrasilia(dataRedRaw);
    if (dataRed < inicioSemanaStr || dataRed > fimSemanaStr) continue;

    const mat = materias.find(m => casarMateriaLog(m, red.materiaId));
    if (!mat) continue;
    realizadosPorMateria[mat.id].minutos += Math.max(0, Number(red.tempoGastoMinutos || 0));
  }

  const itens: ComparativoSemanalMateria[] = [];
  let totalMinutosPlanejados = 0;
  let totalMinutosRealizados = 0;

  for (const m of materias) {
    const minsPlan = Math.max(0, Number(minutosPlanejadosPorMateria[m.id] || 0));
    const real = realizadosPorMateria[m.id] || { minutos: 0, questoes: 0, acertos: 0 };
    if (minsPlan === 0 && real.minutos === 0 && real.questoes === 0) continue;

    totalMinutosPlanejados += minsPlan;
    totalMinutosRealizados += real.minutos;

    const percentualCumprido = minsPlan > 0
      ? Math.round((real.minutos / minsPlan) * 100)
      : (real.minutos > 0 ? 100 : 0);

    itens.push({
      materiaId: m.id,
      sigla: m.sigla,
      nome: m.nome,
      cor: m.cor,
      minutosPlanejados: minsPlan,
      horasPlanejadas: Number((minsPlan / 60).toFixed(2)),
      minutosRealizados: real.minutos,
      horasRealizadas: Number((real.minutos / 60).toFixed(2)),
      diferencaMinutos: real.minutos - minsPlan,
      percentualCumprido,
      questoesResolvidas: real.questoes,
      questoesAcertadas: real.acertos
    });
  }

  return {
    inicioSemanaStr,
    fimSemanaStr,
    totalMinutosPlanejados,
    totalMinutosRealizados,
    itens
  };
}

