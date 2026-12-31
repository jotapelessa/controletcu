import assert from 'node:assert';
import { MATERIAS_PADRAO, ajustarEMesclarMaterias } from '../src/data.ts';
import { parseNotebookLMSumario } from '../src/utils/sumarioParser.ts';

console.log('🧪 Iniciando Testes Unitários de Organização Multi-Professor e Persistência de Tópicos...\n');

// =========================================================================
// TESTE 1: Invariância de Edital (17 Matérias e 299 Aulas)
// =========================================================================
console.log('1. Validando contagem total de matérias e aulas no edital...');
assert.strictEqual(MATERIAS_PADRAO.length, 17, 'Deve haver exatamente 17 matérias oficiais');
const totalAulas = MATERIAS_PADRAO.reduce((acc, m) => acc + m.aulas.length, 0);
assert.strictEqual(totalAulas, 299, `O total geral de aulas deve ser rigorosamente 299. Encontrado: ${totalAulas}`);
const cgeMat = MATERIAS_PADRAO.find(m => m.id === 'contabilidade_geral');
assert.ok(cgeMat && cgeMat.aulas.length === 24, 'Contabilidade Geral (CGE) deve ter exatamente 24 aulas (Aula 00 a Aula 23)');
assert.strictEqual(cgeMat.aulas[0].id, 'CGE_00');
assert.strictEqual(cgeMat.aulas[23].id, 'CGE_23');
console.log(`   ✔ 17 matérias e exatamente 299 aulas confirmadas (CGE=24).`);

// =========================================================================
// TESTE 2: Mapeamento de Professores em Direito Constitucional
// =========================================================================
console.log('2. Validando segregação de professores em Direito Constitucional (35 aulas)...');
const constMat = MATERIAS_PADRAO.find(m => m.id === 'dir_constitucional');
assert.ok(constMat, 'Matéria dir_constitucional deve existir');
assert.strictEqual(constMat.aulas.length, 35, 'Direito Constitucional deve ter exatamente 35 aulas');

// Aulas 00 a 14: Prof. Ricardo Vale e Profa. Nádia Carolina (15 aulas)
const ricardoNadiaAulas = constMat.aulas.slice(0, 15);
assert.strictEqual(ricardoNadiaAulas.length, 15, 'Prof. Ricardo Vale e Profa. Nádia Carolina devem ter 15 aulas');
ricardoNadiaAulas.forEach((a, i) => {
  assert.strictEqual(a.numero, i, `Aula ${a.id} deve ter número ${i}`);
  assert.strictEqual(a.professor, 'Prof. Ricardo Vale e Profa. Nádia Carolina', `Aula ${a.id} deve ser do Prof. Ricardo Vale e Profa. Nádia Carolina`);
  assert.strictEqual(a.modulo, 'Ricardo Vale & Nádia Carolina', `Aula ${a.id} deve ter módulo Ricardo Vale & Nádia Carolina`);
});

// Aulas 15 a 34: Prof. João Trindade (20 aulas)
const joaoTrindadeAulas = constMat.aulas.slice(15, 35);
assert.strictEqual(joaoTrindadeAulas.length, 20, 'Prof. João Trindade deve ter 20 aulas');
joaoTrindadeAulas.forEach((a, i) => {
  assert.strictEqual(a.numero, i + 15, `Aula ${a.id} deve ter número ${i + 15}`);
  assert.strictEqual(a.professor, 'Prof. João Trindade', `Aula ${a.id} deve ser do Prof. João Trindade`);
  assert.strictEqual(a.modulo, 'João Trindade', `Aula ${a.id} deve ter módulo João Trindade`);
});
console.log('   ✔ Direito Constitucional: 15 aulas Ricardo Vale & Nádia Carolina + 20 aulas João Trindade validadas com sucesso.');

// =========================================================================
// TESTE 3: Mapeamento de Professores em Direito Administrativo
// =========================================================================
console.log('3. Validando segregação de professores em Direito Administrativo (46 aulas)...');
const admMat = MATERIAS_PADRAO.find(m => m.id === 'dir_administrativo');
assert.ok(admMat, 'Matéria dir_administrativo deve existir');
assert.strictEqual(admMat.aulas.length, 46, 'Direito Administrativo deve ter exatamente 46 aulas');

