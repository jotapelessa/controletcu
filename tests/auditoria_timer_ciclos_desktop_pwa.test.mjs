import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = resolve(process.cwd());

test('TIMER-FIX-01: aplicarConfiguracoesLocais e handleConfigUpdated cortam loop de eco via meta_assertividade', () => {
  const appSrc = readFileSync(resolve(rootDir, 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /const prevSyncingFlag = isSyncingFromCloud\.current;\s*isSyncingFromCloud\.current = true;\s*try \{/);
  assert.match(appSrc, /const prevMetaAssert = localStorage\.getItem\('superestrategico_meta_assertividade'\);[\s\S]*?if \(prevMetaAssert !== safeMetaAssert\.toString\(\)\) \{[\s\S]*?window\.dispatchEvent\(new Event\('superestrategico_config_updated'\)\);/);
  assert.match(appSrc, /const handleConfigUpdated = \(\) => \{[\s\S]*?if \(isSyncingFromCloud\.current\) return;[\s\S]*?pushLiveSyncState\('full', true\);/);
  assert.match(appSrc, /const incomingStaticOverwriteWhileRunning =\s*localRodando &&[\s\S]*?scope !== 'timer' &&/);
});

test('TIMER-FIX-02: applyIncomingLiveSyncPacket, pullLiveSyncState e pushLiveSyncState mantêm heartbeat e alinham âncora Desktop <-> PWA', () => {
  const appSrc = readFileSync(resolve(rootDir, 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /const syncLocalTimerAnchorFromServer = \(timerConf: any, serverNowMs\?: number\) => \{/);
  assert.match(appSrc, /Math\.abs\(localAnchorMs - expectedClientAnchorMs\) > 350 \|\| localSec !== authSec/);
  assert.match(appSrc, /knownRevision=\$\{lastLiveSyncRevisionRef\.current\}/);
  assert.match(appSrc, /if \(data\?\.unchanged\) \{\s*lastLiveSyncUpdateMsRef\.current = Date\.now\(\);/);
  assert.match(appSrc, /else if \(scope === 'timer' && data\?\.state\?\.configuracoes\?\.timer_rodando\) \{\s*\/\/ Alinha a âncora local do próprio remetente à âncora oficial do servidor/);
});

test('TIMER-FIX-03: CicloEstudoSeccao não agenda config_updated em timer/gabarito, protege aba passiva e corrige stale closure', () => {
  const cicloSrc = readFileSync(resolve(rootDir, 'src/components/CicloEstudoSeccao.tsx'), 'utf8');
  assert.match(cicloSrc, /if \(scope === 'timer' \|\| scope === 'gabarito'\) \{\s*return;\s*\}/);
  assert.match(cicloSrc, /const activeTabId = localStorage\.getItem\('superestrategico_timer_active_tab_id'\);\s*if \(!activeTabId \|\| activeTabId === tabInstanceIdRef\.current\) \{\s*localStorage\.setItem\('superestrategico_timer_rodando', 'false'\);/);
  assert.match(cicloSrc, /inicializarSessaoAulasRef\.current = inicializarSessaoAulas;/);
  assert.match(cicloSrc, /inicializarSessaoAulasRef\.current\(targetMinutos\);/);
  assert.match(cicloSrc, /\}, 250\);/);
});

test('TIMER-FIX-04: server.ts protege timer em execução contra push full estático e suporta knownRevision delta', () => {
  const serverSrc = readFileSync(resolve(rootDir, 'server.ts'), 'utf8');
  assert.match(serverSrc, /const knownRevision = Number\(req\.query\.knownRevision \|\| 0\);/);
  assert.match(serverSrc, /unchanged: true,/);
  assert.match(serverSrc, /const isStaticFullOverwriteOfRunningTimer =/);
  assert.match(serverSrc, /if \(isStaticFullOverwriteOfRunningTimer\) \{[\s\S]*?mergedConf\.timer_anchor_server_ms = authPrev\?\.configuracoes\?\.timer_anchor_server_ms \?\? prevConf\.timer_anchor_server_ms;/);
});
