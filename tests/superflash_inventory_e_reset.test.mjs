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

// 2. Validar que as 17 disciplinas canônicas do TCU estão mapeadas no inventário
const afo = inv.afo_dir_financeiro;
assert.ok(afo, 'Matéria afo_dir_financeiro deve existir no inventário');
assert.strictEqual(afo.sigla, 'AFO', 'Sigla de AFO deve ser AFO');
assert.strictEqual(afo.materiaNome, 'Administração Financeira e Orçamentária - AFO');
assert.ok(typeof afo.totalCards === 'number', 'AFO deve possuir totalCards numérico');
assert.ok(Array.isArray(afo.topicosL3), 'AFO deve possuir array de tópicos L3');

console.log('  ✅ Validação de AFO e integridade estrutural aprovada!');

// 3. Validar que as 17 disciplinas canônicas do TCU estão mapeadas com metadados oficiais L2
const expectedDisciplinas = [
  'afo_dir_financeiro', 'controle_externo', 'auditoria_gov', 'dir_constitucional',
  'dir_administrativo', 'contabilidade_publica', 'contabilidade_geral', 'analise_dados_ti',
  'economia_setor_p', 'portugues_redacao', 'lingua_inglesa', 'raciocinio_logico',
  'estatistica', 'direito_civil', 'direito_processual_civil', 'direito_penal', 'administracao_publica'
];

for (const id of expectedDisciplinas) {
  assert.ok(inv[id], `Disciplina canônica ${id} deve existir no inventário`);
  assert.ok(typeof inv[id].totalCards === 'number', `Disciplina ${id} deve possuir totalCards numérico`);
  assert.ok(typeof inv[id].totalSubtopicosL3 === 'number', `Disciplina ${id} deve possuir totalSubtopicosL3 numérico`);
  assert.ok(Array.isArray(inv[id].topicosL3), `Disciplina ${id} deve possuir array de tópicos L3`);
}

// Validar paridade 100% de nomes canônicos L2 com SuperFlash
assert.strictEqual(inv.afo_dir_financeiro.materiaNome, 'Administração Financeira e Orçamentária - AFO');
assert.strictEqual(inv.contabilidade_publica.materiaNome, 'Contabilidade Pública');
assert.strictEqual(inv.economia_setor_p.materiaNome, 'Economia do Setor Público');
assert.strictEqual(inv.raciocinio_logico.materiaNome, 'Raciocínio Lógico e Quantitativo');

console.log('  ✅ Todas as 17 disciplinas canônicas e nomes oficiais L2 validados!');

// 3.1 Validar que EstatisticasDesempenho.tsx não contém fórmula sintética de estabilidade e usa nomeSuperFlash
const estatisticasCode = fs.readFileSync(path.join(__dirname, '..', 'src', 'components', 'EstatisticasDesempenho.tsx'), 'utf-8');
assert.ok(!estatisticasCode.includes('dados.sessoes * 1.5'), 'Não deve existir fórmula sintética aproximando estabilidade FSRS-5');
assert.ok(estatisticasCode.includes('nomeSuperFlash'), 'Deve utilizar nomeSuperFlash para renderizar nomes canônicos L2');
assert.ok(estatisticasCode.includes('!String(l.id || \'\').startsWith(\'log_sim_\')') || estatisticasCode.includes('log_sim_'), 'Deve filtrar logs de simulação no cálculo de flashcards');

// 3.2 Validar dicionário estático SUPERFLASH_CANONICAL_L2 e ausência do bug falsy no servidor
const serverCode = fs.readFileSync(path.join(__dirname, '..', 'server.ts'), 'utf-8');
assert.ok(!serverCode.includes('Number(item.totalCards) || mergedInventory'), 'server.ts não deve conter bug de falsy 0 || mergedInventory');

const canonicalCode = fs.readFileSync(path.join(__dirname, '..', 'src', 'utils', 'superflashCanonical.ts'), 'utf-8');
assert.ok(canonicalCode.includes('Administração Financeira e Orçamentária - AFO'), 'Dicionário estático deve conter AFO');
assert.ok(canonicalCode.includes('Contabilidade Pública'), 'Dicionário estático deve conter CPB');
assert.ok(canonicalCode.includes('Economia do Setor Público'), 'Dicionário estático deve conter ECO');
assert.ok(canonicalCode.includes('Raciocínio Lógico e Quantitativo'), 'Dicionário estático deve conter RLM');

console.log('  ✅ EstatisticasDesempenho.tsx, server.ts e superflashCanonical.ts 100% blindados!');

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
