import assert from 'node:assert';
import { ajustarEMesclarMaterias, MATERIAS_PADRAO } from '../src/data.js';
import { parseNotebookLMSumario, formatarTopicosParaMarkdown } from '../src/utils/sumarioParser.js';

console.log('🧪 Iniciando Testes Unitários de Edição de Índices, Markdown e Merge de Matérias...\n');

// =========================================================================
// TESTE 1: Preservação de dados customizados em ajustarEMesclarMaterias
// =========================================================================
console.log('1. Testando ajustarEMesclarMaterias...');

// Simular matéria com aula alterada pelo usuário:
// - Título customizado
// - Tópicos e tags customizados
// - Aula extra customizada (ex: Aula 99)
const materiaUsuario = {
  id: 'controle_externo',
  nome: 'Controle Externo',
  sigla: 'CEX',
  cor: '#3b82f6',
  metaAcertos: 90,
  aulas: [
    {
      id: 'CEX_00',
      numero: 0,
      titulo: 'Aula 00 - Título Customizado pelo Usuário',
      status: 'Concluído',
      questoesResolvidas: 25,
      questoesAcertadas: 24,
      questoesErradas: 1,
      horasEstudadas: 3.5,
      tags: ['meu_tag_personalizado', 'auditoria'],
      topicos: [
        {
          id: 'top_custom_1',
          ordem: 1,
          titulo: 'Conceito Fundamental de Controle Externo',
          paginaInicio: 5,
          paginaFim: 18,
          tags: ['cf88', 'tcu'],
          concluido: true
        },
        {
          id: 'top_custom_2',
          ordem: 2,
          titulo: 'Eficácia das Decisões do TCU',
          paginaInicio: 19,
          paginaFim: 32,
          tags: ['titulo_executivo'],
          concluido: false
        }
      ]
    },
    // Aula extra customizada
    {
      id: 'CEX_99',
      numero: 99,
      titulo: 'Aula 99 - Jurisprudência Atualizada do Plenário TCU',
      status: 'Não Iniciado',
      questoesResolvidas: 0,
      questoesAcertadas: 0,
      questoesErradas: 0,
      horasEstudadas: 0,
      tags: ['jurisprudencia', 'plenario'],
      topicos: [
        {
          id: 'top_99_1',
          ordem: 1,
          titulo: 'Acórdãos Relevantes de 2025/2026',
          paginaInicio: 1,
          paginaFim: 50,
          tags: ['acordaos'],
          concluido: false
        }
      ]
    }
  ]
};

// Matéria customizada inteira criada pelo usuário (não existente em MATERIAS_PADRAO)
const materiaCustomizadaExtra = {
  id: 'materia_discursiva',
  nome: 'Discursivas e Peças Técnicas TCU',
  sigla: 'DISC',
  cor: '#10b981',
  metaAcertos: 95,
  aulas: [
    {
      id: 'DISC_01',
      numero: 1,
      titulo: 'Elaboração de Relatório e Voto',
      status: 'Em Vídeo',
      questoesResolvidas: 5,
      questoesAcertadas: 5,
      questoesErradas: 0,
      horasEstudadas: 2,
      topicos: []
    }
  ]
};

const materiasMescladas = ajustarEMesclarMaterias([materiaUsuario, materiaCustomizadaExtra]);

// Verificações
const matCex = materiasMescladas.find(m => m.id === 'controle_externo');
assert.ok(matCex, 'Controle Externo deve existir após merge');

const aula00 = matCex.aulas.find(a => a.numero === 0);
assert.ok(aula00, 'Aula 00 deve existir');
assert.strictEqual(aula00.titulo, 'Aula 00 - Título Customizado pelo Usuário', 'Título customizado deve ser preservado');
assert.strictEqual(aula00.topicos.length, 2, 'Tópicos customizados devem ser preservados');
assert.strictEqual(aula00.topicos[0].titulo, 'Conceito Fundamental de Controle Externo');
assert.strictEqual(aula00.topicos[0].concluido, true);
assert.ok(aula00.tags.includes('meu_tag_personalizado'), 'Tags customizadas da aula devem ser preservadas');

// Verificar aula extra customizada (Aula 99)
const aula99 = matCex.aulas.find(a => a.numero === 99);
assert.ok(aula99, 'Aula 99 extra customizada pelo usuário deve ser preservada');
assert.strictEqual(aula99.titulo, 'Aula 99 - Jurisprudência Atualizada do Plenário TCU');
assert.strictEqual(aula99.topicos.length, 1);

// Verificar matéria customizada extra (materia_discursiva)
const matDisc = materiasMescladas.find(m => m.id === 'materia_discursiva');
assert.ok(matDisc, 'Matéria customizada extra deve ser preservada após o merge');
assert.strictEqual(matDisc.sigla, 'DISC');
assert.strictEqual(matDisc.aulas.length, 1);

console.log('  ✅ ajustarEMesclarMaterias preservou títulos customizados, tópicos, tags, aulas extras e matérias customizadas.');

// =========================================================================
// TESTE 2: formatarTopicosParaMarkdown e Roundtrip com parseNotebookLMSumario
// =========================================================================
console.log('\n2. Testando formatarTopicosParaMarkdown e roundtrip com parser...');

const aulaParaFormatar = {
  numero: 3,
  titulo: 'Auditoria Governamental e Técnicas de Fiscalização',
  tags: ['auditoria', 'tcu', 'nbc'],
  topicos: [
    {
      id: 'top_1',
      ordem: 1,
      titulo: 'Matriz de Planejamento e Procedimentos Analíticos',
      paginaInicio: 10,
      paginaFim: 28,
      tags: ['planejamento', 'procedimentos'],
      concluido: false
    },
    {
      id: 'top_2',
      ordem: 2,
      titulo: 'Matriz de Achados e Matriz de Responsabilização',
      paginaInicio: 29,
      paginaFim: 45,
      tags: ['achados', 'responsabilizacao'],
      concluido: true
    }
  ]
};

