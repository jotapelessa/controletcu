import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MATERIAS_PADRAO, obterLinhaDoTempoAulas } from '../src/data.ts';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';
import { gerarResumoTendencias14Dias } from '../src/utils/iaPromptUtils.ts';
import { formatarDataBrasilia } from '../src/utils/dateUtils.ts';
import { StatusAula } from '../src/types.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

console.log('🧪 Iniciando Suíte de Auditoria Fase 5 (Stress-Test 31 Dias de Outubro/2026 — 126h/sem e 18h/dia)...');

// Tabela exata de Repartição Matemática do Tempo (126h/sem = 18h/dia = 1.080 min/dia nas 17 disciplinas)
const MINUTOS_DIARIOS_CRONOGRAMA = {
  CEX: 90,
  AFO: 90,
  AUD: 90,
  CON: 77,
  ADM: 77,
  CPB: 77,
  CGE: 77,
  TI:  64,
  ECO: 39,
  POR: 90,
  ING: 39,
  RLM: 51,
  EST: 51,
  CIV: 39,
  CPC: 39,
  PEN: 39,
  PUB: 51
};

const pad2 = (n) => String(n).padStart(2, '0');
const padraoAcertos50 = [35, 36, 37]; // 70%, 72%, 74% -> média 72% (erros: 15, 14, 13 = 26% a 30%)

const mats = JSON.parse(JSON.stringify(MATERIAS_PADRAO));
const historico = [];

for (let dia = 1; dia <= 31; dia++) {
  const dataStr = `2026-10-${pad2(dia)}`;
  mats.forEach((m, mIdx) => {
    const aulaIdx = (dia - 1) % m.aulas.length;
    const aula = m.aulas[aulaIdx];
    const duracaoMinutos = MINUTOS_DIARIOS_CRONOGRAMA[m.sigla];
    const questoesResolvidas = 50;
    const questoesAcertadas = padraoAcertos50[(dia + mIdx) % 3];
    const questoesErradas = questoesResolvidas - questoesAcertadas;

    const log = {
      id: `log_2026_10_${pad2(dia)}_${m.sigla}`,
      data: dataStr,
      materiaId: m.id,
      aulaId: aula.id,
      duracaoMinutos,
      questoesResolvidas,
      questoesAcertadas,
      questoesErradas,
      tipo: 'Questões'
    };
    historico.push(log);

    // Aplica a lógica de App.tsx pós-correção (toFixed(4) + conclusão sincronizada de tópicos)
    aula.horasEstudadas = Number(((aula.horasEstudadas || 0) + (log.duracaoMinutos / 60)).toFixed(4));
    aula.questoesResolvidas = (aula.questoesResolvidas || 0) + log.questoesResolvidas;
    aula.questoesAcertadas = (aula.questoesAcertadas || 0) + log.questoesAcertadas;
    aula.questoesErradas = (aula.questoesErradas || 0) + log.questoesErradas;

    if (aula.questoesResolvidas >= 15 && (aula.questoesAcertadas / aula.questoesResolvidas) >= 0.70) {
      aula.status = StatusAula.Concluido;
      aula.progressoPercentual = 100;
      aula.dataConclusao = aula.dataConclusao || dataStr;
      if (aula.topicos && aula.topicos.length > 0) {
        aula.topicos = aula.topicos.map(t => ({ ...t, concluido: true }));
      }
    }
  });
}

// 1. Validar ACH-F5-01: Precisão exata de 558,00h no mês, 33,07h em TI e 39,78h em CON/ADM/CPB/CGE
const mc31Out = calcularMetricasConsolidadas(mats, historico, { hojeReferenciaStr: '2026-10-31' });
assert.equal(mc31Out.geral.totalHoras, 558, 'Total de horas em Outubro deve ser exatamente 558.00h (sem +0.09h ou +1.65h fantasmas)');
assert.equal(mc31Out.geral.totalQuestoes, 26350, 'Total de questões em Outubro deve ser exatamente 26.350 (31 * 850)');
assert.equal(mc31Out.geral.totalAcertos, 18973, 'Total de acertos deve ser 18.973');
assert.equal(mc31Out.geral.totalErros, 7377, 'Total de erros deve ser 7.377');
assert.equal(mc31Out.geral.taxaAcertoGeral, 72, 'Taxa de acerto geral deve ser 72%');

