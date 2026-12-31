import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mesclarRevisoes } from '../src/utils/revisaoMerger.ts';
import { calcularDiferencaDiasBrasilia } from '../src/utils/dateUtils.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), 'utf-8');
}

test('AUD-PWA-01/02: mesclarRevisoes preserva concluida: true, maior etapa, historico mais recente e itens únicos', () => {
  const remote = [
    {
      id: 'rev_1',
      concluida: false,
      etapa: 2,
      historico: [{ data: '2026-11-10T10:00:00.000Z', acertos: 8 }],
    },
    {
      id: 'rev_2',
      concluida: true,
      etapa: 3,
      historico: [{ data: '2026-11-11T10:00:00.000Z', acertos: 10 }],
    },
    {
      id: 'rev_3',
      concluida: false,
      etapa: 1,
      historico: [{ data: '2026-11-12T10:00:00.000Z', acertos: 5 }],
    },
    {
      id: 'rev_remote_only',
      concluida: false,
      etapa: 1,
      historico: [],
    },
  ];

  const local = [
    {
      id: 'rev_1',
      concluida: true, // local concluiu -> deve vencer
      etapa: 1,
      historico: [{ data: '2026-11-09T10:00:00.000Z', acertos: 7 }],
    },
    {
      id: 'rev_2',
      concluida: false, // remote concluiu -> remote deve vencer
      etapa: 3,
      historico: [{ data: '2026-11-15T10:00:00.000Z', acertos: 9 }],
    },
    {
      id: 'rev_3',
      concluida: false,
      etapa: 2, // mesma concluida, etapa maior -> local vence
      historico: [{ data: '2026-11-10T10:00:00.000Z', acertos: 6 }],
    },
    {
      id: 'rev_local_only',
      concluida: false,
      etapa: 1,
      historico: [],
    },
  ];

  const merged = mesclarRevisoes(remote, local);
  const byId = new Map(merged.map((r) => [r.id, r]));

  assert.equal(merged.length, 5);
  assert.equal(byId.get('rev_1')?.concluida, true);
  assert.equal(byId.get('rev_2')?.concluida, true);
  assert.equal(byId.get('rev_3')?.etapa, 2);
  assert.ok(byId.has('rev_remote_only'));
  assert.ok(byId.has('rev_local_only'));

  // Desempate por timestamp mais recente no historico
  const tieRemote = [
    {
      id: 'rev_tie',
      concluida: false,
      etapa: 2,
      historico: [{ data: '2026-11-10T10:00:00.000Z' }],
    },
  ];
  const tieLocal = [
    {
      id: 'rev_tie',
      concluida: false,
      etapa: 2,
      historico: [{ data: '2026-11-10T10:00:00.000Z' }, { data: '2026-11-14T15:00:00.000Z' }],
    },
  ];
  const tieMerged = mesclarRevisoes(tieRemote, tieLocal);
  assert.equal(tieMerged[0].historico.length, 2);

  // Entradas vazias/nulas não quebram
  assert.deepEqual(mesclarRevisoes(undefined, undefined), []);
  assert.deepEqual(mesclarRevisoes(null, [{ id: 'a', etapa: 1 }]), [{ id: 'a', etapa: 1 }]);
});

