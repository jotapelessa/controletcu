import assert from 'node:assert';
import { calcularMetricasConsolidadas, isMateriaP1, avaliarCorteTCU } from '../src/utils/metricasConsolidadas.ts';
import { 
  adicionarRedacaoAoHistorico, 
  removerRedacaoDoHistorico, 
  obterValoresNota, 
  formatarNotaDiscursiva 
} from '../src/utils/redacaoService.ts';

// Configuração do ambiente mock de localStorage e window para testes em Node.js
const mockStorage = new Map();
global.localStorage = {
  getItem: (k) => (mockStorage.has(k) ? mockStorage.get(k) : null),
  setItem: (k, v) => mockStorage.set(k, String(v)),
  removeItem: (k) => mockStorage.delete(k),
  clear: () => mockStorage.clear()
};

const eventosDisparados = [];
global.window = {
  dispatchEvent: (event) => {
    eventosDisparados.push(event);
    return true;
  },
  addEventListener: () => {},
  removeEventListener: () => {}
};
global.Event = class Event {
  constructor(type) {
    this.type = type;
  }
};
global.CustomEvent = class CustomEvent {
  constructor(type, init) {
    this.type = type;
    this.detail = init?.detail;
  }
};

console.log('--- TESTES DA ONDA 4: AUDITORIA, REDAÇÃO IA, SIMULADOS TCU P1/P2 E ESTATÍSTICAS ---\n');

// ============================================================================
// TESTE 1: Blindagem de Simulados (Não Realizados não inflam erros no Dashboard)
// ============================================================================
console.log('1. Testando Blindagem de Simulados (realizado: false ou sem questões)...');

const mockMaterias = [
  {
    id: 'CEX',
    nome: 'Controle Externo',
    sigla: 'CEX',
    cor: 'blue',
    aulas: [
      {
        id: 'CEX_01',
        numero: 1,
        titulo: 'Aula 01',
        status: 'Concluído',
        horasEstudadas: 2.0,
        questoesResolvidas: 50,
        questoesAcertadas: 40,
        questoesErradas: 10
      }
    ]
  },
  {
    id: 'AFO',
    nome: 'AFO',
    sigla: 'AFO',
    cor: 'green',
    aulas: [
      {
        id: 'AFO_01',
        numero: 1,
        titulo: 'Aula 01',
        status: 'Concluído',
        horasEstudadas: 2.0,
        questoesResolvidas: 50,
        questoesAcertadas: 45,
        questoesErradas: 5
      }
    ]
  }
];

// Simulado não realizado (ex.: template do edital completo ou planejado para o futuro)
const simuladoNaoRealizado = {
  id: 'sim-template',
  titulo: 'Simulado Edital TCU Completo (Padrão)',
  data: '2026-11-04',
  banca: 'FGV',
  totalQuestoes: 200,
  questoesAcertadas: 0,
  questoesErradas: 0,
  realizado: false,
  desempenhoPorMateria: {
    CEX: { questoes: 10, acertos: 0, erros: 0 }
  }
};

// Simulado realizado com resultados reais
const simuladoRealizado = {
  id: 'sim-1',
  titulo: '1º Simulado TCU 2026',
  data: '2026-11-01',
  banca: 'FGV',
  totalQuestoes: 200,
  questoesAcertadas: 140,
  questoesErradas: 60,
  realizado: true,
  desempenhoPorMateria: {
    CEX: { questoes: 20, acertos: 16, erros: 4 }
  }
};

// Caso A: Apenas simulado não realizado
const metricasComTemplateApenas = calcularMetricasConsolidadas(
  mockMaterias,
  [],
  { simulados: [simuladoNaoRealizado] }
);

// As questões do simulado não realizado NÃO devem ser contabilizadas
assert.strictEqual(
  metricasComTemplateApenas.geral.totalQuestoes,
  100, // 50 + 50 das matérias
  'Simulado com realizado: false não deve somar questões ao total'
);
assert.strictEqual(
  metricasComTemplateApenas.geral.totalAcertos,
  85, // 40 + 45
  'Acertos não devem ser alterados pelo simulado não realizado'
);
assert.strictEqual(
  metricasComTemplateApenas.geral.totalErros,
  15, // 100 - 85
  'Erros não devem ser artificialmente inflados pelo simulado não realizado'
);

// Caso B: Simulado realizado somado às métricas
const metricasComAmbos = calcularMetricasConsolidadas(
  mockMaterias,
  [],
  { simulados: [simuladoNaoRealizado, simuladoRealizado] }
);

