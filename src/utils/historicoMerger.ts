import { LogSessao, Materia, StatusAula } from '../types.ts';

const UUID_PREFIX_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}_/i;

export const ALIAS_MATERIA_HISTORICO: Record<string, string> = {
  cex: 'controle_externo',
  dir_const: 'dir_constitucional',
  const: 'dir_constitucional',
  con: 'dir_constitucional',
  dir_adm: 'dir_administrativo',
  adm: 'dir_administrativo',
  aud: 'auditoria_gov',
  afo: 'afo_dir_financeiro',
  cpb: 'contabilidade_publica',
  cge: 'contabilidade_geral',
  ti_dados: 'analise_dados_ti',
  ti: 'analise_dados_ti',
  economia: 'economia_setor_p',
  economia_financas: 'economia_setor_p',
  eco: 'economia_setor_p',
  portugues: 'portugues_redacao',
  por: 'portugues_redacao',
  ingles: 'lingua_inglesa',
  ing: 'lingua_inglesa',
  rlm: 'raciocinio_logico',
  est: 'estatistica',
  dir_civil: 'direito_civil',
  civ: 'direito_civil',
  dir_processual_civil: 'direito_processual_civil',
  dir_proc_civil: 'direito_processual_civil',
  cpc: 'direito_processual_civil',
  dir_penal: 'direito_penal',
  pen: 'direito_penal',
  adm_publica: 'administracao_publica',
  pub: 'administracao_publica'
};

export function resolveCanonicalMateriaId(rawId?: string): string {
  if (!rawId) return '';
  const trimmed = String(rawId).trim();
  const lower = trimmed.toLowerCase();
  return ALIAS_MATERIA_HISTORICO[lower] || ALIAS_MATERIA_HISTORICO[trimmed] || trimmed;
}

export function casarMateriaLog(m: { id: string; sigla?: string } | null | undefined, logMateriaId?: string): boolean {
  if (!logMateriaId || !m) return false;
  const canonLog = resolveCanonicalMateriaId(logMateriaId);
  const canonM = resolveCanonicalMateriaId(m.id) || m.id;
  if (canonLog === canonM || logMateriaId === m.id) return true;
  if (m.sigla && (logMateriaId.trim().toUpperCase() === m.sigla.toUpperCase() || canonLog === m.sigla.toLowerCase())) return true;
  return false;
}

export function extractCleanLogId(rawId: string, userId?: string): string {
  if (!rawId) return '';
  const uid = userId || '';
  if (uid && rawId.startsWith(`${uid}_`)) {
    return rawId.slice(uid.length + 1);
  }
  return rawId.replace(UUID_PREFIX_REGEX, '');
}

export const KNOWN_GHOST_LOG_IDS = new Set<string>([
  'log_1793910525590_0_uxp47',
  'qc_1794051338794_o8hw0',
  'qc_1794241101257_l7zr5', // Q2049102 CEX benchmark automatizado
  'qc_1794248233101_cu285', // Q4444744 teste CEX TCC
  'qc_1794250906014_tgjyj', // Q4444744 teste CEX TCC
  'qc_1794252132078_rihpw', // Q4444744 teste CEX TCC
  'qc_1794252710836_wklvs', // Q4444731 teste CEX Serviços
  'qc_1794252715911_3uzy5', // Q4444730 teste TI Correio Eletrônico
  'qc_1794253379736_z02qm', // Q4444726 teste CEX Temas Pedagógicos
  'qc_1794253384234_h6qzy', // Q4444727 teste CEX Ed. Física
  'qc_1794253388716_4xwn5', // Q4444728 teste CEX Ed. Física
]);

/**
 * Identifica se um log de estudo pertence ao fluxo principal de cronogramas/ciclos do TCU Local.
 * Exclui rigorosamente sessões de Flashcards do SuperFlash TCU e resoluções externas do QConcursos
 * para evitar inflação indevida de horas e assertividade nas métricas do Painel Principal e Aulas do Edital.
 */
export const isLogTcuLocal = (l: any): boolean => {
  if (!l) return false;
  if (l.tipo === 'Flashcards') return false;
  const idStr = String(l.id || '');
  if (idStr.startsWith('qc_') || idStr.startsWith('qconcursos_')) return false;
  const coment = String(l.comentarios || '').toLowerCase();
  if (coment.includes('superflash') || coment.includes('fsrs-5')) return false;
  if (coment.includes('qconcursos')) return false;
  if (l.origem === 'qconcursos' || l.origem === 'superflash') return false;
  return true;
};

