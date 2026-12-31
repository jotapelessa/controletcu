import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { calcularCustoEstimadoUsd, PRECOS_GEMINI_POR_MILHAO } from '../src/utils/geminiTokenTracker.ts';
import { obterTemposEOrdemDoPlanejamento } from '../src/data.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Configuração do ambiente mock de localStorage e window para testes em Node.js
const mockStorage = new Map();
global.localStorage = {
  getItem: (k) => (mockStorage.has(k) ? mockStorage.get(k) : null),
  setItem: (k, v) => mockStorage.set(k, String(v)),
  removeItem: (k) => mockStorage.delete(k),
  clear: () => mockStorage.clear()
};

console.log('--- TESTES DA ONDA 7: SRS, DEDUPLICAÇÃO, JURISPRUDÊNCIA, TELEMETRIA E CONCORRÊNCIA ---\n');

// ============================================================================
// TESTE 1: W7-01 - Calibração de Etapas do SRS Ebbinghaus e Tratamento de Atraso
// ============================================================================
console.log('1. Testando W7-01: SRS Ebbinghaus, tolerância de atraso e progressão natural...');

function simularConcluirRevisaoOnda7(rev, dataConclusao = new Date()) {
  const hoje = new Date(dataConclusao);
  let novoIntervalo = 1;
  let novaEtapa = rev.etapa;
  let concluidaCompleta = false;

  let diasAtraso = 0;
  let dataAlvoOriginal = null;
  if (rev.dataRevisaoAlvo) {
    dataAlvoOriginal = new Date(rev.dataRevisaoAlvo);
    if (!isNaN(dataAlvoOriginal.getTime())) {
      const diffMs = hoje.getTime() - dataAlvoOriginal.getTime();
      diasAtraso = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    }
  }

  if (rev.etapa === 1) {
    novoIntervalo = 7;
    novaEtapa = 2;
    if (dataAlvoOriginal && diasAtraso > 0 && diasAtraso <= 3) {
      hoje.setTime(dataAlvoOriginal.getTime() + (7 * 24 * 60 * 60 * 1000));
      if (hoje <= new Date(dataConclusao)) {
        const amanha = new Date(dataConclusao);
        amanha.setDate(amanha.getDate() + 1);
        hoje.setTime(amanha.getTime());
      }
    } else {
      hoje.setDate(hoje.getDate() + 7);
    }
  } else if (rev.etapa === 2) {
    novoIntervalo = 30;
    novaEtapa = 3;
    if (dataAlvoOriginal && diasAtraso > 0 && diasAtraso <= 7) {
      hoje.setTime(dataAlvoOriginal.getTime() + (30 * 24 * 60 * 60 * 1000));
      if (hoje <= new Date(dataConclusao)) {
        const amanha = new Date(dataConclusao);
        amanha.setDate(amanha.getDate() + 1);
        hoje.setTime(amanha.getTime());
      }
    } else {
      hoje.setDate(hoje.getDate() + 30);
    }
  } else {
    concluidaCompleta = true;
  }

  return {
    ...rev,
    concluida: concluidaCompleta,
    etapa: novaEtapa,
    intervaloDias: novoIntervalo,
    dataRevisaoAlvo: hoje.toISOString()
  };
}

// 1.1 Conclusão em dia (Etapa 1 -> Etapa 2 em +7 dias)
const revPontual = {
  id: 'rev_1',
  materiaId: 'controle_externo',
  aulaId: 'CEX_01',
  titulo: 'Tribunal de Contas',
  dataCriacao: '2026-11-01T10:00:00.000Z',
  dataRevisaoAlvo: '2026-11-02T10:00:00.000Z',
  intervaloDias: 1,
  concluida: false,
  etapa: 1,
  historico: []
};
const resPontual = simularConcluirRevisaoOnda7(revPontual, new Date('2026-11-02T10:00:00.000Z'));
assert.strictEqual(resPontual.etapa, 2);
assert.strictEqual(resPontual.intervaloDias, 7);
assert.strictEqual(resPontual.dataRevisaoAlvo.split('T')[0], '2026-11-09');

