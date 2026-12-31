import assert from 'node:assert';
import { parseNotebookLMSumario } from '../src/utils/sumarioParser.js';
import matcher from '../extension-qconcursos-tcu/utils/matcher.js';

const { identificarAula, mapearQuestaoParaAula, normalizarTexto } = matcher;

console.log('🧪 Iniciando Testes Unitários de Indexação e Casamento Semântico...\n');

// =========================================================================
// TESTE 1: Parser de Markdown do NotebookLM
// =========================================================================
console.log('1. Testando parseNotebookLMSumario...');

const markdownMultiplasAulas = `
Aqui está o resumo estruturado de acordo com as instruções solicitadas:

# Aula 00: Princípios da Administração Pública
- [Páginas 1-15] Regime Jurídico Administrativo e Supremacia do Interesse Público #principios #regime
- [Páginas 16-32] Princípios Expressos do Artigo 37 (LIMPE) #limpe #cf88 #legalidade
- [Páginas 33-50] Princípios Implícitos: Proporcionalidade e Razoabilidade #proporcionalidade
- [Páginas 51-60] Lista de Questões Inéditas
- [Páginas 61-65] Gabarito e Questões Comentadas
Tags gerais: direito administrativo, princípios, constituição

# Aula 01: Atos Administrativos
- [Páginas 1-18] Conceito, Requisitos e Elementos de Validade #atos #competencia #finalidade
- (pág. 19 a 35) Atributos do Ato: Presunção de Legitimidade e Autoexecutoriedade #presuncao #autoexecutoriedade
- [36-55] Extinção, Anulação e Revogação dos Atos #anulacao #revogacao #sumula473
Tags gerais: atos administrativos, stf, invalidação
`;

const parsed = parseNotebookLMSumario(markdownMultiplasAulas);

assert.strictEqual(parsed.length, 2, 'Deveria identificar exatamente 2 aulas');

const aula00 = parsed.find(a => a.numero === 0);
assert.ok(aula00, 'Aula 00 deve existir');
assert.strictEqual(aula00.titulo, 'Princípios da Administração Pública');
assert.strictEqual(aula00.topicos.length, 3, 'Deveria descartar Lista de Questões e Gabarito, restando 3 tópicos');
assert.strictEqual(aula00.topicos[0].paginaInicio, 1);
assert.strictEqual(aula00.topicos[0].paginaFim, 15);
assert.ok(aula00.topicos[0].tags.includes('principios'));
assert.ok(aula00.tags.includes('direito administrativo'));

const aula01 = parsed.find(a => a.numero === 1);
assert.ok(aula01, 'Aula 01 deve existir');
assert.strictEqual(aula01.topicos.length, 3);
assert.strictEqual(aula01.topicos[1].paginaInicio, 19);
assert.strictEqual(aula01.topicos[1].paginaFim, 35);
assert.ok(aula01.topicos[1].tags.includes('autoexecutoriedade'));

console.log('  ✅ Parser identificou múltiplas aulas, filtrou seções de questões/gabaritos e extraiu páginas e tags com perfeição.');

// Teste 1.2: Fallback para aula única sem cabeçalho # Aula
const markdownAulaUnica = `
- [1-10] Conceito de Controle Externo e Titularidade do Congresso Nacional #controle #cf88
- [11-25] Papel do Tribunal de Contas da União como Órgão Auxiliar #tcu #competencia
`;
const parsedFallback = parseNotebookLMSumario(markdownAulaUnica, 3);
assert.strictEqual(parsedFallback.length, 1);
assert.strictEqual(parsedFallback[0].numero, 3);
assert.strictEqual(parsedFallback[0].topicos.length, 2);
console.log('  ✅ Parser suportou fallback de aula única sem cabeçalho.');

// Teste 1.3: Entrada vazia e ruído
assert.deepStrictEqual(parseNotebookLMSumario(''), []);
assert.deepStrictEqual(parseNotebookLMSumario('   \n  \n'), []);
console.log('  ✅ Parser tratou inputs vazios de forma segura.');


// =========================================================================
// TESTE 2: Matcher da Extensão QConcursos com Tópicos e Tags
// =========================================================================
console.log('\n2. Testando identificarAula com Tópicos e Tags...');

