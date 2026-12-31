/**
 * Utilitários para Geração de Prompts do IA Tutor Coach e Parser Estruturado Tolerante.
 * Implementa telemetria dos últimos 14 dias, cálculo de inércias, mix teoria/questões,
 * diretriz anti-alucinação estrita e parser resiliente a variações de markdown do LLM.
 */

import { getHojeBrasiliaStr, formatarDataBrasilia, calcularDiferencaDiasBrasilia } from './dateUtils.ts';
import { casarMateriaLog, isLogTcuLocal, filtrarLogsQConcursosValidados } from './historicoMerger.ts';
import { analisarQConcursosPorEdital } from './qconcursosSyllabusAnalytics.ts';
import { isMateriaP1, avaliarCorteTCU } from './metricasConsolidadas.ts';
import { formatarNotaDiscursiva } from './redacaoService.ts';
import { obterMetaSemanalHoras } from './cronogramaUtils.ts';

export const MODELOS_GEMINI_FALLBACK = [
  'gemini-2.5-flash',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite'
] as const;

export interface ResumoTendencias14Dias {
  semanaRecente: { horas: number; questoes: number; acertos: number; taxaAcerto: number };
  semanaAnterior: { horas: number; questoes: number; acertos: number; taxaAcerto: number };
  deltaTaxaAcerto: number;
  materiasEmInercia: string[];
  textoTendencia: string;
  alertasInercia: string[];
  mixTeoriaQuestoes: string;
  promptSecaoTendencias: string;
}

/**
 * Analisa a janela dos últimos 14 dias de estudos:
 * - Tendência comparativa de assertividade (Semana 1 vs Semana 2)
 * - Alertas de inércia (> 10 dias sem contato com a disciplina)
 * - Proporção de tempo gasto: Teoria vs Questões vs Revisões
 */
export function gerarResumoTendencias14Dias(
  materias: any[] = [],
  historico: any[] = [],
  hojeRefStr?: string
): ResumoTendencias14Dias {
  const hojeStr = hojeRefStr || getHojeBrasiliaStr();
  const historicoLocal = (historico || []).filter(isLogTcuLocal);

  let horasSem1 = 0;
  let questoesSem1 = 0;
  let acertosSem1 = 0;

  let horasSem2 = 0;
  let questoesSem2 = 0;
  let acertosSem2 = 0;

  let minutosTeoria = 0;
  let minutosQuestoes = 0;
  let minutosRevisao = 0;

  historicoLocal.forEach(log => {
    if (!log || !log.data) return;
    const diffDias = calcularDiferencaDiasBrasilia(log.data, hojeStr);
    const duracao = log.duracaoMinutos || (log as any).tempoEstudoMinutos || 0;
    const qResolv = log.questoesResolvidas || (log as any).questoes || 0;
    const qAcert = log.questoesAcertadas || (log as any).acertos || 0;

    // Janela de 14 dias civis exatos (0..13) para o Mix (ACH-F5-02)
    if (diffDias >= 0 && diffDias < 14) {
      if (log.tipo === 'Teoria (PDF)' || log.tipo === 'Vídeo') {
        minutosTeoria += duracao;
      } else if (log.tipo === 'Questões') {
        minutosQuestoes += duracao;
      } else {
        minutosRevisao += duracao;
      }
    }

    // Semana mais recente: 0 a 6 (7 dias civis exatos)
    if (diffDias >= 0 && diffDias < 7) {
      horasSem1 += duracao / 60;
      questoesSem1 += qResolv;
      acertosSem1 += qAcert;
    }
    // Semana anterior: 7 a 13 (7 dias civis exatos)
    else if (diffDias >= 7 && diffDias < 14) {
      horasSem2 += duracao / 60;
      questoesSem2 += qResolv;
      acertosSem2 += qAcert;
    }
  });

  const taxaSem1 = questoesSem1 > 0 ? Math.round((acertosSem1 / questoesSem1) * 100) : 0;
  const taxaSem2 = questoesSem2 > 0 ? Math.round((acertosSem2 / questoesSem2) * 100) : 0;
  const deltaTaxaAcerto = taxaSem1 - taxaSem2;

  let textoTendencia = '';
  if (questoesSem1 > 0 && questoesSem2 > 0) {
    if (taxaSem1 > taxaSem2) {
      textoTendencia = `Evolução positiva: assertividade subiu de ${taxaSem2}% para ${taxaSem1}% (+${deltaTaxaAcerto}% na última semana).`;
    } else if (taxaSem1 < taxaSem2) {
      textoTendencia = `Alerta de oscilação: assertividade recuou de ${taxaSem2}% para ${taxaSem1}% (${deltaTaxaAcerto}% na última semana).`;
    } else {
      textoTendencia = `Estabilidade: assertividade constante em ${taxaSem1}% nas últimas duas semanas.`;
    }
  } else if (questoesSem1 > 0) {
    textoTendencia = `Assertividade de ${taxaSem1}% na semana recente (${questoesSem1} questões). Sem dados na semana anterior para comparação.`;
  } else if (questoesSem2 > 0) {
    textoTendencia = `Sem questões resolvidas na semana recente (assertividade anterior: ${taxaSem2}%).`;
  } else {
    textoTendencia = 'Nenhuma questão resolvida nos últimos 14 dias.';
  }

  // Alertas de Inércia (> 10 dias sem estudo)
  const alertasInercia: string[] = [];
  const materiasEmInercia: string[] = [];
  (materias || []).forEach(m => {
    const nomeMateria = m.sigla || m.nome || 'Disciplina';
    const logsMat = historicoLocal.filter(h => casarMateriaLog(m, h.materiaId));
    if (logsMat.length === 0) {
      alertasInercia.push(`⚠️ ${nomeMateria}: Sem histórico de estudos registrado (inércia total).`);
      materiasEmInercia.push(m.sigla || m.nome);
    } else {
      const datas = logsMat.map(l => l.data).filter(Boolean);
      datas.sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
      const maisRecente = datas[0];
      const diff = calcularDiferencaDiasBrasilia(maisRecente, hojeStr);
      if (diff > 10) {
        alertasInercia.push(`⚠️ ${nomeMateria}: ${diff} dias sem estudo (inércia > 10 dias).`);
        materiasEmInercia.push(m.sigla || m.nome);
      }
    }
  });

  // Mix de estudos
  const minutosTotais = minutosTeoria + minutosQuestoes + minutosRevisao;
  let mixTeoriaQuestoes = 'Sem estudo nos últimos 14 dias.';
  if (minutosTotais > 0) {
    const pctTeoria = Math.round((minutosTeoria / minutosTotais) * 100);
    const pctQuestoes = Math.round((minutosQuestoes / minutosTotais) * 100);
    const pctRevisao = Math.max(0, 100 - pctTeoria - pctQuestoes);
    mixTeoriaQuestoes = `${pctTeoria}% Teoria/Vídeo | ${pctQuestoes}% Questões | ${pctRevisao}% Revisões/Discursivas`;
  }

  const promptSecaoTendencias = `- **Evolução de Assertividade (Semana 1 vs Semana 2)**: ${textoTendencia}
- **Mix de Estudo (14 dias)**: ${mixTeoriaQuestoes}
- **Alertas de Inércia (> 10 dias sem estudo)**:
${alertasInercia.length > 0 ? alertasInercia.slice(0, 6).join('\n') : '✅ Nenhuma disciplina em inércia superior a 10 dias.'}`;

  return {
    semanaRecente: {
      horas: Number(horasSem1.toFixed(2)),
      questoes: questoesSem1,
      acertos: acertosSem1,
      taxaAcerto: taxaSem1
    },
    semanaAnterior: {
      horas: Number(horasSem2.toFixed(2)),
      questoes: questoesSem2,
      acertos: acertosSem2,
      taxaAcerto: taxaSem2
    },
    deltaTaxaAcerto,
    materiasEmInercia,
    textoTendencia,
    alertasInercia,
    mixTeoriaQuestoes,
    promptSecaoTendencias
  };
}

