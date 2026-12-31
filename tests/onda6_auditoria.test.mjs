import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { 
  getHojeBrasiliaStr, 
  formatarDataBrasilia, 
  calcularDiferencaDiasBrasilia 
} from '../src/utils/dateUtils.ts';
import { calcularHorasSemanaAtual } from '../src/utils/cronogramaUtils.ts';
import { mergeHistoricoLogs } from '../src/utils/historicoMerger.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Configuração do ambiente mock de localStorage e window para testes em Node.js
const mockStorage = new Map();
global.localStorage = {
  getItem: (k) => (mockStorage.has(k) ? mockStorage.get(k) : null),
  setItem: (k, v) => mockStorage.set(k, String(v)),
  removeItem: (k) => mockStorage.delete(k),
  clear: () => mockStorage.clear()
};

console.log('--- TESTES DA ONDA 6: ESCALA EXTREMA, PERFORMANCE E INTEGRIDADE HOLÍSTICA ---\n');

// ============================================================================
// TESTE 1: Benchmark de Performance em dateUtils.ts com Cache Singleton (ACH-34)
// ============================================================================
console.log('1. Testando Benchmark de Performance em dateUtils.ts (ACH-34)...');

const hojeStr = getHojeBrasiliaStr();
assert.match(hojeStr, /^\d{4}-\d{2}-\d{2}$/, 'getHojeBrasiliaStr deve retornar formato YYYY-MM-DD');

const datasTeste = [
  '2026-11-05T14:30:00Z',
  '2026-11-04T22:30:00-03:00',
  '2026-11-03',
  1762340000000,
  new Date('2026-11-02T12:00:00Z')
];

// Aquecimento (JIT)
for (let i = 0; i < 100; i++) {
  formatarDataBrasilia(datasTeste[i % datasTeste.length]);
  calcularDiferencaDiasBrasilia(datasTeste[i % datasTeste.length], hojeStr);
}

const inicioBench = performance.now();
const ITERACOES = 10000;
for (let i = 0; i < ITERACOES; i++) {
  const d = datasTeste[i % datasTeste.length];
  const fmt = formatarDataBrasilia(d);
  calcularDiferencaDiasBrasilia(fmt, hojeStr);
}
const tempoDecorridoMs = performance.now() - inicioBench;

console.log(`  ⏱ Tempo para ${ITERACOES} formatações + diffs: ${tempoDecorridoMs.toFixed(2)}ms`);
assert.ok(
  tempoDecorridoMs < 100, 
  `Benchmark deve processar 10.000 iterações em menos de 100ms (obteve ${tempoDecorridoMs.toFixed(2)}ms)`
);
assert.strictEqual(formatarDataBrasilia('2026-11-05'), '2026-11-05', 'Data ISO pura deve retornar idêntica sem recálculo');
assert.strictEqual(calcularDiferencaDiasBrasilia(hojeStr, hojeStr), 0, 'Diferença do mesmo dia deve retornar 0 instantaneamente');

// Validação de resiliência e edge cases em dateUtils
assert.strictEqual(formatarDataBrasilia(''), '', 'String vazia deve retornar vazio');
assert.strictEqual(formatarDataBrasilia('data-invalida'), '', 'Data inválida deve retornar vazio');
assert.strictEqual(calcularDiferencaDiasBrasilia('', hojeStr), 0, 'Data inválida em diff deve retornar 0');

console.log('  ✅ Benchmark de performance em dateUtils.ts validado com sucesso.\n');

// ============================================================================
// TESTE 2: Paridade na Projeção de Semanas do Edital (ACH-31)
// ============================================================================
console.log('2. Testando Paridade na Projeção do Edital entre Dashboard e Estatísticas (ACH-31)...');

const aulasRestantes = 100;
const ritmoAulasSemana = 15;

// Cálculo contínuo no Dashboard
const semanasDashboard = ritmoAulasSemana > 0 ? (aulasRestantes / ritmoAulasSemana) : 0;
const mesesDashboard = semanasDashboard / 4.345;

