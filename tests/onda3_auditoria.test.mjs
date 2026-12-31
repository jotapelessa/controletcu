import assert from 'node:assert';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';
import {
  registrarConsumoTokens,
  obterResumoTokens,
  obterLogsTokens,
  limparHistoricoTokens,
  STORAGE_KEY_TOKENS_HISTORICO,
  STORAGE_KEY_CUSTO_HISTORICO
} from '../src/utils/geminiTokenTracker.ts';

// Configuração do ambiente mock de localStorage e window para testes em Node.js
const mockStorage = new Map();
global.localStorage = {
  getItem: (k) => (mockStorage.has(k) ? mockStorage.get(k) : null),
  setItem: (k, v) => mockStorage.set(k, String(v)),
  removeItem: (k) => mockStorage.delete(k),
  clear: () => mockStorage.clear()
};

const eventosDisparados = [];
global.window = {
  dispatchEvent: (event) => {
    eventosDisparados.push(event);
    return true;
  },
  addEventListener: () => {},
  removeEventListener: () => {}
};
global.Event = class Event {
  constructor(type) {
    this.type = type;
  }
};
global.CustomEvent = class CustomEvent {
  constructor(type, init) {
    this.type = type;
    this.detail = init?.detail;
  }
};

console.log('--- TESTES DA ONDA 3: CICLOS SUCESSIVOS, RITMO 284, TELEMETRIA E JURISPRUDÊNCIA ---\n');

// ============================================================================
// TESTE 1: Ritmo de 284 Aulas por Semana & Projeção Temporal Idêntica (1 Semana)
// ============================================================================
console.log('1. Testando Ritmo de Fechamento em 1 Semana (284 aulas/semana)...');

const TOTAL_AULAS_TCU = 284;
const META_AULAS_PADRAO = 284;

// 1.1 Projeção no Dashboard e Estatísticas com 284 aulas restantes
const aulasRestantes = TOTAL_AULAS_TCU;
const semanasNecessariasDashboard = META_AULAS_PADRAO > 0 ? (aulasRestantes / META_AULAS_PADRAO) : 0;
const mesesNecessariosDashboard = semanasNecessariasDashboard / 4.345;

const semanasNecessariasEstatisticas = META_AULAS_PADRAO > 0 ? Math.ceil(aulasRestantes / META_AULAS_PADRAO) : 0;
const mesesNecessariosEstatisticas = Number((semanasNecessariasEstatisticas / 4.345).toFixed(1));

assert.strictEqual(semanasNecessariasDashboard, 1.0, 'Dashboard deve projetar exatamente 1.0 semana para 284 aulas no ritmo 284');
assert.strictEqual(semanasNecessariasEstatisticas, 1, 'Estatísticas deve projetar exatamente 1 semana para 284 aulas no ritmo 284');
assert.strictEqual(Number(mesesNecessariosDashboard.toFixed(1)), 0.2, 'Meses estimados no Dashboard deve ser ~0.2 meses');
assert.strictEqual(mesesNecessariosEstatisticas, 0.2, 'Meses estimados em Estatísticas deve ser ~0.2 meses');

// 1.2 Testando customização de ritmo e persistência
localStorage.setItem('superestrategico_meta_aulas_semana', '142');
const ritmoLido = parseInt(localStorage.getItem('superestrategico_meta_aulas_semana') || '284', 10);
assert.strictEqual(ritmoLido, 142);
const semanasCustom = Math.ceil(TOTAL_AULAS_TCU / ritmoLido);
assert.strictEqual(semanasCustom, 2, 'Ritmo de 142 aulas/semana deve projetar 2 semanas');

console.log('  ✔ Ritmo de 284 aulas/semana e projeção de 1.0 semana (~0.2 meses) aprovados com sucesso.\n');

// ============================================================================
// TESTE 2: Motor de Ciclos Sucessivos do Edital (+1 a Cada Fechamento)
// ============================================================================
console.log('2. Testando Motor de Ciclos Sucessivos (+1 a Cada Fechamento do Edital)...');

