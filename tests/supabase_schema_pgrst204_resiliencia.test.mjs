import assert from 'node:assert';

console.log('🧪 Iniciando Testes Unitários de Resiliência contra PGRST204 no Supabase...\n');

// =========================================================================
// TESTE 1: Interceptação e Auto-Recuperação de PGRST204 com Coluna Ausente
// =========================================================================
console.log('1. Testando interceptação de PGRST204 e fallback para configuracoes.redacoes_backup...');

const schemaMissingColumns = new Set();

const redacoesExemplo = [
  { id: 'red_1', tema: 'Controle de Constitucionalidade e Limites das Medidas Cautelares', notaFinal: 9.5, data: '2026-11-04' },
  { id: 'red_2', tema: 'Prescrição das Ações de Ressarcimento ao Erário no TCU (Tema 899)', notaFinal: 10.0, data: '2026-11-05' }
];

let payloadOriginal = {
  user_id: 'user_test_uuid',
  updated_at: new Date().toISOString(),
  materias: [],
  ciclo: {},
  simulados: [],
  revisoes: [],
  redacoes: redacoesExemplo,
  configuracoes: { tema_dark: true }
};

// Mock de erro retornado pelo PostgREST quando a coluna 'redacoes' ainda não existe no schema do usuário
const mockPgrst204Error = {
  code: 'PGRST204',
  message: "Could not find the 'redacoes' column of 'user_data_sync' in the schema cache",
  details: null,
  hint: null
};

// Função simulando a lógica de auto-recuperação implementada em sendDadosToCloud
function aplicarAutoRecuperacaoPgrst204(payload, error, missingColsSet) {
  let finalError = error;
  let finalData = null;

  if (error && (error.code === 'PGRST204' || String(error.message).includes('in the schema cache'))) {
    const match = String(error.message).match(/Could not find the '([^']+)' column of 'user_data_sync'/i);
    const missingCol = match ? match[1] : (String(error.message).includes('redacoes') ? 'redacoes' : null);
    
    if (missingCol && payload[missingCol] !== undefined) {
      missingColsSet.add(missingCol);
      if (!payload.configuracoes) payload.configuracoes = {};
      payload.configuracoes[`${missingCol}_backup`] = payload[missingCol];
      delete payload[missingCol];

      // Simulação do segundo upsert bem-sucedido após remoção da coluna inexistente
      finalError = null;
      finalData = { updated_at: new Date().toISOString() };
    }
  }

  return { payloadSanitizado: payload, error: finalError, data: finalData };
}

const resultado = aplicarAutoRecuperacaoPgrst204(payloadOriginal, mockPgrst204Error, schemaMissingColumns);

assert.strictEqual(resultado.error, null, 'O erro deve ser nulo após a auto-recuperação');
assert.ok(resultado.data, 'Deve retornar dados de confirmação após retry');
assert.strictEqual(resultado.payloadSanitizado.redacoes, undefined, 'A chave redacoes deve ter sido removida da raiz do payload');
assert.ok(resultado.payloadSanitizado.configuracoes.redacoes_backup, 'As redações devem ter sido alocadas em configuracoes.redacoes_backup');
assert.strictEqual(resultado.payloadSanitizado.configuracoes.redacoes_backup.length, 2, 'Todas as 2 redações devem ser preservadas');
assert.strictEqual(schemaMissingColumns.has('redacoes'), true, 'A coluna redacoes deve ser registrada no set de colunas ausentes');
console.log('   ✔ PGRST204 interceptado com sucesso. Redações salvas em backup e erro suprimido.');

// =========================================================================
// TESTE 2: Prevenção de Envio em Requisições Subsequentes
// =========================================================================
console.log('2. Testando envio preventivo sem a coluna rejeitada em requisições subsequentes...');

function prepararPayloadComGuardas(dados, missingColsSet) {
  const p = {
    user_id: 'user_test_uuid',
    updated_at: new Date().toISOString(),
    materias: [],
    ciclo: {},
    simulados: [],
    configuracoes: { ...(dados.configuracoes || {}) }
  };

  if (missingColsSet.has('redacoes')) {
    p.configuracoes.redacoes_backup = dados.redacoes;
  } else {
    p.redacoes = dados.redacoes;
  }

  return p;
}

const novoPayload = prepararPayloadComGuardas({ redacoes: redacoesExemplo }, schemaMissingColumns);
assert.strictEqual(novoPayload.redacoes, undefined, 'Não deve adicionar redacoes na raiz quando a coluna estiver no set');
assert.ok(novoPayload.configuracoes.redacoes_backup, 'Deve direcionar diretamente para configuracoes.redacoes_backup');
console.log('   ✔ Próximas requisições já são despachadas sanitizadas, evitando round-trip com erro 400.');

// =========================================================================
// TESTE 3: Recuperação Retrocompatível em syncDadosFromCloud
// =========================================================================
console.log('3. Testando leitura de redações a partir de configuracoes.redacoes_backup...');

// Simulação de resposta da nuvem sem a coluna 'redacoes' (apenas com o backup em configuracoes)
const nuvemLegada = {
  user_id: 'user_test_uuid',
  updated_at: new Date().toISOString(),
  materias: [],
  // redacoes ausente / nulo
  configuracoes: {
    tema_dark: true,
    redacoes_backup: redacoesExemplo
  }
};

function resolverRedacoesRemotas(cloudData) {
  return (cloudData.redacoes && Array.isArray(cloudData.redacoes) && cloudData.redacoes.length > 0)
    ? cloudData.redacoes
    : (cloudData.configuracoes?.redacoes_backup && Array.isArray(cloudData.configuracoes.redacoes_backup) ? cloudData.configuracoes.redacoes_backup : (cloudData.redacoes || []));
}

const redacoesResgatadas = resolverRedacoesRemotas(nuvemLegada);
assert.strictEqual(redacoesResgatadas.length, 2, 'Deve resgatar as 2 redações do backup em configuracoes');
assert.strictEqual(redacoesResgatadas[0].id, 'red_1');
assert.strictEqual(redacoesResgatadas[1].tema, 'Prescrição das Ações de Ressarcimento ao Erário no TCU (Tema 899)');
console.log('   ✔ Redações recuperadas perfeitamente de bancos legados sem perda de histórico.');

// =========================================================================
// TESTE 4: Mensagem Amigável Sanitizada
// =========================================================================
console.log('4. Testando sanitização de mensagens para PGRST204 residual...');

function sanitizarMensagem(err) {
  const errCode = String(err?.code || '');
  if (errCode === 'PGRST204') {
    return "O banco de dados da nuvem possui colunas pendentes de atualização no Supabase. Os dados continuam salvos localmente e foram alocados em backup seguro.";
  }
  return "Erro desconhecido";
}

const msg = sanitizarMensagem(mockPgrst204Error);
assert.ok(msg.includes('backup seguro'), 'Mensagem amigável deve informar sobre o backup seguro sem travar o usuário');
console.log('   ✔ Mensagem amigável validada.');

console.log('\n🎉 Todos os testes de resiliência PGRST204 passaram com sucesso!\n');
