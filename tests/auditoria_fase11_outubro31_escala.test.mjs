import test from 'node:test';
import assert from 'node:assert/strict';
import { MATERIAS_PADRAO } from '../src/data.ts';
import { calcularMetricasConsolidadas, avaliarCorteTCU, isMateriaP1 } from '../src/utils/metricasConsolidadas.ts';
import { gerarResumoTendencias14Dias } from '../src/utils/iaPromptUtils.ts';
import { casarMateriaLog, resolveCanonicalMateriaId } from '../src/utils/historicoMerger.ts';

test('Fase 11 - Validação 1: Benchmark Obrigatório das 3 Sessões de Controle (2,75h, 33 Q, 28 A, 5 E, 84,8%)', async () => {
  const materias = MATERIAS_PADRAO;
  const historicoBenchmark = [
    {
      id: 'bench_f11_s1_cex',
      data: '2026-10-01T10:00:00Z',
      materiaId: 'controle_externo',
      aulaId: 'CEX_01',
      duracaoMinutos: 90,
      questoesResolvidas: 12,
      questoesAcertadas: 10,
      questoesErradas: 2,
      tipo: 'Questões',
      comentarios: 'Benchmark Sessão 1: Controle Externo Aula 01'
    },
    {
      id: 'bench_f11_s2_afo',
      data: '2026-10-01T14:00:00Z',
      materiaId: 'afo_dir_financeiro',
      aulaId: 'AFO_02',
      duracaoMinutos: 45,
      questoesResolvidas: 8,
      questoesAcertadas: 7,
      questoesErradas: 1,
      tipo: 'Questões',
      comentarios: 'Benchmark Sessão 2: AFO Aula 02'
    },
    {
      id: 'bench_f11_s3_con',
      data: '2026-10-01T16:00:00Z',
      materiaId: 'dir_constitucional',
      aulaId: 'CON_01',
      duracaoMinutos: 30,
      questoesResolvidas: 13,
      questoesAcertadas: 11,
      questoesErradas: 2,
      tipo: 'Questões',
      comentarios: 'Benchmark Sessão 3: Direito Constitucional Aula 01'
    }
  ];

  const metricas = calcularMetricasConsolidadas(materias, historicoBenchmark, { hojeReferenciaStr: '2026-10-01' });

  assert.equal(metricas.geral.totalHoras, 2.75, 'Tempo acumulado das 3 sessões deve ser 2,75h (165 min)');
  assert.equal(metricas.geral.totalQuestoes, 33, 'Total de questões deve ser 33 (12 + 8 + 13)');
  assert.equal(metricas.geral.totalAcertos, 28, 'Total de acertos deve ser 28 (10 + 7 + 11)');
  assert.equal(metricas.geral.totalErros, 5, 'Total de erros deve ser 5 (2 + 1 + 2)');
  assert.equal(metricas.geral.totalQuestoes, metricas.geral.totalAcertos + metricas.geral.totalErros, 'Invariante fundamental: Q = A + E');
  assert.equal(metricas.geral.taxaAcertoGeral, 85, 'Assertividade global arredondada de 28/33 deve ser 85%');
});

