import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { MATERIAS_PADRAO, obterLinhaDoTempoAulas } from '../src/data.ts';
import { calcularMetricasConsolidadas, obterMetricasReconciliadasAula } from '../src/utils/metricasConsolidadas.ts';
import { mergeHistoricoLogs, reconciliarAulasComHistoricoAtivo } from '../src/utils/historicoMerger.ts';
import { calcularDeltaEdicaoAula, isAulaConcluidaEfetiva } from '../src/utils/aulaUtils.ts';
import { StatusAula } from '../src/types.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

test('AUD-N01: Sem pré-soma 2x em CicloEstudoSeccao e acumulação única de tópicos em App.tsx', () => {
  const cicloSrc = readFileSync(resolve(rootDir, 'src/components/CicloEstudoSeccao.tsx'), 'utf8');
  assert.ok(
    cicloSrc.includes('temQuestoesNoTopico'),
    'CicloEstudoSeccao deve continuar sinalizando concluido via temQuestoesNoTopico'
  );
  assert.ok(
    !cicloSrc.includes('questoesResolvidas: (t.questoesResolvidas || 0) + deltaRes'),
    'CicloEstudoSeccao NÃO deve pré-somar questões nos tópicos antes do handleAdicionarLogSessao'
  );

  const appSrc = readFileSync(resolve(rootDir, 'src/App.tsx'), 'utf8');
  assert.ok(
    appSrc.includes('prevT !== undefined ? (Number(prevT.questoesAcertadas) || 0) : (Number(t.questoesAcertadas) || 0)') &&
    appSrc.includes('prevT !== undefined ? (Number(prevT.questoesErradas) || 0) : (Number(t.questoesErradas) || 0)'),
    'App.tsx deve inicializar baseAc/baseErr a partir de prevT (zero para tópico novo) sem somar 2x'
  );
});

test('AUD-N02: obterLinhaDoTempoAulas isola QConcursos/SuperFlash e mantém ac + er === q', () => {
  const matCex = JSON.parse(JSON.stringify(MATERIAS_PADRAO.find(m => m.sigla === 'CEX')));
  matCex.aulas[0].horasEstudadas = 1;
  matCex.aulas[0].questoesResolvidas = 10;
  matCex.aulas[0].questoesAcertadas = 4;
  matCex.aulas[0].questoesErradas = 6;
  matCex.aulas[0].status = StatusAula.LendoPDF;

  const logsMistos = [
    {
      id: 'log_local_cex01',
      data: '2026-10-15T10:00:00-03:00',
      materiaId: 'CEX',
      aulaId: matCex.aulas[0].id,
      duracaoMinutos: 40,
      questoesResolvidas: 8,
      questoesAcertadas: 8,
      questoesErradas: 0,
      tipo: 'Questões'
    },
    {
      id: 'qc_999001',
      data: '2026-10-16T10:00:00-03:00',
      materiaId: 'controle_externo',
      aulaId: matCex.aulas[4].id,
      duracaoMinutos: 15,
      questoesResolvidas: 10,
      questoesAcertadas: 4,
      questoesErradas: 6,
      tipo: 'Questões (QConcursos)',
      origem: 'qconcursos'
    },
    {
      id: 'superflash_999002',
      data: '2026-10-16T11:00:00-03:00',
      materiaId: 'CEX',
      aulaId: matCex.aulas[5].id,
      duracaoMinutos: 20,
      questoesResolvidas: 15,
      questoesAcertadas: 12,
      questoesErradas: 3,
      tipo: 'Flashcards',
      origem: 'superflash'
    }
  ];

  const tl = obterLinhaDoTempoAulas(matCex, logsMistos);
  assert.equal(tl.totalEstudadas, 1, 'Apenas CEX_01 (TCU Local) deve contar como aula estudada');
  assert.equal(tl.aulaAtual?.id, matCex.aulas[0].id, 'Logs externos NÃO devem deslocar aulaAtual');

  const r0 = tl.aulasEstudadas[0];
  assert.equal(r0.questoesResolvidas, 10);
  assert.equal(r0.questoesAcertadas, 4);
  assert.equal(r0.questoesErradas, 6);
  assert.equal(r0.questoesAcertadas + r0.questoesErradas, r0.questoesResolvidas, 'Invariante ac + er === q preservada');
});