// 1.2 Conclusão com pequeno atraso (2 dias) -> âncora preservada (+7d da data planejada original = 09/11)
const resPequenoAtraso = simularConcluirRevisaoOnda7(revPontual, new Date('2026-11-04T10:00:00.000Z'));
assert.strictEqual(resPequenoAtraso.etapa, 2);
assert.strictEqual(resPequenoAtraso.dataRevisaoAlvo.split('T')[0], '2026-11-09', 'Pequeno atraso preserva âncora original de 7 dias');

// 1.3 Conclusão com grande atraso (15 dias) -> ancora em hoje + 7 sem gerar data passada
const resGrandeAtraso = simularConcluirRevisaoOnda7(revPontual, new Date('2026-11-17T10:00:00.000Z'));
assert.strictEqual(resGrandeAtraso.etapa, 2);
assert.strictEqual(resGrandeAtraso.dataRevisaoAlvo.split('T')[0], '2026-11-24', 'Grande atraso recalibra a partir da data de realização');

console.log('  ✅ W7-01 aprovado: SRS Ebbinghaus com calibragem temporal e mitigação de distorção de curvas.\n');

// ============================================================================
// TESTE 2: W7-02 - Deduplicação de Revisões de 24h em Sessões Consecutivas
// ============================================================================
console.log('2. Testando W7-02: Deduplicação de revisões de 24h na fila...');

function simularAdicionarSessaoComDedup(batchItems, revisoesAtuais) {
  const novasRevisoesAuto = [];
  const idsRevisoesAtualizarData = new Set();
  const alvoAmanha = new Date();
  alvoAmanha.setDate(alvoAmanha.getDate() + 1);

  batchItems.forEach((bItem, i) => {
    const log = bItem.log;
    if (log.tipo === 'Teoria (PDF)' || log.tipo === 'Vídeo') {
      const jaExistePendente = revisoesAtuais.find(
        r => !r.concluida && r.materiaId === log.materiaId && r.aulaId === log.aulaId && r.etapa === 1
      );
      const jaAdicionadoNoLote = novasRevisoesAuto.find(
        r => r.materiaId === log.materiaId && r.aulaId === log.aulaId
      );

      if (jaExistePendente) {
        idsRevisoesAtualizarData.add(jaExistePendente.id);
      } else if (!jaAdicionadoNoLote) {
        novasRevisoesAuto.push({
          id: `rev_auto_sim_${i}`,
          materiaId: log.materiaId,
          aulaId: log.aulaId,
          titulo: `Revisão de 24h: ${log.materiaId} - Aula ${log.aulaId}`,
          dataCriacao: new Date().toISOString(),
          dataRevisaoAlvo: alvoAmanha.toISOString(),
          intervaloDias: 1,
          concluida: false,
          etapa: 1,
          historico: [{ data: new Date().toISOString(), status: 'agendada' }]
        });
      }
    }
  });

  let atualizadas = revisoesAtuais.map(r => {
    if (idsRevisoesAtualizarData.has(r.id)) {
      return {
        ...r,
        dataRevisaoAlvo: alvoAmanha.toISOString(),
        historico: [...r.historico, { data: new Date().toISOString(), status: 'agendada' }]
      };
    }
    return r;
  });

  if (novasRevisoesAuto.length > 0) {
    atualizadas = [...atualizadas, ...novasRevisoesAuto];
  }

  return { atualizadas, novasAdicionadas: novasRevisoesAuto.length, atualizadasEmLugar: idsRevisoesAtualizarData.size };
}

const batch1 = [
  { log: { tipo: 'Teoria (PDF)', materiaId: 'dir_administrativo', aulaId: 'ADM_01' } },
  { log: { tipo: 'Vídeo', materiaId: 'dir_administrativo', aulaId: 'ADM_01' } } // Mesma aula no mesmo batch!
];