const materiaControleExterno = {
  id: 'controle_externo',
  nome: 'Controle Externo',
  sigla: 'CEX',
  aulas: [
    {
      id: 'CEX_00',
      numero: 0,
      titulo: 'Aula 00 - Conceito e Classificação do Controle da Administração Pública',
      tags: ['controle parlamentar', 'controle judicial', 'controle administrativo'],
      topicos: [
        {
          id: 'top_00_1',
          ordem: 1,
          titulo: 'Classificação dos Controles quanto ao Órgão, Momento e Amplitude',
          tags: ['previo', 'concomitante', 'subsequente']
        }
      ]
    },
    {
      id: 'CEX_01',
      numero: 1,
      titulo: 'Aula 01 - Competências Constitucionais do TCU (Art. 71 da CF/88)',
      tags: ['cf88', 'competencia originaria', 'fiscalizacao'],
      topicos: [
        {
          id: 'top_01_1',
          ordem: 1,
          titulo: 'Apreciação das Contas do Presidente da República (Parecer Prévio)',
          tags: ['parecer previo', 'contas de governo']
        },
        {
          id: 'top_01_2',
          ordem: 2,
          titulo: 'Julgamento de Contas dos Administradores Públicos (Contas de Gestão)',
          tags: ['contas de gestao', 'imputacao de debito']
        }
      ]
    },
    {
      id: 'CEX_02',
      numero: 2,
      titulo: 'Aula 02 - Processo de Controle Externo e Instrumentos de Fiscalização',
      tags: ['lei 8443', 'regimento interno'],
      topicos: [
        {
          id: 'top_02_1',
          ordem: 1,
          titulo: 'Tomada de Contas Especial (TCE): Pressupostos, Instauração e Fases',
          tags: ['tce', 'dano ao erario', 'desfalque', 'desvio']
        },
        {
          id: 'top_02_2',
          ordem: 2,
          titulo: 'Auditoria, Inspeção, Acompanhamento, Monitoramento e Levantamento',
          tags: ['instrumentos', 'auditoria governamental']
        }
      ]
    }
  ]
};

// Cenário A: Assunto pontual que só existe em um subtópico da Aula 02 ("Tomada de Contas Especial")
const matchTCE = identificarAula(materiaControleExterno, 'Tomada de Contas Especial e Dano ao Erário');
assert.strictEqual(matchTCE.aula.numero, 2, 'Deveria casar com a Aula 02');
assert.strictEqual(matchTCE.topico.id, 'top_02_1', 'Deveria identificar o subtópico de Tomada de Contas Especial');
assert.strictEqual(matchTCE.confianca, 'alta', 'Confiança deve ser alta');
console.log('  ✅ Casamento de subtópico pontual ("Tomada de Contas Especial"): Aula 02 identificada com pontuação máxima.');

// Cenário B: Assunto que casa por tag doutrinária da aula ("controle concomitante")
const matchTag = identificarAula(materiaControleExterno, 'Fiscalização Prévia e Concomitante');
assert.strictEqual(matchTag.aula.numero, 0, 'Deveria casar com a Aula 00 através da tag');
console.log('  ✅ Casamento por tag conceitual ("concomitante"): Aula 00 identificada corretamente.');

// Cenário C: Assunto com Parecer Prévio do Presidente da República
const matchParecer = identificarAula(materiaControleExterno, 'Parecer Prévio sobre Contas de Governo');
assert.strictEqual(matchParecer.aula.numero, 1, 'Deveria casar com a Aula 01');
assert.strictEqual(matchParecer.topico.id, 'top_01_1');
console.log('  ✅ Casamento com subtema específico ("Parecer Prévio"): Aula 01 identificada com precisão.');

// Cenário D: Caso de matéria sem aulas ou assunto vazio
assert.strictEqual(identificarAula(null, 'teste'), null);
const matchVazio = identificarAula(materiaControleExterno, '');
assert.strictEqual(matchVazio.confianca, 'baixa');
console.log('  ✅ Edge cases de assunto vazio ou matéria nula tratados corretamente.');

// =========================================================================
// TESTE 3: mapearQuestaoParaAula na Extensão
// =========================================================================
console.log('\n3. Testando mapearQuestaoParaAula...');
// Criar global TCU_SYLLABUS para simular ambiente da extensão
globalThis.TCU_SYLLABUS = [materiaControleExterno];