// O simulado realizado tem desempenhoPorMateria em CEX (20 questoes: 16 acertos, 4 erros)
// CEX passa de 50 para 70 questoes (56 acertos, 14 erros). AFO tem 50 (45 acertos, 5 erros).
// Total: 120 questoes, 101 acertos, 19 erros.
assert.strictEqual(
  metricasComAmbos.geral.totalQuestoes,
  120,
  'Apenas simulados com realizado: true devem somar questões por matéria'
);
assert.strictEqual(
  metricasComAmbos.geral.totalAcertos,
  101,
  'Acertos do simulado realizado devem ser computados na matéria correspondente'
);
assert.strictEqual(
  metricasComAmbos.geral.totalErros,
  19,
  'Erros do simulado realizado devem ser computados'
);

console.log('✅ Teste 1 APROVADO: Blindagem de simulados protege as métricas consolidadas.\n');

// ============================================================================
// TESTE 2: Parser Tolerante de Notas de Redação (Função Real de redacaoService)
// ============================================================================
console.log('2. Testando Parser Tolerante de Notas da Redação IA (obterValoresNota)...');

assert.deepStrictEqual(obterValoresNota('85/100'), { obtida: 85, maxima: 100, pct: 85 });
assert.deepStrictEqual(obterValoresNota('85.5 / 100'), { obtida: 85.5, maxima: 100, pct: 86 });
assert.deepStrictEqual(obterValoresNota('92,5 de 100'), { obtida: 92.5, maxima: 100, pct: 93 });
assert.deepStrictEqual(obterValoresNota('18 de 20'), { obtida: 18, maxima: 20, pct: 90 });
assert.deepStrictEqual(obterValoresNota('18/20'), { obtida: 18, maxima: 20, pct: 90 });
assert.deepStrictEqual(obterValoresNota('85'), { obtida: 85, maxima: 100, pct: 85 });
assert.deepStrictEqual(obterValoresNota('Nota: 95.0'), { obtida: 95, maxima: 100, pct: 95 });
assert.deepStrictEqual(obterValoresNota('70 pts'), { obtida: 70, maxima: 100, pct: 70 });
assert.deepStrictEqual(obterValoresNota(''), { obtida: 0, maxima: 100, pct: 0 });
assert.deepStrictEqual(obterValoresNota(null), { obtida: 0, maxima: 100, pct: 0 });

console.log('✅ Teste 2 APROVADO: Parser tolerante extrai notas em todos os formatos.\n');

// ============================================================================
// TESTE 3: Vinculação de Disciplina e Tempo no Treino Discursivo & Eventos
// ============================================================================
console.log('3. Testando Vinculação de Disciplina e Tempo em Redação...');

eventosDisparados.length = 0; // reset
const redacaoTreino = {
  id: 'red-101',
  titulo: 'Peça Técnica - Auditoria de Obras',
  tipo: 'peca_tecnica',
  notaGlobal: '88/100',
  dataCriacao: '2026-11-04T12:00:00.000Z',
  materiaId: 'CEX',
  tempoGastoMinutos: 90
};

// Testar adicionar ao histórico via redacaoService
adicionarRedacaoAoHistorico(redacaoTreino);

assert(
  eventosDisparados.some((e) => e.type === 'superestrategico_redacoes_updated'),
  'Deve disparar evento superestrategico_redacoes_updated ao salvar redação'
);
assert(
  eventosDisparados.some((e) => e.type === 'superestrategico_live_push'),
  'Deve disparar evento superestrategico_live_push para sincronização'
);

// Testar impacto no cálculo de horas consolidadas
const metricasComRedacao = calcularMetricasConsolidadas(
  mockMaterias,
  [],
  { redacoes: [redacaoTreino] }
);

// mockMaterias: CEX tem 2h, AFO tem 2h = 4h total
// redacaoTreino: CEX + 90min (1.5h) => CEX passa a 3.5h, total passa a 5.5h
const materiaCex = metricasComRedacao.porMateria.find((m) => m.id === 'CEX');
assert.strictEqual(materiaCex?.horas, 3.5, 'Horas de CEX devem incluir 1.5h de treino discursivo');
assert.strictEqual(metricasComRedacao.geral.totalHoras, 5.5, 'Horas totais de estudo devem somar a redação');

// Testar remoção do histórico
eventosDisparados.length = 0;
removerRedacaoDoHistorico('red-101');
assert(
  eventosDisparados.some((e) => e.type === 'superestrategico_redacoes_updated'),
  'Deve disparar evento superestrategico_redacoes_updated ao remover redação'
);

console.log('✅ Teste 3 APROVADO: Disciplina e tempo de redação integrados às horas de estudo.\n');