test('AUD-N03: EstatisticasDesempenho não vaza log com topicoId para rateio equitativo', () => {
  const estSrc = readFileSync(resolve(rootDir, 'src/components/EstatisticasDesempenho.tsx'), 'utf8');
  assert.ok(
    estSrc.includes('else if (aula.topicos && aula.topicos.length > 0 && !l.topicosQuestoes && !l.topicoId)'),
    'reconciliarQuestoesTopico deve exigir !l.topicosQuestoes && !l.topicoId'
  );
});

test('AUD-N04 & AUD-N27: Clamping de deltaAcertos, métricas atômicas por aula e editor reconciliado em /material', () => {
  const aulaOriginal = {
    id: 'CEX_01',
    numero: 1,
    titulo: 'Aula 01',
    status: StatusAula.LendoPDF,
    horasEstudadas: 1,
    questoesResolvidas: 10,
    questoesAcertadas: 5,
    questoesErradas: 5
  };

  // Cenário prova: (1h, 10Q, 5A, 5E) -> (2h, 12Q, 10A, 2E)
  const delta = calcularDeltaEdicaoAula('controle_externo', aulaOriginal, 2, 12, 10, StatusAula.LendoPDF);
  assert.ok(delta.logGerado, 'Deve gerar log incremental');
  assert.equal(delta.logGerado.questoesResolvidas, 2);
  assert.equal(delta.logGerado.questoesAcertadas, 2, 'deltaAcertos deve ser clampado para <= deltaQuestoes');
  assert.equal(delta.logGerado.questoesErradas, 0);
  assert.equal(
    delta.logGerado.questoesAcertadas + delta.logGerado.questoesErradas,
    delta.logGerado.questoesResolvidas
  );

  // AUD-N27: Seleção atômica em obterMetricasReconciliadasAula sem Math.max cruzado
  const reconc = obterMetricasReconciliadasAula(
    { ...aulaOriginal, questoesAcertadas: 4, questoesErradas: 6 },
    [{
      id: 'log_div_1',
      data: '2026-10-15T10:00:00-03:00',
      materiaId: 'controle_externo',
      aulaId: 'CEX_01',
      duracaoMinutos: 40,
      questoesResolvidas: 8,
      questoesAcertadas: 8,
      questoesErradas: 0,
      tipo: 'Questões'
    }]
  );
  assert.deepEqual(
    { q: reconc.questoesResolvidas, a: reconc.questoesAcertadas, e: reconc.questoesErradas, taxa: reconc.taxaAcerto },
    { q: 10, a: 4, e: 6, taxa: 40 },
    'Não deve inventar taxa híbrida (10Q, 8A, 2E = 80%)'
  );

  const cursosSrc = readFileSync(resolve(rootDir, 'src/components/CursosEstrategia.tsx'), 'utf8');
  assert.ok(
    cursosSrc.includes('const reconc = obterMetricasReconciliadasAula(aula, logsMateria);') &&
    cursosSrc.includes('const reconc = obterMetricasReconciliadasAula(originalAula, logsDaAula);'),
    'CursosEstrategia deve inicializar e salvar edição a partir das métricas reconciliadas'
  );
});

test('AUD-N05: mergeHistoricoLogs não sobrescreve campos definidos com undefined e App preserva metadados', () => {
  const localSnap = [{
    id: 'qc_meta_1',
    data: '2026-10-15T12:00:00-03:00',
    materiaId: 'controle_externo',
    aulaId: 'CEX_01',
    duracaoMinutos: 15,
    questoesResolvidas: 10,
    questoesAcertadas: 8,
    questoesErradas: 2,
    tipo: 'Questões (QConcursos)',
    origem: 'qconcursos',
    banca: 'CESPE',
    questionId: 'Q12345',
    paginaParou: 50,
    paginasTotais: 50,
    progressoPercentual: 100
  }];
  const remotePartial = [{
    id: 'qc_meta_1',
    data: '2026-10-15T12:00:00-03:00',
    materiaId: 'controle_externo',
    aulaId: 'CEX_01',
    duracaoMinutos: 15,
    questoesResolvidas: 10,
    questoesAcertadas: 8,
    questoesErradas: 2,
    tipo: 'Questões (QConcursos)',
    origem: undefined,
    banca: undefined,
    questionId: undefined,
    paginaParou: undefined,
    paginasTotais: undefined,
    progressoPercentual: undefined
  }];

  const [merged] = mergeHistoricoLogs(localSnap, remotePartial);
  assert.equal(merged.progressoPercentual, 100);
  assert.equal(merged.paginaParou, 50);
  assert.equal(merged.paginasTotais, 50);
  assert.equal(merged.origem, 'qconcursos');
  assert.equal(merged.banca, 'CESPE');
  assert.equal(merged.questionId, 'Q12345');

  const appSrc = readFileSync(resolve(rootDir, 'src/App.tsx'), 'utf8');
  assert.ok(appSrc.includes('cleanUndefinedKeys') && appSrc.includes('...p,'), 'App.tsx deve preservar ...p e remover chaves undefined no sync Cloud');
});

