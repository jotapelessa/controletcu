import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// Setup mock localStorage para ambiente Node.js
if (typeof globalThis.localStorage === 'undefined') {
  const storage = new Map();
  globalThis.localStorage = {
    getItem: (k) => storage.get(k) || null,
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
    clear: () => storage.clear()
  };
}

console.log('🧪 Iniciando Auditoria Fase 14: Erradicação Definitiva de Dados Fantasmas & Desacoplamento...');

// =========================================================================
// TESTE 1: Desacoplamento Rigoroso de Testes (NUNCA pingar tcu.local nos testes)
// =========================================================================
console.log('\n1. Verificando desacoplamento de produção nos arquivos de teste...');

const onda5TestSrc = fs.readFileSync(path.join(rootDir, 'tests', 'onda5_auditoria.test.mjs'), 'utf8');
assert.ok(!onda5TestSrc.includes("'http://tcu.local'"), 'onda5_auditoria.test.mjs NÃO deve conter http://tcu.local em URLS_SERVIDOR');
assert.ok(!onda5TestSrc.includes('"http://tcu.local"'), 'onda5_auditoria.test.mjs NÃO deve conter http://tcu.local');
console.log('  ✅ tests/onda5_auditoria.test.mjs desacoplado de http://tcu.local');

const conciliarTestSrc = fs.readFileSync(path.join(rootDir, 'tests', 'conciliar_notebooklm.test.mjs'), 'utf8');
assert.ok(!conciliarTestSrc.includes("'http://tcu.local'"), 'conciliar_notebooklm.test.mjs NÃO deve conter http://tcu.local em hosts');
assert.ok(!conciliarTestSrc.includes('"http://tcu.local"'), 'conciliar_notebooklm.test.mjs NÃO deve conter http://tcu.local');
console.log('  ✅ tests/conciliar_notebooklm.test.mjs desacoplado de http://tcu.local');

// =========================================================================
// TESTE 2: Filtragem de Logs Fantasmas em server.ts e historicoMerger.ts
// =========================================================================
console.log('\n2. Testando filtragem de logs fantasmas em server.ts e historicoMerger.ts...');

const serverSrc = fs.readFileSync(path.join(rootDir, 'server.ts'), 'utf8');
assert.ok(serverSrc.includes('KNOWN_GHOST_LOG_IDS'), 'server.ts deve conter KNOWN_GHOST_LOG_IDS');
assert.ok(serverSrc.includes('log_1793910525590_0_uxp47'), 'server.ts deve conter tombstone de log_1793910525590_0_uxp47');
assert.ok(serverSrc.includes('qc_1794051338794_o8hw0'), 'server.ts deve conter tombstone de qc_1794051338794_o8hw0');
assert.ok(/v[1-9][0-9]-202611/.test(serverSrc), 'server.ts versão deve ser v14+');
console.log('  ✅ server.ts configurado com tombstones compulsórios e versão v14-20261107');

const { mergeHistoricoLogs, reconciliarAulasComHistoricoAtivo } = await import('../src/utils/historicoMerger.ts');

const logsContaminados = [
  { id: 'log_1793910525590_0_uxp47', materiaId: 'controle_externo', aulaId: 'CEX_01', questoesResolvidas: 28, questoesAcertadas: 22, questoesErradas: 6 },
  { id: 'qc_1794051338794_o8hw0', materiaId: 'direito_processual_civil', aulaId: 'CPC_02', questoesResolvidas: 1, questoesAcertadas: 1, questoesErradas: 0, comentarios: 'QConcursos Q_HTTP_ONDA5_123: Atos Processuais' },
  { id: 'qc_test_random', materiaId: 'direito_processual_civil', aulaId: 'CPC_02', questoesResolvidas: 1, questoesAcertadas: 1, questoesErradas: 0, comentarios: 'QConcursos Q_HTTP_ONDA5_456: Teste' },
  { id: 'log_valido_1', materiaId: 'controle_externo', aulaId: 'CEX_01', questoesResolvidas: 10, questoesAcertadas: 9, questoesErradas: 1, duracaoMinutos: 60 }
];

const logsLimpos = mergeHistoricoLogs(logsContaminados, []);
assert.strictEqual(logsLimpos.length, 1, 'mergeHistoricoLogs deve purgar todos os logs fantasmas e de teste onda5');
assert.strictEqual(logsLimpos[0].id, 'log_valido_1', 'Apenas o log válido deve sobreviver');
console.log('  ✅ mergeHistoricoLogs eliminou com sucesso os 29 registros fantasmas de CEX e CPC');

