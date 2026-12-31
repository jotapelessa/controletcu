import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executarFallbackGeminiDiagnostico } from '../api/diagnostico.ts';
import { buildResumoTopicosPlanoEstudos } from '../src/utils/editalContextUtils.ts';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';
import { StatusAula } from '../src/types.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

test('1. api/diagnostico.ts: short-circuit imediato em erro 400 sem tentar modelos restantes', async () => {
  const modelosTentados = [];
  const mockAi = {
    models: {
      generateContent: async ({ model }) => {
        modelosTentados.push(model);
        const err = new Error('API key not valid');
        err.status = 400;
        throw err;
      }
    }
  };

  await assert.rejects(
    () => executarFallbackGeminiDiagnostico(mockAi, 'prompt teste', ['gemini-2.5-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'], 5),
    (err) => {
      assert.equal(err.status, 400);
      assert.equal(err.errosPorModelo.length, 1);
      assert.match(err.message, /Chave API Gemini inválida ou sem permissão \(HTTP 400\)/);
      assert.match(err.message, /gemini-2\.5-flash \(400\): API key not valid/);
      return true;
    }
  );

  assert.deepEqual(modelosTentados, ['gemini-2.5-flash']);
});

test('2. api/diagnostico.ts: short-circuit imediato em erro 403 (code: 403) sem tentar modelos restantes', async () => {
  const modelosTentados = [];
  const mockAi = {
    models: {
      generateContent: async ({ model }) => {
        modelosTentados.push(model);
        const err = new Error('Permission denied for key');
        err.code = 403;
        throw err;
      }
    }
  };

  await assert.rejects(
    () => executarFallbackGeminiDiagnostico(mockAi, 'prompt teste', ['gemini-2.5-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'], 5),
    (err) => {
      assert.equal(err.code, 403);
      assert.equal(err.errosPorModelo.length, 1);
      assert.match(err.message, /HTTP 403/);
      return true;
    }
  );

  assert.deepEqual(modelosTentados, ['gemini-2.5-flash']);
});

test('3. api/diagnostico.ts: fallback normal em erros 429/503 (com 1 retry transitório) até sucesso no 3º modelo', async () => {
  const modelosTentados = [];
  const mockAi = {
    models: {
      generateContent: async ({ model }) => {
        modelosTentados.push(model);
        if (model === 'gemini-2.5-flash') {
          const err = new Error('Quota exceeded');
          err.status = 429;
          throw err;
        }
        if (model === 'gemini-3.8-flash') {
          const err = new Error('Service unavailable');
          err.status = 503;
          throw err;
        }
        return {
          text: 'Diagnóstico gerado com sucesso',
          usageMetadata: { totalTokenCount: 150 }
        };
      }
    }
  };

  const resultado = await executarFallbackGeminiDiagnostico(
    mockAi,
    'prompt teste',
    ['gemini-2.5-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'],
    5
  );

  assert.deepEqual(modelosTentados, [
    'gemini-2.5-flash', 'gemini-2.5-flash',
    'gemini-3.8-flash', 'gemini-3.8-flash',
    'gemini-3.5-flash-lite'
  ]);
  assert.equal(resultado.modeloUtilizado, 'gemini-3.5-flash-lite');
  assert.equal(resultado.responseText, 'Diagnóstico gerado com sucesso');
  assert.equal(resultado.errosPorModelo.length, 2);
});

test('3b. api/diagnostico.ts: recupera na 2ª tentativa do mesmo modelo após erro transitório 503/ETIMEDOUT', async () => {
  let tentativas = 0;
  const mockAi = {
    models: {
      generateContent: async ({ model }) => {
        tentativas++;
        if (tentativas === 1) {
          const err = new Error('UNAVAILABLE');
          err.status = 503;
          throw err;
        }
        return { text: `Sucesso após retry em ${model}`, usageMetadata: { totalTokenCount: 90 } };
      }
    }
  };

  const resultado = await executarFallbackGeminiDiagnostico(
    mockAi,
    'prompt teste',
    ['gemini-2.5-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'],
    5
  );

  assert.equal(tentativas, 2);
  assert.equal(resultado.modeloUtilizado, 'gemini-2.5-flash');
  assert.equal(resultado.responseText, 'Sucesso após retry em gemini-2.5-flash');
});