const markdownGerado = formatarTopicosParaMarkdown(aulaParaFormatar);
assert.ok(markdownGerado.includes('# Aula 03: Auditoria Governamental e Técnicas de Fiscalização'));
assert.ok(markdownGerado.includes('Tags gerais: auditoria, tcu, nbc'));
assert.ok(markdownGerado.includes('- [Páginas 10-28] Matriz de Planejamento e Procedimentos Analíticos #planejamento #procedimentos'));
assert.ok(markdownGerado.includes('- [Páginas 29-45] Matriz de Achados e Matriz de Responsabilização #achados #responsabilizacao'));

// Roundtrip: parse back
const reparsed = parseNotebookLMSumario(markdownGerado, 3);
assert.strictEqual(reparsed.length, 1);
assert.strictEqual(reparsed[0].numero, 3);
assert.strictEqual(reparsed[0].titulo, 'Auditoria Governamental e Técnicas de Fiscalização');
assert.strictEqual(reparsed[0].topicos.length, 2);
assert.strictEqual(reparsed[0].topicos[0].paginaInicio, 10);
assert.strictEqual(reparsed[0].topicos[0].paginaFim, 28);
assert.strictEqual(reparsed[0].topicos[0].titulo, 'Matriz de Planejamento e Procedimentos Analíticos');
assert.ok(reparsed[0].topicos[0].tags.includes('planejamento'));
assert.strictEqual(reparsed[0].topicos[1].paginaInicio, 29);
assert.strictEqual(reparsed[0].topicos[1].paginaFim, 45);

console.log('  ✅ formatarTopicosParaMarkdown gerou Markdown limpo e o parseNotebookLMSumario realizou o roundtrip perfeito.');

// =========================================================================
// TESTE 3: Suporte a Task Lists Markdown (- [x] e - [ ])
// =========================================================================
console.log('\n3. Testando suporte a Checkboxes de Tarefas Markdown (- [x] e - [ ])...');

const markdownComCheckboxes = `
# Aula 05: Orçamento Público
Tags: orcamento, lrf
- [x] [Páginas 1-15] Princípios Orçamentários Constitucionais #principios
- [ ] [Páginas 16-30] Créditos Adicionais e Retificações #creditos
- [X] [Página 31] Restos a Pagar e Despesas de Exercícios Anteriores
`;

const parsedCheckboxes = parseNotebookLMSumario(markdownComCheckboxes, 5);
assert.strictEqual(parsedCheckboxes.length, 1);
assert.strictEqual(parsedCheckboxes[0].topicos.length, 3);
assert.strictEqual(parsedCheckboxes[0].topicos[0].concluido, true, 'Tópico 1 com [x] deve estar concluido: true');
assert.strictEqual(parsedCheckboxes[0].topicos[0].titulo, 'Princípios Orçamentários Constitucionais', 'Título deve vir sem [x]');
assert.strictEqual(parsedCheckboxes[0].topicos[1].concluido, false, 'Tópico 2 com [ ] deve estar concluido: false');
assert.strictEqual(parsedCheckboxes[0].topicos[1].titulo, 'Créditos Adicionais e Retificações', 'Título deve vir sem [ ]');
assert.strictEqual(parsedCheckboxes[0].topicos[2].concluido, true, 'Tópico 3 com [X] maiúsculo deve estar concluido: true');
assert.strictEqual(parsedCheckboxes[0].topicos[2].paginaInicio, 31);

console.log('  ✅ Checkboxes de tarefas markdown ([x] e [ ]) foram detectados e os títulos foram limpos perfeitamente.');

// =========================================================================
// TESTE 4: Deduplicação de Aulas e Matérias Customizadas Extras no Merge
// =========================================================================
console.log('\n4. Testando deduplicação no merge de matérias...');

const materiaComDuplicatas = {
  id: 'controle_externo',
  nome: 'Controle Externo',
  sigla: 'CEX',
  cor: '#3b82f6',
  metaAcertos: 90,
  aulas: [
    { id: 'CEX_99', numero: 99, titulo: 'Aula 99 Extra', status: 'Concluído' },
    { id: 'CEX_99', numero: 99, titulo: 'Aula 99 Extra Duplicada', status: 'Concluído' }
  ]
};

const materiaExtraDuplicada1 = { id: 'extra_1', nome: 'Extra 1', sigla: 'EX1', aulas: [] };
const materiaExtraDuplicada2 = { id: 'extra_1', nome: 'Extra 1 Duplicada', sigla: 'EX1', aulas: [] };

const mergeComDuplicatas = ajustarEMesclarMaterias([materiaComDuplicatas, materiaExtraDuplicada1, materiaExtraDuplicada2]);
const cexResultado = mergeComDuplicatas.find(m => m.id === 'controle_externo');
const aulas99 = cexResultado.aulas.filter(a => a.numero === 99);
assert.strictEqual(aulas99.length, 1, 'Aula customizada extra duplicada deve ser filtrada para 1 única');

const extras1 = mergeComDuplicatas.filter(m => m.id === 'extra_1');
assert.strictEqual(extras1.length, 1, 'Matéria customizada duplicada deve ser filtrada para 1 única');

console.log('  ✅ Deduplicação de aulas e matérias customizadas extras funcionando perfeitamente.');

console.log('\n🎉 TODOS OS TESTES DE EDIÇÃO DE ÍNDICES E MERGE PASSARAM COM 100% DE SUCESSO!\n');

