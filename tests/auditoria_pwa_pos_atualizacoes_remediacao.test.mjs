import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCoachContextFields, buildFlashcardsResumo, MODELOS_GEMINI_FALLBACK } from '../src/utils/iaPromptUtils.ts';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';
import { MATERIAS_PADRAO } from '../src/data.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

console.log('🧪 Iniciando Testes de Remediação Pós-Auditoria PWA & IA Coach...');

// 1. Validar buildCoachContextFields com cenário das 3 sessões (2.00h CEX, 0.75h AFO, Revisão não é Flashcards)
console.log('\n1. Testando buildCoachContextFields (materiasResumo com Horas .toFixed(2)h e isolamento de Revisão)...');
const materiasMock = MATERIAS_PADRAO.filter(m => m.sigla === 'CEX' || m.sigla === 'AFO');

const historicoMock = [
  {
    id: 's1',
    materiaId: 'controle_externo',
    aulaId: 'controle_externo_1',
    data: '2026-11-16T13:00:00.000Z',
    duracaoMinutos: 90,
    tipo: 'Teoria',
    questoesResolvidas: 23,
    questoesAcertadas: 20,
    questoesErradas: 3
  },
  {
    id: 's2',
    materiaId: 'afo',
    aulaId: 'afo_1',
    data: '2026-11-17T01:30:00.000Z', // 22:30 BRT do dia 16/11
    duracaoMinutos: 45,
    tipo: 'Questões',
    questoesResolvidas: 10,
    questoesAcertadas: 8,
    questoesErradas: 2
  },
  {
    id: 's3',
    materiaId: 'controle_externo',
    aulaId: 'controle_externo_1',
    data: '2026-11-17T13:00:00.000Z',
    duracaoMinutos: 30,
    tipo: 'Revisão',
    questoesResolvidas: 0,
    questoesAcertadas: 0,
    questoesErradas: 0
  },
  {
    id: 'sf1',
    materiaId: 'controle_externo',
    aulaId: 'geral',
    data: '2026-11-17T14:00:00.000Z',
    duracaoMinutos: 15,
    tipo: 'Flashcards',
    origem: 'superflash',
    questoesResolvidas: 20,
    questoesAcertadas: 18,
    questoesErradas: 2
  }
];

const metricas = calcularMetricasConsolidadas(materiasMock, historicoMock, { ciclosFechadosBase: 2 }, [], []);
assert.strictEqual(metricas.geral.totalHoras, 2.75, 'Total de horas deve ser 2.75h (excluindo Flashcards)');
assert.strictEqual(metricas.geral.totalQuestoes, 33, 'Total de questões deve ser 33');
assert.strictEqual(metricas.geral.totalAcertos, 28, 'Total de acertos deve ser 28');

const coachFields = buildCoachContextFields({
  materias: materiasMock,
  metricasConsolidadas: metricas,
  historico: historicoMock,
  simulados: [],
  revisoes: [],
  redacoes: []
});

assert.ok(coachFields.materiasResumo.includes('Horas: 2.00h'), 'materiasResumo deve incluir Horas: 2.00h para CEX');
assert.ok(coachFields.materiasResumo.includes('Horas: 0.75h'), 'materiasResumo deve incluir Horas: 0.75h para AFO');
assert.strictEqual(coachFields.totalSessoesTcuLocal, 3, 'totalSessoesTcuLocal deve contar apenas as 3 sessões locais via isLogTcuLocal');
console.log('  ✅ buildCoachContextFields validado: Horas: 2.00h / 0.75h e totalSessoesTcuLocal = 3.');

