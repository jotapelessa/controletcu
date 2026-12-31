import { GoogleGenAI } from '@google/genai';
import { createClient } from '@supabase/supabase-js';
import { buildCoachPrompt, MODELOS_GEMINI_FALLBACK } from '../src/utils/iaPromptUtils';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas';

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    })
  : null;

const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY || '';
const supabase = (supabaseUrl && supabaseAnonKey) ? createClient(supabaseUrl, supabaseAnonKey) : null;

function isErroDiagnosticoTransitorio(errMsg: string, causeMsg: string, statusMsg: string, statusNum: number): boolean {
  if (statusNum === 404 || statusNum === 400 || statusNum === 403) return false;
  if (statusNum === 503 || statusNum === 429 || statusNum === 500 || statusNum === 502 || statusNum === 504) return true;
  return /fetch failed|EAI_AGAIN|ETIMEDOUT|ECONNRESET|ENOTFOUND|Tempo limite|UNAVAILABLE|overloaded|high demand|429|503/i.test(`${errMsg} ${causeMsg} ${statusMsg}`);
}

export async function executarFallbackGeminiDiagnostico(
  activeAi: { models: { generateContent: (args: { model: string; contents: string }) => Promise<any> } },
  prompt: string,
  modelsToTry: readonly string[] = MODELOS_GEMINI_FALLBACK,
  retryDelayMs: number = 1200
): Promise<{
  responseText: string;
  usageMetadata: any;
  modeloUtilizado: string;
  errosPorModelo: string[];
}> {
  let responseText = "";
  let usageMetadata: any = null;
  let lastError: any = null;
  let modeloUtilizado = "";
  const errosPorModelo: string[] = [];

  for (const modelName of modelsToTry) {
    let abortCadeia = false;
    for (let tentativa = 1; tentativa <= 2; tentativa++) {
      try {
        const response = await activeAi.models.generateContent({
          model: modelName,
          contents: prompt,
        });
        if (response && response.text && response.text.trim().length > 0) {
          responseText = response.text;
          usageMetadata = response.usageMetadata;
          modeloUtilizado = modelName;
          break;
        }
        throw new Error(`Resposta vazia ou bloqueada do modelo ${modelName}`);
      } catch (err: any) {
        lastError = err;
        const statusMsg = err?.status || err?.code || err?.cause?.code || "";
        const errMsg = err?.message || String(err);
        const causeMsg = err?.cause?.message || "";
        const statusNum = Number(err?.status ?? err?.code);

        if (statusNum === 400 || statusNum === 403) {
          errosPorModelo.push(`${modelName}${statusMsg ? ` (${statusMsg})` : ''}: ${errMsg}`);
          console.warn(`[IA Diagnóstico Servidor] Erro fatal (${statusNum}) com modelo ${modelName}: ${errMsg}. Abortando fallback.`);
          abortCadeia = true;
          break;
        }

        const transitorio = isErroDiagnosticoTransitorio(errMsg, causeMsg, String(statusMsg), statusNum);
        if (transitorio && tentativa === 1) {
          console.warn(`[IA Diagnóstico Servidor] Falha transitória em ${modelName}${statusMsg ? ` (${statusMsg})` : ''}: ${errMsg}. Repetindo em ${retryDelayMs}ms...`);
          await new Promise((r) => setTimeout(r, retryDelayMs));
          continue;
        }

        errosPorModelo.push(`${modelName}${statusMsg ? ` (${statusMsg})` : ''}: ${errMsg}`);
        console.warn(`[IA Diagnóstico Servidor] Falha no modelo ${modelName}${statusMsg ? ` (${statusMsg})` : ''}:`, errMsg);
        break;
      }
    }
    if (responseText || abortCadeia) break;
  }

  if (!responseText) {
    if (errosPorModelo.length > 0) {
      const statusNum = Number(lastError?.status ?? lastError?.code);
      const prefixo = (statusNum === 400 || statusNum === 403)
        ? `Chave API Gemini inválida ou sem permissão (HTTP ${statusNum})`
        : 'Falha na cadeia Gemini';
      const erroAgregado: any = new Error(`[IA Diagnóstico Servidor] ${prefixo}: ${errosPorModelo.join(' | ')}`);
      if (lastError?.status) erroAgregado.status = lastError.status;
      if (lastError?.code) erroAgregado.code = lastError.code;
      erroAgregado.errosPorModelo = errosPorModelo;
      throw erroAgregado;
    }
    if (lastError) throw lastError;
    responseText = "Não foi possível gerar seu diagnóstico inteligente no momento. Tente registrar mais horas de estudo.";
  }

  return { responseText, usageMetadata, modeloUtilizado, errosPorModelo };
}

export default async function handler(req: any, res: any) {
  // Configurando CORS básico para segurança
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization, X-Gemini-Api-Key'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Método não permitido' });
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Acesso não autorizado. Token de sessão ausente.' });
  }
  const token = authHeader.split(' ')[1];

  try {
    if (!supabase) {
      return res.status(500).json({ success: false, error: 'Configuração do Supabase ausente no servidor.' });
    }
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return res.status(401).json({ success: false, error: 'Acesso não autorizado. Sessão inválida ou expirada.' });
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

    const apiKey = (req.headers['x-gemini-api-key'] as string) || process.env.GEMINI_API_KEY || process.env.API_KEY;

    if (!apiKey) {
      return res.status(200).json({
        success: true,
        diagnostico: "⚠️ **Chave API (GEMINI_API_KEY) não encontrada.** Por favor, configure seus segredos no painel de Configurações para habilitar o Diagnóstico Inteligente de IA!"
      });
    }

    // Instância dinâmica se chave do usuário vier via header
    const activeAi = (ai && apiKey === process.env.GEMINI_API_KEY) ? ai : new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    });

    const parsedMetaPadrao = Number(metaPadrao);
    const metaPadraoValida = Number.isFinite(parsedMetaPadrao) && parsedMetaPadrao >= 50 && parsedMetaPadrao <= 100
      ? Math.round(parsedMetaPadrao)
      : undefined;

    // ACH-01 / ACH-35 / ACH-F4-04: Motor Canônico de Consolidação (SSOT) garantindo paridade total com o painel e estatísticas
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

    // Resiliência de modelos: Cadeia ativa v1beta com fallbacks automáticos (paridade cliente/servidor)
    const { responseText, usageMetadata, modeloUtilizado } = await executarFallbackGeminiDiagnostico(
      activeAi,
      prompt,
      MODELOS_GEMINI_FALLBACK
    );

    return res.status(200).json({
      success: true,
      diagnostico: responseText,
      usageMetadata,
      modeloUtilizado
    });

  } catch (err: any) {
    console.error("Erro no diagnóstico Gemini:", err);
    const statusNum = Number(err?.status ?? err?.code);
    const httpStatus = (statusNum >= 400 && statusNum < 600) ? statusNum : 500;
    return res.status(httpStatus).json({
      success: false,
      error: err.message || "Erro interno do servidor ao gerar diagnóstico"
    });
  }
}
