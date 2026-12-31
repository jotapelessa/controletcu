/**
 * Utilitário para rastreamento, cálculo de custos e métricas de consumo de tokens da API do Google Gemini.
 * Inclui suporte a acumuladores permanentes em localStorage e tracking de jurisprudência.
 */

export type GeminiFeature = 'redacao' | 'diagnostico' | 'edital' | 'teste' | 'jurisprudencia';

export interface GeminiTokenLog {
  id: string;
  timestamp: string; // ISO String
  feature: GeminiFeature;
  featureName: string;
  model: string;
  promptTokens: number;
  candidatesTokens: number;
  totalTokens: number;
  costUsd: number;
}

export interface TokenUsageSummary {
  totalTokens: number;
  totalPromptTokens: number;
  totalCandidatesTokens: number;
  totalCostUsd: number;
  totalAnalises: number;
  mediaTokensPorAnalise: number;
  totalTokensHistoricoPermanente: number;
  totalCostUsdHistoricoPermanente: number;
  porRecurso: {
    redacao: { tokens: number; analises: number; pct: number };
    diagnostico: { tokens: number; analises: number; pct: number };
    edital: { tokens: number; analises: number; pct: number };
    teste: { tokens: number; analises: number; pct: number };
    jurisprudencia: { tokens: number; analises: number; pct: number };
  };
}

const STORAGE_KEY = 'superestrategico_gemini_token_logs';
export const STORAGE_KEY_TOKENS_HISTORICO = 'superestrategico_tokens_total_historico';
export const STORAGE_KEY_CUSTO_HISTORICO = 'superestrategico_tokens_custo_total_historico';
const MAX_LOGS = 100;

// Tabela de preços por 1 milhão de tokens (Google AI Studio / Gemini API)
export const PRECOS_GEMINI_POR_MILHAO: Record<string, { input: number; output: number }> = {
  'gemini-2.5-flash': { input: 0.075, output: 0.30 },
  'gemini-3.5-flash-lite': { input: 0.0375, output: 0.15 },
  'gemini-2.5-flash-lite': { input: 0.0375, output: 0.15 },
  'gemini-2.5-flash-preview': { input: 0.075, output: 0.30 },
  'gemini-3.8-flash': { input: 0.075, output: 0.30 },
  'gemini-2.5-pro': { input: 1.25, output: 5.00 },
  'gemini-pro': { input: 1.25, output: 5.00 }
};

const PRECO_DEFAULT_INPUT = 0.075;
const PRECO_DEFAULT_OUTPUT = 0.30;

/**
 * Calcula o custo estimado em USD com base nos tokens de entrada, saída e modelo utilizado.
 */
export function calcularCustoEstimadoUsd(promptTokens: number, candidatesTokens: number, model?: string): number {
  const modelKey = (model || '').trim().toLowerCase();
  let precos = { input: PRECO_DEFAULT_INPUT, output: PRECO_DEFAULT_OUTPUT };

  if (modelKey && Object.prototype.hasOwnProperty.call(PRECOS_GEMINI_POR_MILHAO, modelKey)) {
    precos = PRECOS_GEMINI_POR_MILHAO[modelKey];
  } else if (modelKey.includes('pro')) {
    precos = PRECOS_GEMINI_POR_MILHAO['gemini-2.5-pro'];
  } else if (modelKey.includes('lite')) {
    precos = PRECOS_GEMINI_POR_MILHAO['gemini-3.5-flash-lite'];
  } else {
    precos = PRECOS_GEMINI_POR_MILHAO['gemini-2.5-flash'];
  }

  const custoInput = (promptTokens / 1_000_000) * precos.input;
  const custoOutput = (candidatesTokens / 1_000_000) * precos.output;
  return Number((custoInput + custoOutput).toFixed(6));
}

/**
 * Obtém a lista de logs de tokens salvos no localStorage.
 */
export function obterLogsTokens(): GeminiTokenLog[] {
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Erro ao ler logs de tokens do Gemini:', err);
    return [];
  }
}

/**
 * Salva a lista de logs no localStorage.
 */
export function definirLogsTokens(logs: GeminiTokenLog[]): void {
  try {
    const limited = logs.slice(0, MAX_LOGS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(limited));
    window.dispatchEvent(new Event('superestrategico_tokens_updated'));
    window.dispatchEvent(new Event('superestrategico_config_updated'));
  } catch (err) {
    console.error('Erro ao salvar logs de tokens:', err);
  }
}

/**
 * Registra uma nova operação de consumo de tokens.
 * Atualiza tanto os logs recentes (máx 100) quanto os acumuladores permanentes.
 */