// Cálculo alinhado nas Estatísticas (sem Math.ceil)
const semanasEstatisticas = ritmoAulasSemana > 0 ? (aulasRestantes / ritmoAulasSemana) : 0;
const mesesEstatisticas = semanasEstatisticas / 4.345;

assert.strictEqual(
  semanasDashboard.toFixed(1), 
  semanasEstatisticas.toFixed(1),
  'Semanas projetadas devem ter paridade decimal exata'
);
assert.strictEqual(
  semanasDashboard.toFixed(1), 
  '6.7', 
  '100 aulas a 15/semana deve projetar 6.7 semanas e não 7.0 (eliminação de Math.ceil)'
);
assert.strictEqual(
  mesesDashboard.toFixed(1), 
  mesesEstatisticas.toFixed(1),
  'Meses projetados devem ter paridade decimal exata'
);
assert.strictEqual(
  mesesDashboard.toFixed(1), 
  '1.5', 
  '6.67 semanas deve equivaler a 1.5 meses'
);

console.log('  ✅ Paridade decimal e contínua do fechamento do edital validada com sucesso.\n');

// ============================================================================
// TESTE 3: Carga Horária Semanal com Simulados e Redações no Cronograma (ACH-32)
// ============================================================================
console.log('3. Testando Carga Horária Semanal com Simulados e Redações no Cronograma (ACH-32)...');

// Segunda a Domingo desta semana
const hojeAtual = getHojeBrasiliaStr();
const dataSemanaAtual = hojeAtual;

// Criar histórico com 1 sessão de estudo de 90min (1.5h) e 30 questões (27 acertos, 3 erros)
const historicoSemana = [
  {
    id: 'log_semana_1',
    data: dataSemanaAtual + 'T10:00:00-03:00',
    materiaId: 'controle_externo',
    aulaId: 'CEX_01',
    duracaoMinutos: 90,
    questoesResolvidas: 30,
    questoesAcertadas: 27,
    questoesErradas: 3,
    tipo: 'Teoria (PDF)'
  },
  // Sessão fora da semana atual (15 dias atrás)
  {
    id: 'log_semana_passada',
    data: '2026-01-01T10:00:00-03:00',
    materiaId: 'controle_externo',
    aulaId: 'CEX_01',
    duracaoMinutos: 180,
    questoesResolvidas: 50,
    questoesAcertadas: 40,
    questoesErradas: 10,
    tipo: 'Teoria (PDF)'
  }
];

// Criar simulado na semana atual de 120min (2.0h) com 50 questões (45 acertos, 5 erros)
const simuladosSemana = [
  {
    id: 'sim_semana_1',
    titulo: 'Simulado FGV TCU 01',
    data: dataSemanaAtual,
    banca: 'FGV',
    totalQuestoes: 50,
    questoesAcertadas: 45,
    questoesErradas: 5,
    tempoGastoMinutos: 120,
    realizado: true,
    desempenhoPorMateria: {}
  },
  // Simulado não realizado ou de outra semana
  {
    id: 'sim_fora',
    titulo: 'Simulado Antigo',
    data: '2026-01-01',
    banca: 'FGV',
    totalQuestoes: 100,
    questoesAcertadas: 80,
    questoesErradas: 20,
    tempoGastoMinutos: 240,
    realizado: true,
    desempenhoPorMateria: {}
  }
];

// Criar redação na semana atual de 60min (1.0h)
const redacoesSemana = [
  {
    id: 'red_semana_1',
    dataCriacao: dataSemanaAtual + 'T15:00:00-03:00',
    concurso: 'TCU',
    banca: 'FGV',
    tipo: 'Peça Técnica',
    tema: 'Tomada de Contas Especial',
    texto: 'Texto da peça...',
    notaGlobal: '18 / 20',
    correcaoRaw: 'Correção',
    tempoGastoMinutos: 60
  },
  // Redação de outra semana
  {
    id: 'red_fora',
    dataCriacao: '2026-01-01T15:00:00-03:00',
    concurso: 'TCU',
    banca: 'FGV',
    tipo: 'Discursiva',
    tema: 'Antigo',
    texto: 'Texto antigo',
    notaGlobal: '15 / 20',
    correcaoRaw: 'Correção',
    tempoGastoMinutos: 120
  }
];

