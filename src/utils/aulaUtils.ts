import { Aula, Materia, StatusAula, TopicoAula, LogSessao } from '../types.ts';
import { getHojeBrasiliaStr } from './dateUtils.ts';

/**
 * Retorna true se a aula está efetivamente concluída (StatusAula.Concluido
 * e sem tópicos parciais pendentes de conclusão).
 */
export function isAulaConcluidaEfetiva(aula: Aula): boolean {
  if (!aula || aula.status !== StatusAula.Concluido) return false;
  const temTopicosParciaisPendentes = Boolean(
    aula.topicos &&
    aula.topicos.length > 0 &&
    aula.topicos.some(t => t.concluido || (t.questoesResolvidas || 0) > 0 || (t.questoesAcertadas || 0) > 0 || (t.questoesErradas || 0) > 0) &&
    aula.topicos.some(t => !t.concluido)
  );
  return !temTopicosParciaisPendentes;
}

/**
 * Alterna o estado de conclusão de um subtópico na aula e recalcula
 * o progresso percentual, transicionando o status e data de conclusão.
 * (ACH-21)
 */
export function alternarTopicoAula(aula: Aula, topicoId: string): Aula {
  if (!aula.topicos || aula.topicos.length === 0) {
    return aula;
  }

  const novosTopicos: TopicoAula[] = aula.topicos.map(t =>
    t.id === topicoId ? { ...t, concluido: !t.concluido } : t
  );

  const totalTopicos = novosTopicos.length;
  const concluidos = novosTopicos.filter(t => t.concluido).length;
  const novoPercentual = totalTopicos > 0 ? Math.round((concluidos / totalTopicos) * 100) : 0;

  let novoStatus = aula.status;
  let dataConclusao = aula.dataConclusao;

  if (novoPercentual === 100) {
    novoStatus = StatusAula.Concluido;
    dataConclusao = dataConclusao || getHojeBrasiliaStr();
  } else if (novoPercentual > 0) {
    if (aula.status === StatusAula.NaoIniciado || aula.status === StatusAula.Concluido) {
      novoStatus = StatusAula.LendoPDF;
    }
    if (novoStatus !== StatusAula.Concluido) {
      dataConclusao = undefined;
    }
  } else if (novoPercentual === 0 && aula.status === StatusAula.Concluido) {
    novoStatus = StatusAula.LendoPDF;
    dataConclusao = undefined;
  }

  return {
    ...aula,
    topicos: novosTopicos,
    progressoPercentual: novoPercentual,
    status: novoStatus,
    dataConclusao
  };
}

export interface ResultadoDeltaEdicaoAula {
  deltaHoras: number;
  deltaQuestoes: number;
  deltaAcertos: number;
  deltaErradas: number;
  aulaAtualizada: Aula;
  logGerado?: Omit<LogSessao, 'id'>;
}

/**
 * Calcula deltas positivos ao editar manualmente uma aula e prepara o log incremental
 * evitando dupla contagem (ACH-12 / ACH-01).
 */
export function calcularDeltaEdicaoAula(
  materiaId: string,
  originalAula: Aula,
  horasNovas: number,
  questoesNovas: number,
  acertosNovos: number,
  statusNovo: StatusAula
): ResultadoDeltaEdicaoAula {
  const dataConclusao = statusNovo === StatusAula.Concluido
    ? (originalAula.dataConclusao || getHojeBrasiliaStr())
    : undefined;

  const origHoras = Math.max(0, originalAula.horasEstudadas || 0);
  const origQ = Math.max(0, originalAula.questoesResolvidas || 0);
  const origAc = Math.min(origQ, Math.max(0, originalAula.questoesAcertadas || 0));

  const safeHorasNovas = Math.max(0, Number(horasNovas) || 0);
  const safeQuestoesNovas = Math.max(0, Number(questoesNovas) || 0);
  const safeAcertosNovos = Math.min(safeQuestoesNovas, Math.max(0, Number(acertosNovos) || 0));

  const deltaHoras = Math.max(0, Number((safeHorasNovas - origHoras).toFixed(2)));
  const deltaQuestoes = Math.max(0, safeQuestoesNovas - origQ);
  const deltaAcertos = Math.min(deltaQuestoes, Math.max(0, safeAcertosNovos - origAc));
  const deltaErradas = Math.max(0, deltaQuestoes - deltaAcertos);

  const aulaAtualizada: Aula = {
    ...originalAula,
    status: statusNovo,
    dataConclusao,
    horasEstudadas: safeHorasNovas,
    questoesResolvidas: safeQuestoesNovas,
    questoesAcertadas: safeAcertosNovos,
    questoesErradas: Math.max(0, safeQuestoesNovas - safeAcertosNovos),
    progressoPercentual: statusNovo === StatusAula.Concluido ? 100 : originalAula.progressoPercentual
  };

  let logGerado: Omit<LogSessao, 'id'> | undefined = undefined;

  if (deltaHoras > 0 || deltaQuestoes > 0) {
    const duracaoMinutos = Math.round(deltaHoras * 60);
    const tipoSessao = deltaQuestoes > 0 ? 'Questões' : 'Teoria (PDF)';

    logGerado = {
      data: new Date().toISOString(),
      materiaId,
      aulaId: originalAula.id,
      duracaoMinutos,
      questoesResolvidas: deltaQuestoes,
      questoesAcertadas: deltaAcertos,
      questoesErradas: deltaErradas,
      tipo: tipoSessao,
      comentarios: `Ajuste manual da aula: ${originalAula.titulo}`
    };
  }

  return {
    deltaHoras,
    deltaQuestoes,
    deltaAcertos,
    deltaErradas,
    aulaAtualizada,
    logGerado
  };
}

