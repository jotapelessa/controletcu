// utils/matcher.js
// Algoritmo de mapeamento inteligente entre a questão do QConcursos e as Aulas do TCU (Estratégia)

const MATERIAS_MAP = {
  'direito constitucional': 'dir_constitucional',
  'constitucional': 'dir_constitucional',
  'direito administrativo': 'dir_administrativo',
  'administrativo': 'dir_administrativo',
  'controle externo': 'controle_externo',
  'auditoria governamental': 'auditoria_gov',
  'auditoria governamental e pública': 'auditoria_gov',
  'auditoria': 'auditoria_gov',
  'administração financeira e orçamentária': 'afo_dir_financeiro',
  'afo': 'afo_dir_financeiro',
  'direito financeiro': 'afo_dir_financeiro',
  'contabilidade pública': 'contabilidade_publica',
  'contabilidade geral': 'contabilidade_geral',
  'contabilidade': 'contabilidade_geral',
  'análise de informações': 'analise_dados_ti',
  'análise de dados': 'analise_dados_ti',
  'tecnologia da informação': 'analise_dados_ti',
  'informática': 'analise_dados_ti',
  'economia': 'economia_setor_p',
  'economia do setor público': 'economia_setor_p',
  'finanças públicas': 'economia_setor_p',
  'língua portuguesa': 'portugues_redacao',
  'português': 'portugues_redacao',
  'língua inglesa': 'lingua_inglesa',
  'inglês': 'lingua_inglesa',
  'raciocínio lógico': 'raciocinio_logico',
  'matemática financeira': 'raciocinio_logico',
  'estatística': 'estatistica',
  'direito civil': 'direito_civil',
  'civil': 'direito_civil',
  'direito processual civil': 'direito_processual_civil',
  'processo civil': 'direito_processual_civil',
  'direito penal': 'direito_penal',
  'penal': 'direito_penal',
  'administração pública': 'administracao_publica'
};

const STOP_WORDS = new Set([
  'de', 'da', 'do', 'das', 'dos', 'em', 'no', 'na', 'nos', 'nas', 'por', 'para', 'com', 'sem',
  'e', 'ou', 'a', 'o', 'as', 'os', 'um', 'uma', 'uns', 'umas', 'sobre', 'sob', 'art', 'artigo',
  'lei', 'parte', 'geral', 'especial', 'teoria', 'conceito', 'conceitos', 'introducao'
]);

function normalizarTexto(texto) {
  if (!texto) return '';
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove acentos
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim();
}

function extrairTokens(texto) {
  const normal = normalizarTexto(texto);
  return normal
    .split(/\s+/)
    .filter(t => t.length > 2 && !STOP_WORDS.has(t));
}

/**
 * Encontra a matéria no TCU_SYLLABUS correspondente à disciplina do QConcursos
 */
function identificarMateria(disciplinaQC, customSyllabus) {
  const syllabus = customSyllabus || (typeof TCU_SYLLABUS !== 'undefined' ? TCU_SYLLABUS : []);
  const limpo = normalizarTexto(disciplinaQC);
  if (!limpo || limpo.length < 2 || limpo === 'geral') return null;

  // 1. Match exato
  for (const [chave, idMateria] of Object.entries(MATERIAS_MAP)) {
    if (limpo === normalizarTexto(chave)) {
      return syllabus.find(m => m.id === idMateria) || null;
    }
  }

  if (limpo.length < 3) return null;

  // 2. Match parcial com word-boundary (termos mais longos primeiro)
  const entradasOrdenadas = Object.entries(MATERIAS_MAP).sort((a, b) => b[0].length - a[0].length);
  for (const [chave, idMateria] of entradasOrdenadas) {
    const normChave = normalizarTexto(chave);
    if (normChave.length < 3) continue;
    const escaped = normChave.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(limpo)) {
      return syllabus.find(m => m.id === idMateria) || null;
    }
  }
  return null;
}

/**
 * Identifica a aula mais provável usando interseção ponderada de tokens entre o assunto do QC,
 * os títulos das aulas, os tópicos indexados e as tags conceituais/doutrinárias.
 */
