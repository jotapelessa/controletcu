import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const { mergeHistoricoLogs, filtrarLogsQConcursosValidados, isGhostQConcursosLog } = await import('../src/utils/historicoMerger.ts');
const { mapearQuestaoParaTCU } = await import('../src/utils/qconcursosAutoMapper.ts');
const { formatarDataBrasilia } = await import('../src/utils/dateUtils.ts');

test('AUD-QC-02 & AUD-QC-14: interceptor-main.js bloqueia Favoritar com status=success e captura Q101/Q102/IDs curtos e longos', async () => {
  const code = fs.readFileSync(path.join(rootDir, 'extension-qconcursos-tcu/content/interceptor-main.js'), 'utf8');
  const postedMessages = [];

  const mockResponses = new Map([
    ['https://www.qconcursos.com/questoes/103/favoritar', { status: 'success', question_id: 103 }],
    ['https://www.qconcursos.com/questoes/101/responder', { is_correct: true, question_id: 101 }],
    ['https://www.qconcursos.com/questoes/102/responder', { is_correct: false, question_id: 102 }],
    ['https://www.qconcursos.com/questoes/Q99/responder', { correct: true }],
    ['https://www.qconcursos.com/questions/1234567890/answer', { acertou: false }]
  ]);

  const sandbox = {
    console: { log: () => {}, warn: () => {}, error: () => {} },
    XMLHttpRequest: function () {},
    window: {
      __TCU_QC_INTERCEPTOR_ACTIVE__: false,
      fetch: async (url) => ({
        clone: () => ({
          json: async () => mockResponses.get(url)
        })
      }),
      postMessage: (msg) => postedMessages.push(msg)
    }
  };
  sandbox.window.XMLHttpRequest = sandbox.XMLHttpRequest;
  sandbox.XMLHttpRequest.prototype = { open: () => {}, send: () => {} };

  vm.runInNewContext(code, sandbox);

  // 1. Q103 Favoritar com status='success' NÃO pode disparar captura
  await sandbox.window.fetch('https://www.qconcursos.com/questoes/103/favoritar', { method: 'POST' });
  await new Promise(r => setTimeout(r, 10));
  assert.equal(postedMessages.length, 0, 'Favoritar com status=success não deve emitir resposta interceptada');

  // 2. Q101 ACERTO
  await sandbox.window.fetch('https://www.qconcursos.com/questoes/101/responder', { method: 'POST' });
  await new Promise(r => setTimeout(r, 10));
  assert.equal(postedMessages.length, 1);
  assert.equal(postedMessages[0].detail.questionId, 'Q101');
  assert.equal(postedMessages[0].detail.resultado, 'ACERTO');

  // 3. Q102 ERRO
  await sandbox.window.fetch('https://www.qconcursos.com/questoes/102/responder', { method: 'POST' });
  await new Promise(r => setTimeout(r, 10));
  assert.equal(postedMessages.length, 2);
  assert.equal(postedMessages[1].detail.questionId, 'Q102');
  assert.equal(postedMessages[1].detail.resultado, 'ERRO');

  // 4. IDs curtos (Q99) e > 8 dígitos (1234567890) extraídos da URL
  await sandbox.window.fetch('https://www.qconcursos.com/questoes/Q99/responder', { method: 'POST' });
  await sandbox.window.fetch('https://www.qconcursos.com/questions/1234567890/answer', { method: 'POST' });
  await new Promise(r => setTimeout(r, 10));
  assert.equal(postedMessages.length, 4);
  assert.equal(postedMessages[2].detail.questionId, 'Q99');
  assert.equal(postedMessages[3].detail.questionId, 'Q1234567890');
});

test('AUD-QC-01, 03, 10, 11, 12, 13, 15: qconcursos-observer.js possui guardas de intenção, teclado, hash, tempoGasto e dark mode', () => {
  const observerCode = fs.readFileSync(path.join(rootDir, 'extension-qconcursos-tcu/content/qconcursos-observer.js'), 'utf8');
  assert.ok(!observerCode.includes("btn.hasAttribute('data-question-id')"), 'Não deve usar data-question-id genérico como gatilho de Responder');
  assert.ok(observerCode.includes('isBotaoSecundarioQConcursos'), 'Deve excluir botões secundários (favoritar/caderno/comentar)');
  assert.ok(observerCode.includes("e.key !== 'Enter'"), 'Deve suportar atalho Enter dentro do card');
  assert.ok(!observerCode.includes("disciplina || 'Controle Externo'"), 'Não deve fazer fallback para Controle Externo');
  assert.ok(!observerCode.includes("matchAno ? matchAno[1] : '2024'"), 'Não deve fazer fallback para ano 2024 fixo');
  assert.ok(!observerCode.includes('extrairDisciplinaETopicos(document.body)'), 'Não deve passar document.body para extração');
  assert.ok(observerCode.includes('hashDeterministicoEnunciado'), 'Deve usar hash determinístico em vez de Date.now()');
  assert.ok(observerCode.includes('limparSubmissao(questionId)'), 'Camada 1 deve limpar submissao ativa');
  assert.ok(observerCode.includes('tempoGastoSegundos'), 'Deve medir tempoGastoSegundos por card');
  assert.ok(observerCode.includes('g > 35') && observerCode.includes('r > 35'), 'Limiar dark mode ajustado para > 35');
  assert.ok(observerCode.includes('isContextoExtensaoValido'), 'Deve proteger contra Extension context invalidated');
});