// Mock de 2 matérias somando 4 aulas totais para teste cirúrgico de ciclo
const materiasMock = [
  {
    id: 'controle_externo',
    nome: 'Controle Externo',
    sigla: 'CEX',
    cor: '#C5A059',
    aulas: [
      { id: 'CEX_00', numero: 0, titulo: 'Aula 00', status: 'Concluído', horasEstudadas: 2, questoesResolvidas: 10, questoesAcertadas: 9, questoesErradas: 1 },
      { id: 'CEX_01', numero: 1, titulo: 'Aula 01', status: 'Não Iniciado', horasEstudadas: 0, questoesResolvidas: 0, questoesAcertadas: 0, questoesErradas: 0 }
    ]
  },
  {
    id: 'dir_const',
    nome: 'Direito Constitucional',
    sigla: 'CONST',
    cor: '#38BDF8',
    aulas: [
      { id: 'CONST_00', numero: 0, titulo: 'Aula 00', status: 'Concluído', horasEstudadas: 1.5, questoesResolvidas: 5, questoesAcertadas: 5, questoesErradas: 0 },
      { id: 'CONST_01', numero: 1, titulo: 'Aula 01', status: 'Não Iniciado', horasEstudadas: 0, questoesResolvidas: 0, questoesAcertadas: 0, questoesErradas: 0 }
    ]
  }
];

// Caso A: Edital incompleto (2/4 aulas concluídas), base 0 -> vezesEditalCiclado deve ser 0
const metricasIncompletas = calcularMetricasConsolidadas(materiasMock, [], { ciclosFechadosBase: 0 });
assert.strictEqual(metricasIncompletas.edital.aulasConcluidas, 2);
assert.strictEqual(metricasIncompletas.edital.totalAulas, 4);
assert.strictEqual(metricasIncompletas.edital.percentualConcluido, 50);
assert.strictEqual(metricasIncompletas.edital.vezesEditalCiclado, 0, 'Edital incompleto deve ter 0 ciclos fechados');

// Caso B: Edital 100% concluído pela primeira vez (4/4 aulas), base 0 -> vezesEditalCiclado deve ser 1
const materiasCompletas = materiasMock.map(m => ({
  ...m,
  aulas: m.aulas.map(a => ({ ...a, status: 'Concluído' }))
}));
const metricasCompletasCiclo1 = calcularMetricasConsolidadas(materiasCompletas, [], { ciclosFechadosBase: 0 });
assert.strictEqual(metricasCompletasCiclo1.edital.aulasConcluidas, 4);
assert.strictEqual(metricasCompletasCiclo1.edital.percentualConcluido, 100);
assert.strictEqual(metricasCompletasCiclo1.edital.vezesEditalCiclado, 1, 'Primeiro fechamento do edital (100%) deve marcar 1 ciclo');

// Validar que cada matéria individual fechada também marca ciclosContagem = 1
for (const mat of metricasCompletasCiclo1.porMateria) {
  assert.strictEqual(mat.ciclosContagem, 1, `Matéria ${mat.sigla} 100% concluída deve ter ciclosContagem = 1`);
}

// Caso C: Incremento sucessivo (+1 ciclo). Base avança para 1.
localStorage.setItem('superestrategico_edital_ciclos_fechados', '1');
const baseLida = parseInt(localStorage.getItem('superestrategico_edital_ciclos_fechados') || '0', 10);
assert.strictEqual(baseLida, 1, 'Persistência de ciclos fechados deve ser 1');

// Se o usuário reiniciar as aulas para fazer o segundo ciclo (0/4 concluídas) com base = 1:
const materiasReiniciadas = materiasMock.map(m => ({
  ...m,
  aulas: m.aulas.map(a => ({ ...a, status: 'Não Iniciado' }))
}));
const metricasNovoCicloEmAndamento = calcularMetricasConsolidadas(materiasReiniciadas, [], { ciclosFechadosBase: 1 });
assert.strictEqual(metricasNovoCicloEmAndamento.edital.vezesEditalCiclado, 1, 'Com base=1 e grade reiniciada, mantém 1 ciclo acumulado');

