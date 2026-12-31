import React, { useState, useRef } from 'react';
import { Materia, Aula, TopicoAula, StatusAula } from '../types';
import { 
  X, 
  Upload, 
  FileText, 
  Check, 
  CheckCircle, 
  AlertTriangle, 
  Loader2, 
  Sparkles, 
  Copy, 
  ChevronDown, 
  ChevronUp, 
  BookOpen, 
  Layers, 
  Tag, 
  Info,
  RefreshCw,
  ArrowRight,
  RotateCcw,
  Wand2,
  GraduationCap
} from 'lucide-react';
import { parseNotebookLMSumario, ParsedAulaSumario } from '../utils/sumarioParser';
import { registrarConsumoTokens } from '../utils/geminiTokenTracker';

interface ModalIndexacaoAulasProps {
  isOpen: boolean;
  onClose: () => void;
  materia: Materia;
  onSalvarAulasIndexadas: (materiaId: string, aulasAtualizadas: Aula[], gradeCustomizada?: boolean) => Promise<boolean | void> | void;
  professorInicial?: string;
}

interface PdfFileItem {
  id: string;
  file: File;
  nome: string;
  tamanho: string;
  aulaNumero?: number;
  status: 'pendente' | 'lendo_pdf' | 'extraindo_ia' | 'concluido' | 'erro';
  mensagemErro?: string;
  textoExtraido?: string;
  resultado?: {
    aulaNumero: number;
    titulo: string;
    tags: string[];
    topicos: TopicoAula[];
  };
}

