import express from "express";
import fs from "fs";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import rateLimit from "express-rate-limit";
import * as cheerio from 'cheerio';
import { createClient } from "@supabase/supabase-js";
import { buildCoachPrompt, MODELOS_GEMINI_FALLBACK } from "./src/utils/iaPromptUtils.ts";
import { MATERIAS_PADRAO, MATERIAS_ALIASES } from "./src/data.ts";
import { calcularMetricasConsolidadas } from "./src/utils/metricasConsolidadas.ts";
import { getHojeBrasiliaStr, formatarDataBrasilia } from "./src/utils/dateUtils.ts";
import { mapearQuestaoParaTCU } from "./src/utils/qconcursosAutoMapper.ts";
import { mesclarRevisoes } from "./src/utils/revisaoMerger.ts";
import { filtrarLogsQConcursosValidados, isGhostQConcursosLog, isLogQConcursos, mergeHistoricoLogs } from "./src/utils/historicoMerger.ts";

dotenv.config();

const app = express();
app.set('trust proxy', 1);

// =========================================================================
// Middleware CORS irrestrito para extensões e requisições locais
// =========================================================================
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization, X-Gemini-Api-Key, x-gemini-api-key");
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }
  next();
});

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 20, // max 20 requisições por IP
  message: {
    success: false,
    error: "Muitas requisições de diagnóstico de IA a partir deste IP, por favor tente novamente após 15 minutos."
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3001;

// Initialize Gemini Client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

// =========================================================================
// CADEIA DE RESILIÊNCIA GEMINI (MULTI-MODELOS ATIVOS - SSOT)
// =========================================================================
export const CADEIA_MODELOS_GEMINI = [...MODELOS_GEMINI_FALLBACK];

export interface ChamadaGeminiParams {
  apiKey: string;
  contents: any;
  config?: any;
  contextoLog?: string;
  modelos?: string[];
  retryDelayMs?: number;
}

export interface ChamadaGeminiResult {
  text: string;
  modeloUtilizado: string;
  usageMetadata?: any;
  rawResponse?: any;
}

function isErroGeminiTransitorio(errMsg: string, causeMsg: string, statusMsg: string, statusNum: number): boolean {
  if (statusNum === 404 || statusNum === 400 || statusNum === 403) return false;
  if (statusNum === 503 || statusNum === 429 || statusNum === 500 || statusNum === 502 || statusNum === 504) return true;
  return /fetch failed|EAI_AGAIN|ETIMEDOUT|ECONNRESET|ENOTFOUND|Tempo limite|UNAVAILABLE|overloaded|high demand|429|503/i.test(`${errMsg} ${causeMsg} ${statusMsg}`);
}

export async function executarChamadaGeminiResiliente(params: ChamadaGeminiParams): Promise<ChamadaGeminiResult> {
  const {
    apiKey,
    contents,
    config,
    contextoLog = "Gemini",
    modelos = CADEIA_MODELOS_GEMINI,
    retryDelayMs = 1200
  } = params;

  if (!apiKey) {
    throw new Error(`[${contextoLog}] Chave de API do Gemini não fornecida.`);
  }

  const aiClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });

  let ultimoErro: any = null;
  const errosPorModelo: string[] = [];

  for (const model of modelos) {
    let abortCadeia = false;
    for (let tentativa = 1; tentativa <= 2; tentativa++) {
      try {
        const response = await aiClient.models.generateContent({
          model,
          contents,
          ...(config ? { config } : {})
        });

        const text = response.text || "";
        if (!text || text.trim().length === 0) {
          throw new Error(`Resposta vazia ou bloqueada do modelo ${model}`);
        }
        console.log(`[${contextoLog}] Requisição atendida com sucesso pelo modelo: ${model} (tentativa ${tentativa})`);
        return {
          text,
          modeloUtilizado: model,
          usageMetadata: (response as any).usageMetadata,
          rawResponse: response
        };
      } catch (err: any) {
        ultimoErro = err;
        const statusMsg = err?.status || err?.code || err?.cause?.code || "";
        const errMsg = err?.message || String(err);
        const causeMsg = err?.cause?.message || "";
        const statusNum = Number(err?.status ?? err?.code);

        if (statusNum === 400 || statusNum === 403) {
          errosPorModelo.push(`${model}${statusMsg ? ` (${statusMsg})` : ''}: ${errMsg}`);
          console.warn(`[${contextoLog}] Erro fatal (${statusNum}) com modelo ${model}: ${errMsg}. Abortando fallback.`);
          abortCadeia = true;
          break;
        }

        const transitorio = isErroGeminiTransitorio(errMsg, causeMsg, String(statusMsg), statusNum);
        if (transitorio && tentativa === 1) {
          console.warn(`[${contextoLog}] Falha transitória com ${model} (${statusMsg}): ${errMsg}. Repetindo em ${retryDelayMs}ms...`);
          await new Promise((r) => setTimeout(r, retryDelayMs));
          continue;
        }

        errosPorModelo.push(`${model}${statusMsg ? ` (${statusMsg})` : ''}: ${errMsg}`);
        console.warn(`[${contextoLog}] Falha com modelo ${model} (${statusMsg}): ${errMsg}. Tentando próximo modelo...`);
        break;
      }
    }
    if (abortCadeia) break;
  }

  if (errosPorModelo.length > 0) {
    const erroAgregado: any = new Error(`[${contextoLog}] Falha na cadeia Gemini: ${errosPorModelo.join(' | ')}`);
    if (ultimoErro?.status) erroAgregado.status = ultimoErro.status;
    if (ultimoErro?.code) erroAgregado.code = ultimoErro.code;
    throw erroAgregado;
  }

  throw ultimoErro || new Error(`[${contextoLog}] Todos os modelos da cadeia falharam.`);
}

// Initialize Supabase Client
const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Endpoint Scraper Estratégia
app.post("/api/scraper", async (req, res) => {
  const { url } = req.body;
  if (!url || !url.includes('estrategiaconcursos.com.br')) {
    return res.status(400).json({ error: 'URL inválida. Forneça um link do Estratégia Concursos.' });
  }
  try {
    const fetchResponse = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    });
    if (!fetchResponse.ok) throw new Error(`Status ${fetchResponse.status}`);
    const html = await fetchResponse.text();
    const $ = cheerio.load(html);
    const pageText = $('body').text();
    const regex = /Aula\s+(\d{1,2})\s*[-–:]?\s*([^\n\r]+)/gi;
    const aulasExtraidas: { numero: number; titulo: string }[] = [];
    const numerosEncontrados = new Set<number>();
    let match;
    while ((match = regex.exec(pageText)) !== null) {
      const numero = parseInt(match[1], 10);
      let titulo = match[2].trim().replace(/\s+/g, ' ');
      if (!numerosEncontrados.has(numero) && titulo.length > 3) {
        numerosEncontrados.add(numero);
        aulasExtraidas.push({ numero, titulo: `Aula ${numero.toString().padStart(2, '0')} - ${titulo}` });
      }
    }
    aulasExtraidas.sort((a, b) => a.numero - b.numero);
    const cursoNome = $('title').text().split('-')[0].trim();
    return res.status(200).json({
      curso: cursoNome,
      totalAulas: aulasExtraidas.length,
      aulas: aulasExtraidas,
      sucesso: aulasExtraidas.length > 0
    });
  } catch (error: any) {
    console.error('Erro no scraper local:', error);
    return res.status(500).json({ error: 'Falha ao processar o link. O site pode ter bloqueado o acesso.', detalhes: error.message });
  }
});

// Post route for study diagnosis using Gemini
app.post("/api/diagnostico", limiter, async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ success: false, error: "Acesso não autorizado. Token de sessão ausente." });
    }
    const token = authHeader.split(" ")[1];
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    
    if (authError || !user) {
      return res.status(401).json({ success: false, error: "Acesso não autorizado. Sessão inválida ou expirada." });
    }

    const {
      materias = [],
      simulados = [],
      historico = [],
      totalHoras = 0,
      totalQuestoes = 0,
      totalAcertos = 0,
      ciclo,
      revisoes = [],
      ciclosFechadosBase = 0,
      metaPadrao,
      planejamentoSemanal,
      redacoes = [],
      horasPeriodizadas
    } = req.body;

    const geminiKey = (req.headers['x-gemini-api-key'] as string) || process.env.GEMINI_API_KEY || process.env.API_KEY;

    if (!geminiKey) {
      return res.status(200).json({
        success: true,
        diagnostico: "⚠️ **Chave API (GEMINI_API_KEY) não encontrada.** Por favor, configure a chave no arquivo .env do servidor ou nas Configurações da plataforma para habilitar o Diagnóstico Inteligente de IA!"
      });
    }

    const parsedMetaPadrao = Number(metaPadrao);
    const metaPadraoValida = Number.isFinite(parsedMetaPadrao) && parsedMetaPadrao >= 50 && parsedMetaPadrao <= 100
      ? Math.round(parsedMetaPadrao)
      : undefined;

    // ACH-01 / ACH-35 / AUD-REV-02: Motor Canônico de Consolidação (SSOT) garantindo paridade total com o painel e estatísticas
    const metricasConsolidadas = calcularMetricasConsolidadas(
      materias,
      historico,
      {
        ciclosFechadosBase: Number(ciclosFechadosBase) || 0,
        ...(metaPadraoValida !== undefined ? { metaPadrao: metaPadraoValida } : {})
      },
      simulados,
      redacoes
    );

    const prompt = buildCoachPrompt({
      materias,
      metricasConsolidadas,
      historico,
      simulados,
      revisoes,
      redacoes,
      ciclo,
      planejamentoSemanal,
      horasPeriodizadas,
      totalHoras,
      totalQuestoes,
      totalAcertos
    });

    const geminiRes = await executarChamadaGeminiResiliente({
      apiKey: geminiKey,
      contents: prompt,
      contextoLog: "Diagnóstico"
    });

    res.json({
      success: true,
      diagnostico: geminiRes.text || "Não foi possível gerar seu diagnóstico inteligente. Tente registrar mais horas de estudo.",
      usageMetadata: geminiRes.usageMetadata,
      modeloUtilizado: geminiRes.modeloUtilizado
    });

  } catch (err: any) {
    console.error("Erro no diagnóstico Gemini:", err);
    res.status(500).json({
      success: false,
      error: err.message || "Erro interno do servidor ao gerar diagnóstico"
    });
  }
});

// Post route for edital analysis using Gemini
app.post("/api/analisar-edital", limiter, async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ success: false, error: "Acesso não autorizado. Token de sessão ausente." });
    }
    const token = authHeader.split(" ")[1];
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    
    if (authError || !user) {
      return res.status(401).json({ success: false, error: "Acesso não autorizado. Sessão inválida ou expirada." });
    }

    const { editalText, contextoPlanoEstudos } = req.body;
    if (!editalText || editalText.trim() === '') {
      return res.status(400).json({ success: false, error: "O texto do edital não pode estar vazio." });
    }

    const geminiKey = (req.headers['x-gemini-api-key'] as string) || process.env.GEMINI_API_KEY || process.env.API_KEY;

    if (!geminiKey) {
      return res.status(200).json({
        success: true,
        mocked: true,
        error: "⚠️ Chave API (GEMINI_API_KEY) não configurada no servidor. Cadastre sua chave pessoal nas Configurações para realizar a importação direta via navegador!"
      });
    }

    const prompt = `Você é o Super Analisador de Editais do SuperEstrategico. Sua função é ler o texto completo de um edital de concurso público ou processo seletivo e extrair todas as informações de forma precisa, organizada e estruturada, focando na montagem automática do plano de estudos do aluno.

Siga rigorosamente as instruções abaixo:

1. PROCESSAMENTO E HIGIENIZAÇÃO:
- Corrija erros comuns de OCR ("1nscr1çã0" -> "Inscrição", "c0ncurs0" -> "Concurso") pelo contexto.
- Ignore cabeçalhos, rodapés, paginações e quebras de linha espúrias.
- Se uma informação não for encontrada no texto, utilize null ou array vazio [] conforme o tipo. Nunca invente dados.

2. TAREFA PRINCIPAL:
Extraia, estruture e organize as informações em um objeto JSON seguindo EXATAMENTE o "ESQUEMA DE SAÍDA" especificado. O output deve ser diretamente compatível com as estruturas de planejador de estudos do aplicativo.

3. REGRAS DE GERAÇÃO E MAPEAMENTO (CRÍTICO):

a) Matérias e Aulas (Mapeamento para Planejador):
   - Cada disciplina extraída do conteúdo programático deve receber um id em snake_case (ex: "direito_constitucional").
   - Atribua uma sigla exclusiva de 3 letras maiúsculas (ex: "CON", "AFO", "RLM"). Garanta que não existam siglas duplicadas.
   - Atribua uma cor em formato Hexadecimal obrigatoriamente escolhida a partir desta lista de cores aprovadas:
     * Azul: #3b82f6
     * Índigo: #6366f1
     * Violeta: #8b5cf6
     * Fúcsia: #d946ef
     * Rosa: #f43f5e
     * Esmeralda: #10b981
     * Verde-Piscina: #14b8a6
     * Ciano: #06b6d4
     * Céu: #0ea5e9
     * Âmbar: #f59e0b
     * Laranja: #f97316
     * Grafite: #64748b
   - Converta os tópicos verticais de estudo em uma lista de aulas (aulas). Cada aula deve possuir:
     * id: string no formato "SIGLA_XX", onde XX é o número da aula com dois dígitos (ex: "CON_00", "CON_01").
     * numero: inteiro sequencial iniciando em 0 (Aula 00, Aula 01...).
     * titulo: string formatada como "Aula XX - [Nome do Tópico Principal]" (ex: "Aula 00 - Direitos e Garantias Fundamentais"). Agrupe tópicos muito curtos ou correlatos em uma mesma aula para manter o edital verticalizado em até 15 a 20 aulas por matéria, no máximo.

b) Ciclo de Estudos Sugerido:
   - Crie uma sugestão de ciclo de estudos circular (ciclo_estudo_sugerido) contendo os blocos de estudo para as matérias cadastradas.
   - Priorize matérias com maior peso ou maior volume de conteúdo programático.
   - Defina o tempoMinutos sugerido (geralmente entre 60 e 90 minutos por bloco).

c) Estrutura de Simulados:
   - Extraia a distribuição de questões por matéria na prova objetiva. No campo simulado_distribuicao, mapeie o total de questões da prova e a quantidade exata estimada para cada materiaId (usando o id snake_case gerado na seção de matérias).

d) Cronograma e Contagem Regressiva:
   - Mapeie as principais datas em formato padrão "YYYY-MM-DD" para permitir cálculos de dias restantes até as provas.

4. ESQUEMA DE SAÍDA (OUTPUT SCHEMA):
Retorne EXCLUSIVAMENTE um objeto JSON válido, sem markdown de bloco de código (não use \`\`\`json ou \`\`\` no início e fim), sem comentários, seguindo exatamente esta estrutura descrita a seguir.

Texto do Edital para Análise:
"""
${editalText}
"""
${typeof contextoPlanoEstudos === 'string' && contextoPlanoEstudos.trim() ? `\nCONTEXTO DO PLANO DE ESTUDOS ATUAL DO ALUNO (cruzamento tópico-a-tópico):\n${contextoPlanoEstudos}\n` : ''}
Retorne o JSON conforme a estrutura abaixo:
{
  "identificacao": {
    "nome_concurso": string | null,
    "orgao": string | null,
    "banca": string | null,
    "nivel": string (ex: "Superior", "Médio") | null,
    "cargos": [string],
    "numero_edital": string | null,
    "data_publicacao": string (formato "YYYY-MM-DD") | null
  },
  "cronograma_chave": {
    "inicio_inscricoes": string (formato "YYYY-MM-DD") | null,
    "fim_inscricoes": string (formato "YYYY-MM-DD") | null,
    "limite_pagamento": string (formato "YYYY-MM-DD") | null,
    "data_prova_objetiva": string (formato "YYYY-MM-DD") | null,
    "data_prova_discursiva": string (formato "YYYY-MM-DD") | null,
    "duracao_prova_objetiva": string (formato "HH:MM") | null,
    "duracao_prova_discursiva": string (formato "HH:MM") | null
  },
  "ficha_resumo_concurso": {
    "remuneracao_inicial": string | null,
    "vagas_imediatas": number | null,
    "vagas_cadastro_reserva": number | null,
    "requisito_escolaridade": string | null,
    "requisito_idade": string | null,
    "resumo_vagas_pcd_negros": string | null,
    "validade_certame": string | null
  },
  "inscricao": {
    "taxa": string | null,
    "site": string | null,
    "requisitos_principais": [string]
  },
  "materias_planejador": [
    {
      "id": string (ex: "direito_constitucional"),
      "nome": string (ex: "Direito Constitucional"),
      "sigla": string (ex: "CON"),
      "cor": string (ex: "#3b82f6"),
      "metaAcertos": number (geralmente 90),
      "aulas": [
        {
          "id": string (ex: "CON_00"),
          "numero": number (ex: 0),
          "titulo": string (ex: "Aula 00 - Direitos Fundamentais")
        }
      ]
    }
  ],
  "ciclo_estudo_sugerido": [
    {
      "materiaId": string (deve corresponder exatamente ao id de uma das materias_planejador),
      "tempoMinutos": number (ex: 90),
      "ordem": number (1, 2, 3...)
    }
  ],
  "simulado_distribuicao": {
    "banca": string | null,
    "totalQuestoes": number | null,
    "distribuicao": {
      "materiaId_snake_case": number
    }
  },
  "criterios_discursiva_correcao": {
    "exigida": boolean,
    "valor_total": number | null,
    "linhas_minimas": number | null,
    "linhas_maximas": number | null,
    "criterios_avaliacao": [string],
    "penalidades_zeram": [string],
    "tema_ou_genero": string | null
  },
  "proibicoes_e_recursos": {
    "materiais_proibidos": [string],
    "procedimento_recurso": string | null,
    "prazo_recurso_dias": number | null
  }
}`;

    const geminiRes = await executarChamadaGeminiResiliente({
      apiKey: geminiKey,
      contents: prompt,
      contextoLog: "Analisar Edital"
    });

    const outputText = geminiRes.text || "";
    let parsedData = {};
    try {
      parsedData = JSON.parse(outputText);
    } catch (parseErr) {
      console.warn("Retorno da IA não é JSON puro, tentando limpar tags markdown:", parseErr);
      const cleanJson = outputText.replace(/```json/g, '').replace(/```/g, '').trim();
      parsedData = JSON.parse(cleanJson);
    }

    res.json({
      success: true,
      data: parsedData,
      usageMetadata: geminiRes.usageMetadata,
      modeloUtilizado: geminiRes.modeloUtilizado
    });

  } catch (err: any) {
    console.error("Erro na análise de edital local:", err);
    res.status(500).json({
      success: false,
      error: err.message || "Erro interno do servidor ao analisar edital"
    });
  }
});

