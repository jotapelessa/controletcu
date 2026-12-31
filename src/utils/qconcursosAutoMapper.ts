import { Materia, Aula, TopicoAula } from '../types';
import { MATERIAS_PADRAO, MATERIAS_ALIASES } from '../data';

export interface MapeamentoTCUResultado {
  materiaId: string;
  materiaNome: string;
  materiaSigla: string;
  aulaId: string;
  aulaNumero: number;
  aulaTitulo: string;
  topicoId?: string;
  topicoTitulo?: string;
  confianca: 'alta' | 'media' | 'fallback';
  score: number;
  isEditalTCU: boolean;
}

// Remove acentos, pontuação e converte para minúsculas
export function normalizarTexto(texto: string = ''): string {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Mapa de sinônimos e palavras-chave de disciplinas do QConcursos para os IDs canônicos do TCU
const DICIONARIO_DISCIPLINAS_QC: Record<string, string> = {
  'controle externo': 'controle_externo',
  'tribunais de contas': 'controle_externo',
  'tcu': 'controle_externo',
  'afo': 'afo_dir_financeiro',
  'administracao financeira e orcamentaria': 'afo_dir_financeiro',
  'direito financeiro': 'afo_dir_financeiro',
  'orcamento publico': 'afo_dir_financeiro',
  'auditoria': 'auditoria_gov',
  'auditoria governamental': 'auditoria_gov',
  'auditoria privada': 'auditoria_gov',
  'direito constitucional': 'dir_constitucional',
  'constitucional': 'dir_constitucional',
  'direito administrativo': 'dir_administrativo',
  'administrativo': 'dir_administrativo',
  'contabilidade publica': 'contabilidade_publica',
  'contabilidade aplicada ao setor publico': 'contabilidade_publica',
  'casp': 'contabilidade_publica',
  'contabilidade geral': 'contabilidade_geral',
  'contabilidade': 'contabilidade_geral',
  'analise de dados': 'analise_dados_ti',
  'tecnologia da informacao': 'analise_dados_ti',
  'ti': 'analise_dados_ti',
  'informatica': 'analise_dados_ti',
  'banco de dados': 'analise_dados_ti',
  'governanca de ti': 'analise_dados_ti',
  'economia': 'economia_setor_p',
  'economia do setor publico': 'economia_setor_p',
  'microeconomia': 'economia_setor_p',
  'macroeconomia': 'economia_setor_p',
  'financas publicas': 'economia_setor_p',
  'lingua portuguesa': 'portugues_redacao',
  'portugues': 'portugues_redacao',
  'redacao oficial': 'portugues_redacao',
  'lingua inglesa': 'lingua_inglesa',
  'ingles': 'lingua_inglesa',
  'raciocinio logico': 'raciocinio_logico',
  'raciocinio logico matematico': 'raciocinio_logico',
  'matematica': 'raciocinio_logico',
  'estatistica': 'estatistica',
  'direito civil': 'direito_civil',
  'civil': 'direito_civil',
  'direito processual civil': 'direito_processual_civil',
  'processual civil': 'direito_processual_civil',
  'processo civil': 'direito_processual_civil',
  'cpc': 'direito_processual_civil',
  'direito penal': 'direito_penal',
  'penal': 'direito_penal',
  'administracao publica': 'administracao_publica',
  'gestao publica': 'administracao_publica',
  'governanca publica': 'administracao_publica'
};

function hasWordBoundaryMatch(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(haystack);
}

/**
 * Motor de Auto-Mapeamento Canônico (QConcursos -> TCU Auditor)
 * Realiza correspondência determinística de Matéria + Scoring de Tópicos/Tags nas 284 Aulas.
 */
export function mapearQuestaoParaTCU(
  materiaRaw: string,
  topicosRaw: string[] = [],
  materiasCadastradas: Materia[] = MATERIAS_PADRAO
): MapeamentoTCUResultado {
  const normMateria = normalizarTexto(materiaRaw);
  
  // 1. Resolver Matéria Canônica
  let materiaIdEncontrada = normMateria ? DICIONARIO_DISCIPLINAS_QC[normMateria] : undefined;

  if (!materiaIdEncontrada && normMateria.length >= 3 && normMateria !== 'geral') {
    // Tenta encontrar por matching parcial com word-boundary ordenado por especificidade (maior comprimento primeiro)
    const entradasOrdenadas = Object.entries(DICIONARIO_DISCIPLINAS_QC).sort((a, b) => b[0].length - a[0].length);
    for (const [chave, id] of entradasOrdenadas) {
      if (chave.length >= 3 && hasWordBoundaryMatch(normMateria, chave)) {
        materiaIdEncontrada = id;
        break;
      }
    }
  }

  if (!materiaIdEncontrada && normMateria.length >= 2) {
    // Tenta aliases existentes no projeto
    materiaIdEncontrada = MATERIAS_ALIASES[normMateria];
  }

  if (!materiaIdEncontrada && normMateria.length >= 3 && normMateria !== 'geral') {
    // Tenta buscar no nome/sigla exata ou word-boundary das matérias cadastradas
    const mMatch = materiasCadastradas.find(m => {
      const nm = normalizarTexto(m.nome);
      const sg = normalizarTexto(m.sigla);
      return nm === normMateria || sg === normMateria || hasWordBoundaryMatch(normMateria, nm) || (sg.length >= 2 && hasWordBoundaryMatch(normMateria, sg));
    });
    if (mMatch) materiaIdEncontrada = mMatch.id;
  }

  // Isolamento de matérias fora do edital (v2.7.0): NÃO faz fallback para Controle Externo!
  if (!materiaIdEncontrada) {
    const nomeLimpo = materiaRaw && materiaRaw.trim() ? materiaRaw.trim() : 'Outras Disciplinas';
    return {
      materiaId: 'outras_disciplinas',
      materiaNome: nomeLimpo,
      materiaSigla: 'EXT',
      aulaId: 'EXT_00',
      aulaNumero: 0,
      aulaTitulo: `${nomeLimpo} (Fora do Edital TCU)`,
      confianca: 'fallback',
      score: 0,
      isEditalTCU: false
    };
  }

  // Encontrar o objeto Materia completo
  const materiaObj = materiasCadastradas.find(m => m.id === materiaIdEncontrada) || materiasCadastradas[0];
  const aulas = materiaObj.aulas || [];

  if (aulas.length === 0) {
    return {
      materiaId: materiaObj.id,
      materiaNome: materiaObj.nome,
      materiaSigla: materiaObj.sigla,
      aulaId: `${materiaObj.sigla}_00`,
      aulaNumero: 0,
      aulaTitulo: 'Aula 00 - Geral',
      confianca: 'fallback',
      score: 0,
      isEditalTCU: true
    };
  }

  // 2. Pontuação por Palavras-Chave (Keyword Scoring) nas Aulas da Matéria
  // Extrai tokens relevantes dos tópicos do QConcursos (tamanho > 3 e ignora stopwords comuns)
  const stopwords = new Set(['para', 'com', 'sem', 'sob', 'sobre', 'como', 'onde', 'quando', 'qual', 'pela', 'pelo', 'mais', 'menos']);
  const tokensBusca = topicosRaw
    .flatMap(t => normalizarTexto(t).split(/\s+/))
    .filter(tk => tk.length > 3 && !stopwords.has(tk));

  let melhorAula: Aula | undefined = undefined;
  let melhorTopico: TopicoAula | undefined = undefined;
  let maiorScore = 0;

  for (const aula of aulas) {
    let scoreAula = 0;
    const textoTituloAula = normalizarTexto(aula.titulo);
    const tagsAula = (aula.tags || []).map(t => normalizarTexto(t)).join(' ');

    for (const token of tokensBusca) {
      if (textoTituloAula.includes(token)) {
        scoreAula += 4;
      }
      if (tagsAula.includes(token)) {
        scoreAula += 3;
      }
    }

    if (scoreAula > maiorScore) {
      maiorScore = scoreAula;
      melhorAula = aula;
      melhorTopico = undefined;
    }

    // Se a aula possui tópicos detalhados, pontuar topicamente
    if (Array.isArray(aula.topicos)) {
      for (const topico of aula.topicos) {
        let scoreTopico = 0;
        const textoTopico = normalizarTexto(topico.titulo);
        const tagsTopico = (topico.tags || []).map(t => normalizarTexto(t)).join(' ');

        for (const token of tokensBusca) {
          if (textoTopico.includes(token)) {
            scoreTopico += 6;
          }
          if (tagsTopico.includes(token)) {
            scoreTopico += 4;
          }
        }

        if (scoreTopico > 0 && scoreTopico + scoreAula > maiorScore) {
          maiorScore = scoreTopico + scoreAula;
          melhorAula = aula;
          melhorTopico = topico;
        }
      }
    }
  }

  if (maiorScore <= 0 || !melhorAula) {
    return {
      materiaId: materiaObj.id,
      materiaNome: materiaObj.nome,
      materiaSigla: materiaObj.sigla,
      aulaId: `${materiaObj.sigla}_GERAL`,
      aulaNumero: -1,
      aulaTitulo: 'Geral / Assunto não mapeado',
      topicoId: undefined,
      topicoTitulo: undefined,
      confianca: 'fallback',
      score: 0,
      isEditalTCU: true
    };
  }

  const confianca: 'alta' | 'media' | 'fallback' = 
    maiorScore >= 6 ? 'alta' : 'media';

  return {
    materiaId: materiaObj.id,
    materiaNome: materiaObj.nome,
    materiaSigla: materiaObj.sigla,
    aulaId: melhorAula.id,
    aulaNumero: melhorAula.numero,
    aulaTitulo: melhorAula.titulo,
    topicoId: melhorTopico?.id,
    topicoTitulo: melhorTopico?.titulo,
    confianca,
    score: maiorScore,
    isEditalTCU: true
  };
}