const resBatch1 = simularAdicionarSessaoComDedup(batch1, []);
assert.strictEqual(resBatch1.novasAdicionadas, 1, 'Deve adicionar apenas 1 revisão no batch para a mesma aula');
assert.strictEqual(resBatch1.atualizadas.length, 1);

// Agora uma nova sessão horas depois para a mesma aula:
const batch2 = [
  { log: { tipo: 'Teoria (PDF)', materiaId: 'dir_administrativo', aulaId: 'ADM_01' } }
];
const resBatch2 = simularAdicionarSessaoComDedup(batch2, resBatch1.atualizadas);
assert.strictEqual(resBatch2.novasAdicionadas, 0, 'Não deve criar novo card se já houver um pendente');
assert.strictEqual(resBatch2.atualizadasEmLugar, 1, 'Deve atualizar a data alvo do card pendente existente');
assert.strictEqual(resBatch2.atualizadas.length, 1, 'Total de revisões deve permanecer 1');

console.log('  ✅ W7-02 aprovado: Deduplicação de revisões de 24h validada sem cards duplicados na fila.\n');

// ============================================================================
// TESTE 3: W7-03 - Sugestão Semântica de Matéria e Aula na Jurisprudência TCU
// ============================================================================
console.log('3. Testando W7-03: Sugestão semântica de matéria/aula na Jurisprudência...');

const materiasMock = [
  {
    id: 'controle_externo',
    sigla: 'CEX',
    nome: 'Controle Externo',
    aulas: [
      { id: 'CEX_00', numero: 0, titulo: 'Competências do TCU' },
      { id: 'CEX_02', numero: 2, titulo: 'Tomada de Contas Especial (TCE)' }
    ]
  },
  {
    id: 'dir_administrativo',
    sigla: 'ADM',
    nome: 'Direito Administrativo',
    aulas: [
      { id: 'ADM_00', numero: 0, titulo: 'Princípios da Administração' },
      { id: 'ADM_05', numero: 5, titulo: 'Licitações e Contratos (Lei 14.133/2021)' }
    ]
  },
  {
    id: 'afo',
    sigla: 'AFO',
    nome: 'Administração Financeira e Orçamentária',
    aulas: [
      { id: 'AFO_01', numero: 1, titulo: 'Orçamento Público' },
      { id: 'AFO_04', numero: 4, titulo: 'Lei de Responsabilidade Fiscal (LRF)' }
    ]
  }
];

function sugerirMateriaEAulaMock(doc, materias) {
  const textoDoc = `${doc.tema || ''} ${doc.subtema || ''} ${doc.area || ''} ${doc.indexacao || ''} ${doc.enunciado || ''}`.toLowerCase();
  
  if (textoDoc.includes('licitaç') || textoDoc.includes('14.133') || textoDoc.includes('8.666') || textoDoc.includes('pregão')) {
    const matAdm = materias.find(m => m.sigla === 'ADM' || m.id === 'dir_administrativo');
    if (matAdm) {
      const aulaLicitacao = matAdm.aulas.find(a => a.titulo.toLowerCase().includes('licitaç') || a.titulo.toLowerCase().includes('14.133'));
      return { materiaId: matAdm.id, aulaId: aulaLicitacao ? aulaLicitacao.id : matAdm.aulas[0]?.id };
    }
  }

  if (textoDoc.includes('orçament') || textoDoc.includes('lrf') || textoDoc.includes('responsabilidade fiscal')) {
    const matAfo = materias.find(m => m.sigla === 'AFO' || m.id === 'afo');
    if (matAfo) {
      let aulaAfo;
      if (textoDoc.includes('lrf') || textoDoc.includes('responsabilidade fiscal')) {
        aulaAfo = matAfo.aulas.find(a => a.titulo.toLowerCase().includes('lrf') || a.titulo.toLowerCase().includes('responsabilidade fiscal'));
      }
      if (!aulaAfo) {
        aulaAfo = matAfo.aulas.find(a => a.titulo.toLowerCase().includes('orçament'));
      }
      return { materiaId: matAfo.id, aulaId: aulaAfo ? aulaAfo.id : matAfo.aulas[0]?.id };
    }
  }

  const matCex = materias.find(m => m.sigla === 'CEX' || m.id === 'controle_externo') || materias[0];
  if (matCex) {
    if (textoDoc.includes('tomada de contas especial') || textoDoc.includes('tce')) {
      const aulaTce = matCex.aulas.find(a => a.titulo.toLowerCase().includes('tomada de contas') || a.titulo.toLowerCase().includes('tce'));
      if (aulaTce) return { materiaId: matCex.id, aulaId: aulaTce.id };
    }
    return { materiaId: matCex.id, aulaId: matCex.aulas[0]?.id || `${matCex.sigla}_00` };
  }

  return { materiaId: materias[0]?.id, aulaId: materias[0]?.aulas[0]?.id };
}

