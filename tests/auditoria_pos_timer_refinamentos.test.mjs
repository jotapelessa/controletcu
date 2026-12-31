import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { StatusAula } from '../src/types.ts';
import { determinarStatusAulaReconciliada } from '../src/utils/aulaStatusUtils.ts';
import { calcularComparativoSemanalPorMateria } from '../src/utils/cronogramaUtils.ts';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';

test('AUD-04: Proteção contra auto-conclusão quando há progresso parcial explícito (< 100% ou paginaParou < paginasTotais)', () => {
  // 1. Sem progresso parcial: >=10 questões em tipo 'Questões' com >=70% conclui normalmente
  const semParcial = determinarStatusAulaReconciliada({
    statusAtual: StatusAula.NaoIniciado,
    tipoLog: 'Questões',
    questoesLog: 10,
    novasQuestResolv: 10,
    novasQuestAcertadas: 8
  });
  assert.equal(semParcial.novoStatus, StatusAula.Concluido);
  assert.equal(semParcial.temProgressoParcialExplicito, false);

  // 2. Com paginaParou < paginasTotais: NÃO deve auto-concluir mesmo com >=10 questões e 90%
  const comPaginaParcial = determinarStatusAulaReconciliada({
    statusAtual: StatusAula.NaoIniciado,
    tipoLog: 'Questões',
    questoesLog: 10,
    novasQuestResolv: 10,
    novasQuestAcertadas: 9,
    paginasLidas: 15,
    paginasTotais: 40
  });
  assert.notEqual(comPaginaParcial.novoStatus, StatusAula.Concluido);
  assert.equal(comPaginaParcial.novoStatus, StatusAula.LendoPDF);
  assert.equal(comPaginaParcial.temProgressoParcialExplicito, true);

  // 3. Com progressoPercentual < 100 e >=15 questões (regra geral): NÃO deve auto-concluir
  const comPctParcial = determinarStatusAulaReconciliada({
    statusAtual: StatusAula.LendoPDF,
    tipoLog: 'Teoria (PDF)',
    questoesLog: 15,
    novasQuestResolv: 15,
    novasQuestAcertadas: 14,
    progressoExplicito: 65
  });
  assert.notEqual(comPctParcial.novoStatus, StatusAula.Concluido);
  assert.equal(comPctParcial.novoStatus, StatusAula.LendoPDF);
  assert.equal(comPctParcial.temProgressoParcialExplicito, true);

  // 4. Com paginaParou === paginasTotais (40/40) e >=10 questões >=70%: pode auto-concluir
  const comPaginaCompleta = determinarStatusAulaReconciliada({
    statusAtual: StatusAula.LendoPDF,
    tipoLog: 'Questões',
    questoesLog: 10,
    novasQuestResolv: 10,
    novasQuestAcertadas: 8,
    paginasLidas: 40,
    paginasTotais: 40
  });
  assert.equal(comPaginaCompleta.novoStatus, StatusAula.Concluido);
  assert.equal(comPaginaCompleta.temProgressoParcialExplicito, false);

  // 5. Aula já concluída mantém status Concluído mesmo em Revisão
  const jaConcluida = determinarStatusAulaReconciliada({
    statusAtual: StatusAula.Concluido,
    tipoLog: 'Revisão',
    questoesLog: 0,
    novasQuestResolv: 0,
    novasQuestAcertadas: 0
  });
  assert.equal(jaConcluida.novoStatus, StatusAula.Concluido);

  // 6. Aula com tópicos pendentes nunca auto-conclui por questões
  const comTopicosPendentes = determinarStatusAulaReconciliada({
    statusAtual: StatusAula.LendoPDF,
    tipoLog: 'Questões',
    questoesLog: 20,
    novasQuestResolv: 20,
    novasQuestAcertadas: 20,
    topicosBase: [
      { id: 't1', ordem: 1, titulo: 'Tópico 1', concluido: true },
      { id: 't2', ordem: 2, titulo: 'Tópico 2', concluido: false }
    ]
  });
  assert.notEqual(comTopicosPendentes.novoStatus, StatusAula.Concluido);

  // 7. Verifica que App.tsx preserva progressoPercentual parcial acumulado (>0 e <100) ao chamar determinarStatusAulaReconciliada
  const appCode = readFileSync(resolve('src/App.tsx'), 'utf-8');
  assert.ok(appCode.includes('aulaAcumulada.progressoPercentual > 0'));
  assert.ok(appCode.includes('aulaAcumulada.progressoPercentual < 100'));
});