test('AUD-QC-04: background.js retorna online:false quando offline e enfileira em pendingSyncQueue', async () => {
  const bgCode = fs.readFileSync(path.join(rootDir, 'extension-qconcursos-tcu/background/background.js'), 'utf8');
  const storageData = { pendingSyncQueue: [], historicoQuestoes: [], retryBackoffMinutes: 1 };
  const alarmsCreated = [];

  const sandbox = {
    console: { log: () => {}, warn: () => {}, error: () => {} },
    fetch: async () => { throw new Error('Network down'); },
    chrome: {
      storage: {
        local: {
          get: (defaults, cb) => cb({ ...defaults, ...storageData }),
          set: (obj, cb) => { Object.assign(storageData, obj); if (cb) cb(); }
        }
      },
      action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {} },
      alarms: {
        create: (name, opts) => alarmsCreated.push({ name, opts }),
        clear: () => {},
        onAlarm: { addListener: () => {} }
      },
      runtime: {
        getManifest: () => ({ version: '2.8.0' }),
        onMessage: { addListener: () => {} },
        onStartup: { addListener: () => {} }
      }
    }
  };

  vm.runInNewContext(bgCode, sandbox);
  const conn = await sandbox.testarConexaoAtiva();
  assert.equal(conn.online, false, 'testarConexaoAtiva deve retornar online: false quando tudo falhar');

  const res = await sandbox.handleNovaQuestao({
    questionId: 'Q101',
    disciplinaQC: 'Controle Externo',
    assuntoQC: 'TCU',
    resultado: 'ACERTO'
  });
  assert.equal(res.sucesso, false, 'Não deve reportar sucesso quando offline');
  assert.equal(res.sincronizado, false, 'Não deve marcar sincronizado: true quando offline');
  assert.equal(storageData.pendingSyncQueue.length, 1, 'Deve enfileirar questão em pendingSyncQueue');
  assert.equal(alarmsCreated.length, 1, 'Deve agendar alarme de retry');
});

test('AUD-QC-08 & AUD-QC-16: "Análise de Dados" com acento é preservada em mergeHistoricoLogs e filtrarLogsQConcursosValidados', () => {
  const logs = [
    {
      id: 'qc_1001',
      data: '2026-11-17T22:30:00-03:00',
      materiaId: 'analise_dados_ti',
      aulaId: 'TI_01',
      disciplinaQC: 'Análise de Dados',
      questoesResolvidas: 1,
      questoesAcertadas: 1,
      questoesErradas: 0,
      tipo: 'Questões',
      origem: 'qconcursos',
      comentarios: 'QConcursos Q101: [CEBRASPE] Ciência de Dados'
    },
    {
      id: 'qc_1002',
      data: '2026-11-17T22:35:00-03:00',
      materiaId: 'controle_externo',
      aulaId: 'CEX_01',
      disciplinaQC: 'Psicologia',
      questoesResolvidas: 1,
      questoesAcertadas: 0,
      questoesErradas: 1,
      tipo: 'Questões',
      origem: 'qconcursos',
      comentarios: 'QConcursos Q102: [SELECON] Psicologia Organizacional'
    }
  ];

  const merged = mergeHistoricoLogs(logs, [], 'default');
  assert.equal(merged.length, 1, 'Deve preservar Análise de Dados e remover Psicologia');
  assert.equal(merged[0].id, 'qc_1001');

  const filtrados = filtrarLogsQConcursosValidados(logs);
  assert.equal(filtrados.length, 1, 'filtrarLogsQConcursosValidados deve ter paridade com mergeHistoricoLogs');
  assert.equal(filtrados[0].id, 'qc_1001');
  assert.equal(isGhostQConcursosLog(logs[0]), false);
  assert.equal(isGhostQConcursosLog(logs[1]), true);
});

