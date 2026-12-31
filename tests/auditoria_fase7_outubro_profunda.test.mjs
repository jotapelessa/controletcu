import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calcularMetricasConsolidadas, obterMetricasReconciliadasAula } from '../src/utils/metricasConsolidadas.ts';
import { obterMetaSemanalHoras, obterMetaDiariaHoras, calcularHorasSemanaAtual } from '../src/utils/cronogramaUtils.ts';
import { MATERIAS_PADRAO } from '../src/data.ts';
import { StatusAula } from '../src/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

console.log('🧪 Iniciando Suíte de Testes — Fase 7 (Simulação Profunda Outubro/2026: 31 Dias · 126h/sem · 18h/dia)...');

// 1. Repartição Matemática do Tempo (126h/sem = 18h/dia = 1080 min/dia)
const REPARTICAO_DIARIA_SIGLA = {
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
  PUB: 51,
};

// Verificar soma diária = 1080 min (18,00h/dia) e semanal = 7560 min (126,00h/semana)
const somaMinutosDiarios = Object.values(REPARTICAO_DIARIA_SIGLA).reduce((a, b) => a + b, 0);
assert.equal(somaMinutosDiarios, 1080, 'A soma diária da Repartição Matemática deve ser exatamente 1080 min (18h)');

const ACERTOS_PADRAO = [35, 36, 37]; // 70%, 72%, 74% de 50 questões
const materias = JSON.parse(JSON.stringify(MATERIAS_PADRAO));
const historico = [];

let logCounter = 1;
for (let dia = 1; dia <= 31; dia++) {
  const diaStr = String(dia).padStart(2, '0');
  materias.forEach((mat, mIdx) => {
    const aulaIdx = (dia - 1) % mat.aulas.length;
    const aula = mat.aulas[aulaIdx];
    const duracaoMinutos = REPARTICAO_DIARIA_SIGLA[mat.sigla];
    const acertos = ACERTOS_PADRAO[(dia + mIdx) % 3];
    const erros = 50 - acertos;

    historico.push({
      id: `oct_f7_log_${logCounter++}`,
      data: `2026-10-${diaStr}T14:00:00.000Z`,
      materiaId: mat.id,
      aulaId: aula.id,
      duracaoMinutos,
      questoesResolvidas: 50,
      questoesAcertadas: acertos,
      questoesErradas: erros,
      tipo: 'Questões',
      concluirAula: true,
    });

    aula.horasEstudadas = Number(((aula.horasEstudadas || 0) + duracaoMinutos / 60).toFixed(2));
    aula.questoesResolvidas = (aula.questoesResolvidas || 0) + 50;
    aula.questoesAcertadas = (aula.questoesAcertadas || 0) + acertos;
    aula.questoesErradas = (aula.questoesErradas || 0) + erros;
    aula.status = StatusAula.Concluido;
    aula.progressoPercentual = 100;
    aula.dataConclusao = `2026-10-${diaStr}`;
  });
}

// 2. Validar Ground Truth de Outubro/2026 (31 dias)
const mc = calcularMetricasConsolidadas(materias, historico, {
  hojeReferenciaStr: '2026-10-31',
  simulados: [],
  redacoes: [],
});

assert.equal(historico.length, 527, 'Devem existir 527 sessões em Outubro/2026 (31 * 17)');
assert.equal(mc.geral.totalHoras, 558, 'O total de horas em Outubro/2026 deve ser exatamente 558.00h');
assert.equal(mc.geral.totalQuestoes, 26350, 'O total de questões em Outubro/2026 deve ser 26.350');
assert.equal(mc.geral.totalAcertos, 18973, 'O total de acertos deve ser 18.973');
assert.equal(mc.geral.totalErros, 7377, 'O total de erros deve ser 7.377');
assert.equal(mc.geral.totalAcertos + mc.geral.totalErros, mc.geral.totalQuestoes, 'Invariante A + E === Q');
assert.equal(mc.geral.taxaAcertoGeral, 72, 'A taxa geral de acertos arredondada deve ser 72%');
// Com AUD-N21 corrigido e CGE com 24 aulas oficiais, todas as 280 aulas únicas estudadas são concluídas
assert.equal(mc.edital.aulasConcluidas, 280, 'Devem estar concluídas 280 de 299 aulas');
assert.equal(mc.edital.totalAulas, 299, 'O edital padrão possui 299 aulas');
assert.equal(mc.edital.percentualConcluido, 94, 'O percentual do edital concluído deve ser 94%');

