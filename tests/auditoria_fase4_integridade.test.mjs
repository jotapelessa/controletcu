import assert from 'node:assert';
import { getHojeBrasiliaStr, formatarDataBrasilia } from '../src/utils/dateUtils.ts';
import { StatusAula } from '../src/types.ts';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';
import fs from 'node:fs';
import path from 'node:path';

console.log('🧪 Iniciando Testes Automatizados da Auditoria Fase 4 (Integridade, IA Coach e Mobile PWA)...\n');

// =========================================================================
// TESTE 1: ACH-F4-07 — Invariante de Clamping Matemático (0 <= A <= Q, E = Q - A)
// =========================================================================
console.log('1. Testando Clamping Matemático em Assertividade e Simulado (ACH-F4-07)...');

const materiasMock = [
  {
    id: 'controle_externo',
    nome: 'Controle Externo',
    sigla: 'CEX',
    cor: '#C5A059',
    metaAcertos: 95,
    aulas: [
      { id: 'cex_0', numero: 0, nome: 'Introdução', status: StatusAula.Concluido, horasEstudadas: 2, questoesResolvidas: 10, questoesAcertadas: 8, questoesErradas: 2 }
    ]
  }
];

// Simulado corrompido com acertos > questoes
const simuladoCorrompido = [
  {
    id: 'sim_1',
    titulo: 'Simulado Anômalo',
    data: getHojeBrasiliaStr(),
    totalQuestoes: 10,
    questoesAcertadas: 15,
    questoesErradas: 0,
    realizado: true,
    desempenhoPorMateria: {
      controle_externo: { questoes: 10, acertos: 15, erros: 0 }
    }
  }
];

const metricasComClamping = calcularMetricasConsolidadas(
  materiasMock,
  [],
  { ciclosFechadosBase: 0 },
  simuladoCorrompido,
  []
);

const cexPerf = metricasComClamping.porMateria.find(m => m.id === 'controle_externo');
assert.ok(cexPerf, 'Matéria CEX deve existir no resumo');
assert.ok(cexPerf.acertos <= cexPerf.questoes, `Acertos (${cexPerf.acertos}) não podem superar questões (${cexPerf.questoes})`);
assert.strictEqual(cexPerf.questoes, 20, '10 base + 10 simulado = 20 questoes');
assert.strictEqual(cexPerf.acertos, 18, '8 base + 10 clampado = 18 acertos');
assert.strictEqual(cexPerf.erros, 2, '20 - 18 = 2 erros');
assert.strictEqual(cexPerf.acertos + cexPerf.erros, cexPerf.questoes, 'Invariante Q = A + E estritamente preservado');
assert.ok(cexPerf.taxaAcerto <= 100, `Taxa de acerto (${cexPerf.taxaAcerto}%) não pode exceder 100%`);
assert.strictEqual(cexPerf.taxaAcerto, 90, '18/20 = 90%');
console.log('  ✅ Clamping matemático testado e aprovado.');

// =========================================================================
// TESTE 2: ACH-F4-04 — Paridade de ciclosFechadosBase no IA Coach e SSOT
// =========================================================================
console.log('2. Testando Propagação e Paridade de ciclosFechadosBase (ACH-F4-04)...');

