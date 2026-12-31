import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { 
  calcularMetricasConsolidadas, 
  avaliarCorteTCU, 
  isMateriaP1,
  MATERIAS_P1_SIGLAS,
  MATERIAS_P1_IDS
} from '../src/utils/metricasConsolidadas.ts';
import { MATERIAS_PADRAO, SIMULADOS_ESTATICOS, REVISOES_MOCK, HISTORICO_MOCK, carregarDadosIniciais } from '../src/data.ts';
import { casarMateriaLog, resolveCanonicalMateriaId } from '../src/utils/historicoMerger.ts';
import { getHojeBrasiliaStr, formatarDataBrasilia, calcularDiferencaDiasBrasilia } from '../src/utils/dateUtils.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// Mock localStorage para ambiente Node
if (typeof globalThis.localStorage === 'undefined' || typeof globalThis.localStorage.getItem !== 'function') {
  globalThis.localStorage = {
    _data: {},
    getItem(k) { return this._data[k] ?? null; },
    setItem(k, v) { this._data[k] = String(v); },
    removeItem(k) { delete this._data[k]; },
    clear() { this._data = {}; },
    get length() { return Object.keys(this._data).length; },
    key(i) { return Object.keys(this._data)[i] || null; }
  };
}

test('Fase 13 - Validação 1: Benchmark Mandatório das 3 Sessões de Controle (2,75h, 33 Q, 28 A, 5 E, 84,8% e Fuso Noturno 22h30)', () => {
  const materias = JSON.parse(JSON.stringify(MATERIAS_PADRAO));
  
  const sessao1 = {
    id: 'ctrl_s1',
    data: '2026-10-01T13:00:00.000Z', // 10:00 BRT
    materiaId: 'controle_externo',
    aulaId: 'CEX_01',
    duracaoMinutos: 90,
    questoesResolvidas: 23,
    questoesAcertadas: 20,
    questoesErradas: 3,
    tipo: 'Teoria (PDF)'
  };

  const sessao2 = {
    id: 'ctrl_s2',
    data: '2026-10-02T01:30:00.000Z', // 22:30 BRT de 01/10/2026
    materiaId: 'afo_dir_financeiro',
    aulaId: 'AFO_00',
    duracaoMinutos: 45,
    questoesResolvidas: 10,
    questoesAcertadas: 8,
    questoesErradas: 2,
    tipo: 'Questões'
  };

  const sessao3 = {
    id: 'ctrl_s3',
    data: '2026-10-02T13:00:00.000Z', // 10:00 BRT do dia seguinte
    materiaId: 'controle_externo',
    aulaId: 'CEX_01',
    duracaoMinutos: 30,
    questoesResolvidas: 0,
    questoesAcertadas: 0,
    questoesErradas: 0,
    tipo: 'Revisão'
  };

  const historico = [sessao1, sessao2, sessao3];
  const metricas = calcularMetricasConsolidadas(materias, historico, { hojeReferenciaStr: '2026-10-02' });

  // 1. Tempo total e questões globais
  assert.equal(metricas.geral.totalHoras, 2.75, 'Total em horas deve ser 2,75h');
  assert.equal(metricas.geral.totalQuestoes, 33, 'Total de questões deve ser 33');
  assert.equal(metricas.geral.totalAcertos, 28, 'Total de acertos deve ser 28');
  assert.equal(metricas.geral.totalErros, 5, 'Total de erros deve ser 5');
  assert.equal(metricas.geral.taxaAcertoGeral, 85, 'Aproveitamento geral arredondado deve ser 85% (84,8% real)');

  // 2. Desempenho individual por matéria
  const metricaCex = metricas.porMateria.find(m => m.id === 'controle_externo');
  assert.ok(metricaCex);
  assert.equal(metricaCex.horas, 2.0, 'CEX deve ter 2,0 horas líquidas');
  assert.equal(metricaCex.questoes, 23, 'CEX deve ter 23 questões');
  assert.equal(metricaCex.acertos, 20, 'CEX deve ter 20 acertos');
  assert.equal(metricaCex.taxaAcerto, 87, 'CEX deve ter 87,0% (87%) de aproveitamento');

  const metricaAfo = metricas.porMateria.find(m => m.id === 'afo_dir_financeiro');
  assert.ok(metricaAfo);
  assert.equal(metricaAfo.horas, 0.75, 'AFO deve ter 0,75 horas');
  assert.equal(metricaAfo.questoes, 10, 'AFO deve ter 10 questões');
  assert.equal(metricaAfo.acertos, 8, 'AFO deve ter 8 acertos');
  assert.equal(metricaAfo.taxaAcerto, 80, 'AFO deve ter 80% de aproveitamento');

  // 3. Fuso Horário de Brasília às 22h30 (sem vazar para o dia 02/10)
  const metricasDia1 = calcularMetricasConsolidadas(materias, historico, { hojeReferenciaStr: '2026-10-01' });
  assert.equal(metricasDia1.periodizadas.hoje.horas, 2.25, 'Filtro Hoje no Dia 1 deve ter 2,25h');
  assert.equal(metricasDia1.periodizadas.hoje.questoes, 33, 'Filtro Hoje no Dia 1 deve englobar as 33 questões');
});

