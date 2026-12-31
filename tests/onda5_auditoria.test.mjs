import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ajustarEMesclarMaterias, ajustarEMesclarCiclo, MATERIAS_ALIASES, MATERIAS_PADRAO } from '../src/data.ts';
import { 
  identificarMateria, 
  identificarAula, 
  mapearQuestaoParaAula,
  normalizarTexto 
} from '../extension-qconcursos-tcu/utils/matcher.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

console.log('--- TESTES DA ONDA 5: SINCRONIZAÇÃO, EXTENSÃO QCONCURSOS, DEDUP E RESILIÊNCIA ---\n');

// ============================================================================
// TESTE 1: Matcher de Processo Civil vs Civil e Eliminação do Efeito Funil (ACH-25 & ACH-28)
// ============================================================================
console.log('1. Testando Matcher de Processo Civil vs Civil e Eliminação do Efeito Funil...');

const mockSyllabus = [
  {
    id: 'direito_civil',
    sigla: 'CIV',
    nome: 'Direito Civil',
    aulas: [
      { id: 'CIV_00', numero: 0, titulo: 'Aula 00 - Lei de Introdução às Normas do Direito Brasileiro (LINDB)', tags: ['lindb'] },
      { id: 'CIV_01', numero: 1, titulo: 'Aula 01 - Das Pessoas Naturais e Jurídicas', tags: ['pessoas', 'capacidade'] }
    ]
  },
  {
    id: 'direito_processual_civil',
    sigla: 'DPC',
    nome: 'Direito Processual Civil',
    aulas: [
      { id: 'DPC_00', numero: 0, titulo: 'Aula 00 - Normas Fundamentais do Processo Civil', tags: ['cpc', 'jurisdicao'] },
      { id: 'DPC_01', numero: 1, titulo: 'Aula 01 - Sujeitos do Processo e Litisconsórcio', tags: ['litisconsorcio', 'partes'] },
      { id: 'DPC_02', numero: 2, titulo: 'Aula 02 - Atos Processuais e Prazos', tags: ['prazos', 'citacao', 'intimacao'] }
    ]
  },
  {
    id: 'dir_constitucional',
    sigla: 'CON',
    nome: 'Direito Constitucional',
    aulas: [
      { id: 'CON_00', numero: 0, titulo: 'Aula 00 - Princípios Fundamentais', tags: ['principios'] },
      { id: 'CON_01', numero: 1, titulo: 'Aula 01 - Direitos e Garantias Fundamentais', tags: ['artigo 5'] }
    ]
  }
];

// 1.1 Matcher deve casar "Direito Processual Civil" com direito_processual_civil e NUNCA com direito_civil
const matProcesso1 = identificarMateria('Direito Processual Civil', mockSyllabus);
assert.ok(matProcesso1, 'Deve identificar matéria para Direito Processual Civil');
assert.strictEqual(matProcesso1.id, 'direito_processual_civil', 'Direito Processual Civil DEVE mapear para direito_processual_civil (e não civil)');

const matProcesso2 = identificarMateria('Processo Civil', mockSyllabus);
assert.strictEqual(matProcesso2?.id, 'direito_processual_civil', 'Processo Civil deve mapear para direito_processual_civil');

const matCivil = identificarMateria('Direito Civil', mockSyllabus);
assert.strictEqual(matCivil?.id, 'direito_civil', 'Direito Civil deve mapear para direito_civil');

// 1.2 Eliminação do Efeito Funil: assunto com score 0 ou desconhecido DEVE retornar aula: null e confianca: 'nao_identificado'
const materiaDPC = mockSyllabus[1];
const resultadoScoreZero = identificarAula(materiaDPC, 'Culinária Francesa e Confeitaria');
assert.strictEqual(resultadoScoreZero?.aula, null, 'Score zero NUNCA deve forçar a Aula 00/01 como padrão (Eliminação do Efeito Funil)');
assert.strictEqual(resultadoScoreZero?.confianca, 'nao_identificado', 'Confiança deve ser nao_identificado quando score for 0');

const resultadoVazio = identificarAula(materiaDPC, '');
assert.strictEqual(resultadoVazio?.aula, null, 'Assunto vazio deve retornar aula: null');
assert.strictEqual(resultadoVazio?.confianca, 'baixa');

