import React, { useState, useEffect, useMemo } from 'react';
import { Materia, Simulado, LogSessao, StatusAula, CicloEstudo, RevisaoEspacada, RedacaoCorrigida } from '../types';
import { Sparkles, BarChart2, CheckCircle, RefreshCcw, BookOpen, Clock, Award, ShieldAlert, AlertTriangle, TrendingUp, RotateCcw, PenTool, Calendar } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { registrarConsumoTokens } from '../utils/geminiTokenTracker';
import { obterHistoricoRedacoes } from '../utils/redacaoService';
import { calcularMetricasConsolidadas } from '../utils/metricasConsolidadas';
import { parseDiagnosticoEstruturado, buildCoachPrompt, MODELOS_GEMINI_FALLBACK } from '../utils/iaPromptUtils';
import { getHojeBrasiliaStr, formatarDataBrasilia } from '../utils/dateUtils';
import { obterMetaSemanalHoras } from '../utils/cronogramaUtils';


interface IAProps {
  materias: Materia[];
  simulados: Simulado[];
  historico: LogSessao[];
  ciclo?: CicloEstudo | null;
  revisoes?: RevisaoEspacada[];
  redacoes?: RedacaoCorrigida[];
  planejamentoSemanal?: any;
}

export default function IADiagnostico({ materias, simulados, historico, ciclo, revisoes = [], redacoes = [], planejamentoSemanal }: IAProps) {
  const [loading, setLoading] = useState(false);
  const [diagnostico, setDiagnostico] = useState<string | null>(() => {
    return localStorage.getItem('superestrategico_ia_diagnostico_recente') || null;
  });
  const [loadingMessage, setLoadingMessage] = useState('');
  const [checklistStatus, setChecklistStatus] = useState<boolean[]>([]);

  // Ciclos completos do edital fechados persistidos (ACH-F4-04)
  const [ciclosFechadosBase, setCiclosFechadosBase] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('superestrategico_edital_ciclos_fechados');
      return saved ? parseInt(saved, 10) : 0;
    } catch {
      return 0;
    }
  });

  const [metaPadrao, setMetaPadrao] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('superestrategico_meta_assertividade');
      const parsed = saved ? Number(saved) : NaN;
      return Number.isFinite(parsed) && parsed >= 50 && parsed <= 100 ? Math.round(parsed) : 90;
    } catch {
      return 90;
    }
  });

  useEffect(() => {
    const handleRemoteUpdate = () => {
      try {
        const saved = localStorage.getItem('superestrategico_edital_ciclos_fechados');
        if (saved) {
          const parsed = parseInt(saved, 10);
          if (!isNaN(parsed)) setCiclosFechadosBase(parsed);
        }
        const savedMeta = localStorage.getItem('superestrategico_meta_assertividade');
        if (savedMeta !== null) {
          const parsedMeta = Number(savedMeta);
          if (Number.isFinite(parsedMeta) && parsedMeta >= 50 && parsedMeta <= 100) {
            setMetaPadrao(Math.round(parsedMeta));
          }
        }
      } catch {}
    };
    window.addEventListener('superestrategico_config_updated', handleRemoteUpdate);
    window.addEventListener('superestrategico_remote_sync', handleRemoteUpdate);
    window.addEventListener('superestrategico_dashboard_config_updated', handleRemoteUpdate);
    return () => {
      window.removeEventListener('superestrategico_config_updated', handleRemoteUpdate);
      window.removeEventListener('superestrategico_remote_sync', handleRemoteUpdate);
      window.removeEventListener('superestrategico_dashboard_config_updated', handleRemoteUpdate);
    };
  }, []);

  const [redacoesHist, setRedacoesHist] = useState<RedacaoCorrigida[]>(() => {
    try {
      const raw = localStorage.getItem('superestrategico_redacoes_historico');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const syncRedacoes = () => {
      try {
        const raw = localStorage.getItem('superestrategico_redacoes_historico');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setRedacoesHist(parsed);
        }
      } catch {}
    };
    window.addEventListener('superestrategico_config_updated', syncRedacoes);
    window.addEventListener('superestrategico_remote_sync', syncRedacoes);
    window.addEventListener('superestrategico_dashboard_config_updated', syncRedacoes);
    window.addEventListener('superestrategico_redacoes_updated', syncRedacoes);
    window.addEventListener('storage', syncRedacoes);
    return () => {
      window.removeEventListener('superestrategico_config_updated', syncRedacoes);
      window.removeEventListener('superestrategico_remote_sync', syncRedacoes);
      window.removeEventListener('superestrategico_dashboard_config_updated', syncRedacoes);
      window.removeEventListener('superestrategico_redacoes_updated', syncRedacoes);
      window.removeEventListener('storage', syncRedacoes);
    };
  }, []);

  const redacoesEfetivas = useMemo(
    () => (redacoes && redacoes.length > 0 ? redacoes : redacoesHist),
    [redacoes, redacoesHist]
  );

  // 1. Métricas Consolidadas (Fonte Única da Verdade com Fuso de Brasília, Simulados e Redações)
  // NOTA DE AUDITORIA (ACH-02, ACH-04, ACH-08, ACH-11, ACH-F4-04): Unificação via calcularMetricasConsolidadas
  const metricasConsolidadas = useMemo(
    () => calcularMetricasConsolidadas(materias, historico, { ciclosFechadosBase, metaPadrao }, simulados, redacoesEfetivas),
    [materias, historico, simulados, redacoesEfetivas, ciclosFechadosBase, metaPadrao]
  );

  const {
    totalHoras,
    totalQuestoes,
    totalAcertos
  } = metricasConsolidadas.geral;

  const {
    totalAulas,
    aulasConcluidas,
    percentualConcluido: pctEdital
  } = metricasConsolidadas.edital;

  const horasHoje = metricasConsolidadas.periodizadas.hoje.horas;
  const questoesHoje = metricasConsolidadas.periodizadas.hoje.questoes;
  const acertosHoje = metricasConsolidadas.periodizadas.hoje.acertos;

  const horasSemana = metricasConsolidadas.periodizadas.ultimos7Dias.horas;
  const questoesSemana = metricasConsolidadas.periodizadas.ultimos7Dias.questoes;
  const acertosSemana = metricasConsolidadas.periodizadas.ultimos7Dias.acertos;
  const percentualAcertosSemana = metricasConsolidadas.periodizadas.ultimos7Dias.taxaAcerto;
  const horasUltimaSemana = horasSemana;

  const horasMes = metricasConsolidadas.periodizadas.ultimos30Dias.horas;

  // 2. Performance por Matéria e Pior Matéria (Ponto Crítico)
  let piorMateriaNome = "Nenhuma";
  let piorMateriaSigla = "";
  let piorMateriaAcerto = 100;

  const materiasPerformance = metricasConsolidadas.porMateria.map(m => {
    if (m.questoes > 0 && m.taxaAcerto < piorMateriaAcerto) {
      piorMateriaAcerto = m.taxaAcerto;
      piorMateriaNome = m.nome;
      piorMateriaSigla = m.sigla;
    }

    return {
      id: m.id,
      nome: m.nome,
      sigla: m.sigla,
      horas: m.horas,
      questoes: m.questoes,
      acertos: m.acertos,
      taxaAcerto: m.taxaAcerto,
      metaAcertos: m.metaAcertos,
      aulasConcluidas: m.aulasConcluidas,
      totalAulas: m.aulasQuantidade,
      ciclosContagem: m.ciclosContagem
    };
  });

  // ACH-35: Blindagem de edge cases no diagnóstico (0 questões ou 100% de acerto)
  let pontoMaisVulneravelTexto = "";
  if (totalQuestoes === 0) {
    pontoMaisVulneravelTexto = "Nenhum registro de questões ainda no histórico";
  } else if (piorMateriaNome === "Nenhuma" || piorMateriaAcerto === 100) {
    pontoMaisVulneravelTexto = "Excelente assertividade inicial (100% de acerto nas matérias treinadas)";
  } else {
    pontoMaisVulneravelTexto = `${piorMateriaNome} (${piorMateriaSigla}) com ${Math.round(piorMateriaAcerto)}% de acerto`;
  }


  // Estatísticas de Ciclo do Edital (ACH-F6-01: alinhado ao motor SSOT e não acusa matérias com estudo ativo como zeradas)
  const vezesEditalCiclado = metricasConsolidadas.edital.vezesEditalCiclado;
  const materiasZeradas = materiasPerformance.filter(
    m => m.ciclosContagem === 0 && m.aulasConcluidas === 0 && m.questoes === 0 && m.horas === 0
  );
  const metaSemanalPlanejada = obterMetaSemanalHoras(planejamentoSemanal);

  // 4. Status de Revisões Espaçadas (Alinhado estritamente ao fuso de Brasília e dia civil - ACH-F4-03)
  const hojeBrasilia = getHojeBrasiliaStr();
  const revisoesPendentes = revisoes.filter(r => !r.concluida);
  const revisoesAtrasadas = revisoesPendentes.filter(r => {
    const alvo = formatarDataBrasilia(r.dataRevisaoAlvo);
    return alvo && alvo < hojeBrasilia;
  });
  const revisoesParaHoje = revisoesPendentes.filter(r => {
    const alvo = formatarDataBrasilia(r.dataRevisaoAlvo);
    return alvo && alvo === hojeBrasilia;
  });
  const revisoesConcluidas = revisoes.filter(r => r.concluida);

  // Parser Resiliente de Seções do Diagnóstico (ACH-09/10)
  const secoes = useMemo(() => parseDiagnosticoEstruturado(diagnostico), [diagnostico]);

  useEffect(() => {
    if (secoes && secoes.passos.length > 0) {
      const saved = localStorage.getItem('superestrategico_ia_checklist_status');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length === secoes.passos.length) {
            setChecklistStatus(parsed);
            return;
          }
        } catch(e) {}
      }
      setChecklistStatus(new Array(secoes.passos.length).fill(false));
    }
  }, [diagnostico]);

  const toggleChecklist = (idx: number) => {
    const nextStatus = [...checklistStatus];
    nextStatus[idx] = !nextStatus[idx];
    setChecklistStatus(nextStatus);
    localStorage.setItem('superestrategico_ia_checklist_status', JSON.stringify(nextStatus));
  };

  const triggerDiagnostic = async () => {
    setLoading(true);
    setLoadingMessage("Analisando seu desempenho holístico em todas as áreas do TCU...");
    
    const steps = [
      "Calculando distribuição de horas periodizadas (Hoje, 7d, 30d)...",
      "Avaliando status do Ciclo de Estudos e quantas vezes o edital foi ciclado...",
      "Cruzando assertividade real por disciplina contra a meta TCU Target (90-95%)...",
      "Auditando fila de repetições espaçadas e quebra da curva do esquecimento...",
      "Checando histórico de redações discursivas, bancas e notas obtidas...",
      "Estruturando plano tático de Auditor de Controle Externo..."
    ];

    let stepIdx = 0;
    const interval = setInterval(() => {
      if (stepIdx < steps.length) {
        setLoadingMessage(steps[stepIdx]);
        stepIdx++;
      }
    }, 1500);

    try {
      const userApiKey = localStorage.getItem('superestrategico_user_gemini_api_key');
      let resultText = '';

      // Obter histórico de redações para enriquecer o diagnóstico
      let redacoesParaEnvio = redacoesEfetivas;
      try {
        const remotas = await obterHistoricoRedacoes();
        if (remotas && remotas.length > 0) {
          redacoesParaEnvio = remotas;
          setRedacoesHist(remotas);
        }
      } catch (e) {
        console.warn('Aviso ao carregar redações para diagnóstico:', e);
      }

      const metaPadraoAtual = (() => {
        try {
          const saved = localStorage.getItem('superestrategico_meta_assertividade');
          const parsed = saved ? Number(saved) : NaN;
          return Number.isFinite(parsed) && parsed >= 50 && parsed <= 100 ? Math.round(parsed) : metaPadrao;
        } catch {
          return metaPadrao;
        }
      })();

      const metricasAtualizadas = calcularMetricasConsolidadas(
        materias,
        historico,
        { simulados, redacoes: redacoesParaEnvio, ciclosFechadosBase, metaPadrao: metaPadraoAtual }
      );

      if (userApiKey) {
      const prompt = buildCoachPrompt({
        materias,
        metricasConsolidadas: metricasAtualizadas,
        historico,
        simulados,
        revisoes,
        redacoes: redacoesParaEnvio,
        ciclo,
        planejamentoSemanal,
        horasPeriodizadas: {
          hoje: metricasAtualizadas.periodizadas.hoje.horas,
          semana: metricasAtualizadas.periodizadas.ultimos7Dias.horas,
          mes: metricasAtualizadas.periodizadas.ultimos30Dias.horas,
          questoesHoje: metricasAtualizadas.periodizadas.hoje.questoes,
          acertosHoje: metricasAtualizadas.periodizadas.hoje.acertos,
          questoesSemana: metricasAtualizadas.periodizadas.ultimos7Dias.questoes,
          acertosSemana: metricasAtualizadas.periodizadas.ultimos7Dias.acertos
        },
        totalHoras: metricasAtualizadas.geral.totalHoras,
        totalQuestoes: metricasAtualizadas.geral.totalQuestoes,
        totalAcertos: metricasAtualizadas.geral.totalAcertos
      });

        const safetySettings = [
          { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
          { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
          { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
          { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' }
        ];

        // Modelos oficiais do Google GenAI: Gemini 2.5 Flash ("Argon") com fallback para cadeia resiliente (ACH-F12-05)
        const modelsToTry = [...MODELOS_GEMINI_FALLBACK];
        let response: Response | null = null;
        let data: any = {};
        let lastError = '';
        let usedModel = '';

        for (const currentModel of modelsToTry) {
          try {
            usedModel = currentModel;
            // No loading message setter for IADiagnostico, it uses a generic loading state
            
            response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${currentModel}:generateContent?key=${userApiKey}`, {
              method: "POST",
              headers: { 
                "Content-Type": "application/json"
              },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                safetySettings
              })
            });
            
            data = await response.json().catch(() => ({}));
            
            if (response.ok) {
              lastError = '';
              break;
            } else {
              lastError = data.error?.message || `Erro HTTP ${response.status}`;
              console.warn(`Falha ao usar o modelo ${currentModel}: ${lastError}`);
              
              if (response.status === 400 || response.status === 403 || lastError.toLowerCase().includes('key') || lastError.toLowerCase().includes('invalid')) {
                break;
              }
            }
          } catch (fetchErr: any) {
            lastError = fetchErr.message || 'Erro de rede';
            console.warn(`Erro de rede ao usar o modelo ${currentModel}: ${lastError}`);
          }
        }

        if (!response || !response.ok) {
          const errorMsg = lastError || 'Erro desconhecido ao se comunicar com a API do Gemini';
          const isQuota = (response && response.status === 429) || errorMsg.toLowerCase().includes('quota') || errorMsg.toLowerCase().includes('limit');
          const isHighDemand = (response && response.status === 503) || errorMsg.toLowerCase().includes('demand') || errorMsg.toLowerCase().includes('overload') || errorMsg.toLowerCase().includes('busy');
          
          if (isQuota) {
            throw new Error(`Limite de cota excedido no Google AI Studio (Erro 429). Se você está usando uma chave gratuita do Gemini, por favor aguarde cerca de 1 minuto antes de tentar novamente, ou ative o faturamento (Pay-as-you-go) no seu painel para obter limites maiores.`);
          }
          
          if (isHighDemand) {
            throw new Error(`Os servidores do Gemini estão sob alta demanda neste momento. Por favor, aguarde alguns instantes e tente novamente.`);
          }
          
          throw new Error(errorMsg);
        }

        const candidate = data.candidates?.[0];
        resultText = candidate?.content?.parts?.[0]?.text || '';
        
        if (!resultText && candidate) {
          const reason = candidate.finishReason;
          if (reason === 'SAFETY') {
            throw new Error('A resposta foi bloqueada pelos filtros de segurança da API do Gemini.');
          } else if (reason && reason !== 'STOP') {
            throw new Error(`Geração interrompida prematuramente pela API (Motivo: ${reason}).`);
          }
        }

        if (data?.usageMetadata) {
          registrarConsumoTokens({
            feature: 'diagnostico',
            featureName: 'Diagnóstico de Estudos',
            model: usedModel || 'gemini-2.5-flash',
            promptTokens: data.usageMetadata.promptTokenCount,
            candidatesTokens: data.usageMetadata.candidatesTokenCount,
            totalTokens: data.usageMetadata.totalTokenCount
          });
        }
      } else {
        const { data: authData } = await supabase.auth.getSession();
        const token = authData?.session?.access_token;

        const response = await fetch("/api/diagnostico", {
          method: "POST",
          headers: { 
            "Content-Type": "application/json",
            ...(token ? { "Authorization": `Bearer ${token}` } : {}),
            ...(userApiKey ? { "X-Gemini-Api-Key": userApiKey } : {})
          },
          body: JSON.stringify({
            materias,
            simulados,
            historico,
            totalHoras: metricasAtualizadas.geral.totalHoras,
            totalQuestoes: metricasAtualizadas.geral.totalQuestoes,
            totalAcertos: metricasAtualizadas.geral.totalAcertos,
            ciclo,
            revisoes,
            ciclosFechadosBase,
            metaPadrao: metaPadraoAtual,
            planejamentoSemanal,
            redacoes: redacoesParaEnvio,
            horasPeriodizadas: {
              hoje: metricasAtualizadas.periodizadas.hoje.horas,
              semana: metricasAtualizadas.periodizadas.ultimos7Dias.horas,
              mes: metricasAtualizadas.periodizadas.ultimos30Dias.horas,
              questoesHoje: metricasAtualizadas.periodizadas.hoje.questoes,
              acertosHoje: metricasAtualizadas.periodizadas.hoje.acertos,
              questoesSemana: metricasAtualizadas.periodizadas.ultimos7Dias.questoes,
              acertosSemana: metricasAtualizadas.periodizadas.ultimos7Dias.acertos
            }
          })
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          const errMsg = typeof errData.error === 'string' ? errData.error : errData.error?.message;
          throw new Error(errMsg || `Erro HTTP ${response.status}`);
        }

        const result = await response.json();
        if (result.success && result.diagnostico) {
          resultText = result.diagnostico;
          if (result.usageMetadata) {
            registrarConsumoTokens({
              feature: 'diagnostico',
              featureName: 'Diagnóstico de Estudos',
              model: result.modeloUtilizado || 'gemini-2.5-flash',
              promptTokens: result.usageMetadata.promptTokenCount,
              candidatesTokens: result.usageMetadata.candidatesTokenCount,
              totalTokens: result.usageMetadata.totalTokenCount
            });
          }
        } else {
          const resultErrMsg = typeof result.error === 'string' ? result.error : result.error?.message;
          throw new Error(resultErrMsg || "Erro retornado do servidor de IA.");
        }
      }

      clearInterval(interval);

      if (resultText) {
        setDiagnostico(resultText);
        localStorage.setItem('superestrategico_ia_diagnostico_recente', resultText);
      } else {
        setDiagnostico("⚠️ Não foi possível retornar o laudo do Tutor Coach. Verifique se há dados suficientes.");
      }
    } catch (e: any) {
      clearInterval(interval);
      console.error(e);
      setDiagnostico(`❌ Falha na conexão com a inteligência do IA Coach: ${e.message || 'Erro de rede'}`);
    } finally {
      setLoading(false);
    }
  };

  // MINI PARSER MARKDOWN EXTREMAMENTE ROBUSTO E ELEGANTE PARA REACT 19
  const renderMarkdown = (text: string) => {
    if (!text) return null;

    const parseInlineBold = (lineText: string) => {
      const parts = lineText.split(/\*\*(.*?)\*\*/g);
      return parts.map((part, i) => i % 2 === 1 
        ? <strong key={i} className="text-[#C5A059] font-bold bg-[#C5A059]/10 rounded px-1">{part}</strong> 
        : part
      );
    };

    return text.split('\n').map((line, idx) => {
      const trimmed = line.trim();
      
      // Título Nível 1 (#)
      if (trimmed.startsWith('# ')) {
        const cleanText = trimmed.replace('# ', '').trim();
        return <h2 key={idx} className="text-base font-display font-semibold text-white border-l-4 border-[#C5A059] pl-3 mt-6 mb-3 tracking-wide">{parseInlineBold(cleanText)}</h2>;
      }
      
      // Título Nível 2 (##)
      if (trimmed.startsWith('## ')) {
        const cleanText = trimmed.replace('## ', '').trim();
        return (
          <h3 key={idx} className="text-xs font-mono font-bold text-[#C5A059] bg-[#C5A059]/10 uppercase tracking-widest px-3 py-1.5 rounded mt-5 mb-2.5 flex items-center gap-2">
            <Sparkles size={11} className="text-[#C5A059]" />
            {parseInlineBold(cleanText)}
          </h3>
        );
      }

      // Título Nível 3 (###)
      if (trimmed.startsWith('### ')) {
        const cleanText = trimmed.replace('### ', '').trim();
        return <h4 key={idx} className="text-xs font-bold text-[#94A3B8] uppercase tracking-wider mt-4 mb-2.5">{parseInlineBold(cleanText)}</h4>;
      }

      // Lista Bullets (- )
      if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        const cleanText = trimmed.substring(2).trim();
        return (
          <li key={idx} className="ml-5 list-disc text-[#E2E8F0] text-xs my-1.5 leading-relaxed font-sans">
            {parseInlineBold(cleanText)}
          </li>
        );
      }

      // Linha vazia ou quebra
      if (trimmed === '') {
        return <div key={idx} className="h-1.5" />;
      }

      // Linha de citação ou aviso
      if (trimmed.startsWith('> ')) {
        const cleanText = trimmed.replace('> ', '').trim();
        return (
          <div key={idx} className="bg-[#1E293B]/60 border-l-4 border-[#C5A059] p-3 rounded-r my-2.5 text-[#E2E8F0] text-xs font-sans">
            {parseInlineBold(cleanText)}
          </div>
        );
      }

      // Parágrafo Padrão
      return <p key={idx} className="text-[#E2E8F0] text-xs my-1.5 leading-relaxed font-sans">{parseInlineBold(trimmed)}</p>;
    });
  };

  return (
    <div className="space-y-6" id="ia-diagnostico-root">
      
      {/* Box de Entrada de Instrução */}
      <div className="bg-[#0F172A] border border-[#1E293B] text-white rounded p-4 sm:p-6 shadow-md relative overflow-hidden" id="ai-coach-banner">
        
        {/* Adorno decorativo de fundo */}
        <div className="absolute right-0 bottom-0 opacity-10 pointer-events-none translate-x-12 translate-y-12">
          <Sparkles size={240} className="stroke-[#C5A059] stroke-2" />
        </div>

        <div className="relative z-10 space-y-4 max-w-2xl">
          <div className="flex items-center space-x-2 bg-amber-500/10 border border-amber-500/20 w-fit px-3 py-1 rounded-full text-[10px] font-mono font-bold text-[#C5A059]">
            <Sparkles size={11} className="animate-pulse text-[#C5A059]" />
            <span>Auditoria Assistida por Inteligência Artificial</span>
          </div>

          <h2 className="text-xl sm:text-2xl font-display font-medium text-white">
            Consultor de Estudos IA Coach
          </h2>
          <p className="text-xs text-[#94A3B8] leading-relaxed font-sans">
            Com base no seu progresso total do material do <strong>Estratégia Concursos</strong>, histórico recente de simulados da banca e metas das suas repetições espaçadas, nossa IA gera um diagnóstico analítico idêntico ao de um auditor fiscal experiente, ajudando-o a corrigir rotas e blindar seus pontos fracos de memorização antes da prova!
          </p>

          <button
            onClick={triggerDiagnostic}
            disabled={loading}
            className="w-full sm:w-auto px-6 py-3 bg-[#C5A059] hover:bg-[#C5A059]/90 text-black font-bold rounded text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
          >
            {loading ? (
              <>
                <RefreshCcw size={14} className="animate-spin" /> Processando Gabaritos...
              </>
            ) : (
              <>
                🎯 Solicitar Auditoria IA do meu Desempenho
              </>
            )}
          </button>
        </div>
      </div>

      {/* TELA DE LOADING DA IA */}
      {loading && (
        <div className="bg-[#0F172A] border border-[#1E293B] rounded p-8 shadow-sm flex flex-col items-center justify-center space-y-4 text-center animate-pulse" id="ai-loading-box">
          <div className="p-4 bg-[#0C0E12] border border-[#2D3748] text-[#C5A059] rounded-full animate-spin">
            <RefreshCcw size={24} />
          </div>
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-white font-display">O IA Coach está processando suas planilhas...</h4>
            <p className="text-xs text-[#94A3B8] font-sans italic max-w-md mx-auto">"{loadingMessage}"</p>
          </div>
        </div>
      )}

      {/* RENDERIZADOR DO DIAGNÓSTICO DE IA */}
      {!loading && diagnostico && secoes && (
        <div className="space-y-6 animate-scale-up" id="ai-results-panel">
          
          {/* BARRA DE METRICAS RAPIDAS (ROW 1) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4" id="ai-metricas-rapidas">
            
            {/* Carga de Horas Periodizadas (ACH-F6-03: semáforo alinhado ao cumprimento da meta semanal real) */}
            <div className={`p-4 rounded border flex items-center gap-3.5 ${
              horasUltimaSemana >= metaSemanalPlanejada * 0.8 
                ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-300' 
                : horasUltimaSemana >= metaSemanalPlanejada * 0.4 
                ? 'bg-amber-950/20 border-amber-500/30 text-amber-300' 
                : 'bg-rose-950/20 border-rose-500/30 text-rose-300'
            }`}>
              <div className={`p-2.5 rounded-full shrink-0 ${
                horasUltimaSemana >= metaSemanalPlanejada * 0.8 
                  ? 'bg-emerald-500/10 text-emerald-400' 
                  : horasUltimaSemana >= metaSemanalPlanejada * 0.4 
                  ? 'bg-amber-500/10 text-amber-400' 
                  : 'bg-rose-500/10 text-rose-400'
              }`}>
                <Clock size={16} className={horasUltimaSemana < metaSemanalPlanejada * 0.4 ? 'animate-pulse' : ''} />
              </div>
              <div className="font-sans">
                <span className="text-[9px] text-[#64748B] block font-mono uppercase tracking-wider">Horas Periodizadas</span>
                <span className="text-xs font-bold block">
                  Hoje: {horasHoje.toFixed(2)}h • 7d: {horasSemana.toFixed(2)}h • 30d: {horasMes.toFixed(2)}h
                </span>
              </div>
            </div>

            {/* Matéria Frágil (TCU Target) */}
            <div className="p-4 bg-slate-900/40 border border-[#1E293B] rounded flex items-center gap-3.5 text-[#E2E8F0]">
              <div className="p-2.5 bg-rose-500/10 text-rose-400 rounded-full shrink-0">
                <AlertTriangle size={16} />
              </div>
              <div className="font-sans">
                <span className="text-[9px] text-[#64748B] block font-mono uppercase tracking-wider">Ponto Crítico (TCU Target)</span>
                <span className="text-xs font-bold block">
                  {totalQuestoes === 0 
                    ? '📚 Sem dados de acerto' 
                    : (piorMateriaNome === "Nenhuma" || piorMateriaAcerto === 100
                        ? '🌟 100% nas matérias treinadas'
                        : `🔥 ${piorMateriaSigla} (${Math.round(piorMateriaAcerto)}% vs 90-95%)`
                      )
                  }
                </span>
              </div>
            </div>

            {/* Cobertura de Edital & Ciclos */}
            <div className="p-4 bg-slate-900/40 border border-[#1E293B] rounded flex items-center gap-3.5 text-[#E2E8F0]">
              <div className="p-2.5 bg-emerald-500/10 text-emerald-400 rounded-full shrink-0">
                <RotateCcw size={16} />
              </div>
              <div className="flex-1 font-sans">
                <span className="text-[9px] text-[#64748B] block font-mono uppercase tracking-wider">Edital ({pctEdital}%) • Ciclos ({vezesEditalCiclado}x)</span>
                <div className="flex items-center gap-2 mt-0.5">
                  <div className="flex-1 bg-slate-800 rounded-full h-1.5 overflow-hidden">
                    <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${pctEdital}%` }} />
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* GRID BENTO DE CONTEUDO (ROW 2) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            
            {/* COLUNA ESQUERDA: DIAGNOSTICO E ALERTAS (7 COLUNAS) */}
            <div className="lg:col-span-7 space-y-6">
              
              {/* Box 1: Diagnóstico Geral */}
              {secoes.geral && (
                <div className="bg-[#0F172A] border border-[#1E293B] rounded p-5 space-y-4">
                  <div className="flex items-center gap-2 border-b border-[#1E293B]/80 pb-3">
                    <Award size={16} className="text-[#C5A059]" />
                    <h3 className="text-xs font-mono font-bold text-white tracking-widest uppercase">Diagnóstico Geral do Coach</h3>
                  </div>
                  <div className="prose prose-invert max-w-none text-[#E2E8F0] leading-relaxed font-sans space-y-1">
                    {renderMarkdown(secoes.geral)}
                  </div>
                </div>
              )}

              {/* Box 2: Alertas de Fraqueza */}
              {secoes.alerta && (
                <div className="bg-gradient-to-br from-slate-950 via-[#0F172A] to-rose-950/15 border border-rose-500/20 rounded p-5 space-y-4">
                  <div className="flex items-center gap-2 border-b border-rose-950/30 pb-3 text-rose-400">
                    <ShieldAlert size={16} />
                    <h3 className="text-xs font-mono font-bold tracking-widest uppercase">Zonas de Vulnerabilidade por Disciplina</h3>
                  </div>
                  <div className="prose prose-invert max-w-none text-rose-100 leading-relaxed font-sans space-y-1">
                    {renderMarkdown(secoes.alerta)}
                  </div>
                </div>
              )}

            </div>

            {/* COLUNA DIREITA: RECOMENDAÇÕES E CHECKLIST INTERATIVO (5 COLUNAS) */}
            <div className="lg:col-span-5 space-y-6">
              
              {/* Box 1: Checklist de Próximos Passos */}
              {secoes.passos.length > 0 && (
                <div className="bg-[#0F172A] border border-[#C5A059]/20 rounded p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-[#1E293B]/80 pb-3">
                    <div className="flex items-center gap-2">
                      <Sparkles size={16} className="text-[#C5A059]" />
                      <h3 className="text-xs font-mono font-bold text-white tracking-widest uppercase">Plano Próximo Passo</h3>
                    </div>
                    <span className="text-[9px] font-mono bg-[#C5A059]/10 text-[#C5A059] border border-[#C5A059]/20 px-2 py-0.5 rounded uppercase">
                      Roadmap
                    </span>
                  </div>

                  <p className="text-[11px] text-[#64748B] leading-normal font-sans">
                    Execute estas tarefas hoje mesmo para implementar as recomendações do Coach:
                  </p>

                  <div className="space-y-2.5 pt-1">
                    {secoes.passos.map((passo, pIdx) => {
                      const isCompleted = checklistStatus[pIdx] || false;
                      return (
                        <div 
                          key={pIdx} 
                          onClick={() => toggleChecklist(pIdx)}
                          className={`flex items-start gap-3 p-3 rounded border cursor-pointer transition-all ${
                            isCompleted 
                              ? 'bg-emerald-950/10 border-emerald-500/20 text-emerald-400/80 line-through' 
                              : 'bg-[#0C0E12] border-[#1E293B] text-white hover:border-[#C5A059]/30'
                          }`}
                        >
                          <input 
                            type="checkbox" 
                            checked={isCompleted}
                            readOnly
                            className="mt-0.5 rounded border-[#1E293B] text-[#C5A059] focus:ring-0 cursor-pointer"
                          />
                          <span className="text-xs font-sans font-medium leading-relaxed">
                            {passo}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Box 2: Recomendações Críticas do Ciclo */}
              {secoes.recomendacoes && (
                <div className="bg-[#0F172A] border border-[#1E293B] rounded p-5 space-y-4">
                  <div className="flex items-center gap-2 border-b border-[#1E293B]/80 pb-3">
                    <BarChart2 size={16} className="text-[#C5A059]" />
                    <h3 className="text-xs font-mono font-bold text-white tracking-widest uppercase">Recomendações do Ciclo</h3>
                  </div>
                  <div className="prose prose-invert max-w-none text-[#94A3B8] leading-relaxed font-sans space-y-1">
                    {renderMarkdown(secoes.recomendacoes)}
                  </div>
                </div>
              )}

            </div>

          </div>

          {/* BOTAO PARA RECALCULAR NO FOOTER */}
          <div className="flex flex-col sm:flex-row justify-between items-center bg-[#0F172A] border border-[#1E293B] p-4 rounded gap-4">
            <span className="text-[10px] text-[#64748B] font-mono leading-normal text-center sm:text-left">
              💡 Este laudo foi gerado interpretando o conteúdo real de AFO, Direito Constitucional, Administrativo, TI e Controle Externo.
            </span>
            <button
              onClick={triggerDiagnostic}
              className="w-full sm:w-auto text-[11px] font-bold text-black bg-[#C5A059] hover:bg-[#C5A059]/90 px-5 py-2.5 rounded transition-all font-sans cursor-pointer flex items-center justify-center gap-1.5 shrink-0 min-h-[44px]"
            >
              <RefreshCcw size={13} /> Recalcular Laudo
            </button>
          </div>

        </div>
      )}

      {/* CASO NÃO TENHA DIAGNÓSTICO E NÃO ESTEJA CARREGANDO */}
      {!loading && !diagnostico && (
        <div className="bg-[#0F172A] border border-[#1E293B] rounded p-8 text-center text-[#64748B] space-y-3" id="ai-placeholder-box">
          <Sparkles size={32} className="mx-auto text-[#1E293B] animate-pulse" />
          <h4 className="font-semibold text-white font-display">Laudo Técnico de Auditoria de Estudos</h4>
          <p className="text-xs text-[#94A3B8] max-w-sm mx-auto font-sans leading-normal">
            Você ainda não solicitou sua auditoria de estudos de IA nesta sessão. Clique no botão de solicitação acima para avaliar o seu aproveitamento do Estratégia!
          </p>
        </div>
      )}

    </div>
  );
}