test('Fase 11 - Validação 2: Simulação Integral de 31 Dias de Outubro/2026 (527 sessões, 17 mat/dia, 18h/dia, 26.350 Q, 72% acerto)', async () => {
  const materias = MATERIAS_PADRAO;
  assert.equal(materias.length, 17, 'Devem existir exatamente 17 disciplinas ativas no edital do TCU');

  // Repartição diária em minutos (1.079 min/dia = 17h 59m na grade de UI)
  const gradeDiariaMinutos = {
    'controle_externo': 90,
    'afo_dir_financeiro': 90,
    'auditoria_gov': 90,
    'dir_constitucional': 77,
    'dir_administrativo': 77,
    'contabilidade_publica': 77,
    'contabilidade_geral': 77,
    'analise_dados_ti': 64,
    'economia_setor_p': 39,
    'portugues_redacao': 90,
    'lingua_inglesa': 39,
    'raciocinio_logico': 51,
    'estatistica': 51,
    'direito_civil': 39,
    'direito_processual_civil': 39,
    'direito_penal': 39,
    'administracao_publica': 51
  };

  // Variação estrita entre 70% e 75% de acertos para 50 questões: 35 (70%), 36 (72%), 37 (74%)
  const acertosPorMateria = {
    'controle_externo': 36, // 72%
    'afo_dir_financeiro': 37, // 74%
    'auditoria_gov': 35, // 70%
    'dir_constitucional': 36, // 72%
    'dir_administrativo': 37, // 74%
    'contabilidade_publica': 35, // 70%
    'contabilidade_geral': 36, // 72%
    'analise_dados_ti': 37, // 74%
    'economia_setor_p': 35, // 70%
    'portugues_redacao': 36, // 72%
    'lingua_inglesa': 37, // 74%
    'raciocinio_logico': 35, // 70%
    'estatistica': 36, // 72%
    'direito_civil': 37, // 74%
    'direito_processual_civil': 35, // 70%
    'direito_penal': 36, // 72%
    'administracao_publica': 37  // 74%
  };

  const historicoOutubro = [];
  const diasOutubro = 31;

  for (let dia = 1; dia <= diasOutubro; dia++) {
    const diaStr = dia.toString().padStart(2, '0');
    const dataIso = `2026-10-${diaStr}T12:00:00Z`;

    for (const mat of materias) {
      const duracaoMin = gradeDiariaMinutos[mat.id] || 90;
      const acertos = acertosPorMateria[mat.id] || 36;
      const totalQ = 50;
      const erros = totalQ - acertos;

      // Injeta alguns logs com siglas para testar resolução de aliases em conjunto
      const materiaIdLog = (dia % 2 === 0) ? mat.sigla : mat.id;

      historicoOutubro.push({
        id: `log_out26_d${diaStr}_${mat.sigla}`,
        data: dataIso,
        materiaId: materiaIdLog,
        aulaId: `${mat.sigla}_01`,
        duracaoMinutos: duracaoMin,
        questoesResolvidas: totalQ,
        questoesAcertadas: acertos,
        questoesErradas: erros,
        tipo: 'Questões',
        comentarios: `Sessão diária Outubro dia ${diaStr} de ${mat.nome}`
      });
    }
  }

  // 1. Total de sessões
  assert.equal(historicoOutubro.length, 527, 'Devem ser exatamente 527 sessões registradas em Outubro (31 x 17)');

  // 2. Cálculo das Métricas Consolidadas
  const metricas = calcularMetricasConsolidadas(materias, historicoOutubro, { hojeReferenciaStr: '2026-10-31' });

  // Invariante de questões
  assert.equal(metricas.geral.totalQuestoes, 26350, 'Total de questões deve ser 26.350 (527 x 50)');
  assert.equal(metricas.geral.totalAcertos, 19003, 'Total de acertos deve ser 19.003 (613 por dia x 31)');
  assert.equal(metricas.geral.totalErros, 7347, 'Total de erros deve ser 7.347');
  assert.equal(metricas.geral.totalQuestoes, metricas.geral.totalAcertos + metricas.geral.totalErros, 'Invariante de paridade global');
  assert.equal(metricas.geral.taxaAcertoGeral, 72, 'Taxa geral deve ser 72%');

  // Invariante de carga horária acumulada
  assert.ok(metricas.geral.totalHoras >= 557.4 && metricas.geral.totalHoras <= 558.1, 'Carga horária acumulada compatível com a simulação de 31 dias');

  // Prova do corte TCU
  let p1Questoes = 0;
  let p1Acertos = 0;
  let p2Questoes = 0;
  let p2Acertos = 0;

  for (const m of metricas.porMateria) {
    assert.equal(m.questoes, 1550, `Matéria ${m.sigla} deve ter 1.550 questões em 31 dias`);
    assert.equal(m.questoes, m.acertos + m.erros, `Invariante de paridade na matéria ${m.sigla}`);
    assert.ok(m.taxaAcerto >= 70 && m.taxaAcerto <= 75, `Taxa da matéria ${m.sigla} deve estar entre 70% e 75%`);

    if (isMateriaP1(m.id, m.sigla)) {
      p1Questoes += m.questoes;
      p1Acertos += m.acertos;
    } else {
      p2Questoes += m.questoes;
      p2Acertos += m.acertos;
    }
  }

  assert.equal(p1Questoes, 15500, 'P1 deve totalizar 15.500 questões (10 matérias x 1.550)');
  assert.equal(p2Questoes, 10850, 'P2 deve totalizar 10.850 questões (7 matérias x 1.550)');
  assert.equal(p1Acertos, 11191, 'P1 deve ter 11.191 acertos');
  assert.equal(p2Acertos, 7812, 'P2 deve ter 7.812 acertos');

  const resultadoCorte = avaliarCorteTCU(p1Acertos, p1Questoes, p2Acertos, p2Questoes);
  assert.equal(resultadoCorte.passouP1, true, 'Deve ser aprovado em P1 (>= 50%)');
  assert.equal(resultadoCorte.passouP2, true, 'Deve ser aprovado em P2 (>= 50%)');
  assert.equal(resultadoCorte.passouGlobal, true, 'Deve ser aprovado no Global (>= 60%)');
  assert.equal(resultadoCorte.classificado, true, 'Deve estar classificado no TCU');
});