// =========================================================================
// Healthcheck & Integração com Extensão Firefox (QConcursos)
// =========================================================================
app.get("/api/health", (req, res) => {
  res.json({
    status: "online",
    app: "TCU Auditor - Controle de Estudos",
    timestamp: new Date().toISOString()
  });
});



// =========================================================================
// MÓDULO DE JURISPRUDÊNCIA DO TCU (PESQUISA INTEGRADA + GEMINI TUTOR)
// =========================================================================

// Cache em memória simples para buscas do TCU (TTL de 30 minutos)
const jurisCache = new Map<string, { timestamp: number; data: any }>();
const CACHE_TTL_MS = 30 * 60 * 1000;

app.get("/api/jurisprudencia/busca", async (req, res) => {
  try {
    const rawTermo = (req.query.termo as string) || "";
    // Se o termo estiver em branco, usa busca ampla padrão sem poluir o input do usuário
    const termo = rawTermo.trim() ? rawTermo.trim() : "tcu";
    const base = (req.query.base as string) || "jurisprudencia-selecionada";
    const inicio = parseInt(req.query.inicio as string, 10) || 0;
    const quantidade = parseInt(req.query.quantidade as string, 10) || 20;
    
    const cacheKey = `${base}:${termo.toLowerCase()}:${inicio}:${quantidade}`;
    const cached = jurisCache.get(cacheKey);
    if (cached && (Date.now() - cached.timestamp < CACHE_TTL_MS)) {
      return res.json({ success: true, fromCache: true, ...cached.data });
    }

    const tcuUrl = `https://pesquisa.apps.tcu.gov.br/rest/publico/base/${encodeURIComponent(base)}/documentosResumidos?termo=${encodeURIComponent(termo)}&inicio=${inicio}&quantidade=${quantidade}`;

    const tcuResponse = await fetch(tcuUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Referer": "https://pesquisa.apps.tcu.gov.br/",
        "Accept": "application/json"
      }
    });

    if (!tcuResponse.ok) {
      throw new Error(`Erro na API do TCU: Status ${tcuResponse.status}`);
    }

    const tcuData = await tcuResponse.json();
    
    // Tratamento dos documentos para o formato simplificado do concurseiro
    const documentosFormatados = (tcuData.documentos || []).map((doc: any) => ({
      key: doc.KEY,
      numAcordao: doc.NUMACORDAO,
      anoAcordao: doc.ANOACORDAO,
      colegiado: doc.COLEGIADO,
      area: doc.AREA ? doc.AREA.replace(/<[^>]+>/g, '') : '',
      tema: doc.TEMA ? doc.TEMA.replace(/<[^>]+>/g, '') : '',
      subtema: doc.SUBTEMA ? doc.SUBTEMA.replace(/<[^>]+>/g, '') : '',
      enunciado: doc.ENUNCIADO ? doc.ENUNCIADO.replace(/<[^>]+>/g, '') : '',
      enunciadoHtml: doc.ENUNCIADO || '',
      numSumula: doc.NUMSUMULA || '',
      dataSessao: doc.DATASESSAOFORMATADA || '',
      relator: doc.AUTORTESE || '',
      funcaoRelator: doc.FUNCAOAUTORTESE || '',
      indexacao: doc.INDEXACAO || '',
      paradigmatico: doc.PARADIGMATICO ? doc.PARADIGMATICO.replace(/<[^>]+>/g, '') : '',
      publicacoes: doc.PUBLICACAOAPRESENTACAO || [],
      urlIntegra: doc.NUMACORDAO && doc.ANOACORDAO && doc.COLEGIADO 
        ? `https://pesquisa.apps.tcu.gov.br/#/documento/acordao-completo/${encodeURIComponent(doc.NUMACORDAO)}%252F${encodeURIComponent(doc.ANOACORDAO)}%252F${encodeURIComponent(doc.COLEGIADO)}`
        : `https://pesquisa.apps.tcu.gov.br/#/pesquisa/jurisprudencia-selecionada/${encodeURIComponent(termo)}`
    }));

    const result = {
      termo: rawTermo,
      base,
      totalEncontrado: tcuData.quantidadeEncontrada !== undefined ? tcuData.quantidadeEncontrada : documentosFormatados.length,
      inicio,
      quantidade,
      documentos: documentosFormatados
    };

    // Salvar em cache
    jurisCache.set(cacheKey, { timestamp: Date.now(), data: result });

    return res.json({ success: true, fromCache: false, ...result });
  } catch (error: any) {
    console.error("[Jurisprudência TCU] Erro na busca:", error.message);
    return res.status(500).json({ 
      success: false, 
      error: "Falha ao consultar a API de Jurisprudência do TCU.", 
      detalhes: error.message 
    });
  }
});

app.post(["/api/jurisprudencia/explicar", "/api/jurisprudencia-explicar"], async (req, res) => {
  try {
    const { acórdão, relator, colegiado, area, tema, enunciado } = req.body;

    if (!enunciado) {
      return res.status(400).json({ success: false, error: "Enunciado não fornecido para análise." });
    }

    const geminiKey = (req.headers['x-gemini-api-key'] as string) || process.env.GEMINI_API_KEY || process.env.API_KEY;

    if (!geminiKey) {
      return res.status(400).json({
        success: false,
        error: "Chave GEMINI_API_KEY não configurada no servidor ou no cabeçalho x-gemini-api-key."
      });
    }

    const prompt = `Você é o Mentor Chefe de Jurisprudência para o concurso de Auditor Federal de Controle Externo do TCU (Tribunal de Contas da União).
Analise o seguinte enunciado da Jurisprudência Selecionada do TCU e elabore uma explicação de alto rendimento para concursos de nível superior (FGV e Cebraspe).

DADOS DO ACÓRDÃO:
- Acórdão: ${acórdão || 'N/A'} - ${colegiado || 'TCU'}
- Relator: ${relator || 'N/A'}
- Área / Tema: ${area || 'Direito Administrativo'} / ${tema || 'Controle Externo'}
- Enunciado Oficial: "${enunciado}"

Responda ESTRITAMENTE em formato JSON com a seguinte estrutura:
{
  "teseCentral": "Resumo de 1 a 2 frases simples e contundentes explicando o que o TCU fixou.",
  "pegadinhaFGV": "Como a FGV ou o Cebraspe tentam confundir o candidato nesta matéria (ex: inversão de ônus, prazos, exceções).",
  "casoPratico": "Exemplo prático de 2 frases ilustrando uma auditoria real onde isso se aplica.",
  "flashcardFrente": "Pergunta direta e desafiadora de concurso sobre a tese.",
  "flashcardVerso": "Resposta objetiva baseada no entendimento do TCU."
}`;

    const geminiRes = await executarChamadaGeminiResiliente({
      apiKey: geminiKey,
      contents: prompt,
      config: {
        responseMimeType: "application/json"
      },
      contextoLog: "Jurisprudência Explicar"
    });

    const respostaTexto = geminiRes.text || "{}";
    let parsedJson = {};
    try {
      parsedJson = JSON.parse(respostaTexto);
    } catch {
      parsedJson = { teseCentral: respostaTexto };
    }
    const usageMetadata = geminiRes.usageMetadata || null;

    return res.json({
      success: true,
      analise: parsedJson,
      usageMetadata,
      modeloUtilizado: geminiRes.modeloUtilizado
    });
  } catch (error: any) {
    console.error("[Jurisprudência TCU] Erro no Gemini:", error.message);
    return res.status(500).json({ 
      success: false, 
      error: "Falha ao gerar explicação didática com IA.", 
      detalhes: error.message 
    });
  }
});

// =========================================================================
// ENDPOINT: EXTRAÇÃO INTELIGENTE DE SUMÁRIO / ÍNDICE DE AULAS (PDF/NOTBOOKLM)
// =========================================================================
app.post("/api/extrair-sumario", async (req, res) => {
  try {
    const { texto, aulaNumero, aulaTitulo, materiaNome } = req.body;

    if (!texto || typeof texto !== 'string' || texto.trim().length < 10) {
      return res.status(400).json({
        success: false,
        error: "Texto das páginas iniciais ou sumário insuficiente para extração."
      });
    }

    const geminiKey = (req.headers['x-gemini-api-key'] as string) || process.env.GEMINI_API_KEY || process.env.API_KEY;

    if (!geminiKey) {
      return res.status(400).json({
        success: false,
        error: "Chave GEMINI_API_KEY não configurada no servidor ou no cabeçalho x-gemini-api-key."
      });
    }

    const prompt = `Você é um analista pedagógico de elite especializado nos materiais preparatórios do Estratégia Concursos para a carreira de Auditor Federal de Controle Externo do Tribunal de Contas da União (TCU).

Analise o texto das páginas iniciais / sumário / índice da seguinte aula:
Matéria: ${materiaNome || 'Não especificada'}
Número da Aula sugerido: ${aulaNumero !== undefined && aulaNumero !== null ? aulaNumero : 'Identificar pelo texto'}
Título sugerido: ${aulaTitulo || 'Identificar pelo texto'}

TEXTO DO SUMÁRIO / PÁGINAS INICIAIS DO PDF:
---
${texto.slice(0, 15000)}
---

Sua missão é extrair com precisão cirúrgica:
1. O número da aula (ex: 0, 1, 2, 3...)
2. O título temático oficial da aula (ex: "Controle da Administração Pública", "Tomada de Contas Especial")
3. Uma lista de tags temáticas gerais da aula (de 3 a 8 termos técnicos, doutrinários ou legais, como "art. 71 CF/88", "Lei 8.443/92", "jurisprudência TCU")
4. A lista dos tópicos teóricos substantivos abordados na aula, com:
   - "ordem": número sequencial (1, 2, 3...)
   - "titulo": nome claro e conciso do tópico
   - "paginaInicio": número da página inicial indicada no sumário (inteiro ou null se não houver)
   - "paginaFim": número da página final indicada ou dedutível (inteiro ou null se não houver)
   - "tags": lista de 2 a 5 palavras-chave conceituais, termos doutrinários ou artigos de lei correspondentes ao tópico

ATENÇÃO:
- Descarte seções puramente acessórias ou finais como "Lista de Questões", "Gabarito", "Questões Comentadas", "Considerações Finais" ou "Apresentação", mantendo apenas o conteúdo teórico substantivo.
- Se houver páginas indicadas no sumário (ex: "1. Conceito ........... pág. 4 a 18"), preencha paginaInicio e paginaFim com precisão.

Responda ESTRITAMENTE em formato JSON com o seguinte schema:
{
  "aulaNumero": 0,
  "titulo": "Título da Aula",
  "tags": ["tag1", "tag2"],
  "topicos": [
    {
      "ordem": 1,
      "titulo": "Nome do Tópico",
      "paginaInicio": 1,
      "paginaFim": 10,
      "tags": ["termo1", "termo2"]
    }
  ]
}`;

    const geminiRes = await executarChamadaGeminiResiliente({
      apiKey: geminiKey,
      contents: prompt,
      config: {
        responseMimeType: "application/json"
      },
      contextoLog: "Extrair Sumário"
    });
    const respostaTexto = geminiRes.text || "{}";

    let parsedResult: any = null;
    try {
      parsedResult = JSON.parse(respostaTexto);
    } catch {
      const jsonMatch = respostaTexto.match(/```(?:json)?\s*([\s\S]*?)\s*```/) || respostaTexto.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsedResult = JSON.parse(jsonMatch[1] || jsonMatch[0]);
      } else {
        throw new Error("Não foi possível interpretar a resposta estruturada do Gemini.");
      }
    }

    if (parsedResult && typeof parsedResult === 'object') {
      parsedResult.modeloUtilizado = geminiRes.modeloUtilizado;
    }

    // Normalizar topicos para garantir ids únicos e consistência de tipos
    if (parsedResult && Array.isArray(parsedResult.topicos)) {
      parsedResult.topicos = parsedResult.topicos.map((topico: any, index: number) => ({
        id: `topico_${Date.now()}_${index}_${Math.random().toString(36).substring(2, 7)}`,
        ordem: typeof topico.ordem === 'number' ? topico.ordem : index + 1,
        titulo: String(topico.titulo || `Tópico ${index + 1}`).trim(),
        paginaInicio: typeof topico.paginaInicio === 'number' ? topico.paginaInicio : undefined,
        paginaFim: typeof topico.paginaFim === 'number' ? topico.paginaFim : undefined,
        tags: Array.isArray(topico.tags) ? topico.tags.map((t: any) => String(t).trim()).filter(Boolean) : [],
        concluido: false
      }));
    } else {
      parsedResult.topicos = [];
    }

    if (!Array.isArray(parsedResult.tags)) {
      parsedResult.tags = [];
    }

    return res.status(200).json({
      success: true,
      resultado: parsedResult,
      usageMetadata: geminiRes.usageMetadata || null
    });

  } catch (error: any) {
    console.error("[Extrair Sumário] Erro ao extrair tópicos com Gemini:", error);
    return res.status(500).json({
      success: false,
      error: error.message || "Erro interno ao processar e extrair tópicos do PDF com Gemini."
    });
  }
});

