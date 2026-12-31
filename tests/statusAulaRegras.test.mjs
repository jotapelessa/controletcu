import assert from 'node:assert';

function determinarNovoStatusAula(statusAtual, log, novasQuestResolv, novasQuestAcertadas, updateExplicit) {
  let novoStatus = statusAtual;

  if (updateExplicit?.status) {
    novoStatus = updateExplicit.status;
  } else if (log.progressoPercentual !== undefined && log.progressoPercentual >= 100) {
    novoStatus = 'Concluído';
  } else if (statusAtual === 'Concluído') {
    // Preservar conclusão
    novoStatus = 'Concluído';
  } else if (log.tipo === 'Teoria (PDF)') {
    novoStatus = 'Lendo PDF';
  } else if (log.tipo === 'Vídeo') {
    novoStatus = 'Em Vídeo';
  } else if (log.tipo === 'Revisão' || log.tipo === 'Flashcards') {
    novoStatus = 'Em Revisão';
  } else if (log.tipo === 'Questões' && novasQuestResolv >= 10) {
    const taxa = novasQuestResolv > 0 ? (novasQuestAcertadas / novasQuestResolv) : 0;
    if (taxa >= 0.70) {
      novoStatus = 'Concluído';
    }
  }

  if (!updateExplicit?.status && log.questoesResolvidas > 0 && novasQuestResolv >= 15 && (novasQuestAcertadas / novasQuestResolv) >= 0.7) {
    novoStatus = 'Concluído';
  }

  return novoStatus;
}

// Teste 1: Aula já concluída recebendo log de Revisão -> deve continuar Concluído
const t1 = determinarNovoStatusAula('Concluído', { tipo: 'Revisão' }, 0, 0);
assert.strictEqual(t1, 'Concluído', 'Aula concluída NÃO deve ser rebaixada para Em Revisão');

// Teste 2: 10 questões resolvidas com 0 acertos -> NÃO deve concluir a aula
const t2 = determinarNovoStatusAula('Não Iniciado', { tipo: 'Questões', questoesResolvidas: 10 }, 10, 0);
assert.notStrictEqual(t2, 'Concluído', '10 questões com 0 acertos não deve concluir a aula');

// Teste 3: 10 questões resolvidas com 8 acertos (80% >= 70%) -> DEVE concluir a aula
const t3 = determinarNovoStatusAula('Não Iniciado', { tipo: 'Questões', questoesResolvidas: 10 }, 10, 8);
assert.strictEqual(t3, 'Concluído', '10 questões com 80% de acerto deve concluir a aula');

console.log('✅ Testes de regras de status de aula passaram com sucesso!');
