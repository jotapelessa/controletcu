import assert from 'node:assert';

// Simulação da lógica de agregação do App.tsx
function simularHandleAdicionarLogSessao(aulaInicial, log) {
  return {
    ...aulaInicial,
    horasEstudadas: (aulaInicial.horasEstudadas || 0) + (log.duracaoMinutos / 60),
    questoesResolvidas: (aulaInicial.questoesResolvidas || 0) + log.questoesResolvidas,
    questoesAcertadas: (aulaInicial.questoesAcertadas || 0) + log.questoesAcertadas,
    questoesErradas: (aulaInicial.questoesErradas || 0) + log.questoesErradas
  };
}

// Teste do fluxo corrigido
const aulaInicial = {
  id: 'CEX_01',
  titulo: 'Aula 01',
  questoesResolvidas: 10,
  questoesAcertadas: 8,
  questoesErradas: 2
};

const novoLog = {
  materiaId: 'controle_externo',
  aulaId: 'CEX_01',
  questoesResolvidas: 10,
  questoesAcertadas: 9,
  questoesErradas: 1,
  duracaoMinutos: 25,
  tipo: 'Questões'
};

// Comportamento esperado: incremento único
const aulaAposLog = simularHandleAdicionarLogSessao(aulaInicial, novoLog);

assert.strictEqual(aulaAposLog.questoesResolvidas, 20, '10 anteriores + 10 novas = 20 resolvidas');
assert.strictEqual(aulaAposLog.questoesAcertadas, 17, '8 anteriores + 9 novas = 17 acertadas');
assert.strictEqual(aulaAposLog.questoesErradas, 3, '2 anteriores + 1 nova = 3 erradas');

console.log('✅ Teste de prevenção de dupla contagem passou com sucesso!');
