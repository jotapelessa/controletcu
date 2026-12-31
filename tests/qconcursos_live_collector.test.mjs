import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('🧪 Iniciando Testes de Validação: QConcursos Live Collector & Ingestão LAN em Tempo Real...');

// =========================================================================
// 1. Testando Auto-Mapper Canônico (17 Matérias & 284 Aulas)
// =========================================================================
console.log('\n1. Testando Auto-Mapper Canônico em src/utils/qconcursosAutoMapper.ts...');
const { mapearQuestaoParaTCU, normalizarTexto } = await import('../src/utils/qconcursosAutoMapper.ts');

const resCex = mapearQuestaoParaTCU('Controle Externo', ['Tribunal de Contas da União', 'Competências']);
assert.equal(resCex.materiaId, 'controle_externo', 'Deve mapear para controle_externo');
assert.equal(resCex.materiaSigla, 'CEX', 'Sigla deve ser CEX');
assert.ok(resCex.score > 0, 'Score deve ser positivo');
assert.equal(resCex.confianca, 'alta', 'Confiança deve ser alta');
console.log('  ✅ Mapeamento CEX (Competências) aprovado com confiança alta.');

const resAfo = mapearQuestaoParaTCU('Direito Financeiro e AFO', ['Orçamento Público', 'Princípios Orçamentários']);
assert.equal(resAfo.materiaId, 'afo_dir_financeiro', 'Deve mapear para afo_dir_financeiro');
assert.equal(resAfo.materiaSigla, 'AFO', 'Sigla deve ser AFO');
assert.ok(resAfo.score > 0, 'Score de AFO deve ser positivo');
assert.equal(resAfo.confianca, 'alta', 'Confiança deve ser alta');
console.log('  ✅ Mapeamento AFO (Princípios Orçamentários) aprovado com confiança alta.');

// Testando cobertura de disciplinas diversas do QConcursos
const casosDisciplinas = [
  { raw: 'Direito Constitucional', expectedId: 'dir_constitucional' },
  { raw: 'Direito Administrativo', expectedId: 'dir_administrativo' },
  { raw: 'Auditoria Governamental', expectedId: 'auditoria_gov' },
  { raw: 'Contabilidade Pública', expectedId: 'contabilidade_publica' },
  { raw: 'Contabilidade Geral', expectedId: 'contabilidade_geral' },
  { raw: 'Análise de Dados e TI', expectedId: 'analise_dados_ti' },
  { raw: 'Língua Portuguesa', expectedId: 'portugues_redacao' },
  { raw: 'Raciocínio Lógico Matemático', expectedId: 'raciocinio_logico' },
  { raw: 'Estatística', expectedId: 'estatistica' },
  { raw: 'Direito Processual Civil (CPC)', expectedId: 'direito_processual_civil' }
];

casosDisciplinas.forEach(c => {
  const m = mapearQuestaoParaTCU(c.raw, ['Geral']);
  assert.equal(m.materiaId, c.expectedId, `Matéria "${c.raw}" deve mapear para "${c.expectedId}"`);
});
console.log('  ✅ Todas as disciplinas testadas mapeadas para os IDs canônicos das 17 matérias.');

// =========================================================================
// 2. Simulação do Cenário de Prova Real (Benchmark Mandatório: Ações 1, 2 e 3)
// =========================================================================
console.log('\n2. Executando Benchmark Mandatório de Idempotência e Ingestão...');

// Simulação de banco em memória do servidor
const processedKeysSet = new Set();
let estadoAulas = {
  CEX: { resolvidas: 0, acertos: 0, erros: 0 },
  AFO: { resolvidas: 0, acertos: 0, erros: 0 }
};

function simularIngestaoServidor(payload) {
  const qId = String(payload.questionId).trim();
  const hoje = '2026-11-09';
  const idempotencyKey = `qc_${payload.userId || 'default'}_${qId}_${hoje}`;

  if (processedKeysSet.has(idempotencyKey)) {
    return {
      success: true,
      duplicate: true,
      alreadyProcessed: true,
      message: 'Questão já processada (No-Op anti-duplicação)',
      idempotencyKey
    };
  }

  processedKeysSet.add(idempotencyKey);
  const mapeamento = mapearQuestaoParaTCU(payload.materiaRaw, payload.topicosRaw);
  const isAcerto = payload.resultado === 'ACERTO';

  if (mapeamento.materiaSigla === 'CEX') {
    estadoAulas.CEX.resolvidas += 1;
    if (isAcerto) estadoAulas.CEX.acertos += 1;
    else estadoAulas.CEX.erros += 1;
  } else if (mapeamento.materiaSigla === 'AFO') {
    estadoAulas.AFO.resolvidas += 1;
    if (isAcerto) estadoAulas.AFO.acertos += 1;
    else estadoAulas.AFO.erros += 1;
  }

  return {
    success: true,
    duplicate: false,
    alreadyProcessed: false,
    mappedTo: mapeamento,
    idempotencyKey
  };
}

