import React, { useState, useEffect } from 'react';
import { Sparkles, RefreshCcw, AlertTriangle, Send, Copy, Trash2, PenTool, FileText, CheckCircle, HelpCircle, Award, BookOpen, Check, Printer, ChevronLeft, ChevronRight, Cloud, CloudOff, X } from 'lucide-react';
import { Materia, RedacaoCorrigida } from '../types';
import { MATERIAS_PADRAO } from '../data';
import { obterHistoricoRedacoes, adicionarRedacaoAoHistorico, removerRedacaoDoHistorico, obterRedacoesPendentes, obterValoresNota } from '../utils/redacaoService';
import { registrarConsumoTokens } from '../utils/geminiTokenTracker';
import { MODELOS_GEMINI_FALLBACK } from '../utils/iaPromptUtils';

interface CorrecaoEstruturada {
  dados: string;
  notaGlobal: string;
  estrutura: string;
  conteudo: string;
  coesao: string;
  normaCulta: string;
  notaBanca: string;
  quadroResumo: string;
  reescritas: string;
  planoEstudo: string;
  textoComentado: string;
  brainstormParagrafos: string;
  rawText: string;
}

interface CorrecaoRedacaoProps {
  materias?: Materia[];
}

export default function CorrecaoRedacao({ materias = [] }: CorrecaoRedacaoProps) {
  const listaMaterias = materias && materias.length > 0 ? materias : MATERIAS_PADRAO;
  const [concurso, setConcurso] = useState('');
  const [banca, setBanca] = useState('');
  const [tipo, setTipo] = useState('');
  const [tema, setTema] = useState('');
  const [texto, setTexto] = useState('');
  const [materiaId, setMateriaId] = useState<string>('controle_externo');
  const [tempoGastoMinutos, setTempoGastoMinutos] = useState<number>(60);
  const [loading, setLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Estado para armazenar o destaque da redação atualmente selecionado (clicado/focado)
  const [destaqueSelecionado, setDestaqueSelecionado] = useState<{
    type: string;
    tooltip: string;
    innerText: string;
  } | null>(null);
  
  // Chave de API do Gemini (armazenada localmente)
  const [apiKey, setApiKey] = useState('');
  const [hasApiKey, setHasApiKey] = useState(false);
  const [showKeyInput, setShowKeyInput] = useState(false);

  // Resultado da correção recente
  const [correcaoRaw, setCorrecaoRaw] = useState<string | null>(() => {
    return localStorage.getItem('superestrategico_redacao_recente') || null;
  });

  // Histórico de redações corrigidas
  const [redacoesHistorico, setRedacoesHistorico] = useState<RedacaoCorrigida[]>([]);
  const [redacaoSelecionadaId, setRedacaoSelecionadaId] = useState<string | null>(null);

  // Filtros, pesquisa e ordenação para o histórico
  const [searchTerm, setSearchTerm] = useState('');
  const [filtroBanca, setFiltroBanca] = useState('todas');
  const [ordemHistorico, setOrdemHistorico] = useState('recentes');
  const [paginaHistorico, setPaginaHistorico] = useState(1);

  // Aba ativa dentro da visualização da correção
  const [abaResultadoAtiva, setAbaResultadoAtiva] = useState<'nota' | 'comentada' | 'texto-original' | 'estrutura' | 'gramatica' | 'reescrita' | 'plano' | 'completo' | 'brainstorm'>('nota');

  // Carrega as configurações e o histórico salvas no localStorage/Supabase
  useEffect(() => {
    async function carregarHistorico() {
      const historico = await obterHistoricoRedacoes();
      setRedacoesHistorico(historico);
    }
    carregarHistorico();

    const savedKey = localStorage.getItem('superestrategico_user_gemini_api_key');
    if (savedKey && savedKey.trim() !== '') {
      setApiKey(savedKey);
      setHasApiKey(true);
    } else {
      setHasApiKey(false);
    }

    const savedForm = localStorage.getItem('superestrategico_redacao_form');
    if (savedForm) {
      try {
        const parsed = JSON.parse(savedForm);
        setConcurso(parsed.concurso || '');
        setBanca(parsed.banca || '');
        setTipo(parsed.tipo || '');
        setTema(parsed.tema || '');
        setTexto(parsed.texto || '');
        if (parsed.materiaId) setMateriaId(parsed.materiaId);
        if (parsed.tempoGastoMinutos) setTempoGastoMinutos(Number(parsed.tempoGastoMinutos) || 60);
      } catch (e) {
        console.error(e);
      }
    }
  }, []);

  // Salva os campos do formulário para evitar perda de dados
  const salvarFormularioLocal = (
    newConcurso: string,
    newBanca: string,
    newTipo: string,
    newTema: string,
    newTexto: string,
    newMateriaId: string = materiaId,
    newTempoGasto: number = tempoGastoMinutos
  ) => {
    localStorage.setItem(
      'superestrategico_redacao_form',
      JSON.stringify({
        concurso: newConcurso,
        banca: newBanca,
        tipo: newTipo,
        tema: newTema,
        texto: newTexto,
        materiaId: newMateriaId,
        tempoGastoMinutos: newTempoGasto
      })
    );
  };

  const handleSalvarApiKey = () => {
    if (!apiKey.trim()) return;
    localStorage.setItem('superestrategico_user_gemini_api_key', apiKey.trim());
    window.dispatchEvent(new Event('superestrategico_config_updated'));
    setHasApiKey(true);
    setShowKeyInput(false);
  };

  const handleRemoverApiKey = () => {
    localStorage.removeItem('superestrategico_user_gemini_api_key');
    window.dispatchEvent(new Event('superestrategico_config_updated'));
    setApiKey('');
    setHasApiKey(false);
  };

  const handleLimparCampos = () => {
    setConcurso('');
    setBanca('');
    setTipo('');
    setTema('');
    setTexto('');
    localStorage.removeItem('superestrategico_redacao_form');
  };

  const wordCount = texto.trim() === '' ? 0 : texto.trim().split(/\s+/).length;
  const charCount = texto.length;

  // PARSER DE SEÇÕES DA CORREÇÃO
  const parseCorrecao = (text: string | null): CorrecaoEstruturada | null => {
    if (!text) return null;

    const obterSubtexto = (tagInicio: string, tagFim: string) => {
      const idxInicio = text.indexOf(tagInicio);
      if (idxInicio === -1) return '';
      const start = idxInicio + tagInicio.length;
      
      const idxFim = text.indexOf(tagFim, start);
      if (idxFim === -1) {
        return text.substring(start).trim();
      }
      return text.substring(start, idxFim).trim();
    };

    // Se não tiver pelo menos tags chaves de pontuação e gramática, considera não formatado por tags
    if (text.indexOf('[NORMA_CULTA]') === -1 && text.indexOf('[NOTA_BANCA]') === -1) {
      return null;
    }

    return {
      dados: obterSubtexto('[DADOS_REDACAO]', '[/DADOS_REDACAO]'),
      notaGlobal: obterSubtexto('[NOTA_GLOBAL]', '[/NOTA_GLOBAL]'),
      estrutura: obterSubtexto('[ADEQUACAO_ESTRUTURA]', '[/ADEQUACAO_ESTRUTURA]'),
      conteudo: obterSubtexto('[CONTEUDO_TESE]', '[/CONTEUDO_TESE]'),
      coesao: obterSubtexto('[COESAO_COERENCIA]', '[/COESAO_COERENCIA]'),
      normaCulta: obterSubtexto('[NORMA_CULTA]', '[/NORMA_CULTA]'),
      notaBanca: obterSubtexto('[NOTA_BANCA]', '[/NOTA_BANCA]'),
      quadroResumo: obterSubtexto('[QUADRO_RESUMO]', '[/QUADRO_RESUMO]'),
      reescritas: obterSubtexto('[REESCRITA_ESPECIALISTA]', '[/REESCRITA_ESPECIALISTA]'),
      planoEstudo: obterSubtexto('[PLANO_ESTUDO]', '[/PLANO_ESTUDO]'),
      textoComentado: obterSubtexto('[TEXTO_COMENTADO]', '[/TEXTO_COMENTADO]'),
      brainstormParagrafos: obterSubtexto('[BRAINSTORM_PARAGRAFOS]', '[/BRAINSTORM_PARAGRAFOS]'),
      rawText: text
    };
  };

  const correcaoEstruturada = parseCorrecao(correcaoRaw);
  const valoresNota = correcaoEstruturada ? obterValoresNota(correcaoEstruturada.notaGlobal) : null;

  // Extrai as bancas únicas do histórico de redações
  const bancasDisponiveis = Array.from(
    new Set(redacoesHistorico.map(r => r.banca).filter(Boolean))
  );

  // Filtrar e ordenar o histórico
  const historicoFiltrado = redacoesHistorico
    .filter(item => {
      const matchesSearch = 
        (item.tema || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (item.concurso || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (item.banca || '').toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesBanca = filtroBanca === 'todas' || item.banca === filtroBanca;
      
      return matchesSearch && matchesBanca;
    })
    .sort((a, b) => {
      if (ordemHistorico === 'recentes') {
        return new Date(b.dataCriacao).getTime() - new Date(a.dataCriacao).getTime();
      }
      const notaA = obterValoresNota(a.notaGlobal).pct;
      const notaB = obterValoresNota(b.notaGlobal).pct;
      if (ordemHistorico === 'nota_max') {
        return notaB - notaA;
      }
      if (ordemHistorico === 'nota_min') {
        return notaA - notaB;
      }
      return 0;
    });

  const ITEMS_PER_PAGE = 6;
  const totalPaginas = Math.ceil(historicoFiltrado.length / ITEMS_PER_PAGE);
  const paginaAtualAjustada = Math.min(paginaHistorico, Math.max(1, totalPaginas));
  const startIndex = (paginaAtualAjustada - 1) * ITEMS_PER_PAGE;
  const cardsExibidos = historicoFiltrado.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const triggerCorrecao = async () => {
    const userApiKey = localStorage.getItem('superestrategico_user_gemini_api_key');
    if (!userApiKey) {
      setError('Chave de API do Gemini não configurada. Por favor, insira a chave para continuar.');
      return;
    }

    if (!texto.trim()) {
      setError('Por favor, insira o texto da redação para realizar a correção.');
      return;
    }

    setLoading(true);
    setError(null);
    setDestaqueSelecionado(null);
    setLoadingMessage('Iniciando comunicação com o Gemini...');

    // Salva o estado atual do formulário
    salvarFormularioLocal(concurso, banca, tipo, tema, texto);

    // Mensagens de carregamento para engajar o usuário
    const messages = [
      'Lendo o tema proposto e o texto da redação...',
      'Analisando adequação ao gênero textual e estrutura exigida...',
      'Avaliando progressão textual, coesão e coerência...',
      'Escaneando domínio da norma culta e regras gramaticais...',
      'Calculando nota com base nos critérios específicos da banca...',
      'Construindo quadro resumo de pontos fortes e fracos...',
      'Elaborando trechos reescritos didáticos (versão do especialista)...',
      'Desenhando o plano de estudos personalizado para evolução...'
    ];

    let msgIndex = 0;
    const interval = setInterval(() => {
      if (msgIndex < messages.length - 1) {
        msgIndex++;
        setLoadingMessage(messages[msgIndex]);
      }
    }, 4500);

    const prompt = `Você atua como Examinador Oficial de Banca de Concurso Público (com os critérios técnicos da banca indicada: ${banca || 'Cebraspe / FGV / FCC'}) e Auditor Sênior de Controle Externo (AUFC - TCU).
Sua missão não é elogiar superficialmente, mas realizar uma auditoria implacável, cirúrgica, justa e altamente didática no texto do candidato, dissecando cada parágrafo e cada frase para capacitá-lo à nota máxima.

REGRA DE OURO SUPREMA: PRINCÍPIO DA ADSTRIÇÃO ABSOLUTA AO ENUNCIADO E ANTI-ALUCINAÇÃO DE TEMA (MANDATÓRIO)
1. ADSTRIÇÃO TOTAL AO COMANDO: Você está ESTRITAMENTE VINCULADO ao tema, ao caso concreto e aos quesitos expressos fornecidos pelo usuário no campo "Tema / Caso Concreto / Quesitos da banca".
2. PROIBIÇÃO DE ALUCINAÇÃO OU COBRANÇA FORA DO ESCOPO: É expressamente PROIBIDO inventar cobranças, pedir leis, jurisprudências, artigos ou doutrinas que não tenham relação com os temas e quesitos demandados pela questão formulada.
   - Se o enunciado demandar tópicos de Administração Geral (ex: Balanced Scorecard - BSC, Avaliação de Desempenho 360º), avalie EXCLUSIVAMENTE sob a literatura especializada e autores de Administração Geral (Kaplan & Norton, Chiavenato, etc.). NUNCA penalize o candidato por não citar artigos de Direito Constitucional ou Controle Externo onde a questão exigiu Administração Geral.
   - Se o enunciado demandar tópicos de Direito Administrativo / Licitações / LINDB / Controle Externo (ex: Lei 14.133/2021, Decreto-Lei 4.657/1942, Lei Orgânica do TCU - Lei 8.443/1992), avalie esses quesitos com base estrita nesses diplomas legais e jurisprudência correspondente.
   - Em enunciados mistos ou multidisciplinares (ex: Parte 1 sobre Gestão e Parte 2 sobre Licitações), avalie cada quesito rigorosamente dentro de sua respectiva esfera temática e disciplina de regência.
3. RESPEITO ABSOLUTO À DISTRIBUIÇÃO DE PONTOS DO ENUNCIADO:
   - Se o enunciado contiver valores ou pontuações explícitas para cada quesito (exemplo: Quesito a: [8,00 pontos], Quesito b: [8,00 pontos], Quesito c: [7,00 pontos], Quesito d: [5,00 pontos], Estrutura: [2,00 pontos] = Total 30,00 pontos), o seu "Espelho de Prova Oficial Simulado" e a "[NOTA_GLOBAL]" DEVEM OBRIGATORIAMENTE usar exatamente esses valores e essa pontuação máxima total. NUNCA altere arbitrariamente a escala de nota se o comando já a forneceu!
   - Se o enunciado NÃO indicar pontuação explícita, adote o padrão da banca informada (ex: 20,00 ou 30,00 ou 100,00 pontos).

DIRETRIZES TÉCNICAS DE AVALIAÇÃO:
1. Estilo de Redação Oficial e Técnica: Objetividade, impessoalidade (3ª pessoa), concisão, clareza e densidade informacional. Penalize introduções genéricas ("enrolação"), adjetivação subjetiva e períodos excessivamente longos. O primeiro período de cada parágrafo de resposta deve funcionar como Tópico Frasal Direto, respondendo prontamente ao comando do quesito.
2. Critérios da Banca Indicada:
   - Se a banca for CESPE / Cebraspe: Avalie com padrão de resposta por tópicos claros e objetivos. Aplique a fórmula oficial de nota líquida do Cebraspe (NPD = NC - 2 * (NE / TL)).
   - Se a banca for FCC: Avalie segundo os 3 eixos clássicos da FCC (Conteúdo, Estrutura/Coesão e Expressão/Linguagem).
   - Se a banca for FGV: Avalie a precisão cirúrgica de cada conceito e desconte erros gramaticais conforme tabela clássica de penalização da FGV.
3. Estrutura de Peça Técnica (quando expressamente exigida pelo enunciado): Em relatórios, pareceres ou representações de auditoria, audite a Matriz de Achados (Situação Encontrada, Critério, Causa e Efeito) e a Proposta de Encaminhamento conforme a Resolução TCU 315/2020. Se for questão discursiva padrão, NÃO exija matriz de achados.

DADOS DA REDAÇÃO DO ALUNO:
- Concurso pretendido: ${concurso || 'Concurso Público de Nível Superior'}
- Banca de referência: ${banca || 'Cebraspe / FCC / FGV'}
- Tipo / Gênero textual: ${tipo || 'Questão Discursiva'}
- Tema / Caso Concreto / Quesitos da banca:
${tema || 'Não informado explicitamente (analisar e extrair estritamente a partir do texto do candidato)'}
- Texto integral do candidato:
${texto}

ESTRUTURA DE RESPOSTA OBRIGATÓRIA:
Você deve obrigatoriamente estruturar sua resposta utilizando os delimitadores de tags listados abaixo, sem suprimir nenhuma delas:

[DADOS_REDACAO]
* **Concurso:** ${concurso || 'Nível Superior'}
* **Banca de Referência:** ${banca || 'Cebraspe / FGV / FCC'}
* **Gênero Textual:** ${tipo || 'Questão Discursiva / Dissertação'}
* **Tema Avaliado:** ${tema || 'Deduzido do texto do candidato'}
[/DADOS_REDACAO]

[NOTA_GLOBAL]
[Substitua pela nota final calculada no formato: X / Y. Exemplo: 26.50 / 30.00 ou 17.50 / 20.00 ou 82 / 100. IMPORTANTE: Use obrigatoriamente a pontuação máxima informada no enunciado se houver]
[/NOTA_GLOBAL]

[TEXTO_COMENTADO]
Escreva o texto integral do aluno na íntegra, letra por letra, sem NENHUMA alteração, omissão, resumo, simplificação, paráfrase ou corte. É CRÍTICO que o texto dentro de '[TEXTO_COMENTADO]' seja exatamente idêntico ao original digitado pelo aluno, apenas com a inserção das tags de destaque.
Marque as frases utilizando a tag HTML customizada '<highlight type="tipo" tooltip="sua explicação aqui">trecho original</highlight>'. A ideia é criar um mapeamento visual completo de modo que o texto inteiro apareça destacado em cores.

Onde o atributo 'type' deve ser exatamente um dos seguintes:
- 'introducao': para as frases de abertura, contextualização inicial ou apresentação do caso.
- 'argumento1': para as frases que respondem ao primeiro quesito técnico do enunciado.
- 'argumento2': para as frases que respondem ao segundo quesito técnico do enunciado.
- 'argumento3': para as frases que respondem ao terceiro quesito técnico do enunciado.
- 'argumento4': para as frases que respondem ao quarto quesito técnico do enunciado.
- 'coesao': para elementos de ligação, conectivos técnicos e operadores argumentativos.
- 'erro': para desvios de gramática, pontuação, crase, concordância, inadequação vocabular ou imprecisão técnica.
- 'conclusao': para conclusão, propostas de encaminhamento e considerações finais.

O atributo 'tooltip' deve conter uma explicação didática profunda, detalhada e cirúrgica (com no mínimo 15 e no máximo 45 palavras) sobre a conformidade técnica daquele trecho em relação ao quesito demandado no enunciado, ou o apontamento do desvio identificado.
ATENÇÃO CRÍTICA: NUNCA aninhe tags '<highlight>'. Uma tag '<highlight>' nunca deve conter outra tag '<highlight>' dentro dela. Se houver sobreposição, divida em tags sequenciais adjacentes.
[/TEXTO_COMENTADO]

[ADEQUACAO_ESTRUTURA]
- **Auditoria de Gênero Textual e Macroestrutura:** Verifique se o texto atende ao padrão da banca informada (${banca || 'Cebraspe / FCC / FGV'}), com resposta direta e progressiva a cada quesito formulado no enunciado.
- **Divisão Parágrafo a Parágrafo:** Avalie se cada quesito do comando recebeu um parágrafo dedicado e equilibrado.
- **Pontos Fortes e Pontos a Aprimorar:** Liste com bullet points claros os acertos macroestruturais e o que precisa ser ajustado.
[/ADEQUACAO_ESTRUTURA]

[CONTEUDO_TESE]
- **Auditoria do Conteúdo Técnico quesito por quesito:** Avalie a exatidão teórica de cada resposta dada pelo candidato em relação ao que foi EXPLICITAMENTE solicitado no enunciado.
- **Aderência aos Padrões Doutrinários e Normativos Pertinentes:** Verifique se foram citados os fundamentos doutrinários e normativos cabíveis de acordo com cada disciplina abordada na questão.
- **Densidade Informacional e Objetividade:** Avalie se o candidato respondeu com termos técnicos precisos ou se usou enrolação/chavões vazios.
[/CONTEUDO_TESE]

[COESAO_COERENCIA]
- **Articulação Textual e Encadeamento Lógico:** Analise a progressão de ideias entre períodos e parágrafos.
- **Operadores Argumentativos de Alto Nível:** Avalie se o candidato usou conectivos precisos de causa, consequência, conclusão e ressalva em vez de repetições banais.
[/COESAO_COERENCIA]

[NORMA_CULTA]
- **Relatório Cirúrgico de Desvios Gramaticais:** Liste de forma numerada todos os erros (ortografia, crase, concordância, regência, paralelismo sintático, pontuação) com a regra gramatical correspondente e a correção recomendada.
- **Tabela de Glossário de Upgrade Terminológico (De -> Para):**
Monte uma tabela Markdown confrontando os termos leigos ou imprecisos usados pelo candidato com a terminologia técnica padrão exigida pela literatura/banca examinadora:
| Termo Usado pelo Candidato | Upgrade Técnico Especialista | Fundamentação Teórica / Normativa |
| :--- | :--- | :--- |
[/NORMA_CULTA]

[NOTA_BANCA]
### 1. Espelho de Prova Oficial Simulado (Gabarito da Banca)
Monte a tabela do Padrão de Resposta Esperado cobrindo ESTRITAMENTE os quesitos formulados no comando da questão. Se o usuário forneceu a pontuação de cada quesito, replique-a fielmente:
| Quesito Avaliado | Padrão de Resposta Esperado (Palavras-Chave e Fundamentos Exigidos) | Valor Máx | Nota Obtida |
| :--- | :--- | :--- | :--- |

### 2. Cálculo da Nota Final Líquida
Apresente a memória de cálculo:
- **Total de Linhas Efetivas (TL):** [Número de linhas do texto]
- **Número de Erros Gramaticais (NE):** [Contagem de erros]
- **Cálculo da Nota Líquida:** Aplique o critério oficial da banca informada (${banca || 'Cebraspe / FCC / FGV'}), detalhando os pontos obtidos em conteúdo e os descontos por desvios formais.
[/NOTA_BANCA]

[QUADRO_RESUMO]
Monte exatamente a seguinte tabela em formato Markdown:
| Pontos Fortes | Pontos Fracos | Evolução Potencial (Aplicando as Correções) |
| :--- | :--- | :--- |
[/QUADRO_RESUMO]

[REESCRITA_ESPECIALISTA]
### 1. Bisturi Microestrutural (Frase por Frase / Período por Período)
Selecione os principais períodos do texto e apresente o diagnóstico triplo:
- **Frase Original:** [Citação exata do período escrito pelo candidato]
- **Auditoria Gramatical e Estilística:** [Apontamentos de pontuação, coesão, clareza e concisão]
- **Auditoria Técnica:** [Precisão conceitual da resposta ao quesito do comando]
- **Reescrita Dupla:**
  * *Versão Corrigida (Enxuta):* [Mantendo a estrutura do candidato, sem erros]
  * *Versão Gabarito Especialista (Nota Máxima):* [Com alta densidade informacional e terminologia técnica impecável]

### 2. Texto Paradigma Nota 10 (Gabarito Modelo Integral)
Reescreva a redação completa do candidato em padrão irretocável de prova discursiva da banca (${banca || 'Cebraspe / FCC / FGV'}), respondendo cirurgicamente a todos os quesitos propostos no enunciado.
[/REESCRITA_ESPECIALISTA]

[BRAINSTORM_PARAGRAFOS]
Realize uma dissecação macroestrutural parágrafo por parágrafo:
1. Numere cada parágrafo do texto do candidato.
2. Para cada parágrafo, audite:
   - **Tópico Frasal Direto:** O primeiro período respondeu diretamente ao quesito correspondente do comando?
   - **Raciocínio Interno e Fundamentação:** Como as premissas se sustentam teoricamente.
   - **Economia de Linhas e Densidade:** O parágrafo gastou linhas preciosas com obviedades ou foi 100% focado no espelho de correção?
[/BRAINSTORM_PARAGRAFOS]

[PLANO_ESTUDO]
- **3 Metas Táticas Imediatas para o Próximo Treino:**
  1. *Meta Gramatical / Coesão:* [Foco na principal falha linguística detectada]
  2. *Meta de Concisão e Estrutura:* [Técnica para enxugar palavras e posicionar tópicos frasais]
  3. *Meta de Teoria / Conteúdo:* [Tópico temático essencial do enunciado para revisar antes da prova]
- **Materiais e Normativos Recomendados:** [Leis, autores, manuais ou jurisprudências pertinentes aos quesitos avaliados]
[/PLANO_ESTUDO]

TOM E ABORDAGEM: Rigoroso, pericial, fidedigno ao enunciado e pedagógico. Nunca alucine quesitos inexistentes. Avalie com extrema justiça técnica baseada estritamente no comando da prova.`;

    try {
      const safetySettings = [
        {
          category: 'HARM_CATEGORY_HARASSMENT',
          threshold: 'BLOCK_NONE'
        },
        {
          category: 'HARM_CATEGORY_HATE_SPEECH',
          threshold: 'BLOCK_NONE'
        },
        {
          category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
          threshold: 'BLOCK_NONE'
        },
        {
          category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
          threshold: 'BLOCK_NONE'
        }
      ];

      const modelsToTry = [...MODELOS_GEMINI_FALLBACK];
      let response: Response | null = null;
      let data: any = {};
      let lastError = '';
      let usedModel = '';

      for (const currentModel of modelsToTry) {
        try {
          usedModel = currentModel;
          setLoadingMessage(`Enviando redação para correção (${currentModel})...`);
          
          response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${currentModel}:generateContent?key=${userApiKey}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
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
            
            // Erros de autenticação de chave (400, 403, etc.) indicam que tentar outros modelos não ajudará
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
      const resultText = candidate?.content?.parts?.[0]?.text;
      
      if (resultText) {
        setCorrecaoRaw(resultText);
        localStorage.setItem('superestrategico_redacao_recente', resultText);
        setAbaResultadoAtiva('nota');

        // Registrar consumo de tokens do Gemini
        if (data?.usageMetadata) {
          registrarConsumoTokens({
            feature: 'redacao',
            featureName: 'Correção de Redação',
            model: usedModel || MODELOS_GEMINI_FALLBACK[0],
            promptTokens: data.usageMetadata.promptTokenCount,
            candidatesTokens: data.usageMetadata.candidatesTokenCount,
            totalTokens: data.usageMetadata.totalTokenCount
          });
        }

        // Adiciona ao histórico de redações
        const parsed = parseCorrecao(resultText);
        const notaStr = parsed ? parsed.notaGlobal : '';
        const novaRedacao = {
          id: Date.now().toString(),
          concurso: concurso || 'TCU - Auditor Federal de Controle Externo',
          banca: banca || 'FGV',
          tipo: tipo || 'Peça Técnica / Relatório',
          tema: tema || 'Tema Geral',
          texto: texto,
          notaGlobal: notaStr || 'Sem nota',
          correcaoRaw: resultText,
          materiaId: materiaId || 'controle_externo',
          tempoGastoMinutos: Number(tempoGastoMinutos) || 60
        };
        adicionarRedacaoAoHistorico(novaRedacao).then((salva) => {
          setRedacoesHistorico(prev => [salva, ...prev.filter(x => x.id !== salva.id)]);
          setRedacaoSelecionadaId(salva.id);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('superestrategico_redacoes_updated'));
            window.dispatchEvent(new CustomEvent('superestrategico_live_push', { detail: { scope: 'full', isExplicitUserAction: true } }));
          }
        });
      } else {
        if (candidate) {
          const reason = candidate.finishReason;
          if (reason === 'SAFETY') {
            throw new Error('A resposta foi bloqueada pelos filtros de segurança da API do Gemini (Motivo: Conteúdo Sensível/Segurança). Tente reformular trechos da redação.');
          } else if (reason === 'RECITATION') {
            throw new Error('A resposta foi interrompida devido a políticas de citação de conteúdo (Motivo: RECITATION).');
          } else if (reason && reason !== 'STOP') {
            throw new Error(`Geração interrompida prematuramente pela API (Motivo de término: ${reason}).`);
          }
        }
        throw new Error('Retorno do Gemini vazio. Verifique se o texto enviado é válido.');
      }
    } catch (e: any) {
      console.error(e);
      setError(`Falha ao obter correção da IA: ${e.message || 'Erro de rede'}`);
    } finally {
      clearInterval(interval);
      setLoading(false);
    }
  };

  const handleCopiarCorrecao = () => {
    if (!correcaoRaw) return;
    navigator.clipboard.writeText(correcaoRaw);
    alert('Relatório completo em Markdown copiado!');
  };

  const handleSelecionarRedacao = (redacao: RedacaoCorrigida) => {
    setRedacaoSelecionadaId(redacao.id);
    setCorrecaoRaw(redacao.correcaoRaw);
    setConcurso(redacao.concurso);
    setBanca(redacao.banca);
    setTipo(redacao.tipo);
    setTema(redacao.tema);
    setTexto(redacao.texto);
    setAbaResultadoAtiva('nota');
    setDestaqueSelecionado(null);
  };

  const handleNovaCorrecao = () => {
    setRedacaoSelecionadaId(null);
    setCorrecaoRaw(null);
    setConcurso('');
    setBanca('');
    setTipo('');
    setTema('');
    setTexto('');
    setDestaqueSelecionado(null);
    localStorage.removeItem('superestrategico_redacao_recente');
  };

  const handleDeletarHistorico = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('Deseja realmente apagar esta correção do seu histórico?')) {
      await removerRedacaoDoHistorico(id);
      setRedacoesHistorico(prev => prev.filter(x => x.id !== id));
      if (redacaoSelecionadaId === id) {
        setRedacaoSelecionadaId(null);
        setCorrecaoRaw(null);
        localStorage.removeItem('superestrategico_redacao_recente');
      }
    }
  };

  const handleDeletarCorrecao = () => {
    if (redacaoSelecionadaId) {
      if (confirm('Deseja realmente apagar esta correção salva?')) {
        removerRedacaoDoHistorico(redacaoSelecionadaId).then(() => {
          setRedacoesHistorico(prev => prev.filter(x => x.id !== redacaoSelecionadaId));
          setRedacaoSelecionadaId(null);
          setCorrecaoRaw(null);
          setDestaqueSelecionado(null);
          localStorage.removeItem('superestrategico_redacao_recente');
        });
      }
    } else {
      if (confirm('Deseja realmente apagar esta correção recente?')) {
        setCorrecaoRaw(null);
        setDestaqueSelecionado(null);
        localStorage.removeItem('superestrategico_redacao_recente');
      }
    }
  };

  // PARSER E RENDERIZADOR DE TEXTO COMENTADO COM MARCA TEXTO E TOOLTIPS
  const renderTextoComentado = (comentadoText: string) => {
    if (!comentadoText) return <p className="text-xs text-[#64748B]">Nenhuma marcação gerada pelo mentor de IA.</p>;

    // Normalizar quebras de linha para garantir consistência
    const normalizedText = comentadoText.replace(/\r\n/g, '\n');
    
    // Divide o texto em blocos de parágrafos preservando quebras de linha duplas ou parágrafos reais
    // Se o texto não contiver \n\n mas contiver \n simples com frases longas, normaliza
    const rawParagraphs = normalizedText.split(/\n\s*\n/).filter(p => p.trim().length > 0);
    const paragraphs = rawParagraphs.length > 0 ? rawParagraphs : [normalizedText];

    const regex = /(<highlight\b[^>]*>[\s\S]*?<\/highlight>)/gi;

    return (
      <div className="bg-[#0C0E12] border border-[#1E293B] rounded p-6 sm:p-8 text-[#E2E8F0] font-sans relative shadow-inner">
        {paragraphs.map((paragraph, pIdx) => {
          const parts = paragraph.split(regex);

          return (
            <p 
              key={pIdx} 
              className="text-xs sm:text-[13px] leading-relaxed sm:leading-loose text-justify hyphens-auto mb-6 last:mb-0 indent-6 tracking-normal select-text"
            >
              {parts.map((part, idx) => {
                if (part.toLowerCase().startsWith('<highlight')) {
                  const typeMatch = part.match(/type=["']([^"']+)["']/i);
                  const tooltipMatch = part.match(/tooltip=["']([^"']+)["']/i);
                  const contentMatch = part.match(/>([\s\S]*?)<\/highlight>/i);

                  const type = typeMatch ? typeMatch[1] : '';
                  const tooltip = tooltipMatch ? tooltipMatch[1] : '';
                  const innerText = contentMatch ? contentMatch[1] : '';

                  let bgClass = 'bg-[#1E293B] text-white';
                  let labelText = 'Destaque';
                  let labelColor = 'text-[#C5A059]';
                  let borderClass = 'border-b border-gray-500';

                  if (type === 'introducao') {
                    bgClass = 'bg-amber-500/15 hover:bg-amber-500/30 text-amber-200';
                    labelText = '📌 Introdução & Tese';
                    labelColor = 'text-amber-400';
                    borderClass = 'border-b-2 border-amber-500/60';
                  } else if (type === 'argumento' || type.startsWith('argumento')) {
                    const numMatch = type.match(/\d+/);
                    const argNum = numMatch ? numMatch[0] : '1';
                    labelText = `💡 Argumento ${argNum}`;
                    borderClass = 'border-b-2';
                    
                    if (argNum === '2') {
                      bgClass = 'bg-orange-500/15 hover:bg-orange-500/30 text-orange-200';
                      labelColor = 'text-orange-400';
                      borderClass += ' border-orange-500/60';
                    } else if (argNum === '3') {
                      bgClass = 'bg-fuchsia-500/15 hover:bg-fuchsia-500/30 text-fuchsia-200';
                      labelColor = 'text-fuchsia-400';
                      borderClass += ' border-fuchsia-500/60';
                    } else if (argNum === '4') {
                      bgClass = 'bg-cyan-500/15 hover:bg-cyan-500/30 text-cyan-200';
                      labelColor = 'text-cyan-400';
                      borderClass += ' border-cyan-500/60';
                    } else {
                      // Default ou Argumento 1
                      bgClass = 'bg-sky-500/15 hover:bg-sky-500/30 text-sky-200';
                      labelColor = 'text-sky-400';
                      borderClass += ' border-sky-500/60';
                    }
                  } else if (type === 'coesao') {
                    bgClass = 'bg-indigo-500/15 hover:bg-indigo-500/30 text-indigo-200';
                    labelText = '🔗 Coesão & Coerência';
                    labelColor = 'text-indigo-400';
                    borderClass = 'border-b-2 border-indigo-500/60';
                  } else if (type === 'erro') {
                    bgClass = 'bg-rose-500/20 hover:bg-rose-500/35 text-rose-300';
                    labelText = '⚠️ Desvio Gramatical';
                    labelColor = 'text-rose-400';
                    borderClass = 'border-b-2 border-rose-500';
                  } else if (type === 'conclusao') {
                    bgClass = 'bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-200';
                    labelText = '✅ Proposta / Conclusão';
                    labelColor = 'text-emerald-400';
                    borderClass = 'border-b-2 border-emerald-500/60';
                  }

                  const isSelected = destaqueSelecionado && destaqueSelecionado.innerText === innerText && destaqueSelecionado.type === type;

                  return (
                    <span 
                      key={idx} 
                      className={`relative group cursor-pointer inline px-1 py-0.5 rounded-sm transition-colors duration-150 touch-manipulation ${bgClass} ${borderClass} ${isSelected ? 'shadow-[0_0_0_1px_#C5A059] brightness-125' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDestaqueSelecionado(prev => (prev?.innerText === innerText && prev?.type === type) ? null : { type, tooltip, innerText });
                      }}
                      onMouseEnter={() => setDestaqueSelecionado({ type, tooltip, innerText })}
                    >
                      {innerText}
                      
                      {/* TOOLTIP ABSOLUTO FLUTUANTE BIPARTIDO (PARTE SUPERIOR + FEEDBACK DO MENTOR) */}
                      <span className={`hidden sm:block absolute bottom-full left-1/2 -translate-x-1/2 mb-3 w-80 sm:w-96 max-w-[92vw] p-3.5 bg-[#0F172A] border border-[#1E293B] text-[#E2E8F0] text-[11px] leading-relaxed rounded-lg shadow-2xl transition-all duration-150 z-50 font-sans normal-case select-none ${isSelected ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none group-hover:opacity-100'}`}>
                        {/* PARTE SUPERIOR: Categoria e Badge */}
                        <div className="flex items-center justify-between pb-2 border-b border-[#1E293B]">
                          <span className={`inline-flex items-center gap-1.5 font-bold uppercase tracking-wide text-[10px] px-2 py-0.5 rounded ${labelColor} bg-white/5`}>
                            {labelText}
                          </span>
                          <span className="text-[9px] font-mono text-[#64748B] uppercase tracking-wider">
                            Mentor AUFC
                          </span>
                        </div>

                        {/* PARTE INFERIOR: Trecho Citado + Análise Detalhada */}
                        <div className="pt-2.5 space-y-2 text-left">
                          {/* Trecho citado em itálico com linha dourada */}
                          <div className="bg-[#0C0E12] border-l-2 border-[#C5A059] px-2.5 py-1.5 rounded-r text-[10px] text-[#E2E8F0] italic font-sans leading-relaxed">
                            "{innerText}"
                          </div>

                          {/* Análise do Mentor */}
                          <div className="text-[11px] text-[#94A3B8] leading-relaxed font-sans">
                            <strong className="text-white font-semibold">Análise do Mentor: </strong>
                            <span className="text-slate-300">{tooltip}</span>
                          </div>
                        </div>

                        {/* Seta do Tooltip */}
                        <span className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#0F172A]" />
                      </span>
                    </span>
                  );
                }

                // Preserva quebras simples dentro de um parágrafo se houver
                return <React.Fragment key={idx}>{part}</React.Fragment>;
              })}
            </p>
          );
        })}

        {/* MOB-UI-01: GAVETA FLUTUANTE INFERIOR MOBILE PARA FEEDBACK IMEDIATO DO MENTOR */}
        {destaqueSelecionado && (
          <div 
            className="sm:hidden fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] inset-x-3 z-50 bg-[#0F172A]/95 backdrop-blur-md border border-[#C5A059] p-3.5 rounded-xl shadow-2xl animate-fade-in text-left select-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#1E293B]">
              <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wide text-[10px] px-2 py-0.5 rounded text-[#C5A059] bg-[#C5A059]/10 border border-[#C5A059]/30">
                {destaqueSelecionado.type === 'introducao' ? '📌 Introdução & Tese' :
                 destaqueSelecionado.type === 'argumento1' || destaqueSelecionado.type === 'argumento' ? '💡 Argumento 1' :
                 destaqueSelecionado.type === 'argumento2' ? '💡 Argumento 2' :
                 destaqueSelecionado.type === 'argumento3' ? '💡 Argumento 3' :
                 destaqueSelecionado.type === 'argumento4' ? '💡 Argumento 4' :
                 destaqueSelecionado.type === 'coesao' ? '🔗 Coesão & Coerência' :
                 destaqueSelecionado.type === 'erro' ? '⚠️ Desvio Gramatical' :
                 destaqueSelecionado.type === 'conclusao' ? '✅ Proposta / Conclusão' :
                 'Destaque do Mentor'}
              </span>
              <button
                type="button"
                onClick={() => setDestaqueSelecionado(null)}
                className="p-1 rounded-md text-slate-400 hover:text-white bg-[#1E293B] cursor-pointer"
                title="Fechar feedback"
              >
                <X size={14} />
              </button>
            </div>
            <div className="pt-2 space-y-1.5">
              <div className="bg-[#0C0E12] border-l-2 border-[#C5A059] px-2.5 py-1 rounded-r text-[11px] text-[#E2E8F0] italic font-sans truncate">
                "{destaqueSelecionado.innerText}"
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed font-sans max-h-28 overflow-y-auto pr-1">
                <strong className="text-white font-semibold">Análise: </strong>
                {destaqueSelecionado.tooltip}
              </p>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderTextoImpressao = (comentadoText: string) => {
    if (!comentadoText) return null;

    const regex = /(<highlight\b[^>]*>[\s\S]*?<\/highlight>)/gi;
    const parts = comentadoText.split(regex);
    const comentarios: { type: string; tooltip: string; text: string }[] = [];
    let contador = 0;

    const textElement = (
      <div className="border-2 border-slate-400 rounded bg-white mb-6 relative overflow-hidden shadow-sm">
        {/* Cabeçalho da Folha Oficial de Concurso */}
        <div className="border-b-2 border-slate-400 p-4 bg-slate-50 grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4 text-[10px] font-sans uppercase tracking-wider text-slate-700">
          <div className="sm:col-span-2 border-b sm:border-b-0 sm:border-r border-slate-300 pb-2 sm:pb-0 sm:pr-4">
            <div className="text-[8px] text-slate-500 font-bold mb-1">PROVA DISCURSIVA — FOLHA DE TEXTO DEFINITIVO</div>
            <div className="font-mono text-xs font-bold text-slate-900 truncate">
              CANDIDATO: <span className="font-sans font-normal text-slate-600">Jotape Lessa (Simulado)</span>
            </div>
          </div>
          <div className="sm:pl-2 flex flex-col justify-between">
            <div>
              <div className="text-[8px] text-slate-500 font-bold mb-1">INSCRIÇÃO DO CANDIDATO</div>
              <div className="font-mono text-xs font-bold text-slate-900">#948.192-TCU</div>
            </div>
          </div>
        </div>

        {/* Barra de Informações do Caderno */}
        <div className="border-b border-slate-300 px-4 py-2 bg-slate-100/50 flex justify-between items-center text-[9px] font-mono text-slate-600">
          <span className="font-bold">CADERNO DE RESPOSTA OFICIAL</span>
          <span>VALOR MÁXIMO: {valoresNota ? valoresNota.maxima : '100'} PONTOS</span>
          <span className="font-bold">{wordCount} PALAVRAS</span>
        </div>

        {/* Área de Redação com Linha de Margem */}
        <div className="p-6 text-slate-900 text-xs leading-relaxed font-sans whitespace-pre-wrap relative bg-white min-h-[350px]">
          {/* Linha vertical rosa simulando a margem da folha de redação oficial */}
          <div className="absolute left-6 top-0 bottom-0 w-[1.5px] bg-rose-300/40 pointer-events-none select-none" />
          
          <div className="pl-6 select-text text-justify">
            {parts.map((part, idx) => {
              if (part.toLowerCase().startsWith('<highlight')) {
                const typeMatch = part.match(/type=["']([^"']+)["']/i);
                const tooltipMatch = part.match(/tooltip=["']([^"']+)["']/i);
                const contentMatch = part.match(/>([\s\S]*?)<\/highlight>/i);

                const type = typeMatch ? typeMatch[1] : '';
                const tooltip = tooltipMatch ? tooltipMatch[1] : '';
                const innerText = contentMatch ? contentMatch[1] : '';

                contador++;
                comentarios.push({ type, tooltip, text: innerText });

                let bgClass = 'bg-slate-50';
                let borderClass = 'border-b border-solid border-slate-300';
                let textNumberColor = 'text-slate-800';

                if (type === 'introducao') {
                  bgClass = 'bg-amber-100/50';
                  borderClass = 'border-b border-solid border-amber-400';
                  textNumberColor = 'text-amber-900';
                } else if (type.startsWith('argumento')) {
                  const num = type.match(/\d+/)?.[0] || '1';
                  borderClass = 'border-b border-solid';
                  if (num === '2') {
                    bgClass = 'bg-orange-100/50';
                    borderClass += ' border-orange-400';
                    textNumberColor = 'text-orange-900';
                  } else if (num === '3') {
                    bgClass = 'bg-fuchsia-100/50';
                    borderClass += ' border-fuchsia-400';
                    textNumberColor = 'text-fuchsia-900';
                  } else if (num === '4') {
                    bgClass = 'bg-cyan-100/50';
                    borderClass += ' border-cyan-400';
                    textNumberColor = 'text-cyan-900';
                  } else {
                    bgClass = 'bg-sky-100/50';
                    borderClass += ' border-sky-400';
                    textNumberColor = 'text-sky-900';
                  }
                } else if (type === 'coesao') {
                  bgClass = 'bg-indigo-100/50';
                  borderClass = 'border-b border-solid border-indigo-400';
                  textNumberColor = 'text-indigo-900';
                } else if (type === 'erro') {
                  bgClass = 'bg-rose-100/50';
                  borderClass = 'border-b border-solid border-rose-400 font-semibold';
                  textNumberColor = 'text-rose-900';
                } else if (type === 'conclusao') {
                  bgClass = 'bg-emerald-100/50';
                  borderClass = 'border-b border-solid border-emerald-400';
                  textNumberColor = 'text-emerald-900';
                }

                return (
                  <span key={idx} className={`inline px-1 rounded-sm ${bgClass} ${borderClass} text-black print-highlight`}>
                    {innerText}
                    <sup className={`font-mono font-bold text-[8px] ml-0.5 select-none ${textNumberColor}`}>
                      {contador}
                    </sup>
                  </span>
                );
              }
              return <React.Fragment key={idx}>{part}</React.Fragment>;
            })}
          </div>
        </div>
      </div>
    );

    return (
      <div className="space-y-6">
        <div>
          <h4 className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-800 mb-2">
            Texto Marcado e Analisado
          </h4>
          {textElement}
        </div>

        {comentarios.length > 0 && (
          <div className="page-break-before-auto">
            <h4 className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-800 mb-3 border-b border-slate-200 pb-1">
              Comentários e Apontamentos do Mentor
            </h4>
            <div className="grid grid-cols-1 gap-3.5">
              {comentarios.map((com, index) => {
                let labelText = 'Destaque';
                let colorClass = 'text-slate-700 bg-slate-100 border-slate-300';
                let borderStyleClass = 'border-l-4 border-slate-450 bg-slate-50';
                
                if (com.type === 'introducao') {
                  labelText = 'Introdução & Tese';
                  colorClass = 'text-amber-800 bg-amber-100 border-amber-200';
                  borderStyleClass = 'border-l-4 border-amber-500 bg-amber-50';
                } else if (com.type.startsWith('argumento')) {
                  const num = com.type.match(/\d+/)?.[0] || '1';
                  labelText = `Argumento ${num}`;
                  if (num === '2') {
                    colorClass = 'text-orange-800 bg-orange-100 border-orange-200';
                    borderStyleClass = 'border-l-4 border-orange-500 bg-orange-50';
                  } else if (num === '3') {
                    colorClass = 'text-fuchsia-800 bg-fuchsia-100 border-fuchsia-200';
                    borderStyleClass = 'border-l-4 border-fuchsia-500 bg-fuchsia-50';
                  } else if (num === '4') {
                    colorClass = 'text-cyan-800 bg-cyan-100 border-cyan-200';
                    borderStyleClass = 'border-l-4 border-cyan-500 bg-cyan-50';
                  } else {
                    colorClass = 'text-sky-800 bg-sky-100 border-sky-200';
                    borderStyleClass = 'border-l-4 border-sky-500 bg-sky-50';
                  }
                } else if (com.type === 'coesao') {
                  labelText = 'Coesão & Coerência';
                  colorClass = 'text-indigo-800 bg-indigo-100 border-indigo-200';
                  borderStyleClass = 'border-l-4 border-indigo-500 bg-indigo-50';
                } else if (com.type === 'erro') {
                  labelText = 'Desvio Gramatical';
                  colorClass = 'text-rose-800 bg-rose-100 border-rose-200';
                  borderStyleClass = 'border-l-4 border-rose-500 bg-rose-50';
                } else if (com.type === 'conclusao') {
                  labelText = 'Proposta / Conclusão';
                  colorClass = 'text-emerald-800 bg-emerald-100 border-emerald-200';
                  borderStyleClass = 'border-l-4 border-emerald-500 bg-emerald-50';
                }

                return (
                  <div key={index} className={`flex gap-3.5 text-xs leading-relaxed p-4 border border-slate-200 rounded ${borderStyleClass} page-break-inside-avoid shadow-sm`}>
                    <span className={`w-5 h-5 rounded-full shrink-0 flex items-center justify-center font-mono font-bold text-[9px] ${colorClass.split(' ')[0]} ${colorClass.split(' ')[1]} border border-current`}>
                      {index + 1}
                    </span>
                    <div className="space-y-1.5 flex-1">
                      <div className="flex justify-between items-center">
                        <span className={`text-[8px] font-mono font-bold uppercase tracking-wider block ${colorClass.split(' ')[0]}`}>
                          {labelText}
                        </span>
                      </div>
                      <p className="text-slate-500 italic text-[10px] pl-2 border-l border-slate-200 leading-normal">
                        "{com.text}"
                      </p>
                      <p className="text-slate-700 text-[11px] leading-relaxed">
                        <strong className="text-slate-900">Análise do Mentor:</strong> {com.tooltip}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  // Renderiza o laudo completo formatado para impressão
  const renderRelatorioImpressao = () => {
    if (!correcaoEstruturada) return null;
    return (
      <div className="hidden print-report-only print:block text-black bg-white font-sans space-y-8 p-4">
        {/* Cabeçalho e Rodapé Fixos (Repetidos em cada página do PDF A4) */}
        <div className="print-header hidden">
          <span>SUPERESTRATÉGICO — RELATÓRIO DE CORREÇÃO DE REDAÇÃO</span>
          <span>CONCURSO: {concurso || 'Geral'}</span>
        </div>
        <div className="print-footer hidden">
          <span>BANCA: {banca || 'CESPE'}</span>
          <span>Página Gerada por IA — SuperEstrategico</span>
        </div>

        {/* Cabeçalho de Impressão */}
        <div className="border-b-2 border-slate-800 pb-4 flex justify-between items-end">
          <div>
            <h1 className="text-sm font-bold uppercase tracking-wider text-slate-900">
              Relatório de Correção de Redação
            </h1>
            <p className="text-[8px] text-slate-500 font-mono">
              SuperEstrategico — Inteligência Artificial & Mentor de Estudos
            </p>
          </div>
          <div className="text-right">
            <span className="text-xs font-mono font-bold text-slate-800 block">
              Nota Global: {valoresNota ? `${valoresNota.obtida} / ${valoresNota.maxima}` : correcaoEstruturada.notaGlobal}
            </span>
            <span className="text-[7px] text-slate-500">
              Gerado em {new Date().toLocaleDateString('pt-BR')}
            </span>
          </div>
        </div>

        {/* Metadados da Redação */}
        <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 border border-slate-200 rounded text-xs">
          <div>
            <p className="text-slate-500 uppercase font-mono text-[7px] tracking-wider">Concurso</p>
            <p className="font-bold text-slate-900">{concurso || 'Genérico de Nível Superior'}</p>
          </div>
          <div>
            <p className="text-slate-500 uppercase font-mono text-[7px] tracking-wider">Banca Organizadora</p>
            <p className="font-bold text-slate-900">{banca || 'CESPE/CEBRASPE'}</p>
          </div>
          <div className="col-span-2">
            <p className="text-slate-500 uppercase font-mono text-[7px] tracking-wider">Gênero / Tipo de Redação</p>
            <p className="font-bold text-slate-900">{tipo || 'Dissertação Argumentativa'}</p>
          </div>
          {tema && (
            <div className="col-span-2 border-t border-slate-200 pt-2 mt-1">
              <p className="text-slate-500 uppercase font-mono text-[7px] tracking-wider">Tema Proposto</p>
              <p className="text-slate-800 leading-relaxed italic">"{tema}"</p>
            </div>
          )}
        </div>

        {/* SEÇÃO 1: Redação Comentada com Marca-Texto e Lista de Comentários */}
        <div className="space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 flex items-center gap-1.5">
            📝 Redação Comentada & Análise Linear
          </h2>
          {renderTextoImpressao(correcaoEstruturada.textoComentado)}
        </div>

        {/* SEÇÃO 2: Simulação de Nota da Banca */}
        <div className="space-y-4 page-break-always">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1">
            📊 Simulação de Nota & Critérios da Banca
          </h2>
          <div className="text-xs leading-relaxed text-slate-800 font-sans print-markdown">
            {renderMarkdown(correcaoEstruturada.notaBanca)}
          </div>
        </div>

        {/* SEÇÃO 3: Adequação à Estrutura e Análise de Conteúdo */}
        <div className="space-y-4 page-break-always">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1">
            🔍 Adequação ao Gênero & Estrutura Textual
          </h2>
          <div className="text-xs leading-relaxed text-slate-800 font-sans print-markdown">
            {renderMarkdown(correcaoEstruturada.estrutura)}
          </div>
        </div>

        {/* SEÇÃO 4: Conteúdo e Tese */}
        <div className="space-y-4 page-break-always">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1">
            💡 Análise de Conteúdo, Tese e Argumentação
          </h2>
          <div className="text-xs leading-relaxed text-slate-800 font-sans print-markdown">
            {renderMarkdown(correcaoEstruturada.conteudo)}
          </div>
        </div>

        {/* SEÇÃO 5: Coesão e Coerência */}
        <div className="space-y-4 page-break-inside-avoid">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1">
            🔗 Progressão Textual, Coesão e Coerência
          </h2>
          <div className="text-xs leading-relaxed text-slate-800 font-sans print-markdown">
            {renderMarkdown(correcaoEstruturada.coesao)}
          </div>
        </div>

        {/* SEÇÃO 6: Domínio da Norma Culta */}
        <div className="space-y-4 page-break-always">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1">
            ✍️ Domínio da Norma Culta & Desvios
          </h2>
          <div className="text-xs leading-relaxed text-slate-800 font-sans print-markdown">
            {renderMarkdown(correcaoEstruturada.normaCulta)}
          </div>
        </div>

        {/* SEÇÃO 7: Reescrita do Especialista e Resumo */}
        <div className="space-y-4 page-break-always">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1">
            🔄 Reescrita Didática (Versão do Especialista)
          </h2>
          <div className="text-xs leading-relaxed text-slate-800 font-sans print-markdown">
            {renderMarkdown(correcaoEstruturada.reescritas)}
          </div>
          
          <div className="mt-6 border-t border-slate-200 pt-4 page-break-inside-avoid">
            <h3 className="text-[10px] font-bold uppercase text-slate-800 mb-2">Quadro Resumo (Pontos Fortes e Fracos)</h3>
            <div className="text-xs leading-relaxed text-slate-800 font-sans print-markdown">
              {renderMarkdown(correcaoEstruturada.quadroResumo)}
            </div>
          </div>
        </div>

        {/* SEÇÃO 8: Plano de Estudos */}
        <div className="space-y-4 page-break-always">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1">
            📅 Plano de Estudos Individualizado
          </h2>
          <div className="text-xs leading-relaxed text-slate-800 font-sans print-markdown">
            {renderMarkdown(correcaoEstruturada.planoEstudo)}
          </div>
        </div>

        {/* SEÇÃO 9: Brainstorm de Parágrafos (se disponível) */}
        {correcaoEstruturada.brainstormParagrafos && (
          <div className="space-y-4 page-break-always">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1">
              🧠 Brainstorm da Redação (Raciocínio & Parágrafos)
            </h2>
            <div className="text-xs leading-relaxed text-slate-800 font-sans print-markdown">
              {renderMarkdown(correcaoEstruturada.brainstormParagrafos)}
            </div>
          </div>
        )}

        {/* Rodapé da folha */}
        <div className="border-t border-slate-300 pt-3 text-center text-[7px] text-slate-400 font-mono">
          Fim do Relatório de Correção. Foco, disciplina e constância. A aprovação é consequência do seu treino.
        </div>
      </div>
    );
  };

  // MINI PARSER MARKDOWN COMPATÍVEL COM TABELAS E BADGES
  const renderMarkdown = (text: string) => {
    if (!text) return null;

    const parseInlineStyles = (lineText: string) => {
      // Bold **text**
      const parts = lineText.split(/\*\*(.*?)\*\*/g);
      return parts.map((part, i) => {
        if (i % 2 === 1) {
          return <strong key={i} className="text-[#C5A059] font-bold bg-[#C5A059]/10 rounded px-1">{part}</strong>;
        }
        
        // Inline code `code`
        const subParts = part.split(/`(.*?)`/g);
        return subParts.map((subPart, j) => {
          if (j % 2 === 1) {
            return <code key={j} className="text-emerald-400 bg-[#0C0E12] border border-[#1E293B] rounded px-1 py-0.5 font-mono text-[11px]">{subPart}</code>;
          }
          return subPart;
        });
      });
    };

    const lines = text.split('\n');
    const elements: React.ReactNode[] = [];
    let currentTableRows: string[][] = [];
    let inTable = false;

    const flushTable = (key: number) => {
      if (currentTableRows.length === 0) return;
      
      const headers = currentTableRows[0];
      const rows = currentTableRows.slice(1);

      elements.push(
        <div key={`table-${key}`} className="overflow-x-auto my-4 border border-[#1E293B] rounded shadow-sm">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#1E293B]/70 border-b border-[#2D3748]">
                {headers.map((h, i) => (
                  <th key={i} className="p-3 text-[#C5A059] font-mono font-bold uppercase tracking-wider">
                    {parseInlineStyles(h.trim())}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="border-b border-[#1E293B] hover:bg-[#1E293B]/30 transition-colors">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="p-3 text-[#E2E8F0] leading-relaxed align-top">
                      {parseInlineStyles(cell.trim())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      currentTableRows = [];
      inTable = false;
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      // Detecta tabela
      if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
        // Ignora linhas de separação e alinhamento do markdown ex: |---|---|
        if (trimmed.replace(/[\s|:\-]/g, '') === '') {
          continue; 
        }
        
        inTable = true;
        const cells = trimmed.split('|').slice(1, -1);
        currentTableRows.push(cells);
        continue;
      } else if (inTable) {
        flushTable(i);
      }

      // Título Nível 1 (#)
      if (trimmed.startsWith('# ')) {
        const cleanText = trimmed.replace('# ', '').trim();
        elements.push(<h2 key={i} className="text-base font-display font-semibold text-white border-l-4 border-[#C5A059] pl-3 mt-5 mb-3 tracking-wide">{parseInlineStyles(cleanText)}</h2>);
      } 
      // Título Nível 2 (##)
      else if (trimmed.startsWith('## ')) {
        const cleanText = trimmed.replace('## ', '').trim();
        elements.push(
          <h3 key={i} className="text-xs font-mono font-bold text-[#C5A059] bg-[#C5A059]/10 uppercase tracking-widest px-3 py-1.5 rounded mt-4 mb-2 flex items-center gap-2">
            <Sparkles size={11} className="text-[#C5A059]" />
            {parseInlineStyles(cleanText)}
          </h3>
        );
      } 
      // Título Nível 3 (###)
      else if (trimmed.startsWith('### ')) {
        const cleanText = trimmed.replace('### ', '').trim();
        elements.push(<h4 key={i} className="text-xs font-bold text-[#94A3B8] uppercase tracking-wider mt-4 mb-2">{parseInlineStyles(cleanText)}</h4>);
      } 
      // Itens de Lista (- ou *)
      else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        const cleanText = trimmed.substring(2).trim();
        elements.push(
          <li key={i} className="ml-5 list-disc text-[#E2E8F0] text-xs my-1.5 leading-relaxed font-sans">
            {parseInlineStyles(cleanText)}
          </li>
        );
      }
      // Listas Numeradas
      else if (/^\d+\.\s/.test(trimmed)) {
        const cleanText = trimmed.replace(/^\d+\.\s/, '').trim();
        const num = trimmed.match(/^\d+/)?.[0];
        elements.push(
          <div key={i} className="ml-4 flex gap-2 text-xs my-2 leading-relaxed font-sans">
            <span className="text-[#C5A059] font-mono font-bold">{num}.</span>
            <span className="text-[#E2E8F0]">{parseInlineStyles(cleanText)}</span>
          </div>
        );
      }
      // Linha vazia
      else if (trimmed === '') {
        elements.push(<div key={i} className="h-1.5" />);
      } 
      // Citações (> )
      else if (trimmed.startsWith('> ')) {
        const cleanText = trimmed.replace('> ', '').trim();
        elements.push(
          <div key={i} className="bg-[#1E293B]/50 border-l-4 border-[#C5A059] p-3 rounded-r my-2 text-[#E2E8F0] text-xs font-sans italic">
            {parseInlineStyles(cleanText)}
          </div>
        );
      } 
      // Parágrafo Padrão
      else {
        elements.push(<p key={i} className="text-[#E2E8F0] text-xs my-1.5 leading-relaxed font-sans">{parseInlineStyles(trimmed)}</p>);
      }
    }

    if (inTable) {
      flushTable(lines.length);
    }

    return elements;
  };

  return (
    <div className="space-y-6" id="correcao-redacao-root">
      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          /* Ocultar elementos de tela para que não ocupem espaço */
          #superestrategico-app-layout > header,
          #superestrategico-app-layout > nav,
          #superestrategico-app-layout > div.bg-gradient-to-r,
          #essay-ai-banner,
          #essay-form-panel,
          #essay-loading-box,
          #essay-results-panel > div:first-child,
          #superestrategico-navigation-rail,
          #superestrategico-header-brand,
          .no-print,
          .screen-only-cockpit {
            display: none !important;
          }

          /* Reset de background escuro e estruturas restrictivas para impressão multi-página */
          body, html, #superestrategico-app-layout, main, #correcao-redacao-root {
            background: white !important;
            color: #0F172A !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
            height: auto !important;
            min-height: auto !important;
            display: block !important;
            overflow: visible !important;
            position: static !important;
          }

          /* Corrigir espaçamento das tags sup para não desalinhar a altura da linha */
          .print-report-only sup {
            font-size: 70% !important;
            line-height: 0 !important;
            position: relative !important;
            vertical-align: baseline !important;
            top: -0.4em !important;
          }

          /* Marca-textos suaves para impressão física e PDF */
          .print-highlight {
            border-radius: 2px !important;
            box-decoration-break: clone !important;
            -webkit-box-decoration-break: clone !important;
            border-bottom-style: dotted !important;
            border-bottom-width: 1.5px !important;
          }

          /* Isolar e exibir o container de impressão no topo esquerdo e ocupar 100% de largura */
          .print-report-only {
            display: block !important;
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            background: white !important;
            color: #0F172A !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          
          /* Configuração da página A4 */
          @page {
            size: A4;
            margin: 25mm 20mm 20mm 20mm; /* margens limpas nas folhas A4 */
          }

          /* Cabeçalho e rodapé fixos em todas as páginas */
          .print-header {
            position: fixed;
            top: -15mm;
            left: 0;
            right: 0;
            height: 10mm;
            border-bottom: 1px solid #CBD5E1;
            display: flex !important;
            justify-content: space-between;
            align-items: center;
            font-family: monospace;
            font-size: 8px;
            color: #64748B;
            background: transparent;
          }

          .print-footer {
            position: fixed;
            bottom: -10mm;
            left: 0;
            right: 0;
            height: 10mm;
            border-top: 1px solid #CBD5E1;
            display: flex !important;
            justify-content: space-between;
            align-items: center;
            font-family: monospace;
            font-size: 8px;
            color: #64748B;
            background: transparent;
          }

          /* Quebra de página inteligente */
          .page-break-always {
            page-break-before: always !important;
            margin-top: 10px !important;
          }
          .page-break-inside-avoid {
            page-break-inside: avoid !important;
          }

          /* Substituir cores de texto claras por escuras para impressão legível */
          .print-markdown p, 
          .print-markdown li, 
          .print-markdown div,
          .print-markdown td {
            color: #334155 !important;
            font-size: 11px !important;
            line-height: 1.5 !important;
          }
          .print-markdown h2, 
          .print-markdown h3, 
          .print-markdown h4, 
          .print-markdown strong {
            color: #0F172A !important;
          }
          .print-markdown h2 {
            font-size: 14px !important;
            margin-top: 20px !important;
            margin-bottom: 10px !important;
            border-left: 3px solid #C5A059 !important;
            padding-left: 8px !important;
          }
          .print-markdown h3 {
            font-size: 12px !important;
            margin-top: 15px !important;
            margin-bottom: 8px !important;
            background: #F8FAFC !important;
            padding: 4px 8px !important;
            border-radius: 4px !important;
          }
          .print-markdown code {
            background: #F1F5F9 !important;
            border: 1px solid #E2E8F0 !important;
            color: #0F172A !important;
            font-family: monospace !important;
            font-size: 10px !important;
            padding: 1px 3px !important;
            border-radius: 3px !important;
          }
          .print-markdown table {
            width: 100% !important;
            border-collapse: collapse !important;
            margin: 15px 0 !important;
            page-break-inside: avoid !important;
          }
          .print-markdown th {
            background: #F8FAFC !important;
            color: #0F172A !important;
            font-weight: bold !important;
            border: 1px solid #CBD5E1 !important;
            padding: 8px 12px !important;
            font-size: 11px !important;
            text-transform: uppercase !important;
          }
          .print-markdown td {
            border: 1px solid #E2E8F0 !important;
            padding: 8px 12px !important;
            font-size: 11px !important;
            background-color: transparent !important;
          }
          .print-markdown tr:nth-child(even) {
            background-color: rgba(248, 250, 252, 0.4) !important;
          }

          /* Forçar cores de fundo em impressoras e salvar PDF */
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      ` }} />
      
      {/* BANNER PRINCIPAL */}
      <div className="bg-[#0F172A] border border-[#1E293B] text-white rounded p-4 sm:p-6 shadow-md relative overflow-hidden" id="essay-ai-banner">
        <div className="absolute right-0 bottom-0 opacity-10 pointer-events-none translate-x-12 translate-y-12">
          <PenTool size={240} className="stroke-[#C5A059] stroke-2 animate-pulse" />
        </div>

        <div className="relative z-10 space-y-4 max-w-2xl">
          <div className="flex items-center space-x-2 bg-[#C5A059]/10 border border-[#C5A059]/30 w-fit px-3 py-1 rounded-full text-[10px] font-mono font-bold text-[#C5A059]">
            <Sparkles size={11} className="text-[#C5A059]" />
            <span>Mentor de Redação IA</span>
          </div>

          <h2 className="text-xl sm:text-2xl font-display font-medium text-white">
            Correção de Redação com Mentor Especialista
          </h2>
          <p className="text-xs text-[#94A3B8] leading-relaxed font-sans">
            Treine para qualquer banca (CESPE, FGV, FCC, etc.) e gênero com um corretor que analisa estrutura, 
            coerência legal, gramática e fornece nota real detalhada com reescrita especialista side-by-side. 
            Desenvolva a escrita de auditor de controle ou fiscal!
          </p>
        </div>
      </div>

      {/* AVISO DE CHAVE API DO GEMINI */}
      {!hasApiKey && (
        <div className="bg-[#0F172A] border border-amber-500/30 rounded p-4 sm:p-5 space-y-3.5 shadow-md">
          <div className="flex items-start gap-3">
            <AlertTriangle className="text-amber-500 shrink-0 mt-0.5" size={18} />
            <div className="space-y-1">
              <h4 className="text-xs font-bold font-mono uppercase tracking-wider text-amber-400">
                Chave de API do Gemini não configurada
              </h4>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                Para utilizar o corretor de redações com inteligência artificial, você precisa inserir sua chave do Google AI Studio. 
                Sua chave fica segura, criptografada e salva apenas localmente no seu navegador.
              </p>
            </div>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-2 max-w-md">
            <input
              type="password"
              placeholder="Insira sua API Key do Gemini..."
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="bg-[#0C0E12] border border-[#1E293B] rounded px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#C5A059] flex-1 font-mono"
            />
            <button
              onClick={handleSalvarApiKey}
              className="px-4 py-1.5 bg-[#C5A059] hover:bg-[#C5A059]/90 text-black font-bold text-xs rounded transition-colors"
            >
              Salvar Chave
            </button>
          </div>
          <p className="text-[10px] text-[#64748B]">
            Você pode obter uma chave de API gratuitamente em: <a href="https://aistudio.google.com/" target="_blank" rel="noreferrer" className="text-[#C5A059] hover:underline font-mono">aistudio.google.com</a>
          </p>
        </div>
      )}

      {/* SEÇÃO PRINCIPAL - LOADING OU FORMULÁRIO OU RESULTADO */}
      <div className="w-full space-y-6" id="essay-workspace-container">

          {loading ? (
        <div className="bg-[#0F172A] border border-[#1E293B] rounded p-12 shadow-sm flex flex-col items-center justify-center space-y-4 text-center animate-pulse" id="essay-loading-box">
          <div className="p-4 bg-[#0C0E12] border border-[#2D3748] text-[#C5A059] rounded-full animate-spin">
            <RefreshCcw size={28} />
          </div>
          <div className="space-y-1.5">
            <h4 className="text-sm font-bold text-white font-display">Avaliando sua redação...</h4>
            <p className="text-xs text-[#94A3B8] font-sans italic max-w-md mx-auto">"{loadingMessage}"</p>
          </div>
        </div>
      ) : correcaoRaw ? (
        /* RESULTADO DA CORREÇÃO */
        <div className="space-y-4 animate-scale-up" id="essay-results-panel">
          
          {/* CABEÇALHO DE CONTROLE DO RELATÓRIO */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-[#0F172A] border border-[#1E293B] p-4 rounded">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded">
                <CheckCircle size={16} />
              </div>
              <div>
                <h4 className="text-xs font-bold text-white font-mono uppercase tracking-wider">Correção Finalizada</h4>
                <p className="text-[10px] text-[#94A3B8]">Exibindo diagnóstico estruturado da redação</p>
              </div>
            </div>
            
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                onClick={handleCopiarCorrecao}
                className="flex-1 sm:flex-none px-3.5 py-1.5 bg-[#1E293B] hover:bg-[#2D3748] border border-[#2D3748] hover:border-[#C5A059]/40 text-xs font-mono font-medium rounded transition-all flex items-center justify-center gap-1.5 text-white"
              >
                <Copy size={12} /> Copiar Markdown
              </button>

              <button
                onClick={() => window.print()}
                className="flex-1 sm:flex-none px-3.5 py-1.5 bg-[#C5A059]/10 hover:bg-[#C5A059]/20 border border-[#C5A059]/40 hover:border-[#C5A059] text-xs font-mono font-medium rounded transition-all flex items-center justify-center gap-1.5 text-[#C5A059]"
              >
                <Printer size={12} /> Imprimir PDF (A4)
              </button>
              
              <button
                onClick={handleDeletarCorrecao}
                className="px-3.5 py-1.5 bg-rose-950/20 hover:bg-rose-900/20 border border-rose-900/30 text-rose-400 text-xs font-mono font-medium rounded transition-all flex items-center justify-center gap-1.5"
                title="Apagar correção"
              >
                <Trash2 size={12} /> Limpar
              </button>

              <button
                onClick={() => {
                  setCorrecaoRaw(null);
                  setDestaqueSelecionado(null);
                }}
                className="px-3.5 py-1.5 bg-[#C5A059] hover:bg-[#C5A059]/90 text-black text-xs font-bold rounded transition-colors"
              >
                Nova Correção
              </button>
            </div>
          </div>

          {correcaoEstruturada ? (
            <>
              {/* COCKPIT DE CORREÇÃO ESTRUTURADA EM ABAS (Apenas Tela) */}
              <div className="screen-only-cockpit print:hidden grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              
              {/* COLUNA ESQUERDA: CIRCULAR PROGRESS + METADATA */}
              <div className="lg:col-span-4 bg-[#0F172A] border border-[#1E293B] rounded p-5 space-y-5">
                
                {/* Visualizador de Nota Circular */}
                <div className="flex flex-col items-center justify-center text-center py-4 border-b border-[#1E293B]">
                  <div className="relative w-32 h-32 flex items-center justify-center">
                    
                    {/* SVG Circular Progress */}
                    <svg className="w-full h-full transform -rotate-90">
                      <circle
                        cx="64"
                        cy="64"
                        r="54"
                        className="stroke-[#1E293B]"
                        strokeWidth="8"
                        fill="transparent"
                      />
                      <circle
                        cx="64"
                        cy="64"
                        r="54"
                        className="stroke-[#C5A059] transition-all duration-1000"
                        strokeWidth="8"
                        fill="transparent"
                        strokeDasharray={2 * Math.PI * 54}
                        strokeDashoffset={2 * Math.PI * 54 * (1 - (valoresNota?.pct || 0) / 100)}
                        strokeLinecap="round"
                      />
                    </svg>
                    
                    <div className="absolute flex flex-col items-center justify-center">
                      <span className="text-xl font-mono font-bold text-white leading-none">
                        {valoresNota ? valoresNota.obtida : '0'}
                      </span>
                      <div className="w-8 h-[1px] bg-[#2D3748] my-1" />
                      <span className="text-[10px] font-mono text-[#64748B]">
                        Máx {valoresNota ? valoresNota.maxima : '20'}
                      </span>
                    </div>
                  </div>
                  
                  <div className="mt-4">
                    <span className="text-[10px] font-mono font-bold text-[#C5A059] bg-[#C5A059]/10 px-2.5 py-1 rounded-full uppercase tracking-wider">
                      Nota Global
                    </span>
                  </div>
                </div>

                {/* Resumo de Dados */}
                <div className="space-y-3">
                  <h5 className="text-[10px] font-mono font-bold text-[#64748B] uppercase tracking-wider">Dados Analisados</h5>
                  <div className="bg-[#0C0E12] border border-[#1E293B] rounded p-3 text-[11px] leading-relaxed space-y-2 text-[#94A3B8]">
                    {renderMarkdown(correcaoEstruturada.dados)}
                  </div>
                </div>

                {/* Sub-menu lateral de abas */}
                <div className="flex flex-col gap-1 text-xs">
                  <button
                    onClick={() => setAbaResultadoAtiva('nota')}
                    className={`w-full text-left px-3 py-2 rounded font-mono font-bold transition-all flex items-center gap-2 ${
                      abaResultadoAtiva === 'nota' 
                        ? 'bg-[#C5A059]/10 border-l-2 border-[#C5A059] text-white' 
                        : 'text-[#64748B] hover:text-[#C5A059]'
                    }`}
                  >
                    <Award size={13} /> 📊 Nota & Competências
                  </button>

                  <button
                    onClick={() => setAbaResultadoAtiva('comentada')}
                    className={`w-full text-left px-3 py-2 rounded font-mono font-bold transition-all flex items-center gap-2 ${
                      abaResultadoAtiva === 'comentada' 
                        ? 'bg-[#C5A059]/10 border-l-2 border-[#C5A059] text-white' 
                        : 'text-[#64748B] hover:text-[#C5A059]'
                    }`}
                  >
                    <PenTool size={13} /> 📝 Redação Comentada
                  </button>

                  <button
                    onClick={() => setAbaResultadoAtiva('texto-original')}
                    className={`w-full text-left px-3 py-2 rounded font-mono font-bold transition-all flex items-center gap-2 ${
                      abaResultadoAtiva === 'texto-original' 
                        ? 'bg-[#C5A059]/10 border-l-2 border-[#C5A059] text-white' 
                        : 'text-[#64748B] hover:text-[#C5A059]'
                    }`}
                  >
                    <FileText size={13} /> 📄 Texto Original
                  </button>

                  <button
                    onClick={() => setAbaResultadoAtiva('estrutura')}
                    className={`w-full text-left px-3 py-2 rounded font-mono font-bold transition-all flex items-center gap-2 ${
                      abaResultadoAtiva === 'estrutura' 
                        ? 'bg-[#C5A059]/10 border-l-2 border-[#C5A059] text-white' 
                        : 'text-[#64748B] hover:text-[#C5A059]'
                    }`}
                  >
                    <FileText size={13} /> 🔍 Estrutura & Conteúdo
                  </button>

                  <button
                    onClick={() => setAbaResultadoAtiva('gramatica')}
                    className={`w-full text-left px-3 py-2 rounded font-mono font-bold transition-all flex items-center gap-2 ${
                      abaResultadoAtiva === 'gramatica' 
                        ? 'bg-[#C5A059]/10 border-l-2 border-[#C5A059] text-white' 
                        : 'text-[#64748B] hover:text-[#C5A059]'
                    }`}
                  >
                    <CheckCircle size={13} /> ✍️ Correção Gramatical
                  </button>

                  <button
                    onClick={() => setAbaResultadoAtiva('reescrita')}
                    className={`w-full text-left px-3 py-2 rounded font-mono font-bold transition-all flex items-center gap-2 ${
                      abaResultadoAtiva === 'reescrita' 
                        ? 'bg-[#C5A059]/10 border-l-2 border-[#C5A059] text-white' 
                        : 'text-[#64748B] hover:text-[#C5A059]'
                    }`}
                  >
                    <RefreshCcw size={13} /> 🔄 Reescrita Especialista
                  </button>

                  <button
                    onClick={() => setAbaResultadoAtiva('plano')}
                    className={`w-full text-left px-3 py-2 rounded font-mono font-bold transition-all flex items-center gap-2 ${
                      abaResultadoAtiva === 'plano' 
                        ? 'bg-[#C5A059]/10 border-l-2 border-[#C5A059] text-white' 
                        : 'text-[#64748B] hover:text-[#C5A059]'
                    }`}
                  >
                    <BookOpen size={13} /> 📅 Plano de Estudos
                  </button>

                  <button
                    onClick={() => setAbaResultadoAtiva('brainstorm')}
                    className={`w-full text-left px-3 py-2 rounded font-mono font-bold transition-all flex items-center gap-2 ${
                      abaResultadoAtiva === 'brainstorm' 
                        ? 'bg-[#C5A059]/10 border-l-2 border-[#C5A059] text-white' 
                        : 'text-[#64748B] hover:text-[#C5A059]'
                    }`}
                  >
                    <Sparkles size={13} className="text-[#C5A059]" /> 🧠 Brainstorm da Redação
                  </button>

                  <button
                    onClick={() => setAbaResultadoAtiva('completo')}
                    className={`w-full text-left px-3 py-2 rounded font-mono font-bold transition-all flex items-center gap-2 ${
                      abaResultadoAtiva === 'completo' 
                        ? 'bg-[#C5A059]/10 border-l-2 border-[#C5A059] text-white' 
                        : 'text-[#64748B] hover:text-[#C5A059]'
                    }`}
                  >
                    <FileText size={13} /> 📄 Relatório Completo
                  </button>
                </div>

              </div>

              {/* COLUNA DIREITA: CONTEÚDO DA ABA ATIVA */}
              <div className="lg:col-span-8 bg-[#0F172A] border border-[#1E293B] rounded min-w-0 p-3.5 sm:p-6 shadow-md min-h-[500px]">
                
                {abaResultadoAtiva === 'nota' && (
                  <div className="space-y-6">
                    <div>
                      <h4 className="text-sm font-mono font-bold text-white uppercase tracking-wider mb-2 flex items-center gap-1.5 border-b border-[#1E293B] pb-2">
                        <Award size={15} className="text-[#C5A059]" /> Simulação de Nota & Competências da Banca
                      </h4>
                      <div className="prose prose-invert max-w-none text-xs leading-relaxed">
                        {renderMarkdown(correcaoEstruturada.notaBanca)}
                      </div>
                    </div>
                  </div>
                )}

                {abaResultadoAtiva === 'comentada' && (
                  <div className="space-y-6">
                    <div>
                      <h4 className="text-sm font-mono font-bold text-white uppercase tracking-wider mb-2 flex items-center gap-1.5 border-b border-[#1E293B] pb-2">
                        <PenTool size={15} className="text-[#C5A059]" /> Redação Comentada com Marca-Texto & Feedback
                      </h4>
                      
                      <div className="bg-[#1E293B]/40 border border-[#2D3748] rounded p-3 text-[11px] text-[#94A3B8] leading-relaxed flex items-center gap-2 mb-4">
                        <Sparkles size={14} className="text-[#C5A059] shrink-0" />
                        <span>
                          <strong>Dica de Estudo:</strong> Passe o cursor do mouse (ou clique no celular) sobre as partes marcadas em cores para abrir o balão explicativo com os apontamentos do mentor para cada trecho.
                        </span>
                      </div>

                      {/* Legenda visual */}
                      <div className="flex flex-wrap gap-2 text-[10px] font-mono mb-5">
                        <span className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded text-amber-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" /> Introdução & Tese
                        </span>
                        <span className="flex items-center gap-1.5 bg-sky-500/10 border border-sky-500/30 px-2.5 py-1 rounded text-sky-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" /> Argumento 1
                        </span>
                        <span className="flex items-center gap-1.5 bg-orange-500/10 border border-orange-500/30 px-2.5 py-1 rounded text-orange-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-pulse" /> Argumento 2
                        </span>
                        <span className="flex items-center gap-1.5 bg-fuchsia-500/10 border border-fuchsia-500/30 px-2.5 py-1 rounded text-fuchsia-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-fuchsia-500 animate-pulse" /> Argumento 3
                        </span>
                        <span className="flex items-center gap-1.5 bg-cyan-500/10 border border-cyan-500/30 px-2.5 py-1 rounded text-cyan-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-pulse" /> Argumento 4
                        </span>
                        <span className="flex items-center gap-1.5 bg-indigo-500/10 border border-indigo-500/30 px-2.5 py-1 rounded text-indigo-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" /> Coesão & Coerência
                        </span>
                        <span className="flex items-center gap-1.5 bg-rose-500/10 border border-rose-500/30 px-2.5 py-1 rounded text-rose-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" /> Erros Gramaticais
                        </span>
                        <span className="flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 rounded text-emerald-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Proposta / Conclusão
                        </span>
                      </div>

                      {renderTextoComentado(correcaoEstruturada.textoComentado)}

                      {/* Painel de Feedback Detalhado do Mentor */}
                      <div className="mt-6 border border-[#1E293B] rounded bg-[#0C0E12] overflow-hidden">
                        <div className="bg-[#1E293B]/40 border-b border-[#1E293B] px-4 py-2.5 flex items-center justify-between">
                          <h5 className="text-[11px] font-mono font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                            <BookOpen size={13} className="text-[#C5A059]" /> Painel de Feedback do Mentor
                          </h5>
                          {destaqueSelecionado && (
                            <button
                              onClick={() => setDestaqueSelecionado(null)}
                              className="text-[10px] font-mono text-[#64748B] hover:text-white transition-colors"
                            >
                              Limpar Seleção
                            </button>
                          )}
                        </div>
                        <div className="p-4 min-h-[100px] flex flex-col justify-center">
                          {destaqueSelecionado ? (
                            <div className="space-y-3 animate-fade-in">
                              <div className="flex items-center gap-2">
                                <span className={`text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                                  destaqueSelecionado.type === 'introducao' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' :
                                  destaqueSelecionado.type === 'argumento1' || destaqueSelecionado.type === 'argumento' ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30' :
                                  destaqueSelecionado.type === 'argumento2' ? 'bg-orange-500/20 text-orange-300 border border-orange-500/30' :
                                  destaqueSelecionado.type === 'argumento3' ? 'bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30' :
                                  destaqueSelecionado.type === 'argumento4' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30' :
                                  destaqueSelecionado.type === 'coesao' ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30' :
                                  destaqueSelecionado.type === 'erro' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30 font-medium' :
                                  destaqueSelecionado.type === 'conclusao' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                                  'bg-[#1E293B] text-white border border-[#2D3748]'
                                }`}>
                                  {destaqueSelecionado.type === 'introducao' ? '📌 Introdução & Tese' :
                                   destaqueSelecionado.type === 'argumento1' || destaqueSelecionado.type === 'argumento' ? '💡 Argumento 1' :
                                   destaqueSelecionado.type === 'argumento2' ? '💡 Argumento 2' :
                                   destaqueSelecionado.type === 'argumento3' ? '💡 Argumento 3' :
                                   destaqueSelecionado.type === 'argumento4' ? '💡 Argumento 4' :
                                   destaqueSelecionado.type === 'coesao' ? '🔗 Coesão & Coerência' :
                                   destaqueSelecionado.type === 'erro' ? '⚠️ Desvio Gramatical' :
                                   destaqueSelecionado.type === 'conclusao' ? '✅ Proposta / Conclusão' :
                                   'Destaque'}
                                </span>
                              </div>
                              <div className="bg-[#0C0E12] border-l-2 border-[#C5A059] p-3 rounded-r text-xs text-[#E2E8F0] italic font-sans">
                                "{destaqueSelecionado.innerText}"
                              </div>
                              <div className="text-xs text-[#94A3B8] leading-relaxed font-sans">
                                <strong>Análise do Mentor:</strong> {destaqueSelecionado.tooltip}
                              </div>
                            </div>
                          ) : (
                            <div className="text-center py-4 space-y-1">
                              <p className="text-xs text-[#64748B]">Nenhum trecho selecionado.</p>
                              <p className="text-[10px] text-[#475569]">Passe o mouse ou clique em qualquer frase destacada da redação acima para analisar.</p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {abaResultadoAtiva === 'texto-original' && (
                  <div className="space-y-6">
                    <div>
                      <h4 className="text-sm font-mono font-bold text-white uppercase tracking-wider mb-2 flex items-center gap-1.5 border-b border-[#1E293B] pb-2">
                        <FileText size={15} className="text-[#C5A059]" /> Texto Original da Redação
                      </h4>
                      <p className="text-[11px] text-[#94A3B8] italic mb-4 leading-relaxed">
                        Abaixo está a versão limpa e sem marcações do texto que você enviou para correção. Útil para copiar e reutilizar:
                      </p>
                      <div className="bg-[#0C0E12] border border-[#1E293B] rounded p-6 text-xs text-[#E2E8F0] leading-relaxed whitespace-pre-wrap font-sans select-text">
                        {texto}
                      </div>
                    </div>
                  </div>
                )}

                {abaResultadoAtiva === 'estrutura' && (
                  <div className="space-y-6">
                    <div>
                      <h4 className="text-sm font-mono font-bold text-white uppercase tracking-wider mb-2 flex items-center gap-1.5 border-b border-[#1E293B] pb-2">
                        <FileText size={15} className="text-[#C5A059]" /> Adequação ao Gênero e Estrutura Textual
                      </h4>
                      <div className="prose prose-invert max-w-none text-xs leading-relaxed mb-6">
                        {renderMarkdown(correcaoEstruturada.estrutura)}
                      </div>
                    </div>

                    <div>
                      <h4 className="text-sm font-mono font-bold text-white uppercase tracking-wider mb-2 flex items-center gap-1.5 border-b border-[#1E293B] pb-2">
                        <Sparkles size={14} className="text-[#C5A059]" /> Análise de Conteúdo, Tese e Argumentação
                      </h4>
                      <div className="prose prose-invert max-w-none text-xs leading-relaxed mb-6">
                        {renderMarkdown(correcaoEstruturada.conteudo)}
                      </div>
                    </div>

                    <div>
                      <h4 className="text-sm font-mono font-bold text-white uppercase tracking-wider mb-2 flex items-center gap-1.5 border-b border-[#1E293B] pb-2">
                        <HelpCircle size={15} className="text-[#C5A059]" /> Progressão Textual, Coesão e Coerência
                      </h4>
                      <div className="prose prose-invert max-w-none text-xs leading-relaxed">
                        {renderMarkdown(correcaoEstruturada.coesao)}
                      </div>
                    </div>
                  </div>
                )}

                {abaResultadoAtiva === 'gramatica' && (
                  <div className="space-y-6">
                    <div>
                      <h4 className="text-sm font-mono font-bold text-white uppercase tracking-wider mb-2 flex items-center gap-1.5 border-b border-[#1E293B] pb-2">
                        <CheckCircle size={15} className="text-[#C5A059]" /> Domínio da Norma Culta & Correção de Desvios
                      </h4>
                      <p className="text-[11px] text-[#94A3B8] italic mb-4 leading-relaxed">
                        Abaixo estão listados todos os desvios gramaticais detectados na sua redação, seguidos de sua respectiva regra e sugestão de correção:
                      </p>
                      <div className="prose prose-invert max-w-none text-xs leading-relaxed">
                        {renderMarkdown(correcaoEstruturada.normaCulta)}
                      </div>
                    </div>
                  </div>
                )}

                {abaResultadoAtiva === 'reescrita' && (
                  <div className="space-y-6">
                    <div>
                      <h4 className="text-sm font-mono font-bold text-white uppercase tracking-wider mb-2 flex items-center gap-1.5 border-b border-[#1E293B] pb-2">
                        <RefreshCcw size={15} className="text-[#C5A059]" /> Quadro de Reescrita Didática (Versão do Especialista)
                      </h4>
                      <div className="prose prose-invert max-w-none text-xs leading-relaxed mb-6">
                        {renderMarkdown(correcaoEstruturada.reescritas)}
                      </div>
                    </div>

                    <div>
                      <h4 className="text-sm font-mono font-bold text-white uppercase tracking-wider mb-2 flex items-center gap-1.5 border-b border-[#1E293B] pb-2">
                        <FileText size={15} className="text-[#C5A059]" /> Quadro Resumo de Pontos Fortes e Fracos
                      </h4>
                      <div className="prose prose-invert max-w-none text-xs leading-relaxed">
                        {renderMarkdown(correcaoEstruturada.quadroResumo)}
                      </div>
                    </div>
                  </div>
                )}

                {abaResultadoAtiva === 'plano' && (
                  <div className="space-y-6">
                    <div>
                      <h4 className="text-sm font-mono font-bold text-white uppercase tracking-wider mb-2 flex items-center gap-1.5 border-b border-[#1E293B] pb-2">
                        <BookOpen size={15} className="text-[#C5A059]" /> Plano de Estudo Individual para Especialização
                      </h4>
                      <div className="prose prose-invert max-w-none text-xs leading-relaxed">
                        {renderMarkdown(correcaoEstruturada.planoEstudo)}
                      </div>
                    </div>
                  </div>
                )}

                {abaResultadoAtiva === 'brainstorm' && (
                  <div className="space-y-6">
                    <div>
                      <h4 className="text-sm font-mono font-bold text-white uppercase tracking-wider mb-2 flex items-center gap-1.5 border-b border-[#1E293B] pb-2">
                        <Sparkles size={15} className="text-[#C5A059]" /> 🧠 Brainstorm da Redação (Raciocínio & Parágrafos)
                      </h4>
                      <div className="prose prose-invert max-w-none text-xs leading-relaxed">
                        {correcaoEstruturada.brainstormParagrafos ? (
                          renderMarkdown(correcaoEstruturada.brainstormParagrafos)
                        ) : (
                          <div className="bg-[#1E293B]/40 border-l-2 border-[#C5A059] p-3 text-amber-300 text-[11px] flex items-center gap-2 rounded">
                            <AlertTriangle size={14} className="shrink-0" />
                            <span>Diagnóstico de brainstorm indisponível para este histórico antigo.</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {abaResultadoAtiva === 'completo' && (
                  <div className="space-y-4">
                    <h4 className="text-sm font-mono font-bold text-white uppercase tracking-wider border-b border-[#1E293B] pb-2">
                      📄 Relatório de Correção Completo (Texto Bruto)
                    </h4>
                    <pre className="bg-[#0C0E12] border border-[#1E293B] p-4 rounded text-[11px] font-mono text-[#94A3B8] whitespace-pre-wrap overflow-y-auto max-h-[600px] leading-relaxed">
                      {correcaoEstruturada.rawText}
                    </pre>
                  </div>
                )}

              </div>

            </div>

            {/* RELATÓRIO COMPLETO EXCLUSIVO PARA IMPRESSÃO (A4 PDF) */}
            {renderRelatorioImpressao()}
          </>
          ) : (
            /* VISUALIZADOR SIMPLES DE BACKUP (SE O RESULTADO NÃO ESTIVER ESTRUTURADO POR TAGS) */
            <div className="bg-[#0F172A] border border-[#1E293B] rounded p-6 shadow-md prose prose-invert max-w-none text-xs space-y-4">
              {renderMarkdown(correcaoRaw)}
            </div>
          )}
          
        </div>
      ) : (
        /* FORMULÁRIO DE ENVIO */
        <div className="bg-[#0F172A] border border-[#1E293B] rounded p-4 sm:p-6 shadow-md space-y-5" id="essay-form-panel">
          
          <div className="border-b border-[#1E293B] pb-4 flex justify-between items-center">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
              <PenTool size={13} className="text-[#C5A059]" /> Enviar Nova Redação
            </h3>
            {hasApiKey && (
              <button
                onClick={handleRemoverApiKey}
                className="text-[10px] text-rose-400 hover:text-rose-300 font-mono flex items-center gap-1 bg-[#1E293B]/40 px-2 py-1 rounded"
              >
                <Trash2 size={10} /> Desconectar Gemini Key
              </button>
            )}
          </div>

          {error && (
            <div className="p-3.5 bg-rose-950/20 border border-rose-500/20 text-rose-300 text-xs rounded flex items-center gap-2">
              <AlertTriangle size={15} className="text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* DADOS GERAIS */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            
            <div className="space-y-1.5">
              <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#94A3B8]">Concurso Desejado</label>
              <input
                type="text"
                placeholder="Ex: Auditor TCU, Receita Federal..."
                value={concurso}
                onChange={(e) => {
                  setConcurso(e.target.value);
                  salvarFormularioLocal(e.target.value, banca, tipo, tema, texto);
                }}
                className="w-full bg-[#0C0E12] border border-[#1E293B] rounded px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-[#C5A059] font-sans"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#94A3B8]">Banca Organizadora</label>
              <select
                value={banca}
                onChange={(e) => {
                  setBanca(e.target.value);
                  salvarFormularioLocal(concurso, e.target.value, tipo, tema, texto);
                }}
                className="w-full bg-[#0C0E12] border border-[#1E293B] rounded px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-[#C5A059] font-sans cursor-pointer"
              >
                <option value="">Selecione...</option>
                <option value="CESPE">CESPE / Cebraspe</option>
                <option value="FGV">FGV</option>
                <option value="FCC">FCC</option>
                <option value="VUNESP">VUNESP</option>
                <option value="ESAF">ESAF</option>
                <option value="Outra">Outra Banca</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#94A3B8]">Tipo de Redação / Gênero</label>
              <select
                value={tipo}
                onChange={(e) => {
                  setTipo(e.target.value);
                  salvarFormularioLocal(concurso, banca, e.target.value, tema, texto);
                }}
                className="w-full bg-[#0C0E12] border border-[#1E293B] rounded px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-[#C5A059] font-sans cursor-pointer"
              >
                <option value="">Selecione...</option>
                <option value="dissertacao argumentativa">Dissertação Argumentativa</option>
                <option value="dissertacao expositiva">Dissertação Expositiva</option>
                <option value="relatorio de auditoria">Relatório de Auditoria</option>
                <option value="parecer tecnico">Parecer Técnico</option>
                <option value="estudo de caso">Estudo de Caso</option>
                <option value="nota tecnica">Nota Técnica</option>
              </select>
            </div>

          </div>

          {/* DISCIPLINA E TEMPO GASTO */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            <div className="space-y-1.5">
              <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
                Disciplina TCU Vinculada <span className="text-[#C5A059] text-[9px] font-normal">(Contabiliza horas no edital)</span>
              </label>
              <select
                value={materiaId}
                onChange={(e) => {
                  setMateriaId(e.target.value);
                  salvarFormularioLocal(concurso, banca, tipo, tema, texto, e.target.value, tempoGastoMinutos);
                }}
                className="w-full bg-[#0C0E12] border border-[#1E293B] rounded px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-[#C5A059] font-sans cursor-pointer"
              >
                <optgroup label="⭐ Principais Disciplinas Discursivas TCU">
                  <option value="controle_externo">⭐ Controle Externo (Peça Técnica TCU)</option>
                  <option value="afo_dir_financeiro">⭐ AFO e Direito Financeiro (Discursiva TCU)</option>
                  <option value="auditoria_gov">⭐ Auditoria Governamental (Relatório TCU)</option>
                </optgroup>
                <optgroup label="Demais Disciplinas">
                  {listaMaterias
                    .filter(m => !['controle_externo', 'afo_dir_financeiro', 'auditoria_gov'].includes(m.id))
                    .map(m => (
                      <option key={m.id} value={m.id}>{m.sigla} - {m.nome}</option>
                    ))}
                </optgroup>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#94A3B8] flex items-center justify-between">
                <span>Tempo Gasto na Elaboração</span>
                <span className="text-[#C5A059] font-mono">{(tempoGastoMinutos / 60).toFixed(1)}h ({tempoGastoMinutos} min)</span>
              </label>
              <input
                type="number"
                min="5"
                max="360"
                step="5"
                value={tempoGastoMinutos}
                onChange={(e) => {
                  const val = parseInt(e.target.value) || 0;
                  setTempoGastoMinutos(val);
                  salvarFormularioLocal(concurso, banca, tipo, tema, texto, materiaId, val);
                }}
                className="w-full bg-[#0C0E12] border border-[#1E293B] rounded px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-[#C5A059] font-sans"
              />
            </div>

          </div>

          {/* TEMA PROPOSTO */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1">
              Tema Proposto pela Banca <span className="text-[#64748B] font-normal font-sans">(Opcional)</span>
            </label>
            <textarea
              placeholder="Insira aqui o tema, a pergunta ou a situação problema formulada pela banca..."
              value={tema}
              rows={3}
              onChange={(e) => {
                setTema(e.target.value);
                salvarFormularioLocal(concurso, banca, tipo, e.target.value, texto);
              }}
              className="w-full bg-[#0C0E12] border border-[#1E293B] rounded p-3 text-base sm:text-xs text-white focus:outline-none focus:border-[#C5A059] font-sans resize-y leading-relaxed"
            />
          </div>

          {/* TEXTO COMPLETO */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#94A3B8]">Texto da Redação na Íntegra</label>
              <span className="text-[10px] font-mono text-[#64748B]">
                {wordCount} palavras • {charCount} caracteres
              </span>
            </div>
            <textarea
              placeholder="Digite ou cole sua redação na íntegra aqui..."
              value={texto}
              rows={16}
              onChange={(e) => {
                setTexto(e.target.value);
                salvarFormularioLocal(concurso, banca, tipo, tema, e.target.value);
              }}
              className="w-full bg-[#0C0E12] border border-[#1E293B] rounded p-3.5 text-base sm:text-xs text-white focus:outline-none focus:border-[#C5A059] font-sans resize-y leading-relaxed"
            />
          </div>

          {/* BOTÕES DE AÇÃO */}
          <div className="flex flex-col sm:flex-row gap-2.5 justify-between items-stretch sm:items-center pt-2">
            <button
              onClick={handleLimparCampos}
              className="px-4 py-2 min-h-[40px] sm:min-h-0 text-xs text-[#94A3B8] hover:text-[#E2E8F0] font-mono border border-[#1E293B] hover:border-[#2D3748] rounded-lg transition-colors text-center flex items-center justify-center cursor-pointer touch-manipulation active:scale-98"
            >
              Limpar Campos
            </button>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              {localStorage.getItem('superestrategico_redacao_recente') && (
                <button
                  onClick={() => setCorrecaoRaw(localStorage.getItem('superestrategico_redacao_recente'))}
                  className="px-4 py-2 min-h-[40px] sm:min-h-0 bg-[#1E293B] hover:bg-[#2D3748] border border-[#2D3748] text-[#94A3B8] hover:text-white rounded-lg text-xs transition-colors font-mono text-center flex items-center justify-center cursor-pointer touch-manipulation active:scale-98"
                >
                  Ver Correção Salva
                </button>
              )}

              <button
                onClick={triggerCorrecao}
                disabled={loading || !hasApiKey}
                className={`w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer touch-manipulation active:scale-98 ${
                  (!hasApiKey || !texto.trim())
                    ? 'bg-[#1E293B] text-[#64748B] border border-[#2D3748] cursor-not-allowed'
                    : 'bg-[#C5A059] hover:bg-[#C5A059]/90 text-black shadow-md'
                }`}
              >
                <Send size={14} /> Solicitar Correção IA
              </button>
            </div>
          </div>

        </div>
      )}

      {/* SEÇÃO DO HISTÓRICO DE REDAÇÕES NA BASE DA PÁGINA */}
      <hr className="border-[#1E293B] my-8 no-print" />
      
      <div className="w-full bg-[#0F172A] border border-[#1E293B] rounded p-6 space-y-6 no-print">
        
        {/* Barra de Filtros e Busca */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#1E293B] pb-4">
          <div className="flex items-center gap-2">
            <FileText size={18} className="text-[#C5A059]" />
            <div>
              <h3 className="text-sm font-bold text-white font-mono uppercase tracking-wider">Histórico de Redações</h3>
              <p className="text-[10px] text-[#64748B]">Total: {historicoFiltrado.length} {historicoFiltrado.length === 1 ? 'redação' : 'redações'}</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center flex-1 md:max-w-2xl justify-end">
            {/* Barra de pesquisa */}
            <input
              type="text"
              placeholder="Pesquisar tema, banca ou concurso..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPaginaHistorico(1); // Reseta para a primeira página
              }}
              className="bg-[#0C0E12] border border-[#1E293B] rounded px-3 py-1.5 text-base sm:text-xs text-white placeholder-[#475569] focus:outline-none focus:border-[#C5A059] flex-1 min-w-0 sm:min-w-[180px]"
            />

            {/* Filtro por Banca */}
            <select
              value={filtroBanca}
              onChange={(e) => {
                setFiltroBanca(e.target.value);
                setPaginaHistorico(1);
              }}
              className="bg-[#0C0E12] border border-[#1E293B] rounded px-3 py-1.5 text-base sm:text-xs text-[#94A3B8] focus:outline-none focus:border-[#C5A059] cursor-pointer"
            >
              <option value="todas">Todas as Bancas</option>
              {bancasDisponiveis.map(b => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>

            {/* Ordenação */}
            <select
              value={ordemHistorico}
              onChange={(e) => {
                setOrdemHistorico(e.target.value);
                setPaginaHistorico(1);
              }}
              className="bg-[#0C0E12] border border-[#1E293B] rounded px-3 py-1.5 text-base sm:text-xs text-[#94A3B8] focus:outline-none focus:border-[#C5A059] cursor-pointer"
            >
              <option value="recentes">Mais Recentes</option>
              <option value="nota_max">Maior Nota</option>
              <option value="nota_min">Menor Nota</option>
            </select>
          </div>
        </div>

        {/* Grade de Cards Pagina */}
        {cardsExibidos.length === 0 ? (
          <div className="text-center py-12 text-[#64748B] text-xs bg-[#0C0E12] border border-[#1E293B] rounded-lg">
            Nenhuma redação encontrada para os filtros aplicados.
            {(searchTerm || filtroBanca !== 'todas') && (
              <button
                onClick={() => {
                  setSearchTerm('');
                  setFiltroBanca('todas');
                  setPaginaHistorico(1);
                }}
                className="mt-3 block mx-auto text-[#C5A059] hover:underline text-xs font-mono font-bold cursor-pointer"
              >
                Limpar Filtros
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {cardsExibidos.map((item) => {
              const selecionada = redacaoSelecionadaId === item.id;
              const dataFormatada = new Date(item.dataCriacao).toLocaleDateString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
              });

              const pendentes = obterRedacoesPendentes();
              const isPendente = pendentes.some(p => p.id === item.id);

              return (
                <div
                  key={item.id}
                  onClick={() => {
                    handleSelecionarRedacao(item);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`group p-4 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between h-44 ${
                    selecionada
                      ? 'bg-[#C5A059]/10 border-[#C5A059] text-white shadow-lg'
                      : 'bg-[#0C0E12] border-[#1E293B] text-[#94A3B8] hover:border-[#2D3748] hover:text-white hover:shadow-md'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono text-[#64748B]">{dataFormatada}</span>
                        {isPendente ? (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-mono text-amber-400/90 bg-amber-400/10 px-1 py-0.2 rounded border border-amber-400/20" title="Salvo localmente (pendente de envio à nuvem)">
                            <CloudOff size={10} /> Local
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-mono text-emerald-400/90 bg-emerald-400/10 px-1 py-0.2 rounded border border-emerald-400/20" title="Sincronizado na nuvem (Supabase)">
                            <Cloud size={10} /> Nuvem
                          </span>
                        )}
                      </div>
                      <button
                        onClick={(e) => handleDeletarHistorico(item.id, e)}
                        className="text-[#64748B] hover:text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-[#1E293B]"
                        title="Excluir do histórico"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <h4 className="text-xs font-bold line-clamp-2 leading-snug text-white group-hover:text-[#C5A059] transition-colors">{item.tema || 'Sem tema'}</h4>
                    <p className="text-[10px] text-[#64748B] line-clamp-1">{item.concurso} • {item.tipo}</p>
                  </div>
                  <div className="flex items-center justify-between border-t border-[#1E293B]/60 pt-3 mt-3">
                    <span className="text-[10px] font-mono font-bold bg-[#1E293B] text-[#E2E8F0] px-2 py-0.5 rounded">
                      {item.banca}
                    </span>
                    <span className={`px-2 py-0.5 rounded font-mono font-black text-xs ${
                      selecionada ? 'bg-[#C5A059] text-black' : 'bg-[#C5A059]/20 text-[#C5A059]'
                    }`}>{item.notaGlobal}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Paginação */}
        {totalPaginas > 1 && (
          <div className="flex items-center justify-center gap-3 pt-4 border-t border-[#1E293B]/60">
            <button
              onClick={() => setPaginaHistorico(prev => Math.max(1, prev - 1))}
              disabled={paginaAtualAjustada === 1}
              className="flex items-center gap-1 px-3 py-1.5 bg-[#0C0E12] border border-[#1E293B] hover:border-[#2D3748] rounded text-xs text-[#94A3B8] disabled:opacity-30 disabled:hover:border-[#1E293B] transition-colors cursor-pointer"
            >
              <ChevronLeft size={14} /> Anterior
            </button>
            <span className="text-xs font-mono text-[#64748B]">
              Página {paginaAtualAjustada} de {totalPaginas}
            </span>
            <button
              onClick={() => setPaginaHistorico(prev => Math.min(totalPaginas, prev + 1))}
              disabled={paginaAtualAjustada === totalPaginas}
              className="flex items-center gap-1 px-3 py-1.5 bg-[#0C0E12] border border-[#1E293B] hover:border-[#2D3748] rounded text-xs text-[#94A3B8] disabled:opacity-30 disabled:hover:border-[#1E293B] transition-colors cursor-pointer"
            >
              Próximo <ChevronRight size={14} />
            </button>
          </div>
        )}

      </div>
      </div>

    </div>
  );
}