test('AUD-PWA-01: server.ts suporta revisoes no /api/live-sync/push com merge seguro e respeito a scope', () => {
  const serverSrc = readRepoFile('server.ts');
  assert.match(serverSrc, /import\s+\{\s*mesclarRevisoes\s*\}\s+from\s+["']\.\/src\/utils\/revisaoMerger\.ts["']/);
  assert.match(serverSrc, /simulados,\s*\n\s*revisoes,\s*\n\s*redacoes,/);
  assert.match(serverSrc, /scope\s*!==\s*"gabarito"\s*&&\s*scope\s*!==\s*"timer"\s*&&\s*revisoes\s*!==\s*undefined/);
  assert.match(serverSrc, /mesclarRevisoes\(.*revisoes.*existing\?\.revisoes/);
  assert.match(serverSrc, /revisoes:\s*mergedRevisoes,/);
});

test('AUD-PWA-01/02/06/08/09: App.tsx integra revisoes, simulados, redacoes, modo_revisao e flashcards_inventory', () => {
  const appSrc = readRepoFile('src/App.tsx');

  // Definição e uso de mesclarRevisoes nos 3 ramos de syncDadosFromCloud + applyIncomingLiveSyncPacket + realtimeChannel
  assert.match(appSrc, /const\s+mesclarRevisoes\s*=/);
  const matches = appSrc.match(/mesclarRevisoes\(/g) || [];
  assert.ok(matches.length >= 5, `Esperado >= 5 chamadas a mesclarRevisoes em App.tsx, encontrado ${matches.length}`);

  // pushLiveSyncState('full') envia revisoes
  assert.match(appSrc, /payload\.revisoes\s*=\s*revisoesRef\.current\s*\?\?\s*\[\]/);

  // auto-sync useEffect inclui redacoesHistorico
  assert.match(appSrc, /\[materias,\s*ciclo,\s*simulados,\s*revisoes,\s*historico,\s*redacoesHistorico,\s*userSession\]/);

  // realtimeChannel mescla simulados, revisoes e redacoes
  assert.match(appSrc, /if\s*\(newRow\.simulados\s*&&\s*Array\.isArray\(newRow\.simulados\)\)/);
  assert.match(appSrc, /if\s*\(newRow\.revisoes\s*&&\s*Array\.isArray\(newRow\.revisoes\)\)/);
  assert.match(appSrc, /remoteRedacoesRealtime/);

  // buildLiveConfiguracoes e aplicarConfiguracoesLocais incluem modo_revisao e flashcards_inventory
  assert.match(appSrc, /modo_revisao:\s*localStorage\.getItem\(['"]superestrategico_modo_revisao['"]\)/);
  assert.match(appSrc, /flashcards_inventory:\s*getLocalStorageItemJson\(['"]superflash_inventory['"]\)/);
  assert.match(appSrc, /if\s*\(conf\.modo_revisao\s*===\s*['"]ciclo_disciplina['"]\s*\|\|\s*conf\.modo_revisao\s*===\s*['"]ebbinghaus_srs['"]\)/);

  // DashboardStats e IADiagnostico recebem redacoes={redacoesHistorico}
  assert.match(appSrc, /<DashboardStats[\s\S]*?redacoes=\{redacoesHistorico\}/);
  assert.match(appSrc, /<IADiagnostico[\s\S]*?redacoes=\{redacoesHistorico\}/);
});

test('AUD-PWA-03: PlanejamentoSemanal dispara superestrategico_config_updated apenas em alterações locais', () => {
  const planSrc = readRepoFile('src/components/PlanejamentoSemanal.tsx');
  assert.match(
    planSrc,
    /if\s*\(isRemoteUpdatingRef\.current\)\s*\{[\s\S]*?isRemoteUpdatingRef\.current\s*=\s*false;[\s\S]*?return;[\s\S]*?\}\s*const currentRaw[\s\S]*?if\s*\(currentRaw\s*!==\s*novoJson\)\s*\{\s*localStorage\.setItem\(['"]superestrategico_planejamento_semanal['"],\s*novoJson\);\s*window\.dispatchEvent\(new Event\(['"]superestrategico_config_updated['"]\)\);\s*\}/
  );
});

test('AUD-PWA-04 & AUD-REV-01: RevisoesEspacadas escuta sync remoto e calcula diasAtraso via calcularDiferencaDiasBrasilia', () => {
  const revSrc = readRepoFile('src/components/RevisoesEspacadas.tsx');
  assert.match(revSrc, /window\.addEventListener\(['"]superestrategico_remote_sync['"],\s*syncModo\)/);
  assert.match(revSrc, /window\.addEventListener\(['"]superestrategico_config_updated['"],\s*syncModo\)/);
  assert.match(revSrc, /calcularDiferencaDiasBrasilia\(rev\.dataRevisaoAlvo,\s*getHojeBrasiliaStr\(\)\)/);

  // Teste comportamental de calcularDiferencaDiasBrasilia para horário noturno (22h30 BRT = 01h30 UTC do dia seguinte)
  const atraso = calcularDiferencaDiasBrasilia('2026-11-16T22:30:00-03:00', '2026-11-17');
  assert.equal(atraso, 1);
  const mesmoDia = calcularDiferencaDiasBrasilia('2026-11-17T22:30:00-03:00', '2026-11-17');
  assert.equal(mesmoDia, 0);
});

test('AUD-PWA-05, AUD-PWA-07, AUD-PWA-09, AUD-PWA-10: DashboardStats, CicloEstudoSeccao, IADiagnostico e DadosEBackup corrigidos', () => {
  const dashSrc = readRepoFile('src/components/DashboardStats.tsx');
  assert.match(dashSrc, /\(listaRedacoes\s*\|\|\s*\[\]\)\.forEach\(red\s*=>/);

  const cicloSrc = readRepoFile('src/components/CicloEstudoSeccao.tsx');
  assert.doesNotMatch(cicloSrc, /getItem\(['"]superestrategico_redacoes['"]\)/);
  assert.match(cicloSrc, /getItem\(['"]superestrategico_redacoes_historico['"]\)/);

  const iaSrc = readRepoFile('src/components/IADiagnostico.tsx');
  assert.match(iaSrc, /redacoes\?:\s*RedacaoCorrigida\[\]/);
  assert.match(iaSrc, /window\.addEventListener\(['"]superestrategico_redacoes_updated['"],\s*syncRedacoes\)/);
  assert.match(iaSrc, /redacoesEfetivas/);

  const backupSrc = readRepoFile('src/components/DadosEBackup.tsx');
  assert.match(backupSrc, /modo_revisao:/);
  assert.match(backupSrc, /deleted_log_ids:/);
  assert.match(backupSrc, /gemini_token_logs:/);
  assert.match(backupSrc, /flashcards_inventory:/);
});