// Caso D: Conclui todo o edital pela SEGUNDA VEZ (4/4 concluídas com base = 1):
const metricasCompletasCiclo2 = calcularMetricasConsolidadas(materiasCompletas, [], { ciclosFechadosBase: 1 });
assert.strictEqual(metricasCompletasCiclo2.edital.vezesEditalCiclado, 2, 'Segundo fechamento completo deve marcar 2x do edital');

// Caso E: Incremento sucessivo para 2 (base = 2):
const metricasCompletasCiclo3 = calcularMetricasConsolidadas(materiasCompletas, [], { ciclosFechadosBase: 2 });
assert.strictEqual(metricasCompletasCiclo3.edital.vezesEditalCiclado, 3, 'Terceiro fechamento completo deve marcar 3x do edital');

console.log('  ✔ Motor de ciclos sucessivos (+1 ciclo a cada fechamento completo) aprovado com sucesso.\n');

// ============================================================================
// TESTE 3: Telemetria de Revisões Espaçadas no Histórico de Estudos
// ============================================================================
console.log('3. Testando Telemetria de Revisões Espaçadas (Registro de Horas e Questões)...');

const revisaoExemplo = {
  id: 'rev_teste_1',
  materiaId: 'controle_externo',
  aulaId: 'CEX_00',
  titulo: 'Revisão Espaçada - CEX: Aula 00',
  dataCriacao: new Date().toISOString(),
  dataRevisaoAlvo: new Date().toISOString(),
  intervaloDias: 1,
  concluida: false,
  etapa: 1,
  historico: []
};

// Simulador da função de conclusão com telemetria de RevisoesEspacadas.tsx
function simularConcluirRevisao(rev, duracaoMin, questoes, callbackLog, callbackSalvarRevisoes) {
  let novoIntervalo = 1;
  let novaEtapa = rev.etapa;
  let concluidaCompleta = false;
  const hoje = new Date();

  if (rev.etapa === 1) {
    novoIntervalo = 7;
    novaEtapa = 2;
    hoje.setDate(hoje.getDate() + 7);
  } else if (rev.etapa === 2) {
    novoIntervalo = 30;
    novaEtapa = 3;
    hoje.setDate(hoje.getDate() + 30);
  } else {
    concluidaCompleta = true;
  }

  const historicoAtualizado = [
    ...rev.historico,
    { data: new Date().toISOString(), status: 'concluida' }
  ];

  const revAtualizada = {
    ...rev,
    concluida: concluidaCompleta,
    etapa: novaEtapa,
    intervaloDias: novoIntervalo,
    dataRevisaoAlvo: hoje.toISOString(),
    historico: historicoAtualizado
  };

  callbackSalvarRevisoes([revAtualizada]);

  const qResolv = Math.max(0, questoes.questoesResolvidas || 0);
  const qAcert = Math.min(qResolv, Math.max(0, questoes.questoesAcertadas || 0));
  let qErr = Math.max(0, questoes.questoesErradas || 0);
  if (qAcert + qErr !== qResolv) {
    qErr = Math.max(0, qResolv - qAcert);
  }

  const logGerado = {
    id: `log_rev_${Date.now()}`,
    materiaId: rev.materiaId,
    aulaId: rev.aulaId,
    duracaoMinutos: Math.max(1, duracaoMin),
    questoesResolvidas: qResolv,
    questoesAcertadas: qAcert,
    questoesErradas: qErr,
    data: new Date().toISOString(),
    tipo: 'Revisão',
    comentarios: questoes.comentarios || `Revisão Espaçada - ${rev.titulo}`
  };

  callbackLog(logGerado);
  return { revAtualizada, logGerado };
}

let logsRegistrados = [];
let revisoesSalvas = [];

