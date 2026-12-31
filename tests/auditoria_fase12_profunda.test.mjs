import test from 'node:test';
import assert from 'node:assert/strict';
import { MATERIAS_PADRAO } from '../src/data.ts';
import { calcularMetricasConsolidadas, avaliarCorteTCU, isMateriaP1 } from '../src/utils/metricasConsolidadas.ts';
import { casarMateriaLog, resolveCanonicalMateriaId } from '../src/utils/historicoMerger.ts';
import { formatarDataBrasilia, getHojeBrasiliaStr } from '../src/utils/dateUtils.ts';

test('Fase 12 - Validação 1: Benchmark Mandatório das 3 Sessões de Controle (2,75h, 33 Q, 28 A, 5 E, 84,8% e Fuso Noturno 22h30)', async () => {
  const materias = MATERIAS_PADRAO;

  // 1. Sessão 1: Controle Externo Aula 01, 90m, 20A / 3E (23Q), 10:00h BRT (Dia 1)
  // 2. Sessão 2: AFO Aula 00, 45m, 8A / 2E (10Q), 22:30h BRT (01:30h UTC do Dia 2)
  // 3. Sessão 3: Controle Externo Aula 01, 30m, 0Q, Revisão (Dia 2)
  const historicoBenchmark = [
    {
      id: 'bench12_s1_cex',
      data: '2026-10-01T10:00:00-03:00',
      materiaId: 'controle_externo',
      aulaId: 'CEX_01',
      duracaoMinutos: 90,
      questoesResolvidas: 23,
      questoesAcertadas: 20,
      questoesErradas: 3,
      tipo: 'Questões',
      comentarios: 'Benchmark 1: CEX 90m 20A/3E'
    },
    {
      id: 'bench12_s2_afo',
      // 22h30 no fuso de Brasília (UTC-3), que no relógio UTC é 2026-10-02T01:30:00Z
      data: '2026-10-01T22:30:00-03:00',
      materiaId: 'afo_dir_financeiro',
      aulaId: 'AFO_00',
      duracaoMinutos: 45,
      questoesResolvidas: 10,
      questoesAcertadas: 8,
      questoesErradas: 2,
      tipo: 'Questões',
      comentarios: 'Benchmark 2: AFO 45m 8A/2E às 22h30 BRT'
    },
    {
      id: 'bench12_s3_cex_rev',
      data: '2026-10-02T09:00:00-03:00',
      materiaId: 'controle_externo',
      aulaId: 'CEX_01',
      duracaoMinutos: 30,
      questoesResolvidas: 0,
      questoesAcertadas: 0,
      questoesErradas: 0,
      tipo: 'Revisão',
      comentarios: 'Benchmark 3: CEX 30m Revisão'
    }
  ];

  // Métricas consolidadas globais
  const metricas = calcularMetricasConsolidadas(materias, historicoBenchmark, { hojeReferenciaStr: '2026-10-02' });

  // Totais
  assert.equal(metricas.geral.totalHoras, 2.75, 'Tempo Total deve ser 2,75h (165m = 90m + 45m + 30m)');
  assert.equal(metricas.geral.totalQuestoes, 33, 'Questões Resolvidas deve ser 33 (23 + 10)');
  assert.equal(metricas.geral.totalAcertos, 28, 'Acertos Globais deve ser 28 (20 + 8)');
  assert.equal(metricas.geral.totalErros, 5, 'Erros Globais deve ser 5 (3 + 2)');
  assert.equal(metricas.geral.totalQuestoes, metricas.geral.totalAcertos + metricas.geral.totalErros, 'Invariante fundamental: Q = A + E');
  assert.equal(metricas.geral.taxaAcertoGeral, 85, 'Aproveitamento Geral arredondado deve ser 85% (28/33 = 84,8%)');

  // Métricas por Disciplina
  const cex = metricas.porMateria.find(m => m.id === 'controle_externo');
  assert.ok(cex, 'Matéria CEX deve existir');
  assert.equal(cex.horas, 2.0, 'CEX deve ter 2,0h estudadas (90m + 30m)');
  assert.equal(cex.questoes, 23, 'CEX deve ter 23 questões');
  assert.equal(cex.acertos, 20, 'CEX deve ter 20 acertos');
  assert.equal(cex.erros, 3, 'CEX deve ter 3 erros');
  assert.equal(cex.taxaAcerto, 87, 'CEX deve ter 87,0% de aproveitamento');

  const afo = metricas.porMateria.find(m => m.id === 'afo_dir_financeiro');
  assert.ok(afo, 'Matéria AFO deve existir');
  assert.equal(afo.horas, 0.75, 'AFO deve ter 0,75h estudadas (45m)');
  assert.equal(afo.questoes, 10, 'AFO deve ter 10 questões');
  assert.equal(afo.acertos, 8, 'AFO deve ter 8 acertos');
  assert.equal(afo.erros, 2, 'AFO deve ter 2 erros');
  assert.equal(afo.taxaAcerto, 80, 'AFO deve ter 80,0% de aproveitamento');

  // Filtro "Hoje" no Dia 1: deve englobar Sessão 1 e Sessão 2 (2,25h e 33 questões)
  const metricasDia1 = calcularMetricasConsolidadas(materias, historicoBenchmark, { hojeReferenciaStr: '2026-10-01' });
  assert.equal(metricasDia1.periodizadas.hoje.horas, 2.25, 'Filtro Hoje no Dia 1 deve englobar 2,25h (Sessão 1 + Sessão 2)');
  assert.equal(metricasDia1.periodizadas.hoje.questoes, 33, 'Filtro Hoje no Dia 1 deve englobar 33 questões');
  assert.equal(metricasDia1.periodizadas.hoje.acertos, 28, 'Filtro Hoje no Dia 1 deve englobar 28 acertos');
  assert.equal(metricasDia1.periodizadas.hoje.erros, 5, 'Filtro Hoje no Dia 1 deve englobar 5 erros');
});

