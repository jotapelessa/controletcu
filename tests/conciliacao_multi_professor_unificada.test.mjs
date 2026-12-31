import assert from 'node:assert';
import { parseNotebookLMSumario, normalizarNomeProfessor } from '../src/utils/sumarioParser.ts';
import { MATERIAS_PADRAO } from '../src/data.ts';

console.log('🧪 Iniciando Teste de Conciliação Multi-Professor Unificada e Preservação de Tópicos...\n');

// 1. Testar Normalização dos Docentes
console.log('1️⃣ Validando função normalizarNomeProfessor...');
assert.strictEqual(normalizarNomeProfessor('Professor: Fábio Ramos'), 'Prof. Fábio Ramos');
assert.strictEqual(normalizarNomeProfessor('Prof. João Trindade'), 'Prof. João Trindade');
assert.strictEqual(normalizarNomeProfessor('Docente: Herbert Almeida'), 'Prof. Herbert Almeida');
assert.strictEqual(normalizarNomeProfessor('Antônio Daud Jr'), 'Prof. Antônio Daud Jr');
assert.strictEqual(normalizarNomeProfessor('Prof Daud'), 'Prof. Antônio Daud Jr');
console.log('  ✅ Normalização de nomes dos 4 professores aprovada.');

// 2. Testar parsing conjunto de Direito Constitucional (Fábio Ramos + João Trindade)
console.log('\n2️⃣ Testando parsing simultâneo de Direito Constitucional com 2 professores...');
const markdownConstitucionalConjunto = `
Professor: Fábio Ramos

# Aula 01: Teoria Geral da Constituição
- [Páginas 1-25] Conceito, Objeto e Elementos das Constituições #conceito #cf88
- [Páginas 26-50] Classificação das Constituições #classificacao
Tags gerais: constitucional, fabio ramos, teoria

# Aula 02: Princípios Fundamentais
- [Páginas 1-30] Fundamentos da República e Separação de Poderes #principios #art1
- [Páginas 31-48] Objetivos Fundamentais e Princípios das Relações Internacionais #art3 #art4
Tags gerais: republica, soberania

Professor: João Trindade

# Aula 01: Teoria da Constituição
- [Páginas 1-20] Sentidos sociológico, político e jurídico da Constituição #lassalle #schmitt #kelsen
- [Páginas 21-40] Constitucionalismo moderno e neoconstitucionalismo #neoconstitucionalismo
Tags gerais: doutrina, trindade

# Aula 02: Poder Constituinte
- [Páginas 1-35] Poder Constituinte Originário e Derivado #poderconstituinte
- [Páginas 36-60] Limitações materiais e formais à reforma constitucional #clausulaspétreas
Tags gerais: mutacao, reforma
`;

const parsedConstitucional = parseNotebookLMSumario(markdownConstitucionalConjunto);
console.log(`  Total de aulas detectadas: ${parsedConstitucional.length}`);
assert.strictEqual(parsedConstitucional.length, 4, 'Deveriam existir exatamente 4 aulas sem colisão de número 01/02');

// Validar Fábio Ramos
const aula1Fabio = parsedConstitucional[0];
assert.strictEqual(aula1Fabio.numeroDetectadoTexto, 1);
assert.strictEqual(aula1Fabio.professorDetectado, 'Prof. Fábio Ramos');
assert.strictEqual(aula1Fabio.topicos.length, 2);
assert.strictEqual(aula1Fabio.topicos[0].titulo, 'Conceito, Objeto e Elementos das Constituições');

const aula2Fabio = parsedConstitucional[1];
assert.strictEqual(aula2Fabio.numeroDetectadoTexto, 2);
assert.strictEqual(aula2Fabio.professorDetectado, 'Prof. Fábio Ramos');
assert.strictEqual(aula2Fabio.topicos.length, 2);

// Validar João Trindade
const aula1Trindade = parsedConstitucional[2];
assert.strictEqual(aula1Trindade.numeroDetectadoTexto, 1);
assert.strictEqual(aula1Trindade.professorDetectado, 'Prof. João Trindade');
assert.strictEqual(aula1Trindade.topicos.length, 2);
assert.strictEqual(aula1Trindade.topicos[0].titulo, 'Sentidos sociológico, político e jurídico da Constituição');

const aula2Trindade = parsedConstitucional[3];
assert.strictEqual(aula2Trindade.numeroDetectadoTexto, 2);
assert.strictEqual(aula2Trindade.professorDetectado, 'Prof. João Trindade');
assert.strictEqual(aula2Trindade.topicos.length, 2);
assert.strictEqual(aula2Trindade.topicos[1].titulo, 'Limitações materiais e formais à reforma constitucional');
console.log('  ✅ Ambas as aulas do Prof. Fábio Ramos e Prof. João Trindade preservadas sem colisões!');