test('Fase 13 - Validação 2: Simulação Integral de 31 Dias de Outubro/2026 (527 sessões, 17 mat/dia, 18h/dia, 26.350 Q, 72% acerto)', () => {
  const materias = JSON.parse(JSON.stringify(MATERIAS_PADRAO));
  const historico31Dias = [];

  const gradeMinutos = [
    { sigla: 'CEX', min: 90 },
    { sigla: 'AFO', min: 90 },
    { sigla: 'AUD', min: 90 },
    { sigla: 'CON', min: 77 },
    { sigla: 'ADM', min: 77 },
    { sigla: 'CPB', min: 77 },
    { sigla: 'CGE', min: 77 },
    { sigla: 'TI', min: 64 },
    { sigla: 'ECO', min: 39 },
    { sigla: 'POR', min: 90 },
    { sigla: 'ING', min: 39 },
    { sigla: 'RLM', min: 51 },
    { sigla: 'EST', min: 51 },
    { sigla: 'CIV', min: 39 },
    { sigla: 'CPC', min: 39 },
    { sigla: 'PEN', min: 39 },
    { sigla: 'PUB', min: 51 }
  ];

  let totalAcertosSim = 0;
  let totalErrosSim = 0;
  let totalMinutosEsperados = 0;

  for (let dia = 1; dia <= 31; dia++) {
    const diaStr = `2026-10-${dia.toString().padStart(2, '0')}`;
    gradeMinutos.forEach((gradeItem, idx) => {
      totalMinutosEsperados += gradeItem.min;
      const mat = materias.find(m => casarMateriaLog(m, gradeItem.sigla));
      assert.ok(mat, `Matéria para ${gradeItem.sigla} deve existir`);

      // Alternância estrita entre 70% e 76% (35 a 38 acertos em 50 Q)
      const padraoAcertos = [35, 36, 37, 36]; // Média = 36 acertos (72%)
      const acertos = padraoAcertos[(dia + idx) % padraoAcertos.length];
      const erros = 50 - acertos;
      totalAcertosSim += acertos;
      totalErrosSim += erros;

      historico31Dias.push({
        id: `sim_out26_d${dia}_m${idx}_${gradeItem.sigla}`,
        data: `${diaStr}T12:00:00.000Z`,
        materiaId: mat.id,
        aulaId: `${gradeItem.sigla}_01`,
        duracaoMinutos: gradeItem.min,
        questoesResolvidas: 50,
        questoesAcertadas: acertos,
        questoesErradas: erros,
        tipo: 'Questões'
      });
    });
  }

  assert.equal(historico31Dias.length, 527, 'Total de sessões deve ser rigorosamente 527');
  const metricas = calcularMetricasConsolidadas(materias, historico31Dias, { hojeReferenciaStr: '2026-10-31' });

  assert.equal(metricas.geral.totalHoras, 558, 'Total de horas deve ser 558,0h');
  assert.equal(metricas.geral.totalQuestoes, 26350, 'Total de questões deve ser 26.350');
  assert.equal(metricas.geral.totalAcertos, totalAcertosSim, 'Total de acertos deve bater rigorosamente');
  assert.equal(metricas.geral.totalErros, totalErrosSim, 'Total de erros deve bater rigorosamente');
  assert.equal(metricas.geral.totalAcertos + metricas.geral.totalErros, 26350, 'Invariante: Acertos + Erros == 26.350');
  assert.equal(metricas.geral.taxaAcertoGeral, 72, 'Aproveitamento global deve ser 72%');

  // Corte TCU
  let p1Questoes = 0, p1Acertos = 0;
  let p2Questoes = 0, p2Acertos = 0;

  for (const m of metricas.porMateria) {
    if (isMateriaP1(m.id, m.sigla)) {
      p1Questoes += m.questoes;
      p1Acertos += m.acertos;
    } else {
      p2Questoes += m.questoes;
      p2Acertos += m.acertos;
    }
  }

  const resultadoCorte = avaliarCorteTCU(p1Acertos, p1Questoes, p2Acertos, p2Questoes);
  assert.equal(resultadoCorte.passouP1, true, 'Deve ser aprovado em P1');
  assert.equal(resultadoCorte.passouP2, true, 'Deve ser aprovado em P2');
  assert.equal(resultadoCorte.passouGlobal, true, 'Deve atingir a nota de corte global');
  assert.equal(resultadoCorte.classificado, true, 'Deve estar classificado no concurso do TCU');
});