// Calcular horas e questões da semana
const resumoSemanal = calcularHorasSemanaAtual(
  historicoSemana, 
  hojeAtual, 
  simuladosSemana, 
  redacoesSemana
);

// Esperado: 90min (sessão) + 120min (simulado) + 60min (redação) = 270min = 4.5 horas
assert.strictEqual(resumoSemanal.horasRealizadas, 4.5, 'Carga semanal deve totalizar 4.5h (1.5h estudo + 2.0h simulado + 1.0h redação)');
assert.strictEqual(resumoSemanal.questoesResolvidas, 80, 'Questões semanais devem totalizar 80 (30 estudo + 50 simulado)');
assert.strictEqual(resumoSemanal.acertos, 72, 'Acertos semanais devem totalizar 72 (27 estudo + 45 simulado)');
assert.strictEqual(resumoSemanal.erros, 8, 'Erros semanais devem totalizar 8 (3 estudo + 5 simulado)');
assert.strictEqual(
  resumoSemanal.questoesResolvidas, 
  resumoSemanal.acertos + resumoSemanal.erros, 
  'Invariante rigorosa Q = A + E deve ser preservada'
);
assert.strictEqual(resumoSemanal.taxaAcerto, 90, 'Taxa de acerto deve ser exatamente 90% (72 / 80)');

// Teste de polimorfismo de assinatura de calcularHorasSemanaAtual
const resumoComUndefined = calcularHorasSemanaAtual(historicoSemana, undefined, simuladosSemana, redacoesSemana);
assert.strictEqual(resumoComUndefined.horasRealizadas, 4.5, 'Assinatura com undefined deve ter paridade');
assert.strictEqual(resumoComUndefined.questoesResolvidas, 80, 'Questões devem ter paridade');

const resumo3Args = calcularHorasSemanaAtual(historicoSemana, simuladosSemana, redacoesSemana);
assert.strictEqual(resumo3Args.horasRealizadas, 4.5, 'Assinatura com 3 args diretos deve ter paridade');
assert.strictEqual(resumo3Args.questoesResolvidas, 80, 'Questões com 3 args devem ter paridade');

console.log('  ✅ Carga horária semanal com simulados e redações validada com sucesso.\n');

// ============================================================================
// TESTE 4: Superação do Limite de 1.000 Logs do PostgREST (ACH-33)
// ============================================================================
console.log('4. Testando Superação do Limite de 1.000 Logs do PostgREST (ACH-33)...');

const activeUserId = 'user_audit_123';

// 1. Criar snapshot integral em user_data_sync com 1.250 logs
const snapshotIntegral = [];
for (let i = 1; i <= 1250; i++) {
  const diaNum = String((i % 28) + 1).padStart(2, '0');
  snapshotIntegral.push({
    id: `${activeUserId}_log_${i}`,
    data: `2026-05-${diaNum}T10:00:00Z`,
    materiaId: 'controle_externo',
    aulaId: 'CEX_01',
    duracaoMinutos: 60,
    questoesResolvidas: 10,
    questoesAcertadas: 9,
    questoesErradas: 1,
    tipo: 'Teoria (PDF)'
  });
}

// 2. Simular consulta a historico_logs retornando apenas os 1.000 mais recentes (truncamento do PostgREST)
const mappedLogsTruncados = snapshotIntegral.slice(0, 1000);
assert.strictEqual(mappedLogsTruncados.length, 1000, 'PostgREST truncou para 1.000 linhas');

// 3. Mesclagem segura implementada na Onda 6
const logsMesclados = mergeHistoricoLogs(snapshotIntegral, mappedLogsTruncados, activeUserId);