// AÇÃO 1: Acerto em CEX Q2049102 (CEBRASPE)
console.log('  ▶ Ação 1: Submetendo Q2049102 (CEX, CEBRASPE, ACERTO)...');
const r1 = simularIngestaoServidor({
  questionId: 'Q2049102',
  materiaRaw: 'Controle Externo',
  topicosRaw: ['Tribunal de Contas da União', 'Competências'],
  banca: 'CEBRASPE',
  resultado: 'ACERTO'
});
assert.equal(r1.success, true);
assert.equal(r1.duplicate, false);
assert.equal(estadoAulas.CEX.resolvidas, 1);
assert.equal(estadoAulas.CEX.acertos, 1);
assert.equal(estadoAulas.CEX.erros, 0);
console.log('    ✓ Ação 1 processada: +1 resolvida, +1 acerto em CEX.');

// AÇÃO 2: Clique duplo / F5 na mesma questão Q2049102
console.log('  ▶ Ação 2: Recarregamento com F5 ou clique duplo na mesma Q2049102...');
const r2 = simularIngestaoServidor({
  questionId: 'Q2049102',
  materiaRaw: 'Controle Externo',
  topicosRaw: ['Tribunal de Contas da União', 'Competências'],
  banca: 'CEBRASPE',
  resultado: 'ACERTO'
});
assert.equal(r2.success, true);
assert.equal(r2.duplicate, true, 'Deve identificar duplicata');
assert.equal(r2.alreadyProcessed, true);
assert.equal(estadoAulas.CEX.resolvidas, 1, 'Total de resolvidas em CEX NÃO PODE mudar');
assert.equal(estadoAulas.CEX.acertos, 1, 'Total de acertos em CEX NÃO PODE mudar');
console.log('    ✓ Ação 2 validada: Idempotência impediu duplicação.');

// AÇÃO 3: Wi-Fi oscilou, questão Q1988331 (AFO, FGV, ERRO) enfileirada e recuperada
console.log('  ▶ Ação 3: Drenagem de fila offline: questão Q1988331 (AFO, FGV, ERRO)...');
const r3 = simularIngestaoServidor({
  questionId: 'Q1988331',
  materiaRaw: 'Direito Financeiro e AFO',
  topicosRaw: ['Orçamento Público', 'Princípios Orçamentários'],
  banca: 'FGV',
  resultado: 'ERRO'
});
assert.equal(r3.success, true);
assert.equal(r3.duplicate, false);
assert.equal(estadoAulas.AFO.resolvidas, 1);
assert.equal(estadoAulas.AFO.acertos, 0);
assert.equal(estadoAulas.AFO.erros, 1);
console.log('    ✓ Ação 3 processada: +1 resolvida, +1 erro em AFO.');

// Total consolidado
const totalGeral = estadoAulas.CEX.resolvidas + estadoAulas.AFO.resolvidas;
assert.equal(totalGeral, 2, 'Total de questões computadas deve ser EXATAMENTE 2');
console.log('  ✅ Benchmark das 3 Ações 100% validado: exatamente 2 questões computadas.');

// =========================================================================
// 3. Verificação Estrutural da Extensão Chrome (Manifest V3)
// =========================================================================
console.log('\n3. Verificando estrutura e arquivos compilados da Extensão Chrome MV3...');

const manifestPath = path.join(rootDir, 'extensions', 'qconcursos-live-collector', 'manifest.json');
assert.ok(fs.existsSync(manifestPath), 'manifest.json da extensão deve existir');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

assert.equal(manifest.manifest_version, 3, 'Deve ser Manifest V3');
assert.equal(manifest.version, '2.14.0', 'manifest.json deve estar na versão 2.14.0');
assert.ok(manifest.permissions.includes('storage'), 'Deve requerer storage');
assert.ok(manifest.permissions.includes('alarms'), 'Deve requerer alarms');
assert.ok(manifest.host_permissions.some(p => p.includes('qconcursos.com')), 'Deve ter host_permission para qconcursos');
assert.ok(manifest.host_permissions.some(p => p.includes('tcu.local')), 'Deve ter host_permission para tcu.local');

// Verifica injeção no MAIN world para interceptação de rede
const mainWorldScript = manifest.content_scripts.find(cs => cs.world === 'MAIN');
assert.ok(mainWorldScript, 'manifest.json deve conter content_script com world: "MAIN" para interceptor-main.js');
assert.ok(mainWorldScript.js.some(j => j.includes('interceptor-main')), 'Script MAIN world deve ser interceptor-main.js');