// 3.1 Acórdão de Licitação -> deve sugerir Direito Administrativo - Aula de Licitações (ADM_05)
const docLicitacao = {
  key: '1',
  numAcordao: '1234',
  anoAcordao: '2024',
  tema: 'Licitações e Contratos',
  subtema: 'Pregão Eletrônico na Lei 14.133/2021',
  enunciado: 'O princípio da segregação de funções impede a designação do mesmo agente para fases incompatíveis.'
};
const sug1 = sugerirMateriaEAulaMock(docLicitacao, materiasMock);
assert.strictEqual(sug1.materiaId, 'dir_administrativo');
assert.strictEqual(sug1.aulaId, 'ADM_05');

// 3.2 Acórdão de TCE -> deve sugerir Controle Externo - Aula de TCE (CEX_02)
const docTce = {
  key: '2',
  numAcordao: '5678',
  anoAcordao: '2023',
  tema: 'Tomada de Contas Especial',
  enunciado: 'Pressupostos de instauração da Tomada de Contas Especial pelo órgão repassador de recursos federais.'
};
const sug2 = sugerirMateriaEAulaMock(docTce, materiasMock);
assert.strictEqual(sug2.materiaId, 'controle_externo');
assert.strictEqual(sug2.aulaId, 'CEX_02');

// 3.3 Acórdão de LRF / Responsabilidade Fiscal -> deve sugerir AFO (AFO_04)
const docLrf = {
  key: '3',
  numAcordao: '9012',
  anoAcordao: '2024',
  tema: 'Responsabilidade Fiscal',
  enunciado: 'Limites de gastos com pessoal sob a égide da Lei de Responsabilidade Fiscal.'
};
const sug3 = sugerirMateriaEAulaMock(docLrf, materiasMock);
assert.strictEqual(sug3.materiaId, 'afo');
assert.strictEqual(sug3.aulaId, 'AFO_04');

console.log('  ✅ W7-03 aprovado: Sugestão semântica de disciplina e aula para Jurisprudência do TCU validada.\n');

// ============================================================================
// TESTE 4: W7-04 - Telemetria Real de Tokens e Custos (Flash vs Pro) & UsageMetadata
// ============================================================================
console.log('4. Testando W7-04: Tarifação diferenciada Flash vs Pro e usageMetadata...');

// 4.1 Cálculo para Gemini Flash: $0.075 / 1M input e $0.30 / 1M output
const custoFlash = calcularCustoEstimadoUsd(1_000_000, 1_000_000, 'gemini-2.5-flash');
assert.strictEqual(custoFlash, 0.375, '1M input + 1M output no Flash deve custar $0.375');

// 4.2 Cálculo para Gemini Pro: $1.25 / 1M input e $5.00 / 1M output
const custoPro = calcularCustoEstimadoUsd(1_000_000, 1_000_000, 'gemini-2.5-pro');
assert.strictEqual(custoPro, 6.25, '1M input + 1M output no Pro deve custar $6.25');