// 2. Validar server.ts (AUD-REV-01 e AUD-REV-02)
console.log('\n2. Validando unificação de /api/diagnostico em server.ts...');
const serverCode = fs.readFileSync(path.join(ROOT, 'server.ts'), 'utf-8');
const iaPromptUtilsCode = fs.readFileSync(path.join(ROOT, 'src/utils/iaPromptUtils.ts'), 'utf-8');
assert.ok(serverCode.includes('buildCoachPrompt(') && iaPromptUtilsCode.includes('buildCoachContextFields('), 'server.ts deve chamar buildCoachPrompt (que delega a buildCoachContextFields)');
assert.ok(serverCode.includes('ciclosFechadosBase: Number(ciclosFechadosBase) || 0'), 'server.ts deve passar ciclosFechadosBase para calcularMetricasConsolidadas');
assert.ok(!serverCode.includes("h.tipo === 'Revisão'"), "server.ts não pode classificar h.tipo === 'Revisão' como Flashcards");
assert.ok(iaPromptUtilsCode.includes('${totalSessoesTcuLocal} sessões'), 'buildCoachPrompt deve usar totalSessoesTcuLocal (isLogTcuLocal)');
assert.ok(iaPromptUtilsCode.includes('.toFixed(2)}h de estudo'), 'buildCoachPrompt deve usar .toFixed(2) em horas totais');
console.log('  ✅ server.ts validado com paridade SSOT.');

// 3. Validar merge de revisoes por id em src/App.tsx (AUD-PWA-02)
console.log('\n3. Validando merge de revisoes por id em src/App.tsx...');
const appCode = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf-8');
assert.ok(
  appCode.includes('mergedRevisoesMap') && appCode.includes('Boolean(local.concluida) && !Boolean(remote.concluida)'),
  'App.tsx deve fazer merge por id preservando revisões concluídas ou mais recentes offline'
);
console.log('  ✅ Merge de revisões por id validado em src/App.tsx.');

// 4. Validar PWA Manifest, SW único e iOS status bar (AUD-PWA-01, AUD-PWA-03, AUD-PWA-04)
console.log('\n4. Validando PWA Manifest, registro único de SW e meta iOS...');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/manifest.json'), 'utf-8'));
const shortcutUrls = (manifest.shortcuts || []).map((s) => s.url);
assert.deepStrictEqual(shortcutUrls, ['/ciclos', '/material', '/cronograma'], 'manifest.json shortcuts devem apontar para /ciclos, /material e /cronograma');

const webmanifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/manifest.webmanifest'), 'utf-8'));
const webmanifestShortcutUrls = (webmanifest.shortcuts || []).map((s) => s.url);
assert.deepStrictEqual(webmanifestShortcutUrls, ['/ciclos', '/material', '/cronograma'], 'manifest.webmanifest shortcuts devem apontar para /ciclos, /material e /cronograma');

const mainTsx = fs.readFileSync(path.join(ROOT, 'src/main.tsx'), 'utf-8');
assert.ok(!mainTsx.includes('serviceWorker.register'), 'src/main.tsx não deve duplicar o registro do Service Worker');

const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf-8');
assert.ok(indexHtml.includes('content="black-translucent"'), 'index.html deve usar apple-mobile-web-app-status-bar-style black-translucent');
assert.ok(indexHtml.includes("navigator.serviceWorker.register('/sw.js?v=12'"), 'index.html deve manter o registro único do Service Worker');
console.log('  ✅ PWA Manifest, SW único e iOS status bar validados.');

// 5. Validar buildFlashcardsResumo e paridade FSRS-5 + MODELOS_GEMINI_FALLBACK + fallbacks (ACH-PWA-01..04)
console.log('\n5. Validando buildFlashcardsResumo, paridade dos 3 caminhos de IA e fallbacks finais...');

// 5.1 Histórico vazio ou apenas Revisão local -> não contabiliza flashcards
assert.strictEqual(
  buildFlashcardsResumo(materiasMock, []),
  'Nenhuma sessão de flashcards do SuperFlash TCU sincronizada ainda.',
  'Histórico vazio deve retornar mensagem padrão de nenhuma sessão'
);
const apenasRevisao = historicoMock.filter(h => h.tipo !== 'Flashcards');
assert.strictEqual(
  buildFlashcardsResumo(materiasMock, apenasRevisao),
  'Nenhuma sessão de flashcards do SuperFlash TCU sincronizada ainda.',
  'Sessões locais de Revisão/Teoria/Questões NÃO podem ser contabilizadas como Flashcards'
);