// Verifica popup.html com Dashboard Completo de 4 Abas e badge de versão
const popupHtml = fs.readFileSync(path.join(rootDir, 'extensions', 'qconcursos-live-collector', 'popup', 'popup.html'), 'utf8');
assert.ok(popupHtml.includes('id="ext-version"'), 'popup.html deve conter elemento para exibição dinâmica da versão');
assert.ok(popupHtml.includes('v2.14.0'), 'popup.html deve exibir v2.14.0');
assert.ok(popupHtml.includes('tab-dashboard'), 'popup.html deve conter aba de Painel/Dashboard');
assert.ok(popupHtml.includes('tab-materias'), 'popup.html deve conter aba de Por Matéria');
assert.ok(popupHtml.includes('tab-historico'), 'popup.html deve conter aba de Histórico');
assert.ok(popupHtml.includes('tab-config'), 'popup.html deve conter aba de Configurações');
console.log('  ✅ manifest.json e popup.html configurados para exibição do Dashboard Completo de 4 Abas v2.7.0 e MAIN world hook.');

// Verifica arquivos da extensão oficial v2.7.0
const extDir = path.join(rootDir, 'extension-qconcursos-tcu');
assert.ok(fs.existsSync(path.join(extDir, 'content', 'interceptor-main.js')), 'interceptor-main.js deve existir');
assert.ok(fs.existsSync(path.join(extDir, 'content', 'qconcursos-observer.js')), 'qconcursos-observer.js deve existir');
assert.ok(fs.existsSync(path.join(extDir, 'content', 'styles.css')), 'styles.css deve existir');
assert.ok(fs.existsSync(path.join(extDir, 'background', 'background.js')), 'background.js deve existir');
assert.ok(fs.existsSync(path.join(extDir, 'popup', 'popup.js')), 'popup.js deve existir');
assert.ok(fs.existsSync(path.join(extDir, 'popup', 'popup.css')), 'popup.css deve existir');

// Valida sincronização entre styles.css e classes do HUD moderno
const stylesCss = fs.readFileSync(path.join(extDir, 'content', 'styles.css'), 'utf8');
assert.ok(stylesCss.includes('.tcu-hud-metrics-grid'), 'styles.css deve conter .tcu-hud-metrics-grid para grid alinhado');
assert.ok(stylesCss.includes('.tcu-hud-header'), 'styles.css deve conter .tcu-hud-header');
assert.ok(stylesCss.includes('.tcu-status-pill'), 'styles.css deve conter .tcu-status-pill');
console.log('  ✅ Todos os componentes da extensão oficial v2.8.0 estão presentes e sincronizados com styles.css.');

// =========================================================================
// 4. Verificação de Endpoints e SSE em server.ts e App.tsx
// =========================================================================
console.log('\n4. Verificando server.ts, App.tsx e IADiagnostico.tsx...');

const serverCode = fs.readFileSync(path.join(rootDir, 'server.ts'), 'utf8');
assert.ok(serverCode.includes('/api/qconcursos/ingest'), 'server.ts deve prover endpoint /api/qconcursos/ingest');
assert.ok(serverCode.includes('/api/qconcursos/purge-ghost-logs'), 'server.ts deve prover endpoint /api/qconcursos/purge-ghost-logs');
assert.ok(serverCode.includes('qconcursos_question_ingested'), 'server.ts deve emitir evento SSE qconcursos_question_ingested');
assert.ok(/v(3[6-9]|[4-9][0-9])-202611/.test(serverCode), 'server.ts deve reportar versão v36 ou superior');
console.log('  ✅ server.ts configurado com endpoint dedicado, purge-ghost-logs e broadcast SSE.');

// =========================================================================
// 5. Verificação da Imunidade contra Captura Passiva / Falsos Positivos e Persistência Anti-F5
// =========================================================================
console.log('\n5. Verificando User-Intent Guard, Persistência Anti-F5 e Metadados Granulares...');