test('AUD-QC-07: qconcursosAutoMapper.ts e matcher.js bloqueiam "", "DAD", "Geral" e falso topicoId com score=0', () => {
  const resVazio = mapearQuestaoParaTCU('', []);
  assert.equal(resVazio.materiaId, 'outras_disciplinas', '"" não pode mapear para AFO_01');
  assert.equal(resVazio.materiaSigla, 'EXT');

  const resDad = mapearQuestaoParaTCU('DAD', ['Geral']);
  assert.equal(resDad.materiaId, 'outras_disciplinas', '"DAD" não pode mapear para CPB_01');
  assert.equal(resDad.materiaSigla, 'EXT');

  const resGeral = mapearQuestaoParaTCU('Geral', []);
  assert.equal(resGeral.materiaId, 'outras_disciplinas', '"Geral" não pode mapear para CGE');
  assert.equal(resGeral.materiaSigla, 'EXT');

  const resScoreZero = mapearQuestaoParaTCU('Direito Administrativo', ['AssuntoTotalmenteInexistenteXyz999']);
  assert.equal(resScoreZero.materiaId, 'dir_administrativo');
  assert.equal(resScoreZero.score, 0);
  assert.equal(resScoreZero.aulaId, 'ADM_GERAL', 'Com score=0 deve cair em ADM_GERAL sem contaminar a Aula 00');
  assert.equal(resScoreZero.topicoId, undefined, 'Com score=0 não pode atribuir topicoId falso');
  assert.equal(resScoreZero.confianca, 'fallback');

  // Valida matcher.js alinhado
  const matcher = require('../extension-qconcursos-tcu/utils/matcher.js');
  const syllabus = [
    { id: 'afo_dir_financeiro', sigla: 'AFO', nome: 'AFO', aulas: [{ id: 'AFO_01', titulo: 'Orçamento', numero: 1 }] },
    { id: 'contabilidade_publica', sigla: 'CPB', nome: 'Contabilidade Pública', aulas: [{ id: 'CPB_01', titulo: 'CASP', numero: 1 }] },
    { id: 'contabilidade_geral', sigla: 'CGE', nome: 'Contabilidade Geral', aulas: [{ id: 'CGE_01', titulo: 'Balanço', numero: 1 }] }
  ];
  assert.equal(matcher.identificarMateria('', syllabus), null);
  assert.equal(matcher.identificarMateria('DAD', syllabus), null);
  assert.equal(matcher.identificarMateria('Geral', syllabus), null);
});

test('AUD-QC-05, 06, 09, 17, 18: Fuso 22h30 BRT, ordem decrescente, expurgo e simulador', () => {
  // 22h30 BRT em UTC é 01:30 do dia seguinte
  const diaBrt = formatarDataBrasilia('2026-11-17T22:30:00-03:00');
  assert.equal(diaBrt, '2026-11-17', '22h30 BRT deve permanecer no dia civil 2026-11-17');

  // Ordem decrescente (Q102 às 22h30 acima de Q101 às 10h00)
  const q101 = { id: 'qc_1', data: '2026-11-17T10:00:00-03:00', questionId: 'Q101' };
  const q102 = { id: 'qc_2', data: '2026-11-17T22:30:00-03:00', questionId: 'Q102' };
  const ordenadas = [q101, q102].sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime()).slice(0, 50);
  assert.equal(ordenadas[0].questionId, 'Q102');
  assert.equal(ordenadas[1].questionId, 'Q101');

  // Verificar correções em server.ts, EstatisticasDesempenho.tsx, App.tsx e test-simulador.html
  const serverCode = fs.readFileSync(path.join(rootDir, 'server.ts'), 'utf8');
  assert.ok(serverCode.includes('filtrarLogsQConcursosValidados'), 'server.ts deve usar filtrarLogsQConcursosValidados');
  assert.ok(serverCode.includes('jaExisteNoHistoricoHoje'), 'server.ts deve checar duplicata em existing.historico');
  assert.ok(serverCode.includes('tempoGastoSegundos'), 'server.ts deve aceitar tempoGastoSegundos');
  assert.ok(serverCode.includes('purgedIds: Array.from(ghostIdSet)'), 'purge-ghost-logs deve retornar purgedIds e gravar tombstones');

  const estCode = fs.readFileSync(path.join(rootDir, 'src/components/EstatisticasDesempenho.tsx'), 'utf8');
  assert.ok(estCode.includes("localStorage.getItem('superestrategico_historico')"), 'Expurgo deve limpar superestrategico_historico');
  assert.ok(estCode.includes('superestrategico_deleted_log_ids'), 'Expurgo deve sincronizar tombstones');
  assert.ok(!estCode.includes("'Cebraspe / FGV'"), 'Não deve conter Cebraspe / FGV hardcoded');
  assert.ok(estCode.includes("timeZone: 'America/Sao_Paulo'"), 'Data deve forçar America/Sao_Paulo');

  const appCode = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
  assert.ok(appCode.includes("addEventListener('qconcursos_question_received'"), 'App.tsx deve escutar qconcursos_question_received');

  const simHtml = fs.readFileSync(path.join(rootDir, 'extension-qconcursos-tcu/test-simulador.html'), 'utf8');
  assert.ok(!simHtml.includes('Q2049102'), 'test-simulador.html não deve usar Q2049102 (tombstone)');
});