// Aulas 1 a 22: Prof. Herbert Almeida
const herbertAulas = admMat.aulas.slice(0, 22);
assert.strictEqual(herbertAulas.length, 22, 'Prof. Herbert Almeida deve ter 22 aulas');
herbertAulas.forEach((a, i) => {
  assert.strictEqual(a.numero, i + 1, `Aula ${a.id} deve ter número ${i + 1}`);
  assert.strictEqual(a.professor, 'Prof. Herbert Almeida', `Aula ${a.id} deve ser do Prof. Herbert Almeida`);
  assert.strictEqual(a.modulo, 'Herbert Almeida', `Aula ${a.id} deve ter módulo Herbert Almeida`);
});

// Aulas 23 a 46: Prof. Antônio Daud Jr
const daudAulas = admMat.aulas.slice(22, 46);
assert.strictEqual(daudAulas.length, 24, 'Prof. Antônio Daud Jr deve ter 24 aulas');
daudAulas.forEach((a, i) => {
  assert.strictEqual(a.numero, i + 23, `Aula ${a.id} deve ter número ${i + 23}`);
  assert.strictEqual(a.professor, 'Prof. Antônio Daud Jr', `Aula ${a.id} deve ser do Prof. Antônio Daud Jr`);
  assert.strictEqual(a.modulo, 'Antônio Daud Jr', `Aula ${a.id} deve ter módulo Antônio Daud Jr`);
});
console.log('   ✔ Direito Administrativo: 22 aulas Herbert Almeida + 24 aulas Antônio Daud Jr validadas com sucesso.');

// =========================================================================
// TESTE 4: Blindagem da Persistência de Tópicos em ajustarEMesclarMaterias
// =========================================================================
console.log('4. Validando blindagem de tópicos contra sobrescrita indevida por dados vazios...');
const topicosSalvos = [
  { id: 'top_1', ordem: 1, titulo: 'Controle Difuso', tags: ['stf'], concluido: true },
  { id: 'top_2', ordem: 2, titulo: 'Ações Diretas', tags: ['adi'], concluido: false }
];

// Matéria local com tópicos na Aula 16 (João Trindade)
const materiaComTopicos = {
  ...constMat,
  aulas: constMat.aulas.map(a => a.numero === 16 ? { ...a, topicos: topicosSalvos } : a)
};

// Cenário A: pacote recebido não possui tópicos na Aula 16
const pacoteSemTopicos = {
  ...constMat,
  aulas: constMat.aulas.map(a => a.numero === 16 ? { ...a, topicos: undefined } : a)
};

// Simulação da proteção implementada no App.tsx ao mesclar pacote recebido
const currentLocalMaterias = [materiaComTopicos];
const mergedIncoming = [pacoteSemTopicos].map((incMat) => {
  const localMat = currentLocalMaterias.find(m => m.id === incMat.id);
  if (!localMat || !incMat.aulas) return incMat;
  const mergedAulas = incMat.aulas.map((incAula) => {
    const localAula = localMat.aulas?.find(a => a.id === incAula.id || a.numero === incAula.numero);
    if (localAula?.topicos && localAula.topicos.length > 0 && (!incAula.topicos || incAula.topicos.length === 0)) {
      return {
        ...incAula,
        topicos: localAula.topicos,
        tags: (incAula.tags && incAula.tags.length > 0) ? incAula.tags : localAula.tags,
        sumarioRaw: incAula.sumarioRaw || localAula.sumarioRaw,
        professor: incAula.professor || localAula.professor,
        modulo: incAula.modulo || localAula.modulo
      };
    }
    return incAula;
  });
  return { ...incMat, aulas: mergedAulas };
});

const resultadoFinal = ajustarEMesclarMaterias(mergedIncoming);
const aula16Final = resultadoFinal.find(m => m.id === 'dir_constitucional')?.aulas.find(a => a.numero === 16);