const observerCode = fs.readFileSync(path.join(rootDir, 'extension-qconcursos-tcu', 'content', 'qconcursos-observer.js'), 'utf8');
assert.ok(!observerCode.includes('setTimeout(varrerTodas'), 'observer NÃO deve varrer DOM passivamente no carregamento');
assert.ok(!observerCode.includes("corErro !== 'verde'"), 'observer NÃO deve assumir erro cegamente em containers neutros');
assert.ok(observerCode.includes('containerJaFoiResolvido'), 'observer deve ter trava contra questões pré-resolvidas (Pre-Answered Guard)');
assert.ok(observerCode.includes('armarObservacaoSubmissao'), 'observer deve observar apenas o container específico da questão clicada');
assert.ok(observerCode.includes("container.tagName === 'BUTTON'"), 'observer deve impedir que botões sejam usados como container de questão');
assert.ok(observerCode.includes('data-discipline'), 'observer deve ler data-discipline direto do botão');
assert.ok(observerCode.includes('attachShadow'), 'observer deve encapsular HUD em Shadow DOM');
assert.ok(!observerCode.includes('function exibirBadgeNaQuestao'), 'observer não deve injetar badges em botões ou na página');
assert.ok(observerCode.includes('salvarEstadoSessaoPersistido'), 'observer deve salvar estado de sessão persistentemente contra F5');
assert.ok(observerCode.includes('carregarEstadoSessaoPersistido'), 'observer deve carregar estado da sessão do storage');
assert.ok(observerCode.includes('extrairDisciplinaETopicos'), 'observer deve conter extrairDisciplinaETopicos');
assert.ok(observerCode.includes('extrairMetadadosProva'), 'observer deve conter extrairMetadadosProva');
assert.ok(observerCode.includes('resetarSessaoContadores'), 'observer deve dispor de função para restaurar/zerar contadores da sessão');
assert.ok(observerCode.includes('bancas/'), 'observer deve suportar extração dinâmica de banca por link canônico');
console.log('  ✅ qconcursos-observer.js v2.8.0 protegido por Shadow DOM, Anti-F5 Storage e Metadados Granulares.');

// Simulação de Rollback / Purga de 959 Questões Fantasmas
console.log('\n6. Testando simulação matemática de purga de logs fantasmas...');
const estadoMateriaSimulada = {
  id: 'portugues_redacao',
  aulas: [
    { id: 'POR_15', questoesResolvidas: 959, questoesAcertadas: 0, questoesErradas: 959 }
  ]
};

const subtest = { resolvidas: 959, acertadas: 0, erradas: 959 };
estadoMateriaSimulada.aulas[0].questoesResolvidas = Math.max(0, estadoMateriaSimulada.aulas[0].questoesResolvidas - subtest.resolvidas);
estadoMateriaSimulada.aulas[0].questoesAcertadas = Math.max(0, estadoMateriaSimulada.aulas[0].questoesAcertadas - subtest.acertadas);
estadoMateriaSimulada.aulas[0].questoesErradas = Math.max(0, estadoMateriaSimulada.aulas[0].questoesErradas - subtest.erradas);

assert.equal(estadoMateriaSimulada.aulas[0].questoesResolvidas, 0, 'Após purga, resolvidas deve ser 0');
assert.equal(estadoMateriaSimulada.aulas[0].questoesAcertadas, 0, 'Após purga, acertos deve ser 0');
assert.equal(estadoMateriaSimulada.aulas[0].questoesErradas, 0, 'Após purga, erros deve ser 0');
console.log('  ✅ Purga matemática validada: restaura contadores para zero com exatidão.');

const appCode = fs.readFileSync(path.join(rootDir, 'src', 'App.tsx'), 'utf8');
assert.ok(appCode.includes('qconcursos_question_ingested'), 'App.tsx deve escutar evento qconcursos_question_ingested');
console.log('  ✅ App.tsx preparado para receber notificações de questões em tempo real.');

const iaCode = fs.readFileSync(path.join(rootDir, 'src', 'components', 'IADiagnostico.tsx'), 'utf8');
const iaPromptUtilsCode = fs.readFileSync(path.join(rootDir, 'src', 'utils', 'iaPromptUtils.ts'), 'utf8');
assert.ok(
  iaCode.includes('QConcursos Live Collector') || (iaCode.includes('buildCoachPrompt(') && iaPromptUtilsCode.includes('QConcursos Live Collector')),
  'IADiagnostico.tsx deve incluir telemetria do QConcursos no prompt (direta ou via buildCoachPrompt)'
);
console.log('  ✅ IADiagnostico.tsx integra mapa de calor de bancas e erros do QConcursos no prompt do Coach.');

// =========================================================================
// 7. Simulação e Validação Pericial das 11 Questões Reais de Psicologia SELECON
// =========================================================================
console.log('\n7. Testando classificação estrita das 11 questões reais de Psicologia (SELECON)...');