test('AUD-N06, AUD-N21 & AUD-N25: Preservação manual, não rebaixamento por rateio e CEX_01 limpa', () => {
  // AUD-N21: CEX_01 nasce sem tópicos pré-concluídos
  const cex01 = MATERIAS_PADRAO.find(m => m.sigla === 'CEX').aulas.find(a => a.id === 'CEX_01');
  assert.ok(cex01 && cex01.topicos && cex01.topicos.length > 0);
  assert.equal(
    cex01.topicos.filter(t => t.concluido).length,
    0,
    'CEX_01 padrão NÃO deve possuir tópicos pré-marcados como concluídos'
  );

  // AUD-N06: preservarStatusManualSemLog: true preserva conclusão manual sem apagar tópicos concluídos
  const matManual = {
    id: 'controle_externo',
    nome: 'Controle Externo',
    sigla: 'CEX',
    cor: '#38BDF8',
    aulas: [{
      id: 'CEX_02',
      numero: 2,
      titulo: 'Aula 02',
      status: StatusAula.Concluido,
      dataConclusao: '2026-10-15',
      progressoPercentual: 100,
      horasEstudadas: 3, // órfão sem log
      questoesResolvidas: 20, // órfão sem log
      questoesAcertadas: 15,
      questoesErradas: 5,
      topicos: [
        { id: 't1', ordem: 1, titulo: 'T1', concluido: true, tags: [] },
        { id: 't2', ordem: 2, titulo: 'T2', concluido: true, tags: [] }
      ]
    }]
  };

  const [matPreservada] = reconciliarAulasComHistoricoAtivo([matManual], [], undefined, {
    preservarStatusManualSemLog: true
  });
  assert.equal(matPreservada.aulas[0].status, StatusAula.Concluido, 'Status manual Concluído deve ser preservado');
  assert.equal(matPreservada.aulas[0].dataConclusao, '2026-10-15');
  assert.ok(matPreservada.aulas[0].topicos.every(t => t.concluido), 'Tópicos manuais concluídos devem ser preservados');
  assert.equal(matPreservada.aulas[0].horasEstudadas, 0, 'Contadores órfãos sem log continuam zerados');

  const [matResetTombstone] = reconciliarAulasComHistoricoAtivo([matManual], []);
  assert.equal(matResetTombstone.aulas[0].status, StatusAula.NaoIniciado, 'Sem preservarStatusManualSemLog, exclusões ainda resetam');

  // AUD-N25: Aula Concluído + log sem topicosQuestoes/progressoPercentual não sofre rebaixamento por rateio sintético
  const matAfo = {
    id: 'afo_dir_financeiro',
    nome: 'AFO',
    sigla: 'AFO',
    cor: '#10B981',
    aulas: [{
      id: 'AFO_01',
      numero: 1,
      titulo: 'AFO 01',
      status: StatusAula.Concluido,
      progressoPercentual: 100,
      horasEstudadas: 1,
      questoesResolvidas: 20,
      questoesAcertadas: 16,
      questoesErradas: 4,
      topicos: [
        { id: 'at1', ordem: 1, titulo: 'AT1', concluido: false, tags: [] },
        { id: 'at2', ordem: 2, titulo: 'AT2', concluido: false, tags: [] }
      ]
    }]
  };
  const logSemRateio = {
    id: 'log_afo_rapido_1',
    data: '2026-10-15T10:00:00-03:00',
    materiaId: 'afo_dir_financeiro',
    aulaId: 'AFO_01',
    duracaoMinutos: 60,
    questoesResolvidas: 20,
    questoesAcertadas: 16,
    questoesErradas: 4,
    tipo: 'Questões'
  };
  const [matAfoReconc] = reconciliarAulasComHistoricoAtivo([matAfo], [logSemRateio]);
  assert.equal(matAfoReconc.aulas[0].status, StatusAula.Concluido, 'Rateio sintético não deve rebaixar aula Concluído');
  assert.equal(isAulaConcluidaEfetiva(matAfoReconc.aulas[0]), true, 'Aula deve permanecer efetivamente concluída');

  const planSrc = readFileSync(resolve(rootDir, 'src/components/PlanejamentoSemanal.tsx'), 'utf8');
  assert.ok(planSrc.includes('progressoPercentual: concluirAulaLog ? 100'), 'Sessão rápida deve gravar progressoPercentual no log');
});