assert.ok(aula16Final, 'Aula 16 deve existir');
assert.ok(aula16Final.topicos && aula16Final.topicos.length === 2, 'Tópicos da Aula 16 não podem ser apagados pelo pacote vazio');
assert.strictEqual(aula16Final.topicos[0].titulo, 'Controle Difuso');
assert.strictEqual(aula16Final.professor, 'Prof. João Trindade');
console.log('   ✔ Tópicos locais preservados intactos mesmo após recebimento de pacote vazio via LiveSync.');

// =========================================================================
// TESTE 5: Indexação Isolada de um Professor sem Afetar o Outro
// =========================================================================
console.log('5. Validando indexação de João Trindade sem alterar tópicos de Fábio Ramos...');

// Suponha que Fábio Ramos já tem tópicos na Aula 01
const topicosFabio = [
  { id: 'top_fr_1', ordem: 1, titulo: 'Conceito de Constituição', tags: ['doutrina'], concluido: true }
];

let estadoAulas = constMat.aulas.map(a => a.numero === 1 ? { ...a, topicos: topicosFabio } : a);

// Agora o usuário cola um sumário do NotebookLM de João Trindade:
// Trindade tem no texto Aula 01 (que equivale à aula 16 no sistema)
const markdownTrindade = `
# Aula 01: Teoria da Constituição e Poder Constituinte
- [Páginas 1-20] Poder Constituinte Originário #constituinte
- [Páginas 21-45] Limitações Materiais e Formais #clausulas_petreas
Tags gerais: direito constitucional, joao trindade
`;

// Quando o usuário seleciona "Prof. João Trindade", o offset automático é 15 (16 - 1)
const aulasParsedTrindade = parseNotebookLMSumario(markdownTrindade, undefined, 15);
assert.strictEqual(aulasParsedTrindade.length, 1);
assert.strictEqual(aulasParsedTrindade[0].numero, 16, 'A Aula 01 de João Trindade deve mapear para o número 16');

// Simular salvamento na matéria
const novasAulasAposIndexarTrindade = [...estadoAulas];
for (const aulaParsed of aulasParsedTrindade) {
  const idx = novasAulasAposIndexarTrindade.findIndex(a => a.numero === aulaParsed.numero);
  assert.ok(idx >= 0, 'Aula de destino 16 deve ser encontrada na grade');
  novasAulasAposIndexarTrindade[idx] = {
    ...novasAulasAposIndexarTrindade[idx],
    topicos: aulaParsed.topicos.map(t => ({
      id: `top_${aulaParsed.numero}_${t.ordem}`,
      ordem: t.ordem,
      titulo: t.titulo,
      tags: t.tags,
      concluido: false
    })),
    tags: Array.from(new Set([...(novasAulasAposIndexarTrindade[idx].tags || []), ...aulaParsed.tags]))
  };
}

// Verificar que a Aula 01 (Ricardo Vale & Nádia Carolina) permaneceu 100% intacta
const aula01Checagem = novasAulasAposIndexarTrindade.find(a => a.numero === 1);
assert.strictEqual(aula01Checagem.topicos.length, 1);
assert.strictEqual(aula01Checagem.topicos[0].titulo, 'Conceito de Constituição');
assert.strictEqual(aula01Checagem.professor, 'Prof. Ricardo Vale e Profa. Nádia Carolina');

// Verificar que a Aula 16 (João Trindade) recebeu os tópicos corretos
const aula16Checagem = novasAulasAposIndexarTrindade.find(a => a.numero === 16);
assert.strictEqual(aula16Checagem.topicos.length, 2);
assert.strictEqual(aula16Checagem.topicos[0].titulo, 'Poder Constituinte Originário');
assert.strictEqual(aula16Checagem.professor, 'Prof. João Trindade');

// Verificar que o total de aulas continua rigorosamente 35
assert.strictEqual(novasAulasAposIndexarTrindade.length, 35, 'Direito Constitucional deve continuar com 35 aulas');
console.log('   ✔ Isolamento completo entre docentes: Tópicos de Ricardo Vale & Nádia Carolina e João Trindade coexistem sem colisão.');

console.log('\n🎉 Todos os testes de Multi-Professor e Persistência de Tópicos passaram com sucesso!\n');