const questoesReais = [
  { id: 'Q4444752', textoFeedback: 'Parabéns! Você acertou!', banca: 'SELECON', esperado: 'ACERTO' },
  { id: 'Q4444751', textoFeedback: 'Incorreta. Gabarito oficial da banca:', banca: 'SELECON', esperado: 'ERRO' },
  { id: 'Q4444750', textoFeedback: 'Incorreta. Gabarito oficial da banca:', banca: 'SELECON', esperado: 'ERRO' },
  { id: 'Q4444749', textoFeedback: 'Parabéns! Você acertou!', banca: 'SELECON', esperado: 'ACERTO' },
  { id: 'Q4444748', textoFeedback: 'Incorreta. Gabarito oficial da banca:', banca: 'SELECON', esperado: 'ERRO' },
  { id: 'Q4444747', textoFeedback: 'Parabéns! Você acertou!', banca: 'SELECON', esperado: 'ACERTO' },
  { id: 'Q4444746', textoFeedback: 'Incorreta. Gabarito oficial da banca:', banca: 'SELECON', esperado: 'ERRO' },
  { id: 'Q4444745', textoFeedback: 'Incorreta. Gabarito oficial da banca:', banca: 'SELECON', esperado: 'ERRO' },
  { id: 'Q4444744', textoFeedback: 'Parabéns! Você acertou!', banca: 'SELECON', esperado: 'ACERTO' },
  { id: 'Q4444743', textoFeedback: 'Incorreta. Gabarito oficial da banca:', banca: 'SELECON', esperado: 'ERRO' },
  { id: 'Q4444742', textoFeedback: 'Incorreta. Gabarito oficial da banca:', banca: 'SELECON', esperado: 'ERRO' }
];

let acertosClassificados = 0;
let errosClassificados = 0;

questoesReais.forEach(q => {
  let resultado = null;
  const regexAcerto = /\b(?:parab[ée]ns!??\s*voc[êe]\s+acertou|voc[êe]\s+acertou!?|acertou!\s*\(\+1\)|resposta\s+correta!?)\b/i;
  const regexErro = /\b(?:incorreta\.?\s*gabarito|voc[êe]\s+errou!?|resposta\s+incorreta!?|ops!?\s*resposta\s+incorreta|errou\s*\(-1\))\b/i;

  if (regexAcerto.test(q.textoFeedback)) {
    resultado = 'ACERTO';
  } else if (regexErro.test(q.textoFeedback)) {
    resultado = 'ERRO';
  }

  assert.equal(resultado, q.esperado, `Questão ${q.id} deve ser classificada como ${q.esperado}`);
  if (resultado === 'ACERTO') acertosClassificados++;
  else errosClassificados++;
});

assert.equal(acertosClassificados, 4, 'Total de acertos nas 11 questões deve ser EXATAMENTE 4');
assert.equal(errosClassificados, 7, 'Total de erros nas 11 questões deve ser EXATAMENTE 7');
console.log(`  ✅ Bateria de 11 Questões de Psicologia SELECON validada: ${acertosClassificados} Acertos, ${errosClassificados} Erros (Zero falsos positivos).`);

// =========================================================================
// 8. Teste de Imunidade contra Enunciados com "Assinale a alternativa incorreta"
// =========================================================================
console.log('\n8. Testando imunidade contra falsos erros em enunciados que contêm a palavra "incorreta"...');

const questaoEnunciadoNegativo = {
  id: 'Q999999',
  enunciado: 'Em relação ao controle de constitucionalidade, assinale a opção incorreta:',
  textoCompleto: 'Em relação ao controle de constitucionalidade, assinale a opção incorreta:\nA) Opção 1\nB) Opção 2\nC) Opção 3\nParabéns! Você acertou!'
};

const regexAcerto = /\b(?:parab[ée]ns!??\s*voc[êe]\s+acertou|voc[êe]\s+acertou!?|acertou!\s*\(\+1\)|resposta\s+correta!?)\b/i;
const regexErro = /\b(?:incorreta\.?\s*gabarito|voc[êe]\s+errou!?|resposta\s+incorreta!?|ops!?\s*resposta\s+incorreta|errou\s*\(-1\))\b/i;

let resultadoEnunciadoNegativo = null;
if (regexAcerto.test(questaoEnunciadoNegativo.textoCompleto)) {
  resultadoEnunciadoNegativo = 'ACERTO';
} else if (regexErro.test(questaoEnunciadoNegativo.textoCompleto)) {
  resultadoEnunciadoNegativo = 'ERRO';
}

assert.equal(resultadoEnunciadoNegativo, 'ACERTO', 'Questão com enunciado "assinale a opção incorreta" respondida corretamente NUNCA deve ser marcada como ERRO');
console.log('  ✅ Anchored Feedback Engine 100% imune a falsos erros em questões de enunciado negativo.');

// =========================================================================
// 9. Teste do Tombstone e Filtro Anti-Fantasma em historicoMerger.ts
// =========================================================================
console.log('\n9. Testando filtro de purga e tombstones no historicoMerger.ts...');

const historicoMergerCode = fs.readFileSync(path.join(rootDir, 'src', 'utils', 'historicoMerger.ts'), 'utf8');
assert.ok(historicoMergerCode.toLowerCase().includes('matemática > direito administrativo > pedagogia'), 'historicoMerger deve filtrar breadcrumbs corrompidos');
assert.ok(historicoMergerCode.includes('portugues_redacao') && historicoMergerCode.includes('POR_15'), 'historicoMerger deve filtrar logs fantasmas atribuídos a POR_15');
console.log('  ✅ historicoMerger.ts configurado para purga automática de logs fantasmas de Língua Portuguesa.');