test('Fase 12 - Validação 2: Simulação Completa de 31 Dias de Outubro/2026 (527 sessões, 17 mat/dia, 18h/dia, 26.350 Q, 72% acerto)', async () => {
  const materias = MATERIAS_PADRAO;
  assert.equal(materias.length, 17, 'Devem existir exatamente 17 disciplinas ativas');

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

      // Testa logs intercalando siglas e IDs canônicos
      const matIdLog = (dia % 2 === 0) ? mat.sigla : mat.id;

      historicoOutubro.push({
        id: `log_f12_d${diaStr}_${mat.sigla}`,
        data: dataIso,
        materiaId: matIdLog,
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

  assert.equal(historicoOutubro.length, 527, 'Devem ser exatamente 527 sessões (31 dias x 17 matérias)');

  const metricas = calcularMetricasConsolidadas(materias, historicoOutubro, { hojeReferenciaStr: '2026-10-31' });

  // Invariantes estritas
  assert.equal(metricas.geral.totalQuestoes, 26350, 'Total de questões deve ser 26.350');
  assert.equal(metricas.geral.totalAcertos, 19003, 'Total de acertos deve ser 19.003');
  assert.equal(metricas.geral.totalErros, 7347, 'Total de erros deve ser 7.347');
  assert.equal(metricas.geral.totalQuestoes, metricas.geral.totalAcertos + metricas.geral.totalErros, 'Invariante: 26.350 = 19.003 + 7.347');
  assert.equal(metricas.geral.taxaAcertoGeral, 72, 'Assertividade geral arredondada deve ser 72%');
  assert.ok(metricas.geral.totalHoras >= 557.4 && metricas.geral.totalHoras <= 558.1, 'Carga acumulada de 557,48h a 558,00h');

  // Corte TCU
  let p1Questoes = 0, p1Acertos = 0;
  let p2Questoes = 0, p2Acertos = 0;

  for (const m of metricas.porMateria) {
    assert.equal(m.questoes, 1550, `Matéria ${m.sigla} deve ter 1.550 questões (31 x 50)`);
    assert.equal(m.questoes, m.acertos + m.erros, `Invariante em ${m.sigla}`);
    assert.ok(m.taxaAcerto >= 70 && m.taxaAcerto <= 75, `Taxa de ${m.sigla} contida entre 70% e 75%`);

    if (isMateriaP1(m.id, m.sigla)) {
      p1Questoes += m.questoes;
      p1Acertos += m.acertos;
    } else {
      p2Questoes += m.questoes;
      p2Acertos += m.acertos;
    }
  }

  assert.equal(p1Questoes, 15500, 'P1 deve ter 15.500 questões');
  assert.equal(p2Questoes, 10850, 'P2 deve ter 10.850 questões');
  assert.equal(p1Acertos, 11191, 'P1 deve ter 11.191 acertos');
  assert.equal(p2Acertos, 7812, 'P2 deve ter 7.812 acertos');

  const corte = avaliarCorteTCU(p1Acertos, p1Questoes, p2Acertos, p2Questoes);
  assert.equal(corte.passouP1, true, 'Aprovado P1 (>= 50%)');
  assert.equal(corte.passouP2, true, 'Aprovado P2 (>= 50%)');
  assert.equal(corte.passouGlobal, true, 'Aprovado Global (>= 60%)');
  assert.equal(corte.classificado, true, 'Classificado no Concurso');
});

test('Fase 12 - Validação 3: Ingestão de Lote com Siglas em App.tsx (ACH-F12-01)', async () => {
  const materias = MATERIAS_PADRAO;
  const cex = materias.find(m => m.id === 'controle_externo');
  assert.ok(cex, 'Matéria CEX deve existir');

  // Simula o comportamento do redutor em handleAdicionarLogSessao
  const batchItemComSigla = {
    log: {
      data: '2026-10-15T10:00:00Z',
      materiaId: 'CEX', // Submetido sob sigla
      aulaId: 'CEX_01',
      duracaoMinutos: 90,
      questoesResolvidas: 50,
      questoesAcertadas: 36,
      questoesErradas: 14,
      tipo: 'Questões'
    }
  };

  const batchItems = [batchItemComSigla];

  // Executa o redutor idêntico a src/App.tsx#L2428 com casarMateriaLog
  const novasMaterias = materias.map(m => {
    const itensMateria = batchItems.filter(b => casarMateriaLog(m, b.log.materiaId));
    if (itensMateria.length === 0) return m;

    return {
      ...m,
      aulas: m.aulas.map(a => {
        const itensAula = itensMateria.filter(b => b.log.aulaId === a.id);
        if (itensAula.length === 0) return a;

        return itensAula.reduce((aulaAcum, it) => ({
          ...aulaAcum,
          horasEstudadas: (aulaAcum.horasEstudadas || 0) + (it.log.duracaoMinutos / 60),
          questoesResolvidas: (aulaAcum.questoesResolvidas || 0) + it.log.questoesResolvidas,
          questoesAcertadas: (aulaAcum.questoesAcertadas || 0) + it.log.questoesAcertadas,
          questoesErradas: (aulaAcum.questoesErradas || 0) + it.log.questoesErradas
        }), a);
      })
    };
  });

  const cexAtualizado = novasMaterias.find(m => m.id === 'controle_externo');
  const aula01 = cexAtualizado?.aulas.find(a => a.id === 'CEX_01');
  assert.ok(aula01, 'Aula CEX_01 deve existir');
  assert.equal(aula01.horasEstudadas, 1.5, 'Horas estudadas devem ter sido incrementadas mesmo com matéria passada como "CEX"');
  assert.equal(aula01.questoesResolvidas, 50, 'Questões resolvidas devem ter sido incrementadas');
  assert.equal(aula01.questoesAcertadas, 36, 'Acertos devem ter sido incrementados');
  assert.equal(aula01.questoesErradas, 14, 'Erros devem ter sido incrementados');
});

test('Fase 12 - Validação 4: Geração Canônica de Revisões e Resolução de Simulados (ACH-F12-02, ACH-F12-03, ACH-F12-04)', async () => {
  const materias = MATERIAS_PADRAO;

  // 1. Geração de Revisão
  const rawLogSigla = {
    materiaId: 'POR',
    aulaId: 'POR_01',
    data: '2026-10-10T14:00:00Z',
    tipo: 'Teoria (PDF)'
  };

  const canonMatId = resolveCanonicalMateriaId(rawLogSigla.materiaId) || rawLogSigla.materiaId;
  const materiaInfo = materias.find(m => casarMateriaLog(m, rawLogSigla.materiaId));
  assert.ok(materiaInfo, 'Deve encontrar Língua Portuguesa via casarMateriaLog');
  assert.equal(canonMatId, 'portugues_redacao', 'ID canônico deve ser portugues_redacao');

  const novaRevisao = {
    id: 'rev_test_1',
    materiaId: canonMatId,
    aulaId: rawLogSigla.aulaId,
    titulo: `Revisão de 24h: ${materiaInfo.sigla} - Aula 01`
  };

  assert.equal(novaRevisao.materiaId, 'portugues_redacao', 'Revisão salva com ID canônico');

  // 2. Resolução em RevisoesEspacadas.tsx
  const matRev = materias.find(m => casarMateriaLog(m, novaRevisao.materiaId));
  assert.ok(matRev, 'RevisõesEspacadas localiza a matéria no card de revisão');
  assert.equal(matRev.sigla, 'POR');

  // 3. Resolução em SimuladosBanca.tsx
  const mockDesempenhoPorMateria = {
    'CEX': { questoes: 15, acertos: 13, erros: 2 },
    'AFO': { questoes: 10, acertos: 8, erros: 2 }
  };

  const entries = Object.entries(mockDesempenhoPorMateria);
  for (const [mId, perf] of entries) {
    const matSim = materias.find(m => casarMateriaLog(m, mId));
    assert.ok(matSim, `SimuladosBanca deve localizar disciplina cadastrada sob sigla: ${mId}`);
    assert.ok(matSim.nome.length > 0, `Nome de ${mId} deve ser preenchido`);
  }
});