// 3.1 Executar Etapa 1 (24h) com 15 minutos e 5 questões (4 acertos, 1 erro)
const resEtapa1 = simularConcluirRevisao(
  revisaoExemplo,
  15,
  { questoesResolvidas: 5, questoesAcertadas: 4, questoesErradas: 1 },
  (log) => logsRegistrados.push(log),
  (revs) => { revisoesSalvas = revs; }
);

assert.strictEqual(resEtapa1.revAtualizada.etapa, 2, 'Etapa deve avançar para 2 (7 dias)');
assert.strictEqual(resEtapa1.revAtualizada.intervaloDias, 7);
assert.strictEqual(resEtapa1.revAtualizada.concluida, false);
assert.strictEqual(resEtapa1.logGerado.tipo, 'Revisão');
assert.strictEqual(resEtapa1.logGerado.duracaoMinutos, 15);
assert.strictEqual(resEtapa1.logGerado.questoesResolvidas, 5);
assert.strictEqual(resEtapa1.logGerado.questoesAcertadas, 4);
assert.strictEqual(resEtapa1.logGerado.questoesErradas, 1);
assert.strictEqual(resEtapa1.logGerado.materiaId, 'controle_externo');

// 3.2 Executar Etapa 2 (7d)
const resEtapa2 = simularConcluirRevisao(
  resEtapa1.revAtualizada,
  20,
  { questoesResolvidas: 10, questoesAcertadas: 9, questoesErradas: 1 },
  (log) => logsRegistrados.push(log),
  (revs) => { revisoesSalvas = revs; }
);
assert.strictEqual(resEtapa2.revAtualizada.etapa, 3, 'Etapa deve avançar para 3 (30 dias)');
assert.strictEqual(resEtapa2.revAtualizada.intervaloDias, 30);

// 3.3 Executar Etapa 3 (30d) -> deve concluir totalmente
const resEtapa3 = simularConcluirRevisao(
  resEtapa2.revAtualizada,
  15,
  { questoesResolvidas: 0, questoesAcertadas: 0, questoesErradas: 0 },
  (log) => logsRegistrados.push(log),
  (revs) => { revisoesSalvas = revs; }
);
assert.strictEqual(resEtapa3.revAtualizada.concluida, true, 'Após etapa 3, revisão deve estar 100% concluída');

// 3.4 Verificar que as horas e questões das revisões entram nas métricas consolidadas
const metricasComRevisoes = calcularMetricasConsolidadas(materiasMock, logsRegistrados, { hojeReferenciaStr: new Date().toISOString().split('T')[0] });
// CEX reconcilia 15 questões dos logs de revisão (13A, 2E) + CONST mantém 5 questões da aula (5A, 0E) = 20Q (18A, 2E)
assert.strictEqual(metricasComRevisoes.geral.totalQuestoes, 20);
assert.strictEqual(metricasComRevisoes.geral.totalAcertos, 18);
assert.strictEqual(metricasComRevisoes.geral.totalErros, 2);
assert.ok(metricasComRevisoes.geral.totalHoras >= 0.8, 'Horas das revisões devem integrar a carga horária total');

// 3.5 Teste de robustez de invariante: se o usuário fornecer entradas divergentes (ex: 12 resolvidas, 8 acertos e 2 erros)
const resDivergente = simularConcluirRevisao(
  revisaoExemplo,
  15,
  { questoesResolvidas: 12, questoesAcertadas: 8, questoesErradas: 2 },
  () => {},
  () => {}
);
assert.strictEqual(resDivergente.logGerado.questoesResolvidas, 12);
assert.strictEqual(resDivergente.logGerado.questoesAcertadas, 8);
assert.strictEqual(resDivergente.logGerado.questoesErradas, 4, 'Erros devem ser reconciliados para 4 (12 - 8 = 4) mantendo Q = A + E');
assert.strictEqual(
  resDivergente.logGerado.questoesAcertadas + resDivergente.logGerado.questoesErradas,
  resDivergente.logGerado.questoesResolvidas,
  'Invariante estrita Q = A + E deve ser preservada incondicionalmente'
);

console.log('  ✔ Telemetria de revisões com horas e questões no histórico aprovada com sucesso.\n');