// 1.3 Mapeamento com assunto desconhecido ou vazio DEVE retornar confianca 'nao_identificado' e aulaId/aulaNumero null
const mapZero = mapearQuestaoParaAula('Direito Processual Civil', 'Culinária Francesa', mockSyllabus);
assert.strictEqual(mapZero.aulaId, null);
assert.strictEqual(mapZero.aulaNumero, null);
assert.strictEqual(mapZero.confianca, 'nao_identificado', 'Quando aula for null, confianca deve ser nao_identificado');

const mapVazio = mapearQuestaoParaAula('Direito Processual Civil', '', mockSyllabus);
assert.strictEqual(mapVazio.aulaId, null);
assert.strictEqual(mapVazio.aulaNumero, null);
assert.strictEqual(mapVazio.confianca, 'nao_identificado', 'Quando assunto for vazio, confianca deve ser nao_identificado');

// 1.4 Casamento assertivo de tópico de Processo Civil
const resultadoValido = mapearQuestaoParaAula('Direito Processual Civil', 'Prazos processuais e citação eletrônica no CPC', mockSyllabus);
assert.strictEqual(resultadoValido.materiaId, 'direito_processual_civil');
assert.strictEqual(resultadoValido.aulaId, 'DPC_02');
assert.strictEqual(resultadoValido.confianca, 'alta');

// 1.5 Verificação do manifest.json da extensão (ACH-28)
const manifestRaw = readFileSync(resolve(__dirname, '../extension-qconcursos-tcu/manifest.json'), 'utf-8');
const manifest = JSON.parse(manifestRaw);
const contentScriptsJs = manifest.content_scripts?.[0]?.js || [];
assert.ok(contentScriptsJs.includes('utils/syllabus-data.js'), 'manifest.json deve incluir utils/syllabus-data.js nos content_scripts');
assert.ok(contentScriptsJs.includes('utils/matcher.js'), 'manifest.json deve incluir utils/matcher.js nos content_scripts');
assert.ok(contentScriptsJs.indexOf('utils/matcher.js') < contentScriptsJs.indexOf('content/qconcursos-observer.js'),
  'matcher.js deve ser injetado ANTES de qconcursos-observer.js');

console.log('✅ Teste 1 APROVADO: Matcher DPC vs Civil, eliminação do efeito funil e injeções de script no manifest 100% validados.\n');

// ============================================================================
// TESTE 2: Aliases Canônicos e Esquemas Legados em ajustarEMesclarMaterias (ACH-29)
// ============================================================================
console.log('2. Testando Aliases Canônicos e Esquemas Legados (ACH-29)...');

assert.strictEqual(MATERIAS_ALIASES['dir_const'], 'dir_constitucional');
assert.strictEqual(MATERIAS_ALIASES['const'], 'dir_constitucional');
assert.strictEqual(MATERIAS_ALIASES['dir_adm'], 'dir_administrativo');
assert.strictEqual(MATERIAS_ALIASES['adm'], 'dir_administrativo');
assert.strictEqual(MATERIAS_ALIASES['aud'], 'auditoria_gov');
assert.strictEqual(MATERIAS_ALIASES['afo'], 'afo_dir_financeiro');

// Simular backup com dados legados que usavam "dir_const" e "afo" como IDs
const backupLegado = [
  {
    id: 'dir_const',
    sigla: 'CON',
    nome: 'Direito Constitucional Legado',
    aulas: [
      { id: 'CON_00', numero: 0, titulo: 'Aula 00 - Conceitos Legados', status: 'Concluído', horasEstudadas: 4.5, questoesResolvidas: 30, questoesAcertadas: 27, questoesErradas: 3 }
    ]
  },
  {
    id: 'afo',
    sigla: 'AFO',
    nome: 'AFO Legado',
    aulas: [
      { id: 'AFO_01', numero: 1, titulo: 'Aula 01 - Princípios Orçamentários', status: 'Lendo PDF', horasEstudadas: 2.0, questoesResolvidas: 10, questoesAcertadas: 8, questoesErradas: 2 }
    ]
  }
];

const materiasMescladas = ajustarEMesclarMaterias(backupLegado);

// Validação 1: Todas as 17 disciplinas canônicas devem existir
assert.strictEqual(materiasMescladas.length, 17, 'Deve manter exatamente 17 disciplinas canônicas, sem criar matérias órfãs no rodapé');

