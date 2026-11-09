import assert from 'node:assert';
import { isLogTcuLocal, calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';
import { MATERIAS_PADRAO } from '../src/data.ts';

console.log('🧪 Iniciando Testes Unitários de Isolamento dos 3 Pilares de Estudo...\n');

// 1. Validar função de filtragem isLogTcuLocal
console.log('1. Testando discriminador isLogTcuLocal...');

const logLocalTeoria = {
  id: 'sess_1',
  tipo: 'Teoria',
  materiaId: 'controle_externo',
  duracaoMinutos: 60,
  questoesResolvidas: 10,
  questoesAcertadas: 9
};

const logFlashcardsSuperflash = {
  id: 'superflash_1794230000000_abcde',
  tipo: 'Flashcards',
  materiaId: 'controle_externo',
  duracaoMinutos: 120,
  questoesResolvidas: 500,
  questoesAcertadas: 480,
  comentarios: 'SuperFlash TCU FSRS-5: 500 cards revisados'
};

const logQConcursos = {
  id: 'qc_1794230000000_12345',
  tipo: 'Questões',
  materiaId: 'controle_externo',
  duracaoMinutos: 4,
  questoesResolvidas: 2,
  questoesAcertadas: 2,
  comentarios: 'QConcursos Q99999: [Cebraspe] Controle Externo'
};

assert.strictEqual(isLogTcuLocal(logLocalTeoria), true, 'Log local de teoria deve ser aceito');
assert.strictEqual(isLogTcuLocal(logFlashcardsSuperflash), false, 'Log de Flashcards deve ser isolado do TCU Local');
assert.strictEqual(isLogTcuLocal(logQConcursos), false, 'Log do QConcursos deve ser isolado do TCU Local');
console.log('  ✅ isLogTcuLocal validado: isola rigorosamente Flashcards e QConcursos.');

// 2. Validar que calcularMetricasConsolidadas não inflaciona o Painel com Flashcards
console.log('\n2. Testando imunidade a inflação em calcularMetricasConsolidadas...');

const historicoMisto = [
  logLocalTeoria,
  logFlashcardsSuperflash,
  logQConcursos
];

const metricas = calcularMetricasConsolidadas(MATERIAS_PADRAO, historicoMisto, { hojeReferenciaStr: '2026-11-09' });

// O cálculo do Painel deve considerar APENAS logLocalTeoria (10 Q, 9 A, 1h)
const matCex = metricas.porMateria.find(m => m.id === 'controle_externo');
assert.ok(matCex, 'Matéria controle_externo deve estar presente');

assert.strictEqual(
  matCex.questoes,
  10,
  `Matéria CEX deve computar 10 questões do ciclo local, e não as 510 dos flashcards/QC. Obtido: ${matCex.questoes}`
);
assert.strictEqual(
  matCex.acertos,
  9,
  `Matéria CEX deve computar 9 acertos do ciclo local. Obtido: ${matCex.acertos}`
);
assert.strictEqual(
  metricas.geral.totalQuestoes,
  10,
  `Total Geral deve ser 10 questões, blindado contra os 500 flashcards. Obtido: ${metricas.geral.totalQuestoes}`
);

console.log('  ✅ calcularMetricasConsolidadas imune a contaminação: Painel 100% blindado.');

console.log('\n🎉 TODOS OS TESTES DE ISOLAMENTO DOS 3 PILARES PASSARAM COM SUCESSO!\n');