// 5.2 Histórico com Flashcards (incluindo alias sigla e baralho geral)
const resumoFlash = buildFlashcardsResumo(materiasMock, historicoMock);
assert.ok(resumoFlash.includes('0.25h em 1 sessões de repetição espaçada'), 'Deve somar 15min = 0.25h em 1 sessão');
assert.ok(resumoFlash.includes('20 cards respondidos com 90% de retenção FSRS-5'), 'Deve calcular 18/20 = 90% de retenção');
assert.ok(resumoFlash.includes('**Controle Externo (CEX)**: 1 sessões (0.25h), 20 cards revisados (90% de retenção ativa).'), 'Deve detalhar CEX por matéria');
assert.strictEqual(coachFields.flashcardsResumo, resumoFlash, 'buildCoachContextFields deve expor flashcardsResumo idêntico a buildFlashcardsResumo');

const resumoBaralhoGeral = buildFlashcardsResumo(materiasMock, [
  { id: 'sf_geral', materiaId: 'baralho_geral', duracaoMinutos: 30, tipo: 'Flashcards', questoesResolvidas: 10, questoesAcertadas: 8 }
]);
assert.ok(resumoBaralhoGeral.includes('Sessões distribuídas no baralho geral.'), 'Deve usar fallback de baralho geral quando nenhuma matéria casar');

// 5.3 Paridade nos 3 caminhos de IA (IADiagnostico.tsx, api/diagnostico.ts, server.ts)
const iaDiagCode = fs.readFileSync(path.join(ROOT, 'src/components/IADiagnostico.tsx'), 'utf-8');
const apiDiagCode = fs.readFileSync(path.join(ROOT, 'api/diagnostico.ts'), 'utf-8');
assert.ok(iaDiagCode.includes('buildCoachPrompt('), 'IADiagnostico.tsx deve usar buildCoachPrompt');
assert.ok(apiDiagCode.includes('buildCoachPrompt('), 'api/diagnostico.ts deve usar buildCoachPrompt');
assert.ok(serverCode.includes('buildCoachPrompt('), 'server.ts deve usar buildCoachPrompt');
assert.ok(iaPromptUtilsCode.includes('buildFlashcardsResumo(') && iaPromptUtilsCode.includes('Telemetria do SuperFlash TCU (Flashcards SRS - Algoritmo FSRS-5)'), 'buildCoachPrompt deve incluir seção SuperFlash FSRS-5 via buildFlashcardsResumo');

// 5.4 ACH-PWA-02: server.ts usando MODELOS_GEMINI_FALLBACK sem modelos hardcoded inválidos
assert.ok(serverCode.includes('MODELOS_GEMINI_FALLBACK'), 'server.ts deve importar MODELOS_GEMINI_FALLBACK');
assert.ok(!serverCode.includes('gemini-3.5-flash') && !serverCode.includes('gemini-3-flash-preview'), 'server.ts não deve manter modelos hardcoded fora de MODELOS_GEMINI_FALLBACK');
assert.deepStrictEqual([...MODELOS_GEMINI_FALLBACK], ['gemini-2.5-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'], 'MODELOS_GEMINI_FALLBACK deve manter a cadeia oficial');

// 5.5 ACH-PWA-03 e ACH-PWA-04: fallbacks 90% e 6 aulas/semana
const estCode = fs.readFileSync(path.join(ROOT, 'src/components/EstatisticasDesempenho.tsx'), 'utf-8');
const dashCode = fs.readFileSync(path.join(ROOT, 'src/components/DashboardStats.tsx'), 'utf-8');
assert.ok(
  /handleAlterarMetaAssertividade[\s\S]*?:\s*90;/.test(estCode),
  'EstatisticasDesempenho.tsx deve usar fallback 90 para metaAssertividade'
);
assert.ok(!estCode.includes('|| 284)') && !dashCode.includes('|| 284)') && !appCode.includes('|| 284)'), 'Componentes não devem mais usar fallback 284 para meta_aulas_semana');
assert.ok(estCode.includes('|| 6)') && dashCode.includes('|| 6)') && appCode.includes('|| 6)'), 'Componentes devem usar fallback 6 aulas/semana');
console.log('  ✅ buildFlashcardsResumo, paridade de IA, modelos Gemini e fallbacks 90%/6 aulas validados.');

console.log('\n🎉 TODOS OS TESTES DE REMEDIAÇÃO PÓS-AUDITORIA PWA PASSARAM COM SUCESSO!');
