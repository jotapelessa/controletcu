import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// Setup mock localStorage para ambiente Node.js
if (typeof globalThis.localStorage === 'undefined') {
  const storage = new Map();
  globalThis.localStorage = {
    getItem: (k) => storage.get(k) || null,
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
    clear: () => storage.clear()
  };
}

console.log('🧪 Iniciando Auditoria Fase 15: Detalhamento por Tópico & Acúmulo Multiciclos...');

// =========================================================================
// TESTE 1: Invariantes no Código de EstatisticasDesempenho.tsx
// =========================================================================
console.log('\n1. Verificando suporte arquitetural a tópicos em EstatisticasDesempenho.tsx...');

const estSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'EstatisticasDesempenho.tsx'), 'utf8');
assert.ok(estSrc.includes('aulasAbertasTopicos'), 'Deve conter estado de expansão aulasAbertasTopicos');
assert.ok(estSrc.includes('reconciliarQuestoesTopico'), 'Deve conter helper reconciliarQuestoesTopico');
assert.ok(estSrc.includes('Detalhamento por Tópico Oficial'), 'Deve conter sub-painel de Detalhamento por Tópico Oficial');
assert.ok(estSrc.includes('Soma acumulada contínua multiciclos'), 'Deve indicar explicitamente soma multiciclos');
console.log('  ✅ EstatisticasDesempenho.tsx validado com gaveta e helpers de tópicos');

// =========================================================================
// TESTE 2: Reconciliação Cumulativa Multiciclos por Tópico
// =========================================================================
console.log('\n2. Testando acumulação monotônica e cumulativa multiciclos em historicoMerger.ts...');

const { reconciliarAulasComHistoricoAtivo } = await import('../src/utils/historicoMerger.ts');

const materiaExemplo = [
  {
    id: 'controle_externo',
    nome: 'Controle Externo',
    sigla: 'CEX',
    aulas: [
      {
        id: 'CEX_01',
        numero: 1,
        titulo: 'Aula 01 - EFS e Controle Interno',
        horasEstudadas: 0,
        questoesResolvidas: 0,
        questoesAcertadas: 0,
        questoesErradas: 0,
        topicos: [
          { id: 'top_1', ordem: 1, titulo: 'Conceito de Controle Externo', tags: [], questoesResolvidas: 0, questoesAcertadas: 0, questoesErradas: 0 },
          { id: 'top_2', ordem: 2, titulo: 'Classificação do Controle', tags: [], questoesResolvidas: 0, questoesAcertadas: 0, questoesErradas: 0 }
        ]
      }
    ]
  }
];

// Sessão Ciclo 1 (15 Q no Top 1, 20 Q no Top 2 = 35 Q)
const logCiclo1 = {
  id: 'sessao_ciclo_1',
  data: '2026-10-05T10:00:00-03:00',
  materiaId: 'controle_externo',
  aulaId: 'CEX_01',
  duracaoMinutos: 90,
  questoesResolvidas: 35,
  questoesAcertadas: 28,
  questoesErradas: 7,
  topicosQuestoes: {
    top_1: { acertos: 12, erros: 3, resolvidas: 15 },
    top_2: { acertos: 16, erros: 4, resolvidas: 20 }
  }
};

// Sessão Ciclo 2 (Após fechar as 17 matérias e voltar à Aula 01: +15 Q no Top 1, +20 Q no Top 2)
const logCiclo2 = {
  id: 'sessao_ciclo_2',
  data: '2026-10-20T10:00:00-03:00',
  materiaId: 'controle_externo',
  aulaId: 'CEX_01',
  duracaoMinutos: 90,
  questoesResolvidas: 35,
  questoesAcertadas: 32,
  questoesErradas: 3,
  topicosQuestoes: {
    top_1: { acertos: 14, erros: 1, resolvidas: 15 },
    top_2: { acertos: 18, erros: 2, resolvidas: 20 }
  }
};