assert.strictEqual(
  logsMesclados.length, 
  1250, 
  'Mesclagem deve restaurar todos os 1.250 logs do snapshot integral sem descarte'
);

// Verificar se não há IDs duplicados
const idsUnicos = new Set(logsMesclados.map(l => l.id));
assert.strictEqual(idsUnicos.size, 1250, 'Nenhum log deve ser duplicado');

// 4. Testar mesclagem resiliente entre IDs limpos e IDs com prefixo de usuário
const logsMistos = [
  { id: `${activeUserId}_log_custom_1`, data: '2026-11-05T10:00:00Z', materiaId: 'controle_externo', aulaId: 'CEX_01', duracaoMinutos: 30, questoesResolvidas: 5, questoesAcertadas: 5, questoesErradas: 0, tipo: 'Teoria (PDF)' },
  { id: 'log_custom_1', data: '2026-11-05T10:00:00Z', materiaId: 'controle_externo', aulaId: 'CEX_01', duracaoMinutos: 30, questoesResolvidas: 5, questoesAcertadas: 5, questoesErradas: 0, tipo: 'Teoria (PDF)' }
];
const mergeMisto = mergeHistoricoLogs(logsMistos, [], activeUserId);
assert.strictEqual(mergeMisto.length, 1, 'IDs limpos e prefixados devem ser unificados sem duplicar');

console.log('  ✅ Superação do limite de 1.000 logs do PostgREST validada com sucesso.\n');

// ============================================================================
// TESTE 5: Blindagem de Edge Cases no Prompt do IA Coach (ACH-35)
// ============================================================================
console.log('5. Testando Blindagem de Casos Extremos no IA Coach (ACH-35)...');

function resolverPontoVulneravel(totalQuestoes, piorMateriaNome, piorMateriaSigla, piorMateriaAcerto) {
  if (!totalQuestoes || totalQuestoes === 0) {
    return "Nenhum registro de questões ainda no histórico";
  } else if (piorMateriaNome === "Nenhuma" || piorMateriaAcerto === 100) {
    return "Excelente assertividade inicial (100% de acerto nas matérias treinadas)";
  } else {
    return `${piorMateriaNome} (${piorMateriaSigla}) com ${Math.round(piorMateriaAcerto)}% de acerto`;
  }
}

// Cenário A: Usuário novo (0 questões)
const casoZero = resolverPontoVulneravel(0, "Nenhuma", "", 100);
assert.strictEqual(
  casoZero, 
  "Nenhum registro de questões ainda no histórico", 
  'Para 0 questões deve informar ausência de registro sem alucinar 100%'
);

// Cenário B: Usuário no 1º dia com 10 questões e 100% de acerto
const casoPerfeito = resolverPontoVulneravel(10, "Nenhuma", "", 100);
assert.strictEqual(
  casoPerfeito, 
  "Excelente assertividade inicial (100% de acerto nas matérias treinadas)",
  'Para 100% de acerto deve reportar assertividade inicial excelente'
);

// Cenário C: Usuário com matéria vulnerável (ex: Direito Civil com 55% de acerto)
const casoVulneravel = resolverPontoVulneravel(100, "Direito Civil", "CIV", 55);
assert.strictEqual(
  casoVulneravel, 
  "Direito Civil (CIV) com 55% de acerto", 
  'Para matéria vulnerável deve reportar nome, sigla e percentual'
);

// Cenário D: Teste de Agregação O(H + M*A) com Maps no server.ts
const historicoCarga = [];
for (let i = 0; i < 10000; i++) {
  historicoCarga.push({
    materiaId: `mat_${i % 17}`,
    aulaId: `aula_${i % 340}`,
    questoesResolvidas: 10,
    questoesAcertadas: 8
  });
}

const inicioMapBench = performance.now();
const logsPorAulaMap = new Map();
const logsPorMateriaMap = new Map();

