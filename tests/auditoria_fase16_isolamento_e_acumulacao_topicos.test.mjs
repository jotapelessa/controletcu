import assert from 'node:assert';
import { isLogTcuLocal, reconciliarAulasComHistoricoAtivo } from '../src/utils/historicoMerger.ts';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';
import { MATERIAS_PADRAO } from '../src/data.ts';

console.log('🧪 Iniciando Auditoria Fase 16: Isolamento Estrito & Acumulação por Tópicos Multiciclos...\n');

// 1. Validar que Flashcards não contaminam aulas em reconciliarAulasComHistoricoAtivo
console.log('1. Testando imunidade de aulas contra contaminação por Flashcards...');
const mockMateriasComAulas = JSON.parse(JSON.stringify(MATERIAS_PADRAO));
const logFlashcards = {
  id: 'superflash_1794239999999_test',
  tipo: 'Flashcards',
  materiaId: 'controle_externo',
  aulaId: '01',
  duracaoMinutos: 90,
  questoesResolvidas: 88,
  questoesAcertadas: 82,
  questoesErradas: 6,
  comentarios: 'SuperFlash TCU FSRS-5: 88 cards revisados'
};

const materiasAposFlash = reconciliarAulasComHistoricoAtivo(mockMateriasComAulas, [logFlashcards]);
const matCexApos = materiasAposFlash.find(m => m.id === 'controle_externo');
const aula01Cex = matCexApos.aulas.find(a => a.numero === 1 || a.id === '01');

assert.strictEqual(
  aula01Cex.questoesResolvidas,
  0,
  `Aula 01 não deve receber questões de flashcards. Obtido: ${aula01Cex.questoesResolvidas}`
);
assert.strictEqual(
  aula01Cex.horasEstudadas,
  0,
  `Aula 01 não deve receber horas de flashcards. Obtido: ${aula01Cex.horasEstudadas}`
);
console.log('  ✅ Aulas do edital 100% blindadas contra contaminação de Flashcards.');

// 2. Validar que sessões do TCU Local acumulam monotônica e cumulativamente nos tópicos (Multiciclos)
console.log('\n2. Testando acumulação cumulativa por tópico em múltiplos ciclos...');

// Criação de aula com tópicos oficiais
const aulaComTopicos = {
  id: 'afo_01',
  numero: 1,
  titulo: 'Orçamento Público e LRF',
  horasEstudadas: 0,
  questoesResolvidas: 0,
  questoesAcertadas: 0,
  questoesErradas: 0,
  topicos: [
    { id: 'top_1', titulo: 'Princípios Orçamentários', ordem: 1, concluido: false },
    { id: 'top_2', titulo: 'Créditos Adicionais', ordem: 2, concluido: false }
  ]
};

const matAfo = {
  id: 'afo_dir_financeiro',
  nome: 'AFO e Direito Financeiro',
  sigla: 'AFO',
  cor: '#10B981',
  aulas: [aulaComTopicos]
};

// Ciclo 1: Estuda top_1 com 35 acertos e 15 erros
const logCiclo1 = {
  id: 'log_c1_001',
  data: '2026-10-01T10:00:00.000Z',
  materiaId: 'afo_dir_financeiro',
  aulaId: 'afo_01',
  duracaoMinutos: 90,
  questoesResolvidas: 50,
  questoesAcertadas: 35,
  questoesErradas: 15,
  tipo: 'Questões',
  topicosQuestoes: {
    top_1: { acertos: 35, erros: 15, resolvidas: 50, titulo: 'Princípios Orçamentários' }
  }
};

const matAposC1 = reconciliarAulasComHistoricoAtivo([matAfo], [logCiclo1]);
const top1AposC1 = matAposC1[0].aulas[0].topicos.find(t => t.id === 'top_1');
assert.strictEqual(top1AposC1.questoesResolvidas, 50, 'Ciclo 1: top_1 deve ter 50 questões');
assert.strictEqual(top1AposC1.questoesAcertadas, 35, 'Ciclo 1: top_1 deve ter 35 acertos');

// Ciclo 2: Reestuda top_1 no giro 2 com mais 37 acertos e 13 erros
const logCiclo2 = {
  id: 'log_c2_001',
  data: '2026-10-15T10:00:00.000Z',
  materiaId: 'afo_dir_financeiro',
  aulaId: 'afo_01',
  duracaoMinutos: 90,
  questoesResolvidas: 50,
  questoesAcertadas: 37,
  questoesErradas: 13,
  tipo: 'Questões',
  topicosQuestoes: {
    top_1: { acertos: 37, erros: 13, resolvidas: 50, titulo: 'Princípios Orçamentários' }
  }
};

const matAposC2 = reconciliarAulasComHistoricoAtivo([matAfo], [logCiclo1, logCiclo2]);
const top1AposC2 = matAposC2[0].aulas[0].topicos.find(t => t.id === 'top_1');

assert.strictEqual(
  top1AposC2.questoesResolvidas,
  100,
  `Multiciclos: top_1 deve acumular 50 + 50 = 100 questões. Obtido: ${top1AposC2.questoesResolvidas}`
);
assert.strictEqual(
  top1AposC2.questoesAcertadas,
  72,
  `Multiciclos: top_1 deve acumular 35 + 37 = 72 acertos. Obtido: ${top1AposC2.questoesAcertadas}`
);
assert.strictEqual(
  top1AposC2.questoesErradas,
  28,
  `Multiciclos: top_1 deve acumular 15 + 13 = 28 erros. Obtido: ${top1AposC2.questoesErradas}`
);
console.log('  ✅ Acumulação contínua multiciclos por tópico validada com exatidão matemática absoluta!');

// 3. Validar cálculo em calcularMetricasConsolidadas
console.log('\n3. Testando calcularMetricasConsolidadas com a aula acumulada...');
const metricas = calcularMetricasConsolidadas(matAposC2, [logCiclo1, logCiclo2], { hojeReferenciaStr: '2026-10-31' });
assert.strictEqual(metricas.geral.totalQuestoes, 100, 'Total de questões deve ser 100');
assert.strictEqual(metricas.geral.totalAcertos, 72, 'Total de acertos deve ser 72');
assert.strictEqual(metricas.geral.totalErros, 28, 'Total de erros deve ser 28');
assert.strictEqual(metricas.geral.taxaAcertoGeral, 72, 'Taxa global deve ser 72%');
console.log('  ✅ calcularMetricasConsolidadas perfeitamente integrado à acumulação multiciclos.');

console.log('\n🎉 TODOS OS TESTES DA FASE 16 PASSARAM COM SUCESSO!\n');
