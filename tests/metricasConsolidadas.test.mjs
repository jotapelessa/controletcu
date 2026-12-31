import assert from 'node:assert';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';

// Mock com 2 matérias e dados mistos
const mockMaterias = [
  {
    id: 'controle_externo',
    nome: 'Controle Externo',
    sigla: 'CEX',
    cor: 'blue',
    aulas: [
      {
        id: 'CEX_00',
        numero: 0,
        titulo: 'Aula 00 - Introdução',
        status: 'Concluído',
        horasEstudadas: 2.0,
        questoesResolvidas: 20,
        questoesAcertadas: 18,
        questoesErradas: 2
      },
      {
        id: 'CEX_01',
        numero: 1,
        titulo: 'Aula 01 - Competências',
        status: 'Em Andamento',
        horasEstudadas: 1.0,
        questoesResolvidas: 10,
        questoesAcertadas: 7,
        questoesErradas: 3
      }
    ]
  },
  {
    id: 'afo',
    nome: 'Administração Financeira e Orçamentária',
    sigla: 'AFO',
    cor: 'green',
    aulas: [
      {
        id: 'AFO_00',
        numero: 0,
        titulo: 'Aula 00 - PPA e LDO',
        status: 'Não Iniciado',
        horasEstudadas: 0,
        questoesResolvidas: 0,
        questoesAcertadas: 0,
        questoesErradas: 0
      }
    ]
  }
];

// Mock de logs incluindo sessão noturna às 22h30 BRT
const mockHistorico = [
  {
    id: 'log_1',
    data: '2026-11-04T22:30:00.000Z', // 19h30 BRT (ou se for 01:30 UTC = 22:30 BRT)
    materiaId: 'controle_externo',
    aulaId: 'CEX_00',
    duracaoMinutos: 90,
    questoesResolvidas: 20,
    questoesAcertadas: 18,
    questoesErradas: 2,
    tipo: 'Questões'
  },
  {
    id: 'log_2',
    data: '2026-11-05T01:30:00.000Z', // 22h30 BRT do dia 2026-11-04!
    materiaId: 'afo',
    aulaId: 'AFO_00',
    duracaoMinutos: 60,
    questoesResolvidas: 15,
    questoesAcertadas: 12,
    questoesErradas: 3,
    tipo: 'Questões'
  }
];

// Teste 1: Invariante Matemática Absoluta Q = A + E
const metricas = calcularMetricasConsolidadas(mockMaterias, mockHistorico, { hojeReferenciaStr: '2026-11-04' });

assert.strictEqual(
  metricas.geral.totalQuestoes,
  metricas.geral.totalAcertos + metricas.geral.totalErros,
  'Invariante quebrada: totalQuestoes deve ser exatamente totalAcertos + totalErros'
);

for (const mat of metricas.porMateria) {
  assert.strictEqual(
    mat.questoes,
    mat.acertos + mat.erros,
    `Invariante quebrada na matéria ${mat.sigla}: questoes (${mat.questoes}) != acertos (${mat.acertos}) + erros (${mat.erros})`
  );
}

// Teste 2: Sessão noturna às 22h30 BRT entra no card "Hoje" (2026-11-04)
// log_1 (90min = 1.5h, 20Q) + log_2 (60min = 1.0h, 15Q) -> Total hoje: 2.5h e 35Q
assert.strictEqual(metricas.periodizadas.hoje.horas, 2.5, 'Hoje deve acumular 2.5 horas de estudo');
assert.strictEqual(metricas.periodizadas.hoje.questoes, 35, 'Hoje deve acumular 35 questões resolvidas');
assert.strictEqual(metricas.periodizadas.hoje.acertos, 30, 'Hoje deve acumular 30 acertos');
assert.strictEqual(metricas.periodizadas.hoje.erros, 5, 'Hoje deve acumular 5 erros');

// Teste 3: Progresso do Edital (1 concluída de 3 totais = 33%)
assert.strictEqual(metricas.edital.totalAulas, 3);
assert.strictEqual(metricas.edital.aulasConcluidas, 1);
assert.strictEqual(metricas.edital.percentualConcluido, 33);

console.log('✅ Testes de metricasConsolidadas passaram com sucesso!');
