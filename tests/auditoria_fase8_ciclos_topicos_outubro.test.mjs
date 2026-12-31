/**
 * AUDITORIA GERAL DE DADOS — FASE 8 (SIMULAÇÃO DE 31 DIAS DE OUTUBRO/2026 + CICLOS + TÓPICOS)
 * Verifica:
 * 1. Simulação determinística de 31 dias de Outubro/2026 (527 sessões, 126h/sem = 18h/dia = 558,00h,
 *    26.350 questões, 18.973 acertos, 7.377 erros, 72% de assertividade, inclusive com aliases curtos).
 * 2. Requisito Especial 1 (ACH-F8-04): Progresso de Tópicos na Disciplina ao lado do Progresso de Aulas
 *    em `obterLinhaDoTempoAulas` e na UI de Ciclos (`Progresso de Tópicos na Disciplina`).
 * 3. Requisito Especial 2 (ACH-F8-01 & ACH-F8-02): Retenção estrita na mesma aula enquanto houver
 *    tópicos pendentes (Cenário real da Aula 04 de Direito Constitucional com 20 tópicos:
 *    Dia 1 conclui 9 tópicos e 45 questões -> Dia 2 retém obrigatoriamente na Aula 04 para os 11 restantes).
 * 4. Requisito Especial 3 e 3.1 (ACH-F8-03): Substituição das 50 bolinhas por registradoras individuais
 *    `[+ Certas]` e `[+ Erradas]` com input numérico editável por tópico, somando automaticamente para a aula.
 * 5. Preservação e reconciliação de questões por tópico no Sync/SSE (ACH-F8-05), no Visualizador/IA (ACH-F8-06)
 *    e na Edição/Exclusão de Histórico (ACH-F8-07).
 * 6. Benchmark Obrigatório das 3 Sessões (2,75h, 33 Q, 28 A, 5 E, 84,8%).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';
import { MATERIAS_PADRAO, obterLinhaDoTempoAulas } from '../src/data.ts';
import { StatusAula } from '../src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const REPARTICAO_DIARIA_SIGLA = {
  CEX: 90,
  AFO: 90,
  AUD: 90,
  CON: 77,
  ADM: 77,
  CPB: 77,
  CGE: 77,
  TI:  64,
  ECO: 39,
  POR: 90,
  ING: 39,
  RLM: 51,
  EST: 51,
  CIV: 39,
  CPC: 39,
  PEN: 39,
  PUB: 51,
};

const ALIAS_POR_SIGLA = {
  CEX: 'cex',
  AFO: 'afo',
  AUD: 'aud',
  CON: 'con',
  ADM: 'adm',
  CPB: 'cpb',
  CGE: 'cge',
  TI:  'ti',
  ECO: 'eco',
  POR: 'por',
  ING: 'ing',
  RLM: 'rlm',
  EST: 'est',
  CIV: 'dir_civil',
  CPC: 'dir_proc_civil',
  PEN: 'dir_penal',
  PUB: 'adm_publica',
};

const ACERTOS_ROTACAO = [35, 36, 37]; // 70%, 72%, 74% de 50 questões (média exata 72%)

test('1. Simulação 31 Dias de Outubro/2026 (18h/dia, 17 disciplinas, 850 Q/dia, aliases curtos e IDs canônicos)', () => {
  const materiasSim = JSON.parse(JSON.stringify(MATERIAS_PADRAO));
  const historico = [];

  for (let dia = 1; dia <= 31; dia++) {
    const dataStr = `2026-10-${String(dia).padStart(2, '0')}`;
    materiasSim.forEach((matObj, idx) => {
      const numAulas = matObj.aulas.length;
      const aulaIdx = (dia - 1) % numAulas;
      const aula = matObj.aulas[aulaIdx];

      const acertos = ACERTOS_ROTACAO[(dia + idx) % ACERTOS_ROTACAO.length];
      const erros = 50 - acertos;
      const minDia = REPARTICAO_DIARIA_SIGLA[matObj.sigla];

      // Usa alternadamente ID canônico e alias curto para provar ACH-F8-08
      const materiaIdLog = dia % 2 === 0 ? ALIAS_POR_SIGLA[matObj.sigla] : matObj.id;

      historico.push({
        id: `oct26_f8_d${dia}_${matObj.sigla}`,
        data: `${dataStr}T10:00:00.000Z`,
        materiaId: materiaIdLog,
        aulaId: aula.id,
        duracaoMinutos: minDia,
        questoesResolvidas: 50,
        questoesAcertadas: acertos,
        questoesErradas: erros,
        ciclo: dia,
        concluido: true,
      });
    });
  }

  assert.equal(historico.length, 527, 'Deve conter exatamente 527 sessões (31 dias x 17 matérias)');

  const metricas = calcularMetricasConsolidadas(
    materiasSim,
    historico,
    { hojeReferenciaStr: '2026-10-31', simulados: [], redacoes: [] }
  );

  assert.equal(metricas.geral.totalHoras, 558, 'Total de horas deve ser exatamente 558,00h');
  assert.equal(metricas.geral.totalQuestoes, 26350, 'Total de questões deve ser 26.350');
  assert.equal(metricas.geral.totalAcertos, 18973, 'Total de acertos deve ser 18.973');
  assert.equal(metricas.geral.totalErros, 7377, 'Total de erros deve ser 7.377');
  assert.equal(metricas.geral.taxaAcertoGeral, 72, 'Taxa de acerto geral deve ser 72%');

  // Todas as 17 matérias devem ter exatamente 31 sessões e 1.550 questões (sem perda por alias)
  for (const matObj of materiasSim) {
    const mp = metricas.porMateria.find(x => x.id === matObj.id);
    assert.ok(mp, `Matéria ${matObj.id} encontrada no SSOT`);
    assert.equal(mp.questoes, 1550, `${matObj.sigla} deve contabilizar 1.550 questões mesmo com alias curto`);
  }
});

test('2. Requisito Especial 1 & 2 (ACH-F8-01, ACH-F8-02, ACH-F8-04): Aula 04 com 20 tópicos (9 concluídos no Dia 1 -> retenção obrigatória na Aula 04 para os 11 restantes no Dia 2)', () => {
  const matCon = JSON.parse(JSON.stringify(MATERIAS_PADRAO.find(m => m.sigla === 'CON')));

  // Aulas 00 a 03 totalmente concluídas (todos os tópicos concluídos)
  for (let i = 0; i < 4; i++) {
    matCon.aulas[i].status = StatusAula.Concluido;
    matCon.aulas[i].progresso = 100;
    if (Array.isArray(matCon.aulas[i].topicos)) {
      matCon.aulas[i].topicos = matCon.aulas[i].topicos.map(t => ({ ...t, concluido: true }));
    }
  }

  // Aula 04 configurada com exatamente 20 tópicos: 9 concluídos no Dia 1 e 11 pendentes para o Dia 2
  const aula04 = matCon.aulas[4];
  aula04.topicos = Array.from({ length: 20 }, (_, idx) => ({
    id: `CON_04_T${idx + 1}`,
    numero: `4.${idx + 1}`,
    titulo: `Subtópico Constitucional ${idx + 1}`,
    concluido: idx < 9, // 9 concluídos, 11 pendentes
    questoesResolvidas: idx < 9 ? 5 : 0,
    questoesAcertadas: idx < 9 ? 4 : 0,
    questoesErradas: idx < 9 ? 1 : 0,
  }));
  // Mesmo com 45 questões resolvidas no Dia 1 (> 15), a aula tem tópicos pendentes
  aula04.questoesResolvidas = 45;
  aula04.questoesAcertadas = 36;
  aula04.questoesErradas = 9;
  aula04.tempoEstudadoMinutos = 77;
  // Ainda que algum estado antigo tivesse marcado Concluido indevidamente, o motor deve reter:
  aula04.status = StatusAula.Concluido;

  const historicoCon = [
    {
      id: 'log_con_04_dia1',
      data: '2026-10-05T14:00:00.000Z',
      materiaId: matCon.id,
      aulaId: aula04.id,
      duracaoMinutos: 77,
      questoesResolvidas: 45,
      questoesAcertadas: 36,
      questoesErradas: 9,
      concluido: false,
    },
  ];

  const tlDia2 = obterLinhaDoTempoAulas(matCon, historicoCon);

  // Verificação do Requisito 1: Progresso de Tópicos na Disciplina e na Aula
  assert.ok(tlDia2.totalTopicos > 0, 'Deve calcular totalTopicos da disciplina');
  assert.ok(tlDia2.topicosConcluidos > 0, 'Deve calcular topicosConcluidos da disciplina');
  assert.equal(tlDia2.topicosRestantes, tlDia2.totalTopicos - tlDia2.topicosConcluidos, 'topicosRestantes consistente');

  const resumoAula04 = tlDia2.aulaAtualResumo;
  assert.ok(resumoAula04, 'Deve retornar aulaAtualResumo para a Aula 04');
  assert.equal(resumoAula04.totalTopicosAula, 20, 'Aula 04 tem 20 tópicos');
  assert.equal(resumoAula04.topicosConcluidosAula, 9, 'Aula 04 tem 9 tópicos concluídos');
  assert.equal(resumoAula04.topicosRestantesAula, 11, 'Aula 04 tem 11 tópicos restantes');
  assert.equal(resumoAula04.percentualTopicosAula, 45, 'Progresso de tópicos da Aula 04 é 45%');
  assert.equal(resumoAula04.concluida, false, 'Aula 04 NÃO pode ser dada como concluída enquanto faltarem 11 tópicos');

  // Verificação do Requisito 2: Retenção estrita na Aula 04 no Dia 2
  assert.ok(tlDia2.aulaAtual, 'Deve existir aulaAtual no Dia 2');
  assert.equal(
    tlDia2.aulaAtual.id,
    aula04.id,
    `No Dia 2, aulaAtual DEVE continuar sendo ${aula04.id} (Aula 04) até concluir os 11 tópicos restantes`
  );

  // Verifica também no motor SSOT calcularMetricasConsolidadas que a Aula 04 não conta como concluída
  const metricasParciais = calcularMetricasConsolidadas([matCon], historicoCon, { hojeReferenciaStr: '2026-10-05', simulados: [], redacoes: [] });
  assert.equal(metricasParciais.porMateria[0].aulasConcluidas, 4, 'Apenas as Aulas 00 a 03 estão concluídas (4 aulas)');

  // Agora no Dia 2 o aluno estuda e conclui os 11 tópicos restantes (20/20 concluídos)
  aula04.topicos = aula04.topicos.map(t => ({ ...t, concluido: true }));
  const tlPosDia2 = obterLinhaDoTempoAulas(matCon, historicoCon);
  const resumoAula04Pos = tlPosDia2.aulasEstudadas.find(a => a.aula.id === aula04.id);
  assert.equal(resumoAula04Pos.topicosConcluidosAula, 20, 'Todos os 20 tópicos concluídos');
  assert.equal(resumoAula04Pos.topicosRestantesAula, 0, 'Zero tópicos restantes');
  assert.equal(resumoAula04Pos.concluida, true, 'Aula 04 agora está 100% concluída');
  assert.equal(tlPosDia2.aulaAtual.id, matCon.aulas[5].id, 'Após concluir 20/20 tópicos da Aula 04, avança para a Aula 05');
});

test('3. Requisito Especial 3 e 3.1 (ACH-F8-03): Registradoras Individuais [+ Certas] e [+ Erradas] com Input Editável por Tópico e Soma Automática para a Aula', () => {
  const cicloCode = fs.readFileSync(path.join(ROOT, 'src/components/CicloEstudoSeccao.tsx'), 'utf-8');
  const appCode = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf-8');
  const topicosVisCode = fs.readFileSync(path.join(ROOT, 'src/components/TopicosAulaVisualizador.tsx'), 'utf-8');
  const iaCode = fs.readFileSync(path.join(ROOT, 'src/components/IADiagnostico.tsx'), 'utf-8');
  const iaPromptUtilsCode = fs.readFileSync(path.join(ROOT, 'src/utils/iaPromptUtils.ts'), 'utf-8');
  const serverCode = fs.readFileSync(path.join(ROOT, 'server.ts'), 'utf-8');

  // Verifica que a registradora por tópico substituiu a grade de 50 bolinhas nos 2 modos (inline e modal)
  assert.ok(
    cicloCode.includes('renderRegistradoraQuestoesPorTopico(false)') &&
    cicloCode.includes('renderRegistradoraQuestoesPorTopico(true)'),
    'CicloEstudoSeccao.tsx deve renderizar renderRegistradoraQuestoesPorTopico no painel inline e no modal tela cheia'
  );
  assert.ok(
    cicloCode.includes('handleAtualizarTopicoGabarito') &&
    (cicloCode.includes('+ Certas') || cicloCode.includes('Registradora de CERTAS')) &&
    (cicloCode.includes('+ Erradas') || cicloCode.includes('Registradora de ERRADAS')) &&
    cicloCode.includes('registradora-topicos-inline'),
    'Deve conter os botões de certas e erradas e handler handleAtualizarTopicoGabarito por tópico'
  );
  assert.ok(
    cicloCode.includes('Progresso de Tópicos na Disciplina'),
    'CicloEstudoSeccao.tsx deve exibir Progresso de Tópicos na Disciplina ao lado do progresso de aulas'
  );

  // Verifica que App.tsx acumula topicosQuestoes na aula e bloqueia conclusão automática se houver tópico pendente
  assert.ok(
    appCode.includes('temTopicosNaoConcluidos') &&
    appCode.includes('log.topicosQuestoes'),
    'App.tsx deve acumular log.topicosQuestoes nos tópicos da aula e bloquear auto-conclusão quando temTopicosNaoConcluidos'
  );

  // Verifica TopicosAulaVisualizador, IADiagnostico e server.ts
  assert.ok(
    topicosVisCode.includes('questoesAcertadas') && topicosVisCode.includes('questoesErradas'),
    'TopicosAulaVisualizador.tsx deve exibir o placar de questões resolvidas/certas/erradas por tópico'
  );
  assert.ok(
    (iaCode.includes('Tópicos Críticos:') || ((iaCode.includes('buildCoachPrompt(') || (iaCode.includes('buildCoachContextFields') && iaCode.includes('materiasResumo'))) && iaPromptUtilsCode.includes('Tópicos Críticos:'))),
    'IADiagnostico.tsx deve enviar progresso de tópicos e Tópicos Críticos ao IA Tutor Coach (via buildCoachPrompt/buildCoachContextFields)'
  );
  assert.ok(
    serverCode.includes('mergedTopicos') && serverCode.includes('questoesAcertadas'),
    'server.ts deve preservar o progresso e contadores de questões por tópico no mergeAulasPreservandoTopicos'
  );
});

test('4. Benchmark Obrigatório das 3 Sessões (Controle Externo, Direito Administrativo e Português)', () => {
  const materiasBench = JSON.parse(JSON.stringify(MATERIAS_PADRAO));
  const historicoBench = [
    {
      id: 'bench_1',
      data: '2026-10-10T10:00:00.000Z',
      materiaId: 'controle_externo',
      aulaId: 'CEX_00',
      duracaoMinutos: 90,
      questoesResolvidas: 25,
      questoesAcertadas: 22,
      questoesErradas: 3,
      concluido: true,
    },
    {
      id: 'bench_2',
      data: '2026-10-10T12:00:00.000Z',
      materiaId: 'dir_administrativo',
      aulaId: 'ADM_00',
      duracaoMinutos: 45,
      questoesResolvidas: 8,
      questoesAcertadas: 6,
      questoesErradas: 2,
      concluido: false,
    },
    {
      id: 'bench_3',
      data: '2026-10-10T14:00:00.000Z',
      materiaId: 'portugues_redacao',
      aulaId: 'POR_00',
      duracaoMinutos: 30,
      questoesResolvidas: 0,
      questoesAcertadas: 0,
      questoesErradas: 0,
      concluido: false,
    },
  ];

  const m = calcularMetricasConsolidadas(materiasBench, historicoBench, { hojeReferenciaStr: '2026-10-10', simulados: [], redacoes: [] });
  assert.equal(m.geral.totalHoras, 2.75, 'Tempo total = 2,75h (165 min)');
  assert.equal(m.geral.totalQuestoes, 33, 'Questões resolvidas = 33');
  assert.equal(m.geral.totalAcertos, 28, 'Acertos = 28');
  assert.equal(m.geral.totalErros, 5, 'Erros = 5');
  assert.equal(((m.geral.totalAcertos / m.geral.totalQuestoes) * 100).toFixed(1), '84.8', 'Assertividade exata = 84,8%');
});