export const DIRETRIZ_ANTI_ALUCINACAO = `### DIRETRIZES DE ANTI-ALUCINAÇÃO E INTEGRIDADE ESTATÍSTICA:
PROIBIÇÃO ABSOLUTA DE ALUCINAÇÃO.
1. Baseie-se ESTRITAMENTE nos dados numéricos fornecidos nas seções acima.
2. É ESTRITAMENTE PROIBIDO inventar métricas, assertividades ou simulados não presentes no relatório.
3. Se uma matéria possui 0 questões resolvidas, reporte-a explicitamente como "sem questões" ou "não iniciada" — JAMAIS invente assertividade para ela.
4. Respeite as metas TCU Target (90% ou 95%) e compare a assertividade real com essas balizas oficiais.`;

export interface DiagnosticoEstruturado {
  geral: string;
  alerta: string;
  recomendacoes: string;
  passos: string[];
}

/**
 * Parser resiliente para extrair as 4 seções do diagnóstico gerado pela IA.
 * Tolerante a variações de sintaxe:
 * - Tags exatas: [DIAGNOSTICO_GERAL], [ALERTA_FRAQUEZA], [RECOMENDACOES], [PASSOS]
 * - Formatações em negrito ou títulos: ## [DIAGNOSTICO_GERAL], **[ALERTA_FRAQUEZA]**, ### Recomendações
 * - Checklists em markdown: - [ ], * [ ], 1., 2., -, *
 */