test('Fase 11 - Validação 3: Eliminação de Falsa Inércia no IA Coach para Logs com Siglas (ACH-F11-01)', async () => {
  const materias = MATERIAS_PADRAO;
  // Simula histórico onde metade dos registros estão salvos apenas sob as siglas
  const historicoComSiglas = materias.map((mat, i) => ({
    id: `log_recente_${mat.sigla}`,
    data: '2026-10-30T10:00:00Z',
    materiaId: (i % 2 === 0) ? mat.sigla : mat.id,
    duracaoMinutos: 90,
    questoesResolvidas: 50,
    questoesAcertadas: 36,
    questoesErradas: 14,
    tipo: 'Questões'
  }));

  const resumoTendencias = gerarResumoTendencias14Dias(materias, historicoComSiglas, '2026-10-31');

  // Nenhuma matéria pode ser marcada em inércia porque todas foram estudadas em 2026-10-30
  assert.equal(resumoTendencias.materiasEmInercia.length, 0, 'Nenhuma matéria deve ser considerada em inércia quando estudada recentemente');
  assert.equal(resumoTendencias.alertasInercia.length, 0, 'Lista de alertas de inércia deve estar vazia');
  assert.match(resumoTendencias.promptSecaoTendencias, /Nenhuma disciplina em inércia/, 'O prompt do IA Coach deve registrar 0 disciplinas em inércia');
});

test('Fase 11 - Validação 4: Paridade de Ciclos e Casamento Canônico na Seção de Ciclos e Estatísticas (ACH-F11-02, ACH-F11-03, ACH-F11-04)', async () => {
  const materias = MATERIAS_PADRAO;

  // Testa casarMateriaLog para diversos aliases e siglas
  const cpcMat = materias.find(m => m.id === 'direito_processual_civil');
  assert.ok(cpcMat, 'Matéria de Direito Processual Civil deve existir');
  assert.equal(casarMateriaLog(cpcMat, 'cpc'), true, 'casarMateriaLog deve casar alias minúsculo cpc');
  assert.equal(casarMateriaLog(cpcMat, 'CPC'), true, 'casarMateriaLog deve casar sigla maiúscula CPC');
  assert.equal(casarMateriaLog(cpcMat, 'dir_processual_civil'), true, 'casarMateriaLog deve casar alias dir_processual_civil');
  assert.equal(casarMateriaLog(cpcMat, 'direito_processual_civil'), true, 'casarMateriaLog deve casar ID canônico');
  assert.equal(casarMateriaLog(cpcMat, 'direito_civil'), false, 'casarMateriaLog NÃO pode confundir Processo Civil com Civil');
  assert.equal(casarMateriaLog(cpcMat, 'CIV'), false, 'casarMateriaLog NÃO pode confundir CPC com CIV');

  const cexMat = materias.find(m => m.id === 'controle_externo');
  assert.equal(casarMateriaLog(cexMat, 'CEX'), true, 'casarMateriaLog deve casar sigla CEX');
  assert.equal(casarMateriaLog(cexMat, 'cex'), true, 'casarMateriaLog deve casar alias cex');
  assert.equal(casarMateriaLog(cexMat, 'controle_externo'), true, 'casarMateriaLog deve casar ID canônico controle_externo');

  // Testa que resolveCanonicalMateriaId mapeia corretamente
  assert.equal(resolveCanonicalMateriaId('cpc'), 'direito_processual_civil');
  assert.equal(resolveCanonicalMateriaId('cex'), 'controle_externo');
  assert.equal(resolveCanonicalMateriaId('afo'), 'afo_dir_financeiro');
  assert.equal(resolveCanonicalMateriaId('ti'), 'analise_dados_ti');
});