const historicoMulticiclos = [logCiclo1, logCiclo2];
const materiasReconciliadas = reconciliarAulasComHistoricoAtivo(materiaExemplo, historicoMulticiclos);

const aulaRec = materiasReconciliadas[0].aulas[0];
assert.strictEqual(aulaRec.questoesResolvidas, 70, 'Aula deve totalizar 70 questões (35 + 35)');
assert.strictEqual(aulaRec.questoesAcertadas, 60, 'Aula deve totalizar 60 acertos (28 + 32)');
assert.strictEqual(aulaRec.questoesErradas, 10, 'Aula deve totalizar 10 erros (7 + 3)');

const top1 = aulaRec.topicos.find(t => t.id === 'top_1');
const top2 = aulaRec.topicos.find(t => t.id === 'top_2');

assert.strictEqual(top1.questoesResolvidas, 30, 'Tópico 1 deve acumular 30 questões (15 + 15)');
assert.strictEqual(top1.questoesAcertadas, 26, 'Tópico 1 deve acumular 26 acertos (12 + 14)');
assert.strictEqual(top1.questoesErradas, 4, 'Tópico 1 deve acumular 4 erros (3 + 1)');

assert.strictEqual(top2.questoesResolvidas, 40, 'Tópico 2 deve acumular 40 questões (20 + 20)');
assert.strictEqual(top2.questoesAcertadas, 34, 'Tópico 2 deve acumular 34 acertos (16 + 18)');
assert.strictEqual(top2.questoesErradas, 6, 'Tópico 2 deve acumular 6 erros (4 + 2)');

// Invariante estrita: soma dos tópicos === total da aula
assert.strictEqual(top1.questoesResolvidas + top2.questoesResolvidas, aulaRec.questoesResolvidas);
assert.strictEqual(top1.questoesAcertadas + top2.questoesAcertadas, aulaRec.questoesAcertadas);
assert.strictEqual(top1.questoesErradas + top2.questoesErradas, aulaRec.questoesErradas);
console.log('  ✅ Acúmulo multiciclos por tópico validado com integridade matemática absoluta');

// =========================================================================
// TESTE 3: Simulação de Outubro de 2026 (31 dias, 558h, 26.350 Q, 70-75%)
// =========================================================================
console.log('\n3. Validando simulação completa de Outubro de 2026 (31 dias, 17 disciplinas)...');

const { calcularMetricasConsolidadas } = await import('../src/utils/metricasConsolidadas.ts');
const { MATERIAS_PADRAO } = await import('../src/data.ts');

const DISCIPLINAS_17_TEMPOS = [
  { id: 'controle_externo', minutos: 90 },
  { id: 'afo_dir_financeiro', minutos: 90 },
  { id: 'auditoria_gov', minutos: 90 },
  { id: 'dir_constitucional', minutos: 77 },
  { id: 'dir_administrativo', minutos: 77 },
  { id: 'contabilidade_publica', minutos: 77 },
  { id: 'contabilidade_geral', minutos: 77 },
  { id: 'analise_dados_ti', minutos: 64 },
  { id: 'economia_setor_p', minutos: 39 },
  { id: 'portugues_redacao', minutos: 90 },
  { id: 'lingua_inglesa', minutos: 39 },
  { id: 'raciocinio_logico', minutos: 51 },
  { id: 'estatistica', minutos: 51 },
  { id: 'direito_civil', minutos: 39 },
  { id: 'direito_processual_civil', minutos: 39 },
  { id: 'direito_penal', minutos: 39 },
  { id: 'administracao_publica', minutos: 51 }
];

const historicoOutubro = [];
let totalAcertosSimulados = 0;
let totalErrosSimulados = 0;