/**
 * Mescla as matérias extraídas do edital com as matérias existentes no sistema,
 * preservando histórico de aulas já estudadas e matérias existentes não mencionadas no edital (ACH-22).
 */
export function mesclarEditalComMaterias(
  materiasExistentes: Materia[] = [],
  editalMaterias: any[] = []
): Materia[] {
  const matchedExistingIds = new Set<string>();

  const novasMaterias: Materia[] = editalMaterias.map((em: any, mIdx: number) => {
    const emNome = (em.nome || '').toLowerCase().trim();
    const emSigla = (em.sigla || '').toLowerCase().trim();

    const match = materiasExistentes.find(m =>
      m.id === em.id ||
      (m.sigla && emSigla && m.sigla.toLowerCase() === emSigla) ||
      (m.nome && emNome && (
        m.nome.toLowerCase().trim() === emNome ||
        m.nome.toLowerCase().includes(emNome) ||
        emNome.includes(m.nome.toLowerCase())
      ))
    );

    if (match) {
      matchedExistingIds.add(match.id);
    }

    const aulasMapeadas: Aula[] = (em.aulas || []).map((ea: any, idx: number) => {
      const aulaExistente = match?.aulas?.find(a =>
        a.id === ea.id ||
        a.numero === ea.numero ||
        (a.titulo && ea.titulo && a.titulo.toLowerCase().trim() === ea.titulo.toLowerCase().trim())
      );

      if (aulaExistente) {
        return {
          ...aulaExistente,
          titulo: ea.titulo || aulaExistente.titulo,
          numero: ea.numero ?? aulaExistente.numero,
          topicos: (ea.topicos && ea.topicos.length > 0) ? ea.topicos : (aulaExistente.topicos || [])
        };
      }

      return {
        id: ea.id || `${em.sigla || 'MAT'}_${String(ea.numero ?? idx).padStart(2, '0')}`,
        numero: ea.numero ?? idx,
        titulo: ea.titulo || `Aula ${idx}`,
        status: StatusAula.NaoIniciado,
        horasEstudadas: 0,
        questoesResolvidas: 0,
        questoesAcertadas: 0,
        questoesErradas: 0,
        progressoPercentual: 0,
        topicos: ea.topicos || [],
        tags: ea.tags || []
      };
    });

    // Se a matéria existente possuía mais aulas estudadas que não constam no edital, preserva-as
    const matchedAulaIds = new Set(aulasMapeadas.map(a => a.id));
    const aulasExtrasPreservadas = (match?.aulas || []).filter(a => !matchedAulaIds.has(a.id));
    const todasAulas = [...aulasMapeadas, ...aulasExtrasPreservadas];

    return {
      id: match?.id || em.id || `mat_${Date.now()}_${mIdx}_${Math.random().toString(36).substring(2, 7)}`,
      nome: em.nome || match?.nome || `Matéria ${mIdx + 1}`,
      sigla: em.sigla || match?.sigla || 'DISC',
      cor: em.cor || match?.cor || '#C5A059',
      metaAcertos: em.metaAcertos || match?.metaAcertos || 90,
      aulas: todasAulas
    };
  });

  // Preservar matérias existentes que não foram citadas no edital
  const materiasNaoMencionadas = materiasExistentes.filter(m => !matchedExistingIds.has(m.id));

  return [...novasMaterias, ...materiasNaoMencionadas];
}