test('AUD-07: Comparativo Planejado × Realizado na Semana por Matéria (fuso Brasília + casarMateriaLog + isolamento tríade)', () => {
  const materias = [
    { id: 'controle_externo', nome: 'Controle Externo', sigla: 'CEX', cor: '#C5A059', aulas: [] },
    { id: 'afo_dir_financeiro', nome: 'AFO e Direito Financeiro', sigla: 'AFO', cor: '#38BDF8', aulas: [] },
    { id: 'auditoria_gov', nome: 'Auditoria Governamental', sigla: 'AUD', cor: '#34D399', aulas: [] }
  ];

  // Semana de 2026-11-19 (Quinta) => Segunda 2026-11-16 a Domingo 2026-11-22
  const hojeRef = '2026-11-19';
  const planejado = {
    controle_externo: 120,
    afo_dir_financeiro: 180
    // auditoria_gov não planejada (0), mas terá sessão realizada
  };

  const historico = [
    // Segunda 22h30 BRT (2026-11-17T01:30:00Z) via sigla 'CEX' -> entra na semana!
    {
      id: 'log_seg_noite',
      data: '2026-11-17T01:30:00.000Z',
      materiaId: 'CEX',
      aulaId: 'CEX_01',
      duracaoMinutos: 150,
      questoesResolvidas: 20,
      questoesAcertadas: 18,
      questoesErradas: 2,
      tipo: 'Teoria (PDF)'
    },
    // Quinta na semana corrente via alias 'afo'
    {
      id: 'log_qui',
      data: '2026-11-19T14:00:00-03:00',
      materiaId: 'afo',
      aulaId: 'AFO_01',
      duracaoMinutos: 90,
      questoesResolvidas: 10,
      questoesAcertadas: 8,
      questoesErradas: 2,
      tipo: 'Questões'
    },
    // Matéria não planejada estudada na semana
    {
      id: 'log_aud',
      data: '2026-11-18T10:00:00-03:00',
      materiaId: 'auditoria_gov',
      aulaId: 'AUD_00',
      duracaoMinutos: 45,
      questoesResolvidas: 0,
      questoesAcertadas: 0,
      questoesErradas: 0,
      tipo: 'Teoria (PDF)'
    },
    // Domingo da semana ANTERIOR (2026-11-15) -> NÃO deve entrar
    {
      id: 'log_semana_passada',
      data: '2026-11-15T20:00:00-03:00',
      materiaId: 'controle_externo',
      aulaId: 'CEX_00',
      duracaoMinutos: 120,
      questoesResolvidas: 15,
      questoesAcertadas: 12,
      questoesErradas: 3,
      tipo: 'Questões'
    },
    // Logs externos da tríade (QConcursos e SuperFlash) -> NÃO devem inflar realizado
    {
      id: 'qc_999',
      data: '2026-11-19T15:00:00-03:00',
      materiaId: 'controle_externo',
      aulaId: 'CEX_01',
      duracaoMinutos: 60,
      questoesResolvidas: 30,
      questoesAcertadas: 25,
      questoesErradas: 5,
      tipo: 'Questões',
      origem: 'qconcursos'
    },
    {
      id: 'sf_888',
      data: '2026-11-19T16:00:00-03:00',
      materiaId: 'afo_dir_financeiro',
      aulaId: 'AFO_01',
      duracaoMinutos: 30,
      questoesResolvidas: 20,
      questoesAcertadas: 18,
      questoesErradas: 2,
      tipo: 'Flashcards'
    }
  ];

  const comp = calcularComparativoSemanalPorMateria(materias, planejado, historico, hojeRef);

  assert.equal(comp.inicioSemanaStr, '2026-11-16');
  assert.equal(comp.fimSemanaStr, '2026-11-22');
  assert.equal(comp.totalMinutosPlanejados, 300);
  assert.equal(comp.totalMinutosRealizados, 285);
  assert.equal(comp.itens.length, 3);

  const cex = comp.itens.find(i => i.materiaId === 'controle_externo');
  assert.ok(cex);
  assert.equal(cex.minutosPlanejados, 120);
  assert.equal(cex.minutosRealizados, 150);
  assert.equal(cex.diferencaMinutos, 30);
  assert.equal(cex.percentualCumprido, 125);
  assert.equal(cex.questoesResolvidas, 20);

  const afo = comp.itens.find(i => i.materiaId === 'afo_dir_financeiro');
  assert.ok(afo);
  assert.equal(afo.minutosPlanejados, 180);
  assert.equal(afo.minutosRealizados, 90);
  assert.equal(afo.diferencaMinutos, -90);
  assert.equal(afo.percentualCumprido, 50);

  const aud = comp.itens.find(i => i.materiaId === 'auditoria_gov');
  assert.ok(aud);
  assert.equal(aud.minutosPlanejados, 0);
  assert.equal(aud.minutosRealizados, 45);
  assert.equal(aud.diferencaMinutos, 45);

  // Verifica integração estrutural em PlanejamentoSemanal.tsx preservando layout Desktop
  const planejCode = readFileSync(resolve('src/components/PlanejamentoSemanal.tsx'), 'utf-8');
  assert.ok(planejCode.includes('card-comparativo-semanal-materias'));
  assert.ok(planejCode.includes('Planejado × Realizado na Semana por Matéria'));
  assert.ok(planejCode.includes('lg:col-span-5') && planejCode.includes('lg:col-span-7'));
});

test('AUD-05: Paridade preservada de taxaAcertoGeral inteiro (85% para 28/33)', () => {
  const materias = [
    { id: 'controle_externo', nome: 'Controle Externo', sigla: 'CEX', cor: '#C5A059', aulas: [{ id: 'CEX_01', numero: 1, titulo: 'A1', status: StatusAula.LendoPDF, horasEstudadas: 0, questoesResolvidas: 0, questoesAcertadas: 0, questoesErradas: 0 }] },
    { id: 'afo_dir_financeiro', nome: 'AFO', sigla: 'AFO', cor: '#38BDF8', aulas: [{ id: 'AFO_00', numero: 0, titulo: 'A0', status: StatusAula.LendoPDF, horasEstudadas: 0, questoesResolvidas: 0, questoesAcertadas: 0, questoesErradas: 0 }] }
  ];
  const historico = [
    { id: 'l1', data: '2026-11-18T10:00:00-03:00', materiaId: 'controle_externo', aulaId: 'CEX_01', duracaoMinutos: 90, questoesResolvidas: 23, questoesAcertadas: 20, questoesErradas: 3, tipo: 'Questões' },
    { id: 'l2', data: '2026-11-18T22:30:00-03:00', materiaId: 'afo_dir_financeiro', aulaId: 'AFO_00', duracaoMinutos: 45, questoesResolvidas: 10, questoesAcertadas: 8, questoesErradas: 2, tipo: 'Questões' }
  ];
  const mc = calcularMetricasConsolidadas(materias, historico, { hojeReferenciaStr: '2026-11-18' });
  assert.equal(mc.geral.taxaAcertoGeral, 85);
});