// =========================================================================
// ENDPOINT: CONCILIAÇÃO SEMÂNTICA NOTEBOOKLM <-> GRADE DE AULAS (GEMINI)
// =========================================================================
app.post("/api/conciliar-notebooklm", async (req, res) => {
  try {
    const { materiaId, materiaNome, materiaSigla, textoMarkdown, aulasCadastradas } = req.body;

    if (!textoMarkdown || typeof textoMarkdown !== 'string' || textoMarkdown.trim().length < 10) {
      return res.status(400).json({
        success: false,
        error: "Texto em Markdown do NotebookLM insuficiente para conciliação."
      });
    }

    const geminiKey = (req.headers['x-gemini-api-key'] as string) || process.env.GEMINI_API_KEY || process.env.API_KEY;

    if (!geminiKey) {
      return res.status(400).json({
        success: false,
        error: "Chave GEMINI_API_KEY não configurada no servidor ou no cabeçalho x-gemini-api-key."
      });
    }

    const gradeAulasInfo = Array.isArray(aulasCadastradas) && aulasCadastradas.length > 0
      ? aulasCadastradas.map((a: any) => ({
          id: a.id,
          numero: a.numero,
          titulo: a.titulo,
          professor: a.professor,
          modulo: a.modulo,
          subtopicos: Array.isArray(a.subtopicos) 
            ? a.subtopicos 
            : (Array.isArray(a.topicos) ? a.topicos.map((t: any) => t.titulo || t) : []),
          tags: a.tags || []
        }))
      : [];

    const prompt = `Você é um analista pedagógico de elite e auditor especialista em concursos públicos (Auditor Federal de Controle Externo do TCU / Estratégia Concursos).

O aluno exportou os sumários e tópicos de aulas gerados pelo NotebookLM ou extraídos de PDFs para a seguinte matéria:
Matéria: ${materiaNome || 'Não especificada'} (Sigla: ${materiaSigla || 'MAT'})

GRADE OFICIAL DE AULAS CADASTRADAS NO SISTEMA (com ID, número, título, professor e módulo):
${JSON.stringify(gradeAulasInfo, null, 2)}

TEXTO / MARKDOWN EXPORTADO DO NOTEBOOKLM / SUMÁRIO:
---
${textoMarkdown.slice(0, 150000)}
---

DIRETRIZES NORMATIVAS E DOUTRINÁRIAS DO EDITAL DO TCU:
Ao analisar a correspondência temática aula a aula, utilize seu conhecimento aprofundado do conteúdo programático de controle externo e auditoria:
- CF/88 (Arts. 70 a 75): Fiscalização Contábil, Financeira, Orçamentária e Patrimonial; Controle Interno e Controle Externo; Competências do TCU (julgamento de contas, fiscalização de atos, auditorias, cautelares, sanções, sustação de contratos pelo Congresso vs atos pelo TCU, parecer prévio).
- Lei Orgânica do TCU (Lei 8.443/92) e Regimento Interno (RITCU): Tomada de Contas Especial (TCE) (pressupostos, fases interna e externa, instauração, dispensa, prescrição e decadência); Processo no TCU (fase instrutiva, Ministério Público junto ao TCU - MPTCU, Plenário, 1ª e 2ª Câmaras); Sanções e Penalidades (multa proporcional ao dano, inabilitação para função de confiança, inidoneidade para licitar); Recursos (pedido de reexame, recurso de reconsideração, embargos de declaração, agravo, recurso de revisão).
- CF/88 (Art. 37) e Lei 9.784/99: Controle Administrativo e Judicial da Administração Pública; Princípios Expressos (LIMPE) e Implícitos; Processo Administrativo Federal.
- Nova Lei de Licitações e Contratos (Lei 14.133/2021): Planejamento, modalidades, critérios de julgamento, fiscalização e sanções em contratações públicas.
- AFO e Responsabilidade Fiscal (LC 101/2000): Orçamento público (PPA, LDO, LOA), créditos adicionais, receita e despesa pública, restos a pagar, despesa com pessoal e limites fiscais.
- Auditoria Governamental: Tipos e técnicas de auditoria (conformidade, operacional), achados e matriz de planejamento (NAT e ISSAI).

PROBLEMA FREQUENTE A RESOLVER (DESLOCAMENTO, NOMES DIVERGENTES E MÚLTIPLOS PROFESSORES NA MESMA MATÉRIA):
1. MATÉRIAS COM MAIS DE UM PROFESSOR (CONSTITUCIONAL E ADMINISTRATIVO):
   O aluno pode ter enviado um único texto contendo as aulas de DOIS professores juntos no mesmo Markdown (ou de um só).
   - Em DIREITO CONSTITUCIONAL (sigla CON):
     * Aulas 1 a 15 (CON_01 a CON_15) pertencem ao Prof. Fábio Ramos.
     * Aulas 16 a 36 (CON_16 a CON_36) pertencem ao Prof. João Trindade.
     * ATENÇÃO CRÍTICA: Os PDFs do Prof. João Trindade frequentemente reiniciam a numeração como 'Aula 01' ou 'Aula 00' nos materiais dele (ex: João Trindade 'Aula 01 - Teoria da Constituição' ou 'Poder Constituinte').
       NUNCA mapeie a 'Aula 01' do João Trindade para a 'Aula 01' do Fábio Ramos (CON_01)!
       Mapeie as aulas do Prof. João Trindade para o bloco de aulas dele (CON_16 a CON_36), de acordo com a temática (ex: Teoria da Constituição / Poder Constituinte -> CON_16 / CON_17).
   - Em DIREITO ADMINISTRATIVO (sigla ADM):
     * Aulas 1 a 22 (ADM_01 a ADM_22) pertencem ao Prof. Herbert Almeida.
     * Aulas 23 a 46 (ADM_23 a ADM_46) pertencem ao Prof. Antônio Daud Jr.
     * ATENÇÃO CRÍTICA: Os PDFs do Prof. Antônio Daud Jr frequentemente reiniciam em 'Aula 01' (ex: Daud 'Aula 01 - Regime Jurídico Administrativo').
       NUNCA mapeie a 'Aula 01' do Daud para a aula do Herbert (ADM_01)!
       Mapeie as aulas do Prof. Antônio Daud Jr para o bloco de aulas dele (ADM_23 a ADM_46).
2. Cada bloco de aula no Markdown pode conter no cabeçalho ou texto quem é o professor (ex: 'Professor: Fábio Ramos', 'João Trindade', 'Herbert Almeida', 'Antônio Daud Jr'). Preencha o campo "professorDetectado" com o nome padronizado.
3. DESLOCAMENTO: Muitas vezes o aluno renomeia o arquivo PDF 'Aula 00' como 'Aula 01' no NotebookLM. Quando isso acontece, há um deslocamento da numeração (ex: o bloco identificado como 'Aula 01' trata, na verdade, dos temas da 'Aula 00' cadastrada; o bloco 'Aula 02' trata da 'Aula 01', etc.).
4. O título de uma aula no PDF muitas vezes difere do título cadastrado no sistema, mesmo sendo a MESMA aula.
5. NÃO SE LIMITE A PALAVRAS LITERAIS OU NÚMEROS. Avalie a afinidade temática, o professor, as normas citadas e a ementa de subtópicos para casar cada aula do texto com a aula correta da grade cadastrada.

SUA MISSÃO:
1. Confrontar tematicamente e semanticamente cada bloco de aula do Markdown com a grade de aulas cadastradas, respeitando estritamente a separação dos professores.
2. Identificar se existe um deslocamento geral (+1, 0, -1):
   - -1 se o bloco no texto diz 'Aula 01', mas seu conteúdo aborda o assunto da 'Aula 00' cadastrada (shift de -1).
   - 0 se a numeração no texto corresponde diretamente à grade.
   - +1 se o bloco diz 'Aula 00', mas aborda o conteúdo da 'Aula 01' cadastrada.
3. Redigir um diagnóstico amigável e claro em português para o aluno.
4. Para CADA bloco de aula no Markdown extrair:
   - "numeroDetectadoTexto": número original da aula escrito no Markdown (ex: 1).
   - "tituloDetectadoTexto": título original extraído do cabeçalho da aula no texto.
   - "professorDetectado": nome completo e limpo do professor identificado no texto ou cabeçalho "Professor: ..." de QUALQUER matéria (ex: "Prof.ª Luciana de Paula Marinho", "Prof. Ricardo Vale e Profa. Nádia Carolina", "Prof. João Trindade", "Prof. Herbert Almeida", "Prof. Antônio Daud Jr", "Guilherme Sant'Anna e Tonyvan de Carvalho Oliveira", etc.). Só retorne null se realmente não houver nenhum nome de professor no texto.
   - "aulaNumeroDestino": número da aula na grade cadastrada que realmente aborda este conteúdo temático (ex: 16 se for a primeira aula do João Trindade).
   - "aulaIdDestino": id da aula na grade cadastrada (ex: "CON_16") se corresponder a uma existente; OU a string "nova" se for um conteúdo inédito não coberto pelas aulas cadastradas.
   - "tituloSugerido": título padronizado e didático sugerido para a aula.
   - "normasEConceitosChave": array com 2 a 5 normas, artigos ou conceitos-chave da matéria identificados no conteúdo.
   - "confianca": "alta" | "media" | "baixa".
   - "justificativa": frase curta explicando a correlação semântica e autoria do professor.
   - "tags": 2 a 6 palavras-chave/tags gerais da aula.
   - "topicos": array dos tópicos teóricos substantivos da aula:
     - "ordem": 1, 2, 3...
     - "titulo": nome do tópico limpo (sem marcadores de bullet nem numerações redundantes).
     - "paginaInicio": inteiro ou null se ausente.
     - "paginaFim": inteiro ou null se ausente.
     - "tags": array de termos conceituais/doutrinários correspondentes.
   ATENÇÃO: Descarte completamente seções acessórias como 'Lista de Questões', 'Gabarito', 'Questões Comentadas', 'Apresentação' ou 'Considerações Finais'.

Responda ESTRITAMENTE em formato JSON com o seguinte schema:
{
  "deslocamentoGeral": -1,
  "diagnostico": "Mensagem explicativa",
  "aulas": [
    {
      "numeroDetectadoTexto": 1,
      "tituloDetectadoTexto": "Teoria da Constituição",
      "professorDetectado": "Prof. João Trindade",
      "aulaNumeroDestino": 16,
      "aulaIdDestino": "CON_16",
      "tituloSugerido": "Teoria da Constituição e Conceitos Fundamentais",
      "normasEConceitosChave": ["Arts. 1º-4º CF/88", "Conceito de Constituição", "Poder Constituinte"],
      "confianca": "alta",
      "justificativa": "Mapeado para o módulo do Prof. João Trindade na Aula 16 (CON_16).",
      "tags": ["constitucional", "trindade", "cf88"],
      "topicos": [
        {
          "ordem": 1,
          "titulo": "Nome do Tópico",
          "paginaInicio": 1,
          "paginaFim": 15,
          "tags": ["termo1"]
        }
      ]
    }
  ]
}`;

    const geminiRes = await executarChamadaGeminiResiliente({
      apiKey: geminiKey,
      contents: prompt,
      config: {
        responseMimeType: "application/json"
      },
      contextoLog: "Conciliar NotebookLM"
    });
    const respostaTexto = geminiRes.text || "{}";

    let parsedResult: any = null;
    try {
      parsedResult = JSON.parse(respostaTexto);
    } catch {
      const jsonMatch = respostaTexto.match(/```(?:json)?\s*([\s\S]*?)\s*```/) || respostaTexto.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsedResult = JSON.parse(jsonMatch[1] || jsonMatch[0]);
      } else {
        throw new Error("Não foi possível interpretar a resposta estruturada do Gemini.");
      }
    }

    // Normalizar retorno
    const deslocamentoGeral = typeof parsedResult?.deslocamentoGeral === 'number' ? parsedResult.deslocamentoGeral : 0;
    const diagnostico = String(parsedResult?.diagnostico || 'Conciliação semântica concluída.');
    
    let aulasReconciliadas: any[] = [];
    if (Array.isArray(parsedResult?.aulas)) {
      const existingNumbers = new Set(gradeAulasInfo.map((a: any) => a.numero));
      const allocatedNumbers = new Set(existingNumbers);

      aulasReconciliadas = parsedResult.aulas.map((aula: any, index: number) => {
        const rawDestinoId = String(aula.aulaIdDestino || '').trim().toLowerCase();
        const isExplicitNova = rawDestinoId === 'nova' || rawDestinoId.startsWith('nova') || rawDestinoId === 'inedita' || rawDestinoId === 'inédita' || rawDestinoId === 'null' || rawDestinoId === 'nenhuma';

        const numTexto = typeof aula.numeroDetectadoTexto === 'number' ? aula.numeroDetectadoTexto : index;
        let numDestino = typeof aula.aulaNumeroDestino === 'number' ? Math.max(0, aula.aulaNumeroDestino) : numTexto;

        // Localizar aula cadastrada se não for explicitamente nova
        let aulaCadastradaMatch: any = undefined;
        if (!isExplicitNova) {
          if (aula.aulaIdDestino) {
            aulaCadastradaMatch = gradeAulasInfo.find((a: any) => a.id === aula.aulaIdDestino);
          }
          if (!aulaCadastradaMatch) {
            aulaCadastradaMatch = gradeAulasInfo.find((a: any) => a.numero === numDestino);
          }
        }

        let aulaIdFinal: string;
        if (isExplicitNova) {
          aulaIdFinal = 'nova';
          if (allocatedNumbers.has(numDestino)) {
            const maxAllocated = allocatedNumbers.size > 0 ? Math.max(...Array.from(allocatedNumbers)) : -1;
            numDestino = maxAllocated + 1;
          }
          allocatedNumbers.add(numDestino);
        } else if (aulaCadastradaMatch) {
          aulaIdFinal = aulaCadastradaMatch.id;
          numDestino = aulaCadastradaMatch.numero;
        } else {
          aulaIdFinal = 'nova';
          if (allocatedNumbers.has(numDestino)) {
            const maxAllocated = allocatedNumbers.size > 0 ? Math.max(...Array.from(allocatedNumbers)) : -1;
            numDestino = maxAllocated + 1;
          }
          allocatedNumbers.add(numDestino);
        }

        const tituloDetectadoTexto = String(aula.tituloDetectadoTexto || aula.tituloOriginal || '').trim() || undefined;
        const tituloSugerido = String(aula.tituloSugerido || '').trim() || undefined;

        const normasEConceitosChave = Array.isArray(aula.normasEConceitosChave)
          ? aula.normasEConceitosChave.map((n: any) => String(n).trim()).filter(Boolean)
          : [];

        const topicosNormalizados = Array.isArray(aula.topicos) ? aula.topicos.map((topico: any, tIdx: number) => ({
          id: `topico_${numDestino}_${tIdx + 1}_${Math.random().toString(36).substring(2, 7)}`,
          ordem: typeof topico.ordem === 'number' ? topico.ordem : tIdx + 1,
          titulo: String(topico.titulo || `Tópico ${tIdx + 1}`).trim(),
          paginaInicio: typeof topico.paginaInicio === 'number' ? topico.paginaInicio : undefined,
          paginaFim: typeof topico.paginaFim === 'number' ? topico.paginaFim : undefined,
          tags: Array.isArray(topico.tags) ? topico.tags.map((t: any) => String(t).trim()).filter(Boolean) : [],
          concluido: false
        })) : [];

        const tituloFinal = String(
          (aulaIdFinal === 'nova' ? (tituloSugerido || tituloDetectadoTexto) : (tituloSugerido || aulaCadastradaMatch?.titulo || tituloDetectadoTexto)) ||
          `Aula ${String(numDestino).padStart(2, '0')}`
        ).trim();

        return {
          numero: numDestino,
          numeroDetectadoTexto: numTexto,
          tituloDetectadoTexto,
          tituloSugerido,
          aulaNumeroDestino: numDestino,
          aulaIdDestino: aulaIdFinal,
          aulaCadastradaTitulo: aulaCadastradaMatch?.titulo || undefined,
          normasEConceitosChave,
          titulo: tituloFinal,
          confianca: (['alta', 'media', 'baixa'].includes(aula.confianca) ? aula.confianca : 'media') as 'alta' | 'media' | 'baixa',
          justificativa: String(aula.justificativa || 'Correspondência temática identificada por IA.'),
          tags: Array.isArray(aula.tags) ? aula.tags.map((t: any) => String(t).trim()).filter(Boolean) : [],
          topicos: topicosNormalizados
        };
      });
    }

    return res.status(200).json({
      success: true,
      resultado: {
        deslocamentoGeral,
        diagnostico,
        modeloUtilizado: geminiRes.modeloUtilizado,
        aulas: aulasReconciliadas
      },
      usageMetadata: geminiRes.usageMetadata || null
    });

  } catch (error: any) {
    console.error("[Conciliar NotebookLM] Erro ao conciliar com Gemini:", error);
    return res.status(500).json({
      success: false,
      error: error.message || "Erro interno ao conciliar sumário do NotebookLM com a grade de aulas."
    });
  }
});


