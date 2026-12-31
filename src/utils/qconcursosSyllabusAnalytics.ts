import { Materia } from '../types';
import { casarMateriaLog, filtrarLogsQConcursosValidados } from './historicoMerger';

export type StatusDesempenhoQConcursos = 'DOMINADO' | 'ATENCAO' | 'CRITICO' | 'PONTO_CEGO';

export interface TopicoQConcursosAnalytics {
  topicoId: string;
  titulo: string;
  total: number;
  acertos: number;
  erros: number;
  taxa: number;
  status: StatusDesempenhoQConcursos;
}

export interface AulaQConcursosAnalytics {
  aulaId: string;
  numero: number;
  titulo: string;
  total: number;
  acertos: number;
  erros: number;
  taxa: number;
  status: StatusDesempenhoQConcursos;
  topicos: TopicoQConcursosAnalytics[];
  topicosTestados: number;
  totalTopicos: number;
}

export interface MateriaQConcursosAnalytics {
  materiaId: string;
  sigla: string;
  nome: string;
  cor: string;
  total: number;
  acertos: number;
  erros: number;
  taxa: number;
  aulasTestadas: number;
  totalAulas: number;
  coberturaAulasPct: number;
  topicosTestados: number;
  totalTopicos: number;
  coberturaTopicosPct: number;
  concentracaoMaxAulaPct: number;
  aulaMaisConcentrada: { aulaId: string; titulo: string; total: number; pct: number } | null;
  questoesSemAulaMapeada: number;
  aulas: AulaQConcursosAnalytics[];
  aulasFortes: AulaQConcursosAnalytics[];
  aulasAtencao: AulaQConcursosAnalytics[];
  aulasCriticas: AulaQConcursosAnalytics[];
  aulasNaoTestadas: AulaQConcursosAnalytics[];
}

export interface QConcursosEditalAnalytics {
  totalQuestoes: number;
  totalAcertos: number;
  totalErros: number;
  taxaGlobal: number;
  porMateria: Record<string, MateriaQConcursosAnalytics>;
  materiasComAtividade: MateriaQConcursosAnalytics[];
}

function classificarStatus(total: number, taxa: number, minForte = 3): StatusDesempenhoQConcursos {
  if (total <= 0) return 'PONTO_CEGO';
  if (taxa >= 75 && total >= minForte) return 'DOMINADO';
  if (taxa >= 60) return 'ATENCAO';
  return 'CRITICO';
}

/**
 * Cruza exclusivamente os logs validados do QConcursos com o catálogo Matéria -> Aula -> Tópico
 * de /material (somente leitura), sem somar horas/questões nos totais do tcu.local.
 */