test('4. api/diagnostico.ts: acumula todos os erros quando todos os modelos falham com erros transitórios', async () => {
  const modelosTentados = [];
  const mockAi = {
    models: {
      generateContent: async ({ model }) => {
        modelosTentados.push(model);
        const err = new Error(`Falha em ${model}`);
        err.status = 503;
        throw err;
      }
    }
  };

  await assert.rejects(
    () => executarFallbackGeminiDiagnostico(mockAi, 'prompt teste', ['m1', 'm2', 'm3'], 5),
    (err) => {
      assert.equal(err.errosPorModelo.length, 3);
      assert.match(err.message, /Falha na cadeia Gemini: m1 \(503\): Falha em m1 \| m2 \(503\): Falha em m2 \| m3 \(503\): Falha em m3/);
      return true;
    }
  );
  assert.deepEqual(modelosTentados, ['m1', 'm1', 'm2', 'm2', 'm3', 'm3']);
});

test('5. editalContextUtils: buildResumoTopicosPlanoEstudos retorna vazio para lista vazia', () => {
  assert.equal(buildResumoTopicosPlanoEstudos([]), '');
});

test('6. editalContextUtils: detalha tópicos indexados, concluídos, pendentes e aulas em andamento com guarda de tópicos parciais', () => {
  const materias = [
    {
      id: 'controle_externo',
      nome: 'Controle Externo',
      sigla: 'CEX',
      cor: '#3b82f6',
      aulas: [
        {
          id: 'CEX_00',
          numero: 0,
          titulo: 'Aula 00 - Natureza Jurídica do TCU',
          status: StatusAula.Concluido,
          progressoPercentual: 100,
          questoesResolvidas: 20,
          questoesAcertadas: 18,
          questoesErradas: 2,
          horasEstudadas: 2,
          topicos: [
            { id: 't1', ordem: 1, titulo: 'Competências Constitucionais', tags: [], concluido: true },
            { id: 't2', ordem: 2, titulo: 'Composição e Ministros', tags: [], concluido: true }
          ]
        },
        {
          id: 'CEX_01',
          numero: 1,
          titulo: 'Aula 01 - Tomada de Contas Especial',
          // Mesmo marcada como Concluido, tem tópico pendente -> guarda deve tratá-la como não concluída e listar pendentes
          status: StatusAula.Concluido,
          progressoPercentual: 100,
          questoesResolvidas: 10,
          questoesAcertadas: 8,
          questoesErradas: 2,
          horasEstudadas: 1,
          topicos: [
            { id: 't3', ordem: 1, titulo: 'Pressupostos da TCE', tags: [], concluido: true },
            { id: 't4', ordem: 2, titulo: 'Responsabilidade Solidária', tags: [], concluido: false }
          ]
        }
      ]
    },
    {
      id: 'afo',
      nome: 'Administração Financeira e Orçamentária',
      sigla: 'AFO',
      cor: '#10b981',
      aulas: [
        {
          id: 'AFO_00',
          numero: 0,
          titulo: 'Aula 00 - Princípios Orçamentários',
          status: StatusAula.LendoPDF,
          progressoPercentual: 30,
          questoesResolvidas: 0,
          questoesAcertadas: 0,
          questoesErradas: 0,
          horasEstudadas: 0.5,
          topicos: Array.from({ length: 10 }, (_, idx) => ({
            id: `afo_t_${idx}`,
            ordem: idx + 1,
            titulo: `Tópico AFO ${idx + 1}`,
            tags: [],
            concluido: idx === 0
          }))
        }
      ]
    }
  ];

  const resumo = buildResumoTopicosPlanoEstudos(materias);

  // Globais: 2 matérias, 1/3 aulas concluídas (CEX_01 barrada pela guarda), 14 tópicos indexados (4 concluídos, 10 pendentes)
  assert.match(resumo, /2 matérias \| 1\/3 aulas concluídas \| 14 tópicos indexados \(4 concluídos, 10 pendentes\)/);
  // Por matéria
  assert.match(resumo, /- Controle Externo \(CEX\): 1\/2 aulas concluídas \| 4 tópicos indexados \(3 concluídos, 1 pendentes\)/);
  assert.match(resumo, /- Administração Financeira e Orçamentária \(AFO\): 0\/1 aulas concluídas \| 10 tópicos indexados \(1 concluídos, 9 pendentes\)/);
  // Detalhamento das aulas em andamento
  assert.match(resumo, /Aula 01 - Tomada de Contas Especial .* Concluídos \(1\): Pressupostos da TCE \| Pendentes \(1\): Responsabilidade Solidária/);
  // Truncamento acima de 8 tópicos pendentes
  assert.match(resumo, /Aula 00 - Princípios Orçamentários \[Lendo PDF\]: Concluídos \(1\): Tópico AFO 1 \| Pendentes \(9\): .* \(\+1 tópicos\)/);
});