// =========================================================================
// HUB DE SINCRONIZAÇÃO EM TEMPO REAL MULTI-DISPOSITIVO (MACBOOK <-> SMARTPHONE)
// =========================================================================
interface LiveSyncClient {
  id: string;
  userId: string;
  deviceId: string;
  res: express.Response;
}

const SERVER_BOOT_ID = `boot_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const LIVE_SYNC_SNAPSHOT_PATH = path.join(process.cwd(), ".live_sync_snapshot.json");

const liveSyncClients = new Map<string, LiveSyncClient>();
const latestLiveSyncState = new Map<string, any>();
const deletedLogIdsByUser = new Map<string, Set<string>>();
let liveSyncRevision = 0;
let saveSnapshotTimer: NodeJS.Timeout | null = null;

function loadLiveSyncSnapshot() {
  try {
    if (!fs.existsSync(LIVE_SYNC_SNAPSHOT_PATH)) return;
    const raw = fs.readFileSync(LIVE_SYNC_SNAPSHOT_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    if (typeof parsed?.liveSyncRevision === "number" && parsed.liveSyncRevision > liveSyncRevision) {
      liveSyncRevision = parsed.liveSyncRevision;
    }
    if (parsed?.states && typeof parsed.states === "object") {
      for (const [k, v] of Object.entries(parsed.states)) {
        if (v) latestLiveSyncState.set(k, v);
      }
    }
    if (parsed?.deletedLogIds && typeof parsed.deletedLogIds === "object") {
      for (const [k, arr] of Object.entries(parsed.deletedLogIds)) {
        if (Array.isArray(arr)) {
          deletedLogIdsByUser.set(k, new Set(arr.map(String)));
        }
      }
    }
    console.log(`[LiveSync] Snapshot restaurado do disco (revision=${liveSyncRevision}, states=${latestLiveSyncState.size})`);
  } catch (err) {
    console.warn("[LiveSync] Aviso ao carregar snapshot:", err);
  }
}

function scheduleSaveLiveSyncSnapshot() {
  if (saveSnapshotTimer) {
    clearTimeout(saveSnapshotTimer);
  }
  saveSnapshotTimer = setTimeout(() => {
    saveSnapshotTimer = null;
    try {
      const statesObj: Record<string, any> = {};
      for (const [k, v] of latestLiveSyncState.entries()) {
        statesObj[k] = v;
      }
      const deletedObj: Record<string, string[]> = {};
      for (const [k, s] of deletedLogIdsByUser.entries()) {
        deletedObj[k] = Array.from(s);
      }
      const tmpPath = `${LIVE_SYNC_SNAPSHOT_PATH}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify({ liveSyncRevision, states: statesObj, deletedLogIds: deletedObj }));
      fs.renameSync(tmpPath, LIVE_SYNC_SNAPSHOT_PATH);
    } catch (err) {
      console.warn("[LiveSync] Aviso ao salvar snapshot:", err);
    }
  }, 400);
}

loadLiveSyncSnapshot();

function getDeletedLogIdsSet(userId: string): Set<string> {
  const set = new Set<string>();
  KNOWN_GHOST_LOG_IDS.forEach((id) => set.add(id));
  const defaultSet = deletedLogIdsByUser.get("default");
  if (defaultSet) {
    defaultSet.forEach((id) => set.add(id));
  }
  if (userId && userId !== "default") {
    const userSet = deletedLogIdsByUser.get(userId);
    if (userSet) {
      userSet.forEach((id) => set.add(id));
    }
  }
  return set;
}

const KNOWN_GHOST_LOG_IDS = new Set<string>([
  'log_1793910525590_0_uxp47',
  'qc_1794051338794_o8hw0',
]);

function filterHistoricoLogs(logs: any[], deletedSet: Set<string>, userId?: string): any[] {
  if (!Array.isArray(logs) || logs.length === 0) return logs || [];
  const uid = userId || "";
  return logs.filter((l: any) => {
    if (!l || !l.id) return false;
    const id = String(l.id);
    const cleanId = uid && id.startsWith(`${uid}_`) ? id.slice(uid.length + 1) : id;
    if (KNOWN_GHOST_LOG_IDS.has(id) || KNOWN_GHOST_LOG_IDS.has(cleanId)) return false;
    if (id.startsWith('qc_') && l.comentarios && l.comentarios.includes('Q_HTTP_ONDA5_')) return false;
    if (deletedSet && deletedSet.size > 0) {
      if (deletedSet.has(id) || deletedSet.has(cleanId) || (uid && deletedSet.has(`${uid}_${cleanId}`))) {
        return false;
      }
    }
    return true;
  });
}

function computeAuthoritativeState(packet: any, overrideScope?: string) {
  if (!packet) return null;
  const nowMs = Date.now();
  const conf = packet.configuracoes ? { ...packet.configuracoes } : {};

  if (conf.timer_rodando && conf.timer_anchor_server_ms && Number(conf.timer_anchor_server_ms) > 0) {
    const baseSec = Number(conf.timer_base_segundos ?? conf.timer_segundos) || 0;
    const elapsedSec = Math.max(0, Math.floor((nowMs - Number(conf.timer_anchor_server_ms)) / 1000));
    if (conf.timer_modo_regressivo) {
      const remaining = Math.max(0, baseSec - elapsedSec);
      conf.timer_segundos = remaining;
      if (remaining <= 0) {
        conf.timer_rodando = false;
        conf.timer_anchor_server_ms = null;
        conf.timer_base_segundos = 0;
      }
    } else {
      conf.timer_segundos = baseSec + elapsedSec;
    }
    conf.timer_timestamp_ultimo_tick = nowMs;
  }

  const effectiveUserId = packet.userId || "default";
  const deletedSet = getDeletedLogIdsSet(effectiveUserId);
  if (Array.isArray(conf.deleted_log_ids)) {
    conf.deleted_log_ids.forEach((id: string) => {
      if (id) deletedSet.add(String(id));
    });
  }
  const deletedArr = Array.from(deletedSet);
  conf.deleted_log_ids = deletedArr;

  const filteredHistorico = packet.historico
    ? filterHistoricoLogs(packet.historico, deletedSet, effectiveUserId)
    : packet.historico;

  return {
    ...packet,
    serverBootId: SERVER_BOOT_ID,
    scope: overrideScope || packet.scope || "full",
    lastPushScope: packet.scope || "full",
    serverNowMs: nowMs,
    configuracoes: conf,
    historico: filteredHistorico,
    deletedLogIds: deletedArr,
  };
}

function mergeAulasPreservandoTopicos(incomingMaterias: any[], existingMaterias: any[] = []): any[] {
  if (!Array.isArray(incomingMaterias)) return existingMaterias || [];
  const existingMap = new Map<string, any>();
  if (Array.isArray(existingMaterias)) {
    for (const m of existingMaterias) {
      if (m && Array.isArray(m.aulas)) {
        for (const a of m.aulas) {
          if (a && a.id) {
            existingMap.set(a.id, a);
            if (a.numero !== undefined) {
              existingMap.set(`${m.id || m.sigla}_${a.numero}`, a);
            }
          }
        }
      }
    }
  }

  return incomingMaterias.map((m: any) => {
    if (!m || !Array.isArray(m.aulas)) return m;
    return {
      ...m,
      aulas: m.aulas.map((a: any) => {
        const prevAula = existingMap.get(a.id) || existingMap.get(`${m.id || m.sigla}_${a.numero}`);
        const hasIncomingTopicos = Array.isArray(a.topicos) && a.topicos.length > 0;
        const hasPrevTopicos = prevAula && Array.isArray(prevAula.topicos) && prevAula.topicos.length > 0;
        const isIncomingReset =
          (Number(a.horasEstudadas) || 0) === 0 &&
          (Number(a.questoesResolvidas) || 0) === 0 &&
          (!a.status || a.status === "Não Iniciado");

        let mergedTopicos = hasIncomingTopicos ? a.topicos : (hasPrevTopicos ? prevAula.topicos : (a.topicos || []));
        if (hasIncomingTopicos && hasPrevTopicos) {
          const prevTopMap = new Map<string, any>();
          prevAula.topicos.forEach((pt: any) => {
            if (pt && pt.id) prevTopMap.set(pt.id, pt);
            if (pt && pt.ordem !== undefined) prevTopMap.set(`ord:${pt.ordem}`, pt);
            if (pt && pt.numero !== undefined) prevTopMap.set(`num:${pt.numero}`, pt);
          });
          mergedTopicos = a.topicos.map((it: any) => {
            const pt =
              (it && it.id && prevTopMap.get(it.id)) ||
              (it && it.ordem !== undefined && prevTopMap.get(`ord:${it.ordem}`)) ||
              (it && it.numero !== undefined && prevTopMap.get(`num:${it.numero}`));
            if (!pt) return it;
            if (isIncomingReset) {
              return {
                ...pt,
                ...it,
                concluido: Boolean(it.concluido),
                questoesResolvidas: it.questoesResolvidas > 0 ? it.questoesResolvidas : undefined,
                questoesAcertadas: it.questoesResolvidas > 0 ? it.questoesAcertadas : undefined,
                questoesErradas: it.questoesResolvidas > 0 ? it.questoesErradas : undefined,
              };
            }
            const acertos = it.questoesAcertadas !== undefined ? (it.questoesAcertadas || 0) : (pt.questoesAcertadas || 0);
            const erros = it.questoesErradas !== undefined ? (it.questoesErradas || 0) : (pt.questoesErradas || 0);
            const resolvidas = it.questoesResolvidas !== undefined
              ? Math.max(it.questoesResolvidas || 0, acertos + erros)
              : Math.max(pt.questoesResolvidas || 0, acertos + erros);
            return {
              ...pt,
              ...it,
              concluido: Boolean(it.concluido !== undefined ? it.concluido : pt.concluido),
              questoesResolvidas: resolvidas > 0 ? resolvidas : undefined,
              questoesAcertadas: resolvidas > 0 ? acertos : undefined,
              questoesErradas: resolvidas > 0 ? erros : undefined,
            };
          });
        }

        return {
          ...a,
          topicos: mergedTopicos,
          tags: (Array.isArray(a.tags) && a.tags.length > 0) ? a.tags : (prevAula?.tags || a.tags || []),
          sumarioRaw: a.sumarioRaw || prevAula?.sumarioRaw || '',
          professor: a.professor || prevAula?.professor,
          modulo: a.modulo || prevAula?.modulo,
        };
      })
    };
  });
}

function getExistingLiveState(userId: string) {
  const byUser = latestLiveSyncState.get(userId);
  const byDefault = latestLiveSyncState.get("default");
  if (byUser && byDefault) {
    return (byUser.revision || 0) >= (byDefault.revision || 0) ? byUser : byDefault;
  }
  return byUser || byDefault || null;
}

function hasActiveLiveSession(state: any): boolean {
  if (!state?.configuracoes) return false;
  const c = state.configuracoes;
  if (c.timer_rodando) return true;
  if ((Number(c.timer_segundos) || 0) > 0) return true;
  const gab = c.timer_gabarito_multi_aulas || {};
  const hasGab = Object.values(gab).some(
    (g: any) =>
      (g?.acertos?.length || 0) > 0 ||
      (g?.erros?.length || 0) > 0 ||
      (g?.topicos && Object.keys(g.topicos).length > 0)
  );
  if (hasGab) return true;
  if ((c.timer_correct_list?.length || 0) > 0 || (c.timer_wrong_list?.length || 0) > 0) return true;
  return false;
}

app.get("/api/version", (_req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  let bundleHash = "dev";
  try {
    const distIndex = path.join(process.cwd(), "dist", "index.html");
    if (fs.existsSync(distIndex)) {
      const html = fs.readFileSync(distIndex, "utf-8");
      const match = html.match(/\/assets\/(index-[A-Za-z0-9_-]+\.js)/);
      if (match && match[1]) {
        bundleHash = match[1];
      }
    }
  } catch {
    // fallback
  }
  return res.json({
    version: "v42-20261119",
    bundleHash,
    timestamp: Date.now(),
  });
});

app.get("/api/live-sync/state", (req, res) => {
  const userId = String(req.query.userId || "default");
  const knownRevision = Number(req.query.knownRevision || 0);
  const existingState = getExistingLiveState(userId);
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  const authState = computeAuthoritativeState(existingState, "full");
  if (
    knownRevision > 0 &&
    authState &&
    Number(authState.revision) === knownRevision
  ) {
    const c = authState.configuracoes || {};
    return res.json({
      success: true,
      unchanged: true,
      serverBootId: SERVER_BOOT_ID,
      serverNowMs: authState.serverNowMs || Date.now(),
      revision: authState.revision,
      timer: {
        timer_rodando: Boolean(c.timer_rodando),
        timer_segundos: Number(c.timer_segundos) || 0,
        timer_base_segundos: Number(c.timer_base_segundos ?? c.timer_segundos) || 0,
        timer_modo_regressivo: Boolean(c.timer_modo_regressivo),
        timer_anchor_server_ms: c.timer_anchor_server_ms || null,
      },
    });
  }
  return res.json({
    success: true,
    serverBootId: SERVER_BOOT_ID,
    serverNowMs: Date.now(),
    state: authState,
  });
});

