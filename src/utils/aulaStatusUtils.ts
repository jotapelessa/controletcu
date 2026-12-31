import { StatusAula, TopicoAula } from '../types.ts';

export interface DeterminarStatusAulaParams {
  statusAtual: StatusAula;
  tipoLog?: string;
  questoesLog: number;
  novasQuestResolv: number;
  novasQuestAcertadas: number;
  topicosBase?: TopicoAula[];
  updateExplicitStatus?: StatusAula;
  progressoExplicito?: number;
  paginasLidas?: number;
  paginasTotais?: number;
}

export interface DeterminarStatusAulaResult {
  novoStatus: StatusAula;
  temTopicosNaoConcluidos: boolean;
  todosTopicosConcluidos: boolean;
  temTopicosParciaisPendentes: boolean;
  temProgressoParcialExplicito: boolean;
}

/**
 * Determina o novo status de uma aula ao reconciliar um log de estudo.
 * - Aulas com tópicos: só concluem quando todos os tópicos estão concluídos.
 * - Aulas sem tópicos: impedem auto-conclusão por questões (>=10/15 com >=70%)
 *   quando há progresso parcial explícito inferior a 100% (páginas lidas < totais
 *   ou progressoPercentual < 100) (AUD-04).
 */
export function determinarStatusAulaReconciliada(
  params: DeterminarStatusAulaParams
): DeterminarStatusAulaResult {
  const {
    statusAtual,
    tipoLog,
    questoesLog,
    novasQuestResolv,
    novasQuestAcertadas,
    topicosBase,
    updateExplicitStatus,
    progressoExplicito,
    paginasLidas,
    paginasTotais
  } = params;

  const temTopicosNaoConcluidos = Boolean(
    topicosBase &&
    topicosBase.length > 0 &&
    topicosBase.some(t => !t.concluido)
  );
  const todosTopicosConcluidos = Boolean(
    topicosBase &&
    topicosBase.length > 0 &&
    topicosBase.every(t => t.concluido)
  );
  const temTopicosParciaisPendentes = Boolean(
    topicosBase &&
    topicosBase.length > 0 &&
    topicosBase.some(t => t.concluido || (t.questoesResolvidas || 0) > 0) &&
    topicosBase.some(t => !t.concluido)
  );

  // AUD-04: Progresso parcial explícito (< 100% ou paginaParou < paginasTotais) impede auto-conclusão por questões em aulas sem tópicos
  const temProgressoParcialExplicito = Boolean(
    (paginasTotais !== undefined && paginasTotais > 0 && paginasLidas !== undefined && paginasLidas < paginasTotais) ||
    (progressoExplicito !== undefined && progressoExplicito < 100)
  );

  let novoStatus = statusAtual;
  if (todosTopicosConcluidos) {
    novoStatus = StatusAula.Concluido;
  } else if (temTopicosParciaisPendentes) {
    novoStatus = tipoLog === 'Vídeo'
      ? StatusAula.AssistindoVideo
      : (tipoLog === 'Revisão' || tipoLog === 'Flashcards' ? StatusAula.Revisando : StatusAula.LendoPDF);
  } else if (updateExplicitStatus) {
    novoStatus = updateExplicitStatus;
  } else if (progressoExplicito !== undefined && progressoExplicito >= 100 && !temTopicosNaoConcluidos) {
    novoStatus = StatusAula.Concluido;
  } else if (statusAtual === StatusAula.Concluido) {
    // ACH-07: Aulas já concluídas mantêm o status Concluído mesmo em sessões de revisão ou novas questões
    novoStatus = StatusAula.Concluido;
  } else if (tipoLog === 'Teoria (PDF)') {
    novoStatus = StatusAula.LendoPDF;
  } else if (tipoLog === 'Vídeo') {
    novoStatus = StatusAula.AssistindoVideo;
  } else if (tipoLog === 'Revisão' || tipoLog === 'Flashcards') {
    novoStatus = StatusAula.Revisando;
  } else if (
    tipoLog === 'Questões' &&
    novasQuestResolv >= 10 &&
    !temTopicosNaoConcluidos &&
    !temProgressoParcialExplicito
  ) {
    const taxa = novasQuestResolv > 0 ? (novasQuestAcertadas / novasQuestResolv) : 0;
    if (taxa >= 0.70) {
      novoStatus = StatusAula.Concluido;
    } else {
      novoStatus = StatusAula.LendoPDF;
    }
  } else if (novoStatus === StatusAula.NaoIniciado) {
    novoStatus = StatusAula.LendoPDF;
  }

  if (
    !updateExplicitStatus &&
    !temTopicosNaoConcluidos &&
    !temTopicosParciaisPendentes &&
    !temProgressoParcialExplicito &&
    questoesLog > 0 &&
    novasQuestResolv >= 15 &&
    (novasQuestAcertadas / novasQuestResolv) >= 0.7
  ) {
    novoStatus = StatusAula.Concluido;
  }

  return {
    novoStatus,
    temTopicosNaoConcluidos,
    todosTopicosConcluidos,
    temTopicosParciaisPendentes,
    temProgressoParcialExplicito
  };
}