const statTI = mc31Out.porMateria.find(m => m.sigla === 'TI');
const statCON = mc31Out.porMateria.find(m => m.sigla === 'CON');
assert.equal(statTI.horas, 33.07, 'TI (64m/dia * 31d = 1984m) deve exibir exatamente 33.07h (e não 33.17h)');
assert.equal(statCON.horas, 39.78, 'CON (77m/dia * 31d = 2387m) deve exibir exatamente 39.78h');

const somaAulasCON = Number(mats.find(m => m.sigla === 'CON').aulas.reduce((a, b) => a + b.horasEstudadas, 0).toFixed(2));
assert.equal(somaAulasCON, 39.78, 'Soma das aulas de CON deve preservar 39.78h (e não cair para 39.68h)');

// 2. Validar ACH-F5-02: Janelas móveis exatas de 7 dias (126h / 5.950 Q) e 30 dias (540h / 25.500 Q)
assert.equal(mc31Out.periodizadas.hoje.horas, 18, 'Hoje em 2026-10-31 deve ter 18h');
assert.equal(mc31Out.periodizadas.hoje.questoes, 850, 'Hoje em 2026-10-31 deve ter 850 questões');
assert.equal(mc31Out.periodizadas.ultimos7Dias.horas, 126, 'Últimos 7 dias devem somar exatos 7 dias (126h da meta semanal, e não 144h de 8 dias)');
assert.equal(mc31Out.periodizadas.ultimos7Dias.questoes, 5950, 'Últimos 7 dias devem somar exatas 5.950 questões (7 * 850)');
assert.equal(mc31Out.periodizadas.ultimos30Dias.horas, 540, 'Últimos 30 dias devem somar exatos 30 dias (540h = 30 * 18h, e não 558h de 31 dias)');
assert.equal(mc31Out.periodizadas.ultimos30Dias.questoes, 25500, 'Últimos 30 dias devem somar exatas 25.500 questões (30 * 850)');

const mc07Nov = calcularMetricasConsolidadas(mats, historico, { hojeReferenciaStr: '2026-11-07' });
assert.equal(mc07Nov.periodizadas.ultimos7Dias.horas, 0, 'Em 07/11/2026 (7 dias após 31/10), últimos 7 dias (01/11 a 07/11) deve ser 0h');

const tend31Out = gerarResumoTendencias14Dias(mats, historico, '2026-10-31');
assert.equal(Math.round(tend31Out.semanaRecente.horas), 126, 'Semana recente do IA Coach deve ter 126h (7 dias)');
assert.equal(Math.round(tend31Out.semanaAnterior.horas), 126, 'Semana anterior do IA Coach deve ter 126h (7 dias)');
assert.equal(tend31Out.semanaRecente.questoes, 5950, 'Semana recente do IA Coach deve ter 5.950 questões');
assert.equal(tend31Out.semanaAnterior.questoes, 5950, 'Semana anterior do IA Coach deve ter 5.950 questões');

// 3. Validar ACH-F5-03 & ACH-F5-10: Paridade de 100% de aulas concluídas (263 vs 263) entre Painel e Ciclo/Cronograma
let concluidasLinhaDoTempo = 0;
mats.forEach(m => {
  const lt = obterLinhaDoTempoAulas(m, historico);
  concluidasLinhaDoTempo += lt.totalConcluidas;
});
assert.equal(mc31Out.edital.aulasConcluidas, 280, 'Painel deve contabilizar 280 aulas concluídas');
assert.equal(concluidasLinhaDoTempo, 280, 'Ciclo e Cronograma (obterLinhaDoTempoAulas) devem contabilizar exatamente as mesmas 280 aulas concluídas');