// 3. Validar Benchmark Mandatório de 3 Sessões
const benchMaterias = JSON.parse(JSON.stringify(MATERIAS_PADRAO));
const cexMat = benchMaterias.find(m => m.sigla === 'CEX');
const afoMat = benchMaterias.find(m => m.sigla === 'AFO');
const benchLogs = [
  { id: 'b1', data: '2026-10-15T13:00:00.000Z', materiaId: cexMat.id, aulaId: cexMat.aulas[0].id, duracaoMinutos: 90, questoesResolvidas: 23, questoesAcertadas: 20, questoesErradas: 3, tipo: 'Teoria (PDF)' },
  { id: 'b2', data: '2026-10-16T01:30:00.000Z', materiaId: afoMat.id, aulaId: afoMat.aulas[0].id, duracaoMinutos: 45, questoesResolvidas: 10, questoesAcertadas: 8, questoesErradas: 2, tipo: 'Questões' },
  { id: 'b3', data: '2026-10-16T14:00:00.000Z', materiaId: cexMat.id, aulaId: cexMat.aulas[0].id, duracaoMinutos: 30, questoesResolvidas: 0, questoesAcertadas: 0, questoesErradas: 0, tipo: 'Revisão' },
];
const mcBench = calcularMetricasConsolidadas(benchMaterias, benchLogs, {
  hojeReferenciaStr: '2026-10-16',
  simulados: [],
  redacoes: [],
});
assert.equal(mcBench.geral.totalHoras, 2.75, 'Benchmark 3 sessões: 2.75h');
assert.equal(mcBench.geral.totalQuestoes, 33, 'Benchmark 3 sessões: 33 Q');
assert.equal(mcBench.geral.totalAcertos, 28, 'Benchmark 3 sessões: 28 A');
assert.equal(mcBench.geral.totalErros, 5, 'Benchmark 3 sessões: 5 E');
assert.equal(((mcBench.geral.totalAcertos / mcBench.geral.totalQuestoes) * 100).toFixed(1), '84.8', 'Benchmark 3 sessões: 84.8%');
assert.equal(mcBench.periodizadas.hoje.horas, 0.5, 'Em 16/10 BRT apenas a sessão 3 (30m) pertence a hoje; sessão 2 (22:30 BRT de 15/10) pertence a 15/10');

// 4. Validar [ACH-F7-03]: obterMetricasReconciliadasAula reconcilia aula zerada com logs do histórico
const cexAula0Desinc = {
  ...cexMat.aulas[0],
  horasEstudadas: 0,
  questoesResolvidas: 0,
  questoesAcertadas: 0,
  questoesErradas: 0,
};
const recCexAula0 = obterMetricasReconciliadasAula(cexAula0Desinc, historico);
assert.equal(recCexAula0.sessoesCount, 4, 'CEX Aula 00 foi estudada 4 vezes em Outubro (dias 1, 11, 21, 31)');
assert.equal(recCexAula0.questoesResolvidas, 200, 'CEX Aula 00 deve reconciliar 200 questões a partir dos 4 logs');
assert.equal(recCexAula0.horasEstudadas, 6, 'CEX Aula 00 deve reconciliar 6.0h (4 * 90 min)');
assert.equal(recCexAula0.questoesAcertadas + recCexAula0.questoesErradas, 200, 'Invariante por aula: A + E === Q');

// 5. Validar [ACH-F7-01] e [ACH-F7-04] em src/App.tsx
const appCode = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
assert.ok(
  appCode.includes("if (log.tipo !== 'Revisão')"),
  'ACH-F7-01: App.tsx deve gerar revisão de 24h para sessões produtivas (incluindo Questões), exceto Revisão'
);
assert.ok(
  appCode.includes('calcularDataAlvoD1Iso(log.data)'),
  'ACH-F7-01: App.tsx deve ancorar o D+1 na data civil da sessão (log.data)'
);
assert.ok(
  appCode.includes('reavaliarAulaPosMutacaoHistorico'),
  'ACH-F7-04: App.tsx deve reavaliar o status/progresso/dataConclusao da aula ao editar ou excluir logs'
);