export function registrarConsumoTokens(params: {
  feature: GeminiFeature;
  featureName: string;
  model?: string;
  promptTokens?: number;
  candidatesTokens?: number;
  totalTokens?: number;
}): GeminiTokenLog {
  const promptTokens = Math.max(0, Number(params.promptTokens || 0));
  const candidatesTokens = Math.max(0, Number(params.candidatesTokens || 0));
  const totalTokens = Math.max(
    promptTokens + candidatesTokens,
    Number(params.totalTokens || 0)
  );

  const model = params.model || 'gemini-2.5-flash';
  const costUsd = calcularCustoEstimadoUsd(promptTokens, candidatesTokens, model);

  const novoLog: GeminiTokenLog = {
    id: `token_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
    feature: params.feature,
    featureName: params.featureName,
    model,
    promptTokens,
    candidatesTokens,
    totalTokens,
    costUsd
  };

  const logsAtuais = obterLogsTokens();
  const logsAtualizados = [novoLog, ...logsAtuais].slice(0, MAX_LOGS);
  definirLogsTokens(logsAtualizados);

  // Acumuladores Permanentes em localStorage (não são truncados ao atingir 100 logs)
  try {
    if (typeof window !== 'undefined') {
      const totalTokensAntigo = parseInt(localStorage.getItem(STORAGE_KEY_TOKENS_HISTORICO) || '0', 10) || 0;
      const custoAntigo = parseFloat(localStorage.getItem(STORAGE_KEY_CUSTO_HISTORICO) || '0') || 0;

      localStorage.setItem(STORAGE_KEY_TOKENS_HISTORICO, (totalTokensAntigo + totalTokens).toString());
      localStorage.setItem(STORAGE_KEY_CUSTO_HISTORICO, (custoAntigo + costUsd).toFixed(6));
    }
  } catch (err) {
    console.error('Erro ao atualizar acumuladores permanentes de tokens:', err);
  }

  return novoLog;
}

/**
 * Limpa o histórico de consumo de tokens.
 */
export function limparHistoricoTokens(limparPermanente = false): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
      if (limparPermanente) {
        localStorage.removeItem(STORAGE_KEY_TOKENS_HISTORICO);
        localStorage.removeItem(STORAGE_KEY_CUSTO_HISTORICO);
      }
      window.dispatchEvent(new Event('superestrategico_tokens_updated'));
      window.dispatchEvent(new Event('superestrategico_config_updated'));
    }
  } catch (err) {
    console.error('Erro ao limpar histórico de tokens:', err);
  }
}

/**
 * Calcula o resumo consolidado e distribuição de tokens por funcionalidade.
 */
export function obterResumoTokens(): TokenUsageSummary {
  const logs = obterLogsTokens();

  let totalTokens = 0;
  let totalPromptTokens = 0;
  let totalCandidatesTokens = 0;
  let totalCostUsd = 0;

  const porRecurso = {
    redacao: { tokens: 0, analises: 0, pct: 0 },
    diagnostico: { tokens: 0, analises: 0, pct: 0 },
    edital: { tokens: 0, analises: 0, pct: 0 },
    teste: { tokens: 0, analises: 0, pct: 0 },
    jurisprudencia: { tokens: 0, analises: 0, pct: 0 }
  };

  for (const log of logs) {
    totalTokens += log.totalTokens;
    totalPromptTokens += log.promptTokens;
    totalCandidatesTokens += log.candidatesTokens;
    totalCostUsd += log.costUsd || 0;

    const feature = log.feature || 'teste';
    if (porRecurso[feature]) {
      porRecurso[feature].tokens += log.totalTokens;
      porRecurso[feature].analises += 1;
    }
  }

  const totalAnalises = logs.length;
  const mediaTokensPorAnalise = totalAnalises > 0 ? Math.round(totalTokens / totalAnalises) : 0;

  if (totalTokens > 0) {
    porRecurso.redacao.pct = Math.round((porRecurso.redacao.tokens / totalTokens) * 100);
    porRecurso.diagnostico.pct = Math.round((porRecurso.diagnostico.tokens / totalTokens) * 100);
    porRecurso.edital.pct = Math.round((porRecurso.edital.tokens / totalTokens) * 100);
    porRecurso.teste.pct = Math.round((porRecurso.teste.tokens / totalTokens) * 100);
    porRecurso.jurisprudencia.pct = Math.round((porRecurso.jurisprudencia.tokens / totalTokens) * 100);
  }

  let totalTokensHistoricoPermanente = totalTokens;
  let totalCostUsdHistoricoPermanente = totalCostUsd;

  try {
    if (typeof window !== 'undefined') {
      const rawTokens = localStorage.getItem(STORAGE_KEY_TOKENS_HISTORICO);
      const rawCusto = localStorage.getItem(STORAGE_KEY_CUSTO_HISTORICO);
      if (rawTokens) {
        const parsedTokens = parseInt(rawTokens, 10);
        if (!isNaN(parsedTokens)) totalTokensHistoricoPermanente = Math.max(totalTokens, parsedTokens);
      }
      if (rawCusto) {
        const parsedCusto = parseFloat(rawCusto);
        if (!isNaN(parsedCusto)) totalCostUsdHistoricoPermanente = Math.max(totalCostUsd, parsedCusto);
      }
    }
  } catch {
    // Fallback para os valores correntes
  }

  return {
    totalTokens,
    totalPromptTokens,
    totalCandidatesTokens,
    totalCostUsd: Number(totalCostUsd.toFixed(6)),
    totalAnalises,
    mediaTokensPorAnalise,
    totalTokensHistoricoPermanente,
    totalCostUsdHistoricoPermanente: Number(totalCostUsdHistoricoPermanente.toFixed(6)),
    porRecurso
  };
}