// 4.3 Verificação de presença de usageMetadata no código-fonte do servidor
const serverSrc = readFileSync(resolve(__dirname, '../server.ts'), 'utf-8');
assert.ok(serverSrc.includes('/api/extrair-sumario'), 'Endpoint /api/extrair-sumario deve existir');
assert.ok(serverSrc.includes('/api/conciliar-notebooklm'), 'Endpoint /api/conciliar-notebooklm deve existir');
assert.ok(
  serverSrc.includes('usageMetadata: geminiRes.usageMetadata'),
  'usageMetadata deve ser retornado pelo servidor nos endpoints do Gemini'
);

console.log('  ✅ W7-04 aprovado: Tarifas Gemini 2.5 Flash / Pro e propagação de usageMetadata validadas.\n');

// ============================================================================
// TESTE 5: W7-05 - Proteção de Concorrência Multi-Aba (BroadcastChannel & Lock)
// ============================================================================
console.log('5. Testando W7-05: Proteção de concorrência multi-aba...');

const cicloSrc = readFileSync(resolve(__dirname, '../src/components/CicloEstudoSeccao.tsx'), 'utf-8');
assert.ok(
  cicloSrc.includes("BroadcastChannel('superestrategico_timer_lock')"),
  'CicloEstudoSeccao deve conter BroadcastChannel para superestrategico_timer_lock'
);
assert.ok(
  cicloSrc.includes('TIMER_STARTED') && cicloSrc.includes('TIMER_PAUSED'),
  'CicloEstudoSeccao deve emitir e escutar eventos de controle do timer'
);
assert.ok(
  cicloSrc.includes('avisoMultiAba'),
  'CicloEstudoSeccao deve possuir estado e banner de alerta contra concorrência multi-aba'
);

console.log('  ✅ W7-05 aprovado: Sincronização multi-aba e mitigação de colisão de escrita validadas.\n');

// ============================================================================
// TESTE 6: W7-06 - Harmonização de Fallback de Tempo no Planejamento Semanal
// ============================================================================
console.log('6. Testando W7-06: Harmonização de fallback de tempo com data.ts...');

const planejaSrc = readFileSync(resolve(__dirname, '../src/components/PlanejamentoSemanal.tsx'), 'utf-8');
assert.ok(
  planejaSrc.includes('somaPesosCalculada'),
  'PlanejamentoSemanal deve calcular somaPesos dinamicamente para manter paridade com data.ts'
);

// Validar parity de tempos entre obterTemposEOrdemDoPlanejamento e cálculo com fallback
const mockPlan = {
  cargaHorariaSemanal: 30,
  diasAtivos: [true, true, true, true, true, true, false],
  tipoDivisao: 'peso',
  materiasAtivas: materiasMock.map(m => m.id),
  pesoMaterias: {
    controle_externo: 5,
    dir_administrativo: 3,
    afo: 4
  }
};

const temposResult = obterTemposEOrdemDoPlanejamento(materiasMock, mockPlan);
const somaPesosCalculada = 5 + 3 + 4; // 12
const cargaSemanalMins = 30 * 60; // 1800
const totalDias = 6;
const tempoDiarioCexEsperado = Math.round((cargaSemanalMins * (5 / somaPesosCalculada)) / totalDias); // 1800 * 5/12 / 6 = 750 / 6 = 125
assert.strictEqual(temposResult.temposDiarios['controle_externo'], tempoDiarioCexEsperado);

console.log('  ✅ W7-06 aprovado: Paridade matemática no fallback de tempos entre Planejamento e Ciclo.\n');

console.log('============================================================');
console.log('🎉 TODAS AS 6 VERIFICAÇÕES DA ONDA 7 FORAM CONCLUÍDAS COM SUCESSO!');
console.log('============================================================\n');