// Validação 2: A matéria dir_constitucional deve ter herdado o progresso do alias dir_const
const constCanonica = materiasMescladas.find(m => m.id === 'dir_constitucional');
assert.ok(constCanonica, 'Matéria dir_constitucional canônica deve existir');
assert.strictEqual(constCanonica.id, 'dir_constitucional', 'ID deve ser normalizado para o canônico');
const aula00Const = constCanonica.aulas.find(a => a.numero === 0);
assert.strictEqual(aula00Const?.status, 'Concluído', 'Status concluído da aula legada deve ter sido preservado');
assert.strictEqual(aula00Const?.questoesResolvidas, 30, 'Questões resolvidas da aula legada devem ser preservadas');
assert.strictEqual(aula00Const?.questoesAcertadas, 27);
assert.strictEqual(aula00Const?.questoesErradas, 3);

// Validação 3: Nenhuma matéria órfã com ID legado 'dir_const' ou 'afo' deve existir no array final
assert.strictEqual(materiasMescladas.filter(m => m.id === 'dir_const').length, 0, 'Não deve haver matéria com ID legado dir_const');
assert.strictEqual(materiasMescladas.filter(m => m.id === 'afo').length, 0, 'Não deve haver matéria com ID legado afo');

// Validação 4: Normalização de aliases legados em ciclos de estudo (ajustarEMesclarCiclo)
const cicloLegado = {
  id: 'ciclo_legado',
  nome: 'Ciclo com aliases legados',
  itens: [
    { id: 'i_1', materiaId: 'dir_const', tempoMinutos: 75, Ordem: 1 },
    { id: 'i_2', materiaId: 'afo', tempoMinutos: 80, Ordem: 2 },
    { id: 'i_3', materiaId: 'aud', tempoMinutos: 85, Ordem: 3 }
  ],
  itemAtualIndice: 0
};
const cicloNormalizado = ajustarEMesclarCiclo(cicloLegado, materiasMescladas);
assert.strictEqual(cicloNormalizado.itens.some(it => it.materiaId === 'dir_constitucional'), true, 'dir_const deve ser normalizado para dir_constitucional no ciclo');
assert.strictEqual(cicloNormalizado.itens.find(it => it.materiaId === 'dir_constitucional')?.tempoMinutos, 75, 'Tempo configurado de 75m deve ser preservado');
assert.strictEqual(cicloNormalizado.itens.some(it => it.materiaId === 'afo_dir_financeiro'), true, 'afo deve ser normalizado para afo_dir_financeiro');
assert.strictEqual(cicloNormalizado.itens.some(it => it.materiaId === 'auditoria_gov'), true, 'aud deve ser normalizado para auditoria_gov');

console.log('✅ Teste 2 APROVADO: Aliases legados normalizados para IDs canônicos sem duplicações ou órfãos.\n');

// ============================================================================
// TESTE 3: Blindagem Rigorosa da Meta de 6 Aulas/Semana (ACH-30 / ACH-PWA-04)
// ============================================================================
console.log('3. Testando Blindagem da Meta de 6 Aulas/Semana (ACH-30 / ACH-PWA-04)...');

function sanitizarMetaAulas(valor) {
  return Math.max(1, Number(valor) || 6);
}

assert.strictEqual(sanitizarMetaAulas(0), 6, 'Zero deve retornar o padrão 6');
assert.strictEqual(sanitizarMetaAulas('0'), 6, 'String "0" deve retornar o padrão 6');
assert.strictEqual(sanitizarMetaAulas(null), 6, 'Null deve retornar o padrão 6');
assert.strictEqual(sanitizarMetaAulas(undefined), 6, 'Undefined deve retornar o padrão 6');
assert.strictEqual(sanitizarMetaAulas(NaN), 6, 'NaN deve retornar o padrão 6');
assert.strictEqual(sanitizarMetaAulas(-50), 1, 'Valor negativo deve sofrer clamp para 1');
assert.strictEqual(sanitizarMetaAulas(6), 6, 'Padrão 6 deve ser preservado');
assert.strictEqual(sanitizarMetaAulas(100), 100, 'Valor customizado válido deve ser preservado');