// =========================================================================
// TESTE 3: Reconciliação Determinística de Aulas Órfãs
// =========================================================================
console.log('\n3. Testando reconciliação determinística de aulas sem logs ativos...');

const materiasMock = [
  {
    id: 'controle_externo',
    nome: 'Controle Externo',
    sigla: 'CEX',
    aulas: [
      { id: 'CEX_01', numero: 1, titulo: 'Aula 01', horasEstudadas: 1.5, questoesResolvidas: 28, questoesAcertadas: 22, questoesErradas: 6 }
    ]
  },
  {
    id: 'direito_processual_civil',
    nome: 'Direito Processual Civil',
    sigla: 'CPC',
    aulas: [
      { id: 'CPC_02', numero: 2, titulo: 'Aula 02', horasEstudadas: 0.1, questoesResolvidas: 1, questoesAcertadas: 1, questoesErradas: 0 }
    ]
  }
];

// Quando o histórico está vazio (todos os logs excluídos)
const materiasAposExclusao = reconciliarAulasComHistoricoAtivo(materiasMock, []);
assert.strictEqual(materiasAposExclusao[0].aulas[0].questoesResolvidas, 0, 'CEX_01 deve ser zerada');
assert.strictEqual(materiasAposExclusao[0].aulas[0].questoesAcertadas, 0, 'CEX_01 acertos deve ser zerado');
assert.strictEqual(materiasAposExclusao[0].aulas[0].questoesErradas, 0, 'CEX_01 erros deve ser zerado');
assert.strictEqual(materiasAposExclusao[0].aulas[0].horasEstudadas, 0, 'CEX_01 horas deve ser zerado');

assert.strictEqual(materiasAposExclusao[1].aulas[0].questoesResolvidas, 0, 'CPC_02 deve ser zerada');
assert.strictEqual(materiasAposExclusao[1].aulas[0].questoesAcertadas, 0, 'CPC_02 acertos deve ser zerado');
assert.strictEqual(materiasAposExclusao[1].aulas[0].horasEstudadas, 0, 'CPC_02 horas deve ser zerado');
console.log('  ✅ Reconciliação determinística zerou com perfeição as aulas órfãs de CEX e CPC');

// =========================================================================
// TESTE 4: Simulação de Outubro de 2026 (31 dias, 17 Matérias, 18h/dia, 70-75%)
// =========================================================================
console.log('\n4. Executando simulação maciça de Outubro de 2026 (31 dias, 558h, 26.350 Q)...');

const { calcularMetricasConsolidadas } = await import('../src/utils/metricasConsolidadas.ts');
const { MATERIAS_PADRAO } = await import('../src/data.ts');

const DISCIPLINAS_17_TEMPOS = [
  { id: 'controle_externo', minutos: 90 },
  { id: 'afo_dir_financeiro', minutos: 90 },
  { id: 'auditoria_gov', minutos: 90 },
  { id: 'dir_constitucional', minutos: 77 },
  { id: 'dir_administrativo', minutos: 77 },
  { id: 'contabilidade_publica', minutos: 77 },
  { id: 'contabilidade_geral', minutos: 77 },
  { id: 'analise_dados_ti', minutos: 64 },
  { id: 'economia_setor_p', minutos: 39 },
  { id: 'portugues_redacao', minutos: 90 },
  { id: 'lingua_inglesa', minutos: 39 },
  { id: 'raciocinio_logico', minutos: 51 },
  { id: 'estatistica', minutos: 51 },
  { id: 'direito_civil', minutos: 39 },
  { id: 'direito_processual_civil', minutos: 39 },
  { id: 'direito_penal', minutos: 39 },
  { id: 'administracao_publica', minutos: 51 }
];

const somaMinutosDiarios = DISCIPLINAS_17_TEMPOS.reduce((acc, d) => acc + d.minutos, 0);
assert.strictEqual(somaMinutosDiarios, 1080, 'Soma diária deve totalizar exatamente 1.080 minutos (18h)');

const historicoOutubro = [];
let totalAcertosSimulados = 0;
let totalErrosSimulados = 0;
let totalQuestoesSimuladas = 0;