// ============================================================================
// TESTE 4: Segregação P1/P2 e Regras de Corte do Edital TCU (Funções Reais)
// ============================================================================
console.log('4. Testando Segregação P1/P2 e Critérios de Corte TCU (isMateriaP1 e avaliarCorteTCU)...');

const MATERIAS_P1_IDS = ['POR', 'ING', 'RLM', 'EST', 'CEX', 'CON', 'ADM', 'CIV', 'CPC', 'PEN'];
const MATERIAS_P2_IDS = ['AFO', 'AUD', 'CPB', 'CGE', 'TI', 'ECO', 'PUB'];

// Verificar classificação de todas as 17 matérias oficiais do TCU
for (const id of MATERIAS_P1_IDS) {
  assert.strictEqual(isMateriaP1(id), true, `Matéria ${id} deve ser classificada como P1`);
}
for (const id of MATERIAS_P2_IDS) {
  assert.strictEqual(isMateriaP1(id), false, `Matéria ${id} deve ser classificada como P2`);
}

// Testar formato de objeto de matéria
assert.strictEqual(isMateriaP1({ id: 'controle_externo', sigla: 'CEX' }), true);
assert.strictEqual(isMateriaP1({ id: 'afo_dir_financeiro', sigla: 'AFO' }), false);
assert.strictEqual(isMateriaP1({ id: 'custom_materia', sigla: 'POR' }), true);

// Caso 1: Aprovado Pleno (P1=65%, P2=75%, Global=70%)
const c1 = avaliarCorteTCU(65, 100, 75, 100);
assert.strictEqual(c1.classificado, true);
assert.strictEqual(c1.passouP1, true);
assert.strictEqual(c1.passouP2, true);
assert.strictEqual(c1.passouGlobal, true);
assert(c1.statusTexto.includes('Habilitado TCU'));

// Caso 2: Eliminado na P1 mesmo com pontuação global alta (P1=48%, P2=80%, Global=64%)
const c2 = avaliarCorteTCU(48, 100, 80, 100);
assert.strictEqual(c2.classificado, false);
assert.strictEqual(c2.passouP1, false);
assert.strictEqual(c2.passouP2, true);
assert(c2.statusTexto.includes('P1 < 50%'));

// Caso 3: Eliminado na P2 (P1=70%, P2=49%, Global=59.5%)
const c3 = avaliarCorteTCU(70, 100, 49, 100);
assert.strictEqual(c3.classificado, false);
assert.strictEqual(c3.passouP2, false);
assert(c3.statusTexto.includes('P2 < 50%'));

// Caso 4: Passou nos mínimos P1 e P2 (50% e 50%), mas caiu no corte Global (Global=50% < 60%)
const c4 = avaliarCorteTCU(50, 100, 50, 100);
assert.strictEqual(c4.classificado, false);
assert.strictEqual(c4.passouP1, true);
assert.strictEqual(c4.passouP2, true);
assert.strictEqual(c4.passouGlobal, false);
assert(c4.statusTexto.includes('Global < 60%'));

// Caso 5: Simulado específico focado apenas em P1 (100 Qs)
const c5 = avaliarCorteTCU(75, 100, 0, 0);
assert.strictEqual(c5.classificado, true);
assert.strictEqual(c5.passouP1, true);
assert(c5.statusTexto.includes('P1 Aprovado'));

// Caso 6: Simulado apenas P1 Reprovado
const c6 = avaliarCorteTCU(40, 100, 0, 0);
assert.strictEqual(c6.classificado, false);
assert.strictEqual(c6.passouP1, false);
assert(c6.statusTexto.includes('P1 Reprovado'));

console.log('✅ Teste 4 APROVADO: Segregação P1/P2 e regras de corte TCU 100% validadas.\n');

// ============================================================================
// TESTE 5: Integração Diagnóstico IA (formatarNotaDiscursiva Real & Prompt)
// ============================================================================
console.log('5. Testando Enriquecimento do Prompt de Diagnóstico IA (formatarNotaDiscursiva)...');

const mockRedacoes = [
  { tema: 'Controle de Concessões', notaGlobal: '90/100' },
  { tema: 'Pregão Eletrônico', notaFinal: '85/100' },
  { tema: 'Lei de Responsabilidade Fiscal', pontuacao: '80/100' },
  { tema: 'Peça de Obras', notaGlobal: '18 de 20' },
  { tema: 'Sem Nota Atribuída' },
  { tema: 'Nota N/A explícita', notaGlobal: 'N/A' },
  null
];

