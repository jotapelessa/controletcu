import assert from 'node:assert';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';
import { formatarDataBrasilia, isMesmoDiaBrasilia } from '../src/utils/dateUtils.ts';

console.log('🧪 Iniciando Teste de Benchmark Completo da Auditoria (3 Sessões)...');

// Estado inicial das matérias
const materiasIniciais = [
  {
    id: 'controle_externo',
    nome: 'Controle Externo',
    sigla: 'CEX',
    cor: 'blue',
    aulas: [
      {
        id: 'CEX_00',
        numero: 0,
        titulo: 'Aula 00 - Teoria Geral do Controle',
        status: 'Não Iniciado',
        horasEstudadas: 0,
        questoesResolvidas: 0,
        questoesAcertadas: 0,
        questoesErradas: 0,
        paginasTotais: 100,
        paginasLidas: 0,
        progressoPercentual: 0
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
        titulo: 'Aula 00 - Orçamento Público',
        status: 'Não Iniciado',
        horasEstudadas: 0,
        questoesResolvidas: 0,
        questoesAcertadas: 0,
        questoesErradas: 0,
        paginasTotais: 80,
        paginasLidas: 0,
        progressoPercentual: 0
      }
    ]
  }
];

// Simulador atômico de agregação (idêntico à lógica do App.tsx corrigida)
function aplicarLogNaMateria(materias, log) {
  return materias.map(m => {
    if (m.id !== log.materiaId) return m;
    return {
      ...m,
      aulas: m.aulas.map(a => {
        if (a.id !== log.aulaId) return a;
        const novasHoras = (a.horasEstudadas || 0) + (log.duracaoMinutos / 60);
        const novasQuestResolv = (a.questoesResolvidas || 0) + (log.questoesResolvidas || 0);
        const novasQuestAcert = (a.questoesAcertadas || 0) + (log.questoesAcertadas || 0);
        const novasQuestErr = (a.questoesErradas || 0) + (log.questoesErradas || 0);

        let novoStatus = a.status;
        if (a.status === 'Concluído') {
          novoStatus = 'Concluído';
        } else if (log.tipo === 'Teoria (PDF)') {
          novoStatus = 'Lendo PDF';
        } else if (log.tipo === 'Questões' && novasQuestResolv >= 10) {
          const taxa = novasQuestResolv > 0 ? (novasQuestAcert / novasQuestResolv) : 0;
          if (taxa >= 0.70) novoStatus = 'Concluído';
        }

        let progressoPercentual = a.progressoPercentual;
        if (novoStatus === 'Concluído') {
          progressoPercentual = 100;
        } else if (log.paginaParou && a.paginasTotais) {
          progressoPercentual = Math.min(100, Math.round((log.paginaParou / a.paginasTotais) * 100));
        }

        return {
          ...a,
          horasEstudadas: novasHoras,
          questoesResolvidas: novasQuestResolv,
          questoesAcertadas: novasQuestAcert,
          questoesErradas: novasQuestErr,
          status: novoStatus,
          progressoPercentual
        };
      })
    };
  });
}

let materias = JSON.parse(JSON.stringify(materiasIniciais));
let historico = [];

// ========================================================
// SESSÃO 1: Teoria CEX (90 min, pág 0 a 35) às 14h00 BRT
// ========================================================
const log1 = {
  id: 'log_1',
  data: '2026-11-04T17:00:00.000Z', // 14h00 BRT
  materiaId: 'controle_externo',
  aulaId: 'CEX_00',
  duracaoMinutos: 90,
  questoesResolvidas: 0,
  questoesAcertadas: 0,
  questoesErradas: 0,
  tipo: 'Teoria (PDF)',
  paginaParou: 35
};
materias = aplicarLogNaMateria(materias, log1);
historico.push(log1);

let metricas1 = calcularMetricasConsolidadas(materias, historico, { hojeReferenciaStr: '2026-11-04' });
assert.strictEqual(metricas1.geral.totalHoras, 1.5, 'Sessão 1: Total de horas deve ser 1.5h');
assert.strictEqual(metricas1.geral.totalQuestoes, 0, 'Sessão 1: Total de questões deve ser 0');
assert.strictEqual(materias[0].aulas[0].status, 'Lendo PDF', 'Sessão 1: Status deve ser Lendo PDF');
assert.strictEqual(materias[0].aulas[0].progressoPercentual, 35, 'Sessão 1: Progresso deve ser 35%');
console.log('  ✅ Sessão 1 (Teoria CEX) validada com sucesso.');