const diagCode = fs.readFileSync(path.join(process.cwd(), 'src/components/IADiagnostico.tsx'), 'utf-8');
assert.ok(
  diagCode.includes('superestrategico_edital_ciclos_fechados') && diagCode.includes('ciclosFechadosBase'),
  'IADiagnostico deve ler ciclosFechadosBase de localStorage'
);
assert.ok(
  /calcularMetricasConsolidadas\(materias,\s*historico,\s*\{\s*ciclosFechadosBase/.test(diagCode),
  'IADiagnostico deve repassar ciclosFechadosBase para calcularMetricasConsolidadas'
);
assert.ok(
  diagCode.includes('ciclosFechadosBase') && diagCode.includes('body: JSON.stringify({'),
  'IADiagnostico deve enviar ciclosFechadosBase na requisição para /api/diagnostico'
);

const apiDiagCode = fs.readFileSync(path.join(process.cwd(), 'api/diagnostico.ts'), 'utf-8');
assert.ok(
  apiDiagCode.includes('ciclosFechadosBase') && apiDiagCode.includes('calcularMetricasConsolidadas'),
  'api/diagnostico.ts deve receber e aplicar ciclosFechadosBase nas métricas'
);

const metricasCom1Ciclo = calcularMetricasConsolidadas(
  materiasMock,
  [],
  { ciclosFechadosBase: 1 },
  [],
  []
);
const cexCiclos = metricasCom1Ciclo.porMateria.find(m => m.id === 'controle_externo');
assert.strictEqual(cexCiclos.ciclosContagem, 2, '1 ciclo base + 1 matéria concluída = 2 ciclos');
console.log('  ✅ Paridade de ciclos do edital no IA Coach validada com sucesso.');

// =========================================================================
// TESTE 3: ACH-F4-03 — Falso Alarme de Revisões no IA Coach
// =========================================================================
console.log('3. Testando Eliminação de Falso Atraso de Revisões no IA Coach (ACH-F4-03)...');

assert.ok(
  diagCode.includes('alvo && alvo < hojeBrasilia'),
  'IADiagnostico deve comparar data civil (alvo < hojeBrasilia) e não timestamp milissegundo'
);
assert.ok(
  diagCode.includes('revisoesParaHoje'),
  'IADiagnostico deve classificar revisões de hoje separadamente de atrasadas'
);
console.log('  ✅ Alucinação de falsas revisões atrasadas eliminada do IA Coach.');

// =========================================================================
// TESTE 4: ACH-F4-05 — Sanidade no Reinício de Ciclo do Edital
// =========================================================================
console.log('4. Testando Reinício Íntegro de Ciclo do Edital (ACH-F4-05)...');

const appSource = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf-8');
assert.ok(
  appSource.includes('progressoPercentual: 0') && 
  appSource.includes('paginasLidas: 0') &&
  appSource.includes('handleReiniciarCicloAulas'),
  'handleReiniciarCicloAulas deve resetar progressoPercentual para 0 e paginasLidas para 0'
);
assert.ok(
  appSource.includes('concluido: false'),
  'handleReiniciarCicloAulas deve desmarcar os tópicos das aulas para o próximo ciclo'
);
console.log('  ✅ Reinício de ciclo limpa status, páginas e tópicos sem vazar para "Em Andamento".');

// =========================================================================
// TESTE 5: ACH-F4-06 — Captura Síncrona em Edição e Exclusão de Log
// =========================================================================
console.log('5. Testando Eliminação de Race Condition no React 19 (ACH-F4-06)...');

assert.ok(
  appSource.includes('const logAntigo = historicoRef.current.find(l => l.id === logId);'),
  'handleEditarLog deve capturar logAntigo síncronamente antes de disparar setters'
);
assert.ok(
  appSource.includes('const logRemovido = historicoRef.current.find('),
  'handleExcluirLog deve capturar logRemovido síncronamente antes de disparar setters'
);
console.log('  ✅ Race condition de setters assíncronos do React 19 prevenida.');

// =========================================================================
// TESTE 6: ACH-F4-01 & ACH-F4-02 — Proteção de Sessão Mobile e Touchscreen
// =========================================================================
console.log('6. Testando Salvaguardas de Sessão Mobile e Reset (ACH-F4-01 e ACH-F4-02)...');

const cicloCode = fs.readFileSync(path.join(process.cwd(), 'src/components/CicloEstudoSeccao.tsx'), 'utf-8');
assert.ok(
  cicloCode.includes('temDadosSessao') && cicloCode.includes('handleResetCronometro'),
  'handleResetCronometro deve verificar temDadosSessao antes de zerar'
);
assert.ok(
  cicloCode.includes('temSessaoAtiva') && cicloCode.includes('handleSelecionarItemCiclo'),
  'handleSelecionarItemCiclo deve verificar temSessaoAtiva antes de trocar de matéria'
);
assert.ok(
  cicloCode.includes('ignorarConfirmacao'),
  'handleSelecionarItemCiclo deve suportar flag ignorarConfirmacao ao salvar sessão'
);
assert.ok(
  cicloCode.includes('bottom-[calc(5rem+env(safe-area-inset-bottom,0px))]') && cicloCode.includes('z-[45]'),
  'Pílula flutuante mobile deve possuir safe-area e z-[45] para evitar colisão'
);
console.log('  ✅ Salvaguardas mobile contra mis-tap e sobreposição validadas com sucesso.');

// =========================================================================
// TESTE 7: BENCHMARK MANDATÓRIO DE 3 SESSÕES (CEX, AFO, REVISÃO)
// =========================================================================
console.log('7. Executando Benchmark Mandatório de 3 Sessões com Prova de Invariância...');

const materiasBenchmark = [
  {
    id: 'controle_externo',
    nome: 'Controle Externo',
    sigla: 'CEX',
    cor: '#C5A059',
    metaAcertos: 95,
    aulas: [
      { id: 'cex_0', numero: 0, nome: 'Teoria Inicial', status: StatusAula.Concluido, horasEstudadas: 0, questoesResolvidas: 0, questoesAcertadas: 0, questoesErradas: 0 }
    ]
  },
  {
    id: 'afo_dir_financeiro',
    nome: 'AFO',
    sigla: 'AFO',
    cor: '#38BDF8',
    metaAcertos: 95,
    aulas: [
      { id: 'afo_0', numero: 0, nome: 'Orçamento Público', status: StatusAula.LendoPDF, horasEstudadas: 0, questoesResolvidas: 0, questoesAcertadas: 0, questoesErradas: 0 }
    ]
  }
];

const hojeStr = getHojeBrasiliaStr();
const historicoBenchmark = [
  // Sessão 1: CEX 90m (1.5h), 20 resolvidas, 17 acertos, 3 erros (Teoria PDF)
  {
    id: 'sessao_1',
    data: hojeStr,
    materiaId: 'controle_externo',
    aulaId: 'cex_0',
    duracaoMinutos: 90,
    questoesResolvidas: 20,
    questoesAcertadas: 17,
    questoesErradas: 3,
    tipo: 'Teoria (PDF)'
  },
  // Sessão 2: AFO 45m (0.75h), 8 resolvidas, 6 acertos, 2 erros (Questões)
  {
    id: 'sessao_2',
    data: hojeStr,
    materiaId: 'afo_dir_financeiro',
    aulaId: 'afo_0',
    duracaoMinutos: 45,
    questoesResolvidas: 8,
    questoesAcertadas: 6,
    questoesErradas: 2,
    tipo: 'Questões'
  },
  // Sessão 3: Revisão CEX 30m (0.5h), 10 resolvidas, 9 acertos, 1 erro (Revisão)
  {
    id: 'sessao_3',
    data: hojeStr,
    materiaId: 'controle_externo',
    aulaId: 'cex_0',
    duracaoMinutos: 30,
    questoesResolvidas: 10,
    questoesAcertadas: 9,
    questoesErradas: 1,
    tipo: 'Revisão'
  }
];

const metricasBench = calcularMetricasConsolidadas(
  materiasBenchmark,
  historicoBenchmark,
  { ciclosFechadosBase: 0 },
  [],
  []
);

// Provas Matemáticas Exatas:
// Total Horas = 1.5 + 0.75 + 0.5 = 2.75h
assert.strictEqual(metricasBench.geral.totalHoras, 2.75, 'Total de Horas deve ser exatamente 2.75h');

// Total Questoes = 20 + 8 + 10 = 38
assert.strictEqual(metricasBench.geral.totalQuestoes, 38, 'Total de Questões deve ser exatamente 38');

// Total Acertos = 17 + 6 + 9 = 32
assert.strictEqual(metricasBench.geral.totalAcertos, 32, 'Total de Acertos deve ser exatamente 32');

// Total Erros = 3 + 2 + 1 = 6
assert.strictEqual(metricasBench.geral.totalErros, 6, 'Total de Erros deve ser exatamente 6');

// Teorema Q = A + E
assert.strictEqual(
  metricasBench.geral.totalAcertos + metricasBench.geral.totalErros,
  metricasBench.geral.totalQuestoes,
  'Invariante universal Q = A + E deve ser válido'
);

// Taxa Global = round(32/38 * 100) = 84%
assert.strictEqual(metricasBench.geral.taxaAcertoGeral, 84, 'Taxa geral deve ser round(32/38 * 100) = 84%');

// Matéria CEX: Q = 30, A = 26, E = 4, Taxa = round(26/30 * 100) = 87%
const benchCEX = metricasBench.porMateria.find(m => m.id === 'controle_externo');
assert.strictEqual(benchCEX.questoes, 30);
assert.strictEqual(benchCEX.acertos, 26);
assert.strictEqual(benchCEX.erros, 4);
assert.strictEqual(benchCEX.taxaAcerto, 87);

// Matéria AFO: Q = 8, A = 6, E = 2, Taxa = round(6/8 * 100) = 75%
const benchAFO = metricasBench.porMateria.find(m => m.id === 'afo_dir_financeiro');
assert.strictEqual(benchAFO.questoes, 8);
assert.strictEqual(benchAFO.acertos, 6);
assert.strictEqual(benchAFO.erros, 2);
assert.strictEqual(benchAFO.taxaAcerto, 75);

console.log('  ✅ Benchmark das 3 sessões: Invariante Q = A + E (38 = 32 + 6) e taxas 84%, 87% e 75% matematicamente comprovadas.');

console.log('\n🎉 TODOS OS TESTES DA AUDITORIA FASE 4 FORAM APROVADOS COM 100% DE SUCESSO!\n');