export function analisarQConcursosPorEdital(
  materias: Materia[],
  historico: any[]
): QConcursosEditalAnalytics {
  const logsQc = filtrarLogsQConcursosValidados(historico || []);

  let totalQuestoes = 0;
  let totalAcertos = 0;
  let totalErros = 0;

  const porMateria: Record<string, MateriaQConcursosAnalytics> = {};

  (materias || []).forEach(mat => {
    if (!mat || !mat.id) return;
    const aulasLista: AulaQConcursosAnalytics[] = (mat.aulas || []).map(a => {
      const topicosLista: TopicoQConcursosAnalytics[] = (a.topicos || []).map(t => ({
        topicoId: t.id,
        titulo: t.titulo,
        total: 0,
        acertos: 0,
        erros: 0,
        taxa: 0,
        status: 'PONTO_CEGO'
      }));
      return {
        aulaId: a.id,
        numero: a.numero,
        titulo: a.titulo,
        total: 0,
        acertos: 0,
        erros: 0,
        taxa: 0,
        status: 'PONTO_CEGO',
        topicos: topicosLista,
        topicosTestados: 0,
        totalTopicos: topicosLista.length
      };
    });

    porMateria[mat.id] = {
      materiaId: mat.id,
      sigla: mat.sigla,
      nome: mat.nome,
      cor: mat.cor || '#38BDF8',
      total: 0,
      acertos: 0,
      erros: 0,
      taxa: 0,
      aulasTestadas: 0,
      totalAulas: aulasLista.length,
      coberturaAulasPct: 0,
      topicosTestados: 0,
      totalTopicos: aulasLista.reduce((acc, a) => acc + a.totalTopicos, 0),
      coberturaTopicosPct: 0,
      concentracaoMaxAulaPct: 0,
      aulaMaisConcentrada: null,
      questoesSemAulaMapeada: 0,
      aulas: aulasLista,
      aulasFortes: [],
      aulasAtencao: [],
      aulasCriticas: [],
      aulasNaoTestadas: []
    };
  });

  logsQc.forEach(log => {
    const q = Math.max(1, Number(log.questoesResolvidas) || 1);
    const a = Math.max(0, Number(log.questoesAcertadas) || 0);
    const e = Math.max(0, Number(log.questoesErradas) || Math.max(0, q - a));

    totalQuestoes += q;
    totalAcertos += a;
    totalErros += e;

    const matObj = (materias || []).find(m => casarMateriaLog(m, log.materiaId));
    if (!matObj || !porMateria[matObj.id]) return;

    const mStats = porMateria[matObj.id];
    mStats.total += q;
    mStats.acertos += a;
    mStats.erros += e;

    const aulaIdNorm = String(log.aulaId || '').trim();
    const aulaStats = mStats.aulas.find(au => au.aulaId === aulaIdNorm);
    if (!aulaStats) {
      mStats.questoesSemAulaMapeada += q;
      return;
    }

    aulaStats.total += q;
    aulaStats.acertos += a;
    aulaStats.erros += e;

    const topicoIdNorm = String(log.topicoId || '').trim();
    if (topicoIdNorm) {
      const topStats = aulaStats.topicos.find(tp => tp.topicoId === topicoIdNorm);
      if (topStats) {
        topStats.total += q;
        topStats.acertos += a;
        topStats.erros += e;
      }
    }
  });

  Object.values(porMateria).forEach(m => {
    m.taxa = m.total > 0 ? Math.round((m.acertos / m.total) * 100) : 0;

    let maxAula: AulaQConcursosAnalytics | null = null;

    m.aulas.forEach(au => {
      au.taxa = au.total > 0 ? Math.round((au.acertos / au.total) * 100) : 0;
      au.status = classificarStatus(au.total, au.taxa, 3);

      au.topicos.forEach(tp => {
        tp.taxa = tp.total > 0 ? Math.round((tp.acertos / tp.total) * 100) : 0;
        tp.status = classificarStatus(tp.total, tp.taxa, 2);
      });

      au.topicosTestados = au.topicos.filter(tp => tp.total > 0).length;
      m.topicosTestados += au.topicosTestados;

      if (au.total > 0) {
        m.aulasTestadas++;
        if (!maxAula || au.total > maxAula.total) {
          maxAula = au;
        }
      }
    });

    m.coberturaAulasPct = m.totalAulas > 0 ? Math.round((m.aulasTestadas / m.totalAulas) * 100) : 0;
    m.coberturaTopicosPct = m.totalTopicos > 0 ? Math.round((m.topicosTestados / m.totalTopicos) * 100) : 0;

    if (maxAula && m.total > 0) {
      const pct = Math.round(((maxAula as AulaQConcursosAnalytics).total / m.total) * 100);
      m.concentracaoMaxAulaPct = pct;
      m.aulaMaisConcentrada = {
        aulaId: (maxAula as AulaQConcursosAnalytics).aulaId,
        titulo: (maxAula as AulaQConcursosAnalytics).titulo,
        total: (maxAula as AulaQConcursosAnalytics).total,
        pct
      };
    }

    m.aulasFortes = m.aulas.filter(au => au.status === 'DOMINADO');
    m.aulasAtencao = m.aulas.filter(au => au.status === 'ATENCAO');
    m.aulasCriticas = m.aulas.filter(au => au.status === 'CRITICO');
    m.aulasNaoTestadas = m.aulas.filter(au => au.status === 'PONTO_CEGO');
  });

  const materiasComAtividade = Object.values(porMateria)
    .filter(m => m.total > 0)
    .sort((a, b) => b.total - a.total);

  return {
    totalQuestoes,
    totalAcertos,
    totalErros,
    taxaGlobal: totalQuestoes > 0 ? Math.round((totalAcertos / totalQuestoes) * 100) : 0,
    porMateria,
    materiasComAtividade
  };
}