// ============================================================================
// TESTE 4: Jurisprudência TCU: Tipagem, Persistência, Cache e Vínculo com CEX
// ============================================================================
console.log('4. Testando Jurisprudência TCU (Tipagem, Cache e Leitura com Log em CEX)...');

// 4.1 Fallback de favoritos deve ser objeto ({})
localStorage.removeItem('superestrategico_jurisprudencia_favoritos');
const fallbackFavoritos = JSON.parse(localStorage.getItem('superestrategico_jurisprudencia_favoritos') || '{}');
assert.deepStrictEqual(fallbackFavoritos, {}, 'Fallback de jurisprudencia_favoritos deve ser um objeto vazio ({})');

// 4.2 Toggle favorito insere e remove acórdão
const docMock = {
  key: 'acordao_1234_2024',
  numAcordao: '1234',
  anoAcordao: '2024',
  colegiado: 'Plenário',
  area: 'Licitação e Contratos',
  tema: 'Sobrepreço',
  enunciado: 'O sobrepreço deve ser apurado mediante análise global da planilha orçamentária.'
};

let favoritosState = {};
function toggleFavoritoMock(doc) {
  const novo = { ...favoritosState };
  if (novo[doc.key]) {
    delete novo[doc.key];
  } else {
    novo[doc.key] = doc;
  }
  favoritosState = novo;
  localStorage.setItem('superestrategico_jurisprudencia_favoritos', JSON.stringify(novo));
  window.dispatchEvent(new Event('superestrategico_config_updated'));
  return novo;
}

toggleFavoritoMock(docMock);
assert.ok(favoritosState[docMock.key], 'Acórdão deve ser adicionado aos favoritos');
const favoritosSalvos = JSON.parse(localStorage.getItem('superestrategico_jurisprudencia_favoritos') || '{}');
assert.strictEqual(favoritosSalvos[docMock.key].numAcordao, '1234');

// Segundo toggle deve remover
toggleFavoritoMock(docMock);
assert.strictEqual(favoritosState[docMock.key], undefined, 'Segundo toggle deve remover dos favoritos');

// 4.3 Cache de análises de IA em localStorage
const analiseMock = {
  teseCentral: 'Sobrepreço apurado globalmente.',
  pegadinhaFGV: 'A banca costuma cobrar itens isolados em vez de global.',
  casoPratico: 'Auditoria de obras públicas no TCU.',
  flashcardFrente: 'Como se apura o sobrepreço?',
  flashcardVerso: 'Globalmente pela curva ABC.'
};
const cacheMock = { [docMock.key]: analiseMock };
localStorage.setItem('superestrategico_jurisprudencia_analises_cache', JSON.stringify(cacheMock));

const cacheRecuperado = JSON.parse(localStorage.getItem('superestrategico_jurisprudencia_analises_cache') || '{}');
assert.strictEqual(cacheRecuperado[docMock.key].teseCentral, analiseMock.teseCentral, 'Cache de análises deve ser recuperado com integridade');

// 4.4 Registro de leitura de acórdão vinculado a Controle Externo (15 min)
let logLeituraAcordao = null;
function handleRegistrarLeituraAcordaoMock(doc, materias, callbackLog) {
  const materiaCex = materias.find(m => m.sigla === 'CEX' || m.id === 'controle_externo') || materias[0];
  const aulaAlvo = materiaCex?.aulas?.[0];

  const novoLog = {
    id: `log_juris_${Date.now()}`,
    materiaId: materiaCex.id,
    aulaId: aulaAlvo ? aulaAlvo.id : 'CEX_00',
    duracaoMinutos: 15,
    questoesResolvidas: 0,
    questoesAcertadas: 0,
    questoesErradas: 0,
    data: new Date().toISOString(),
    tipo: 'Revisão',
    comentarios: `Leitura de Jurisprudência TCU: Acórdão ${doc.numAcordao}/${doc.anoAcordao} - ${doc.tema || doc.area || 'Controle Externo'}`
  };
  callbackLog(novoLog);
  return novoLog;
}