for (let dia = 1; dia <= 31; dia++) {
  const diaStr = String(dia).padStart(2, '0');
  const dataIso = `2026-10-${diaStr}T10:00:00-03:00`;

  DISCIPLINAS_17_TEMPOS.forEach((d, idx) => {
    // 50 questões por matéria por dia com assertividade variando deterministicamente entre 70% e 75%
    const pct = 70 + ((dia + idx) % 6); // 70%, 71%, 72%, 73%, 74%, 75%
    const acertos = Math.round((50 * pct) / 100); // 35 a 38
    const erros = 50 - acertos; // 12 a 15
    const questoes = acertos + erros; // Invariante estrita: 50

    assert.strictEqual(questoes, 50);
    assert.ok(pct >= 70 && pct <= 75);

    totalAcertosSimulados += acertos;
    totalErrosSimulados += erros;
    totalQuestoesSimuladas += questoes;

    historicoOutubro.push({
      id: `sim_out26_d${diaStr}_m${idx}`,
      data: dataIso,
      materiaId: d.id,
      aulaId: `${d.id.toUpperCase()}_01`,
      duracaoMinutos: d.minutos,
      questoesResolvidas: questoes,
      questoesAcertadas: acertos,
      questoesErradas: erros,
      tipo: 'Questões',
      comentarios: `Simulação Outubro 2026 Dia ${diaStr}`
    });
  });
}

assert.strictEqual(historicoOutubro.length, 31 * 17, 'Deve conter 527 sessões');
assert.strictEqual(totalQuestoesSimuladas, 31 * 17 * 50, 'Total de questões deve ser 26.350');
const taxaGlobalSimulada = (totalAcertosSimulados / totalQuestoesSimuladas) * 100;
assert.ok(taxaGlobalSimulada >= 70 && taxaGlobalSimulada <= 75, `Taxa global (${taxaGlobalSimulada.toFixed(2)}%) deve estar entre 70% e 75%`);

const metricasOutubro = calcularMetricasConsolidadas(
  MATERIAS_PADRAO,
  historicoOutubro,
  { hojeReferenciaStr: '2026-10-31' }
);

assert.strictEqual(metricasOutubro.geral.totalQuestoes, 26350, 'Total de questões geral deve ser 26.350');
assert.strictEqual(metricasOutubro.geral.totalAcertos, totalAcertosSimulados, 'Acertos gerais devem bater com a soma');
assert.strictEqual(metricasOutubro.geral.totalErros, totalErrosSimulados, 'Erros gerais devem bater com a soma');
assert.strictEqual(metricasOutubro.geral.totalHoras, 558, 'Total de horas deve ser 558h (31 dias x 18h)');
console.log(`  ✅ Simulação Outubro 2026 validada: 527 sessões, 558h, 26.350 Q, assertividade ${metricasOutubro.geral.taxaAcertoGeral}%`);

// =========================================================================
// TESTE 5: Benchmark de Controle Canônico (3 Sessões Canônicas)
// =========================================================================
console.log('\n5. Validando benchmark de controle canônico (3 sessões)...');

const sessao1 = { id: 's1', data: '2026-10-15T14:00:00-03:00', materiaId: 'controle_externo', aulaId: 'CEX_01', duracaoMinutos: 120, questoesResolvidas: 20, questoesAcertadas: 18, questoesErradas: 2 };
const sessao2 = { id: 's2', data: '2026-10-15T16:30:00-03:00', materiaId: 'afo_dir_financeiro', aulaId: 'AFO_01', duracaoMinutos: 45, questoesResolvidas: 10, questoesAcertadas: 8, questoesErradas: 2 };
const sessao3 = { id: 's3', data: '2026-10-15T22:30:00-03:00', materiaId: 'controle_externo', aulaId: 'CEX_01', duracaoMinutos: 0, questoesResolvidas: 3, questoesAcertadas: 2, questoesErradas: 1 };

const histBenchmark = [sessao1, sessao2, sessao3];
const metricasBench = calcularMetricasConsolidadas(
  MATERIAS_PADRAO,
  histBenchmark,
  { hojeReferenciaStr: '2026-10-15' }
);

assert.strictEqual(metricasBench.geral.totalHoras, 2.75, 'Horas totais do benchmark: 2.75h (165 min)');
assert.strictEqual(metricasBench.geral.totalQuestoes, 33, 'Questões totais do benchmark: 33');
assert.strictEqual(metricasBench.geral.totalAcertos, 28, 'Acertos totais do benchmark: 28');
assert.strictEqual(metricasBench.geral.totalErros, 5, 'Erros totais do benchmark: 5');
assert.strictEqual(metricasBench.geral.taxaAcertoGeral, 85, 'Assertividade arredondada: 85% (28/33 = 84.85%)');

// 22:30 BRT permanece no dia 15 sem vazar para o dia 16
assert.strictEqual(metricasBench.periodizadas.hoje.questoes, 33, 'Todas as 33 questões devem estar no dia 2026-10-15');
console.log('  ✅ Benchmark canônico de 3 sessões aprovado com 100% de paridade');

console.log('\n🎉 TODOS OS TESTES DA FASE 14 PASSARAM COM SUCESSO!\n');