test('7. AnalisadorEditalTab.tsx, api/analisar-edital.ts e server.ts integram contextoPlanoEstudos', () => {
  const analisadorSrc = readFileSync(resolve(rootDir, 'src/components/AnalisadorEditalTab.tsx'), 'utf8');
  const apiEditalSrc = readFileSync(resolve(rootDir, 'api/analisar-edital.ts'), 'utf8');
  const serverSrc = readFileSync(resolve(rootDir, 'server.ts'), 'utf8');

  assert.ok(analisadorSrc.includes('buildResumoTopicosPlanoEstudos(materias)'), 'AnalisadorEditalTab deve chamar buildResumoTopicosPlanoEstudos(materias)');
  assert.ok(analisadorSrc.includes('contextoPlanoEstudos'), 'AnalisadorEditalTab deve incluir contextoPlanoEstudos no prompt e no payload');
  assert.ok(apiEditalSrc.includes('contextoPlanoEstudos'), 'api/analisar-edital.ts deve aceitar contextoPlanoEstudos');
  assert.ok(serverSrc.includes('contextoPlanoEstudos'), 'server.ts deve aceitar contextoPlanoEstudos');
});

test('8. metricasConsolidadas.ts preserva taxaAcertoGeral como inteiro (Math.round: 28/33 => 85)', () => {
  const materias = [
    {
      id: 'controle_externo',
      nome: 'Controle Externo',
      sigla: 'CEX',
      cor: '#3b82f6',
      aulas: [
        {
          id: 'CEX_00',
          numero: 0,
          titulo: 'Aula 00',
          status: StatusAula.LendoPDF,
          questoesResolvidas: 33,
          questoesAcertadas: 28,
          questoesErradas: 5,
          horasEstudadas: 2.75
        }
      ]
    }
  ];
  const metricas = calcularMetricasConsolidadas(materias, [], {});
  assert.equal(metricas.geral.taxaAcertoGeral, 85);
});

test('9. api/diagnostico.ts: 429 no 1º modelo seguido de 400 no 2º aborta antes do 3º e acumula os 2 erros', async () => {
  const modelosTentados = [];
  const mockAi = {
    models: {
      generateContent: async ({ model }) => {
        modelosTentados.push(model);
        if (model === 'm1') {
          const err = new Error('Rate limit');
          err.status = 429;
          throw err;
        }
        const err = new Error('Invalid key');
        err.status = 400;
        throw err;
      }
    }
  };

  await assert.rejects(
    () => executarFallbackGeminiDiagnostico(mockAi, 'prompt teste', ['m1', 'm2', 'm3'], 5),
    (err) => {
      assert.equal(err.status, 400);
      assert.equal(err.errosPorModelo.length, 2);
      assert.match(err.message, /Chave API Gemini inválida ou sem permissão \(HTTP 400\)/);
      assert.match(err.message, /m1 \(429\): Rate limit \| m2 \(400\): Invalid key/);
      return true;
    }
  );
  assert.deepEqual(modelosTentados, ['m1', 'm1', 'm2']);
});

test('10. editalContextUtils: tolera matérias nulas/sem aulas e títulos de tópicos apenas com espaços', () => {
  const resumo = buildResumoTopicosPlanoEstudos([
    null,
    {
      id: 'dir_adm',
      nome: 'Direito Administrativo',
      sigla: 'ADM',
      cor: '#3b82f6',
      aulas: [
        {
          id: 'ADM_00',
          numero: 0,
          titulo: 'Aula 00 - Atos Administrativos',
          status: StatusAula.LendoPDF,
          progressoPercentual: 50,
          questoesResolvidas: 0,
          questoesAcertadas: 0,
          questoesErradas: 0,
          horasEstudadas: 1,
          topicos: [
            { id: 't1', ordem: 1, titulo: '   ', tags: [], concluido: true },
            { id: 't2', ordem: 2, titulo: 'Atributos do Ato', tags: [], concluido: false }
          ]
        }
      ]
    }
  ]);

  assert.match(resumo, /- Direito Administrativo \(ADM\): 0\/1 aulas concluídas \| 2 tópicos indexados \(1 concluídos, 1 pendentes\)/);
  assert.match(resumo, /Concluídos \(0\): nenhum \| Pendentes \(1\): Atributos do Ato/);
});