const resultadoExtensao = mapearQuestaoParaAula('Controle Externo', 'Procedimento de Instauração de TCE');
assert.strictEqual(resultadoExtensao.materiaId, 'controle_externo');
assert.strictEqual(resultadoExtensao.aulaNumero, 2);
assert.strictEqual(resultadoExtensao.topicoId, 'top_02_1');
assert.ok(resultadoExtensao.topicoTitulo.includes('Tomada de Contas Especial'));
console.log('  ✅ Extensão retorna matéria, aula, número e subtópico com confiança alta.');

// =========================================================================
// TESTE 4: Casos Extremos e Robustez (Artigos de Lei, Markdown Bold, Bullets)
// =========================================================================
console.log('\n4. Testando Casos Extremos de Sintaxe e Artigos de Lei...');

const markdownCasosComplexos = `
**Aula 00: Fiscalização e Controle na CF/88**
- [Páginas 1-15] Análise dos artigos 70 a 75 da Constituição Federal #cf88 #controle
- (pág. 16 a 30) Lei 8.443 de 1992 a 2024: Competências Primárias e Subsidiárias #lotcu
- 1.1.1 Jurisdição do TCU sobre Recursos de Convênios Federais
- 1) Julgamento de Contas dos Administradores Públicos
- 2 - Sanções Aplicáveis pelo TCU: Multa e Inabilitação
- Lista de Exercícios Propostos da FGV
- Questões Comentadas e Inéditas
- Gabarito Oficial

### **Aula 01** — Tomada de Contas Especial
- [Pág. 1-20] Fases Interna e Externa da TCE #tce
`;

const parsedComplexo = parseNotebookLMSumario(markdownCasosComplexos);
assert.strictEqual(parsedComplexo.length, 2, 'Deve identificar Aula 00 e Aula 01 mesmo com negrito e travessão');

const complexAula00 = parsedComplexo.find(a => a.numero === 0);
assert.ok(complexAula00);
assert.strictEqual(complexAula00.titulo, 'Fiscalização e Controle na CF/88');
// Deve ter 5 tópicos (descartou Exercícios, Questões Comentadas e Gabarito)
assert.strictEqual(complexAula00.topicos.length, 5, 'Deveria conter exatamente 5 tópicos válidos');

// Verificar que "artigos 70 a 75" NÃO foi corrompido como página
const topicoArtigos = complexAula00.topicos[0];
assert.strictEqual(topicoArtigos.paginaInicio, 1);
assert.strictEqual(topicoArtigos.paginaFim, 15);
assert.ok(topicoArtigos.titulo.includes('artigos 70 a 75'), 'Título do tópico deve preservar intacto "artigos 70 a 75"');

// Verificar tópicos com numerações 1.1.1, 1), 2 -
assert.strictEqual(complexAula00.topicos[2].titulo, 'Jurisdição do TCU sobre Recursos de Convênios Federais');
assert.strictEqual(complexAula00.topicos[3].titulo, 'Julgamento de Contas dos Administradores Públicos');
assert.strictEqual(complexAula00.topicos[4].titulo, 'Sanções Aplicáveis pelo TCU: Multa e Inabilitação');

// Teste de segurança contra ausência de TCU_SYLLABUS global
const savedGlobal = globalThis.TCU_SYLLABUS;
delete globalThis.TCU_SYLLABUS;
const resSemGlobal = mapearQuestaoParaAula('Controle Externo', 'TCE');
assert.strictEqual(resSemGlobal.confianca, 'nao_identificado', 'Não deve lançar ReferenceError quando TCU_SYLLABUS estiver ausente');

// Teste com syllabus passado explicitamente
const resComParam = mapearQuestaoParaAula('Controle Externo', 'TCE', [materiaControleExterno]);
assert.strictEqual(resComParam.aulaNumero, 2, 'Deve aceitar syllabus passado por parâmetro');
globalThis.TCU_SYLLABUS = savedGlobal;

console.log('  ✅ Títulos com artigos de lei ("70 a 75") preservados sem falsos positivos.');
console.log('  ✅ Cabeçalhos em negrito (**Aula 00**) e travessão (—) processados com perfeição.');
console.log('  ✅ Bullets numéricos variados (1.1.1, 1), 2 -) reconhecidos corretamente.');
console.log('  ✅ Mapeador resiliente a ausência de variáveis globais.');

console.log('\n🎉 TODOS OS TESTES PASSARAM COM 100% DE SUCESSO!\n');
