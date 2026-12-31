import { Materia, StatusAula } from '../types';

const MAX_TITULOS_POR_STATUS_EM_ANDAMENTO = 8;

function isAulaConcluidaComGuarda(aula: Materia['aulas'][number]): boolean {
  const temTopicosParciaisPendentes = Boolean(
    aula.topicos &&
    aula.topicos.length > 0 &&
    aula.topicos.some(t => t.concluido) &&
    aula.topicos.some(t => !t.concluido)
  );
  return (aula.status === StatusAula.Concluido || (aula.progressoPercentual ?? 0) >= 100) && !temTopicosParciaisPendentes;
}

function formatarListaTitulos(titulos: string[], limite: number = MAX_TITULOS_POR_STATUS_EM_ANDAMENTO): string {
  if (titulos.length === 0) return 'nenhum';
  if (titulos.length <= limite) return titulos.join('; ');
  const visiveis = titulos.slice(0, limite).join('; ');
  return `${visiveis}; ... (+${titulos.length - limite} tópicos)`;
}

/**
 * Constrói o resumo tópico-a-tópico por matéria do plano de estudos atual
 * para enriquecer o contexto enviado à IA no AnalisadorEditalTab.
 */
export function buildResumoTopicosPlanoEstudos(materias: Materia[] = []): string {
  if (!Array.isArray(materias) || materias.length === 0) {
    return '';
  }

  let totalAulasGlobal = 0;
  let totalAulasConcluidasGlobal = 0;
  let totalTopicosGlobal = 0;
  let totalTopicosConcluidosGlobal = 0;

  const linhasMaterias: string[] = [];

  for (const mat of materias) {
    if (!mat) continue;
    const aulas = Array.isArray(mat.aulas) ? mat.aulas : [];
    const totalAulas = aulas.length;
    let aulasConcluidas = 0;
    let topicosIndexados = 0;
    let topicosConcluidos = 0;

    const detalhesAulasEmAndamento: string[] = [];

    for (const aula of aulas) {
      const concluida = isAulaConcluidaComGuarda(aula);
      if (concluida) {
        aulasConcluidas++;
      }

      const topicos = Array.isArray(aula.topicos) ? aula.topicos : [];
      if (topicos.length > 0) {
        topicosIndexados += topicos.length;
        const concluidosAula = topicos.filter(t => Boolean(t.concluido));
        const pendentesAula = topicos.filter(t => !t.concluido);
        topicosConcluidos += concluidosAula.length;

        const emAndamento =
          !concluida &&
          (aula.status !== StatusAula.NaoIniciado ||
            (aula.progressoPercentual ?? 0) > 0 ||
            concluidosAula.length > 0);

        if (emAndamento) {
          const titulosConcluidos = concluidosAula.map(t => (t.titulo || '').trim()).filter(Boolean);
          const titulosPendentes = pendentesAula.map(t => (t.titulo || '').trim()).filter(Boolean);
          detalhesAulasEmAndamento.push(
            `  • ${aula.titulo} [${aula.status}]: Concluídos (${titulosConcluidos.length}): ${formatarListaTitulos(titulosConcluidos)} | Pendentes (${titulosPendentes.length}): ${formatarListaTitulos(titulosPendentes)}`
          );
        }
      }
    }

    totalAulasGlobal += totalAulas;
    totalAulasConcluidasGlobal += aulasConcluidas;
    totalTopicosGlobal += topicosIndexados;
    totalTopicosConcluidosGlobal += topicosConcluidos;

    const topicosPendentes = Math.max(0, topicosIndexados - topicosConcluidos);
    const resumoMateria = `- ${mat.nome} (${mat.sigla}): ${aulasConcluidas}/${totalAulas} aulas concluídas | ${topicosIndexados} tópicos indexados (${topicosConcluidos} concluídos, ${topicosPendentes} pendentes)`;
    linhasMaterias.push(resumoMateria);
    if (detalhesAulasEmAndamento.length > 0) {
      linhasMaterias.push(...detalhesAulasEmAndamento);
    }
  }

  const totalTopicosPendentesGlobal = Math.max(0, totalTopicosGlobal - totalTopicosConcluidosGlobal);
  const cabecalho = [
    'RESUMO ATUAL DO PLANO DE ESTUDOS DO ALUNO (CRUZAMENTO TÓPICO-A-TÓPICO):',
    `Totais globais: ${materias.length} matérias | ${totalAulasConcluidasGlobal}/${totalAulasGlobal} aulas concluídas | ${totalTopicosGlobal} tópicos indexados (${totalTopicosConcluidosGlobal} concluídos, ${totalTopicosPendentesGlobal} pendentes).`
  ];

  return [...cabecalho, ...linhasMaterias].join('\n');
}