// Validar que aula com tópicos parcialmente concluídos (ex.: 2 de 4 tópicos) permanece Em Andamento em ambos
const matTesteParcial = JSON.parse(JSON.stringify(MATERIAS_PADRAO[0]));
matTesteParcial.aulas[0].status = StatusAula.Concluido;
matTesteParcial.aulas[0].topicos = [
  { id: 't1', titulo: 'T1', concluido: true, paginaInicio: 1, paginaFim: 10, tags: [] },
  { id: 't2', titulo: 'T2', concluido: false, paginaInicio: 11, paginaFim: 20, tags: [] }
];
const ltParcial = obterLinhaDoTempoAulas(matTesteParcial, []);
const mcParcial = calcularMetricasConsolidadas([matTesteParcial], []);
assert.equal(ltParcial.totalConcluidas, 0, 'Aula com tópicos parciais pendentes não deve constar como concluída na linha do tempo');
assert.equal(mcParcial.edital.aulasConcluidas, 0, 'Aula com tópicos parciais pendentes não deve constar como concluída no motor SSOT');

// 4. Validar ACH-F5-07: Velocidade real (aulasConcluidasUltimos7Dias > 0)
assert.ok(mc31Out.ritmo.aulasConcluidasUltimos7Dias > 0, 'Velocidade real de aulas concluídas nos últimos 7 dias deve ser > 0');

// 5. Validar código-fonte para ACH-F5-04, ACH-F5-05, ACH-F5-06, ACH-F5-08, ACH-F5-09, ACH-F5-11
const appSrc = readFileSync(resolve(rootDir, 'src/App.tsx'), 'utf-8');
assert.ok(appSrc.includes('const itensAula = itensMateria.filter(b => b.log.aulaId === a.id);'), 'App.tsx deve usar .filter() + .reduce() em handleAdicionarLogsBatch (ACH-F5-06)');

const estSrc = readFileSync(resolve(rootDir, 'src/components/EstatisticasDesempenho.tsx'), 'utf-8');
assert.ok(!estSrc.includes('taxa < 70 || err >= 3'), 'EstatisticasDesempenho.tsx não deve usar err >= 3 no Radar de Pontos Fracos (ACH-F5-04)');
assert.ok(estSrc.includes('if (res >= 4 && taxa < 70)'), 'EstatisticasDesempenho.tsx deve filtrar pontos fracos estritamente por taxa < 70 (ACH-F5-04)');
assert.ok(estSrc.includes('reconciliarQuestoesAula'), 'EstatisticasDesempenho.tsx deve reconciliar questões por aula com o histórico (ACH-F5-08)');

const dashSrc = readFileSync(resolve(rootDir, 'src/components/DashboardStats.tsx'), 'utf-8');
assert.ok(dashSrc.includes('const dataCivil = formatarDataBrasilia(log.data);'), 'DashboardStats.tsx deve agrupar semanas usando formatarDataBrasilia (ACH-F5-05)');
assert.ok(dashSrc.includes('m.ciclosContagem === 0 && m.horas === 0 && m.questoes === 0'), 'DashboardStats.tsx não deve acusar disciplinas estudadas como sem ciclo (ACH-F5-09)');

const planSrc = readFileSync(resolve(rootDir, 'src/components/PlanejamentoSemanal.tsx'), 'utf-8');
assert.ok(planSrc.includes('return Math.round(mc.minutosDiarios);'), 'PlanejamentoSemanal.tsx deve sincronizar Card 4 com mc.minutosDiarios do Card 3 (ACH-F5-11)');

console.log('✅ Suíte de Auditoria Fase 5 (Outubro 31 Dias — 126h/sem) concluída com 100% de aprovação!');
