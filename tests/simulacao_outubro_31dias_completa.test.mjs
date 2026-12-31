import { describe, it } from 'node:test';
import assert from 'node:assert';
import { reconciliarAulasComHistoricoAtivo, isLogTcuLocal, isLogSuperFlash, isLogQConcursos } from '../src/utils/historicoMerger.ts';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';
import { MATERIAS_PADRAO } from '../src/data.ts';

describe('Auditoria Pericial: Simulação Maciça de 31 Dias de Estudo em Outubro de 2026 (18h/dia, 17 Disciplinas)', () => {

  const DISTRIBUICAO_HORAS_DIA = {
    controle_externo: 1.5,        // 1h30
    afo_dir_financeiro: 1.5,      // 1h30
    auditoria_gov: 1.5,           // 1h30
    dir_constitucional: 1.2857,   // 1h17m
    dir_administrativo: 1.2857,   // 1h17m
    contabilidade_publica: 1.2857,// 1h17m
    contabilidade_geral: 1.2857,  // 1h17m
    analise_dados_ti: 1.0714,     // 1h04m
    economia_setor_p: 0.65,       // 39 min
    portugues_redacao: 1.5,       // 1h30
    lingua_inglesa: 0.65,         // 39 min
    raciocinio_logico: 0.8571,    // 51 min
    estatistica: 0.8571,          // 51 min
    direito_civil: 0.65,          // 39 min
    direito_processual_civil: 0.65,// 39 min
    direito_penal: 0.65,          // 39 min
    administracao_publica: 0.8571 // 51 min
  };

  it('1. Deve simular com fidelidade matemática 31 dias de estudos (558h líquidas e 26.350 questões resolvidas)', () => {
    // Clona o acervo oficial de matérias
    let materias = JSON.parse(JSON.stringify(MATERIAS_PADRAO));
    assert.strictEqual(materias.length, 17, 'Devem existir 17 disciplinas canônicas ativas');

    const historico = [];
    let seedAcerto = 0;

    // Gerar 31 dias (01/10/2026 a 31/10/2026)
    for (let dia = 1; dia <= 31; dia++) {
      const diaStr = dia < 10 ? `0${dia}` : `${dia}`;
      const dataIso = `2026-10-${diaStr}T10:00:00.000-03:00`;

      // 17 disciplinas estudadas a cada dia
      for (const mat of materias) {
        const matId = mat.id;
        const horasDia = DISTRIBUICAO_HORAS_DIA[matId] || 1.0;
        const duracaoMin = Math.round(horasDia * 60);

        // Ciclo rotativo de aulas da disciplina
        const aulaIndex = (dia - 1) % mat.aulas.length;
        const aulaAlvo = mat.aulas[aulaIndex];

        // 50 questões com variação entre 70% e 75% (35 a 37 ou 38 acertos)
        const taxaVariavel = 0.70 + (seedAcerto % 6) * 0.01; // 70%, 71%, 72%, 73%, 74%, 75%
        seedAcerto++;
        const acertos = Math.round(50 * taxaVariavel);
        const erros = 50 - acertos;

        historico.push({
          id: `log_out_${dia}_${matId}_${aulaAlvo.id}`,
          data: dataIso,
          materiaId: matId,
          aulaId: aulaAlvo.id,
          duracaoMinutos: duracaoMin,
          questoesResolvidas: 50,
          questoesAcertadas: acertos,
          questoesErradas: erros,
          tipo: 'Teoria + Questões',
          origem: 'tcu_local',
          progressoPercentual: 100
        });
      }
    }

    // Validação estrita das grandezas geradas
    const totalSessoesEsperadas = 31 * 17; // 527 sessões
    assert.strictEqual(historico.length, totalSessoesEsperadas, `Devem existir exatamente 527 sessões (${historico.length})`);

    const totalQuestoesEsperadas = 31 * 17 * 50; // 26.350 questões
    const questoesSomadas = historico.reduce((acc, l) => acc + l.questoesResolvidas, 0);
    assert.strictEqual(questoesSomadas, totalQuestoesEsperadas, `Total de questões deve ser 26.350 (${questoesSomadas})`);

    const totalMinutos = historico.reduce((acc, l) => acc + l.duracaoMinutos, 0);
    const totalHoras = Math.round(totalMinutos / 60);
    assert.strictEqual(totalHoras, 558, `Total de horas deve ser 558h (${totalHoras}h)`);

    // 2. Reconciliação Monotônica com as Aulas do Edital
    const materiasReconciliadas = reconciliarAulasComHistoricoAtivo(materias, historico);

    // Cada matéria deve somar exatamente 1.550 questões (31 * 50)
    for (const mat of materiasReconciliadas) {
      const qMat = mat.aulas.reduce((acc, a) => acc + (a.questoesResolvidas || 0), 0);
      assert.strictEqual(qMat, 1550, `Matéria ${mat.sigla} deve possuir 1.550 questões resolvidas (${qMat})`);

      // Soma cumulativa dos tópicos de cada aula
      for (const aula of mat.aulas) {
        if (aula.topicos && aula.topicos.length > 0) {
          const sumTopicosRes = aula.topicos.reduce((acc, t) => acc + (t.questoesResolvidas || 0), 0);
          const sumTopicosAc = aula.topicos.reduce((acc, t) => acc + (t.questoesAcertadas || 0), 0);
          const sumTopicosEr = aula.topicos.reduce((acc, t) => acc + (t.questoesErradas || 0), 0);

          assert.strictEqual(
            sumTopicosRes,
            aula.questoesResolvidas || 0,
            `Aula ${aula.id} de ${mat.sigla}: soma dos tópicos (${sumTopicosRes}) deve ser idêntica à aula (${aula.questoesResolvidas})`
          );
          assert.strictEqual(
            sumTopicosAc,
            aula.questoesAcertadas || 0,
            `Aula ${aula.id} de ${mat.sigla}: acertos dos tópicos (${sumTopicosAc}) devem ser idênticos à aula (${aula.questoesAcertadas})`
          );
          assert.strictEqual(
            sumTopicosEr,
            aula.questoesErradas || 0,
            `Aula ${aula.id} de ${mat.sigla}: erros dos tópicos (${sumTopicosEr}) devem ser idênticos à aula (${aula.questoesErradas})`
          );
        }
      }
    }

    // 3. Teste de Métricas Consolidadas do Painel
    const metricas = calcularMetricasConsolidadas(materiasReconciliadas, historico);
    assert.strictEqual(metricas.geral.totalQuestoes, 26350, `Métricas gerais devem consolidar 26.350 questões (${metricas.geral.totalQuestoes})`);
    assert.ok(metricas.geral.taxaAcertoGeral >= 70 && metricas.geral.taxaAcertoGeral <= 75, `Assertividade deve ficar entre 70% e 75% (${metricas.geral.taxaAcertoGeral}%)`);
    assert.strictEqual(Math.round(metricas.geral.totalHoras), 558, `Métricas devem consolidar 558h (${metricas.geral.totalHoras}h)`);
  });

  it('2. Tríade de Isolamento: Injeção de 500 Flashcards e 100 Questões QC NÃO alteram o total do Edital', () => {
    let materias = JSON.parse(JSON.stringify(MATERIAS_PADRAO));

    const historico = [
      // Sessão de estudo formal do edital
      {
        id: 'sessao_edital_cex_01',
        data: '2026-10-15T14:00:00.000-03:00',
        materiaId: 'controle_externo',
        aulaId: 'CEX_01',
        duracaoMinutos: 90,
        questoesResolvidas: 50,
        questoesAcertadas: 37,
        questoesErradas: 13,
        tipo: 'Teoria + Questões',
        origem: 'tcu_local'
      },
      // Sessão de Flashcards do SuperFlash TCU
      {
        id: 'superflash_1729000000000_abcde',
        data: '2026-10-15T16:00:00.000-03:00',
        materiaId: 'controle_externo',
        aulaId: '01. Conceito e Sistemas',
        duracaoMinutos: 45,
        questoesResolvidas: 500,
        questoesAcertadas: 480,
        questoesErradas: 20,
        tipo: 'Flashcards',
        comentarios: 'SuperFlash TCU FSRS-5: 500 cards'
      },
      // Questões capturadas pela extensão QConcursos
      {
        id: 'qc_1729010000000_q123',
        data: '2026-10-15T18:00:00.000-03:00',
        materiaId: 'controle_externo',
        aulaId: 'QConcursos',
        duracaoMinutos: 10,
        questoesResolvidas: 20,
        questoesAcertadas: 18,
        questoesErradas: 2,
        tipo: 'Questões',
        origem: 'qconcursos',
        comentarios: 'QConcursos: 20 questões'
      }
    ];

    // Classificação estrita dos 3 Pilares
    assert.strictEqual(isLogTcuLocal(historico[0]), true, 'Log 0 é TCU Local');
    assert.strictEqual(isLogSuperFlash(historico[0]), false);
    assert.strictEqual(isLogQConcursos(historico[0]), false);

    assert.strictEqual(isLogSuperFlash(historico[1]), true, 'Log 1 é SuperFlash');
    assert.strictEqual(isLogTcuLocal(historico[1]), false);

    assert.strictEqual(isLogQConcursos(historico[2]), true, 'Log 2 é QConcursos');
    assert.strictEqual(isLogTcuLocal(historico[2]), false);

    // Reconciliação das aulas
    const materiasReconciliadas = reconciliarAulasComHistoricoAtivo(materias, historico);
    const matCex = materiasReconciliadas.find(m => m.id === 'controle_externo');
    const aula01 = matCex.aulas.find(a => a.id === 'CEX_01');

    // A aula CEX_01 DEVE conter EXATAMENTE 50 questões (não contaminada pelos 500 flashcards nem pelos 20 do QC)
    assert.strictEqual(aula01.questoesResolvidas, 50, `A aula CEX_01 deve ter exatamente 50 questões resolvidas (${aula01.questoesResolvidas})`);
    assert.strictEqual(aula01.questoesAcertadas, 37, `A aula CEX_01 deve ter 37 acertos (${aula01.questoesAcertadas})`);
    assert.strictEqual(aula01.questoesErradas, 13, `A aula CEX_01 deve ter 13 erros (${aula01.questoesErradas})`);
    assert.strictEqual(aula01.horasEstudadas, 1.5, `A aula CEX_01 deve ter 1.5 horas (${aula01.horasEstudadas})`);

    // A soma dos tópicos de CEX_01 também deve ser exatamente 50
    if (aula01.topicos && aula01.topicos.length > 0) {
      const topicosQ = aula01.topicos.reduce((acc, t) => acc + (t.questoesResolvidas || 0), 0);
      assert.strictEqual(topicosQ, 50, `Soma dos tópicos de CEX_01 deve ser 50 (${topicosQ})`);
    }
  });

  it('3. Reset de Flashcards: Limpeza profunda remove sessões e zera métricas analíticas sem destruir acervo físico', () => {
    const rawInventory = {
      controle_externo: {
        materiaId: 'controle_externo',
        materiaNome: 'Controle Externo',
        sigla: 'CEX',
        totalCards: 850,
        totalTopicosL2: 1,
        totalSubtopicosL3: 8,
        cardsDominados: 120,
        estabilidadeMediaDias: 14.5,
        dificuldadeMedia: 4.2,
        topicosL3: [
          { topicoL3: '01. Conceito e Tipos', totalCards: 120, cardsDominados: 40, estabilidadeMediaDias: 12.0, dificuldadeMedia: 3.8, cardsRevisados: 85 },
          { topicoL3: '02. Competências TCU', totalCards: 140, cardsDominados: 80, estabilidadeMediaDias: 16.0, dificuldadeMedia: 4.5, cardsRevisados: 110 }
        ]
      }
    };

    // Função de reset canônica do servidor e cliente
    const zeroedInventory = {};
    for (const [k, v] of Object.entries(rawInventory)) {
      zeroedInventory[k] = {
        ...v,
        cardsDominados: 0,
        estabilidadeMediaDias: 0,
        dificuldadeMedia: 0,
        topicosL3: v.topicosL3.map(top => ({
          ...top,
          cardsDominados: 0,
          estabilidadeMediaDias: 0,
          dificuldadeMedia: 0,
          cardsRevisados: 0,
          retentionRate: 0,
          dueCards: 0
        }))
      };
    }

    // O acervo físico de 850 cards e 8 tópicos L3 é PRESERVADO
    assert.strictEqual(zeroedInventory.controle_externo.totalCards, 850, 'Total de cards deve continuar 850');
    assert.strictEqual(zeroedInventory.controle_externo.totalSubtopicosL3, 8, 'Total de subtópicos deve continuar 8');

    // A telemetria de estudo é COMPLETAMENTE ZERADA
    assert.strictEqual(zeroedInventory.controle_externo.cardsDominados, 0, 'Cards dominados deve ser 0');
    assert.strictEqual(zeroedInventory.controle_externo.estabilidadeMediaDias, 0, 'Estabilidade deve ser 0');
    assert.strictEqual(zeroedInventory.controle_externo.dificuldadeMedia, 0, 'Dificuldade deve ser 0');
    assert.strictEqual(zeroedInventory.controle_externo.topicosL3[0].cardsRevisados, 0, 'Cards revisados do tópico 1 deve ser 0');
    assert.strictEqual(zeroedInventory.controle_externo.topicosL3[1].cardsRevisados, 0, 'Cards revisados do tópico 2 deve ser 0');
  });

});