function identificarAula(materia, assuntoQC) {
  if (!materia || !materia.aulas || materia.aulas.length === 0) return null;
  const tokensAssunto = extrairTokens(assuntoQC);
  if (tokensAssunto.length === 0) {
    return { aula: null, score: 0, confianca: 'baixa', topico: null };
  }

  let melhorAula = null;
  let melhorScore = -1;
  let melhorTopico = null;

  for (const aula of materia.aulas) {
    const tokensAulaTitulo = new Set(extrairTokens(aula.titulo));
    const tokensAulaTags = new Set((aula.tags || []).flatMap(t => extrairTokens(t)));

    let scoreAula = 0;
    let aulaMelhorTopico = null;
    let aulaMelhorTopicoScore = -1;

    // 1. Pontuação pelo título da aula
    for (const token of tokensAssunto) {
      if (tokensAulaTitulo.has(token)) {
        scoreAula += 3;
      } else {
        for (const tAula of tokensAulaTitulo) {
          if (tAula.includes(token) || token.includes(tAula)) {
            scoreAula += 1;
            break;
          }
        }
      }

      // Pontuação pelas tags gerais da aula
      if (tokensAulaTags.has(token)) {
        scoreAula += 3;
      }
    }

    // 2. Pontuação pelos tópicos internos da aula
    if (aula.topicos && Array.isArray(aula.topicos)) {
      for (const topico of aula.topicos) {
        let scoreTopico = 0;
        const tokensTopicoTitulo = new Set(extrairTokens(topico.titulo));
        const tokensTopicoTags = new Set((topico.tags || []).flatMap(t => extrairTokens(t)));

        for (const token of tokensAssunto) {
          if (tokensTopicoTitulo.has(token)) {
            scoreTopico += 4; // Match de alta precisão em subtópico
          } else {
            for (const tTopico of tokensTopicoTitulo) {
              if (tTopico.includes(token) || token.includes(tTopico)) {
                scoreTopico += 1.5;
                break;
              }
            }
          }

          if (tokensTopicoTags.has(token)) {
            scoreTopico += 3;
          }
        }

        if (scoreTopico > aulaMelhorTopicoScore) {
          aulaMelhorTopicoScore = scoreTopico;
          aulaMelhorTopico = topico;
        }
      }

      // Incorpora a pontuação do melhor subtópico na pontuação geral da aula
      if (aulaMelhorTopicoScore > 0) {
        scoreAula += aulaMelhorTopicoScore;
      }
    }

    if (scoreAula > melhorScore) {
      melhorScore = scoreAula;
      melhorAula = aula;
      melhorTopico = aulaMelhorTopicoScore > 0 ? aulaMelhorTopico : null;
    }
  }

  // Se melhorScore for 0 ou <= 0, retorna aula: null e confianca: 'nao_identificado' (sem efeito funil)
  if (melhorScore <= 0 || !melhorAula) {
    return {
      aula: null,
      topico: null,
      score: 0,
      confianca: 'nao_identificado'
    };
  }

  return {
    aula: melhorAula,
    topico: melhorTopico,
    score: melhorScore,
    confianca: melhorScore >= 3 ? 'alta' : 'media'
  };
}

/**
 * Função principal chamada pela extensão
 */
function mapearQuestaoParaAula(disciplinaQC, assuntoQC, customSyllabus) {
  const materia = identificarMateria(disciplinaQC, customSyllabus);
  if (!materia) {
    return {
      materiaId: null,
      materiaSigla: null,
      materiaNome: disciplinaQC,
      aulaId: null,
      aulaNumero: null,
      aulaTitulo: null,
      topicoId: null,
      topicoTitulo: null,
      confianca: 'nao_identificado'
    };
  }

  const res = identificarAula(materia, assuntoQC);
  return {
    materiaId: materia.id,
    materiaSigla: materia.sigla,
    materiaNome: materia.nome,
    aulaId: res?.aula?.id || null,
    aulaNumero: res?.aula?.numero ?? null,
    aulaTitulo: res?.aula?.titulo || null,
    topicoId: res?.topico?.id || null,
    topicoTitulo: res?.topico?.titulo || null,
    confianca: res?.aula ? (res.confianca || 'nao_identificado') : 'nao_identificado'
  };
}

if (typeof module !== 'undefined') {
  module.exports = {
    identificarMateria,
    identificarAula,
    mapearQuestaoParaAula,
    normalizarTexto
  };
}
