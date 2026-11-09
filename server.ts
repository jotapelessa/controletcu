import express from "express";
import fs from "fs";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import rateLimit from "express-rate-limit";
import * as cheerio from 'cheerio';
import { createClient } from "@supabase/supabase-js";
import { gerarResumoTendencias14Dias, DIRETRIZ_ANTI_ALUCINACAO } from "./src/utils/iaPromptUtils.ts";
import { MATERIAS_PADRAO, MATERIAS_ALIASES } from "./src/data.ts";
import { calcularMetricasConsolidadas } from "./src/utils/metricasConsolidadas.ts";
import { getHojeBrasiliaStr, formatarDataBrasilia } from "./src/utils/dateUtils.ts";

dotenv.config();

const app = express();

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
// CADEIA DE RESILIÊNCIA GEMINI (MULTI-MODELOS ATIVOS)
// =========================================================================
export const CADEIA_MODELOS_GEMINI = [
  'gemini-2.5-flash',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview'
];

export interface ChamadaGeminiParams {
  apiKey: string;
  contents: any;
  config?: any;
  contextoLog?: string;
  modelos?: string[];
}

export interface ChamadaGeminiResult {
  text: string;
  modeloUtilizado: string;
  usageMetadata?: any;
  rawResponse?: any;
}

export async function executarChamadaGeminiResiliente(params: ChamadaGeminiParams): Promise<ChamadaGeminiResult> {
  const {
    apiKey,
    contents,
    config,
    contextoLog = "Gemini",
    modelos = CADEIA_MODELOS_GEMINI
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

  for (const model of modelos) {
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
      console.log(`[${contextoLog}] Requisição atendida com sucesso pelo modelo: ${model}`);
      return {
        text,
        modeloUtilizado: model,
        usageMetadata: (response as any).usageMetadata,
        rawResponse: response
      };
    } catch (err: any) {
      ultimoErro = err;
      const statusMsg = err?.status || err?.code || "";
      const errMsg = err?.message || String(err);
      console.warn(`[${contextoLog}] Falha com modelo ${model} (${statusMsg}): ${errMsg}. Tentando próximo modelo...`);
    }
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

    const { materias, simulados, historico, totalHoras, totalQuestoes, totalAcertos, ciclo, revisoes, planejamentoSemanal, redacoes, horasPeriodizadas } = req.body;

    const geminiKey = (req.headers['x-gemini-api-key'] as string) || process.env.GEMINI_API_KEY || process.env.API_KEY;

    if (!geminiKey) {
      return res.status(200).json({
        success: true,
        diagnostico: "⚠️ **Chave API (GEMINI_API_KEY) não encontrada.** Por favor, configure a chave no arquivo .env do servidor ou nas Configurações da plataforma para habilitar o Diagnóstico Inteligente de IA!"
      });
    }

    // ACH-01 / ACH-35: Motor Canônico de Consolidação (SSOT) garantindo paridade total com o painel e estatísticas
    const metricasConsolidadas = calcularMetricasConsolidadas(
      materias,
      historico,
      {},
      simulados,
      redacoes
    );

    let piorMateriaNome = "Nenhuma";
    let piorMateriaSigla = "";
    let piorMateriaAcerto = 100;

    const materiasPerformance = metricasConsolidadas.porMateria.map((pm: any) => {
      const taxaAcerto = pm.taxaAcerto;
      const meta = pm.metaAcertos;

      if (pm.questoes > 0 && taxaAcerto < piorMateriaAcerto) {
        piorMateriaAcerto = taxaAcerto;
        piorMateriaNome = pm.nome;
        piorMateriaSigla = pm.sigla;
      }

      return {
        id: pm.id,
        nome: pm.nome,
        sigla: pm.sigla,
        concluidas: pm.aulasConcluidas,
        totalAulas: pm.aulasQuantidade,
        finalQuestoes: pm.questoes,
        taxaAcerto,
        meta,
        ciclosContagem: pm.ciclosContagem
      };
    });

    const totalQuestoesCanonico = metricasConsolidadas.geral.totalQuestoes;
    const totalHorasCanonico = metricasConsolidadas.geral.totalHoras;
    const totalAcertosCanonico = metricasConsolidadas.geral.totalAcertos;
    const taxaAcertoGeralCanonico = metricasConsolidadas.geral.taxaAcertoGeral;

    let pontoMaisVulneravelTexto = "";
    if (!totalQuestoesCanonico || totalQuestoesCanonico === 0) {
      pontoMaisVulneravelTexto = "Nenhum registro de questões ainda no histórico";
    } else if (piorMateriaNome === "Nenhuma" || piorMateriaAcerto === 100) {
      pontoMaisVulneravelTexto = "Excelente assertividade inicial (100% de acerto nas matérias treinadas)";
    } else {
      pontoMaisVulneravelTexto = `${piorMateriaNome} (${piorMateriaSigla}) com ${Math.round(piorMateriaAcerto)}% de acerto`;
    }

    const materiasResumo = materiasPerformance.map((m: any) => {
      const statusMeta = m.finalQuestoes > 0 
        ? (m.taxaAcerto >= m.meta ? `✅ Meta Atingida` : `⚠️ Abaixo da meta (${m.meta}%)`)
        : `Sem questões`;
      return `- **${m.nome} (${m.sigla})**: ${m.concluidas}/${m.totalAulas} aulas concluídas. Questões: ${m.finalQuestoes}, Acerto: ${m.taxaAcerto}% (Meta TCU Target: ${m.meta}%) - ${statusMeta} | Ciclos concluídos: ${m.ciclosContagem}x`;
    }).join("\n");

    const vezesEditalCiclado = materiasPerformance.length > 0
      ? Math.min(...materiasPerformance.map((m: any) => m.ciclosContagem))
      : 0;
    const materiasZeradas = materiasPerformance.filter((m: any) => m.ciclosContagem === 0);


    const simuladosResumo = simulados && simulados.length > 0
      ? simulados.map((s: any) => `- **${s.titulo}** (${s.data}): ${s.questoesAcertadas}/${s.totalQuestoes} acertos (${Math.round((s.questoesAcertadas/s.totalQuestoes)*100)}%)`).join("\n")
      : "Nenhum simulado cadastrado ainda.";

    const redacoesResumo = redacoes && redacoes.length > 0
      ? redacoes.slice(0, 5).map((r: any) => `- **${r.concurso || 'TCU'}** (${r.banca || 'FGV'} - ${r.tipo}): Nota ${r.notaGlobal} | Tema: "${r.tema}" (${new Date(r.dataCriacao || r.created_at).toLocaleDateString('pt-BR')})`).join("\n")
      : "Nenhuma redação discursiva realizada ainda.";

    const cicloResumo = ciclo && ciclo.itens && ciclo.itens.length > 0
      ? `Ciclo: "${ciclo.nome}", contendo ${ciclo.itens.length} matérias coordenadas. Ponteiro atual: ${ciclo.itens[ciclo.itemAtualIndice]?.materiaId || 'Início'}. Edital ciclado integralmente: ${vezesEditalCiclado} vezes. Disciplinas zeradas no ciclo: ${materiasZeradas.length > 0 ? materiasZeradas.map((m: any) => m.sigla).join(', ') : 'Nenhuma'}.`
      : "Ciclo de estudos não configurado.";

    const hojeBrasilia = getHojeBrasiliaStr();
    const revisoesList = Array.isArray(revisoes) ? revisoes : [];
    const revPendentes = revisoesList.filter((r: any) => !r.concluida);
    const revAtrasadas = revPendentes.filter((r: any) => {
      const dataAlvoStr = formatarDataBrasilia(r.dataRevisaoAlvo);
      return dataAlvoStr && dataAlvoStr < hojeBrasilia;
    });
    const revParaHoje = revPendentes.filter((r: any) => {
      const dataAlvoStr = formatarDataBrasilia(r.dataRevisaoAlvo);
      return dataAlvoStr === hojeBrasilia;
    });
    const revisoesResumo = `Total: ${revisoesList.length} revisões cadastradas. Pendentes: ${revPendentes.length} (Para hoje: ${revParaHoje.length}, Atrasadas: ${revAtrasadas.length}), Dominadas/Concluídas: ${revisoesList.length - revPendentes.length}.`;

    const hp = horasPeriodizadas || {};
    const periodizadasResumo = `- **Hoje**: ${(hp.hoje ?? 0).toFixed(1)}h de estudo ativo, ${hp.questoesHoje ?? 0} questões resolvidas (${hp.acertosHoje ?? 0} acertos).
- **Últimos 7 dias**: ${(hp.semana ?? 0).toFixed(1)}h de estudo ativo, ${hp.questoesSemana ?? 0} questões resolvidas (${hp.questoesSemana > 0 ? Math.round(((hp.acertosSemana ?? 0) / hp.questoesSemana) * 100) : 0}% de assertividade).
- **Últimos 30 dias**: ${(hp.mes ?? 0).toFixed(1)}h acumuladas.`;

    const cronogramaResumo = planejamentoSemanal && typeof planejamentoSemanal === 'object'
      ? `Meta semanal de estudo: ${planejamentoSemanal.cargaHorariaSemanal ?? planejamentoSemanal.horasMetaSemanal ?? 30}h planejadas. Carga cumprida nos últimos 7 dias: ${(hp.semana ?? 0).toFixed(1)}h.`
      : `Carga cumprida nos últimos 7 dias: ${(hp.semana ?? 0).toFixed(1)}h.`;

    const tendencias14d = gerarResumoTendencias14Dias(materias, historico);

    // ACH-SUPERFLASH: Extração analítica dos dados de Repetição Espaçada FSRS-5 (SuperFlash TCU Android)
    const logsFlashcards = (historico || []).filter((h: any) => h && (h.tipo === 'Flashcards' || h.tipo === 'Revisão'));
    const horasFlashTotal = logsFlashcards.reduce((acc: number, h: any) => acc + (h.duracaoMinutos || (h as any).tempoEstudoMinutos || 0), 0) / 60;
    const cardsFlashTotal = logsFlashcards.reduce((acc: number, h: any) => acc + (h.questoesResolvidas || (h as any).questoes || 0), 0);
    const acertosFlashTotal = logsFlashcards.reduce((acc: number, h: any) => acc + (h.questoesAcertadas || (h as any).acertos || 0), 0);
    const taxaRetencaoFlashGeral = cardsFlashTotal > 0 ? Math.round((acertosFlashTotal / cardsFlashTotal) * 100) : 0;
    
    // Agregação por disciplina de Flashcards
    const flashcardPorMateriaResumo = materias.map((m: any) => {
      const canonicalMId = MATERIAS_ALIASES[m.id] || m.id;
      const logsMat = logsFlashcards.filter((h: any) => {
        const hId = MATERIAS_ALIASES[h.materiaId] || h.materiaId;
        return hId === canonicalMId || h.materiaId === m.sigla;
      });
      if (logsMat.length === 0) return null;
      const q = logsMat.reduce((acc: number, curr: any) => acc + (curr.questoesResolvidas || 0), 0);
      const a = logsMat.reduce((acc: number, curr: any) => acc + (curr.questoesAcertadas || 0), 0);
      const min = logsMat.reduce((acc: number, curr: any) => acc + (curr.duracaoMinutos || 0), 0);
      const taxa = q > 0 ? Math.round((a / q) * 100) : 0;
      return `- **${m.nome} (${m.sigla})**: ${logsMat.length} sessões (${(min / 60).toFixed(1)}h), ${q} cards revisados (${taxa}% de retenção ativa).`;
    }).filter(Boolean).join("\n");

    const flashcardsResumoTexto = logsFlashcards.length > 0
      ? `Total acumulado em Flashcards: ${horasFlashTotal.toFixed(1)}h em ${logsFlashcards.length} sessões de repetição espaçada. Total de ${cardsFlashTotal} cards respondidos com ${taxaRetencaoFlashGeral}% de retenção FSRS-5.\n${flashcardPorMateriaResumo || 'Sessões distribuídas no baralho geral.'}`
      : "Nenhuma sessão de flashcards do SuperFlash TCU sincronizada ainda.";

    // Agregação de Questões do QConcursos (Extensão Chrome)
    const logsQconcursos = (historico || []).filter((h: any) => h && h.tipo === 'Questões' && (String(h.id || '').startsWith('qc_') || String(h.comentarios || '').toLowerCase().includes('qconcursos') || h.origem === 'qconcursos'));
    const qcTotalQ = logsQconcursos.reduce((acc: number, h: any) => acc + (h.questoesResolvidas || 1), 0);
    const qcTotalA = logsQconcursos.reduce((acc: number, h: any) => acc + (h.questoesAcertadas || 0), 0);
    const qcTotalE = logsQconcursos.reduce((acc: number, h: any) => acc + (h.questoesErradas || 0), 0);
    const qcTaxa = qcTotalQ > 0 ? Math.round((qcTotalA / qcTotalQ) * 100) : 0;
    const qcHoras = (logsQconcursos.reduce((acc: number, h: any) => acc + (h.duracaoMinutos || 2), 0) / 60).toFixed(1);

    const qconcursosResumoTexto = logsQconcursos.length > 0
      ? `Total resolvido no QConcursos: ${qcTotalQ} questões (${qcTotalA} acertos, ${qcTotalE} erros | ${qcTaxa}% de assertividade bruta em bancas Cebraspe/FGV ao longo de ${qcHoras}h).`
      : "Nenhuma questão da extensão QConcursos registrada ainda.";

    const prompt = `Você é um Coach e Mentor altamente especializado no concurso de Auditor Federal de Controle Externo do TCU (Tribunal de Contas da União), a carreira de auditoria e controle mais exigente do país.
Analise a telemetria integral de todas as áreas da plataforma do aluno (Painel Geral, Ciclo de Estudos, Histórico de Ciclos, Cronograma Semanal, Material do Estratégia, Revisões Espaçadas, Simulados da Banca, Redações Discursivas, Flashcards SRS Mobile FSRS-5 e Questões de Prova do QConcursos) e elabore um diagnóstico tático completo de alto impacto.

### 1. Repartição de Horas Periodizadas (Gráfico Horizontal de Foco):
${periodizadasResumo}

### 2. Status do Ciclo de Estudos e Histórico de Ciclos:
${cicloResumo}
- Total de sessões/blocos de foco coordenados: ${(historico || []).length} sessões.

### 3. Índice de Acertos e Erros por Disciplina (TCU Target - 90% a 95%):
${materiasResumo}
- Ponto mais vulnerável no momento: ${pontoMaisVulneravelTexto}.
- Média geral de todas as matérias (Consolidada SSOT): ${taxaAcertoGeralCanonico}% (${totalAcertosCanonico} acertos em ${totalQuestoesCanonico} questões resolvidas ao longo de ${(totalHorasCanonico ?? 0).toFixed(1)}h de estudo).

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
${flashcardsResumoTexto}

### 10. Telemetria de Questões Reais de Prova (QConcursos - Extensão Chrome):
${qconcursosResumoTexto}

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

    const { editalText } = req.body;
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
   - "professorDetectado": nome do professor identificado (ex: "Prof. Fábio Ramos", "Prof. João Trindade", "Prof. Herbert Almeida", "Prof. Antônio Daud Jr" ou null).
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
}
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

const liveSyncClients = new Map<string, LiveSyncClient>();
const latestLiveSyncState = new Map<string, any>();
const deletedLogIdsByUser = new Map<string, Set<string>>();
let liveSyncRevision = 0;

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
    version: "v25-20261108",
    bundleHash,
    timestamp: Date.now(),
  });
});

app.get("/api/live-sync/state", (req, res) => {
  const userId = String(req.query.userId || "default");
  const existingState = getExistingLiveState(userId);
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  return res.json({
    success: true,
    serverNowMs: Date.now(),
    state: computeAuthoritativeState(existingState, "full"),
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

  res.write(`data: ${JSON.stringify({ type: "connected", clientId, serverNowMs: Date.now() })}\n\n`);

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
          ? Math.max(1, Number(incomingConf.meta_aulas_semana) || 284)
          : (prevConf.meta_aulas_semana ? Math.max(1, Number(prevConf.meta_aulas_semana) || 284) : 284),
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
      if (mergedConf.timer_rodando) {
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
      if (mergedConf.timer_rodando) {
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
      mergedConf.meta_aulas_semana = Math.max(1, Number(mergedConf.meta_aulas_semana) || 284);
    }

    liveSyncRevision++;

    const rawEffectiveMaterias =
      materias !== undefined && Array.isArray(materias) && materias.length >= 17
        ? materias
        : existing?.materias || materias;
    const effectiveMaterias = mergeAulasPreservandoTopicos(rawEffectiveMaterias, existing?.materias);
    const sanitizedCiclo = sanitizeIncomingCiclo(ciclo, existing?.ciclo, effectiveMaterias);

    const incomingHistorico = historico !== undefined 
      ? filterHistoricoLogs(historico, currentDeletedSet, targetUserId) 
      : (existing?.historico ? filterHistoricoLogs(existing.historico, currentDeletedSet, targetUserId) : undefined);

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
      redacoes: redacoes !== undefined ? redacoes : existing?.redacoes,
    };

    // Espelha tanto no userId autenticado quanto em "default" para que dispositivos na LAN antes/depois do Auth enxerguem a mesma sessão
    latestLiveSyncState.set(targetUserId, rawPacket);
    latestLiveSyncState.set("default", rawPacket);
    if (existing?.userId && existing.userId !== "default") {
      latestLiveSyncState.set(existing.userId, rawPacket);
    }

    const { authoritativePacket, deliveredCount } = broadcastLiveSync(rawPacket, targetUserId, senderDeviceId);

    return res.json({
      success: true,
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

// Deduplicação em memória por chave `${qconcursos_id}_${resultado}` recente (TTL de 10 min) (ACH-26)
const recentQuestoesDeduplication = new Map<string, number>();
const DEDUP_TTL_MS = 10 * 60 * 1000;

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

// Ingestão de questões da extensão QConcursos no fluxo central (ACH-26 & ACH-27)
app.post("/api/questoes", async (req, res) => {
  try {
    const {
      questaoId,
      disciplinaQC,
      assuntoQC,
      banca,
      ano,
      formato,
      resultado,
      mapeamento,
      url,
      timestamp,
      userId = "default"
    } = req.body || {};

    const qId = questaoId || req.body?.qconcursos_id || req.body?.id;
    if (!qId || !resultado) {
      return res.status(400).json({ success: false, error: "Dados incompletos da questão" });
    }

    const dedupKey = `${qId}_${resultado}`;
    if (isQuestaoDuplicada(dedupKey)) {
      console.log(`[Extensão QConcursos] Questão duplicada detectada (ignorado F5): ${dedupKey}`);
      return res.json({
        success: true,
        duplicada: true,
        mensagem: "Questão já processada recentemente (ignorado F5)",
        questaoId: qId,
        resultado,
        mapeamento
      });
    }

    console.log(`[Extensão QConcursos] Questão recebida: ${qId} | ${disciplinaQC} -> ${mapeamento?.materiaSigla} (${mapeamento?.aulaTitulo}) | Resultado: ${resultado}`);

    // 1. Tentar salvar no Supabase (se configurado)
    let salvoNoSupabase = false;
    if (supabaseUrl && supabaseAnonKey) {
      try {
        const validUserId = typeof userId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId) ? userId : null;
        const { error: insertError } = await supabase
          .from('questoes_resolvidas')
          .insert({
            user_id: validUserId,
            qconcursos_id: qId,
            materia_nome: disciplinaQC || 'Desconhecida',
            assunto_nome: assuntoQC,
            banca: banca || 'Desconhecida',
            estilo: formato,
            resultado: resultado,
            materia_id: mapeamento?.materiaId || null,
            aula_id: mapeamento?.aulaId || null,
            created_at: timestamp || new Date().toISOString()
          });

        if (!insertError) {
          salvoNoSupabase = true;
        } else {
          console.warn("[Extensão QConcursos] Tabela questoes_resolvidas não disponível ou erro RLS:", insertError.message);
        }
      } catch (sbErr: any) {
        console.warn("[Extensão QConcursos] Falha ao gravar no Supabase:", sbErr.message);
      }
    }

    // 2. Ingestão no Fluxo Central (ACH-26 & ACH-27):
    // Se houver identificação de matéria e aula, atualizar o estado do usuário ativo em latestLiveSyncState
    const targetUserId = String(userId || "default");
    const existing = getExistingLiveState(targetUserId);

    let updatedLiveSync = false;
    let aulaAtualizada: any = null;
    let logGerado: any = null;

    const temAulaValida = Boolean(mapeamento?.aulaId) ||
      (mapeamento?.aulaNumero !== undefined && mapeamento?.aulaNumero !== null && !isNaN(Number(mapeamento?.aulaNumero)));

    const temIdentificacao = Boolean(
      mapeamento &&
      mapeamento.confianca !== 'nao_identificado' &&
      mapeamento.confianca !== 'baixa' &&
      mapeamento.materiaId &&
      temAulaValida
    );

    if (temIdentificacao) {
      const isAcerto = resultado === 'acerto';
      const canonicalMateriaId = MATERIAS_ALIASES[mapeamento.materiaId] || mapeamento.materiaId;

      // Carimbo de data no fuso oficial de Brasília (ACH-27)
      const agora = new Date();
      const dataBrasilia = agora.toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }).replace(" ", "T") + "-03:00";

      // Isolamento dos 3 Pilares: questões do QConcursos NÃO alteram as aulas do edital do Estratégia
      logGerado = {
        id: `qc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        data: dataBrasilia,
        materiaId: canonicalMateriaId,
        aulaId: mapeamento.aulaTitulo || mapeamento.aulaId || 'QConcursos',
        duracaoMinutos: 2,
        questoesResolvidas: 1,
        questoesAcertadas: isAcerto ? 1 : 0,
        questoesErradas: isAcerto ? 0 : 1,
        tipo: 'Questões',
        origem: 'qconcursos',
        comentarios: `QConcursos ${qId}: [${banca || 'Banca'}] ${assuntoQC || ''}`.trim()
      };

      const existingHist = Array.isArray(existing?.historico) ? existing.historico : [];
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
        historico: novoHistorico
      };

      latestLiveSyncState.set(targetUserId, updatedPacket);
      latestLiveSyncState.set("default", updatedPacket);
      if (existing?.userId && existing.userId !== "default") {
        latestLiveSyncState.set(existing.userId, updatedPacket);
      }

      // Disparar broadcast via SSE para atualizar a interface do usuário em tempo real
      broadcastLiveSync(updatedPacket, targetUserId);
      updatedLiveSync = true;
    }

    if (!logGerado) {
      // Fallback robusto: grava o log na matéria identificada mesmo sem aula específica cadastrada
      const rawMateria = String(mapeamento?.materiaId || disciplinaQC || "geral").toLowerCase();
      const canonicalMateriaId = MATERIAS_ALIASES[rawMateria] || MATERIAS_ALIASES[mapeamento?.materiaId] || "geral";
      const isAcerto = resultado === 'acerto';
      const agora = new Date();
      const dataBrasilia = agora.toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }).replace(" ", "T") + "-03:00";

      logGerado = {
        id: `qc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        data: dataBrasilia,
        materiaId: canonicalMateriaId,
        aulaId: 'QConcursos Geral',
        duracaoMinutos: 2,
        questoesResolvidas: 1,
        questoesAcertadas: isAcerto ? 1 : 0,
        questoesErradas: isAcerto ? 0 : 1,
        tipo: 'Questões',
        comentarios: `QConcursos ${qId}: ${disciplinaQC || ''} - ${assuntoQC || ''}`.trim()
      };

      const existingHist = Array.isArray(existing?.historico) ? existing.historico : [];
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
        historico: novoHistorico
      };
      latestLiveSyncState.set(targetUserId, updatedPacket);
      latestLiveSyncState.set("default", updatedPacket);
      broadcastLiveSync(updatedPacket, targetUserId);
      updatedLiveSync = true;
    }

    return res.json({
      success: true,
      mensagem: "Questão processada com sucesso!",
      questaoId: qId,
      resultado,
      mapeamento,
      salvoNoSupabase,
      updatedLiveSync,
      aulaAtualizada: aulaAtualizada ? { id: aulaAtualizada.id, questoesResolvidas: aulaAtualizada.questoesResolvidas, questoesAcertadas: aulaAtualizada.questoesAcertadas, questoesErradas: aulaAtualizada.questoesErradas } : null,
      logGerado: logGerado ? { id: logGerado.id, tipo: logGerado.tipo } : null
    });
  } catch (err: any) {
    console.error("Erro ao registrar questão da extensão:", err);
    res.status(500).json({ success: false, error: err.message || "Erro interno ao processar questão" });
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

    // 1. Atualizar e mesclar inventário de flashcards em configuracoes.flashcards_inventory e em disco
    const diskInventory = carregarSuperflashInventory();
    const prevConf = existing?.configuracoes ? { ...existing.configuracoes } : {};
    const prevInventory = prevConf.flashcards_inventory || {};
    const mergedInventory = { ...diskInventory, ...prevInventory };

    if (Array.isArray(inventory) && inventory.length > 0) {
      inventory.forEach((item: any) => {
        if (item && item.materiaId) {
          const rawId = String(item.materiaId).toLowerCase();
          const canonicalId = MATERIAS_ALIASES[rawId] || MATERIAS_ALIASES[item.materiaId] || item.materiaId;
          mergedInventory[canonicalId] = {
            materiaId: canonicalId,
            materiaNome: item.materiaNome || item.materiaId,
            sigla: item.sigla || "",
            totalCards: Number(item.totalCards) || mergedInventory[canonicalId]?.totalCards || 0,
            totalTopicosL2: Number(item.totalTopicosL2) || 1,
            totalSubtopicosL3: Number(item.totalSubtopicosL3) || (Array.isArray(item.topicosL3) ? item.topicosL3.length : (mergedInventory[canonicalId]?.totalSubtopicosL3 || 0)),
            cardsDominados: Number(item.cardsDominados) || 0,
            estabilidadeMediaDias: Number(item.estabilidadeMediaDias) || 0,
            dificuldadeMedia: Number(item.dificuldadeMedia) || 0,
            topicosL3: Array.isArray(item.topicosL3) && item.topicosL3.length > 0 ? item.topicosL3 : (mergedInventory[canonicalId]?.topicosL3 || []),
            updatedAt: nowMs
          };
        }
      });
      salvarSuperflashInventory(mergedInventory);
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
    const updatedConf = {
      ...prevConf,
      sender_device_id: deviceId,
      flashcards_inventory: mergedInventory,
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
      inventoryMateriasCount: Object.keys(mergedInventory).length,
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

// Endpoint para resetar exclusivamente as sessões de teste do SuperFlash
app.post("/api/superflash/reset-sessions", limiter, async (req, res) => {
  try {
    const { userId = "default" } = req.body || {};
    const targetUserId = String(userId || "default");
    const existing = getExistingLiveState(targetUserId);

    if (existing && Array.isArray(existing.historico)) {
      const filtered = existing.historico.filter((h: any) => h.tipo !== 'Flashcards');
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
        historico: filtered
      };
      latestLiveSyncState.set(targetUserId, updatedPacket);
      latestLiveSyncState.set("default", updatedPacket);
      broadcastLiveSync(updatedPacket, targetUserId);
    }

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
      message: "Sessões de flashcards resetadas com sucesso no servidor."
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

    // Filtra logs de questões oriundas do QConcursos
    const qcLogs = historico.filter((h: any) => 
      h.tipo === 'Questões' && (
        String(h.id).startsWith('qc_') || 
        String(h.comentarios || '').toLowerCase().includes('qconcursos')
      )
    );

    const totalQuestoes = qcLogs.reduce((acc: number, l: any) => acc + (Number(l.questoesResolvidas) || 1), 0);
    const totalAcertos = qcLogs.reduce((acc: number, l: any) => acc + (Number(l.questoesAcertadas) || 0), 0);
    const totalErros = qcLogs.reduce((acc: number, l: any) => acc + (Number(l.questoesErradas) || 0), 0);
    const taxaAcerto = totalQuestoes > 0 ? Math.round((totalAcertos / totalQuestoes) * 100) : 0;

    // Agrupamento por matéria
    const porMateria: Record<string, { total: number; acertos: number; erros: number }> = {};
    qcLogs.forEach((l: any) => {
      const mat = l.materiaId || "geral";
      if (!porMateria[mat]) porMateria[mat] = { total: 0, acertos: 0, erros: 0 };
      porMateria[mat].total += (Number(l.questoesResolvidas) || 1);
      porMateria[mat].acertos += (Number(l.questoesAcertadas) || 0);
      porMateria[mat].erros += (Number(l.questoesErradas) || 0);
    });

    return res.json({
      success: true,
      totalQuestoes,
      totalAcertos,
      totalErros,
      taxaAcerto,
      totalLogs: qcLogs.length,
      porMateria,
      recentes: qcLogs.slice(-100).reverse()
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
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