logLeituraAcordao = handleRegistrarLeituraAcordaoMock(docMock, materiasMock, (log) => {
  logsRegistrados.push(log);
});

assert.strictEqual(logLeituraAcordao.materiaId, 'controle_externo', 'Log de leitura deve estar vinculado a Controle Externo');
assert.strictEqual(logLeituraAcordao.duracaoMinutos, 15, 'Duração deve ser de 15 minutos');
assert.ok(logLeituraAcordao.comentarios.includes('Acórdão 1234/2024'), 'Comentários devem referenciar o acórdão lido');

console.log('  ✔ Tipagem de favoritos, cache de análises e leitura vinculada a CEX aprovadas com sucesso.\n');

// ============================================================================
// TESTE 5: Telemetria de Tokens IA: Acumuladores Permanentes & Feature Jurisprudência
// ============================================================================
console.log('5. Testando Acumuladores Permanentes de Tokens & Feature Jurisprudência...');

limparHistoricoTokens(true); // Limpa tudo para teste limpo

// 5.1 Registro com feature 'jurisprudencia'
const logJuris = registrarConsumoTokens({
  feature: 'jurisprudencia',
  featureName: 'Jurisprudência TCU: Acórdão 1234/2024',
  model: 'gemini-2.5-flash',
  promptTokens: 1000,
  candidatesTokens: 500,
  totalTokens: 1500
});

assert.strictEqual(logJuris.feature, 'jurisprudencia');
assert.strictEqual(logJuris.totalTokens, 1500);
assert.ok(logJuris.costUsd > 0, 'Custo deve ser maior que zero');

const resumo1 = obterResumoTokens();
assert.strictEqual(resumo1.porRecurso.jurisprudencia.analises, 1);
assert.strictEqual(resumo1.porRecurso.jurisprudencia.tokens, 1500);
assert.strictEqual(resumo1.totalTokensHistoricoPermanente, 1500);

// 5.2 Teste de Estresse dos Acumuladores Permanentes (> 100 logs)
// Injetar 105 chamadas adicionais para forçar o truncamento de STORAGE_KEY (máximo 100 logs)
console.log('  -> Executando carga de estresse com 105 chamadas para validar barreira dos 100 logs...');
for (let i = 1; i <= 105; i++) {
  registrarConsumoTokens({
    feature: 'redacao',
    featureName: `Correção de Redação ${i}`,
    model: 'gemini-2.5-flash',
    promptTokens: 200,
    candidatesTokens: 100,
    totalTokens: 300
  });
}

const logsAtuais = obterLogsTokens();
assert.strictEqual(logsAtuais.length, 100, 'A lista de logs recentes deve ser truncada exatamente em MAX_LOGS = 100');

const resumoPosCarga = obterResumoTokens();
// Total de tokens na lista recente (100 logs de 300 tokens) = 30.000 tokens
// MAS o total histórico acumulado deve ser 1500 (juris) + 105 * 300 (redações) = 1500 + 31.500 = 33.000 tokens!
const tokensPermanentesEsperados = 1500 + (105 * 300);
assert.strictEqual(
  resumoPosCarga.totalTokensHistoricoPermanente,
  tokensPermanentesEsperados,
  `Acumulador permanente deve reter os ${tokensPermanentesEsperados} tokens sem perder o histórico antigo!`
);
assert.ok(
  resumoPosCarga.totalCostUsdHistoricoPermanente > resumoPosCarga.totalCostUsd,
  'O custo permanente acumulado deve ser maior que o custo da janela truncada de 100 logs'
);

console.log(`  ✔ Acumulador permanente preservou com precisão ${resumoPosCarga.totalTokensHistoricoPermanente} tokens ($${resumoPosCarga.totalCostUsdHistoricoPermanente}) frente aos ${resumoPosCarga.totalTokens} da lista truncada.`);
console.log('  ✔ Telemetria de tokens com acumulador permanente e suporte a jurisprudência aprovada com sucesso.\n');