// 3. Testar parsing conjunto de Direito Administrativo (Herbert Almeida + Antônio Daud Jr)
console.log('\n3️⃣ Testando parsing simultâneo de Direito Administrativo com Herbert Almeida e Antônio Daud Jr...');
const markdownAdministrativoConjunto = `
Professor: Herbert Almeida

# Aula 01: Princípios Administrativos
- [Páginas 1-20] Princípios expressos do Art. 37 LIMPE #limpe #cf88
- [Páginas 21-45] Princípios implícitos e proporcionalidade #razoabilidade
Tags gerais: principios, herbert

# Aula 02: Estado, governo e Administração Pública
- [Páginas 1-30] Sentidos de Administração Pública #orgaos
Tags gerais: administracao

Professor: Antônio Daud Jr

# Aula 01: Regime Jurídico Administrativo
- [Páginas 1-25] Supremacia e Indisponibilidade do Interesse Público #supremacia #daud
- [Páginas 26-55] Prerrogativas e sujeições administrativas #regime
Tags gerais: daud, rja

# Aula 02: Introdução ao Direito Administrativo
- [Páginas 1-35] Fontes do Direito Administrativo e Sistemas Administrativos #fontes
Tags gerais: contencioso
`;

const parsedAdministrativo = parseNotebookLMSumario(markdownAdministrativoConjunto);
console.log(`  Total de aulas detectadas: ${parsedAdministrativo.length}`);
assert.strictEqual(parsedAdministrativo.length, 4, 'Deveriam existir 4 aulas distintas de Herbert e Daud');
assert.strictEqual(parsedAdministrativo[0].professorDetectado, 'Prof. Herbert Almeida');
assert.strictEqual(parsedAdministrativo[1].professorDetectado, 'Prof. Herbert Almeida');
assert.strictEqual(parsedAdministrativo[2].professorDetectado, 'Prof. Antônio Daud Jr');
assert.strictEqual(parsedAdministrativo[3].professorDetectado, 'Prof. Antônio Daud Jr');
console.log('  ✅ Ambos os professores de Administrativo identificados com seus respectivos tópicos.');

// 4. Testar Mapeamento Semântico para a Grade Oficial do TCU
console.log('\n4️⃣ Validando mapeamento das aulas de cada professor para a grade oficial...');
const materiaConstitucional = MATERIAS_PADRAO.find(m => m.sigla === 'CON');
assert.ok(materiaConstitucional, 'Matéria de Direito Constitucional deve existir');
assert.strictEqual(materiaConstitucional.aulas.length, 35, 'Constitucional deve conter exatamente 35 aulas');

// Aulas 00 a 14 de Constitucional são do Ricardo Vale e Nádia Carolina
const aulasRicardoNadia = materiaConstitucional.aulas.filter(a => a.professor === 'Prof. Ricardo Vale e Profa. Nádia Carolina');
assert.strictEqual(aulasRicardoNadia.length, 15, 'Ricardo Vale e Nádia Carolina devem ter 15 aulas');
assert.strictEqual(aulasRicardoNadia[0].id, 'CON_00');
assert.strictEqual(aulasRicardoNadia[14].id, 'CON_14');

// Aulas 15 a 34 de Constitucional são do João Trindade
const aulasTrindade = materiaConstitucional.aulas.filter(a => a.professor === 'Prof. João Trindade');
assert.strictEqual(aulasTrindade.length, 20, 'João Trindade deve ter 20 aulas');
assert.strictEqual(aulasTrindade[0].id, 'CON_15');
assert.strictEqual(aulasTrindade[0].numero, 15);
assert.strictEqual(aulasTrindade[19].id, 'CON_34');
assert.strictEqual(aulasTrindade[19].numero, 34);

// Simulação da lógica de resolução de mapeamento para o João Trindade quando o texto diz "Aula 01"
const menorDoProfTrindade = Math.min(...aulasTrindade.map(a => a.numero));
const offsetTrindade = menorDoProfTrindade - 1; // 14
const aula1TrindadeDestinoNum = offsetTrindade + aula1Trindade.numeroDetectadoTexto; // 14 + 1 = 15
const aula1TrindadeCadastrada = aulasTrindade.find(a => a.numero === aula1TrindadeDestinoNum);
assert.ok(aula1TrindadeCadastrada, 'Aula 01 do João Trindade deve encontrar a aula 15 (CON_15)');
assert.strictEqual(aula1TrindadeCadastrada.id, 'CON_15');

// 5. Validar Invariantes do Edital do TCU
console.log('\n5️⃣ Validando regras de ouro (Invariantes)...');
assert.strictEqual(MATERIAS_PADRAO.length, 17, 'Total de matérias deve ser exatamente 17');
const totalAulasGlobal = MATERIAS_PADRAO.reduce((acc, m) => acc + m.aulas.length, 0);
assert.strictEqual(totalAulasGlobal, 299, 'Total de aulas deve ser rigorosamente 299');

const materiaAdm = MATERIAS_PADRAO.find(m => m.sigla === 'ADM');
assert.ok(materiaAdm);
assert.strictEqual(materiaAdm.aulas.length, 46, 'Administrativo deve ter 46 aulas (22 Herbert + 24 Daud)');
const aulasHerbert = materiaAdm.aulas.filter(a => a.professor === 'Prof. Herbert Almeida');
const aulasDaud = materiaAdm.aulas.filter(a => a.professor === 'Prof. Antônio Daud Jr');
assert.strictEqual(aulasHerbert.length, 22);
assert.strictEqual(aulasDaud.length, 24);
assert.strictEqual(aulasHerbert[0].id, 'ADM_01');
assert.strictEqual(aulasDaud[0].id, 'ADM_23');
assert.strictEqual(aulasDaud[0].numero, 23);

console.log('  ✅ Invariantes respeitadas: 17 disciplinas, 299 aulas, módulos de professores preservados!');
console.log('\n🎉 Todos os testes de conciliação multi-professor foram executados com SUCESSO!\n');
