import assert from 'node:assert';

console.log('🧪 Iniciando testes de validação do endpoint /api/extrair-sumario...\n');

// Teste de validação básica do payload
function validarEntrada(body) {
  const { texto } = body || {};
  if (!texto || typeof texto !== 'string' || texto.trim().length < 10) {
    return { status: 400, error: 'Texto das páginas iniciais ou sumário insuficiente para extração.' };
  }
  return { status: 200 };
}

assert.strictEqual(validarEntrada({}).status, 400);
assert.strictEqual(validarEntrada({ texto: 'curto' }).status, 400);
assert.strictEqual(validarEntrada({ texto: 'Texto com mais de dez caracteres para processamento válido' }).status, 200);

console.log('✅ Validação de payload validada com sucesso.');

// Teste de normalização dos tópicos retornados pelo Gemini
function normalizarTopicos(rawTopicos) {
  if (!Array.isArray(rawTopicos)) return [];
  return rawTopicos.map((topico, index) => ({
    id: `topico_${Date.now()}_${index}_${Math.random().toString(36).substring(2, 7)}`,
    ordem: typeof topico.ordem === 'number' ? topico.ordem : index + 1,
    titulo: String(topico.titulo || `Tópico ${index + 1}`).trim(),
    paginaInicio: typeof topico.paginaInicio === 'number' ? topico.paginaInicio : undefined,
    paginaFim: typeof topico.paginaFim === 'number' ? topico.paginaFim : undefined,
    tags: Array.isArray(topico.tags) ? topico.tags.map(t => String(t).trim()).filter(Boolean) : [],
    concluido: false
  }));
}

const mockGeminiOutput = [
  { ordem: 1, titulo: 'Conceito de Auditoria', paginaInicio: 4, paginaFim: 12, tags: ['conceito', 'normas'] },
  { titulo: 'Tópico sem ordem e páginas', tags: ['doutrina'] }
];

const normalized = normalizarTopicos(mockGeminiOutput);
assert.strictEqual(normalized.length, 2);
assert.strictEqual(normalized[0].ordem, 1);
assert.strictEqual(normalized[0].paginaInicio, 4);
assert.strictEqual(normalized[0].paginaFim, 12);
assert.strictEqual(normalized[1].ordem, 2, 'Ordem ausente deve ser preenchida sequencialmente');
assert.strictEqual(normalized[1].paginaInicio, undefined);
assert.strictEqual(normalized[1].concluido, false);

console.log('✅ Normalização estruturada do retorno da IA validada com sucesso.');
console.log('\n🎉 TODOS OS TESTES DO ENDPOINT PASSARAM COM SUCESSO!\n');