function normalizarTituloTopico(titulo: string): string {
  return String(titulo || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Preserva progresso (id, concluido e métricas de questões) de tópicos equivalentes
 * ao re-indexar uma aula, evitando perda de dados já estudados quando o título corresponde
 * ou quando a aula inteira já estava marcada como Concluída.
 */
function mesclarProgressoTopicosReindexados(
  novosTopicos: TopicoAula[],
  topicosAntigos?: TopicoAula[],
  aulaConcluida?: boolean
): TopicoAula[] {
  const antigos = Array.isArray(topicosAntigos) ? topicosAntigos : [];
  const usados = new Set<string>();

  return (novosTopicos || []).map((novo) => {
    const normNovo = normalizarTituloTopico(novo.titulo);
    let match: TopicoAula | undefined;

    if (normNovo.length > 0 && antigos.length > 0) {
      // 1. Correspondência exata normalizada ou inclusão direta (>= 8 chars)
      match = antigos.find((oldT) => {
        if (usados.has(oldT.id)) return false;
        const normOld = normalizarTituloTopico(oldT.titulo);
        if (!normOld) return false;
        if (normOld === normNovo) return true;
        if (normNovo.length >= 8 && normOld.length >= 8) {
          return normOld.includes(normNovo) || normNovo.includes(normOld);
        }
        return false;
      });

      // 2. Sobreposição de palavras relevantes (>= 60%)
      if (!match) {
        const wordsNovo = new Set(normNovo.split(' ').filter((w) => w.length >= 3));
        if (wordsNovo.size >= 2) {
          let bestScore = 0;
          for (const oldT of antigos) {
            if (usados.has(oldT.id)) continue;
            const wordsOld = new Set(normalizarTituloTopico(oldT.titulo).split(' ').filter((w) => w.length >= 3));
            if (wordsOld.size === 0) continue;
            let inter = 0;
            wordsNovo.forEach((w) => {
              if (wordsOld.has(w)) inter++;
            });
            const union = new Set([...wordsNovo, ...wordsOld]).size;
            const jaccard = union > 0 ? inter / union : 0;
            if (jaccard >= 0.6 && jaccard > bestScore) {
              bestScore = jaccard;
              match = oldT;
            }
          }
        }
      }
    }

    if (match) {
      usados.add(match.id);
      return {
        ...novo,
        id: match.id,
        concluido: Boolean(match.concluido || aulaConcluida || novo.concluido),
        questoesResolvidas: match.questoesResolvidas ?? novo.questoesResolvidas,
        questoesAcertadas: match.questoesAcertadas ?? novo.questoesAcertadas,
        questoesErradas: match.questoesErradas ?? novo.questoesErradas,
      };
    }

    return {
      ...novo,
      concluido: Boolean(aulaConcluida || novo.concluido),
    };
  });
}

export default function ModalIndexacaoAulas({
  isOpen,
  onClose,
  materia,
  onSalvarAulasIndexadas,
  professorInicial
}: ModalIndexacaoAulasProps) {
  const [abaAtiva, setAbaAtiva] = useState<'upload' | 'notebooklm'>('upload');

  // Múltiplos professores
  const professoresDisponiveis = React.useMemo(() => {
    const profs = new Set<string>();
    materia.aulas.forEach(a => {
      if (a.professor) profs.add(a.professor);
    });
    return Array.from(profs);
  }, [materia]);

  const [professorAlvo, setProfessorAlvo] = useState<string>(() => {
    if (professorInicial && professoresDisponiveis.includes(professorInicial)) {
      return professorInicial;
    }
    return 'todos';
  });

  // Estado Aba 1: Upload de PDFs
  const [arquivosPdf, setArquivosPdf] = useState<PdfFileItem[]>([]);
  const [processandoPdfs, setProcessandoPdfs] = useState(false);
  const [pdfProgressoTotal, setPdfProgressoTotal] = useState({ atual: 0, total: 0 });
  const [erroGeralPdf, setErroGeralPdf] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Estado Aba 2: NotebookLM / Markdown
  const [markdownInput, setMarkdownInput] = useState('');
  const [aulaEspecificaFallback, setAulaEspecificaFallback] = useState<number | 'auto'>('auto');
  const [aulasParsedMarkdown, setAulasParsedMarkdown] = useState<(ParsedAulaSumario & { atualizarTitulo?: boolean })[]>([]);
  const [substituirGradeCompleta, setSubstituirGradeCompleta] = useState<boolean>(false);
  const [copiadoPrompt, setCopiadoPrompt] = useState(false);
  const [msgSucessoMarkdown, setMsgSucessoMarkdown] = useState<string | null>(null);

  // Conciliação Semântica e Ajustes
  const [conciliandoGemini, setConciliandoGemini] = useState(false);
  const [salvandoSync, setSalvandoSync] = useState(false);
  const [manualShiftOffset, setManualShiftOffset] = useState<number>(0);
  const [geminiDiagnostico, setGeminiDiagnostico] = useState<string | null>(null);
  const [geminiDeslocamento, setGeminiDeslocamento] = useState<number | null>(null);

  // Estado de acordões de visualização prévia
  const [aulasExpandidas, setAulasExpandidas] = useState<{ [key: string]: boolean }>({});

  if (!isOpen) return null;

  const toggleExpandirAula = (key: string | number) => {
    const k = String(key);
    setAulasExpandidas(prev => ({ ...prev, [k]: !prev[k] }));
  };

  const PROMPT_MESTRE_NOTEBOOKLM = `Aja como um analista pedagógico de elite especializado em concursos públicos de alto nível (Auditor do TCU / Estratégia Concursos).
Analise todos os PDFs anexados e gere o sumário estruturado de cada aula no seguinte formato padrão em Markdown.

IDENTIFICAÇÃO DO PROFESSOR (MUITO IMPORTANTE):
Extraia o nome do professor responsável a partir da capa, cabeçalho ou rodapé dos PDFs (ex: Prof. Fábio Ramos, Prof. João Trindade, Prof. Herbert Almeida, Prof. Antônio Daud Jr).
Se você estiver indexando aulas de professores diferentes no mesmo caderno de notas, insira a linha "Professor: [Nome]" antes do início das aulas de cada professor.

EXEMPLO DE FORMATO ESPERADO:

Professor: [Nome do Professor 1]

# Aula 00: [Título Temático da Aula]
- [Páginas 1-15] Conceitos Iniciais e Regime Jurídico #conceito #doutrina
- [Páginas 16-32] Princípios Constitucionais Aplicáveis #principios #cf88
- [Páginas 33-45] Jurisprudência Consolidada do TCU #jurisprudencia #sumula
Tags gerais: direito público, controle da administração, cf88

# Aula 01: [Título Temático da Aula]
- [Páginas 1-20] Sujeitos Passivos e Jurisdição #jurisdicao #competencia
- [Páginas 21-40] Processo e Procedimento no TCU #rito #processo
Tags gerais: tomada de contas, julgamento de contas

Professor: [Nome do Professor 2 - se houver outro professor na matéria]

# Aula 01: [Título Temático da Aula do Segundo Professor]
- [Páginas 1-18] Tópicos Iniciais do Segundo Professor #doutrina
Tags gerais: conceitos fundamentais

Instruções:
- Ignore seções secundárias como "Lista de Questões", "Gabarito", "Questões Comentadas" ou "Considerações Finais".
- Mantenha apenas tópicos de conteúdo teórico substantivo.
- Inclua faixas de páginas entre colchetes [Páginas X-Y] se estiverem indicadas no sumário do PDF.
- Adicione hashtags relevantes para cada tópico (#tag).`;

  const copiarPromptMestre = () => {
    navigator.clipboard.writeText(PROMPT_MESTRE_NOTEBOOKLM);
    setCopiadoPrompt(true);
    setTimeout(() => setCopiadoPrompt(false), 2500);
  };

  // --- Funções da Aba 1 (PDF) ---
  const handleSelecionarArquivos = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const filesArray = Array.from(e.target.files) as File[];
    const novosArquivos: PdfFileItem[] = filesArray.map((file: File) => {
      // Tentar identificar o número da aula pelo nome do arquivo
      let numDetectado: number | undefined = undefined;
      const match = file.name.match(/(?:aula|aula\s*[-_]?\s*|[^\d]0*)(\d{1,2})(?:\.pdf|$|[-_\s])/i);
      if (match) {
        numDetectado = parseInt(match[1], 10);
      }
      return {
        id: `pdf_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        file,
        nome: file.name,
        tamanho: `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
        aulaNumero: numDetectado,
        status: 'pendente'
      };
    });

    setArquivosPdf(prev => [...prev, ...novosArquivos]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removerArquivo = (id: string) => {
    setArquivosPdf(prev => prev.filter(a => a.id !== id));
  };

  const extrairTextoPaginasIniciais = async (file: File, maxPages = 6): Promise<{ texto: string; aulaNumeroDetectado?: number }> => {
    const pdfjs = (await import('pdfjs-dist')) as any;
    if (!pdfjs.GlobalWorkerOptions.workerSrc) {
      try {
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.mjs',
          import.meta.url
        ).toString();
      } catch {
        pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version || '6.0.227'}/build/pdf.worker.min.mjs`;
      }
    }

    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({ data: buffer });
    const pdfDoc = await loadingTask.promise;
    const pagesToRead = Math.min(maxPages, pdfDoc.numPages);

    let fullText = '';
    for (let i = 1; i <= pagesToRead; i++) {
      const page = await pdfDoc.getPage(i);
      const content = await page.getTextContent();
      const pageText = (content.items as any[]).map((item: any) => item.str).join(' ');
      fullText += `--- PÁGINA ${i} ---\n` + pageText + '\n\n';
    }

    // Tentar detectar número da aula
    let aulaNumero: number | undefined = undefined;
    const fileNameMatch = file.name.match(/(?:aula|aula\s*[-_]?\s*|[^\d]0*)(\d{1,2})(?:\.pdf|$|[-_\s])/i);
    if (fileNameMatch) {
      aulaNumero = parseInt(fileNameMatch[1], 10);
    } else {
      const textMatch = fullText.match(/Aula\s+(\d{1,2})/i);
      if (textMatch) {
        aulaNumero = parseInt(textMatch[1], 10);
      }
    }

    return { texto: fullText, aulaNumeroDetectado: aulaNumero };
  };

  const iniciarProcessamentoPdfs = async () => {
    if (arquivosPdf.length === 0) return;
    setProcessandoPdfs(true);
    setErroGeralPdf(null);
    setPdfProgressoTotal({ atual: 0, total: arquivosPdf.length });

    for (let i = 0; i < arquivosPdf.length; i++) {
      const item = arquivosPdf[i];
      if (item.status === 'concluido') {
        setPdfProgressoTotal(prev => ({ ...prev, atual: prev.atual + 1 }));
        continue;
      }

      try {
        // 1. Lendo páginas iniciais em memória
        setArquivosPdf(prev => prev.map(a => a.id === item.id ? { ...a, status: 'lendo_pdf' } : a));
        const { texto, aulaNumeroDetectado } = await extrairTextoPaginasIniciais(item.file, 6);
        const numeroFinal = item.aulaNumero !== undefined ? item.aulaNumero : aulaNumeroDetectado;

        // 2. Chamando Gemini para estruturar tópicos
        setArquivosPdf(prev => prev.map(a => a.id === item.id ? { ...a, status: 'extraindo_ia', aulaNumero: numeroFinal, textoExtraido: texto } : a));
        
        const userApiKey = localStorage.getItem('superestrategico_user_gemini_api_key') || '';
        const headers: Record<string, string> = {
          'Content-Type': 'application/json'
        };
        if (userApiKey) {
          headers['x-gemini-api-key'] = userApiKey;
        }

        const response = await fetch('/api/extrair-sumario', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            texto,
            aulaNumero: numeroFinal,
            materiaNome: materia.nome
          })
        });

        const data = await response.json();
        if (!response.ok || !data.success) {
          throw new Error(data.error || 'Falha ao extrair sumário com IA.');
        }

        const resultado = data.resultado;
        
        // Registrar consumo de tokens estimado/rastreado
        try {
          registrarConsumoTokens({
            feature: 'edital',
            featureName: `Indexação Sumário PDF (Aula ${resultado.aulaNumero ?? numeroFinal ?? '?'})`,
            model: resultado?.modeloUtilizado || 'gemini-2.5-flash',
            promptTokens: Math.ceil((texto.length / 4) + 200),
            candidatesTokens: Math.ceil(JSON.stringify(resultado).length / 4)
          });
        } catch (tokenErr) {
          console.warn('[ModalIndexacaoAulas] Erro ao registrar log de tokens:', tokenErr);
        }

        setArquivosPdf(prev => prev.map(a => a.id === item.id ? {
          ...a,
          status: 'concluido',
          aulaNumero: resultado.aulaNumero ?? numeroFinal ?? 0,
          textoExtraido: texto,
          resultado: {
            aulaNumero: resultado.aulaNumero ?? numeroFinal ?? 0,
            titulo: resultado.titulo || `Aula ${resultado.aulaNumero}`,
            tags: resultado.tags || [],
            topicos: resultado.topicos || []
          }
        } : a));

      } catch (err: any) {
        console.error(`Erro ao processar ${item.nome}:`, err);
        setArquivosPdf(prev => prev.map(a => a.id === item.id ? {
          ...a,
          status: 'erro',
          mensagemErro: err.message || 'Erro inesperado'
        } : a));
      } finally {
        setPdfProgressoTotal(prev => ({ ...prev, atual: prev.atual + 1 }));
      }
    }

    setProcessandoPdfs(false);
  };

  const aplicarResultadosPdfs = async () => {
    const itensConcluidos = arquivosPdf.filter(a => a.status === 'concluido' && a.resultado);
    if (itensConcluidos.length === 0) {
      alert('Nenhum PDF foi processado com sucesso ainda.');
      return;
    }

    setSalvandoSync(true);
    try {
      const novasAulas = [...materia.aulas];

      for (const item of itensConcluidos) {
        const res = item.resultado!;
        const idx = novasAulas.findIndex(a => a.numero === res.aulaNumero);

        if (idx >= 0) {
          // Atualizar aula existente preservando progresso de tópicos correspondentes
          const aulaAntiga = novasAulas[idx];
          const topicosMesclados = mesclarProgressoTopicosReindexados(
            res.topicos,
            aulaAntiga.topicos,
            aulaAntiga.status === StatusAula.Concluido
          );
          novasAulas[idx] = {
            ...aulaAntiga,
            topicos: topicosMesclados,
            tags: Array.from(new Set([...(aulaAntiga.tags || []), ...res.tags])),
            sumarioRaw: item.textoExtraido || aulaAntiga.sumarioRaw
          };
        } else {
          // Criar aula nova
          novasAulas.push({
            id: `${materia.id.toUpperCase()}_${String(res.aulaNumero).padStart(2, '0')}`,
            numero: res.aulaNumero,
            titulo: res.titulo || `Aula ${String(res.aulaNumero).padStart(2, '0')}`,
            status: StatusAula.NaoIniciado,
            questoesResolvidas: 0,
            questoesAcertadas: 0,
            questoesErradas: 0,
            horasEstudadas: 0,
            topicos: res.topicos,
            tags: res.tags,
            sumarioRaw: item.textoExtraido
          });
        }
      }

      // Ordenar por número
      novasAulas.sort((a, b) => a.numero - b.numero);

      await onSalvarAulasIndexadas(materia.id, novasAulas);
      onClose();
    } catch (err: any) {
      console.error('Erro ao salvar resultados de PDFs:', err);
      alert(`Erro ao salvar tópicos no banco de dados: ${err.message || err}`);
    } finally {
      setSalvandoSync(false);
    }
  };

  // --- Funções da Aba 2 (Markdown / NotebookLM) ---
  const conciliarComGemini = async () => {
    if (!markdownInput || markdownInput.trim().length < 10) {
      alert('Por favor, cole o texto do Markdown gerado pelo NotebookLM antes de conciliar.');
      return;
    }

    setConciliandoGemini(true);
    setMsgSucessoMarkdown(null);
    setGeminiDiagnostico(null);
    setGeminiDeslocamento(null);

    try {
      const userApiKey = 
        localStorage.getItem('superestrategico_user_gemini_api_key') || 
        localStorage.getItem('gemini_api_key') || 
        localStorage.getItem('GEMINI_API_KEY') || 
        '';
      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };
      if (userApiKey) {
        headers['x-gemini-api-key'] = userApiKey;
      }

      const aulasAlvo = professorAlvo !== 'todos'
        ? materia.aulas.filter(a => a.professor === professorAlvo)
        : materia.aulas;

      const response = await fetch('/api/conciliar-notebooklm', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          materiaId: materia.id,
          materiaNome: professorAlvo !== 'todos' ? `${materia.nome} (${professorAlvo})` : materia.nome,
          materiaSigla: materia.sigla,
          textoMarkdown: markdownInput,
          aulasCadastradas: aulasAlvo.map(a => ({
            id: a.id,
            numero: a.numero,
            titulo: a.titulo,
            professor: a.professor,
            modulo: a.modulo,
            subtopicos: a.topicos?.map(t => t.titulo) || [],
            tags: a.tags || []
          }))
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        let errorMsg = `Erro ${response.status} ao conectar com o servidor.`;
        try {
          const parsedErr = JSON.parse(errorText);
          if (parsedErr.error) errorMsg = parsedErr.error;
        } catch {
          if (response.status === 504) {
            errorMsg = "Tempo limite esgotado (504 Gateway Timeout). O texto é muito longo para conciliar em uma única chamada. Tente conciliar com menos aulas por vez.";
          } else if (response.status === 502) {
            errorMsg = "Serviço temporariamente indisponível (502 Bad Gateway). O servidor está reiniciando ou sobrecarregado.";
          } else if (errorText.includes("<title>")) {
            const titleMatch = errorText.match(/<title>(.*?)<\/title>/i);
            if (titleMatch) errorMsg = `${titleMatch[1]} (HTTP ${response.status})`;
          }
        }
        throw new Error(errorMsg);
      }

      let data: any;
      try {
        data = await response.json();
      } catch {
        throw new Error("O servidor retornou uma resposta inválida que não pôde ser interpretada como JSON.");
      }

      if (!data.success) {
        throw new Error(data.error || 'Falha ao conciliar sumário com Gemini.');
      }

      const resultado = data.resultado;

      // Registrar consumo de tokens
      try {
        registrarConsumoTokens({
          feature: 'edital',
          featureName: `Conciliação NotebookLM (${materia.sigla})`,
          model: resultado?.modeloUtilizado || 'gemini-2.5-flash',
          promptTokens: Math.ceil((markdownInput.length / 4) + 600),
          candidatesTokens: Math.ceil(JSON.stringify(resultado).length / 4)
        });
      } catch (tokenErr) {
        console.warn('[ModalIndexacaoAulas] Erro ao registrar log de tokens:', tokenErr);
      }

      setGeminiDiagnostico(resultado.diagnostico || 'Conciliação semântica concluída.');
      setGeminiDeslocamento(typeof resultado.deslocamentoGeral === 'number' ? resultado.deslocamentoGeral : 0);

      const parsedLocalFallback = parseNotebookLMSumario(markdownInput);
      const profGeralLocal = parsedLocalFallback.find(p => p.professorDetectado || p.professor)?.professorDetectado
        || parsedLocalFallback.find(p => p.professor)?.professor;

      const isFullGradeReplace = (resultado.aulas || []).length >= 3;
      const aulasMapeadas = (resultado.aulas || []).map((a: any, idx: number) => {
        const localMatch = parsedLocalFallback[idx]
          || parsedLocalFallback.find(p => p.numeroDetectadoTexto === a.numeroDetectadoTexto);
        const profEfetivo = a.professorDetectado
          || a.professor
          || localMatch?.professorDetectado
          || localMatch?.professor
          || profGeralLocal
          || (professorAlvo !== 'todos' ? professorAlvo : undefined);

        const isNova = a.aulaIdDestino === 'nova';
        const cadastrada = !isNova 
          ? (materia.aulas.find(cad => a.aulaIdDestino && cad.id === a.aulaIdDestino) ||
             materia.aulas.find(cad => (profEfetivo ? cad.professor === profEfetivo : true) && cad.numero === a.aulaNumeroDestino) ||
             materia.aulas.find(cad => cad.numero === a.aulaNumeroDestino))
          : undefined;
        const cadTitulo = isNova ? undefined : (a.aulaCadastradaTitulo || cadastrada?.titulo);
        const detTitulo = a.tituloDetectadoTexto || (a.numeroDetectadoTexto !== undefined ? `Aula ${String(a.numeroDetectadoTexto).padStart(2, '0')}` : undefined);
        const sugTitulo = a.tituloSugerido || a.titulo;

        return {
          ...a,
          professorDetectado: profEfetivo,
          professor: profEfetivo,
          aulaCadastradaTitulo: cadTitulo,
          tituloDetectadoTexto: detTitulo,
          tituloSugerido: sugTitulo,
          titulo: isNova ? (sugTitulo || detTitulo || a.titulo) : (cadTitulo || sugTitulo || a.titulo),
          normasEConceitosChave: a.normasEConceitosChave || [],
          atualizarTitulo: isNova || isFullGradeReplace
        };
      });

      setSubstituirGradeCompleta(isFullGradeReplace);
      setAulasParsedMarkdown(aulasMapeadas);

      if (aulasMapeadas.length > 0) {
        setMsgSucessoMarkdown(`${aulasMapeadas.length} aula(s) conciliada(s) via Gemini com ${aulasMapeadas.reduce((acc: number, item: any) => acc + (item.topicos?.length || 0), 0)} tópicos!`);
        setAulasExpandidas({ 'aula_0': true });
      } else {
        alert('Nenhuma aula foi identificada pelo Gemini na resposta.');
      }
    } catch (err: any) {
      console.warn('Erro na conciliação com Gemini (ativando fallback local):', err);
      const errMsg = err?.message || '';
      const isRecoverableWithLocalFallback =
        /fetch failed|Failed to fetch|EAI_AGAIN|ETIMEDOUT|ECONNRESET|ENOTFOUND|NetworkError|Tempo limite|404|429|500|502|503|504|not found|quota|limit|overloaded|unavailable|Falha na cadeia Gemini|Erro [45]\d{2}/i.test(errMsg);
      if (isRecoverableWithLocalFallback) {
        processarMarkdownLocal();
        setGeminiDiagnostico(
          `O Gemini ficou temporariamente indisponível (${errMsg || 'falha de rede/modelo/cota'}), mas o parser local processou todas as aulas e tópicos do NotebookLM com segurança. Revise abaixo e clique em Salvar.`
        );
      } else {
        alert(`Erro na conciliação com Gemini: ${errMsg || 'Verifique sua conexão ou chave de API'}`);
      }
    } finally {
      setConciliandoGemini(false);
    }
  };

  const processarMarkdownLocal = () => {
    if (!markdownInput.trim()) return;
    const fallback = aulaEspecificaFallback === 'auto' ? undefined : aulaEspecificaFallback;
    const aulasAlvo = professorAlvo !== 'todos'
      ? materia.aulas.filter(a => a.professor === professorAlvo)
      : materia.aulas;
    const menorNum = aulasAlvo.length > 0 ? Math.min(...aulasAlvo.map(a => a.numero)) : 1;
    const offsetEfetivo = manualShiftOffset !== 0 ? manualShiftOffset : (professorAlvo !== 'todos' && menorNum > 1 ? (menorNum - 1) : 0);

    const parsed = parseNotebookLMSumario(markdownInput, fallback, offsetEfetivo);
    const isFullGradeReplace = parsed.length >= 3;

    // Agrupar professores detectados para evitar colisão quando 2+ professores começam na Aula 00
    const profsOrdem: string[] = [];
    for (const p of parsed) {
      const pName = p.professorDetectado || p.professor || (professorAlvo !== 'todos' ? professorAlvo : '');
      if (pName && !profsOrdem.includes(pName)) {
        profsOrdem.push(pName);
      }
    }
    const multiProfNoTexto = profsOrdem.length > 1;
    const baseOffsetPorProf = new Map<string, number>();

    if (multiProfNoTexto) {
      let cursor = 0;
      for (const pName of profsOrdem) {
        baseOffsetPorProf.set(pName, cursor);
        const maxNoBloco = parsed
          .filter(item => (item.professorDetectado || item.professor) === pName)
          .reduce((mx, item) => Math.max(mx, Math.floor(item.numero)), 0);
        cursor += maxNoBloco + 1;
      }
    } else if (profsOrdem.length === 1) {
      const pName = profsOrdem[0];
      const aulasDoProf = materia.aulas.filter(a => a.professor === pName);
      if (aulasDoProf.length > 0) {
        const minDoProf = Math.min(...aulasDoProf.map(a => a.numero));
        const minNoTexto = Math.min(...parsed.map(a => Math.floor(a.numero)));
        baseOffsetPorProf.set(pName, Math.max(0, minDoProf - minNoTexto));
      } else {
        const aulasOutros = materia.aulas.filter(a => a.professor && a.professor !== pName);
        if (aulasOutros.length > 0) {
          const maxOutro = Math.max(...aulasOutros.map(a => Math.floor(a.numero)));
          baseOffsetPorProf.set(pName, maxOutro + 1);
        }
      }
    }

    // Vincular com as aulas cadastradas da matéria sem colidir professores
    const mapped = parsed.map(p => {
      let cadastrada: Aula | undefined = undefined;
      const profName = p.professorDetectado || p.professor || (professorAlvo !== 'todos' ? professorAlvo : undefined);
      const profOffset = profName ? (baseOffsetPorProf.get(profName) || 0) : 0;
      const numSequencial = p.numero + profOffset;
      const numOriginalPdf = p.numeroDetectadoTexto !== undefined ? p.numeroDetectadoTexto : p.numero;
      const baseNOrig = Number.isInteger(numOriginalPdf) ? numOriginalPdf : Math.floor(numOriginalPdf);
      const nOrigStr = String(baseNOrig).padStart(2, '0');
      const tituloOriginalLimpo = (p.tituloDetectadoTexto || p.titulo || '').replace(/^Aula\s+\d+(?:\.\d+)?(?:\s*\([^)]+\))?\s*[-:–—]\s*/i, '').trim();
      const tituloComNumeroPdf = tituloOriginalLimpo
        ? `Aula ${nOrigStr}${!Number.isInteger(numOriginalPdf) && Math.round((numOriginalPdf - baseNOrig) * 10) === 5 ? ' (Adendo)' : ''} - ${tituloOriginalLimpo}`
        : `Aula ${nOrigStr}`;

      if (profName) {
        const aulasDoProf = materia.aulas.filter(a => a.professor === profName);
        if (aulasDoProf.length > 0) {
          cadastrada = aulasDoProf.find(a => a.numero === numSequencial) || aulasDoProf.find(a => a.numero === p.numero);
          if (!cadastrada) {
            const menorDoProf = Math.min(...aulasDoProf.map(a => a.numero));
            if (menorDoProf > 0) {
              const numDeslocado = menorDoProf + numOriginalPdf;
              cadastrada = aulasDoProf.find(a => a.numero === numDeslocado);
            }
          }
        }
      } else if (!multiProfNoTexto) {
        cadastrada = materia.aulas.find(a => a.numero === numSequencial);
      }

      const cadTitulo = cadastrada?.titulo;
      const finalDestinoNum = cadastrada ? cadastrada.numero : numSequencial;

      return {
        ...p,
        numero: finalDestinoNum,
        aulaNumeroDestino: finalDestinoNum,
        aulaIdDestino: cadastrada ? cadastrada.id : 'nova',
        aulaCadastradaTitulo: cadTitulo,
        tituloDetectadoTexto: tituloComNumeroPdf,
        tituloSugerido: tituloComNumeroPdf,
        professor: profName,
        professorDetectado: profName,
        normasEConceitosChave: p.normasEConceitosChave || [],
        confianca: cadastrada ? ('alta' as const) : ('media' as const),
        justificativa: cadastrada 
          ? `Mapeado para ${cadastrada.id}${cadastrada.professor ? ` (${cadastrada.professor})` : ''}.`
          : `Aula ${nOrigStr} (${profName || materia.sigla}) → posição sequencial #${finalDestinoNum}.`,
        titulo: cadTitulo || tituloComNumeroPdf,
        atualizarTitulo: isFullGradeReplace
      };
    });

    setSubstituirGradeCompleta(isFullGradeReplace);
    setAulasParsedMarkdown(mapped);
    setGeminiDiagnostico(null);
    setGeminiDeslocamento(offsetEfetivo);

    if (mapped.length > 0) {
      setMsgSucessoMarkdown(`${mapped.length} aula(s) identificada(s) localmente (${offsetEfetivo !== 0 ? `com shift ${offsetEfetivo > 0 ? `+${offsetEfetivo}` : offsetEfetivo}` : 'sem shift'}) com ${mapped.reduce((acc, a) => acc + a.topicos.length, 0)} tópicos no total!`);
      setAulasExpandidas({ 'aula_0': true });
    } else {
      setMsgSucessoMarkdown(null);
      alert('Nenhum tópico ou aula identificada no texto fornecido. Verifique a formatação do Markdown.');
    }
  };

  const aplicarShiftEmLote = (delta: number) => {
    setAulasParsedMarkdown(prev => prev.map(a => {
      const numAtual = a.aulaNumeroDestino !== undefined ? a.aulaNumeroDestino : a.numero;
      const novoNum = Math.max(0, numAtual + delta);
      const cadastrada = materia.aulas.find(cad => cad.numero === novoNum);
      return {
        ...a,
        numero: novoNum,
        aulaNumeroDestino: novoNum,
        aulaIdDestino: cadastrada ? cadastrada.id : (a.aulaIdDestino === 'descartar' ? 'descartar' : 'nova'),
        aulaCadastradaTitulo: cadastrada?.titulo,
        confianca: 'media' as const,
        justificativa: `Ajuste manual em lote (${delta > 0 ? `+${delta}` : delta} aula).`
      };
    }));
  };

  const resetarParaOriginal = () => {
    setAulasParsedMarkdown(prev => prev.map(a => {
      const numOrig = a.numeroDetectadoTexto !== undefined ? a.numeroDetectadoTexto : a.numero;
      const cadastrada = materia.aulas.find(cad => cad.numero === numOrig);
      return {
        ...a,
        numero: numOrig,
        aulaNumeroDestino: numOrig,
        aulaIdDestino: cadastrada ? cadastrada.id : 'nova',
        aulaCadastradaTitulo: cadastrada?.titulo,
        confianca: 'media' as const,
        justificativa: 'Resetado para a numeração original detectada no texto.'
      };
    }));
  };

  const handleChangeDestinoAula = (index: number, novoValor: string) => {
    setAulasParsedMarkdown(prev => {
      const atualizados = [...prev];
      const item = { ...atualizados[index] };

      if (novoValor === 'descartar') {
        item.aulaIdDestino = 'descartar';
      } else if (novoValor === 'nova') {
        item.aulaIdDestino = 'nova';
        item.aulaCadastradaTitulo = undefined;
        item.atualizarTitulo = true;
        const takenNumbers = new Set(materia.aulas.map(a => a.numero));
        atualizados.forEach((a, i) => {
          if (i !== index && a.aulaIdDestino !== 'descartar' && a.aulaNumeroDestino !== undefined) {
            takenNumbers.add(a.aulaNumeroDestino);
          }
        });
        const maxNum = takenNumbers.size > 0 ? Math.max(...Array.from(takenNumbers)) : -1;
        const novoNum = maxNum + 1;
        item.aulaNumeroDestino = novoNum;
        item.numero = novoNum;
        item.titulo = item.tituloSugerido || item.tituloDetectadoTexto || `Aula ${String(novoNum).padStart(2, '0')}`;
      } else {
        const cad = materia.aulas.find(a => a.id === novoValor);
        if (cad) {
          item.aulaIdDestino = cad.id;
          item.aulaNumeroDestino = cad.numero;
          item.numero = cad.numero;
          item.aulaCadastradaTitulo = cad.titulo;
          if (!item.atualizarTitulo) {
            item.titulo = cad.titulo;
          }
        }
      }

      atualizados[index] = item;
      return atualizados;
    });
  };

  const handleSetTituloFinal = (index: number, novoTitulo?: string, atualizar: boolean = true) => {
    if (!novoTitulo) return;
    setAulasParsedMarkdown(prev => {
      const atualizados = [...prev];
      atualizados[index] = {
        ...atualizados[index],
        titulo: novoTitulo,
        atualizarTitulo: atualizar
      };
      return atualizados;
    });
  };

  const handleEditTituloFinal = (index: number, novoTitulo: string) => {
    setAulasParsedMarkdown(prev => {
      const atualizados = [...prev];
      const cadTitulo = atualizados[index].aulaCadastradaTitulo;
      atualizados[index] = {
        ...atualizados[index],
        titulo: novoTitulo,
        atualizarTitulo: novoTitulo !== cadTitulo
      };
      return atualizados;
    });
  };

  const handleToggleAtualizarTitulo = (index: number) => {
    setAulasParsedMarkdown(prev => {
      const atualizados = [...prev];
      atualizados[index] = {
        ...atualizados[index],
        atualizarTitulo: !atualizados[index].atualizarTitulo
      };
      return atualizados;
    });
  };

  const aplicarResultadosMarkdown = async () => {
    const aulasParaSalvar = aulasParsedMarkdown.filter(a => a.aulaIdDestino !== 'descartar');
    if (aulasParaSalvar.length === 0) {
      alert('Nenhuma aula selecionada para salvar. Verifique se todas não foram descartadas.');
      return;
    }

    setSalvandoSync(true);
    setMsgSucessoMarkdown('Salvando tópicos e sincronizando no Supabase...');

    try {
      const novasAulas = [...materia.aulas];
      const idsTocadas = new Set<string>();

      for (const aulaParsed of aulasParaSalvar) {
        let idx = -1;
        const targetNum = aulaParsed.aulaNumeroDestino !== undefined ? aulaParsed.aulaNumeroDestino : aulaParsed.numero;
        const profNome = aulaParsed.professorDetectado || aulaParsed.professor;

        if (aulaParsed.aulaIdDestino && aulaParsed.aulaIdDestino !== 'nova') {
          idx = novasAulas.findIndex(a => a.id === aulaParsed.aulaIdDestino);
          if (idx < 0) {
            idx = novasAulas.findIndex(a => 
              (profNome ? a.professor === profNome : true) && a.numero === targetNum
            );
            if (idx < 0) {
              idx = novasAulas.findIndex(a => a.numero === targetNum);
            }
          }
        } else if (!aulaParsed.aulaIdDestino) {
          idx = novasAulas.findIndex(a => 
            (profNome ? a.professor === profNome : true) && a.numero === targetNum
          );
          if (idx < 0) {
            idx = novasAulas.findIndex(a => a.numero === targetNum);
          }
        }

        let numFinal = targetNum;
        if (
          aulaParsed.aulaIdDestino === 'nova' &&
          novasAulas.some(a => a.numero === numFinal && (idsTocadas.has(a.id) || (a.professor && profNome && a.professor !== profNome)))
        ) {
          const maxNum = novasAulas.reduce((max, a) => Math.max(max, Math.floor(a.numero)), 0);
          numFinal = maxNum + 1;
        }
        const fracDigit = Math.round((numFinal - Math.floor(numFinal)) * 10);
        const suffixMap: Record<number, string> = { 2: 'B', 3: 'C', 4: 'D', 5: 'A', 6: 'E', 7: 'F' };
        const numStr = Number.isInteger(numFinal)
          ? String(numFinal).padStart(2, '0')
          : `${String(Math.floor(numFinal)).padStart(2, '0')}${suffixMap[fracDigit] || 'X'}`;

        const topicosConvertidos: TopicoAula[] = aulaParsed.topicos.map(t => ({
          id: t.id || `topico_${numStr}_${t.ordem}_${Math.random().toString(36).substring(2, 7)}`,
          ordem: t.ordem,
          titulo: t.titulo,
          paginaInicio: t.paginaInicio,
          paginaFim: t.paginaFim,
          tags: t.tags || [],
          concluido: t.concluido ?? false
        }));

        const formatarTitulo = (numero: number, titulo?: string) => {
          const baseN = Number.isInteger(numero) ? numero : Math.floor(numero);
          const nStr = String(baseN).padStart(2, '0');
          const frac = Math.round((numero - baseN) * 10);
          if (!titulo) return Number.isInteger(numero) ? `Aula ${nStr}` : `Aula ${nStr} (Adendo)`;
          if (/^Aula\s+\d+(?:\.\d+)?(?:\s*\([^)]+\))?\s*[-:–—]/i.test(titulo.trim())) {
            return titulo.trim();
          }
          const tituloLimpo = titulo.replace(/^Aula\s+\d+(?:\.\d+)?(?:\s*\([^)]+\))?\s*[-:–—]\s*/i, '').trim();
          if (frac === 5 && !/adendo/i.test(tituloLimpo)) {
            return `Aula ${nStr} (Adendo) - ${tituloLimpo}`;
          }
          return `Aula ${nStr} - ${tituloLimpo}`;
        };

        const novoTituloDetectado = aulaParsed.tituloSugerido || aulaParsed.tituloDetectadoTexto || aulaParsed.titulo;

        if (idx >= 0) {
          // Preservação rigorosa de métricas históricas de estudo (horas, questões, status) e progresso de tópicos equivalentes
          const aulaAntiga = novasAulas[idx];
          const tituloFinal = aulaParsed.atualizarTitulo && novoTituloDetectado
            ? formatarTitulo(aulaAntiga.numero, novoTituloDetectado) 
            : aulaAntiga.titulo;
          const topicosMesclados = mesclarProgressoTopicosReindexados(
            topicosConvertidos,
            aulaAntiga.topicos,
            aulaAntiga.status === StatusAula.Concluido
          );

          novasAulas[idx] = {
            ...aulaAntiga,
            titulo: tituloFinal,
            topicos: topicosMesclados,
            tags: Array.from(new Set([...(aulaAntiga.tags || []), ...aulaParsed.tags])),
            sumarioRaw: aulaParsed.rawText || aulaParsed.sumarioRaw || aulaAntiga.sumarioRaw,
            professor: profNome || aulaAntiga.professor || (professorAlvo !== 'todos' ? professorAlvo : undefined)
          };
          idsTocadas.add(novasAulas[idx].id);
        } else {
          // Criação de nova aula seguindo a convenção ${materia.sigla}_${numero} (ex: CEX_00, CGE_01)
          const idCanonica = `${materia.sigla}_${numStr}`;
          const existingIdx = novasAulas.findIndex(a => a.id === idCanonica);
          let idNova = idCanonica;
          const novaAulaObj: Aula = {
            id: idNova,
            numero: numFinal,
            titulo: formatarTitulo(numFinal, novoTituloDetectado),
            status: StatusAula.NaoIniciado,
            questoesResolvidas: 0,
            questoesAcertadas: 0,
            questoesErradas: 0,
            horasEstudadas: 0,
            topicos: topicosConvertidos,
            tags: aulaParsed.tags,
            sumarioRaw: aulaParsed.rawText || aulaParsed.sumarioRaw,
            professor: profNome || (professorAlvo !== 'todos' ? professorAlvo : undefined)
          };

          if (existingIdx >= 0) {
            const aulaConflito = novasAulas[existingIdx];
            const semProgresso =
              (Number(aulaConflito.horasEstudadas) || 0) === 0 &&
              (Number(aulaConflito.questoesResolvidas) || 0) === 0 &&
              (!aulaConflito.status || aulaConflito.status === StatusAula.NaoIniciado);
            if (substituirGradeCompleta && semProgresso && !idsTocadas.has(idCanonica)) {
              // Em substituição completa de grade, reutiliza o ID canônico substituindo a aula antiga sem progresso
              novasAulas[existingIdx] = novaAulaObj;
            } else {
              idNova = `${materia.sigla}_${numStr}_${Math.random().toString(36).substring(2, 7)}`;
              novasAulas.push({ ...novaAulaObj, id: idNova });
            }
          } else {
            novasAulas.push(novaAulaObj);
          }
          idsTocadas.add(idNova);
        }
      }

      const profsNoBatch = new Set(
        aulasParaSalvar
          .map(a => a.professorDetectado || a.professor || (professorAlvo !== 'todos' ? professorAlvo : ''))
          .filter(Boolean)
      );
      const outrosProfsExistem = materia.aulas.some(a => a.professor && !profsNoBatch.has(a.professor));

      const aulasFinais = substituirGradeCompleta
        ? novasAulas.filter(a => {
            if (idsTocadas.has(a.id)) return true;
            // Se o usuário enviou apenas 1 professor de uma matéria multi-professor, preserva o outro professor intacto
            if (profsNoBatch.size === 1 && outrosProfsExistem && a.professor && !profsNoBatch.has(a.professor)) {
              return true;
            }
            // Nunca remove aulas que já possuam estudo registrado (horas, questões ou status diferente de Não Iniciado)
            const temProgresso =
              (Number(a.horasEstudadas) || 0) > 0 ||
              (Number(a.questoesResolvidas) || 0) > 0 ||
              (a.status && a.status !== StatusAula.NaoIniciado);
            return Boolean(temProgresso);
          })
        : novasAulas;

      aulasFinais.sort((a, b) => a.numero - b.numero);

      await onSalvarAulasIndexadas(materia.id, aulasFinais, substituirGradeCompleta);
      setMsgSucessoMarkdown('Tópicos salvos e sincronizados com sucesso no Supabase!');
      setTimeout(() => {
        onClose();
      }, 600);
    } catch (err: any) {
      console.error('Erro ao salvar resultados do Markdown:', err);
      alert(`Erro ao salvar tópicos no banco de dados: ${err.message || err}`);
    } finally {
      setSalvandoSync(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-[#0F172A] border border-[#1E293B] rounded-xl max-w-4xl w-[96vw] sm:w-full max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden">
        
        {/* Cabeçalho do Modal */}
        <div className="p-3.5 sm:p-5 border-b border-[#1E293B] flex items-start sm:items-center justify-between gap-3 bg-[#0C0E12]/50">
          <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
            <span className="text-xs font-black uppercase text-black px-2 py-1.5 rounded tracking-wide font-mono shrink-0 mt-0.5 sm:mt-0" style={{ backgroundColor: materia.cor }}>
              {materia.sigla}
            </span>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2 truncate">
                <span>Indexação e Tópicos</span>
                <Sparkles size={16} className="text-[#C5A059] shrink-0" />
              </h3>
              <p className="text-[11px] sm:text-xs text-[#94A3B8] line-clamp-1 sm:line-clamp-none">
                {materia.nome} • Extraia e tagueie o sumário das aulas
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center p-2 text-[#64748B] hover:text-white hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer shrink-0 touch-manipulation active:scale-95"
            aria-label="Fechar modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navegação por Abas */}
        <div className="flex border-b border-[#1E293B] bg-[#0C0E12]/30 px-3 sm:px-5 pt-2 sm:pt-3 gap-2 overflow-x-auto whitespace-nowrap no-scrollbar touch-pan-x">
          <button
            onClick={() => setAbaAtiva('upload')}
            className={`min-h-[42px] pb-2.5 sm:pb-3 px-3.5 sm:px-4 text-xs font-bold transition-all flex items-center gap-2 border-b-2 cursor-pointer shrink-0 touch-manipulation active:scale-95 ${
              abaAtiva === 'upload'
                ? 'border-[#C5A059] text-[#C5A059]'
                : 'border-transparent text-[#94A3B8] hover:text-white'
            }`}
          >
            <Upload size={14} />
            Upload PDFs (IA)
          </button>
          <button
            onClick={() => setAbaAtiva('notebooklm')}
            className={`min-h-[42px] pb-2.5 sm:pb-3 px-3.5 sm:px-4 text-xs font-bold transition-all flex items-center gap-2 border-b-2 cursor-pointer shrink-0 touch-manipulation active:scale-95 ${
              abaAtiva === 'notebooklm'
                ? 'border-[#C5A059] text-[#C5A059]'
                : 'border-transparent text-[#94A3B8] hover:text-white'
            }`}
          >
            <BookOpen size={14} />
            Importar NotebookLM (Zero Tokens)
          </button>
        </div>

        {/* Corpo do Modal com Scroll */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5 text-sm text-[#E2E8F0]">
          
          {/* ============================================================== */}
          {/* ABA 1: UPLOAD DE PDFS                                          */}
          {/* ============================================================== */}
          {abaAtiva === 'upload' && (
            <div className="space-y-4">
              <div className="bg-[#0C0E12] border border-blue-500/20 rounded-lg p-4 flex items-start gap-3 text-xs text-[#94A3B8]">
                <Info size={16} className="text-blue-400 shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <strong className="text-blue-300">Não precisa recortar com PDFsam:</strong> O sistema lê apenas as primeiras 6 páginas diretamente da memória do seu navegador em milissegundos, extrai o sumário oficial e utiliza o <strong>Gemini 3.5 Flash</strong> para estruturar e taguear cada subtópico.
                </div>
              </div>

              {/* Dropzone / Seletor */}
              <div 
                onClick={() => !processandoPdfs && fileInputRef.current?.click()}
                className={`border-2 border-dashed border-[#2D3748] hover:border-[#C5A059]/60 rounded-xl p-6 text-center cursor-pointer transition-colors bg-[#0C0E12]/50 ${processandoPdfs ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleSelecionarArquivos} 
                  accept=".pdf" 
                  multiple 
                  className="hidden" 
                  disabled={processandoPdfs}
                />
                <Upload size={32} className="mx-auto text-[#C5A059] mb-2" />
                <p className="font-semibold text-white text-sm">
                  Clique ou arraste os PDFs originais das aulas do Estratégia aqui
                </p>
                <p className="text-xs text-[#64748B] mt-1">
                  Selecione um ou vários PDFs de uma vez (ex: Aula 00, Aula 01, Aula 02...)
                </p>
              </div>

              {/* Barra de Progresso Geral */}
              {processandoPdfs && (
                <div className="bg-[#0C0E12] border border-[#1E293B] rounded-lg p-4 space-y-2 animate-fade-in">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-white flex items-center gap-2">
                      <Loader2 size={14} className="animate-spin text-[#C5A059]" />
                      Processando aulas com IA...
                    </span>
                    <span className="font-mono text-[#C5A059]">
                      {pdfProgressoTotal.atual} de {pdfProgressoTotal.total} arquivos
                    </span>
                  </div>
                  <div className="w-full bg-[#1E293B] h-2 rounded-full overflow-hidden">
                    <div 
                      className="bg-[#C5A059] h-full transition-all duration-300"
                      style={{ width: `${pdfProgressoTotal.total > 0 ? (pdfProgressoTotal.atual / pdfProgressoTotal.total) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Lista de Arquivos Selecionados */}
              {arquivosPdf.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#94A3B8] uppercase tracking-wider">
                      Arquivos Selecionados ({arquivosPdf.length})
                    </span>
                    {!processandoPdfs && (
                      <button
                        onClick={() => setArquivosPdf([])}
                        className="text-xs text-rose-400 hover:underline cursor-pointer"
                      >
                        Limpar lista
                      </button>
                    )}
                  </div>

                  <div className="divide-y divide-[#1E293B] border border-[#1E293B] rounded-lg overflow-hidden bg-[#0C0E12]">
                    {arquivosPdf.map(item => (
                      <div key={item.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <FileText size={16} className="text-[#C5A059] shrink-0" />
                          <div className="truncate flex-1">
                            <span className="font-semibold text-white truncate block">{item.nome}</span>
                            <span className="text-[10px] text-[#64748B]">{item.tamanho}</span>
                          </div>
                        </div>

                        {/* Identificador de Aula */}
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-mono font-bold bg-[#1E293B] px-2 py-0.5 rounded text-[#C5A059] border border-[#2D3748]">
                            {item.aulaNumero !== undefined ? `Aula ${String(item.aulaNumero).padStart(2, '0')}` : 'Detectando...'}
                          </span>

                          {/* Status */}
                          {item.status === 'pendente' && (
                            <span className="text-[10px] text-[#64748B]">Aguardando</span>
                          )}
                          {item.status === 'lendo_pdf' && (
                            <span className="text-[10px] text-blue-400 flex items-center gap-1">
                              <Loader2 size={12} className="animate-spin" /> Lendo páginas 1-6
                            </span>
                          )}
                          {item.status === 'extraindo_ia' && (
                            <span className="text-[10px] text-[#C5A059] flex items-center gap-1">
                              <Sparkles size={12} className="animate-spin" /> Extraindo via Gemini
                            </span>
                          )}
                          {item.status === 'concluido' && (
                            <span className="text-[10px] text-emerald-400 flex items-center gap-1 font-semibold">
                              <CheckCircle size={12} /> {item.resultado?.topicos.length || 0} tópicos
                            </span>
                          )}
                          {item.status === 'erro' && (
                            <span className="text-[10px] text-rose-400 flex items-center gap-1" title={item.mensagemErro}>
                              <AlertTriangle size={12} /> Falha
                            </span>
                          )}

                          {!processandoPdfs && (
                            <button
                              onClick={() => removerArquivo(item.id)}
                              className="text-[#64748B] hover:text-rose-400 p-1 cursor-pointer"
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Botões de Ação da Aba 1 */}
                  <div className="flex items-center justify-end gap-3 pt-3">
                    <button
                      onClick={iniciarProcessamentoPdfs}
                      disabled={processandoPdfs || arquivosPdf.length === 0}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer"
                    >
                      {processandoPdfs ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                      Extrair Tópicos com IA
                    </button>

                    <button
                      onClick={aplicarResultadosPdfs}
                      disabled={processandoPdfs || salvandoSync || arquivosPdf.filter(a => a.status === 'concluido').length === 0}
                      className="px-4 py-2 bg-[#C5A059] hover:bg-[#C5A059]/90 disabled:opacity-50 text-black rounded-lg text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer"
                    >
                      {salvandoSync ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                      {salvandoSync ? 'Salvando...' : `Salvar e Aplicar à Matéria (${arquivosPdf.filter(a => a.status === 'concluido').length})`}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* ABA 2: NOTEBOOKLM / MARKDOWN                                   */}
          {/* ============================================================== */}
          {abaAtiva === 'notebooklm' && (
            <div className="space-y-4">
              
              {/* Card com Prompt Mestre Recomendado */}
              <div className="bg-[#0C0E12] border border-[#C5A059]/40 rounded-lg p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 text-[#C5A059]">
                    <Sparkles size={16} />
                    <h4 className="text-xs font-bold uppercase tracking-wider">Prompt Mestre para o NotebookLM</h4>
                  </div>
                  <button
                    onClick={copiarPromptMestre}
                    className={`px-2.5 py-1 text-xs font-bold rounded flex items-center gap-1.5 transition-all cursor-pointer ${
                      copiadoPrompt ? 'bg-emerald-500 text-black' : 'bg-[#1E293B] hover:bg-[#2D3748] text-white'
                    }`}
                  >
                    {copiadoPrompt ? <Check size={12} /> : <Copy size={12} />}
                    {copiadoPrompt ? 'Copiado!' : 'Copiar Prompt'}
                  </button>
                </div>
                <p className="text-[11px] text-[#94A3B8]">
                  Suba todos os PDFs da matéria no <strong>NotebookLM</strong> (até 50 arquivos juntos), envie o prompt abaixo e cole a resposta no campo a seguir. O processamento é instantâneo e local.
                </p>
                <pre className="bg-[#08090C] border border-[#1E293B] rounded p-2.5 text-[11px] font-mono text-[#94A3B8] max-h-36 overflow-y-auto whitespace-pre-wrap select-all">
                  {PROMPT_MESTRE_NOTEBOOKLM}
                </pre>
              </div>

              {/* Seletor de Professor/Módulo para matérias com múltiplos professores */}
              {professoresDisponiveis.length > 1 && (
                <div className="bg-[#0C0E12] border border-[#1E293B] rounded-lg p-3 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <label className="text-xs font-bold text-white flex items-center gap-1.5">
                      <GraduationCap size={15} className="text-[#C5A059]" />
                      <span>Professor / Módulo Alvo:</span>
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setProfessorAlvo('todos');
                          setManualShiftOffset(0);
                        }}
                        className={`px-2.5 py-1 rounded text-xs font-semibold transition-all cursor-pointer ${
                          professorAlvo === 'todos'
                            ? 'bg-[#C5A059] text-black font-bold shadow-sm'
                            : 'bg-[#1E293B] text-[#94A3B8] hover:text-white border border-[#2D3748]'
                        }`}
                      >
                        Todos ({materia.aulas.length} aulas)
                      </button>
                      {professoresDisponiveis.map(prof => {
                        const qtd = materia.aulas.filter(a => a.professor === prof).length;
                        const isSelected = professorAlvo === prof;
                        return (
                          <button
                            key={prof}
                            type="button"
                            onClick={() => {
                              setProfessorAlvo(prof);
                              const aulasProf = materia.aulas.filter(a => a.professor === prof);
                              const menorNum = Math.min(...aulasProf.map(a => a.numero));
                              if (menorNum > 1) {
                                setManualShiftOffset(menorNum - 1);
                              } else {
                                setManualShiftOffset(0);
                              }
                            }}
                            className={`px-2.5 py-1 rounded text-xs font-semibold transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-[#C5A059] text-black font-bold shadow-sm'
                                : 'bg-[#1E293B] text-[#94A3B8] hover:text-white border border-[#2D3748]'
                            }`}
                          >
                            {prof} ({qtd} aulas)
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <p className="text-[11px] text-[#94A3B8]">
                    {professorAlvo === 'todos' 
                      ? 'Conciliação contra a grade global da matéria.' 
                      : `Conciliação isolada para as aulas do docente ${professorAlvo}. O Gemini mapeará as aulas do seu NotebookLM exclusivamente contra este módulo, preservando intactos os tópicos do outro professor.`}
                  </p>
                </div>
              )}

              {/* Caixa de Texto do Markdown */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-bold text-white flex items-center gap-1.5">
                    <FileText size={14} className="text-[#C5A059]" />
                    Cole o Markdown Gerado pelo NotebookLM:
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-[#64748B]">Vincular a:</span>
                    <select
                      value={aulaEspecificaFallback}
                      onChange={(e) => setAulaEspecificaFallback(e.target.value === 'auto' ? 'auto' : parseInt(e.target.value, 10))}
                      className="bg-[#0C0E12] border border-[#1E293B] rounded px-2 py-1 text-xs text-white outline-none focus:border-[#C5A059]"
                    >
                      <option value="auto">Detectar automaticamente (# Aula XX)</option>
                      {(professorAlvo !== 'todos' ? materia.aulas.filter(a => a.professor === professorAlvo) : materia.aulas).map(a => (
                        <option key={a.id} value={a.numero}>Aula {String(a.numero).padStart(2, '0')}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <textarea
                  value={markdownInput}
                  onChange={(e) => setMarkdownInput(e.target.value)}
                  placeholder={`# Aula 00: Princípios da Administração Pública\n- [Páginas 1-15] Regime Jurídico Administrativo #conceito #doutrina\n- [Páginas 16-30] Princípios Expressos do Art. 37 #limpe #cf88\nTags gerais: direito administrativo, princípios, cf88\n\n# Aula 01: Atos Administrativos\n- [Páginas 1-20] Requisitos e Atributos do Ato #requisitos #atributos`}
                  rows={8}
                  className="w-full bg-[#0C0E12] border border-[#1E293B] rounded-lg p-3 text-xs font-mono text-[#E2E8F0] outline-none focus:border-[#C5A059] transition-colors leading-relaxed"
                />

                {/* Barra de Ações: Conciliação Inteligente Gemini + Processamento Local */}
                <div className="bg-[#0C0E12] border border-[#1E293B] rounded-lg p-3 space-y-3">
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                    {/* Botão Primário: Conciliar com Gemini */}
                    <button
                      onClick={conciliarComGemini}
                      disabled={conciliandoGemini || !markdownInput.trim()}
                      className="px-4 py-2.5 bg-gradient-to-r from-purple-600 via-indigo-600 to-[#C5A059] hover:brightness-110 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer group"
                    >
                      {conciliandoGemini ? (
                        <>
                          <Loader2 size={15} className="animate-spin text-[#C5A059]" />
                          <span>Conciliando com Gemini...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles size={15} className="text-[#C5A059] group-hover:rotate-12 transition-transform" />
                          <span>Conciliar com Gemini (Detecção Semântica 00/01)</span>
                        </>
                      )}
                    </button>

                    {/* Botão Secundário: Processamento Local com Seletor de Shift */}
                    <div className="flex items-center gap-2">
                      <select
                        value={manualShiftOffset}
                        onChange={(e) => setManualShiftOffset(parseInt(e.target.value, 10))}
                        className="bg-[#1E293B] border border-[#2D3748] rounded px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#C5A059]"
                        title="Deslocamento manual de numeração de aulas"
                      >
                        <option value={0}>Sem shift (00=00, 01=01)</option>
                        <option value={-1}>Shift -1 [01 ➔ 00] (PDF 00 salvo como 01)</option>
                        <option value={1}>Shift +1 [00 ➔ 01]</option>
                      </select>

                      <button
                        onClick={processarMarkdownLocal}
                        disabled={conciliandoGemini || !markdownInput.trim()}
                        className="px-3.5 py-1.5 bg-[#1E293B] hover:bg-[#2D3748] disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <RefreshCw size={13} />
                        Processar Local (Offline)
                      </button>
                    </div>
                  </div>

                  {msgSucessoMarkdown && (
                    <div className="text-xs text-emerald-400 font-medium flex items-center gap-1.5 pt-1 border-t border-[#1E293B]">
                      <CheckCircle size={14} className="shrink-0" /> {msgSucessoMarkdown}
                    </div>
                  )}
                </div>
              </div>

              {/* Banner de Diagnóstico do Gemini (quando disponível) */}
              {geminiDiagnostico && (
                <div className="bg-purple-950/40 border border-purple-500/40 rounded-lg p-3.5 flex items-start gap-3 animate-fade-in">
                  <Sparkles size={18} className="text-[#C5A059] shrink-0 mt-0.5" />
                  <div className="flex-1 text-xs">
                    <div className="flex items-center gap-2 font-bold text-purple-200">
                      <span>Diagnóstico da IA Gemini</span>
                      {geminiDeslocamento !== null && geminiDeslocamento !== 0 && (
                        <span className="text-[10px] bg-purple-900/80 text-[#C5A059] px-2 py-0.5 rounded font-mono border border-purple-700/60 font-bold">
                          Deslocamento detectado: {geminiDeslocamento > 0 ? `+${geminiDeslocamento}` : geminiDeslocamento} aula
                        </span>
                      )}
                    </div>
                    <p className="text-purple-300/90 mt-1 leading-relaxed">{geminiDiagnostico}</p>
                  </div>
                </div>
              )}

              {/* Visualização Prévia das Aulas e Ajuste Fino */}
              {aulasParsedMarkdown.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-[#1E293B]">
                  {/* Barra de Ajuste em Lote e Confirmação */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 bg-[#0C0E12] border border-[#1E293B] p-2.5 rounded-lg text-xs">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[#94A3B8] text-[11px] font-semibold">Ajuste em lote:</span>
                      <button
                        onClick={() => aplicarShiftEmLote(-1)}
                        className="px-2 py-1 bg-[#1E293B] hover:bg-[#2D3748] text-amber-300 rounded text-[11px] font-mono font-bold cursor-pointer transition-colors"
                        title="Subtrai 1 no número de todas as aulas de destino (ex: 01 vira 00)"
                      >
                        [-1 em Todas]
                      </button>
                      <button
                        onClick={() => aplicarShiftEmLote(1)}
                        className="px-2 py-1 bg-[#1E293B] hover:bg-[#2D3748] text-blue-300 rounded text-[11px] font-mono font-bold cursor-pointer transition-colors"
                        title="Soma 1 no número de todas as aulas de destino (ex: 00 vira 01)"
                      >
                        [+1 em Todas]
                      </button>
                      <button
                        onClick={resetarParaOriginal}
                        className="px-2 py-1 bg-[#1E293B] hover:bg-[#2D3748] text-[#94A3B8] hover:text-white rounded text-[11px] font-mono cursor-pointer transition-colors"
                        title="Restaura os números originais detectados no texto"
                      >
                        [Resetar]
                      </button>

                      <label className="flex items-center gap-1.5 px-2.5 py-1 bg-[#0C0E12] border border-[#2D3748] rounded cursor-pointer text-[11px] text-[#E2E8F0] hover:border-[#C5A059]/60 transition-colors" title="Remove aulas antigas não iniciadas (0h) que não existam neste PDF real, mantendo pesos, carga horária e histórico intactos.">
                        <input
                          type="checkbox"
                          checked={substituirGradeCompleta}
                          onChange={(e) => setSubstituirGradeCompleta(e.target.checked)}
                          className="rounded border-[#2D3748] bg-[#0F172A] text-[#C5A059] focus:ring-[#C5A059]"
                        />
                        <span>Substituir grade inteira (manter pesos e histórico)</span>
                      </label>
                    </div>

                    <button
                      onClick={aplicarResultadosMarkdown}
                      disabled={salvandoSync || aulasParsedMarkdown.filter(a => a.aulaIdDestino !== 'descartar').length === 0}
                      className="w-full sm:w-auto px-4 py-2.5 bg-[#C5A059] hover:bg-[#C5A059]/90 disabled:opacity-50 text-black rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-md min-h-[44px]"
                    >
                      {salvandoSync ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          Salvando no Supabase...
                        </>
                      ) : (
                        <>
                          <Check size={14} />
                          Salvar e Sincronizar ({aulasParsedMarkdown.filter(a => a.aulaIdDestino !== 'descartar').length} aulas)
                        </>
                      )}
                    </button>
                  </div>

                  {/* Lista de Correspondência por Aula */}
                  <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                    {aulasParsedMarkdown.map((aula, idx) => {
                      const aulaKey = `card_${idx}`;
                      const isExpanded = aulasExpandidas[aulaKey] ?? (idx === 0);
                      const isDescartada = aula.aulaIdDestino === 'descartar';
                      const numDestinoAtual = aula.aulaNumeroDestino !== undefined ? aula.aulaNumeroDestino : aula.numero;
                      const numTextoOriginal = aula.numeroDetectadoTexto ?? aula.numero;

                      return (
                        <div 
                          key={aulaKey} 
                          className={`border rounded-xl bg-[#0C0E12] overflow-hidden transition-all shadow-sm ${
                            isDescartada 
                              ? 'border-[#1E293B]/40 opacity-50 bg-[#0C0E12]/50' 
                              : 'border-[#1E293B] hover:border-[#C5A059]/40'
                          }`}
                        >
                          {/* Top Bar do Card: Numeração, Status e Ação */}
                          <div className="p-3 bg-[#08090C] border-b border-[#1E293B]/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[10px] font-mono font-bold bg-[#1E293B] text-[#94A3B8] px-2 py-0.5 rounded border border-[#2D3748]">
                                PDF / NotebookLM: Aula {String(numTextoOriginal).padStart(2, '0')}
                              </span>
                              <ArrowRight size={13} className="text-[#C5A059] shrink-0" />
                              <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                                isDescartada 
                                  ? 'bg-rose-950/40 text-rose-300 border-rose-800/40' 
                                  : aula.aulaIdDestino === 'nova'
                                  ? 'bg-amber-950/40 text-amber-300 border-amber-800/40'
                                  : 'bg-blue-950/40 text-blue-300 border-blue-800/40'
                              }`}>
                                {isDescartada 
                                  ? 'Descartada' 
                                  : aula.aulaIdDestino === 'nova' 
                                  ? `Nova Aula (${String(numDestinoAtual).padStart(2, '0')})` 
                                  : `Grade do Site: Aula ${String(numDestinoAtual).padStart(2, '0')}`}
                              </span>

                              {/* Badge de Confiança Semântica */}
                              {aula.confianca && (
                                <span 
                                  className={`text-[9px] uppercase font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                                    aula.confianca === 'alta' 
                                      ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800/60' 
                                      : aula.confianca === 'media'
                                      ? 'bg-amber-950/60 text-amber-400 border-amber-800/60'
                                      : 'bg-rose-950/60 text-rose-400 border-rose-800/60'
                                  }`}
                                  title={aula.justificativa}
                                >
                                  {aula.confianca}
                                </span>
                              )}

                              <span className="text-[10px] text-[#64748B]">
                                ({aula.topicos.length} tópicos)
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => toggleExpandirAula(aulaKey)}
                              className="text-[#94A3B8] hover:text-white p-1 rounded hover:bg-[#1E293B] cursor-pointer transition-colors flex items-center gap-1 text-[11px]"
                            >
                              <span>{isExpanded ? 'Recolher' : 'Ver Tópicos'}</span>
                              {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                            </button>
                          </div>

                          {/* Seção Principal: Comparação Lado a Lado */}
                          <div className="p-3.5 space-y-3">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {/* Coluna Esquerda: Origem (PDF / NotebookLM) */}
                              <div className="flex flex-col gap-1.5 min-w-0 bg-[#08090C] border border-[#1E293B] rounded-lg p-2.5">
                                <span className="text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider flex items-center gap-1">
                                  <FileText size={12} className="text-[#C5A059]" /> Origem (PDF / NotebookLM)
                                </span>
                                <div className="text-xs text-[#E2E8F0] font-medium leading-relaxed">
                                  <span className="text-[#C5A059] font-mono font-bold mr-1">
                                    Aula {String(numTextoOriginal).padStart(2, '0')}:
                                  </span>
                                  {aula.tituloDetectadoTexto || (
                                    <span className="text-[#64748B] italic">Título não informado no cabeçalho</span>
                                  )}
                                </div>
                              </div>

                              {/* Coluna Direita: Destino na Grade do Site */}
                              <div className="flex flex-col gap-1.5 min-w-0 bg-[#08090C] border border-blue-500/20 rounded-lg p-2.5">
                                <span className="text-[10px] font-bold text-blue-400 uppercase tracking-wider flex items-center gap-1">
                                  <Layers size={12} className="text-blue-400" /> Destino na Grade do Site
                                </span>
                                <select
                                  value={
                                    aula.aulaIdDestino === 'descartar' 
                                      ? 'descartar' 
                                      : (aula.aulaIdDestino || 'nova')
                                  }
                                  onChange={(e) => handleChangeDestinoAula(idx, e.target.value)}
                                  className="w-full bg-[#131722] border border-[#2D3748] rounded px-2.5 py-1.5 text-xs text-white font-medium outline-none focus:border-[#C5A059] cursor-pointer"
                                >
                                  <optgroup label="Aulas Cadastradas na Matéria">
                                    {materia.aulas.map(cad => (
                                      <option key={cad.id} value={cad.id}>
                                        Aula {String(cad.numero).padStart(2, '0')} - {cad.titulo}
                                      </option>
                                    ))}
                                  </optgroup>
                                  <optgroup label="Opções Especiais">
                                    <option value="nova">➕ Criar como Nova Aula (Aula {String(numDestinoAtual).padStart(2, '0')})</option>
                                    <option value="descartar">❌ Descartar / Não Importar</option>
                                  </optgroup>
                                </select>
                              </div>
                            </div>

                            {/* Justificativa Semântica e Normas Chave em Destaque */}
                            {(aula.justificativa || (aula.normasEConceitosChave && aula.normasEConceitosChave.length > 0)) && (
                              <div className="bg-purple-950/30 border border-purple-500/30 rounded-lg p-2.5 space-y-1.5">
                                {aula.justificativa && (
                                  <div className="text-xs text-purple-200/90 flex items-start gap-2">
                                    <Sparkles size={14} className="text-[#C5A059] shrink-0 mt-0.5" />
                                    <p className="leading-relaxed">
                                      <strong className="text-[#C5A059]">Inferência Semântica:</strong> {aula.justificativa}
                                    </p>
                                  </div>
                                )}
                                {aula.normasEConceitosChave && aula.normasEConceitosChave.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-purple-800/30">
                                    <span className="text-[10px] text-purple-300 font-mono font-semibold">Normas & Conceitos-Chave:</span>
                                    {aula.normasEConceitosChave.map((norma, nIdx) => (
                                      <span key={nIdx} className="text-[10px] bg-purple-900/60 text-purple-200 border border-purple-700/60 px-2 py-0.5 rounded font-mono">
                                        ⚖️ {norma}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Escolha do Título Final da Aula */}
                            {!isDescartada && (
                              <div className="bg-[#08090C] border border-[#1E293B] rounded-lg p-2.5 space-y-2">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                                  <span className="text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider">
                                    Título Final da Aula:
                                  </span>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {aula.aulaCadastradaTitulo && (
                                      <button
                                        type="button"
                                        onClick={() => handleSetTituloFinal(idx, aula.aulaCadastradaTitulo, false)}
                                        className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer border ${
                                          !aula.atualizarTitulo && aula.titulo === aula.aulaCadastradaTitulo
                                            ? 'bg-blue-600 text-white border-blue-400 font-bold'
                                            : 'bg-[#1E293B] text-[#94A3B8] hover:text-white border-[#2D3748]'
                                        }`}
                                        title="Manter o nome original cadastrado no site"
                                      >
                                        [Manter do Site]
                                      </button>
                                    )}
                                    {aula.tituloDetectadoTexto && (
                                      <button
                                        type="button"
                                        onClick={() => handleSetTituloFinal(idx, aula.tituloDetectadoTexto, true)}
                                        className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer border ${
                                          aula.atualizarTitulo && aula.titulo === aula.tituloDetectadoTexto
                                            ? 'bg-[#C5A059] text-black border-[#C5A059] font-bold'
                                            : 'bg-[#1E293B] text-[#94A3B8] hover:text-white border-[#2D3748]'
                                        }`}
                                        title="Usar o título detectado no arquivo PDF / NotebookLM"
                                      >
                                        [Usar do PDF]
                                      </button>
                                    )}
                                    {aula.tituloSugerido && (
                                      <button
                                        type="button"
                                        onClick={() => handleSetTituloFinal(idx, aula.tituloSugerido, true)}
                                        className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer border ${
                                          aula.atualizarTitulo && aula.titulo === aula.tituloSugerido
                                            ? 'bg-purple-600 text-white border-purple-400 font-bold'
                                            : 'bg-[#1E293B] text-[#94A3B8] hover:text-white border-[#2D3748]'
                                        }`}
                                        title="Usar o título padronizado sugerido pelo Gemini"
                                      >
                                        [Usar Sugerido IA]
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <input
                                  type="text"
                                  value={aula.titulo || ''}
                                  onChange={(e) => handleEditTituloFinal(idx, e.target.value)}
                                  placeholder="Digite o título final da aula..."
                                  className="w-full bg-[#131722] border border-[#2D3748] rounded px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#C5A059] transition-colors"
                                />
                              </div>
                            )}

                          </div>

                          {/* Detalhes Expandidos da Aula (Tópicos e Tags) */}
                          {isExpanded && (
                            <div className="p-3 border-t border-[#1E293B] bg-[#08090C] space-y-2.5">
                              {/* Tags da Aula */}
                              {aula.tags && aula.tags.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[#1E293B]">
                                  <span className="text-[10px] text-[#64748B] flex items-center gap-1 font-mono">
                                    <Tag size={10} /> Tags:
                                  </span>
                                  {aula.tags.map((tag, tIdx) => (
                                    <span key={tIdx} className="text-[10px] bg-[#1E293B] text-[#94A3B8] px-1.5 py-0.5 rounded">
                                      {tag}
                                    </span>
                                  ))}
                                </div>
                              )}

                              {/* Lista de Tópicos */}
                              <div className="space-y-1.5">
                                {aula.topicos.map(topico => (
                                  <div key={topico.ordem} className="flex items-start justify-between gap-2 text-xs py-1 border-b border-[#1E293B]/40 last:border-0">
                                    <div className="flex items-start gap-2 flex-1">
                                      <span className="text-[10px] font-mono text-[#64748B] mt-0.5">{topico.ordem}.</span>
                                      <div>
                                        <p className="text-white text-xs">{topico.titulo}</p>
                                        {topico.tags && topico.tags.length > 0 && (
                                          <div className="flex flex-wrap gap-1 mt-1">
                                            {topico.tags.map((tag, tIdx) => (
                                              <span key={tIdx} className="text-[9px] bg-[#1E293B]/80 text-[#C5A059] px-1 rounded">
                                                #{tag}
                                              </span>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                    {(topico.paginaInicio !== undefined || topico.paginaFim !== undefined) && (
                                      <span className="text-[10px] font-mono text-[#94A3B8] bg-[#1E293B] px-1.5 py-0.5 rounded shrink-0">
                                        pág. {topico.paginaInicio ?? '?'}{topico.paginaFim ? `-${topico.paginaFim}` : ''}
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

        </div>

        {/* Rodapé do Modal */}
        <div className="p-4 border-t border-[#1E293B] flex flex-col sm:flex-row items-center justify-between gap-3 bg-[#0C0E12]/50">
          <div className="text-[11px] text-[#64748B] text-center sm:text-left">
            {materia.aulas.filter(a => a.topicos && a.topicos.length > 0).length} de {materia.aulas.length} aulas já indexadas nesta matéria.
          </div>
          <button
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2.5 bg-[#1E293B] hover:bg-[#2D3748] text-[#94A3B8] hover:text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer text-center min-h-[44px]"
          >
            Fechar
          </button>
        </div>

      </div>
    </div>
  );
}