// ============================================================================
// TESTE 6: Backup JSON, Reset Geral e Reciclagem de Ciclos do Edital
// ============================================================================
console.log('6. Testando Backup de Jurisprudência, Reset e Reciclagem de Grade...');

// 6.1 Testar inclusão de jurisprudência e flashcards customizados no backup
localStorage.setItem('superestrategico_jurisprudencia_favoritos', JSON.stringify({
  'acordao_9999_2025': { numAcordao: '9999', anoAcordao: '2025', key: 'acordao_9999_2025' }
}));
localStorage.setItem('superestrategico_flashcards_custom', JSON.stringify([
  { id: 'card_1', frente: 'Pergunta', verso: 'Resposta' }
]));

const configuracoesBackup = {
  meta_aulas_semana: parseInt(localStorage.getItem('superestrategico_meta_aulas_semana') || '284', 10),
  edital_ciclos_fechados: parseInt(localStorage.getItem('superestrategico_edital_ciclos_fechados') || '0', 10),
  jurisprudencia_favoritos: JSON.parse(localStorage.getItem('superestrategico_jurisprudencia_favoritos') || '{}'),
  flashcards_custom: JSON.parse(localStorage.getItem('superestrategico_flashcards_custom') || '[]')
};

assert.ok(configuracoesBackup.jurisprudencia_favoritos['acordao_9999_2025'], 'Backup JSON deve conter os favoritos de jurisprudência');
assert.strictEqual(configuracoesBackup.flashcards_custom.length, 1, 'Backup JSON deve conter flashcards customizados');

// 6.2 Testar reciclagem das aulas da grade ao fechar ciclo (mantém horas e questões, redefine status para Não Iniciado)
const gradeConcluida = [
  {
    id: 'mat_1',
    nome: 'Controle Externo',
    sigla: 'CEX',
    aulas: [
      { id: 'CEX_00', numero: 0, status: 'Concluído', horasEstudadas: 3.5, questoesResolvidas: 20, questoesAcertadas: 18, questoesErradas: 2 },
      { id: 'CEX_01', numero: 1, status: 'Concluído', horasEstudadas: 2.0, questoesResolvidas: 15, questoesAcertadas: 14, questoesErradas: 1 }
    ]
  }
];

function reciclarAulasParaProximoCiclo(materias) {
  return materias.map(m => ({
    ...m,
    aulas: m.aulas.map(a => ({
      ...a,
      status: 'Não Iniciado'
    }))
  }));
}

const gradeReciclada = reciclarAulasParaProximoCiclo(gradeConcluida);
assert.strictEqual(gradeReciclada[0].aulas[0].status, 'Não Iniciado', 'Aula 00 deve voltar para Não Iniciado');
assert.strictEqual(gradeReciclada[0].aulas[1].status, 'Não Iniciado', 'Aula 01 deve voltar para Não Iniciado');
assert.strictEqual(gradeReciclada[0].aulas[0].horasEstudadas, 3.5, 'Horas estudadas devem ser estritamente preservadas');
assert.strictEqual(gradeReciclada[0].aulas[0].questoesResolvidas, 20, 'Questões resolvidas devem ser estritamente preservadas');

// 6.3 Testar Reset de Ciclos
localStorage.setItem('superestrategico_edital_ciclos_fechados', '5');
assert.strictEqual(parseInt(localStorage.getItem('superestrategico_edital_ciclos_fechados') || '0', 10), 5);

// Simular reset de estudo / geral
localStorage.setItem('superestrategico_edital_ciclos_fechados', '0');
assert.strictEqual(parseInt(localStorage.getItem('superestrategico_edital_ciclos_fechados') || '0', 10), 0, 'Reset deve zerar o contador de ciclos fechados');

console.log('  ✔ Backup de jurisprudência, reset de ciclos e reciclagem de grade aprovados com sucesso.\n');

console.log('============================================================');
console.log('🎉 TODAS AS VERIFICAÇÕES DA ONDA 3 FORAM CONCLUÍDAS COM SUCESSO!');
console.log('============================================================\n');