test('Fase 13 - Validação 3: Erradicação Total de Dados Inexistentes em /estatisticas (ACH-F13-01 e ACH-F13-02)', () => {
  // 1. Verificar que constantes de mock em src/data.ts estão limpas
  assert.equal(SIMULADOS_ESTATICOS.length, 0, 'SIMULADOS_ESTATICOS deve ser array vazio []');
  assert.equal(REVISOES_MOCK.length, 0, 'REVISOES_MOCK deve ser array vazio []');
  assert.equal(HISTORICO_MOCK.length, 0, 'HISTORICO_MOCK deve ser array vazio []');

  // 2. Verificar carregarDadosIniciais
  const dadosIniciais = carregarDadosIniciais();
  assert.equal(dadosIniciais.simulados.length, 0, 'Dados iniciais de simulados devem ser []');
  assert.equal(dadosIniciais.revisoes.length, 0, 'Dados iniciais de revisões devem ser []');
  assert.equal(dadosIniciais.historico.length, 0, 'Dados iniciais de histórico devem ser []');

  // 3. Verificar código de EstatisticasDesempenho.tsx contra taxas fabricadas
  const statsCode = fs.readFileSync(path.join(rootDir, 'src/components/EstatisticasDesempenho.tsx'), 'utf8');
  assert.ok(!statsCode.includes('totalSessoes > 0 ? 85 : 0'), 'Não pode fabricar 85% de taxa de recordação');
  assert.ok(!statsCode.includes('dados.sessoes > 0 ? 80 : 0'), 'Não pode fabricar 80% de assertividade');
  assert.ok(statsCode.includes('simQuestoesMat'), 'EstatisticasDesempenho deve calcular e discriminar simQuestoesMat');
});

test('Fase 13 - Validação 4: Alinhamento Metodológico da Área /revisões (ACH-F13-03)', () => {
  // 1. Verificar App.tsx para suporte a modoRevisao
  const appCode = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
  assert.ok(appCode.includes("modoRevisao === 'ebbinghaus_srs'"), 'App.tsx deve verificar se o modo é ebbinghaus_srs antes de gerar D+1');
  assert.ok(appCode.includes('rev_ciclo_'), 'App.tsx deve gerar marco de Ciclo 2 ao concluir 100% da matéria');

  // 2. Verificar RevisoesEspacadas.tsx
  const revCode = fs.readFileSync(path.join(rootDir, 'src/components/RevisoesEspacadas.tsx'), 'utf8');
  assert.ok(revCode.includes('modoRevisao'), 'RevisoesEspacadas deve ter o estado modoRevisao');
  assert.ok(revCode.includes('handleTrocarModoRevisao'), 'RevisoesEspacadas deve permitir alternar modoRevisao');
  assert.ok(revCode.includes('progressoDisciplinas'), 'RevisoesEspacadas deve computar o progresso das 17 disciplinas para ciclo fechado');
  assert.ok(revCode.includes('Ciclo 2 (Retorno Aula 01)'), 'getEtapaNome deve suportar etapa 99 de Ciclo 2');
});