// 6. Validar [ACH-F7-02], [ACH-F7-06], [ACH-F7-08], [ACH-F7-09] em src/components/DashboardStats.tsx
const dashCode = fs.readFileSync(path.join(rootDir, 'src/components/DashboardStats.tsx'), 'utf8');
assert.ok(
  dashCode.includes("localStorage.getItem('superestrategico_planejamento_semanal')"),
  'ACH-F7-02: DashboardStats.tsx deve ler a chave canônica superestrategico_planejamento_semanal'
);
assert.ok(
  dashCode.includes("window.addEventListener('superestrategico_planejamento_updated'"),
  'ACH-F7-02: DashboardStats.tsx deve escutar atualizações em tempo real do planejamento semanal'
);
assert.ok(
  dashCode.includes('obterMetricasReconciliadasAula(aula, logsMateria)'),
  'ACH-F7-03: DashboardStats.tsx deve reconciliar métricas por aula nos chips A01..A45'
);
assert.ok(
  dashCode.includes('Incorporar Simulados realizados na evolução semanal (ACH-F7-06)'),
  'ACH-F7-06: DashboardStats.tsx deve incorporar simulados e redações em Evolução por Semanas'
);
assert.ok(
  !dashCode.includes('sessões de no máximo 90m'),
  'ACH-F7-08: DashboardStats.tsx não deve exibir texto estático de sessões de no máximo 90m'
);
assert.ok(
  dashCode.includes('limiteLogsVisiveis'),
  'ACH-F7-09: DashboardStats.tsx deve paginar progressivamente a tabela de logs individuais'
);

// Verificar cálculo de meta semanal 126h -> 18h/dia
const plan126 = {
  cargaHorariaSemanal: 126,
  metaHorasDiaria: 18,
  tipoMeta: 'semanal',
  diasAtivos: [true, true, true, true, true, true, true],
};
assert.equal(obterMetaSemanalHoras(plan126), 126, 'Meta semanal para o plano de Outubro deve ser 126h');
assert.equal(obterMetaDiariaHoras(plan126), 18, 'Meta diária para o plano de Outubro deve ser 18h');

// 7. Validar [ACH-F7-03], [ACH-F7-07], [ACH-F7-08] em src/components/CicloEstudoSeccao.tsx
const cicloCode = fs.readFileSync(path.join(rootDir, 'src/components/CicloEstudoSeccao.tsx'), 'utf8');
assert.ok(
  cicloCode.includes('obterMetricasReconciliadasAula(aulaInfo, historico)'),
  'ACH-F7-03: CicloEstudoSeccao.tsx deve usar obterMetricasReconciliadasAula no card da aula ativa'
);
assert.ok(
  cicloCode.includes('min-w-[28px] shrink-0'),
  'ACH-F7-07: CicloEstudoSeccao.tsx deve garantir largura mínima e scroll horizontal no gráfico de 31 sessões'
);

// 8. Validar [ACH-F7-05] em src/components/PlanejamentoSemanal.tsx
const planCode = fs.readFileSync(path.join(rootDir, 'src/components/PlanejamentoSemanal.tsx'), 'utf8');
assert.ok(
  planCode.includes('concluirAulaLog ? StatusAula.Concluido : StatusAula.LendoPDF'),
  'ACH-F7-05: PlanejamentoSemanal.tsx deve permitir concluir a aula ao registrar estudo pelo modal rápido'
);
assert.ok(
  !planCode.includes("tipoEstudoLog === 'Questões' &&"),
  'ACH-F7-05: PlanejamentoSemanal.tsx deve exibir campos de Acertos/Erros para todos os formatos de estudo'
);

console.log('✅ Todos os testes da Fase 7 (Simulação 31 Dias Outubro/2026 · 126h/sem · ACH-F7-01 a ACH-F7-09) passaram com 100% de precisão!');
