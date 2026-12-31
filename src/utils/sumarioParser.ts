import type { TopicoAula } from '../types';

export interface ParsedTopico {
  id?: string;
  ordem: number;
  titulo: string;
  paginaInicio?: number;
  paginaFim?: number;
  tags: string[];
  concluido?: boolean;
}

export interface ParsedAulaSumario {
  numero: number;
  numeroDetectadoTexto?: number;
  titulo?: string;
  tituloDetectadoTexto?: string;
  tituloSugerido?: string;
  aulaNumeroDestino?: number;
  aulaIdDestino?: string;
  aulaCadastradaTitulo?: string;
  professor?: string;
  professorDetectado?: string;
  normasEConceitosChave?: string[];
  confianca?: 'alta' | 'media' | 'baixa';
  justificativa?: string;
  tags: string[];
  topicos: ParsedTopico[];
  rawText?: string;
  sumarioRaw?: string;
}

/**
 * Normaliza o nome do docente para compatibilidade com os módulos oficiais da grade do TCU
 */
export function normalizarNomeProfessor(profStr?: string): string | undefined {
  if (!profStr) return undefined;
  const s = profStr.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (s.includes('ricardo') || s.includes('nadia') || s.includes('vale')) return 'Prof. Ricardo Vale e Profa. Nádia Carolina';
  if (s.includes('fabio') || s.includes('ramos')) return 'Prof. Fábio Ramos';
  if (s.includes('trindade') || s.includes('joao')) return 'Prof. João Trindade';
  if (s.includes('herbert') || s.includes('almeida')) return 'Prof. Herbert Almeida';
  if (s.includes('daud') || s.includes('antonio')) return 'Prof. Antônio Daud Jr';
  return profStr.trim();
}

/**
 * Remove seções que sejam puramente listas de exercícios ou gabaritos
 */
function isTopicoDescartavel(titulo: string): boolean {
  const norm = titulo.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const padroesDescarte = [
    /^gabarito/i,
    /^lista de (?:questoes|exercicios)/i,
    /^exercicios (?:propostos|comentados|de fixacao)/i,
    /^questoes (?:comentadas|propostas|de fixacao|ineditas|de concursos|da aula|sem comentario)/i,
    /^questoes$/i,
    /^consideracoes finais/i,
    /^apresentacao/i,
    /^referencias/i
  ];
  return padroesDescarte.some(padrao => padrao.test(norm));
}

/**
 * Converte sumário em Markdown (ex: exportado do NotebookLM) em aulas e tópicos estruturados.
 * Opcionalmente aplica shiftOffset (ex: -1 para converter Aula 01 em Aula 00).
 */