for (let dia = 1; dia <= 31; dia++) {
  const diaStr = String(dia).padStart(2, '0');
  const dataIso = `2026-10-${diaStr}T10:00:00-03:00`;

  DISCIPLINAS_17_TEMPOS.forEach((d, idx) => {
    const pct = 70 + ((dia + idx) % 6); // 70% a 75%
    const acertos = Math.round((50 * pct) / 100);
    const erros = 50 - acertos;

    totalAcertosSimulados += acertos;
    totalErrosSimulados += erros;

    historicoOutubro.push({
      id: `out26_d${diaStr}_m${idx}`,
      data: dataIso,
      materiaId: d.id,
      aulaId: `${d.id.toUpperCase()}_01`,
      duracaoMinutos: d.minutos,
      questoesResolvidas: 50,
      questoesAcertadas: acertos,
      questoesErradas: erros,
      tipo: 'Questões'
    });
  });
}

assert.strictEqual(historicoOutubro.length, 527, 'Deve conter 527 sessões');
const metricasOutubro = calcularMetricasConsolidadas(
  MATERIAS_PADRAO,
  historicoOutubro,
  { hojeReferenciaStr: '2026-10-31' }
);

assert.strictEqual(metricasOutubro.geral.totalQuestoes, 26350);
assert.strictEqual(metricasOutubro.geral.totalAcertos, totalAcertosSimulados);
assert.strictEqual(metricasOutubro.geral.totalErros, totalErrosSimulados);
assert.strictEqual(metricasOutubro.geral.totalHoras, 558);
const assertividadeReal = (totalAcertosSimulados / 26350) * 100;
assert.ok(assertividadeReal >= 70 && assertividadeReal <= 75, 'Assertividade deve estar entre 70% e 75%');
console.log(`  ✅ Simulação Outubro 2026: 527 sessões, 558h, 26.350 Q, assertividade ${metricasOutubro.geral.taxaAcertoGeral}%`);

// =========================================================================
// TESTE 4: Benchmark Canônico (3 Sessões de Controle)
// =========================================================================
console.log('\n4. Validando benchmark de controle canônico (3 sessões)...');

const sessao1 = { id: 's1', data: '2026-10-15T10:00:00-03:00', materiaId: 'controle_externo', aulaId: 'CEX_01', duracaoMinutos: 90, questoesResolvidas: 23, questoesAcertadas: 20, questoesErradas: 3, tipo: 'Teoria (PDF)' };
const sessao2 = { id: 's2', data: '2026-10-15T22:30:00-03:00', materiaId: 'afo_dir_financeiro', aulaId: 'AFO_00', duracaoMinutos: 45, questoesResolvidas: 10, questoesAcertadas: 8, questoesErradas: 2, tipo: 'Questões' };
const sessao3 = { id: 's3', data: '2026-10-16T10:00:00-03:00', materiaId: 'controle_externo', aulaId: 'CEX_01', duracaoMinutos: 30, questoesResolvidas: 0, questoesAcertadas: 0, questoesErradas: 0, tipo: 'Revisão' };

const metricasBench = calcularMetricasConsolidadas(
  MATERIAS_PADRAO,
  [sessao1, sessao2, sessao3],
  { hojeReferenciaStr: '2026-10-15' }
);

assert.strictEqual(metricasBench.geral.totalHoras, 2.75, 'Horas totais: 2.75h');
assert.strictEqual(metricasBench.geral.totalQuestoes, 33, 'Questões totais: 33');
assert.strictEqual(metricasBench.geral.totalAcertos, 28, 'Acertos totais: 28');
assert.strictEqual(metricasBench.geral.totalErros, 5, 'Erros totais: 5');
assert.strictEqual(metricasBench.geral.taxaAcertoGeral, 85, 'Aproveitamento: 85% (84.85%)');

// Filtro do Dia 1 (15/10) com fuso noturno às 22h30 englobando 2.25h e 33 questões
assert.strictEqual(metricasBench.periodizadas.hoje.horas, 2.25, 'Hoje: 2.25h');
assert.strictEqual(metricasBench.periodizadas.hoje.questoes, 33, 'Hoje: 33 questões');
console.log('  ✅ Benchmark canônico de 3 sessões aprovado com paridade absoluta');

console.log('\n🎉 TODOS OS TESTES DA FASE 15 PASSARAM COM SUCESSO!\n');