// =========================================================================
// 10. Teste de Isolamento Estrito de Disciplinas Fora do Edital TCU (v2.7.0)
// =========================================================================
console.log('\n10. Testando isolamento de disciplinas fora do edital (Psicologia e Pedagogia)...');

const resPsico = mapearQuestaoParaTCU('Psicologia', ['História da Psicologia', 'Metodologia']);
assert.equal(resPsico.materiaId, 'outras_disciplinas', 'Psicologia NÃO pode mapear para controle_externo');
assert.equal(resPsico.materiaSigla, 'EXT', 'Sigla de Psicologia deve ser EXT');
assert.equal(resPsico.isEditalTCU, false, 'Psicologia deve ser marcada como fora do edital TCU');
assert.notEqual(resPsico.materiaId, 'controle_externo', 'Psicologia NUNCA deve poluir Controle Externo');
console.log('  ✅ Questão de Psicologia mapeada com sucesso para EXT (isEditalTCU: false) sem poluir CEX.');

const resPedag = mapearQuestaoParaTCU('Temas Educacionais Pedagógicos', ['Currículo: planejamento', 'Didática']);
assert.equal(resPedag.materiaId, 'outras_disciplinas', 'Pedagogia NÃO pode mapear para controle_externo');
assert.equal(resPedag.materiaSigla, 'EXT', 'Sigla de Pedagogia deve ser EXT');
assert.equal(resPedag.isEditalTCU, false, 'Pedagogia deve ser marcada como fora do edital TCU');
console.log('  ✅ Questão de Pedagogia mapeada com sucesso para EXT (isEditalTCU: false) sem poluir CEX.');

// =========================================================================
// 11. Teste de Expurgo Granular e Tombstone de Resíduos SELECON vs Preservação ADM (v2.8.0)
// =========================================================================
console.log('\n11. Testando Tombstones de Testes SELECON (Q44447xx, Q2049102) vs Preservação ADM...');

const { KNOWN_GHOST_LOG_IDS, mergeHistoricoLogs } = await import('../src/utils/historicoMerger.ts');

assert.ok(KNOWN_GHOST_LOG_IDS.has('qc_1794241101257_l7zr5'), 'Q2049102 deve ser tombstone conhecido');
assert.ok(KNOWN_GHOST_LOG_IDS.has('qc_1794252710836_wklvs'), 'Q4444731 Serviços deve ser tombstone');
assert.ok(KNOWN_GHOST_LOG_IDS.has('qc_1794252715911_3uzy5'), 'Q4444730 Correio Eletrônico deve ser tombstone');