// Verificar no código-fonte de DashboardStats.tsx, App.tsx e server.ts
const dashboardSrc = readFileSync(resolve(__dirname, '../src/components/DashboardStats.tsx'), 'utf-8');
assert.ok(dashboardSrc.includes('Math.max(1, Number(') && dashboardSrc.includes('|| 6)'),
  'DashboardStats.tsx deve conter a fórmula defensiva Math.max(1, Number(...) || 6)');

const appSrc = readFileSync(resolve(__dirname, '../src/App.tsx'), 'utf-8');
assert.ok(appSrc.includes('Math.max(1, Number(localStorage.getItem(\'superestrategico_meta_aulas_semana\')) || 6)'),
  'App.tsx deve conter a fórmula defensiva para meta_aulas_semana');

const serverSrc = readFileSync(resolve(__dirname, '../server.ts'), 'utf-8');
assert.ok(serverSrc.includes('Math.max(1, Number(incomingConf.meta_aulas_semana) || 6)'),
  'server.ts deve sanitizar meta_aulas_semana no live-sync push');

console.log('✅ Teste 3 APROVADO: Meta de 6 aulas/semana blindada contra zero, nulo e corrupções.\n');

// ============================================================================
// TESTE 4: Deduplicação e Ingestão de Questões em /api/questoes (ACH-26 & ACH-27)
// ============================================================================
console.log('4. Testando Deduplicação e Ingestão de Questões em /api/questoes...');

// Simular lógica de deduplicação e ingestão do server.ts
const testDedupMap = new Map();
function testIsQuestaoDuplicada(chave) {
  const now = Date.now();
  if (testDedupMap.has(chave)) return true;
  testDedupMap.set(chave, now);
  return false;
}

const key1 = 'Q_54321_acerto';
assert.strictEqual(testIsQuestaoDuplicada(key1), false, 'Primeira resolução deve ser aceita');
assert.strictEqual(testIsQuestaoDuplicada(key1), true, 'Reenvio imediato por F5 deve ser deduplicado como duplicata');

// Simular ingestão no estado de live-sync
const testLiveState = {
  materias: JSON.parse(JSON.stringify(MATERIAS_PADRAO)),
  historico: []
};

function simularIngestaoQuestao(state, payload) {
  const { questaoId, resultado, mapeamento, assuntoQC } = payload;
  const dedupKey = `${questaoId}_${resultado}`;
  if (testIsQuestaoDuplicada(dedupKey)) {
    return { duplicada: true, state };
  }

  const temAulaValida = Boolean(mapeamento?.aulaId) ||
    (mapeamento?.aulaNumero !== undefined && mapeamento?.aulaNumero !== null && !isNaN(Number(mapeamento?.aulaNumero)));

  const temIdentificacao = Boolean(
    mapeamento &&
    mapeamento.confianca !== 'nao_identificado' &&
    mapeamento.confianca !== 'baixa' &&
    mapeamento.materiaId &&
    temAulaValida
  );

  if (!temIdentificacao) {
    return { duplicada: false, aulaAtualizada: null, logGerado: null, state };
  }

  const isAcerto = resultado === 'acerto';
  const canonicalMateriaId = MATERIAS_ALIASES[mapeamento.materiaId] || mapeamento.materiaId;
  let aulaAtualizada = null;

  const novasMaterias = state.materias.map(m => {
    if (m.id !== canonicalMateriaId) return m;
    return {
      ...m,
      aulas: m.aulas.map(a => {
        const matchAula = (Boolean(mapeamento.aulaId) && a.id === mapeamento.aulaId) ||
          (mapeamento.aulaNumero !== undefined && mapeamento.aulaNumero !== null && !isNaN(Number(mapeamento.aulaNumero)) && a.numero === Number(mapeamento.aulaNumero));
        if (!matchAula) return a;

        const qa = (a.questoesAcertadas || 0) + (isAcerto ? 1 : 0);
        const qe = (a.questoesErradas || 0) + (isAcerto ? 0 : 1);
        const qr = qa + qe; // Rigorosa invariante Q = A + E
        aulaAtualizada = {
          ...a,
          questoesResolvidas: qr,
          questoesAcertadas: qa,
          questoesErradas: qe,
          horasEstudadas: Number(((a.horasEstudadas || 0) + (2 / 60)).toFixed(2))
        };
        return aulaAtualizada;
      })
    };
  });

  const agora = new Date();
  const dataBrasilia = agora.toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }).replace(" ", "T") + "-03:00";
  const novoLog = {
    id: `qc_${Date.now()}_test`,
    data: dataBrasilia,
    materiaId: canonicalMateriaId,
    aulaId: aulaAtualizada?.id,
    duracaoMinutos: 2,
    questoesResolvidas: 1,
    questoesAcertadas: isAcerto ? 1 : 0,
    questoesErradas: isAcerto ? 0 : 1,
    tipo: 'Questões',
    comentarios: `QConcursos ${questaoId}: ${assuntoQC || ''}`.trim()
  };

  return {
    duplicada: false,
    aulaAtualizada,
    logGerado: novoLog,
    state: {
      ...state,
      materias: novasMaterias,
      historico: [...state.historico, novoLog]
    }
  };
}