export function parseNotebookLMSumario(
  markdown: string, 
  aulaNumeroFallback?: number,
  shiftOffset: number = 0
): ParsedAulaSumario[] {
  if (!markdown || !markdown.trim()) return [];

  const preNormalized = markdown.replace(/\s*\)\s*(Professor\s+\d+\s*\()/gi, '\n$1');
  const lines = preNormalized.split(/\r?\n/);
  const parsedAulas: ParsedAulaSumario[] = [];
  
  let currentAula: ParsedAulaSumario | null = null;
  let topicoOrdem = 1;
  let currentProfessor: string | undefined = undefined;

  const professorLineRegex = /^(?:#{1,6}\s*)?(?:Professor\s+\d+\s*\(\s*)?(?:\*{1,2}\s*)?(?:professor|prof\.?|docente|ministrante|autor)\s*[:–—-]\s*(.*?)(?:\*{1,2})?(?:\))?$/i;
  const aulaHeaderRegex = /^(?:#{1,6}\s*)?(?:\*{1,2}\s*)?Aula\s+(\d{1,3})(?:\s*\(([^)]+)\))?(?:\*{1,2})?(?:\s*[:–—-]\s*(.*?))?(?:\*{1,2})?$/i;
  const inlineProfRegex = /(?:[|–—-]\s*(?:professor|prof\.?|docente)\s*[:–—-]\s*([^|–—\n]+)|\((?:professor|prof\.?|docente)\s*[:–—-]\s*([^)]+)\))/i;
  const generalTagsRegex = /^(?:tags\s*gerais|tags|palavras-chave)\s*[:–—-]\s*(.*)$/i;
  const inlineGeneralTagsRegex = /\s+(?:tags\s*gerais|palavras-chave)\s*[:–—-]\s*(.*)$/i;
  const citationMarkersRegex = /\[\d+\]/g;
  const bulletRegex = /^(?:[-*•–—]|\d+(?:\.\d+)+|\d+[.)]|\d+\s*[-–—])\s+(.*)$/;
  const pageRangeRegex = /(?:\[\s*(?:p[aá]g(?:inas?|\.)?|p\.)?\s*(\d{1,4})\s*(?:-|a|até)\s*(\d{1,4})\s*\]|\(\s*(?:p[aá]g(?:inas?|\.)?|p\.)?\s*(\d{1,4})\s*(?:-|a|até)\s*(\d{1,4})\s*\)|(?:p[aá]g(?:inas?|\.)?|p\.)\s*(\d{1,4})\s*(?:-|a|até)\s*(\d{1,4}))/i;
  const singlePageRegex = /(?:\[\s*(?:p[aá]g(?:inas?|\.)?|p\.)?\s*(\d{1,4})\s*\]|\(\s*(?:p[aá]g(?:inas?|\.)?|p\.)?\s*(\d{1,4})\s*\)|(?:p[aá]g(?:inas?|\.)?|p\.)\s*(\d{1,4}))/i;
  const hashtagRegex = /#([a-zA-Z0-9_\u00C0-\u00FF-]+)/g;

  for (const rawLine of lines) {
    const line = rawLine.replace(citationMarkersRegex, '').trim();
    if (!line) continue;

    // 0. Detectar mudança explícita de professor (ex: "Professor: Fábio Ramos" ou "## Docente: João Trindade")
    const profMatch = line.match(professorLineRegex);
    if (profMatch) {
      const extractedProf = profMatch[1]
        ?.replace(/\*\*/g, '')
        .replace(/\s*\*?\([^)]*\)\*?$/g, '')
        .replace(/^\*+|\*+$/g, '')
        .trim();
      const norm = normalizarNomeProfessor(extractedProf);
      if (norm) {
        currentProfessor = norm;
      }
      continue;
    }

    // 1. Detectar cabeçalho de Aula
    const aulaHeaderMatch = line.match(aulaHeaderRegex);
    if (aulaHeaderMatch) {
      const baseNum = parseInt(aulaHeaderMatch[1], 10);
      const qualificador = aulaHeaderMatch[2]?.trim();
      const isAdendo = Boolean(qualificador && /adendo/i.test(qualificador));
      let rawTitulo = aulaHeaderMatch[3]?.trim();
      let romanOffset = 0;
      if (rawTitulo) {
        const romanMatch = rawTitulo.match(/^(II|III|IV|V|VI)\s*[:–—-]\s*(.*)$/i);
        if (romanMatch) {
          const rom = romanMatch[1].toUpperCase();
          const romMap: Record<string, number> = { II: 0.2, III: 0.3, IV: 0.4, V: 0.6, VI: 0.7 };
          romanOffset = romMap[rom] || 0.2;
          rawTitulo = `${rom} - ${romanMatch[2].trim()}`;
        } else {
          const partOneMatch = rawTitulo.match(/^I\s*[:–—-]\s*(.*)$/i);
          if (partOneMatch) {
            rawTitulo = `I - ${partOneMatch[1].trim()}`;
          }
        }
      }
      const numDetectado = isAdendo ? baseNum + 0.5 : (baseNum + romanOffset);
      let aulaProfessor = currentProfessor;

      // Verificar se há professor inline no cabeçalho (ex: "# Aula 01: Teoria Geral | Professor: Fábio Ramos")
      if (rawTitulo) {
        const inlineMatch = rawTitulo.match(inlineProfRegex);
        if (inlineMatch) {
          const inlineName = (inlineMatch[1] || inlineMatch[2])?.trim();
          const normInline = normalizarNomeProfessor(inlineName);
          if (normInline) {
            aulaProfessor = normInline;
            currentProfessor = normInline;
          }
          rawTitulo = rawTitulo.replace(inlineMatch[0], '').trim();
        }
      }

      let tituloExtraido = rawTitulo ? rawTitulo.replace(/^\*{1,2}|\*{1,2}$/g, '').trim() : undefined;
      if (qualificador && tituloExtraido && !tituloExtraido.toLowerCase().includes(qualificador.toLowerCase())) {
        tituloExtraido = `(${qualificador}) ${tituloExtraido}`;
      } else if (qualificador && !tituloExtraido) {
        tituloExtraido = `(${qualificador})`;
      }
      const numDestino = Math.max(0, numDetectado + shiftOffset);
      
      currentAula = {
        numero: numDestino,
        numeroDetectadoTexto: numDetectado,
        tituloDetectadoTexto: tituloExtraido || undefined,
        tituloSugerido: tituloExtraido || undefined,
        aulaNumeroDestino: numDestino,
        titulo: tituloExtraido || undefined,
        professor: aulaProfessor,
        professorDetectado: aulaProfessor,
        tags: [],
        topicos: [],
        rawText: line,
        sumarioRaw: line
      };
      parsedAulas.push(currentAula);
      topicoOrdem = 1;
      continue;
    }

    // Se ainda não encontrou cabeçalho de aula e não há currentAula, cria fallback
    if (!currentAula) {
      const fallbackNum = aulaNumeroFallback !== undefined ? aulaNumeroFallback : 0;
      const numDestino = Math.max(0, fallbackNum + shiftOffset);
      currentAula = {
        numero: numDestino,
        numeroDetectadoTexto: fallbackNum,
        tituloDetectadoTexto: undefined,
        tituloSugerido: undefined,
        aulaNumeroDestino: numDestino,
        professor: currentProfessor,
        professorDetectado: currentProfessor,
        tags: [],
        topicos: [],
        rawText: '',
        sumarioRaw: ''
      };
      parsedAulas.push(currentAula);
      topicoOrdem = 1;
    }

    if (currentAula.rawText !== undefined) {
      currentAula.rawText += (currentAula.rawText ? '\n' : '') + line;
      currentAula.sumarioRaw = currentAula.rawText;
    }

    // 2. Detectar linha de tags gerais
    const tagsMatch = line.match(generalTagsRegex);
    if (tagsMatch) {
      const tagsStr = tagsMatch[1];
      const tagsExtraidas = tagsStr
        .split(/[,;#]+/)
        .map(t => t.trim().replace(/^#/, ''))
        .filter(t => t.length > 1);
      
      currentAula.tags = Array.from(new Set([...currentAula.tags, ...tagsExtraidas]));
      continue;
    }

    // 3. Detectar bullet point de tópico
    const bulletMatch = line.match(bulletRegex);
    if (bulletMatch) {
      let content = bulletMatch[1].trim();

      // Extrair "Tags gerais: ..." caso venham no final da linha do último tópico
      const inlineTagsMatch = content.match(inlineGeneralTagsRegex);
      if (inlineTagsMatch) {
        const inlineTagsExtraidas = inlineTagsMatch[1]
          .split(/[,;#]+/)
          .map(t => t.trim().replace(/^#/, ''))
          .filter(t => t.length > 1);
        currentAula.tags = Array.from(new Set([...currentAula.tags, ...inlineTagsExtraidas]));
        content = content.slice(0, inlineTagsMatch.index).trim();
      }

      // Detectar checkbox de tarefa Markdown ([x] ou [ ])
      let taskConcluido = false;
      const taskBoxMatch = content.match(/^\[([ xX])\]\s+/);
      if (taskBoxMatch) {
        taskConcluido = taskBoxMatch[1].toLowerCase() === 'x';
        content = content.replace(/^\[([ xX])\]\s+/, '');
      }

      // Extrair faixas de páginas
      let pagInicio: number | undefined = undefined;
      let pagFim: number | undefined = undefined;

      const pageRangeMatch = content.match(pageRangeRegex);
      if (pageRangeMatch) {
        pagInicio = parseInt(pageRangeMatch[1] || pageRangeMatch[3] || pageRangeMatch[5], 10);
        pagFim = parseInt(pageRangeMatch[2] || pageRangeMatch[4] || pageRangeMatch[6], 10);
        content = content.replace(pageRangeMatch[0], ' ');
      } else {
        const singlePageMatch = content.match(singlePageRegex);
        if (singlePageMatch) {
          pagInicio = parseInt(singlePageMatch[1] || singlePageMatch[2] || singlePageMatch[3], 10);
          content = content.replace(singlePageMatch[0], ' ');
        }
      }

      // Extrair hashtags
      const tagsTopico: string[] = [];
      let hashMatch: RegExpExecArray | null;
      while ((hashMatch = hashtagRegex.exec(content)) !== null) {
        const cleanTag = hashMatch[1].trim();
        if (cleanTag) tagsTopico.push(cleanTag);
      }
      content = content.replace(hashtagRegex, ' ');

      // Limpar título do tópico (incluindo possíveis numerações redundantes após bullets como '1.1.1' ou '1)')
      const tituloLimpo = content
        .replace(/^(?:\d+(?:\.\d+)+|\d+[.)]|\d+\s*[-–—])\s*/, '')
        .replace(/^[:–—-]\s*/, '')
        .replace(/[-–—:]$/, '')
        .replace(/\s+/g, ' ')
        .trim();

      if (tituloLimpo && !isTopicoDescartavel(tituloLimpo)) {
        currentAula.topicos.push({
          id: `topico_${currentAula.numero}_${topicoOrdem}_${Math.random().toString(36).substring(2, 7)}`,
          ordem: topicoOrdem++,
          titulo: tituloLimpo,
          paginaInicio: pagInicio,
          paginaFim: pagFim,
          tags: tagsTopico,
          concluido: taskConcluido
        });
      }
    }
  }

  return parsedAulas.filter(a => a.topicos.length > 0 || (a.tags && a.tags.length > 0));
}

/**
 * Converte tópicos estruturados de volta para formato de texto/Markdown editável
 */
export function formatarTopicosParaMarkdown(aula: { numero: number; titulo?: string; tags?: string[]; topicos?: TopicoAula[] }): string {
  let md = `# Aula ${aula.numero.toString().padStart(2, '0')}${aula.titulo ? `: ${aula.titulo}` : ''}\n`;
  if (aula.tags && aula.tags.length > 0) {
    md += `Tags gerais: ${aula.tags.join(', ')}\n`;
  }
  md += '\n';

  const topicos = aula.topicos || [];
  if (topicos.length === 0) {
    md += `- [Páginas 1-10] Tópico introdutório #conceito\n`;
  } else {
    topicos.forEach(t => {
      let pagStr = '';
      if (t.paginaInicio !== undefined && t.paginaFim !== undefined) {
        pagStr = `[Páginas ${t.paginaInicio}-${t.paginaFim}] `;
      } else if (t.paginaInicio !== undefined) {
        pagStr = `[Página ${t.paginaInicio}] `;
      }
      const tagsStr = t.tags && t.tags.length > 0 ? ' ' + t.tags.map(tag => `#${tag}`).join(' ') : '';
      md += `- ${pagStr}${t.titulo}${tagsStr}\n`;
    });
  }

  return md.trim();
}