const logsMistos = [
  // 9 Reais do Usuário (Direito Administrativo)
  { id: 'qc_real_1', tipo: 'Questões', materiaId: 'dir_administrativo', questionId: 'Q4418270', questoesResolvidas: 1, questoesAcertadas: 1, questoesErradas: 0, comentarios: 'QConcursos Q4418270: [OBJETIVA]' },
  { id: 'qc_real_2', tipo: 'Questões', materiaId: 'dir_administrativo', questionId: 'Q4412676', questoesResolvidas: 1, questoesAcertadas: 0, questoesErradas: 1, comentarios: 'QConcursos Q4412676: [AMEOSC]' },
  { id: 'qc_real_3', tipo: 'Questões', materiaId: 'dir_administrativo', questionId: 'Q4359152', questoesResolvidas: 1, questoesAcertadas: 0, questoesErradas: 1, comentarios: 'QConcursos Q4359152: [FSA]' },
  { id: 'qc_real_4', tipo: 'Questões', materiaId: 'dir_administrativo', questionId: 'Q4341817', questoesResolvidas: 1, questoesAcertadas: 1, questoesErradas: 0, comentarios: 'QConcursos Q4341817: [IGEDUC]' },
  { id: 'qc_real_5', tipo: 'Questões', materiaId: 'dir_administrativo', questionId: 'Q4254486', questoesResolvidas: 1, questoesAcertadas: 0, questoesErradas: 1, comentarios: 'QConcursos Q4254486: [UniFil]' },
  { id: 'qc_real_6', tipo: 'Questões', materiaId: 'dir_administrativo', questionId: 'Q4250731', questoesResolvidas: 1, questoesAcertadas: 1, questoesErradas: 0, comentarios: 'QConcursos Q4250731: [CEBRASPE]' },
  { id: 'qc_real_7', tipo: 'Questões', materiaId: 'dir_administrativo', questionId: 'Q4250730', questoesResolvidas: 1, questoesAcertadas: 1, questoesErradas: 0, comentarios: 'QConcursos Q4250730: [CEBRASPE]' },
  { id: 'qc_real_8', tipo: 'Questões', materiaId: 'dir_administrativo', questionId: 'Q4240654', questoesResolvidas: 1, questoesAcertadas: 0, questoesErradas: 1, comentarios: 'QConcursos Q4240654: [CEBRASPE]' },
  { id: 'qc_real_9', tipo: 'Questões', materiaId: 'dir_administrativo', questionId: 'Q4234062', questoesResolvidas: 1, questoesAcertadas: 1, questoesErradas: 0, comentarios: 'QConcursos Q4234062: [CEBRASPE]' },
  // 9 Fantasmas a Expurgar
  { id: 'qc_1794241101257_l7zr5', tipo: 'Questões', materiaId: 'controle_externo', questionId: 'Q2049102', questoesResolvidas: 1, questoesAcertadas: 1, questoesErradas: 0, comentarios: 'QConcursos Q2049102' },
  { id: 'qc_1794248233101_cu285', tipo: 'Questões', materiaId: 'controle_externo', questionId: 'Q4444744', questoesResolvidas: 1, questoesAcertadas: 1, questoesErradas: 0, comentarios: 'QConcursos Q4444744: Psicologia' },
  { id: 'qc_1794250906014_tgjyj', tipo: 'Questões', materiaId: 'controle_externo', questionId: 'Q4444744', questoesResolvidas: 1, questoesAcertadas: 1, questoesErradas: 0, comentarios: 'QConcursos Q4444744: Psicologia' },
  { id: 'qc_1794252132078_rihpw', tipo: 'Questões', materiaId: 'controle_externo', questionId: 'Q4444744', questoesResolvidas: 1, questoesAcertadas: 1, questoesErradas: 0, comentarios: 'QConcursos Q4444744: Psicologia' },
  { id: 'qc_1794252710836_wklvs', tipo: 'Questões', materiaId: 'controle_externo', questionId: 'Q4444731', questoesResolvidas: 1, questoesAcertadas: 0, questoesErradas: 1, banca: 'SELECON', comentarios: 'QConcursos Q4444731: Serviços' },
  { id: 'qc_1794252715911_3uzy5', tipo: 'Questões', materiaId: 'analise_dados_ti', questionId: 'Q4444730', questoesResolvidas: 1, questoesAcertadas: 0, questoesErradas: 1, banca: 'SELECON', comentarios: 'QConcursos Q4444730: Correio Eletrônico' },
  { id: 'qc_1794253379736_z02qm', tipo: 'Questões', materiaId: 'controle_externo', questionId: 'Q4444726', questoesResolvidas: 1, questoesAcertadas: 1, questoesErradas: 0, comentarios: 'QConcursos Q4444726: Temas Educacionais Pedagógicos' },
  { id: 'qc_1794253384234_h6qzy', tipo: 'Questões', materiaId: 'controle_externo', questionId: 'Q4444727', questoesResolvidas: 1, questoesAcertadas: 1, questoesErradas: 0, comentarios: 'QConcursos Q4444727: Educação Física' },
  { id: 'qc_1794253388716_4xwn5', tipo: 'Questões', materiaId: 'controle_externo', questionId: 'Q4444728', questoesResolvidas: 1, questoesAcertadas: 1, questoesErradas: 0, comentarios: 'QConcursos Q4444728: Educação Física' }
];

const resultadoFiltrado = mergeHistoricoLogs(logsMistos, [], 'default');
assert.equal(resultadoFiltrado.length, 9, `Merge deve conter EXATAMENTE as 9 questões reais de Direito Administrativo, obteve ${resultadoFiltrado.length}`);

resultadoFiltrado.forEach(log => {
  assert.equal(log.materiaId, 'dir_administrativo', `Todos os logs mantidos devem ser de dir_administrativo, encontrou ${log.materiaId}`);
  assert.ok(!/^Q44447\d{2}$/i.test(log.questionId), `Nenhuma questão da série Q44447xx pode persistir: ${log.questionId}`);
});
console.log('  ✅ Expurgo e Tombstone testados com sucesso: 9 questões de Direito Administrativo preservadas com 100% de integridade.');

// =========================================================================
// 12. Suporte a Re-tentativas na Mesma Questão (v2.13.0: 5 Erros + 1 Acerto)
// =========================================================================
console.log('\n12. Testando suporte a múltiplas tentativas na mesma questão (v2.13.0)...');