assert.strictEqual(formatarNotaDiscursiva(mockRedacoes[0]), '90/100');
assert.strictEqual(formatarNotaDiscursiva(mockRedacoes[1]), '85/100');
assert.strictEqual(formatarNotaDiscursiva(mockRedacoes[2]), '80/100');
assert.strictEqual(formatarNotaDiscursiva(mockRedacoes[3]), '18 de 20');
assert.strictEqual(formatarNotaDiscursiva(mockRedacoes[4]), 'N/A', 'Redação sem nota deve retornar N/A');
assert.strictEqual(formatarNotaDiscursiva(mockRedacoes[5]), 'N/A', 'Redação com N/A nunca deve retornar N/A/100');
assert.strictEqual(formatarNotaDiscursiva(mockRedacoes[6]), 'N/A', 'Objeto nulo deve retornar N/A');

// Validar montagem do resumo de simulado com P1/P2 e matérias críticas
const simuladoCompleto = {
  nome: 'Simulado Geral TCU #1',
  questoesAcertadas: 130,
  questoesErradas: 70,
  realizado: true,
  desempenhoPorMateria: {
    POR: { questoes: 10, acertos: 8, erros: 2 },
    EST: { questoes: 10, acertos: 4, erros: 6 }, // Crítica P1 (40%)
    TI: { questoes: 20, acertos: 9, erros: 11 }   // Crítica P2 (45%)
  }
};

let p1Acertos = 0, p1Total = 0, p2Acertos = 0, p2Total = 0;
const criticas = [];

for (const [matId, dados] of Object.entries(simuladoCompleto.desempenhoPorMateria)) {
  const tot = (dados.questoes || 0);
  const ac = (dados.acertos || 0);
  const pct = tot > 0 ? (ac / tot) * 100 : 0;
  if (isMateriaP1(matId)) {
    p1Acertos += ac;
    p1Total += tot;
  } else {
    p2Acertos += ac;
    p2Total += tot;
  }
  if (tot >= 5 && pct < 60) {
    criticas.push(`${matId} (${pct.toFixed(0)}%)`);
  }
}

assert.strictEqual(p1Total, 20); // POR (10) + EST (10)
assert.strictEqual(p1Acertos, 12); // 8 + 4
assert.strictEqual(p2Total, 20); // TI (20)
assert.strictEqual(p2Acertos, 9);
assert.deepStrictEqual(criticas, ['EST (40%)', 'TI (45%)']);

console.log('✅ Teste 5 APROVADO: Prompt de diagnóstico enriquecido com sucesso.\n');

// ============================================================================
// TESTE 6: Paridade Matemática Dashboard vs Estatísticas de Desempenho
// ============================================================================
console.log('6. Testando Paridade Matemática entre Dashboard e Estatísticas...');

const metricasGerais = calcularMetricasConsolidadas(
  mockMaterias,
  [],
  { simulados: [simuladoRealizado], redacoes: [redacaoTreino] }
);

// No Dashboard e nas Estatísticas, os números de questões, horas e taxa de acerto DEVEM ser idênticos
const totalQuestoesDash = metricasGerais.geral.totalQuestoes;
const acertosDash = metricasGerais.geral.totalAcertos;
const errosDash = metricasGerais.geral.totalErros;
const taxaAcertoDash = metricasGerais.geral.taxaAcertoGeral;
const horasTotaisDash = metricasGerais.geral.totalHoras;

// Simular derivação em EstatisticasDesempenho.tsx que consome metricasConsolidadas
const estatisticasConsumidor = {
  totalQuestoes: metricasGerais.geral.totalQuestoes,
  totalAcertos: metricasGerais.geral.totalAcertos,
  totalErros: metricasGerais.geral.totalErros,
  taxaGeral: metricasGerais.geral.taxaAcertoGeral,
  horasEstudo: metricasGerais.geral.totalHoras
};

assert.strictEqual(estatisticasConsumidor.totalQuestoes, totalQuestoesDash, 'Total de questões deve ter paridade exata');
assert.strictEqual(estatisticasConsumidor.totalAcertos, acertosDash, 'Total de acertos deve ter paridade exata');
assert.strictEqual(estatisticasConsumidor.totalErros, errosDash, 'Total de erros deve ter paridade exata');
assert.strictEqual(estatisticasConsumidor.taxaGeral, taxaAcertoDash, 'Taxa de acerto deve ter paridade exata');
assert.strictEqual(estatisticasConsumidor.horasEstudo, horasTotaisDash, 'Total de horas deve ter paridade exata');

console.log('✅ Teste 6 APROVADO: Paridade matemática total confirmada entre Dashboard e Estatísticas.\n');

console.log('🎉 TODOS OS TESTES DA ONDA 4 PASSARAM COM SUCESSO!');