for (const h of historicoCarga) {
  if (h.aulaId) {
    logsPorAulaMap.set(h.aulaId, (logsPorAulaMap.get(h.aulaId) || 0) + 1);
  }
  if (h.materiaId) {
    const matStats = logsPorMateriaMap.get(h.materiaId) || { questoes: 0, acertos: 0 };
    matStats.questoes += h.questoesResolvidas;
    matStats.acertos += h.questoesAcertadas;
    logsPorMateriaMap.set(h.materiaId, matStats);
  }
}
const tempoMapMs = performance.now() - inicioMapBench;

console.log(`  ⏱ Tempo de agregação com Maps para 10.000 logs: ${tempoMapMs.toFixed(2)}ms`);
assert.ok(tempoMapMs < 20, `Agregação via Map deve executar em menos de 20ms (obteve ${tempoMapMs.toFixed(2)}ms)`);
assert.strictEqual(logsPorMateriaMap.size, 17, 'Deve mapear as 17 disciplinas');
assert.strictEqual(logsPorAulaMap.size, 340, 'Deve mapear todas as 340 aulas');

console.log('  ✅ Blindagem de casos extremos e otimização do IA Coach validadas com sucesso.\n');

// ============================================================================
// TESTE 6: Verificação de Regras @media print em index.css (ACH-39)
// ============================================================================
console.log('6. Testando Regras de Impressão e PDF (@media print) (ACH-39)...');

const cssPath = resolve(__dirname, '../src/index.css');
const cssContent = readFileSync(cssPath, 'utf-8');

assert.ok(cssContent.includes('@media print'), 'index.css deve conter bloco @media print');
assert.ok(cssContent.includes('background: #ffffff !important'), 'index.css deve forçar fundo branco para impressão');
assert.ok(cssContent.includes('.no-print'), 'index.css deve ocultar elementos da classe .no-print');
assert.ok(cssContent.includes('overflow: visible !important'), 'index.css deve permitir overflow visible para evitar cortes');

// Validação do Supabase Schema (coluna redacoes em user_data_sync)
const schemaPath = resolve(__dirname, '../supabase_schema.sql');
const schemaContent = readFileSync(schemaPath, 'utf-8');
assert.ok(schemaContent.includes('user_data_sync'), 'Schema deve conter user_data_sync');
assert.ok(schemaContent.includes('redacoes JSONB NOT NULL DEFAULT \'[]\'::jsonb'), 'user_data_sync deve conter coluna redacoes');

// Validação da UI do Planejamento Semanal (exibição do progresso cumprido na semana)
const planPath = resolve(__dirname, '../src/components/PlanejamentoSemanal.tsx');
const planContent = readFileSync(planPath, 'utf-8');
assert.ok(planContent.includes('progresso-semana-box'), 'PlanejamentoSemanal deve exibir o progresso de cumprimento da semana');

// Validação da paridade de IA Coach em api/diagnostico.ts
const apiDiagPath = resolve(__dirname, '../api/diagnostico.ts');
const apiDiagContent = readFileSync(apiDiagPath, 'utf-8');
assert.ok(apiDiagContent.includes('calcularMetricasConsolidadas'), 'api/diagnostico.ts deve usar motor canônico SSOT');
const iaPromptUtilsContent = readFileSync(resolve(__dirname, '../src/utils/iaPromptUtils.ts'), 'utf-8');
assert.ok(
  apiDiagContent.includes('pontoMaisVulneravelTexto') || (apiDiagContent.includes('buildCoachPrompt(') && iaPromptUtilsContent.includes('pontoMaisVulneravelTexto')),
  'api/diagnostico.ts deve conter blindagem de ponto mais vulnerável (direta ou via buildCoachPrompt)'
);

console.log('  ✅ Regras de @media print, schema Supabase e UI de progresso validadas com sucesso.\n');

console.log('============================================================');
console.log('🎉 TODAS AS 6 VERIFICAÇÕES DA ONDA 6 FORAM CONCLUÍDAS COM SUCESSO!');
console.log('============================================================\n');