export const isLogSuperFlash = (l: any): boolean => {
  if (!l) return false;
  if (l.tipo === 'Flashcards' || l.origem === 'superflash') return true;
  const idStr = String(l.id || '');
  if (idStr.startsWith('superflash_')) return true;
  const coment = String(l.comentarios || '').toLowerCase();
  return coment.includes('superflash') || coment.includes('fsrs-5');
};

export const isLogQConcursos = (l: any): boolean => {
  if (!l) return false;
  if (l.origem === 'qconcursos') return true;
  const idStr = String(l.id || '');
  if (idStr.startsWith('qc_') || idStr.startsWith('qconcursos_')) return true;
  const coment = String(l.comentarios || '').toLowerCase();
  return coment.includes('qconcursos');
};

export function normalizarTextoSimples(texto?: string): string {
  if (!texto) return '';
  return String(texto)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export const QC_DISCIPLINA_ALLOWLIST_NORMALIZADA = new Set<string>([
  'controle externo',
  'tcu',
  'tribunais de contas',
  'analise de dados',
  'analise de dados e ti',
  'analise de informacoes',
  'ti',
  'tecnologia da informacao',
  'informatica',
  'direito administrativo'
]);

export function isGhostQConcursosLog(item: any, uid?: string): boolean {
  if (!item) return false;
  const id = String(item.id || '');
  const cleanId = extractCleanLogId(id, uid);
  if (KNOWN_GHOST_LOG_IDS.has(id) || (cleanId && KNOWN_GHOST_LOG_IDS.has(cleanId))) return true;

  const comentarios = String(item.comentarios || '');
  if (id.startsWith('qc_') && comentarios.includes('Q_HTTP_ONDA5_')) return true;

  const cLower = comentarios.toLowerCase();
  const qCode = String(item.questionId || (comentarios ? (comentarios.match(/\b(Q\d{4,8})\b/i)?.[1] || '') : '') || id || '');

  // Breadcrumbs concatenados e falso POR_15
  if (
    cLower.includes('matemática > direito administrativo > pedagogia') ||
    (cLower.includes('pedagogia') && cLower.includes('noções de informática') && cLower.includes('interpretação de textos')) ||
    (id.startsWith('qc_') && item.materiaId === 'portugues_redacao' && item.aulaId === 'POR_15' && (item.questoesErradas || 0) > 0 && (item.questoesAcertadas || 0) === 0 && cLower.includes('q_'))
  ) {
    return true;
  }

  // Questões de teste / mock / lote SELECON de teste
  if (
    /^Q44447\d{2}$/i.test(qCode) ||
    qCode.includes('2345678') ||
    qCode.includes('2049102') ||
    cLower.includes('q2345678') ||
    cLower.includes('q2049102') ||
    cLower.includes('q44447')
  ) {
    return true;
  }

  // Falsos positivos de disciplinas fora do TCU atribuídas erroneamente a CEX ou TI
  if (item.materiaId === 'controle_externo' || item.materiaId === 'analise_dados_ti') {
    const discNorm = normalizarTextoSimples(item.disciplinaQC);
    if (
      cLower.includes('psicologia') ||
      cLower.includes('pedagogia') ||
      cLower.includes('educação infantil') ||
      cLower.includes('educação física') ||
      cLower.includes('temas educacionais') ||
      cLower.includes('currículo') ||
      cLower.includes('didática') ||
      cLower.includes('planejamento educacional') ||
      cLower.includes('ensino de língua portuguesa') ||
      cLower.includes('trabalho em equipe') ||
      cLower.includes('dinâmicas de grupo') ||
      cLower.includes('behaviorismo') ||
      cLower.includes('psicodiagnóstico') ||
      cLower.includes('psicoterap') ||
      cLower.includes('avaliação psicológica') ||
      cLower.includes('construção do conhecimento') ||
      cLower.includes('avaliação educacional') ||
      (cLower.includes('serviços') && item.banca === 'SELECON') ||
      (cLower.includes('correio eletrônico') && item.banca === 'SELECON') ||
      (discNorm.length > 0 && !QC_DISCIPLINA_ALLOWLIST_NORMALIZADA.has(discNorm))
    ) {
      return true;
    }
  }

  return false;
}

export function filtrarLogsQConcursosValidados(historico: any[]): any[] {
  if (!Array.isArray(historico)) return [];
  return historico.filter(l => Boolean(l) && l.tipo === 'Questões' && isLogQConcursos(l) && !isGhostQConcursosLog(l));
}

/**
 * Helper para mesclar histórico de estudos sem perder sessões locais ou da nuvem.
 * Lida com IDs prefixados por userId, respeita tombstones de exclusão e preserva edições mais recentes.
 */
function stripUndefinedKeys<T extends Record<string, any>>(obj: T): T {
  const cleaned: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) cleaned[k] = v;
  }
  return cleaned as T;
}