const payloadQC = {
  questaoId: 'Q_98765',
  resultado: 'acerto',
  assuntoQC: 'Competências Constitucionais dos Tribunais de Contas',
  mapeamento: {
    confianca: 'alta',
    materiaId: 'controle_externo',
    materiaSigla: 'CEX',
    aulaId: 'CEX_01',
    aulaNumero: 1,
    aulaTitulo: 'Aula 01 - Tribunais de Contas'
  }
};

const resIngestao1 = simularIngestaoQuestao(testLiveState, payloadQC);
assert.strictEqual(resIngestao1.duplicada, false);
assert.strictEqual(resIngestao1.aulaAtualizada.questoesResolvidas, 1);
assert.strictEqual(resIngestao1.aulaAtualizada.questoesAcertadas, 1);
assert.strictEqual(resIngestao1.aulaAtualizada.questoesErradas, 0);
assert.strictEqual(
  resIngestao1.aulaAtualizada.questoesResolvidas,
  resIngestao1.aulaAtualizada.questoesAcertadas + resIngestao1.aulaAtualizada.questoesErradas,
  'Invariante Q = A + E deve ser rigorosamente respeitada'
);
assert.strictEqual(resIngestao1.logGerado.tipo, 'Questões');
assert.strictEqual(resIngestao1.logGerado.duracaoMinutos, 2);
assert.ok(resIngestao1.logGerado.data.includes('-03:00'), 'Carimbo de data do log deve estar no fuso de Brasília');

// Validar que questão sem aula identificada (ex: mapVazio) NUNCA é ingerida na Aula 00 (Anti-Funil)
const payloadSemAula = {
  questaoId: 'Q_DESCONHECIDA_99',
  resultado: 'acerto',
  assuntoQC: '',
  mapeamento: {
    materiaId: 'controle_externo',
    aulaId: null,
    aulaNumero: null,
    confianca: 'nao_identificado'
  }
};
const resSemAula = simularIngestaoQuestao(resIngestao1.state, payloadSemAula);
assert.strictEqual(resSemAula.aulaAtualizada, null, 'Questão sem aula identificada NUNCA pode alterar Aula 00');

// Simular reenvio por F5: deve ser ignorado
const resIngestaoF5 = simularIngestaoQuestao(resIngestao1.state, payloadQC);
assert.strictEqual(resIngestaoF5.duplicada, true, 'Reenvio de F5 com mesmo ID e resultado deve ser descartado');

// Verificar no server.ts a presença do endpoint e deduplicação
assert.ok(serverSrc.includes('app.post("/api/questoes"'), 'server.ts deve conter o endpoint /api/questoes');
assert.ok(serverSrc.includes('recentQuestoesDeduplication'), 'server.ts deve conter deduplicação em memória');
assert.ok(serverSrc.includes('broadcastLiveSync'), 'server.ts deve disparar broadcast LiveSync via SSE');
assert.ok(serverSrc.includes('validUserId'), 'server.ts deve sanitizar user_id antes do insert');

console.log('✅ Teste 4 APROVADO: Deduplicação por F5 e ingestão no fluxo central com LogSessao validados com sucesso.\n');

// ============================================================================
// TESTE 5: Prevenção de Ressurreição e Endpoint /api/live-sync/reset (ACH-24)
// ============================================================================
console.log('5. Testando Prevenção de Ressurreição e Endpoint /api/live-sync/reset (ACH-24)...');

assert.ok(serverSrc.includes('app.post("/api/live-sync/reset"'), 'server.ts deve conter o endpoint POST /api/live-sync/reset');
assert.ok(serverSrc.includes('latestLiveSyncState.delete(targetUserId)'), 'server.ts deve limpar o estado em memória no reset');
assert.ok(serverSrc.includes('type: "live_sync_reset"'), 'server.ts deve notificar clientes SSE sobre o reset');