// ========================================================
// SESSÃO 2: Questões CEX (60 min, 20 resolvidas, 18 ac / 2 er) às 16h30 BRT
// ========================================================
const log2 = {
  id: 'log_2',
  data: '2026-11-04T19:30:00.000Z', // 16h30 BRT
  materiaId: 'controle_externo',
  aulaId: 'CEX_00',
  duracaoMinutos: 60,
  questoesResolvidas: 20,
  questoesAcertadas: 18,
  questoesErradas: 2,
  tipo: 'Questões'
};
materias = aplicarLogNaMateria(materias, log2);
historico.push(log2);

let metricas2 = calcularMetricasConsolidadas(materias, historico, { hojeReferenciaStr: '2026-11-04' });
assert.strictEqual(metricas2.geral.totalHoras, 2.5, 'Sessão 2: Total de horas deve ser 2.5h');
assert.strictEqual(metricas2.geral.totalQuestoes, 20, 'Sessão 2: Total de questões deve ser 20');
assert.strictEqual(metricas2.geral.totalAcertos, 18, 'Sessão 2: Total de acertos deve ser 18');
assert.strictEqual(metricas2.geral.totalErros, 2, 'Sessão 2: Total de erros deve ser 2');
assert.strictEqual(metricas2.geral.taxaAcertoGeral, 90, 'Sessão 2: Taxa de acerto deve ser 90%');
// 20 questões com 90% (>= 70%) deve marcar a aula como Concluído!
assert.strictEqual(materias[0].aulas[0].status, 'Concluído', 'Sessão 2: Aula deve ser Concluída com 90% de acerto');
console.log('  ✅ Sessão 2 (Questões CEX) validada com sucesso.');

// ========================================================
// SESSÃO 3: Questões Noturnas AFO (45 min, 15 resolvidas, 12 ac / 3 er) às 22h30 BRT
// No UTC, 22h30 BRT é 01h30 do dia seguinte (2026-11-05T01:30:00.000Z)
// ========================================================
const log3 = {
  id: 'log_3',
  data: '2026-11-05T01:30:00.000Z', // 22h30 BRT do dia 2026-11-04!
  materiaId: 'afo',
  aulaId: 'AFO_00',
  duracaoMinutos: 45,
  questoesResolvidas: 15,
  questoesAcertadas: 12,
  questoesErradas: 3,
  tipo: 'Questões'
};
materias = aplicarLogNaMateria(materias, log3);
historico.push(log3);

let metricas3 = calcularMetricasConsolidadas(materias, historico, { hojeReferenciaStr: '2026-11-04' });

// Invariante Fundamental: Q === A + E
assert.strictEqual(
  metricas3.geral.totalQuestoes,
  metricas3.geral.totalAcertos + metricas3.geral.totalErros,
  'Invariante quebrada: Q != A + E'
);
assert.strictEqual(metricas3.geral.totalQuestoes, 35, 'Total de questões deve ser 35');
assert.strictEqual(metricas3.geral.totalAcertos, 30, 'Total de acertos deve ser 30');
assert.strictEqual(metricas3.geral.totalErros, 5, 'Total de erros deve ser 5');
assert.strictEqual(metricas3.geral.totalHoras, 3.25, 'Total de horas deve ser 3.25h (1.5 + 1.0 + 0.75)');

// Validação do Card "Hoje" no fuso de Brasília (Sessão noturna DEVE entrar em Hoje!)
assert.strictEqual(metricas3.periodizadas.hoje.horas, 3.25, 'Hoje deve conter 3.25 horas');
assert.strictEqual(metricas3.periodizadas.hoje.questoes, 35, 'Hoje deve conter 35 questões');
assert.strictEqual(metricas3.periodizadas.hoje.acertos, 30, 'Hoje deve conter 30 acertos');
assert.strictEqual(metricas3.periodizadas.hoje.erros, 5, 'Hoje deve conter 5 erros');
console.log('  ✅ Sessão 3 Noturna (22h30 BRT) validada com fuso correto no card Hoje.');

// ========================================================
// TESTE DE NÃO-REBAIXAMENTO: Revisão na aula concluída
// ========================================================
const logRevisao = {
  id: 'log_4',
  data: '2026-11-05T02:00:00.000Z',
  materiaId: 'controle_externo',
  aulaId: 'CEX_00',
  duracaoMinutos: 30,
  tipo: 'Revisão'
};
materias = aplicarLogNaMateria(materias, logRevisao);
assert.strictEqual(materias[0].aulas[0].status, 'Concluído', 'Revisão NÃO deve rebaixar aula já concluída para Revisando');
console.log('  ✅ Regra de preservação de aula concluída validada com sucesso.');

console.log('\n🎉 TODOS OS TESTES DO BENCHMARK DA AUDITORIA FORAM APROVADOS COM 100% DE SUCESSO!');