test('AUD-N24: Ritmo Real 7d não zera aula iniciada há >7 dias e concluída hoje', () => {
  const matCex = {
    id: 'controle_externo',
    nome: 'Controle Externo',
    sigla: 'CEX',
    cor: '#38BDF8',
    aulas: [{
      id: 'CEX_01',
      numero: 1,
      titulo: 'Aula 01',
      status: StatusAula.Concluido,
      progressoPercentual: 100,
      dataConclusao: '2026-10-15',
      horasEstudadas: 2,
      questoesResolvidas: 30,
      questoesAcertadas: 25,
      questoesErradas: 5
    }]
  };
  const logs = [
    {
      id: 'l_parcial',
      data: '2026-10-01T10:00:00-03:00',
      materiaId: 'CEX',
      aulaId: 'CEX_01',
      duracaoMinutos: 60,
      questoesResolvidas: 10,
      questoesAcertadas: 8,
      questoesErradas: 2,
      progressoPercentual: 40,
      tipo: 'Teoria (PDF)'
    },
    {
      id: 'l_final',
      data: '2026-10-15T10:00:00-03:00',
      materiaId: 'CEX',
      aulaId: 'CEX_01',
      duracaoMinutos: 60,
      questoesResolvidas: 20,
      questoesAcertadas: 17,
      questoesErradas: 3,
      progressoPercentual: 100,
      tipo: 'Questões'
    }
  ];

  const mcComData = calcularMetricasConsolidadas([matCex], logs, { hojeReferenciaStr: '2026-10-15' });
  assert.equal(mcComData.ritmo.aulasConcluidasUltimos7Dias, 1, 'Deve contar 1 aula concluída nos últimos 7 dias');

  const matSemData = { ...matCex, aulas: [{ ...matCex.aulas[0], dataConclusao: undefined }] };
  const mcSemData = calcularMetricasConsolidadas([matSemData], logs, { hojeReferenciaStr: '2026-10-15' });
  assert.equal(mcSemData.ritmo.aulasConcluidasUltimos7Dias, 1, 'Mesmo sem dataConclusao na Aula, alias + log 100% deve contar 1');
});

test('AUD-N26: Refs síncronos pré-push em App.tsx e mergeHistoricoLogs no Hub SSE (server.ts)', () => {
  const appSrc = readFileSync(resolve(rootDir, 'src/App.tsx'), 'utf8');
  assert.ok(appSrc.includes('const historicoAtualizado = [...novosLogs, ...(historicoRef.current || [])];'));
  assert.ok(appSrc.includes('const historicoPosEdicao: LogSessao[] = [...prevHistEdicao];'));
  assert.ok(appSrc.includes('const novasMaterias = reconciliarAulasComHistoricoAtivo(materiasRef.current || materias, novoHistorico, [targetMatCanon]);'));
  assert.ok(appSrc.includes('const novasMateriasPurge = reconciliarAulasComHistoricoAtivo(materiasRef.current || materias, novoHistorico, [canonMatId]);'));

  const serverSrc = readFileSync(resolve(rootDir, 'server.ts'), 'utf8');
  assert.ok(serverSrc.includes('mergeHistoricoLogs('), 'server.ts /api/live-sync/push deve mesclar historico sem sobrescrever logs concorrentes');
  assert.ok(serverSrc.includes('version: "v42-20261119"'), 'server.ts deve reportar versão v42-20261119');
});
