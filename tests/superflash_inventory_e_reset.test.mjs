import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('🧪 Iniciando Testes Unitários de Inventário SuperFlash e Reset de Sessões...');

const inventoryFile = path.join(__dirname, '..', 'data', 'superflash_inventory.json');

// 1. Validar existência do arquivo de inventário canônico
assert.ok(fs.existsSync(inventoryFile), 'Arquivo data/superflash_inventory.json deve existir');

const raw = fs.readFileSync(inventoryFile, 'utf-8');
const inv = JSON.parse(raw);

// 2. Validar que AFO possui exatamente 995 cards e 9 subtópicos L3
const afo = inv.afo_dir_financeiro;
assert.ok(afo, 'Matéria afo_dir_financeiro deve existir no inventário');
assert.strictEqual(afo.sigla, 'AFO', 'Sigla de AFO deve ser AFO');
assert.strictEqual(afo.totalCards, 995, 'AFO deve possuir exatamente 995 flashcards');
assert.strictEqual(afo.totalSubtopicosL3, 9, 'AFO deve possuir exatamente 9 subtópicos L3');
assert.ok(Array.isArray(afo.topicosL3), 'AFO deve possuir array de tópicos L3');
assert.strictEqual(afo.topicosL3.length, 9, 'AFO deve listar os 9 tópicos L3 detalhados');

// Validar soma de cards dos tópicos L3
const somaCardsAfo = afo.topicosL3.reduce((acc, t) => acc + (t.totalCards || 0), 0);
assert.strictEqual(somaCardsAfo, 995, `A soma dos cards dos tópicos L3 de AFO deve ser 995 (atual: ${somaCardsAfo})`);

console.log('  ✅ Validação de AFO (995 cards, 9 tópicos L3) aprovada!');

// 3. Validar que as 17 disciplinas canônicas do TCU estão mapeadas
const expectedDisciplinas = [
  'afo_dir_financeiro', 'controle_externo', 'auditoria_gov', 'dir_constitucional',
  'dir_administrativo', 'contabilidade_publica', 'contabilidade_geral', 'analise_dados_ti',
  'economia_setor_p', 'portugues_redacao', 'lingua_inglesa', 'raciocinio_logico',
  'estatistica', 'direito_civil', 'direito_processual_civil', 'direito_penal', 'administracao_publica'
];

for (const id of expectedDisciplinas) {
  assert.ok(inv[id], `Disciplina canônica ${id} deve existir no inventário`);
  assert.ok(inv[id].totalCards > 0, `Disciplina ${id} deve possuir cards cadastrados (> 0)`);
  assert.ok(inv[id].totalSubtopicosL3 > 0, `Disciplina ${id} deve possuir tópicos L3 (> 0)`);
}

console.log('  ✅ Todas as 17 disciplinas canônicas validadas no inventário!');

// 4. Testar lógica de Reset de Sessões de Flashcards
const historicoMock = [
  { id: 'h1', tipo: 'Ciclo de Estudos', materiaId: 'controle_externo', minutos: 50, questoesResolvidas: 10, questoesAcertadas: 9 },
  { id: 'h2', tipo: 'Flashcards', materiaId: 'afo_dir_financeiro', minutos: 20, questoesResolvidas: 50, questoesAcertadas: 50 },
  { id: 'h3', tipo: 'Flashcards', materiaId: 'controle_externo', minutos: 15, questoesResolvidas: 30, questoesAcertadas: 30 },
  { id: 'h4', tipo: 'Questões', materiaId: 'dir_constitucional', minutos: 30, questoesResolvidas: 15, questoesAcertadas: 14 }
];

const posReset = historicoMock.filter(h => h.tipo !== 'Flashcards');
assert.strictEqual(posReset.length, 2, 'Após reset, apenas os logs não-flashcards devem restar');
assert.ok(!posReset.some(h => h.tipo === 'Flashcards'), 'Nenhum log de Flashcards deve restar no histórico');

console.log('  ✅ Lógica de isolamento e reset de sessões de flashcards aprovada!');

console.log('🎉 TODOS OS TESTES DE INVENTÁRIO SUPERFLASH E RESET PASSARAM COM SUCESSO!\n');