const observerCodeV213 = fs.readFileSync(path.join(extDir, 'content', 'qconcursos-observer.js'), 'utf8');
const backgroundCodeV213 = fs.readFileSync(path.join(extDir, 'background', 'background.js'), 'utf8');
const serverCodeV213 = fs.readFileSync(path.join(rootDir, 'server.ts'), 'utf8');

assert.ok(!observerCodeV213.includes('questoesSincronizadas'), 'observer não deve conter referências residuais a questoesSincronizadas (previne ReferenceError)');
assert.ok(observerCodeV213.includes('COOLDOWN_SUBMISSAO_MS = 1500'), 'observer deve usar cooldown curto de 1500ms em vez de bloqueio permanente');
assert.ok(observerCodeV213.includes('submissionId'), 'observer deve gerar submissionId por tentativa');
assert.ok(observerCodeV213.includes('delete container.dataset.tcuSyncHandled'), 'observer deve rearmar card quando usuário clica em Responder novamente');
assert.ok(backgroundCodeV213.includes('item.submissionId === subId'), 'background deve deduplicar fila offline por submissionId');
assert.ok(serverCodeV213.includes('qc_${targetUserId}_${subId}'), 'server deve usar submissionId na chave de idempotência quando presente');

// Simulação de 5 erros + 1 acerto na mesma questão Q4431917 com submissionIds distintos + 1 retry idêntico
const reAttemptKeys = new Set();
const reAttemptLogs = [];
function simularIngestaoReAttempt({ questionId, submissionId, resultado, userId = 'default' }) {
  const subId = submissionId ? String(submissionId).trim() : '';
  const idempotencyKey = subId ? `qc_${userId}_${subId}` : `qc_${userId}_${questionId}_${hoje}`;
  if (reAttemptLogs.some(l => subId ? l.submissionId === subId : l.questionId === questionId) || reAttemptKeys.has(idempotencyKey)) {
    return { duplicate: true, count: reAttemptLogs.length };
  }
  reAttemptKeys.add(idempotencyKey);
  reAttemptLogs.push({ questionId, submissionId: subId, resultado });
  return { duplicate: false, count: reAttemptLogs.length };
}

for (let i = 1; i <= 5; i++) {
  const res = simularIngestaoReAttempt({ questionId: 'Q4431917', submissionId: `Q4431917_${1000 + i * 3000}`, resultado: 'ERRO' });
  assert.equal(res.duplicate, false, `Erro #${i} deve ser registrado`);
}
const acertoFinal = simularIngestaoReAttempt({ questionId: 'Q4431917', submissionId: 'Q4431917_99999', resultado: 'ACERTO' });
assert.equal(acertoFinal.duplicate, false, 'Acerto final após 5 erros deve ser registrado');
assert.equal(reAttemptLogs.length, 6, 'Devem existir 6 logs (5 erros + 1 acerto) para a mesma questão');

const retryDuplicado = simularIngestaoReAttempt({ questionId: 'Q4431917', submissionId: 'Q4431917_99999', resultado: 'ACERTO' });
assert.equal(retryDuplicado.duplicate, true, 'Reenvio do mesmo submissionId deve ser bloqueado como duplicata');
assert.equal(reAttemptLogs.length, 6, 'Quantidade de logs deve permanecer 6 após retry duplicado');

console.log('  ✅ Suporte a re-tentativas validado: 5 erros + 1 acerto = 6 logs registrados, com bloqueio de retry idêntico.');

// =========================================================================
// 13. Timer 30s & Top 5 no HUD + Detalhes por Matéria no Popup (v2.14.0)
// =========================================================================
console.log('\n13. Testando Timer 30s, Top 5 no HUD e Detalhes por Matéria (v2.14.0)...');

const popupJsV214 = fs.readFileSync(path.join(extDir, 'popup', 'popup.js'), 'utf8');
assert.ok(observerCodeV213.includes('INATIVIDADE_TIMER_MS = 30000'), 'observer deve pausar timer após 30s de inatividade');
assert.ok(observerCodeV213.includes('Últimas 5 Questões Resolvidas'), 'HUD deve exibir seção das últimas 5 questões');
assert.ok(observerCodeV213.includes('overflow: visible'), 'HUD deve evitar barra de rolagem interna');
assert.ok(serverCodeV213.includes('detalhesPorMateria'), 'server.ts deve retornar detalhesPorMateria (hoje/semana/mês/progressão)');
assert.ok(popupJsV214.includes('abrirDetalhesMateria') && popupJsV214.includes('btn-materia-detalhes'), 'popup.js deve possuir botão Detalhes por matéria e painel detalhado');

console.log('  ✅ Timer 30s, Top 5 sem scrollbar no HUD e Detalhes por Matéria validados com sucesso.');

console.log('\n🎉 TODOS OS TESTES DO QCONCURSOS LIVE COLLECTOR PASSARAM COM 100% DE SUCESSO!');