export function mergeHistoricoLogs(
  localLogs: LogSessao[],
  cloudLogs: LogSessao[],
  userId?: string,
  deletedLogIds?: Set<string> | string[]
): LogSessao[] {
  const map = new Map<string, LogSessao>();
  const uid = userId || '';
  const rawDeletedList = deletedLogIds instanceof Set
    ? Array.from(deletedLogIds)
    : (Array.isArray(deletedLogIds) ? deletedLogIds : []);

  const deletedSet = new Set<string>();
  for (const dId of rawDeletedList) {
    if (!dId) continue;
    deletedSet.add(dId);
    const clean = extractCleanLogId(dId, uid);
    if (clean) {
      deletedSet.add(clean);
      if (uid) deletedSet.add(`${uid}_${clean}`);
    }
  }

  const isDeleted = (id: string, cleanId: string, item?: LogSessao) => {
    if (KNOWN_GHOST_LOG_IDS.has(id) || KNOWN_GHOST_LOG_IDS.has(cleanId)) return true;
    if (isGhostQConcursosLog(item, uid)) return true;
    if (deletedSet.size === 0) return false;
    return (
      deletedSet.has(id) ||
      deletedSet.has(cleanId) ||
      (uid ? deletedSet.has(`${uid}_${cleanId}`) : false)
    );
  };

  for (const l of localLogs || []) {
    if (!l || !l.id) continue;
    const cleanId = extractCleanLogId(l.id, uid);
    if (isDeleted(l.id, cleanId, l)) continue;
    const canonicalMatId = resolveCanonicalMateriaId(l.materiaId) || l.materiaId;
    map.set(cleanId, { ...l, id: cleanId, materiaId: canonicalMatId });
  }

  for (const c of cloudLogs || []) {
    if (!c || !c.id) continue;
    const cleanId = extractCleanLogId(c.id, uid);
    if (isDeleted(c.id, cleanId, c)) continue;
    const canonicalMatId = resolveCanonicalMateriaId(c.materiaId) || c.materiaId;
    const existing = map.get(cleanId);
    if (existing) {
      const localUpdated = existing.updatedAt ? new Date(existing.updatedAt).getTime() : 0;
      const cloudUpdated = c.updatedAt ? new Date(c.updatedAt).getTime() : 0;
      // Se o registro local possui updatedAt mais recente (ex.: editado via handleEditarLog), preserva o local
      if (localUpdated > cloudUpdated) {
        continue;
      }
      const definedFromC = stripUndefinedKeys(c as Record<string, any>);
      // Se ambos não têm updatedAt mas o local tem campos extras (ex.: topicosQuestoes, paginas, origem QC/SF), preserva sem sobrescrever com undefined
      map.set(cleanId, {
        ...existing,
        ...definedFromC,
        id: cleanId,
        materiaId: canonicalMatId,
        topicosQuestoes: c.topicosQuestoes || existing.topicosQuestoes,
        updatedAt: c.updatedAt || existing.updatedAt
      });
    } else {
      const definedFromC = stripUndefinedKeys(c as Record<string, any>);
      map.set(cleanId, { ...definedFromC, id: cleanId, materiaId: canonicalMatId } as LogSessao);
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => new Date(b.data || 0).getTime() - new Date(a.data || 0).getTime()
  );
}

/**
 * Reconcilia de forma determinística os contadores das aulas de disciplinas cujos logs foram excluídos ou editados.
 * Se uma aula da disciplina afetada ficar com 0 logs no histórico ativo, zera todos os seus contadores órfãos
 * (horasEstudadas, questoesResolvidas, questoesAcertadas, questoesErradas, status e tópicos),
 * impedindo que dados fantasmas (ex.: Direito Processual Civil - CPC) sobrevivam via Math.max(horasAulas, mHorasHist).
 */
export function reconciliarAulasComHistoricoAtivo(
  materias: Materia[],
  historicoAtivo: LogSessao[],
  materiaIdsAfetadas?: Set<string> | string[],
  opcoes?: { preservarStatusManualSemLog?: boolean }
): Materia[] {
  if (!Array.isArray(materias) || materias.length === 0) return materias;

  const afetadasSet = new Set<string>();
  if (materiaIdsAfetadas) {
    const arr = materiaIdsAfetadas instanceof Set ? Array.from(materiaIdsAfetadas) : materiaIdsAfetadas;
    arr.forEach(id => {
      const canon = resolveCanonicalMateriaId(id);
      if (canon) afetadasSet.add(canon);
    });
  }

  return materias.map(m => {
    const canonMatId = resolveCanonicalMateriaId(m.id) || m.id;
    if (afetadasSet.size > 0 && !afetadasSet.has(canonMatId) && !afetadasSet.has(m.sigla?.toLowerCase())) {
      return m;
    }

    // Tríade de Isolamento: o progresso das aulas de edital consome estritamente logs formais do TCU Local
    const logsMateria = (historicoAtivo || [])
      .filter(isLogTcuLocal)
      .filter(
        l => Boolean(l) && (resolveCanonicalMateriaId(l.materiaId) === canonMatId || l.materiaId?.toUpperCase() === m.sigla?.toUpperCase())
      );

    const novasAulas = (m.aulas || []).map(a => {
      const logsAula = logsMateria.filter(l => {
        if (!l.aulaId) return false;
        if (l.aulaId.toUpperCase() === a.id.toUpperCase()) return true;
        const matchNumLog = l.aulaId.match(/(\d+)$/);
        return matchNumLog ? Number(matchNumLog[1]) === a.numero : false;
      });

      if (logsAula.length === 0) {
        if (opcoes?.preservarStatusManualSemLog) {
          // Zera contadores numéricos órfãos sem apagar status/tópicos concluídos manualmente sem log
          const topicosLimpos = a.topicos?.map(t => ({
            ...t,
            questoesResolvidas: undefined,
            questoesAcertadas: undefined,
            questoesErradas: undefined
          }));
          return {
            ...a,
            horasEstudadas: 0,
            questoesResolvidas: 0,
            questoesAcertadas: 0,
            questoesErradas: 0,
            topicos: topicosLimpos
          };
        }

        // Zera completamente qualquer contador órfão desta aula
        const topicosZerados = a.topicos?.map(t => ({
          ...t,
          concluido: false,
          questoesResolvidas: undefined,
          questoesAcertadas: undefined,
          questoesErradas: undefined
        }));
        return {
          ...a,
          horasEstudadas: 0,
          questoesResolvidas: 0,
          questoesAcertadas: 0,
          questoesErradas: 0,
          status: StatusAula.NaoIniciado,
          dataConclusao: undefined,
          progressoPercentual: 0,
          paginasLidas: 0,
          topicos: topicosZerados
        };
      }

      const minutosTotais = logsAula.reduce((acc, l) => acc + Math.max(0, l.duracaoMinutos || 0), 0);
      const horasRecalculadas = Number((minutosTotais / 60).toFixed(2));
      let acertosRecalc = 0;
      let errosRecalc = 0;
      let questoesRecalc = 0;
      let concluiuEmAlgumLog = false;
      let houveLogComTopicoExplicito = false;
      let ultimaDataConcl: string | undefined = a.dataConclusao;

      // Acumula questões por tópico a partir de todos os logs da aula (ACH-F15-02 - Multi-Ciclos)
      const topicosAcumuladosMap = new Map<string, { acertos: number; erros: number; resolvidas: number }>();
      const topicosExplicitosConcluidos = new Set<string>();

      logsAula.forEach(l => {
        const ac = Math.max(0, l.questoesAcertadas || 0);
        const er = Math.max(0, l.questoesErradas || 0);
        const res = Math.max(0, l.questoesResolvidas || 0);
        const qNorm = (ac + er > 0) ? (ac + er) : res;
        const acNorm = Math.min(qNorm, ac);
        const erNorm = Math.max(0, qNorm - acNorm);
        acertosRecalc += acNorm;
        errosRecalc += erNorm;
        questoesRecalc += qNorm;
        if ((l.progressoPercentual || 0) >= 100) {
          concluiuEmAlgumLog = true;
          if (!ultimaDataConcl || l.data > ultimaDataConcl) {
            ultimaDataConcl = l.data;
          }
        }

        // Acúmulo por tópico se o log tiver detalhamento
        if (l.topicosQuestoes && typeof l.topicosQuestoes === 'object') {
          for (const [topicoId, stat] of Object.entries(l.topicosQuestoes)) {
            if (!stat) continue;
            houveLogComTopicoExplicito = true;
            const prev = topicosAcumuladosMap.get(topicoId) || { acertos: 0, erros: 0, resolvidas: 0 };
            const tAc = Math.max(0, Number(stat.acertos) || 0);
            const tEr = Math.max(0, Number(stat.erros) || 0);
            const tRes = (stat as any).resolvidas !== undefined ? Math.max(0, Number((stat as any).resolvidas) || 0) : (tAc + tEr);
            const tResNorm = Math.max(tRes, tAc + tEr);
            prev.acertos += tAc;
            prev.erros += tEr;
            prev.resolvidas += tResNorm;
            topicosAcumuladosMap.set(topicoId, prev);
            if (tResNorm > 0) {
              topicosExplicitosConcluidos.add(topicoId);
            }
          }
        } else if (l.topicoId) {
          houveLogComTopicoExplicito = true;
          const prev = topicosAcumuladosMap.get(l.topicoId) || { acertos: 0, erros: 0, resolvidas: 0 };
          prev.acertos += acNorm;
          prev.erros += erNorm;
          prev.resolvidas += qNorm;
          topicosAcumuladosMap.set(l.topicoId, prev);
          if (qNorm > 0) {
            topicosExplicitosConcluidos.add(l.topicoId);
          }
        } else if (a.topicos && a.topicos.length > 0) {
          // Quando a sessão de estudo foi realizada na aula como um todo (sem rateio prévio),
          // distribui equitativamente as questões e acertos/erros entre os tópicos cadastrados da aula (ACH-F16-TOP)
          const numT = a.topicos.length;
          a.topicos.forEach((top, idx) => {
            const prev = topicosAcumuladosMap.get(top.id) || { acertos: 0, erros: 0, resolvidas: 0 };
            const baseQ = Math.floor(qNorm / numT);
            const remQ = qNorm % numT;
            const qTop = baseQ + (idx < remQ ? 1 : 0);

            const baseA = Math.floor(acNorm / numT);
            const remA = acNorm % numT;
            const aTop = baseA + (idx < remA ? 1 : 0);

            const eTop = Math.max(0, qTop - aTop);
            prev.resolvidas += qTop;
            prev.acertos += aTop;
            prev.erros += eTop;
            topicosAcumuladosMap.set(top.id, prev);
          });
        }
      });

      const novosTopicos = (a.topicos || []).map(t => {
        const acumulado = topicosAcumuladosMap.get(t.id);
        const foiConcluido = Boolean(t.concluido) || topicosExplicitosConcluidos.has(t.id);
        if (acumulado) {
          const totalQ = acumulado.resolvidas;
          const totalA = acumulado.acertos;
          const totalE = acumulado.erros;
          return {
            ...t,
            concluido: foiConcluido,
            questoesResolvidas: totalQ > 0 ? totalQ : t.questoesResolvidas,
            questoesAcertadas: totalA > 0 ? totalA : t.questoesAcertadas,
            questoesErradas: totalE > 0 ? totalE : t.questoesErradas,
          };
        }
        return foiConcluido !== Boolean(t.concluido) ? { ...t, concluido: foiConcluido } : t;
      });

      const todosTopicosConcluidosReconc = novosTopicos.length > 0 && novosTopicos.every(t => Boolean(t.concluido));
      const temTopicosParciaisReconc = novosTopicos.length > 0
        && (
          novosTopicos.some(t => Boolean(t.concluido)) ||
          (houveLogComTopicoExplicito && novosTopicos.some(t => (t.questoesResolvidas || 0) > 0))
        )
        && novosTopicos.some(t => !t.concluido);

      const novoStatus = (concluiuEmAlgumLog || todosTopicosConcluidosReconc || (a.status === StatusAula.Concluido && !temTopicosParciaisReconc))
        ? StatusAula.Concluido
        : (horasRecalculadas > 0 || questoesRecalc > 0
          ? (a.status === StatusAula.NaoIniciado || a.status === StatusAula.Concluido ? StatusAula.LendoPDF : a.status)
          : StatusAula.NaoIniciado);

      const topicosFinais = (novoStatus === StatusAula.Concluido && novosTopicos.length > 0)
        ? novosTopicos.map(t => ({ ...t, concluido: true }))
        : novosTopicos;

      return {
        ...a,
        horasEstudadas: horasRecalculadas,
        questoesResolvidas: questoesRecalc,
        questoesAcertadas: acertosRecalc,
        questoesErradas: errosRecalc,
        topicos: topicosFinais,
        status: novoStatus,
        progressoPercentual: novoStatus === StatusAula.Concluido ? 100 : a.progressoPercentual,
        dataConclusao: novoStatus === StatusAula.Concluido ? (ultimaDataConcl || a.dataConclusao || new Date().toISOString()) : undefined
      };
    });

    return {
      ...m,
      aulas: novasAulas
    };
  });
}