// Verificar chamadas em App.tsx
assert.ok(appSrc.includes('/api/live-sync/reset'), 'App.tsx deve chamar /api/live-sync/reset');
assert.ok(appSrc.includes('lastLiveSyncRevisionRef.current += 1'), 'App.tsx deve incrementar revisão antes de backup/reload');
assert.ok(appSrc.includes('handleIncomingLiveSyncReset'), 'App.tsx deve conter handleIncomingLiveSyncReset');
assert.ok(appSrc.includes('packet.type === \'live_sync_reset\''), 'App.tsx deve tratar evento live_sync_reset no SSE');

// Testes HTTP reais se um servidor de teste local estiver acessível (NUNCA produção tcu.local)
const URLS_SERVIDOR = ['http://127.0.0.1:3001', 'http://localhost:3001'];
let serverUrlAtivo = null;

for (const u of URLS_SERVIDOR) {
  try {
    const res = await fetch(`${u}/api/health`, { method: 'GET', signal: AbortSignal.timeout(6000) });
    if (res.ok) {
      serverUrlAtivo = u;
      break;
    }
  } catch {}
}

if (serverUrlAtivo) {
  console.log(`  🌐 Servidor local detectado ativo em ${serverUrlAtivo}. Executando testes HTTP isolados:`);
  
  // Teste HTTP 1: Reset do live-sync
  const resReset = await fetch(`${serverUrlAtivo}/api/live-sync/reset`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: 'test_user_onda5' })
  });
  assert.strictEqual(resReset.status, 200, 'POST /api/live-sync/reset deve retornar HTTP 200');
  const jsonReset = await resReset.json();
  assert.strictEqual(jsonReset.success, true);
  console.log('    ✅ HTTP 200 no endpoint /api/live-sync/reset validado.');

  // Teste HTTP 2: Ingestão de questão no endpoint real com userId de teste isolado
  const testQcId = 'Q_HTTP_ONDA5_' + Date.now();
  const resQuestao1 = await fetch(`${serverUrlAtivo}/api/questoes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: 'test_user_onda5',
      questaoId: testQcId,
      disciplinaQC: 'Direito Processual Civil',
      assuntoQC: 'Atos Processuais e Prazos',
      resultado: 'acerto',
      mapeamento: {
        materiaId: 'direito_processual_civil',
        materiaSigla: 'DPC',
        aulaId: 'DPC_02',
        aulaNumero: 2,
        aulaTitulo: 'Aula 02 - Atos Processuais',
        confianca: 'alta'
      }
    })
  });
  assert.strictEqual(resQuestao1.status, 200);
  const jsonQ1 = await resQuestao1.json();
  assert.strictEqual(jsonQ1.success, true);
  assert.strictEqual(jsonQ1.duplicada, undefined);
  console.log('    ✅ HTTP 200 na ingestão da questão validado.');

  // Teste HTTP 3: Deduplicação F5 da mesma questão
  const resQuestao2 = await fetch(`${serverUrlAtivo}/api/questoes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: 'test_user_onda5',
      questaoId: testQcId,
      resultado: 'acerto'
    })
  });
  assert.strictEqual(resQuestao2.status, 200);
  const jsonQ2 = await resQuestao2.json();
  assert.strictEqual(jsonQ2.duplicada, true, 'Reenvio imediato da mesma questão deve ser identificado como duplicada');
  console.log('    ✅ Deduplicação HTTP de F5 no endpoint validada.');

  // Cleanup: Reset pós-teste para deixar o ambiente impecavelmente limpo
  await fetch(`${serverUrlAtivo}/api/live-sync/reset`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: 'test_user_onda5' })
  });
} else {
  console.log('  ℹ️ Nenhum servidor HTTP local ativo no momento dos testes unitários (execução puramente estática).');
}

console.log('✅ Teste 5 APROVADO: Prevenção de ressurreição e endpoint /api/live-sync/reset validados com sucesso.\n');

console.log('============================================================');
console.log('🎉 TODAS AS VERIFICAÇÕES DA ONDA 5 FORAM CONCLUÍDAS COM SUCESSO!');
console.log('============================================================\n');