export function parseDiagnosticoEstruturado(text: string | null): DiagnosticoEstruturado | null {
  if (!text) return null;

  const padraoGeral = /(?:\[DIAGNOSTICO_GERAL\]|#{1,3}\s*\[?DIAGNOSTICO_GERAL\]?|#{1,3}\s*Diagnóstico Geral)/i;
  const padraoAlerta = /(?:\[ALERTA_FRAQUEZA\]|#{1,3}\s*\[?ALERTA_FRAQUEZA\]?|#{1,3}\s*Alerta de Fraqueza)/i;
  const padraoRecomendacoes = /(?:\[RECOMENDACOES\]|#{1,3}\s*\[?RECOMENDACOES\]?|#{1,3}\s*Recomendações)/i;
  const padraoPassos = /(?:\[PASSOS\]|#{1,3}\s*\[?PASSOS\]?|#{1,3}\s*(?:Próximos\s+)?Passos)/i;

  const idxGeral = text.search(padraoGeral);
  const idxAlerta = text.search(padraoAlerta);
  const idxRecomendacoes = text.search(padraoRecomendacoes);
  const idxPassos = text.search(padraoPassos);

  if (idxGeral === -1 && idxAlerta === -1 && idxRecomendacoes === -1 && idxPassos === -1) {
    return {
      geral: text.trim(),
      alerta: '',
      recomendacoes: '',
      passos: []
    };
  }

  const extrairTrecho = (inicio: number, proximoIdx: number): string => {
    if (inicio === -1) return '';
    const slice = text.substring(inicio);
    const primeiraLinha = slice.indexOf('\n');
    const start = inicio + (primeiraLinha !== -1 ? primeiraLinha + 1 : 0);
    const end = proximoIdx !== -1 ? proximoIdx : text.length;
    return text.substring(start, end).trim();
  };

  const geral = extrairTrecho(
    idxGeral,
    idxAlerta !== -1 ? idxAlerta : (idxRecomendacoes !== -1 ? idxRecomendacoes : idxPassos)
  );

  const alerta = extrairTrecho(
    idxAlerta,
    idxRecomendacoes !== -1 ? idxRecomendacoes : idxPassos
  );

  const recomendacoes = extrairTrecho(
    idxRecomendacoes,
    idxPassos
  );

  const passosTexto = extrairTrecho(idxPassos, -1);
  const passos: string[] = [];

  if (passosTexto) {
    const linhas = passosTexto.split('\n');
    linhas.forEach(linha => {
      const trimmed = linha.trim();
      if (!trimmed) return;
      if (trimmed.startsWith('- [ ]') || trimmed.startsWith('- [x]') || trimmed.startsWith('* [ ]') || trimmed.startsWith('* [x]')) {
        passos.push(trimmed.replace(/^[-*]\s*\[[ x]\]\s*/i, '').trim());
      } else if (/^\d+\.\s*/.test(trimmed)) {
        passos.push(trimmed.replace(/^\d+\.\s*/, '').trim());
      } else if (trimmed.startsWith('-') || trimmed.startsWith('*')) {
        passos.push(trimmed.replace(/^[-*]\s*/, '').trim());
      } else if (trimmed.length > 3 && !padraoPassos.test(trimmed)) {
        passos.push(trimmed);
      }
    });
  }

  return {
    geral,
    alerta,
    recomendacoes,
    passos
  };
}

export interface CoachContextInput {
  materias: any[];
  metricasConsolidadas: any;
  historico: any[];
  simulados: any[];
  revisoes: any[];
  redacoes: any[];
  ciclo?: any;
  planejamentoSemanal?: any;
  horasPeriodizadas?: {
    hoje?: number;
    semana?: number;
    mes?: number;
    questoesHoje?: number;
    acertosHoje?: number;
    questoesSemana?: number;
    acertosSemana?: number;
  };
}

export interface CoachContextFields {
  materiasResumo: string;
  pontoMaisVulneravelTexto: string;
  simuladosResumo: string;
  redacoesResumo: string;
  cicloResumo: string;
  revisoesResumo: string;
  cronogramaResumo: string;
  periodizadasResumo: string;
  flashcardsResumo: string;
  qconcursosResumo: string;
  historicoResumo: string;
  totalSessoesTcuLocal: number;
  tendencias14d: ResumoTendencias14Dias;
}

/**
 * Extrai a telemetria analítica de Repetição Espaçada FSRS-5 (SuperFlash TCU)
 * isolando estritamente logs com tipo === 'Flashcards' (sessões locais de 'Revisão' não entram).
 */
export function buildFlashcardsResumo(materias: any[] = [], historico: any[] = []): string {
  const logsFlashcards = (historico || []).filter((h: any) => h && h.tipo === 'Flashcards');
  const horasFlashTotal = logsFlashcards.reduce((acc: number, h: any) => acc + (h.duracaoMinutos || h.tempoEstudoMinutos || 0), 0) / 60;
  const cardsFlashTotal = logsFlashcards.reduce((acc: number, h: any) => acc + (h.questoesResolvidas || h.questoes || 0), 0);
  const acertosFlashTotal = logsFlashcards.reduce((acc: number, h: any) => acc + (h.questoesAcertadas || h.acertos || 0), 0);
  const taxaRetencaoFlashGeral = cardsFlashTotal > 0 ? Math.round((acertosFlashTotal / cardsFlashTotal) * 100) : 0;

  const flashcardPorMateriaResumo = (materias || []).map((m: any) => {
    const logsMat = logsFlashcards.filter((h: any) => casarMateriaLog(m, h.materiaId));
    if (logsMat.length === 0) return null;
    const q = logsMat.reduce((acc: number, curr: any) => acc + (curr.questoesResolvidas || curr.questoes || 0), 0);
    const a = logsMat.reduce((acc: number, curr: any) => acc + (curr.questoesAcertadas || curr.acertos || 0), 0);
    const min = logsMat.reduce((acc: number, curr: any) => acc + (curr.duracaoMinutos || curr.tempoEstudoMinutos || 0), 0);
    const taxa = q > 0 ? Math.round((a / q) * 100) : 0;
    return `- **${m.nome} (${m.sigla})**: ${logsMat.length} sessões (${(min / 60).toFixed(2)}h), ${q} cards revisados (${taxa}% de retenção ativa).`;
  }).filter(Boolean).join('\n');

  return logsFlashcards.length > 0
    ? `Total acumulado em Flashcards: ${horasFlashTotal.toFixed(2)}h em ${logsFlashcards.length} sessões de repetição espaçada. Total de ${cardsFlashTotal} cards respondidos com ${taxaRetencaoFlashGeral}% de retenção FSRS-5.\n${flashcardPorMateriaResumo || 'Sessões distribuídas no baralho geral.'}`
    : 'Nenhuma sessão de flashcards do SuperFlash TCU sincronizada ainda.';
}

/**
 * Constrói os campos de contexto do IA Coach com paridade estrita entre cliente (IADiagnostico.tsx)
 * e servidor (api/diagnostico.ts), incluindo tópicos críticos, ciclo, QConcursos Live Collector,
 * questões da semana e histórico recente filtrado por isLogTcuLocal.
 */
export function buildCoachContextFields(input: CoachContextInput): CoachContextFields {
  const {
    materias = [],
    metricasConsolidadas,
    historico = [],
    simulados = [],
    revisoes = [],
    redacoes = [],
    ciclo,
    planejamentoSemanal,
    horasPeriodizadas
  } = input;

  const porMateria = metricasConsolidadas?.porMateria || [];
  const totalQuestoesCanonico = metricasConsolidadas?.geral?.totalQuestoes || 0;
  const vezesEditalCiclado = metricasConsolidadas?.edital?.vezesEditalCiclado || 0;

  let piorMateriaNome = 'Nenhuma';
  let piorMateriaSigla = '';
  let piorMateriaAcerto = 100;

  const materiasZeradas: string[] = [];

  const materiasResumo = porMateria.map((pm: any) => {
    const taxaAcerto = pm.taxaAcerto || 0;
    const meta = pm.metaAcertos || 90;

    if (pm.questoes > 0 && taxaAcerto < piorMateriaAcerto) {
      piorMateriaAcerto = taxaAcerto;
      piorMateriaNome = pm.nome;
      piorMateriaSigla = pm.sigla;
    }

    if ((pm.ciclosContagem || 0) === 0 && (pm.aulasConcluidas || 0) === 0 && (pm.questoes || 0) === 0 && (pm.horas || 0) === 0) {
      materiasZeradas.push(pm.sigla || pm.nome);
    }

    const statusMeta = pm.questoes > 0
      ? (taxaAcerto >= meta ? '✅ Meta Atingida' : `⚠️ Abaixo da meta (${meta}%)`)
      : 'Sem questões';

    const matRaw = (materias || []).find((x: any) => x.id === pm.id || x.sigla === pm.sigla);
    let topicosInfo = '';
    if (matRaw && Array.isArray(matRaw.aulas)) {
      let totTopicos = 0;
      let concTopicos = 0;
      const topicosCriticos: string[] = [];
      matRaw.aulas.forEach((a: any) => {
        if (Array.isArray(a.topicos)) {
          totTopicos += a.topicos.length;
          a.topicos.forEach((t: any) => {
            if (t.concluido) concTopicos++;
            const qT = t.questoesResolvidas || ((t.questoesAcertadas || 0) + (t.questoesErradas || 0));
            const eT = t.questoesErradas || 0;
            if (qT >= 3 && eT > 0) {
              const pctT = Math.round(((t.questoesAcertadas || 0) / qT) * 100);
              if (pctT < 75) {
                topicosCriticos.push(`Aula ${String(a.numero).padStart(2, '0')} [${t.numero} ${t.titulo}: ${t.questoesAcertadas || 0}C/${eT}E (${pctT}%)]`);
              }
            }
          });
        }
      });
      if (totTopicos > 0) {
        const pctTop = Math.round((concTopicos / totTopicos) * 100);
        topicosInfo = ` | Tópicos: ${concTopicos}/${totTopicos} (${pctTop}%, faltam ${totTopicos - concTopicos})`;
      }
      if (topicosCriticos.length > 0) {
        topicosInfo += ` | Tópicos Críticos: ${topicosCriticos.slice(0, 3).join('; ')}`;
      }
    }

    return `- **${pm.nome} (${pm.sigla})**: ${pm.aulasConcluidas}/${pm.aulasQuantidade} aulas concluídas${topicosInfo}. Horas: ${(pm.horas || 0).toFixed(2)}h | Questões: ${pm.questoes}, Acertos: ${taxaAcerto}% (Meta TCU Target: ${meta}%) - ${statusMeta} | Ciclos concluídos: ${pm.ciclosContagem}x`;
  }).join('\n');

  let pontoMaisVulneravelTexto = '';
  if (!totalQuestoesCanonico || totalQuestoesCanonico === 0) {
    pontoMaisVulneravelTexto = 'Nenhum registro de questões ainda no histórico';
  } else if (piorMateriaNome === 'Nenhuma' || piorMateriaAcerto === 100) {
    pontoMaisVulneravelTexto = 'Excelente assertividade inicial (100% de acerto nas matérias treinadas)';
  } else {
    pontoMaisVulneravelTexto = `${piorMateriaNome} (${piorMateriaSigla}) com ${Math.round(piorMateriaAcerto)}% de acerto`;
  }

  const simuladosRealizados = (simulados || []).filter(
    (s: any) => s && s.realizado !== false && ((s.questoesAcertadas || 0) > 0 || (s.questoesErradas || 0) > 0)
  );

  const simuladosResumo = simuladosRealizados.length > 0
    ? simuladosRealizados.map((s: any) => {
        let p1Q = 0, p1A = 0;
        let p2Q = 0, p2A = 0;
        const materiasCriticas: string[] = [];

        if (s.desempenhoPorMateria) {
          Object.entries(s.desempenhoPorMateria).forEach(([mId, perf]: [string, any]) => {
            const q = perf.questoes || 0;
            const a = perf.acertos || 0;
            const mat = (materias || []).find((m: any) => m.id === mId);
            const sigla = mat?.sigla || mId;
            if (isMateriaP1(mId, mat?.sigla)) {
              p1Q += q;
              p1A += a;
            } else {
              p2Q += q;
              p2A += a;
            }
            if (q >= 3) {
              const taxa = Math.round((a / q) * 100);
              if (taxa < 60) {
                materiasCriticas.push(`${sigla}: ${taxa}%`);
              }
            }
          });
        }

        const corteTCU = avaliarCorteTCU(p1A, p1Q, p2A, p2Q, s.questoesAcertadas, s.totalQuestoes);

        let linha = `- **${s.titulo}** (${s.data} - ${s.banca || 'Banca'}): Global ${s.questoesAcertadas}/${s.totalQuestoes} (${corteTCU.globalPct}%) [${corteTCU.statusTexto}]`;
        if (p1Q > 0 || p2Q > 0) {
          linha += `\n  - P1 (Gerais): ${p1A}/${p1Q} (${corteTCU.p1Pct ?? 0}%) | P2 (Específicas): ${p2A}/${p2Q} (${corteTCU.p2Pct ?? 0}%)`;
        }
        if (materiasCriticas.length > 0) {
          linha += `\n  - Matérias críticas no simulado: ${materiasCriticas.join(', ')}`;
        }
        return linha;
      }).join('\n')
    : 'Nenhum simulado cadastrado ainda.';

  const redacoesList = Array.isArray(redacoes) ? redacoes : [];
  const redacoesResumo = redacoesList.length > 0
    ? redacoesList.slice(0, 5).map((r: any) => {
        const dataStr = r.dataCriacao
          ? ` (${new Date(r.dataCriacao).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })})`
          : '';
        return `- **${r.concurso || 'TCU'}** (${r.banca || 'FGV'} - ${r.tipo || 'Discursiva'}): Nota ${formatarNotaDiscursiva(r)} | Tema: "${r.tema}"${dataStr}`;
      }).join('\n')
    : 'Nenhuma redação discursiva realizada ainda.';

  const cicloResumo = ciclo && ciclo.itens && ciclo.itens.length > 0
    ? `Ciclo: "${ciclo.nome}", contendo ${ciclo.itens.length} matérias coordenadas. Matéria no ponteiro atual: ${ciclo.itens[ciclo.itemAtualIndice]?.materiaId || 'Início'}. Edital ciclado integralmente: ${vezesEditalCiclado} vezes. Disciplinas zeradas no ciclo: ${materiasZeradas.length > 0 ? materiasZeradas.join(', ') : 'Nenhuma'}.`
    : 'Ciclo de estudos não configurado.';

  const hojeBrasilia = getHojeBrasiliaStr();
  const revisoesList = Array.isArray(revisoes) ? revisoes : [];
  const revisoesPendentes = revisoesList.filter((r: any) => !r.concluida);
  const revisoesAtrasadas = revisoesPendentes.filter((r: any) => {
    const alvo = formatarDataBrasilia(r.dataRevisaoAlvo);
    return alvo && alvo < hojeBrasilia;
  });
  const revisoesParaHoje = revisoesPendentes.filter((r: any) => {
    const alvo = formatarDataBrasilia(r.dataRevisaoAlvo);
    return alvo && alvo === hojeBrasilia;
  });
  const revisoesConcluidas = revisoesList.filter((r: any) => r.concluida);
  const revisoesResumo = revisoesList.length > 0
    ? `Total: ${revisoesList.length} revisões cadastradas. Pendentes: ${revisoesPendentes.length} (Para hoje: ${revisoesParaHoje.length}, Atrasadas: ${revisoesAtrasadas.length}), Dominadas/Concluídas: ${revisoesConcluidas.length}.`
    : 'Nenhuma revisão agendada no sistema.';

  const horasHoje = Number(horasPeriodizadas?.hoje ?? metricasConsolidadas?.periodizadas?.hoje?.horas ?? 0);
  const questoesHoje = Number(horasPeriodizadas?.questoesHoje ?? metricasConsolidadas?.periodizadas?.hoje?.questoes ?? 0);
  const acertosHoje = Number(horasPeriodizadas?.acertosHoje ?? metricasConsolidadas?.periodizadas?.hoje?.acertos ?? 0);
  const horasSemana = Number(horasPeriodizadas?.semana ?? metricasConsolidadas?.periodizadas?.ultimos7Dias?.horas ?? 0);
  const questoesSemana = Number(horasPeriodizadas?.questoesSemana ?? metricasConsolidadas?.periodizadas?.ultimos7Dias?.questoes ?? 0);
  const acertosSemana = Number(horasPeriodizadas?.acertosSemana ?? metricasConsolidadas?.periodizadas?.ultimos7Dias?.acertos ?? 0);
  const percentualAcertosSemana = questoesSemana > 0 ? Math.round((acertosSemana / questoesSemana) * 100) : 0;
  const horasMes = Number(horasPeriodizadas?.mes ?? metricasConsolidadas?.periodizadas?.ultimos30Dias?.horas ?? 0);

  const metaSemanalPlanejada = obterMetaSemanalHoras(planejamentoSemanal);
  const cronogramaResumo = planejamentoSemanal && typeof planejamentoSemanal === 'object'
    ? `Meta semanal de estudo: ${metaSemanalPlanejada}h planejadas. Carga cumprida nos últimos 7 dias: ${horasSemana.toFixed(2)}h (${questoesSemana} questões, ${percentualAcertosSemana}% de acerto).`
    : `Carga cumprida nos últimos 7 dias: ${horasSemana.toFixed(2)}h (${questoesSemana} questões, ${percentualAcertosSemana}% de acerto).`;

  const periodizadasResumo = `- **Hoje**: ${horasHoje.toFixed(2)}h de estudo ativo, ${questoesHoje} questões resolvidas (${acertosHoje} acertos).
- **Últimos 7 dias**: ${horasSemana.toFixed(2)}h de estudo ativo, ${questoesSemana} questões resolvidas (${percentualAcertosSemana}% de assertividade).
- **Últimos 30 dias**: ${horasMes.toFixed(2)}h acumuladas.`;

  // Telemetria em Tempo Real do QConcursos Live Collector (100% isolada de tcu.local, cruzada com /material)
  const qcLogs = filtrarLogsQConcursosValidados(historico || []);
  const qcEdital = analisarQConcursosPorEdital(materias || [], qcLogs);
  const qcTotal = qcEdital.totalQuestoes;
  const qcAcertos = qcEdital.totalAcertos;
  const qcErros = qcEdital.totalErros;
  const qcPct = qcEdital.taxaGlobal;

  const bancasMap: Record<string, { total: number; acertos: number; erros: number }> = {};
  const errosTopicosMap: Record<string, number> = {};

  qcLogs.forEach((h: any) => {
    const bancaNome = h.banca || (h.comentarios?.match(/\[(.*?)\]/)?.[1]) || 'Banca Padrão';
    if (!bancasMap[bancaNome]) bancasMap[bancaNome] = { total: 0, acertos: 0, erros: 0 };
    bancasMap[bancaNome].total += (h.questoesResolvidas || 0);
    bancasMap[bancaNome].acertos += (h.questoesAcertadas || 0);
    bancasMap[bancaNome].erros += (h.questoesErradas || 0);

    if ((h.questoesErradas || 0) > 0) {
      const topicoRef = h.topicoTitulo || h.topicosQC?.join(' > ') || h.comentarios?.split('] ')[1] || h.aulaId || 'Geral';
      errosTopicosMap[topicoRef] = (errosTopicosMap[topicoRef] || 0) + (h.questoesErradas || 0);
    }
  });

  const bancasStr = Object.entries(bancasMap).map(([b, st]) => {
    const pct = st.total > 0 ? Math.round((st.acertos / st.total) * 100) : 0;
    return `- **${b}**: ${pct}% de assertividade (${st.total} Q, ${st.acertos} A, ${st.erros} E)`;
  }).join('\n') || 'Nenhuma banca registrada ainda.';

  const topErrosStr = Object.entries(errosTopicosMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([topico, qtd]) => `- ${topico}: ${qtd} erro(s)`)
    .join('\n') || 'Nenhum erro registrado em questões do QConcursos.';

  const raioXEditalStr = qcEdital.materiasComAtividade.map(m => {
    const alertaConc = m.total >= 10 && m.totalAulas > 1 && m.concentracaoMaxAulaPct >= 60
      ? ` | ⚠️ ALERTA DE CONCENTRAÇÃO: ${m.concentracaoMaxAulaPct}% das questões em "${m.aulaMaisConcentrada?.titulo}" (não representa domínio da disciplina inteira!)`
      : '';
    const criticasStr = m.aulasCriticas.length > 0
      ? `Críticas (<60%): ${m.aulasCriticas.slice(0, 4).map(a => `${a.titulo} (${a.taxa}% em ${a.total}Q)`).join('; ')}`
      : 'Sem aulas críticas (<60%)';
    const fortesStr = m.aulasFortes.length > 0
      ? `Fortes (≥75%): ${m.aulasFortes.slice(0, 4).map(a => `${a.titulo} (${a.taxa}% em ${a.total}Q)`).join('; ')}`
      : 'Sem aulas ≥75% (mín. 3Q)';
    const cegosStr = m.aulasNaoTestadas.length > 0
      ? `Pontos Cegos (0 Q no /material): ${m.aulasNaoTestadas.length} aula(s) sem questões (ex.: ${m.aulasNaoTestadas.slice(0, 3).map(a => a.titulo).join(', ')})`
      : '100% das aulas testadas';
    return `- **${m.sigla} (${m.nome})**: ${m.taxa}% (${m.total} Q) | Cobertura /material: ${m.aulasTestadas}/${m.totalAulas} aulas (${m.coberturaAulasPct}%), ${m.topicosTestados}/${m.totalTopicos} tópicos (${m.coberturaTopicosPct}%)${alertaConc}
  • ${criticasStr}
  • ${fortesStr}
  • ${cegosStr}`;
  }).join('\n') || 'Nenhuma disciplina com cobertura mapeada ainda.';

  const qconcursosResumo = qcTotal > 0
    ? `Total isolado de questões coletadas via Extensão (NÃO somado aos totais de tcu.local): ${qcTotal} Q (${qcAcertos} acertos, ${qcErros} erros · ${qcPct}% geral).
Raio-X por Matéria × Aula × Tópico (/material):
${raioXEditalStr}
Desempenho por Banca:
${bancasStr}
Mapa de Calor de Erros Críticos no QConcursos:
${topErrosStr}`
    : 'Nenhuma questão coletada via extensão QConcursos no histórico recente.';

  // Histórico recente (estritamente TCU Local, ordenado decrescente por data)
  const historicoLocal = (historico || []).filter(isLogTcuLocal);
  const historicoOrdenado = [...historicoLocal].sort(
    (a: any, b: any) => new Date(b.data).getTime() - new Date(a.data).getTime()
  );
  const historicoResumo = historicoOrdenado.length > 0
    ? historicoOrdenado.slice(0, 8).map((h: any) =>
        `- ${new Date(h.data).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}: Estudou ${h.materiaId} por ${h.duracaoMinutos} min (${h.tipo}) - ${h.questoesResolvidas || 0} questões (${h.questoesAcertadas || 0} acertos)`
      ).join('\n')
    : 'Nenhum histórico recente.';

  const tendencias14d = gerarResumoTendencias14Dias(materias, historico);
  const flashcardsResumo = buildFlashcardsResumo(materias, historico);

  return {
    materiasResumo,
    pontoMaisVulneravelTexto,
    simuladosResumo,
    redacoesResumo,
    cicloResumo,
    revisoesResumo,
    cronogramaResumo,
    periodizadasResumo,
    flashcardsResumo,
    qconcursosResumo,
    historicoResumo,
    totalSessoesTcuLocal: historicoLocal.length,
    tendencias14d
  };
}

export interface CoachPromptInput extends CoachContextInput {
  totalHoras?: number;
  totalQuestoes?: number;
  totalAcertos?: number;
}

/**
 * Constrói o prompt completo do IA Tutor Coach com paridade estrita entre
 * Cliente (IADiagnostico.tsx), Vercel Serverless (api/diagnostico.ts) e Express (server.ts).
 */
export function buildCoachPrompt(input: CoachPromptInput): string {
  const {
    materiasResumo,
    pontoMaisVulneravelTexto,
    simuladosResumo,
    redacoesResumo,
    cicloResumo,
    revisoesResumo,
    cronogramaResumo,
    periodizadasResumo,
    flashcardsResumo,
    qconcursosResumo,
    historicoResumo,
    totalSessoesTcuLocal,
    tendencias14d
  } = buildCoachContextFields(input);

  const totalHorasCanonico = input.metricasConsolidadas?.geral?.totalHoras;
  const totalQuestoesCanonico = input.metricasConsolidadas?.geral?.totalQuestoes;
  const totalAcertosCanonico = input.metricasConsolidadas?.geral?.totalAcertos;
  const taxaAcertoGeralCanonico = input.metricasConsolidadas?.geral?.taxaAcertoGeral;

  const horasExibicao = Number(totalHorasCanonico ?? input.totalHoras ?? 0);
  const questoesExibicao = Number(totalQuestoesCanonico ?? input.totalQuestoes ?? 0);
  const acertosExibicao = Number(totalAcertosCanonico ?? input.totalAcertos ?? 0);
  const taxaExibicao = taxaAcertoGeralCanonico ?? (questoesExibicao > 0 ? Math.round((acertosExibicao / questoesExibicao) * 100) : 0);

  return `Você é um Coach e Mentor altamente especializado no concurso de Auditor Federal de Controle Externo do TCU (Tribunal de Contas da União), a carreira de auditoria e controle mais exigente do país.
Analise a telemetria integral de todas as áreas da plataforma do aluno (Painel Geral, Ciclo de Estudos, Histórico de Ciclos, Cronograma Semanal, Material do Estratégia, Revisões Espaçadas, Simulados da Banca, Redações Discursivas, Flashcards SRS Mobile FSRS-5 e Questões de Prova do QConcursos) e elabore um diagnóstico tático completo de alto impacto.

### 1. Repartição de Horas Periodizadas (Gráfico Horizontal de Foco):
${periodizadasResumo}

### 2. Status do Ciclo de Estudos e Histórico de Ciclos:
${cicloResumo}
- Total de sessões/blocos de foco coordenados: ${totalSessoesTcuLocal} sessões.

### 3. Índice de Acertos e Erros por Disciplina (TCU Target - 90% a 95%):
${materiasResumo}
- Ponto mais vulnerável no momento: ${pontoMaisVulneravelTexto}.
- Média geral de todas as matérias (Consolidada SSOT): ${taxaExibicao}% (${acertosExibicao} acertos em ${questoesExibicao} questões resolvidas ao longo de ${horasExibicao.toFixed(2)}h de estudo).

### 4. Curva do Esquecimento e Revisões Espaçadas:
${revisoesResumo}

### 5. Cronograma Semanal e Ritmo de Execução:
${cronogramaResumo}

### 6. Simulados da Banca:
${simuladosResumo}

### 7. Mentor de Redação IA (Treinamento Discursivo):
${redacoesResumo}

### 8. Telemetria e Tendências dos Últimos 14 Dias:
${tendencias14d.promptSecaoTendencias}

### 9. Telemetria do SuperFlash TCU (Flashcards SRS - Algoritmo FSRS-5):
${flashcardsResumo}

### 10. Telemetria em Tempo Real via QConcursos Live Collector:
${qconcursosResumo}

### 11. Últimas Sessões de Estudo Registradas (Cronológicas):
${historicoResumo}

### DIRETRIZ DE ISOLAMENTO DOS 3 PILARES DE ESTUDO:
Você deve analisar e orientar o estudante mantendo a separação clara e objetiva entre os 3 pilares:
1. TCU Local (Aulas em PDF, Cronograma Semanal e Teoria Base);
2. SuperFlash TCU (Fixação e retenção de longo prazo com FSRS-5);
3. QConcursos (Treinamento prático de prova com questões de bancas reais Cebraspe/FGV).
NUNCA trate revisões rápidas de flashcards como se fossem questões de prova ou teoria! Cruze os dados para orientar estrategicamente o aluno: se ele fechou a teoria no Estratégia, como está sua retenção no SuperFlash e qual sua assertividade real nas questões do QConcursos.

${DIRETRIZ_ANTI_ALUCINACAO}

---

### Instruções Cruciais de Estrutura da Resposta:
Você deve estruturar seu laudo técnico exatamente com os delimitadores de tag indicados abaixo. Não coloque nenhum texto fora delas:

[DIAGNOSTICO_GERAL]
(Apresente uma análise holística da evolução do aluno. Avalie as Horas Periodizadas (Hoje vs 7 dias vs 30 dias), o ritmo no Cronograma Semanal, a velocidade de cobertura do edital e o volume de sessões coordenadas do Ciclo de Estudos. Destaque se o ritmo atual é sustentável para a aprovação no TCU.)

[ALERTA_FRAQUEZA]
(Identifique pontualmente as maiores ameaças estatísticas: matérias abaixo da meta TCU Target de 90-95%, disciplinas negligenciadas ou zeradas no ciclo, revisões espaçadas vencidas/atrasadas com quebra da curva do esquecimento e defasagem no treino discursivo de redação.)

[RECOMENDACOES]
(Forneça diretrizes práticas de engenharia de estudos: como reorganizar os blocos de 90 minutos do ciclo, calibrar as revisões atrasadas de 24h/7d/30d, elevar a assertividade nas disciplinas-chave como Controle Externo/AFO/Auditoria e equilibrar o tempo entre resolução de questões e confecção de peças/redações discursivas.)

[PASSOS]
- [ ] Passo 1
- [ ] Passo 2
- [ ] Passo 3
(Defina 3 passos de ação corretiva de implementação imediata para o dia de hoje. Use estritamente o formato de tarefas do Markdown: "- [ ] Texto do passo").

Mantenha uma linguagem incisiva, analítica, profissional e focada no mais alto padrão de desempenho exigido pelo TCU.`;
}