app.get("/api/live-sync/stream", (req, res) => {
  const userId = String(req.query.userId || "default");
  const deviceId = String(req.query.deviceId || "unknown");
  const clientId = `${userId}_${deviceId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no"); // Desabilita buffering no Nginx para entrega instantânea
  res.flushHeaders?.();

  res.write(`data: ${JSON.stringify({ type: "connected", clientId, serverBootId: SERVER_BOOT_ID, serverNowMs: Date.now() })}\n\n`);

  // Envia imediatamente o estado autoritativo completo em memória para sincronizar ao abrir a página
  const existingState = getExistingLiveState(userId);
  if (existingState) {
    res.write(`data: ${JSON.stringify(computeAuthoritativeState(existingState, "full"))}\n\n`);
  }

  liveSyncClients.set(clientId, { id: clientId, userId, deviceId, res });

  const heartbeat = setInterval(() => {
    try {
      res.write(`: ping ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      liveSyncClients.delete(clientId);
    }
  }, 15000);

  req.on("close", () => {
    clearInterval(heartbeat);
    liveSyncClients.delete(clientId);
  });
});

const VALID_MATERIA_IDS_17 = new Set([
  "controle_externo",
  "afo_dir_financeiro",
  "auditoria_gov",
  "dir_constitucional",
  "dir_administrativo",
  "contabilidade_publica",
  "contabilidade_geral",
  "analise_dados_ti",
  "economia_setor_p",
  "portugues_redacao",
  "lingua_inglesa",
  "raciocinio_logico",
  "estatistica",
  "direito_civil",
  "direito_processual_civil",
  "direito_penal",
  "administracao_publica",
]);

function sanitizeIncomingCiclo(incomingCiclo: any, existingCiclo: any, materiasList?: any[]) {
  if (!incomingCiclo || typeof incomingCiclo !== "object" || !Array.isArray(incomingCiclo.itens)) {
    return existingCiclo || incomingCiclo;
  }

  const validIds = new Set<string>(VALID_MATERIA_IDS_17);
  if (Array.isArray(materiasList)) {
    materiasList.forEach((m: any) => {
      if (m && typeof m.id === "string") validIds.add(m.id);
    });
  }

  const seen = new Set<string>();
  const validIncomingItens = incomingCiclo.itens.filter((it: any) => {
    if (!it || typeof it.materiaId !== "string" || !validIds.has(it.materiaId)) return false;
    if (seen.has(it.materiaId)) return false;
    seen.add(it.materiaId);
    return true;
  });

  const existingValidCount = Array.isArray(existingCiclo?.itens)
    ? existingCiclo.itens.filter((it: any) => it && validIds.has(it.materiaId)).length
    : 0;

  // Nunca permitir que um ciclo truncado/sintético sobrescreva um ciclo mais completo já existente
  if (existingValidCount > 0 && validIncomingItens.length < existingValidCount) {
    const clampedIdx =
      typeof incomingCiclo.itemAtualIndice === "number" &&
      incomingCiclo.itemAtualIndice >= 0 &&
      incomingCiclo.itemAtualIndice < existingCiclo.itens.length
        ? incomingCiclo.itemAtualIndice
        : existingCiclo.itemAtualIndice || 0;
    return {
      ...existingCiclo,
      itemAtualIndice: clampedIdx,
    };
  }

  if (validIncomingItens.length === 0) {
    return existingCiclo || null;
  }

  return {
    ...incomingCiclo,
    itens: validIncomingItens.map((it: any, idx: number) => ({
      ...it,
      tempoMinutos:
        Number.isFinite(Number(it.tempoMinutos)) && Number(it.tempoMinutos) > 0
          ? Math.round(Number(it.tempoMinutos))
          : 90,
      Ordem: idx + 1,
    })),
    itemAtualIndice: Math.min(
      Math.max(0, Number(incomingCiclo.itemAtualIndice) || 0),
      Math.max(0, validIncomingItens.length - 1)
    ),
  };
}

function broadcastLiveSync(packet: any, targetUserId: string, excludeDeviceId?: string) {
  const authoritativePacket = computeAuthoritativeState(packet);
  const serialized = `data: ${JSON.stringify(authoritativePacket)}\n\n`;
  let deliveredCount = 0;

  for (const [id, client] of liveSyncClients.entries()) {
    const sameUserOrLan =
      client.userId === targetUserId ||
      client.userId === "default" ||
      targetUserId === "default";
    if (sameUserOrLan && (!excludeDeviceId || client.deviceId !== excludeDeviceId)) {
      try {
        client.res.write(serialized);
        deliveredCount++;
      } catch {
        liveSyncClients.delete(id);
      }
    }
  }
  return { authoritativePacket, deliveredCount };
}

app.post("/api/live-sync/push", (req, res) => {
  try {
    const {
      userId = "default",
      senderDeviceId = "unknown",
      scope = "full",
      isExplicitUserAction = false,
      configuracoes,
      ciclo,
      materias,
      historico,
      simulados,
      revisoes,
      redacoes,
      deletedLogIds,
    } = req.body || {};

    const targetUserId = String(userId || "default");
    const nowMs = Date.now();

    // Registra tombstones recebidos
    const incomingTombstones = [
      ...(Array.isArray(deletedLogIds) ? deletedLogIds : []),
      ...(Array.isArray(configuracoes?.deleted_log_ids) ? configuracoes.deleted_log_ids : []),
    ];
    if (incomingTombstones.length > 0) {
      if (!deletedLogIdsByUser.has(targetUserId)) {
        deletedLogIdsByUser.set(targetUserId, new Set());
      }
      if (!deletedLogIdsByUser.has("default")) {
        deletedLogIdsByUser.set("default", new Set());
      }
      const userTombstones = deletedLogIdsByUser.get(targetUserId)!;
      const defaultTombstones = deletedLogIdsByUser.get("default")!;
      incomingTombstones.forEach((id: string) => {
        if (id) {
          userTombstones.add(String(id));
          defaultTombstones.add(String(id));
        }
      });
    }

    const existing = getExistingLiveState(targetUserId);

    // Se o estado existente tiver logs deletados, purga imediatamente
    const currentDeletedSet = getDeletedLogIdsSet(targetUserId);
    if (existing && Array.isArray(existing.historico) && currentDeletedSet.size > 0) {
      existing.historico = filterHistoricoLogs(existing.historico, currentDeletedSet, targetUserId);
    }

    // Proteção contra sobrescrita acidental no mount de um segundo dispositivo quando já há sessão ativa
    if (scope === "full" && !isExplicitUserAction && existing && hasActiveLiveSession(existing)) {
      const incomingHasNoSession = !hasActiveLiveSession({ configuracoes });
      if (incomingHasNoSession) {
        return res.json({
          success: true,
          ignoredStaleMountPush: true,
          revision: existing.revision || liveSyncRevision,
          serverNowMs: nowMs,
          state: computeAuthoritativeState(existing, "full"),
        });
      }
    }

    const prevConf = existing?.configuracoes ? { ...existing.configuracoes } : {};
    const incomingConf = configuracoes ? { ...configuracoes } : {};
    let mergedConf: any = { ...prevConf };

    if (scope === "gabarito") {
      // Atualiza SOMENTE campos de gabarito e aula selecionada, preservando intacto o cronômetro em execução!
      mergedConf = {
        ...prevConf,
        sender_device_id: senderDeviceId,
        timer_gabarito_multi_aulas:
          incomingConf.timer_gabarito_multi_aulas !== undefined
            ? incomingConf.timer_gabarito_multi_aulas
            : prevConf.timer_gabarito_multi_aulas || {},
        timer_correct_list:
          incomingConf.timer_correct_list !== undefined
            ? incomingConf.timer_correct_list
            : prevConf.timer_correct_list || [],
        timer_wrong_list:
          incomingConf.timer_wrong_list !== undefined
            ? incomingConf.timer_wrong_list
            : prevConf.timer_wrong_list || [],
        timer_aulas_foco_ids:
          incomingConf.timer_aulas_foco_ids !== undefined
            ? incomingConf.timer_aulas_foco_ids
            : prevConf.timer_aulas_foco_ids || [],
        timer_aula_selecionada_id:
          incomingConf.timer_aula_selecionada_id !== undefined
            ? incomingConf.timer_aula_selecionada_id
            : prevConf.timer_aula_selecionada_id || "",
        timer_limite_questoes:
          incomingConf.timer_limite_questoes !== undefined
            ? incomingConf.timer_limite_questoes
            : prevConf.timer_limite_questoes || 50,
        data_prova: incomingConf.data_prova ?? prevConf.data_prova,
        meta_aulas_semana: incomingConf.meta_aulas_semana !== undefined
          ? Math.max(1, Number(incomingConf.meta_aulas_semana) || 6)
          : (prevConf.meta_aulas_semana ? Math.max(1, Number(prevConf.meta_aulas_semana) || 6) : 6),
      };
    } else if (scope === "timer") {
      // Atualiza campos de cronômetro preservando intacto o gabarito que já esteja registrado no servidor
      const prevHasGab =
        (prevConf.timer_gabarito_multi_aulas && Object.keys(prevConf.timer_gabarito_multi_aulas).length > 0) ||
        (prevConf.timer_correct_list?.length || 0) > 0 ||
        (prevConf.timer_wrong_list?.length || 0) > 0;

      mergedConf = {
        ...prevConf,
        ...incomingConf,
        sender_device_id: senderDeviceId,
        timer_gabarito_multi_aulas: prevHasGab
          ? prevConf.timer_gabarito_multi_aulas
          : incomingConf.timer_gabarito_multi_aulas ?? prevConf.timer_gabarito_multi_aulas ?? {},
        timer_correct_list: prevHasGab
          ? prevConf.timer_correct_list
          : incomingConf.timer_correct_list ?? prevConf.timer_correct_list ?? [],
        timer_wrong_list: prevHasGab
          ? prevConf.timer_wrong_list
          : incomingConf.timer_wrong_list ?? prevConf.timer_wrong_list ?? [],
        timer_aulas_foco_ids:
          prevConf.timer_aulas_foco_ids?.length > 0
            ? prevConf.timer_aulas_foco_ids
            : incomingConf.timer_aulas_foco_ids ?? [],
        timer_aula_selecionada_id:
          prevConf.timer_aula_selecionada_id || incomingConf.timer_aula_selecionada_id || "",
        timer_limite_questoes:
          prevConf.timer_limite_questoes || incomingConf.timer_limite_questoes || 50,
      };

      const incomingSec = Number(incomingConf.timer_segundos) || 0;
      const isStaticFullOverwriteOfRunningTimer =
        Boolean(prevConf.timer_rodando) &&
        mergedConf.timer_rodando === false &&
        incomingSec > 0 &&
        (
          incomingSec === Number(prevConf.timer_base_segundos) ||
          (incomingConf.timer_hora_inicio == null && prevConf.timer_hora_inicio != null)
        );

      if (isStaticFullOverwriteOfRunningTimer) {
        const authPrev = computeAuthoritativeState(existing);
        const currentAuthSec = Number(authPrev?.configuracoes?.timer_segundos) || 0;
        mergedConf.timer_rodando = Boolean(authPrev?.configuracoes?.timer_rodando ?? true);
        mergedConf.timer_anchor_server_ms = authPrev?.configuracoes?.timer_anchor_server_ms ?? prevConf.timer_anchor_server_ms;
        mergedConf.timer_base_segundos = authPrev?.configuracoes?.timer_base_segundos ?? prevConf.timer_base_segundos;
        mergedConf.timer_segundos = currentAuthSec;
        mergedConf.timer_modo_regressivo = prevConf.timer_modo_regressivo;
        mergedConf.timer_hora_inicio = prevConf.timer_hora_inicio;
        mergedConf.timer_timestamp_inicio = prevConf.timer_timestamp_inicio;
      } else if (mergedConf.timer_rodando) {
        let shouldReanchor = true;
        if (
          prevConf.timer_rodando &&
          prevConf.timer_anchor_server_ms &&
          prevConf.timer_modo_regressivo === mergedConf.timer_modo_regressivo
        ) {
          const authPrev = computeAuthoritativeState(existing);
          const currentAuthSec = Number(authPrev?.configuracoes?.timer_segundos) || 0;
          if (Math.abs(currentAuthSec - incomingSec) <= 2 && incomingSec > 0) {
            shouldReanchor = false;
            mergedConf.timer_anchor_server_ms = prevConf.timer_anchor_server_ms;
            mergedConf.timer_base_segundos = prevConf.timer_base_segundos;
          }
        }
        if (shouldReanchor) {
          mergedConf.timer_anchor_server_ms = nowMs;
          mergedConf.timer_base_segundos = incomingSec;
        }
      } else {
        mergedConf.timer_anchor_server_ms = null;
        mergedConf.timer_base_segundos = incomingSec;
        mergedConf.timer_segundos = incomingSec;
      }
    } else {
      mergedConf = {
        ...prevConf,
        ...incomingConf,
        sender_device_id: senderDeviceId,
      };

      const incomingSec = Number(incomingConf.timer_segundos) || 0;
      const isStaticFullOverwriteOfRunningTimer =
        Boolean(prevConf.timer_rodando) &&
        mergedConf.timer_rodando === false &&
        incomingSec > 0 &&
        (
          incomingSec === Number(prevConf.timer_base_segundos) ||
          (incomingConf.timer_hora_inicio == null && prevConf.timer_hora_inicio != null)
        );

      if (isStaticFullOverwriteOfRunningTimer) {
        const authPrev = computeAuthoritativeState(existing);
        const currentAuthSec = Number(authPrev?.configuracoes?.timer_segundos) || 0;
        mergedConf.timer_rodando = Boolean(authPrev?.configuracoes?.timer_rodando ?? true);
        mergedConf.timer_anchor_server_ms = authPrev?.configuracoes?.timer_anchor_server_ms ?? prevConf.timer_anchor_server_ms;
        mergedConf.timer_base_segundos = authPrev?.configuracoes?.timer_base_segundos ?? prevConf.timer_base_segundos;
        mergedConf.timer_segundos = currentAuthSec;
        mergedConf.timer_modo_regressivo = prevConf.timer_modo_regressivo;
        mergedConf.timer_hora_inicio = prevConf.timer_hora_inicio;
        mergedConf.timer_timestamp_inicio = prevConf.timer_timestamp_inicio;
      } else if (mergedConf.timer_rodando) {
        let shouldReanchor = true;
        if (
          prevConf.timer_rodando &&
          prevConf.timer_anchor_server_ms &&
          prevConf.timer_modo_regressivo === mergedConf.timer_modo_regressivo
        ) {
          const authPrev = computeAuthoritativeState(existing);
          const currentAuthSec = Number(authPrev?.configuracoes?.timer_segundos) || 0;
          if (Math.abs(currentAuthSec - incomingSec) <= 2 && incomingSec > 0) {
            shouldReanchor = false;
            mergedConf.timer_anchor_server_ms = prevConf.timer_anchor_server_ms;
            mergedConf.timer_base_segundos = prevConf.timer_base_segundos;
          }
        }
        if (shouldReanchor) {
          mergedConf.timer_anchor_server_ms = nowMs;
          mergedConf.timer_base_segundos = incomingSec;
        }
      } else {
        mergedConf.timer_anchor_server_ms = null;
        mergedConf.timer_base_segundos = incomingSec;
        mergedConf.timer_segundos = incomingSec;
      }
    }

    if (mergedConf.meta_aulas_semana !== undefined && mergedConf.meta_aulas_semana !== null) {
      mergedConf.meta_aulas_semana = Math.max(1, Number(mergedConf.meta_aulas_semana) || 6);
    }

    liveSyncRevision++;

    const rawEffectiveMaterias =
      materias !== undefined && Array.isArray(materias) && materias.length >= 17
        ? materias
        : existing?.materias || materias;
    const effectiveMaterias = mergeAulasPreservandoTopicos(rawEffectiveMaterias, existing?.materias);
    const sanitizedCiclo = sanitizeIncomingCiclo(ciclo, existing?.ciclo, effectiveMaterias);

    const effectiveUidForMerge = targetUserId !== "default" ? targetUserId : existing?.userId;
    const incomingHistorico = historico !== undefined
      ? filterHistoricoLogs(
          mergeHistoricoLogs(
            Array.isArray(existing?.historico) ? existing.historico : [],
            Array.isArray(historico) ? historico : [],
            effectiveUidForMerge,
            currentDeletedSet
          ),
          currentDeletedSet,
          targetUserId
        )
      : (existing?.historico ? filterHistoricoLogs(existing.historico, currentDeletedSet, targetUserId) : undefined);

    const mergedRevisoes =
      scope !== "gabarito" && scope !== "timer" && revisoes !== undefined
        ? mesclarRevisoes(Array.isArray(revisoes) ? revisoes : [], existing?.revisoes || [])
        : existing?.revisoes;

    const rawPacket = {
      type: "live_sync_update",
      revision: liveSyncRevision,
      serverNowMs: nowMs,
      scope,
      isExplicitUserAction: Boolean(isExplicitUserAction),
      userId: targetUserId !== "default" ? targetUserId : existing?.userId || "default",
      senderDeviceId,
      updatedAtMs: nowMs,
      configuracoes: mergedConf,
      ciclo: sanitizedCiclo,
      materias: effectiveMaterias,
      historico: incomingHistorico,
      simulados: simulados !== undefined ? simulados : existing?.simulados,
      revisoes: mergedRevisoes,
      redacoes: redacoes !== undefined ? redacoes : existing?.redacoes,
    };

    // Espelha tanto no userId autenticado quanto em "default" para que dispositivos na LAN antes/depois do Auth enxerguem a mesma sessão
    latestLiveSyncState.set(targetUserId, rawPacket);
    latestLiveSyncState.set("default", rawPacket);
    if (existing?.userId && existing.userId !== "default") {
      latestLiveSyncState.set(existing.userId, rawPacket);
    }

    scheduleSaveLiveSyncSnapshot();
    const { authoritativePacket, deliveredCount } = broadcastLiveSync(rawPacket, targetUserId, senderDeviceId);

    return res.json({
      success: true,
      serverBootId: SERVER_BOOT_ID,
      deliveredCount,
      revision: liveSyncRevision,
      serverNowMs: nowMs,
      state: authoritativePacket,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erro no live-sync push" });
  }
});

// Endpoint de reset do Live Sync em memória (ACH-24 / ACH-F14)
app.post("/api/live-sync/reset", (req, res) => {
  try {
    const { userId = "default", senderDeviceId = "unknown", resetAll = false } = req.body || {};
    const targetUserId = String(userId || "default");

    if (resetAll || targetUserId === "default") {
      latestLiveSyncState.clear();
      deletedLogIdsByUser.clear();
    } else {
      latestLiveSyncState.delete(targetUserId);
      latestLiveSyncState.delete("default");
      deletedLogIdsByUser.delete(targetUserId);
      deletedLogIdsByUser.delete("default");
    }

    liveSyncRevision++;
    const nowMs = Date.now();
    const resetPacket = {
      type: "live_sync_reset",
      revision: liveSyncRevision,
      serverNowMs: nowMs,
      userId: targetUserId,
      senderDeviceId,
      updatedAtMs: nowMs,
    };

    const serialized = `data: ${JSON.stringify(resetPacket)}\n\n`;
    let deliveredCount = 0;
    for (const [id, client] of liveSyncClients.entries()) {
      const sameUserOrLan =
        client.userId === targetUserId ||
        client.userId === "default" ||
        targetUserId === "default";
      if (sameUserOrLan) {
        try {
          client.res.write(serialized);
          deliveredCount++;
        } catch {
          liveSyncClients.delete(id);
        }
      }
    }

    return res.json({
      success: true,
      deliveredCount,
      revision: liveSyncRevision,
      serverNowMs: nowMs,
      message: "Estado de live-sync em memória resetado com sucesso."
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erro no live-sync reset" });
  }
});

// Deduplicação em memória e persistente por chave de idempotência (ACH-26 & MV3 Live Collector)
const recentQuestoesDeduplication = new Map<string, number>();
const DEDUP_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas para garantir que F5 no mesmo dia civil não duplique

function isQuestaoDuplicada(chave: string): boolean {
  const now = Date.now();
  for (const [k, ts] of recentQuestoesDeduplication.entries()) {
    if (now - ts > DEDUP_TTL_MS) {
      recentQuestoesDeduplication.delete(k);
    }
  }
  if (recentQuestoesDeduplication.has(chave)) {
    return true;
  }
  recentQuestoesDeduplication.set(chave, now);
  return false;
}

// Ingestão unificada e canônica do QConcursos Live Collector (Manifest V3)
async function processarIngestaoQConcursos(reqBody: any) {
  const {
    questionId,
    questaoId,
    qconcursos_id,
    id,
    submissionId,
    materiaRaw,
    disciplinaQC,
    topicosRaw,
    assuntoQC,
    tags,
    banca,
    ano,
    orgao,
    cargo,
    formato,
    resultado,
    tempoGastoSegundos,
    userId = "default",
    timestamp
  } = reqBody || {};

  const qId = String(questionId || questaoId || qconcursos_id || id || "").trim();
  const rawResultado = String(resultado || "").trim().toUpperCase();
  const isAcerto = rawResultado === "ACERTO" || rawResultado === "CORRETO" || rawResultado === "TRUE";

  if (!qId || !resultado) {
    return { status: 400, body: { success: false, error: "questionId e resultado são obrigatórios" } };
  }

  // Tombstone de bloqueio incondicional para IDs conhecidos de testes ou seeds
  const isTestOrGhostBatch = /^Q44447\d{2}$/i.test(qId) || qId === 'Q2049102' || qId === 'Q2345678';
  if (isTestOrGhostBatch) {
    console.log(`[QConcursos Live Collector] Questão de teste ${qId} descartada (tombstone).`);
    return {
      status: 200,
      body: {
        success: true,
        tombstone: true,
        message: `Questão de teste ${qId} descartada (tombstone).`,
        questionId: qId
      }
    };
  }

  const targetUserId = String(userId || "default");
  const hojeBrasilia = getHojeBrasiliaStr();
  const subId = submissionId ? String(submissionId).trim() : "";
  const idempotencyKey = subId
    ? `qc_${targetUserId}_${subId}`
    : `qc_${targetUserId}_${qId}_${hojeBrasilia}`;

  // Checa duplicata persistida em existing.historico antes de inserir:
  // - Quando `submissionId` está presente (v2.13.0+), permite re-tentativas intencionais na mesma questão
  //   (ex.: 5 erros + 1 acerto = 6 logs), bloqueando apenas reenvios do mesmo `submissionId`.
  // - Sem `submissionId`, mantém o bloqueio diário por questão para proteção contra F5/legado.
  const existing = getExistingLiveState(targetUserId);
  const existingHist = Array.isArray(existing?.historico) ? existing.historico : [];
  const jaExisteNoHistoricoHoje = existingHist.some((h: any) => {
    if (!h || !isLogQConcursos(h)) return false;
    if (subId) {
      return String(h.submissionId || '').trim() === subId;
    }
    const hDiaBrt = formatarDataBrasilia(h.data);
    if (hDiaBrt !== hojeBrasilia) return false;
    const hQid = String(h.questionId || '').trim();
    if (hQid && hQid.toUpperCase() === qId.toUpperCase()) return true;
    const hComent = String(h.comentarios || '');
    return new RegExp(`\\b${qId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(hComent);
  });

  if (jaExisteNoHistoricoHoje || isQuestaoDuplicada(idempotencyKey)) {
    console.log(`[QConcursos Live Collector] Duplicata bloqueada (F5 / duplo clique / histórico BRT): ${idempotencyKey}`);
    return {
      status: 200,
      body: {
        success: true,
        duplicate: true,
        alreadyProcessed: true,
        message: "Questão já contabilizada hoje nesta sessão (No-Op anti-duplicação).",
        questionId: qId,
        idempotencyKey
      }
    };
  }

  // Auto-Mapper para 17 disciplinas e 284 aulas
  const rawMat = materiaRaw || disciplinaQC || "Geral";
  const rawTopicos = Array.isArray(topicosRaw) ? topicosRaw : (assuntoQC ? [assuntoQC] : []);
  const mapeamento = mapearQuestaoParaTCU(rawMat, rawTopicos, existing?.materias || MATERIAS_PADRAO);

  // Data canônica no fuso de Brasília
  const agora = new Date();
  const dataBrasilia = agora.toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }).replace(" ", "T") + "-03:00";

  // Duração real em segundos (cap 1-600s) -> minutos
  const hasTempoSeg = tempoGastoSegundos !== undefined && tempoGastoSegundos !== null && Number.isFinite(Number(tempoGastoSegundos));
  const tempoSegNorm = hasTempoSeg ? Math.min(600, Math.max(1, Math.round(Number(tempoGastoSegundos)))) : undefined;
  const duracaoMinutos = tempoSegNorm !== undefined ? Number((tempoSegNorm / 60).toFixed(2)) : 2;

  // Formatação granular de metadados no comentário da questão
  const detalheMeta: string[] = [];
  if (banca && banca !== 'Banca' && banca !== 'Desconhecida') detalheMeta.push(banca);
  if (ano) detalheMeta.push(ano);
  if (orgao) detalheMeta.push(orgao);
  if (cargo) detalheMeta.push(cargo);
  const prefixoMeta = detalheMeta.length > 0 ? `[${detalheMeta.join(' • ')}] ` : (banca ? `[${banca}] ` : '');

  // Gera o LogSessao consolidado
  const logGerado = {
    id: `qc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    data: dataBrasilia,
    materiaId: mapeamento.materiaId,
    aulaId: mapeamento.aulaId,
    topicoId: mapeamento.topicoId,
    ...(mapeamento.topicoTitulo ? { topicoTitulo: mapeamento.topicoTitulo } : {}),
    mapeamentoConfianca: mapeamento.confianca,
    duracaoMinutos,
    ...(tempoSegNorm !== undefined ? { tempoGastoSegundos: tempoSegNorm } : {}),
    questoesResolvidas: 1,
    questoesAcertadas: isAcerto ? 1 : 0,
    questoesErradas: isAcerto ? 0 : 1,
    tipo: 'Questões',
    origem: 'qconcursos',
    banca: banca || 'Desconhecida',
    ano: ano || '',
    orgao: orgao || '',
    cargo: cargo || '',
    disciplinaQC: rawMat,
    questionId: qId,
    ...(subId ? { submissionId: subId } : {}),
    topicosQC: rawTopicos,
    tagsQC: Array.isArray(tags) ? tags : [],
    comentarios: `QConcursos ${qId}: ${prefixoMeta}${rawTopicos.join(' > ') || rawMat}`.trim()
  };

  const novoHistorico = [...existingHist, logGerado];

  liveSyncRevision++;
  const nowMs = Date.now();
  const updatedPacket = {
    ...(existing || {}),
    type: "live_sync_update",
    revision: liveSyncRevision,
    serverNowMs: nowMs,
    scope: "full",
    isExplicitUserAction: true,
    userId: targetUserId !== "default" ? targetUserId : existing?.userId || "default",
    senderDeviceId: "qconcursos_extension",
    updatedAtMs: nowMs,
    materias: existing?.materias,
    historico: novoHistorico
  };

  latestLiveSyncState.set(targetUserId, updatedPacket);
  latestLiveSyncState.set("default", updatedPacket);
  if (existing?.userId && existing.userId !== "default") {
    latestLiveSyncState.set(existing.userId, updatedPacket);
  }
  scheduleSaveLiveSyncSnapshot();

  // 1. Broadcast do estado sincronizado
  broadcastLiveSync(updatedPacket, targetUserId);

  // 2. Broadcast de evento SSE dedicado
  const syncEvent = {
    type: "qconcursos_question_ingested",
    questionId: qId,
    materiaId: mapeamento.materiaId,
    materiaSigla: mapeamento.materiaSigla,
    aulaId: mapeamento.aulaId,
    aulaTitulo: mapeamento.aulaTitulo,
    topicoId: mapeamento.topicoId,
    topicoTitulo: mapeamento.topicoTitulo,
    banca: banca || 'Desconhecida',
    resultado: isAcerto ? 'ACERTO' : 'ERRO',
    isAcerto,
    materiaRaw: rawMat,
    topicosRaw: rawTopicos,
    idempotencyKey,
    timestamp: nowMs
  };
  broadcastLiveSync(syncEvent, targetUserId);

  console.log(`[QConcursos Live Collector] Sucesso: ${qId} -> ${mapeamento.materiaSigla} (${mapeamento.aulaId}) [${isAcerto ? 'ACERTO' : 'ERRO'}]`);

  return {
    status: 200,
    body: {
      success: true,
      duplicate: false,
      alreadyProcessed: false,
      mappedTo: mapeamento,
      idempotencyKey,
      logId: logGerado.id,
      questionId: qId
    }
  };
}

// Endpoint Dedicado da Extensão Chrome Manifest V3
app.post("/api/qconcursos/ingest", async (req, res) => {
  try {
    const result = await processarIngestaoQConcursos(req.body);
    return res.status(result.status).json(result.body);
  } catch (err: any) {
    console.error("Erro em /api/qconcursos/ingest:", err);
    return res.status(500).json({ success: false, error: err.message || "Erro interno" });
  }
});

// Endpoint legado para compatibilidade total
app.post("/api/questoes", async (req, res) => {
  try {
    const result = await processarIngestaoQConcursos(req.body);
    return res.status(result.status).json(result.body);
  } catch (err: any) {
    console.error("Erro em /api/questoes:", err);
    return res.status(500).json({ success: false, error: err.message || "Erro interno" });
  }
});

// =========================================================================
// INGESTÃO E SINCRONIZAÇÃO BIDIRECIONAL COM SUPERFLASH TCU (ANDROID)
// =========================================================================
function getSuperflashInventoryFilePath(): string {
  const p1 = path.join(__dirname, "data", "superflash_inventory.json");
  if (fs.existsSync(p1)) return p1;
  const p2 = path.join(__dirname, "..", "data", "superflash_inventory.json");
  if (fs.existsSync(p2)) return p2;
  return path.join(process.cwd(), "data", "superflash_inventory.json");
}

function carregarSuperflashInventory(): Record<string, any> {
  try {
    const filePath = getSuperflashInventoryFilePath();
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, "utf-8");
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn("[SuperFlash] Aviso ao ler superflash_inventory.json:", err);
  }
  return {};
}

function salvarSuperflashInventory(inv: Record<string, any>): void {
  try {
    const filePath = getSuperflashInventoryFilePath();
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(inv, null, 2), "utf-8");
  } catch (err) {
    console.error("[SuperFlash] Erro ao salvar superflash_inventory.json:", err);
  }
}

app.get("/api/superflash/inventory", (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=5");
  const inv = carregarSuperflashInventory();
  return res.json({
    success: true,
    count: Object.keys(inv).length,
    inventory: inv
  });
});

app.post("/api/superflash/sync", async (req, res) => {
  try {
    const {
      source = "superflash_tcu_android",
      deviceId = "unknown_device",
      userId = "default",
      inventory = [],
      sessions = []
    } = req.body || {};

    const targetUserId = String(userId || "default");
    const existing = getExistingLiveState(targetUserId);
    const nowMs = Date.now();

    console.log(`[SuperFlash Sync] Recebido de ${deviceId}: ${Array.isArray(inventory) ? inventory.length : 0} matérias no inventário, ${Array.isArray(sessions) ? sessions.length : 0} sessões de estudo.`);

    // 1. Mobile SSOT: Construir inventário limpo diretamente do payload recebido do celular
    const prevConf = existing?.configuracoes ? { ...existing.configuracoes } : {};
    const cleanInventory: Record<string, any> = {};

    // Adiciona metadados globais se enviados pelo SuperFlash Android
    const globalTotals = req.body?.globalTotals;
    if (globalTotals && typeof globalTotals === "object") {
      cleanInventory["_meta"] = {
        deviceId,
        source,
        appVersion: req.body?.appVersion || "1.5.9",
        updatedAt: nowMs,
        ...globalTotals
      };
    }

    // Inicializa todas as 17 matérias canônicas do edital TCU com 0 por padrão
    MATERIAS_PADRAO.forEach(m => {
      const canId = MATERIAS_ALIASES[m.id] || m.id;
      cleanInventory[canId] = {
        materiaId: canId,
        materiaNome: m.nome,
        sigla: m.sigla,
        totalCards: 0,
        totalTopicosL2: 1,
        totalSubtopicosL3: 0,
        cardsDominados: 0,
        estabilidadeMediaDias: 0,
        dificuldadeMedia: 0,
        topicosL3: [],
        updatedAt: nowMs
      };
    });

    if (Array.isArray(inventory) && inventory.length > 0) {
      console.log(`[SuperFlash Sync RAW] Recebido de ${deviceId}: ${JSON.stringify(inventory.map((i: any) => ({ id: i.materiaId, nome: i.materiaNome, cards: i.totalCards, topicos: i.totalSubtopicosL3 })))}`);
      inventory.forEach((item: any) => {
        if (item && item.materiaId) {
          const rawId = String(item.materiaId).toLowerCase();
          const canonicalId = MATERIAS_ALIASES[rawId] || MATERIAS_ALIASES[item.materiaId] || item.materiaId;
          const cardCount = (item.totalCards !== undefined && item.totalCards !== null)
            ? Math.max(0, Number(item.totalCards))
            : 0;
          const topicoCount = (item.totalSubtopicosL3 !== undefined && item.totalSubtopicosL3 !== null)
            ? Math.max(0, Number(item.totalSubtopicosL3))
            : (Array.isArray(item.topicosL3) ? item.topicosL3.length : 0);

          cleanInventory[canonicalId] = {
            materiaId: canonicalId,
            materiaNome: item.materiaNome || cleanInventory[canonicalId]?.materiaNome || item.materiaId,
            sigla: item.sigla || cleanInventory[canonicalId]?.sigla || "",
            totalCards: cardCount,
            totalTopicosL2: (item.totalTopicosL2 !== undefined && item.totalTopicosL2 !== null) ? Number(item.totalTopicosL2) : 1,
            totalSubtopicosL3: topicoCount,
            cardsDominados: Number(item.cardsDominados) || 0,
            estabilidadeMediaDias: Number(item.estabilidadeMediaDias) || 0,
            dificuldadeMedia: Number(item.dificuldadeMedia) || 0,
            topicosL3: Array.isArray(item.topicosL3) ? item.topicosL3 : [],
            updatedAt: nowMs
          };
        }
      });
      salvarSuperflashInventory(cleanInventory);
    }

    // 2. Processar e desduplicar sessões de estudo
    const existingHistorico: any[] = Array.isArray(existing?.historico) ? [...existing.historico] : [];
    const existingIds = new Set(existingHistorico.map((h: any) => String(h.id)));
    let novasSessoesCount = 0;
    const novosLogsInseridos: any[] = [];

    if (Array.isArray(sessions) && sessions.length > 0) {
      for (const sess of sessions) {
        if (!sess) continue;
        const sessId = String(sess.id || `superflash_${sess.timestamp || nowMs}_${Math.random().toString(36).substring(2, 7)}`);

        if (existingIds.has(sessId)) {
          continue;
        }

        const rawMateria = String(sess.materiaId || "geral").toLowerCase();
        const canonicalMateriaId = MATERIAS_ALIASES[rawMateria] || MATERIAS_ALIASES[sess.materiaId] || sess.materiaId || "geral";
        const duracaoMin = Math.max(1, Math.round(Number(sess.duracaoMinutos) || ((sess.duracaoMs || 0) / 60000) || 1));
        const qResolvidas = Math.max(0, Number(sess.cardsRevisados) || Number(sess.questoesResolvidas) || 0);
        const qAcertadas = Math.max(0, Number(sess.cardsAcertados) || Number(sess.questoesAcertadas) || 0);
        const qErradas = Math.max(0, Number(sess.cardsErrados) || Number(sess.questoesErradas) || Math.max(0, qResolvidas - qAcertadas));

        const logSessao: any = {
          id: sessId,
          data: sess.dataIso || (sess.timestamp ? new Date(sess.timestamp).toISOString() : new Date().toISOString()),
          materiaId: canonicalMateriaId,
          aulaId: sess.subtopico || sess.aulaId || "Flashcards SRS",
          duracaoMinutos: duracaoMin,
          questoesResolvidas: qResolvidas,
          questoesAcertadas: qAcertadas,
          questoesErradas: qErradas,
          tipo: 'Flashcards',
          origem: 'superflash',
          source: 'superflash_tcu_android',
          comentarios: sess.comentarios || `SuperFlash TCU FSRS-5: ${qResolvidas} cards revisados (${qAcertadas} acertos)`,
          updatedAt: new Date().toISOString()
        };

        existingHistorico.push(logSessao);
        existingIds.add(sessId);
        novosLogsInseridos.push(logSessao);
        novasSessoesCount++;

        // 3. Persistir no Supabase se configurado
        if (supabaseUrl && supabaseAnonKey) {
          try {
            const validUserId = typeof userId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId) ? userId : null;
            await supabase.from('historico_logs').upsert({
              id: logSessao.id,
              user_id: validUserId,
              materia_id: logSessao.materiaId,
              aula_id: logSessao.aulaId,
              duracao_minutos: logSessao.duracaoMinutos,
              questoes_resolvidas: logSessao.questoesResolvidas,
              questoes_acertadas: logSessao.questoesAcertadas,
              questoes_erradas: logSessao.questoesErradas,
              tipo: 'Flashcards',
              comentarios: logSessao.comentarios,
              data: logSessao.data
            }, { onConflict: 'id' });
          } catch (sbErr: any) {
            console.warn("[SuperFlash Sync] Erro ao gravar sessão no Supabase:", sbErr.message);
          }
        }
      }
    }

    // 4. Atualizar o estado autoritativo em memória (latestLiveSyncState)
    liveSyncRevision++;
    const finalInventory = Object.keys(cleanInventory).length > 0 ? cleanInventory : carregarSuperflashInventory();
    const updatedConf = {
      ...prevConf,
      sender_device_id: deviceId,
      flashcards_inventory: finalInventory,
      flashcards_last_sync_ms: nowMs
    };

    const updatedState = {
      type: "live_sync_update",
      revision: liveSyncRevision,
      serverNowMs: nowMs,
      scope: "full",
      isExplicitUserAction: true,
      userId: targetUserId,
      senderDeviceId: deviceId,
      updatedAtMs: nowMs,
      configuracoes: updatedConf,
      ciclo: existing?.ciclo || null,
      materias: existing?.materias || null,
      historico: existingHistorico,
      simulados: existing?.simulados || null,
      redacoes: existing?.redacoes || null
    };

    latestLiveSyncState.set(targetUserId, updatedState);
    latestLiveSyncState.set("default", updatedState);
    if (existing?.userId && existing.userId !== targetUserId) {
      latestLiveSyncState.set(existing.userId, updatedState);
    }

    // 5. Emitir SSE para todas as telas web conectadas (atualização em tempo real sem F5)
    broadcastLiveSync(updatedState, targetUserId, deviceId);

    return res.json({
      success: true,
      message: "Sincronização SuperFlash TCU concluída com sucesso",
      novasSessoesCount,
      totalSessoesHistorico: existingHistorico.filter((h: any) => h.tipo === 'Flashcards').length,
      inventoryMateriasCount: Object.keys(finalInventory).filter(k => k !== '_meta').length,
      serverNowMs: nowMs
    });
  } catch (err: any) {
    console.error("Erro na sincronização SuperFlash:", err);
    return res.status(500).json({
      success: false,
      error: err.message || "Erro interno ao processar sincronização SuperFlash"
    });
  }
});

// Endpoint para resetar exclusivamente as sessões de teste do SuperFlash e métricas de telemetria
app.post("/api/superflash/reset-sessions", limiter, async (req, res) => {
  try {
    const { userId = "default" } = req.body || {};
    const targetUserId = String(userId || "default");
    const existing = getExistingLiveState(targetUserId);

    // 1. Zera contadores de telemetria e retenção no inventário de flashcards físico em disco
    const currentInv = carregarSuperflashInventory();
    const zeroedInventory: Record<string, any> = {};
    for (const [k, v] of Object.entries(currentInv)) {
      const item: any = v;
      zeroedInventory[k] = {
        ...item,
        cardsDominados: 0,
        estabilidadeMediaDias: 0,
        dificuldadeMedia: 0,
        topicosL3: Array.isArray(item?.topicosL3) ? item.topicosL3.map((top: any) => ({
          ...top,
          cardsDominados: 0,
          estabilidadeMediaDias: 0,
          dificuldadeMedia: 0,
          cardsRevisados: 0,
          retentionRate: 0,
          dueCards: 0
        })) : []
      };
    }
    salvarSuperflashInventory(zeroedInventory);
    console.log("[SuperFlash Reset] Inventário físico de flashcards resetado para zero em disco.");

    // 2. Filtra e remove sessões de flashcards do histórico sincronizado
    let filteredHistorico: any[] = [];
    if (existing && Array.isArray(existing.historico)) {
      filteredHistorico = existing.historico.filter((h: any) => 
        h.tipo !== 'Flashcards' && !String(h.id || '').startsWith('superflash_')
      );
    }

    liveSyncRevision++;
    const nowMs = Date.now();
    const prevConf = existing?.configuracoes ? { ...existing.configuracoes } : {};
    const updatedPacket = {
      ...(existing || {}),
      type: "live_sync_update",
      revision: liveSyncRevision,
      serverNowMs: nowMs,
      scope: "full",
      isExplicitUserAction: true,
      updatedAtMs: nowMs,
      historico: filteredHistorico,
      configuracoes: {
        ...prevConf,
        flashcards_inventory: zeroedInventory
      }
    };
    latestLiveSyncState.set(targetUserId, updatedPacket);
    latestLiveSyncState.set("default", updatedPacket);
    broadcastLiveSync(updatedPacket, targetUserId);

    // 3. Exclui logs de flashcards do Supabase se configurado
    if (supabaseUrl && supabaseAnonKey) {
      try {
        const validUserId = typeof userId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId) ? userId : null;
        let query = supabase.from('historico_logs').delete().eq('tipo', 'Flashcards');
        if (validUserId) query = query.eq('user_id', validUserId);
        await query;
      } catch (err: any) {
        console.warn("[SuperFlash Reset] Erro ao deletar no Supabase:", err.message);
      }
    }

    return res.json({
      success: true,
      message: "Sessões e métricas de flashcards resetadas com sucesso no servidor e em disco."
    });
  } catch (e: any) {
    return res.status(500).json({ success: false, error: e.message });
  }
});

// Endpoint com métricas e histórico da extensão do QConcursos
app.get("/api/qconcursos/stats", async (req, res) => {
  try {
    const userId = String(req.query.userId || "default");
    const existing = getExistingLiveState(userId);
    const historico = Array.isArray(existing?.historico) ? existing.historico : [];

    // Filtra logs de questões oriundas do QConcursos com helper compartilhado (inclui origem === 'qconcursos' e anti-fantasma)
    const qcLogs = filtrarLogsQConcursosValidados(historico);

    const totalQuestoes = qcLogs.reduce((acc: number, l: any) => acc + (Number(l.questoesResolvidas) || 1), 0);
    const totalAcertos = qcLogs.reduce((acc: number, l: any) => acc + (Number(l.questoesAcertadas) || 0), 0);
    const totalErros = qcLogs.reduce((acc: number, l: any) => acc + (Number(l.questoesErradas) || 0), 0);
    const tempoTotalMin = qcLogs.reduce((acc: number, l: any) => acc + (Number(l.duracaoMinutos) || 0), 0);
    const taxaAcerto = totalQuestoes > 0 ? Math.round((totalAcertos / totalQuestoes) * 100) : 0;

    // Agrupamento por matéria com metadados canônicos para paridade com /estatisticas e Popup da extensão
    const listaMateriasRef = Array.isArray(existing?.materias) && existing.materias.length > 0 ? existing.materias : MATERIAS_PADRAO;
    const hojeBrasilia = getHojeBrasiliaStr();

    const agruparPorMateria = (logsList: any[]) => {
      const grouped: Record<string, { materiaId: string; materiaSigla: string; materiaNome: string; total: number; acertos: number; erros: number; taxa: number; bancas: string[] }> = {};
      const bancasMap: Record<string, Set<string>> = {};
      logsList.forEach((l: any) => {
        const mat = l.materiaId || "geral";
        const matObj = listaMateriasRef.find((m: any) => m.id === mat);
        const isOutras = mat === 'outras_disciplinas' || mat === 'geral';
        const materiaSigla = matObj?.sigla || (isOutras ? 'EXT' : mat.toUpperCase().slice(0, 4));
        const materiaNome = matObj?.nome || l.disciplinaQC || (isOutras ? 'Outras Disciplinas (Fora do Edital TCU)' : mat);

        if (!grouped[mat]) {
          grouped[mat] = { materiaId: mat, materiaSigla, materiaNome, total: 0, acertos: 0, erros: 0, taxa: 0, bancas: [] };
          bancasMap[mat] = new Set();
        }
        grouped[mat].total += (Number(l.questoesResolvidas) || 1);
        grouped[mat].acertos += (Number(l.questoesAcertadas) || 0);
        grouped[mat].erros += (Number(l.questoesErradas) || 0);
        if (l.banca && l.banca !== 'Desconhecida' && l.banca !== 'Banca') {
          bancasMap[mat].add(l.banca);
        }
      });
      Object.keys(grouped).forEach(mat => {
        const m = grouped[mat];
        m.bancas = Array.from(bancasMap[mat]);
        m.taxa = m.total > 0 ? Math.round((m.acertos / m.total) * 100) : 0;
      });
      return grouped;
    };

    const porMateria = agruparPorMateria(qcLogs);
    const qcLogsHoje = qcLogs.filter((l: any) => formatarDataBrasilia(l.data) === hojeBrasilia);
    const totalQuestoesHoje = qcLogsHoje.reduce((acc: number, l: any) => acc + (Number(l.questoesResolvidas) || 1), 0);
    const totalAcertosHoje = qcLogsHoje.reduce((acc: number, l: any) => acc + (Number(l.questoesAcertadas) || 0), 0);
    const totalErrosHoje = qcLogsHoje.reduce((acc: number, l: any) => acc + (Number(l.questoesErradas) || 0), 0);
    const tempoHojeMin = qcLogsHoje.reduce((acc: number, l: any) => acc + (Number(l.duracaoMinutos) || 0), 0);
    const taxaAcertoHoje = totalQuestoesHoje > 0 ? Math.round((totalAcertosHoje / totalQuestoesHoje) * 100) : 0;
    const porMateriaHoje = agruparPorMateria(qcLogsHoje);

    // Detalhamento completo por matéria (Hoje / Semana 7d / Mês 30d / Progressão / Estatísticas)
    const deslocarDataBrasilia = (diasAtras: number) => {
      const ref = new Date(Date.now() - diasAtras * 86400000);
      return ref.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    };
    const semanaInicioBrt = deslocarDataBrasilia(6);
    const mesInicioBrt = deslocarDataBrasilia(29);

    const detalhesPorMateria: Record<string, any> = {};
    const logsPorMatId: Record<string, any[]> = {};
    qcLogs.forEach((l: any) => {
      const mat = l.materiaId || "geral";
      if (!logsPorMatId[mat]) logsPorMatId[mat] = [];
      logsPorMatId[mat].push(l);
    });

    Object.entries(logsPorMatId).forEach(([mat, logsMat]) => {
      const matObj = listaMateriasRef.find((m: any) => m.id === mat);
      const isOutras = mat === 'outras_disciplinas' || mat === 'geral';
      const materiaSigla = matObj?.sigla || (isOutras ? 'EXT' : mat.toUpperCase().slice(0, 4));
      const materiaNome = matObj?.nome || logsMat[0]?.disciplinaQC || (isOutras ? 'Outras Disciplinas (Fora do Edital TCU)' : mat);

      const calcPeriodo = (subset: any[]) => {
        const total = subset.reduce((acc, x) => acc + (Number(x.questoesResolvidas) || 1), 0);
        const acertos = subset.reduce((acc, x) => acc + (Number(x.questoesAcertadas) || 0), 0);
        const erros = subset.reduce((acc, x) => acc + (Number(x.questoesErradas) || 0), 0);
        const taxa = total > 0 ? Math.round((acertos / total) * 100) : 0;
        return { total, acertos, erros, taxa };
      };

      const logsOrdenadosDesc = [...logsMat].sort((a, b) => new Date(b.data || 0).getTime() - new Date(a.data || 0).getTime());
      const logsHojeMat = logsMat.filter(l => formatarDataBrasilia(l.data) === hojeBrasilia);
      const logsSemanaMat = logsMat.filter(l => {
        const d = formatarDataBrasilia(l.data);
        return d >= semanaInicioBrt && d <= hojeBrasilia;
      });
      const logsMesMat = logsMat.filter(l => {
        const d = formatarDataBrasilia(l.data);
        return d >= mesInicioBrt && d <= hojeBrasilia;
      });

      const totalGeralMat = calcPeriodo(logsMat);
      const tempoMinMat = logsMat.reduce((acc, x) => acc + (Number(x.duracaoMinutos) || 0), 0);
      const tempoMedioSeg = totalGeralMat.total > 0 ? Math.round((tempoMinMat * 60) / totalGeralMat.total) : 0;

      const bancasMapMat: Record<string, { banca: string; total: number; acertos: number; erros: number }> = {};
      const topicosMapMat: Record<string, { topico: string; total: number; acertos: number; erros: number }> = {};
      const diasMapMat: Record<string, { data: string; total: number; acertos: number; erros: number }> = {};

      logsMat.forEach(l => {
        const q = Number(l.questoesResolvidas) || 1;
        const a = Number(l.questoesAcertadas) || 0;
        const e = Number(l.questoesErradas) || 0;
        const bancaNome = l.banca && l.banca !== 'Desconhecida' && l.banca !== 'Banca' ? String(l.banca) : 'Outras';
        if (!bancasMapMat[bancaNome]) bancasMapMat[bancaNome] = { banca: bancaNome, total: 0, acertos: 0, erros: 0 };
        bancasMapMat[bancaNome].total += q;
        bancasMapMat[bancaNome].acertos += a;
        bancasMapMat[bancaNome].erros += e;

        const topicoNome = String(l.assuntoQC || (Array.isArray(l.topicosQC) && l.topicosQC[0]) || 'Geral').trim();
        if (!topicosMapMat[topicoNome]) topicosMapMat[topicoNome] = { topico: topicoNome, total: 0, acertos: 0, erros: 0 };
        topicosMapMat[topicoNome].total += q;
        topicosMapMat[topicoNome].acertos += a;
        topicosMapMat[topicoNome].erros += e;

        const dBrt = formatarDataBrasilia(l.data);
        if (dBrt) {
          if (!diasMapMat[dBrt]) diasMapMat[dBrt] = { data: dBrt, total: 0, acertos: 0, erros: 0 };
          diasMapMat[dBrt].total += q;
          diasMapMat[dBrt].acertos += a;
          diasMapMat[dBrt].erros += e;
        }
      });

      const bancasStats = Object.values(bancasMapMat)
        .map(b => ({ ...b, taxa: b.total > 0 ? Math.round((b.acertos / b.total) * 100) : 0 }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 6);

      const topicosStats = Object.values(topicosMapMat)
        .map(t => ({ ...t, taxa: t.total > 0 ? Math.round((t.acertos / t.total) * 100) : 0 }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 6);

      const evolucaoDiaria = Object.values(diasMapMat)
        .sort((a, b) => a.data.localeCompare(b.data))
        .slice(-7)
        .map(d => ({
          ...d,
          label: d.data.slice(5).split('-').reverse().join('/'),
          taxa: d.total > 0 ? Math.round((d.acertos / d.total) * 100) : 0
        }));

      const ultimas15Crono = logsOrdenadosDesc.slice(0, 15).reverse();
      const sequenciaRecente = ultimas15Crono.map(l => (Number(l.questoesAcertadas || 0) > 0 ? 'A' : 'E'));
      let tendenciaPct: number | null = null;
      if (ultimas15Crono.length >= 4) {
        const meio = Math.floor(ultimas15Crono.length / 2);
        const metadeAnt = calcPeriodo(ultimas15Crono.slice(0, meio));
        const metadeRec = calcPeriodo(ultimas15Crono.slice(meio));
        tendenciaPct = metadeRec.taxa - metadeAnt.taxa;
      }

      const ultimasQuestoes = logsOrdenadosDesc.slice(0, 15).map(l => {
        const matchQ = String(l.comentarios || '').match(/\b(Q\d+)\b/i);
        const questaoId = l.qconcursos_id || l.questionId || (matchQ ? matchQ[1].toUpperCase() : String(l.id || 'Q'));
        return {
          questaoId,
          resultado: Number(l.questoesAcertadas || 0) > 0 ? 'ACERTO' : 'ERRO',
          banca: l.banca || '',
          ano: l.ano || '',
          topico: l.assuntoQC || (Array.isArray(l.topicosQC) ? l.topicosQC.join(' > ') : ''),
          data: l.data,
          dataBrasilia: formatarDataBrasilia(l.data)
        };
      });

      detalhesPorMateria[mat] = {
        materiaId: mat,
        materiaSigla,
        materiaNome,
        total: totalGeralMat,
        hoje: calcPeriodo(logsHojeMat),
        semana: calcPeriodo(logsSemanaMat),
        mes: calcPeriodo(logsMesMat),
        tempoTotalMin: Number(tempoMinMat.toFixed(1)),
        tempoMedioSegundos: tempoMedioSeg,
        bancasStats,
        topicosStats,
        evolucaoDiaria,
        sequenciaRecente,
        tendenciaPct,
        ultimasQuestoes
      };
    });

    const recentes = [...qcLogs]
      .sort((a: any, b: any) => new Date(b.data || 0).getTime() - new Date(a.data || 0).getTime())
      .slice(0, 100)
      .map((l: any) => {
        const matObj = listaMateriasRef.find((m: any) => m.id === l.materiaId);
        const aulaObj = matObj?.aulas?.find((a: any) => a.id === l.aulaId);
        const topicoObj = aulaObj?.topicos?.find((t: any) => t.id === l.topicoId);
        const matchQ = String(l.comentarios || '').match(/\b(Q\d+)\b/i);
        const questaoId = l.qconcursos_id || l.questionId || (matchQ ? matchQ[1].toUpperCase() : String(l.id || 'Q'));
        const acertou = Number(l.questoesAcertadas || 0) > 0;
        const topicosArr = Array.isArray(l.topicosQC) && l.topicosQC.length > 0
          ? l.topicosQC
          : (Array.isArray(l.topicosLista) && l.topicosLista.length > 0 ? l.topicosLista : []);
        const topicoResolvido = l.assuntoQC || topicosArr.join(' > ') || topicoObj?.titulo || '';
        return {
          ...l,
          questaoId,
          questionId: questaoId,
          resultado: acertou ? 'ACERTO' : 'ERRO',
          materiaSigla: matObj?.sigla || (l.materiaId === 'outras_disciplinas' ? 'EXT' : 'TCU'),
          materiaNome: matObj?.nome || l.disciplinaQC || 'Outras Disciplinas',
          aulaTitulo: aulaObj?.titulo || topicoResolvido || l.aulaId || '',
          topico: topicoResolvido,
          assuntoQC: topicoResolvido || undefined,
          dataBrasilia: formatarDataBrasilia(l.data),
          sincronizado: true,
          canal: 'tcu.local'
        };
      });

    return res.json({
      success: true,
      totalQuestoes,
      totalAcertos,
      totalErros,
      taxaAcerto,
      tempoHoras: parseFloat((tempoTotalMin / 60).toFixed(2)),
      totalLogs: qcLogs.length,
      porMateria,
      detalhesPorMateria,
      hoje: {
        data: hojeBrasilia,
        totalQuestoes: totalQuestoesHoje,
        totalAcertos: totalAcertosHoje,
        totalErros: totalErrosHoje,
        taxaAcerto: taxaAcertoHoje,
        tempoHoras: parseFloat((tempoHojeMin / 60).toFixed(2)),
        porMateria: porMateriaHoje
      },
      recentes
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Endpoint cirúrgico para purgar logs indevidos de questões (Rollback de falso-positivo)
app.post("/api/qconcursos/purge-ghost-logs", async (req, res) => {
  try {
    const { userId = "default", confirm = true, todayOnly = false, allQc = false } = req.body || {};
    if (!confirm) {
      return res.status(400).json({ success: false, error: "Confirmação necessária para purga." });
    }

    const targetUserId = String(userId || "default");
    const existing = getExistingLiveState(targetUserId);
    if (!existing) {
      return res.status(404).json({ success: false, error: "Estado do usuário não encontrado." });
    }

    const historico = Array.isArray(existing.historico) ? existing.historico : [];
    const hojeBrasilia = getHojeBrasiliaStr();

    // Identifica logs de questões originados da extensão QConcursos para purga cirúrgica
    const ghostLogs = historico.filter((h: any) => {
      const isQConcursos = h && h.tipo === 'Questões' && isLogQConcursos(h);
      if (!isQConcursos) return false;
      if (todayOnly && formatarDataBrasilia(h.data) !== hojeBrasilia) return false;
      if (allQc) return true;
      return isGhostQConcursosLog(h, targetUserId);
    });

    if (ghostLogs.length === 0) {
      return res.json({ success: true, purgedCount: 0, purgedIds: [], message: "Nenhum log fantasma encontrado para purga." });
    }

    // Filtra o histórico removendo os logs fantasmas e registra tombstones persistentes
    const ghostIdSet = new Set<string>(ghostLogs.map((l: any) => String(l.id)));
    if (!deletedLogIdsByUser.has(targetUserId)) {
      deletedLogIdsByUser.set(targetUserId, new Set());
    }
    if (!deletedLogIdsByUser.has("default")) {
      deletedLogIdsByUser.set("default", new Set());
    }
    const userTombstones = deletedLogIdsByUser.get(targetUserId)!;
    const defaultTombstones = deletedLogIdsByUser.get("default")!;
    ghostIdSet.forEach((id) => {
      userTombstones.add(id);
      defaultTombstones.add(id);
    });
    if (existing?.userId && existing.userId !== targetUserId && existing.userId !== "default") {
      if (!deletedLogIdsByUser.has(existing.userId)) {
        deletedLogIdsByUser.set(existing.userId, new Set());
      }
      const existingUserTombstones = deletedLogIdsByUser.get(existing.userId)!;
      ghostIdSet.forEach((id) => existingUserTombstones.add(id));
    }

    const filteredHistorico = historico.filter((h: any) => !ghostIdSet.has(String(h.id)));

    liveSyncRevision++;
    const nowMs = Date.now();
    const updatedPacket = {
      ...existing,
      type: "live_sync_update",
      revision: liveSyncRevision,
      serverNowMs: nowMs,
      scope: "full",
      isExplicitUserAction: true,
      updatedAtMs: nowMs,
      materias: existing.materias,
      historico: filteredHistorico
    };

    latestLiveSyncState.set(targetUserId, updatedPacket);
    latestLiveSyncState.set("default", updatedPacket);
    if (existing?.userId && existing.userId !== targetUserId) {
      latestLiveSyncState.set(existing.userId, updatedPacket);
    }
    scheduleSaveLiveSyncSnapshot();

    // Broadcast SSE em tempo real para sincronizar Desktop e Mobile
    broadcastLiveSync(updatedPacket, targetUserId);

    // Remove do Supabase se configurado
    if (supabaseUrl && supabaseAnonKey) {
      try {
        const idsArr = Array.from(ghostIdSet);
        for (let i = 0; i < idsArr.length; i += 100) {
          const batch = idsArr.slice(i, i + 100);
          await supabase.from('historico_logs').delete().in('id', batch);
        }
      } catch (err: any) {
        console.warn("[QConcursos Purge] Aviso ao remover do Supabase:", err.message);
      }
    }

    console.log(`[QConcursos Purge] ✅ ${ghostLogs.length} logs fantasmas purgados com sucesso para userId=${targetUserId}.`);

    return res.json({
      success: true,
      purgedCount: ghostLogs.length,
      purgedIds: Array.from(ghostIdSet),
      affectedMaterias: Array.from(new Set(ghostLogs.map((l: any) => l.materiaId || 'geral'))),
      message: `${ghostLogs.length} logs indevidos foram expurgados com sucesso.`
    });
  } catch (err: any) {
    console.error("[QConcursos Purge] Erro ao purgar logs fantasmas:", err);
    return res.status(500).json({ success: false, error: err.message || "Erro interno ao purgar logs" });
  }
});

// Start integration with Vite or production file serving
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    console.log("Vite development server middleware mounted.");
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith("sw.js")) {
          res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
          res.setHeader("Pragma", "no-cache");
          res.setHeader("Expires", "0");
          res.setHeader("Content-Type", "application/javascript; charset=utf-8");
          res.setHeader("Service-Worker-Allowed", "/");
          res.setHeader("Access-Control-Allow-Origin", "*");
        } else if (filePath.endsWith("index.html")) {
          res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
          res.setHeader("Pragma", "no-cache");
          res.setHeader("Expires", "0");
        } else if (filePath.endsWith("manifest.webmanifest") || filePath.endsWith("manifest.json")) {
          res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
          res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
          res.setHeader("Access-Control-Allow-Origin", "*");
        } else if (filePath.endsWith(".png")) {
          res.setHeader("Content-Type", "image/png");
          res.setHeader("Access-Control-Allow-Origin", "*");
        }
      }
    }));
    app.get("*", (req, res) => {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      res.sendFile(path.join(distPath, "index.html"));
    });
    console.log("Static production file server active.");
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`TCU Study Trainer backend active on host 0.0.0.0 and port ${PORT}`);
  });
}

startServer();
