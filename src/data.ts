import { Materia, Aula, StatusAula, CicloEstudo, Simulado, LogSessao, RevisaoEspacada } from './types';
import { obterIndiceDiaHojeBrasilia } from './utils/dateUtils';
import { isLogTcuLocal, casarMateriaLog } from './utils/historicoMerger';
import { obterMetricasReconciliadasAula } from './utils/metricasConsolidadas';
import { getAuditoriaGovRealAulas } from './data/auditoriaGovReal';
import { getDirConstitucionalRealAulas } from './data/dirConstitucionalReal';
import { getContabilidadeGeralRealAulas } from './data/contabilidadeGeralReal';

// Dicionário com lista de tópicos ultra-realistas para as 17 matérias da Estratégia TCU
const TOPICOS_REALISTAS: { [sigla: string]: string[] } = {
  CEX: [
    'Entidades Fiscalizadoras Superiores (EFS). Sistemas de Controle na Administração Pública Brasileira. Controle Interno.',
    'Tribunais de contas: funções, natureza jurídica e eficácia.',
    'Aspectos constitucionais do controle da Administração.',
    'Competências na legislação e Organização constitucional dos TCs.',
    'Lei Orgânica e Regimento Interno do TCU (Parte 1).',
    'Lei Orgânica e Regimento Interno do TCU (Parte 2).',
    'Lei Orgânica e Regimento Interno do TCU (Parte 3).',
    'Lei Orgânica e Regimento Interno do TCU (Parte 4).',
    'Lei Orgânica e Regimento Interno do TCU (Parte 5).',
    'Declaração de Lima, Declaração do México e ISSAI 20.'
  ],
  AFO: [
    'Orçamento na Constituição de 1988: Plano Plurianual (PPA), Lei de Diretrizes Orçamentárias (LDO), Lei Orçamentária Anual (LOA). Orçamento público no Brasil: Títulos I, IV, V e VI.',
    'Orçamento público: Princípios orçamentários. Orçamento público no Brasil: Lei nº 4.320/1964.',
    'Leis de Créditos Adicionais. Orçamento público no Brasil: Lei nº 4.320/1964.',
    'Emendas parlamentares ao Orçamento. Plano Plurianual (PPA): estrutura, base legal, objetivos, conteúdo, tipos de programas. Lei de Diretrizes Orçamentárias (LDO): objetivos, estrutura, base legal e conteúdo, Anexos de Metas Fiscais, Anexos de Riscos Fiscais, critérios para limitação de empenho. Ciclo orçamentário: elaboração da proposta, discussão, votação e aprovação da lei de orçamento. Orçamento público no Brasil: Lei nº 4.320/1964.',
    'Orçamento público. Conceito. Técnicas orçamentárias. Natureza jurídica.',
    'Classificação da receita pública: institucional, por categorias econômicas, por fontes e classificações adicionais previstas no Manual Técnico de Orçamento - MTO. Orçamento público no Brasil: Lei nº 4.320/1964.',
    'Orçamento público no Brasil: Lei nº 4.320/1964 (Dívida ativa).',
    'Classificações orçamentárias. Orçamento público no Brasil: Lei nº 4.320/1964.',
    'Classificação da despesa pública: institucional, funcional, programática, pela natureza e classificações adicionais previstas no Manual Técnico de Orçamento - MTO.',
    'Execução orçamentária e financeira: estágios e execução da despesa pública e da receita pública.',
    'Orçamento público no Brasil: Lei nº 4.320/1964 (Restos a pagar e Despesas de exercícios anteriores. Suprimento de fundos).',
    'Programação de desembolso e mecanismos retificadores do orçamento.',
    'Sistemas de informação da Administração Pública Federal: SIAFI.',
    'Conta Única do Tesouro Nacional: conceito e previsão legal.',
    'Gestão organizacional das finanças públicas: sistema de planejamento e orçamento e de programação financeira constantes da Lei nº 10.180/2001.',
    'Plano Plurianual (PPA): estrutura, base legal, objectives, conteúdo, tipos de programas (PPA 2020-2023).',
    'Tópicos selecionados da Lei Complementar nº 101/2000 (LRF) - Parte I: princípios, conceitos, planejamento.',
    'Tópicos selecionados da Lei Complementar nº 101/2000 (LRF) - Parte II: geração de despesas.',
    'Tópicos selecionados da Lei Complementar nº 101/2000 (LRF) - Parte III: renúncia de receitas, transferências voluntárias, destinação de recursos para o setor privado, transparência da gestão fiscal, prestação de contas e fiscalização da gestão fiscal.',
    'Tópicos selecionados da Lei Complementar nº 101/2000 (LRF) - Parte IV: prestação de contas e fiscalização da gestão fiscal.'
  ],
  AUD: [
    'Conceito, evolução. Auditoria interna e externa: papéis (Conceitos iniciais de auditoria).',
    'Tópicos de Auditoria Interna.',
    'Planejamento de auditoria. Termos da auditoria e estratégia global de auditoria. Escopo do trabalho. Documentação da auditoria.',
    'Técnicas e procedimentos: inspeção documental, inspeção física, reexecução, recálculo, observação direta, entrevista/indagação, circularização, conciliação, procedimentos de revisão analítica, cruzamento eletrônico de dados.',
    'Suficiência e adequação das evidências.',
    'Métodos de amostragem aplicáveis às auditorias: por atributos e por unidade monetária. Supervisão e Controle de Qualidade.',
    'Amostragem por atributos e por unidade monetária (Aprofundamento).',
    'Auditorias de conformidade, financeira e operacional: conceitos, características e finalidades. Outros instrumentos de fiscalização: levantamento, monitoramento, acompanhamento e inspeção (Auditoria governamental: tipos, formas e instrumentos).',
    'Auditoria governamental segundo a INTOSAI. Normas internacionais para o exercício profissional da auditoria. Normas da INTOSAI: princípios fundamentais de auditoria e código de ética do setor público (ISSAIs 100, 130).',
    'Normas de auditoria do TCU (Portaria-TCU nº 280/2010). Matriz de Planejamento. Matriz de Achados e Matriz de Responsabilização.',
    'Materialidade. Avaliação dos riscos gerais do trabalho, dos riscos inerentes e de controle. Modelo de risco de auditoria. Respostas do auditor aos riscos gerais do trabalho e aos riscos de distorção relevante ou residuais (natureza, época e extensão).',
    'Técnicas para obtenção do entendimento do objeto e de seu ambiente (Controle interno).',
    'Tipos de opinião de auditoria em trabalhos de asseguração razoável.',
    'Normas para a tomada e prestação de contas dos administradores e responsáveis da Administração Pública Federal, para fins de julgamento pelo Tribunal de Contas da União (IN-TCU nº 84, de 22 de abril de 2020).',
    'Normas internacionais para o exercício profissional da auditoria (Normas do IIA).',
    'Manual de Auditoria Operacional do TCU (MAO).',
    'Trabalho de asseguração (NBC TA Estrutura Conceitual - Estrutura Conceitual para Trabalhos de Asseguração).'
  ],
  CON: [
    'Princípios fundamentais. Aplicabilidade das normas constitucionais. Normas de eficácia plena, contida e limitada. Normas programáticas.',
    'Teoria Geral dos Direitos Fundamentais.',
    'Direitos e deveres individuais e coletivos – Parte I.',
    'Direitos e deveres individuais e coletivos – Parte II.',
    'Direitos sociais.',
    'Direitos de nacionalidade.',
    'Direitos políticos.',
    'Partidos políticos.',
    'Organização político-administrativa do Estado. Estado federal brasileiro, União, estados, Distrito Federal, municípios e territórios.',
    'Administração Pública. Disposições gerais, servidores públicos.',
    'Poder Legislativo. Estrutura. Funcionamento e atribuições. Fiscalização contábil, financeira e orçamentária. Comissões Parlamentares de Inquérito (CPIs).',
    'Processo legislativo; Reforma Constitucional.',
    'Poder Executivo. Atribuições e responsabilidades do Presidente da República.',
    'Poder Judiciário. Disposições gerais. Órgãos do poder judiciário. Organização e competências. Conselho Nacional de Justiça (CNJ): composição e competências.',
    'Funções essenciais à justiça. Ministério Público e Advocacia Pública.',
    'Controle de Constitucionalidade.',
    'Constituição: conceito, classificações, normas constitucionais. (Nota: Módulo complementar/revisão).',
    'Poder constituinte originário, derivado e suas espécies.',
    'Título I da CF. Teoria dos princípios. Fundamentos, objetivos fundamentais, princípios das relações internacionais, separação de poderes, forma de governo, sistema de governo, forma de estado.',
    'Teoria dos direitos fundamentais: conceito, fundamentos, características, titularidade, aplicação, tratados internacionais de direitos humanos, fontes dos direitos fundamentais, restrições.',
    'Art. 5º da CF, parte 1: direitos à vida, liberdade, igualdade, segurança, propriedade e privacidade.',
    'Garantias processuais gerais, garantias penais, remédios constitucionais.',
    'Direitos sociais e direitos de nacionalidade (Revisão/Aprofundamento).',
    'Direitos Políticos positivos e negativos, ativos e passivos. Normas constitucionais sobre partidos políticos.',
    'Organização político-administrativa. Entes federativos. Bens Públicos. Intervenção.',
    'Repartição de competências federativas: teoria e casuística.',
    'Poder Legislativo na CF. Congresso Nacional e suas casas. Estatuto dos parlamentares. CPIs. Fiscalização contábil e financeira.',
    'Poder Executivo na CF (Módulo de aprofundamento).',
    'Disposições gerais sobre o Poder Judiciário na CF (arts. 92 a 100).',
    'Regras sobre distribuição de competências entre os órgãos jurisdicionais.',
    'Funções essenciais à Justiça: Ministério Público, Defensoria Pública, Advocacia Pública e Advocacia Privada.',
    'Controle de constitucionalidade das leis e atos normativos. Espécies de controles de validade. Espécies de inconstitucionalidade. Sistemas de controle. Controle no Brasil: difuso e concentrado. Ações de controle concentrado. Efeitos das decisões em controle de constitucionalidade.',
    'Arts. 136 a 144 da CF. Estados de emergência; forças armadas; segurança pública.',
    'Sistema Tributário na CF (arts. 145 a 162).',
    'Finanças Públicas e Orçamento (Arts. 163 a 169 da CF).',
    'Ordem Econômica e Financeira (Arts. 170 a 192 da CF).'
  ],
  ADM: [
    'Regime jurídico-administrativo. Conceito. Princípios expressos e implícitos da Administração Pública.',
    'Estado, governo e Administração Pública. Conceitos. Elementos. Direito administrativo. Conceito. Objeto. Fontes.',
    'Organização administrativa. Centralização, descentralização, concentração e desconcentração. Administração direta e indireta. Autarquias.',
    'Fundações, empresas públicas e sociedades de economia mista.',
    'Entidades paraestatais e terceiro setor: serviços sociais autônomos, entidades de apoio, organizações sociais, organizações da sociedade civil de interesse público (OSCIP).',
    'Poderes da Administração Pública. Hierárquico, disciplinar, regulamentar e de polícia. Uso e abuso do poder.',
    'Ato administrativo. Conceito, requisitos, atributos, classificação e espécies.',
    'Extinção do ato administrativo: cassação, anulação, revogação e convalidação. Decadência administrativa.',
    'Lei nº 14.133/2021 (Nova Lei de Licitações e Contratos Administrativos) - Licitações (Parte 1).',
    'Lei nº 14.133/2021 (Nova Lei de Licitações e Contratos Administrativos) - Licitações (Parte 2).',
    'Lei nº 14.133/2021 (Nova Lei de Licitações e Contratos Administrativos) - Contratos.',
    'Serviços públicos. Conceito. Elementos constitutivos. Formas de prestação e meios de execução. Delegação: concessão, permissão e autorização. Classificação. Princípios.',
    'Decreto nº 11.531/2023 (Convênios e instrumentos congêneres).',
    'Controle da Administração Pública. Controle exercido pela Administração Pública. Controle judicial. Controle legislativo.',
    'Responsabilidade civil do Estado. Evolução histórica. Responsabilidade civil do Estado no direito brasileiro. Responsabilidade por ato comissivo e omissivo do Estado. Requisitos para a demonstração da responsabilidade, excludentes e atenuantes. Reparação do dano e direito de regresso.',
    'Lei nº 8.112/1990. Provimento. Vacância. Efetividade, estabilidade e vitaliciedade.',
    'Lei nº 8.112/1990. Remuneração. Direitos e deveres.',
    'Lei nº 8.112/1990. Responsabilidade. Processo Administrativo Disciplinar (PAD).',
    'Agentes públicos. Legislação pertinente. Disposições constitucionais aplicáveis. Disposições doutrinárias. Conceito. Espécies. Cargo, emprego e função pública.',
    'Processo administrativo. Lei nº 9.784/1999.',
    'Improbidade administrativa: Lei nº 8.429/1992.',
    'Lei de Acesso à Informação (Lei nº 12.527/2011): conceitos e aplicação.',
    'Apresentação do curso. Princípios expressos e implícitos da Administração Pública. (Nota: Bloco duplicado/revisão na seleção).',
    'Estado, governo e Administração Pública. Conceitos. Elementos. Direito administrativo. Conceito. Objeto. Fontes. Regime jurídico-administrativo. Conceito.',
    'Poderes da Administração Pública. Hierárquico, disciplinar, regulamentar e de polícia. Uso e abuso do poder.',
    'Ato administrativo: conceito, requisitos, atributos, classificação.',
    'Ato administrativo: espécies. Extinção do ato administrativo: cassação, anulação, revogação e convalidação. Decadência administrativa.',
    'Organização administrativa. Centralização, descentralização, concentração e desconcentração. Administração direta e indireta. Autarquias, fundações, empresas públicas e sociedades de economia mista.',
    'Consórcios Públicos.',
    'Entidades paraestatais e terceiro setor: serviços sociais autônomos, entidades de apoio, organizações sociais, organizações da sociedade civil de interesse público.',
    'Agentes públicos. Legislação pertinente. Disposições constitucionais aplicáveis. Disposições doutrinárias. Conceito. Espécies. Cargo, emprego e função pública.',
    'Lei nº 8.112/1990. Provimento. Vacância. Efetividade, estabilidade e vitaliciedade. Remuneração. Direitos e deveres. Responsabilidade. Processo administrativo disciplinar.',
    'Licitações à luz da Lei nº 14.133/2021 - Parte I.',
    'Licitações à luz da Lei nº 14.133/2021 - Parte II.',
    'Contratos administrativos (Lei nº 14.133/2021).',
    'Sistema de Registro de Preços. Decreto nº 11.462/2023.',
    'Convênios e Contratos de Repasse. Decreto nº 11.531/2023 e Portaria Interministerial nº 33/2023.',
    'Serviços públicos. Conceito. Elementos constitutivos. Formas de prestação e meios de execução. Delegação: concessão, permissão e autorização. Classificação. Princípios.',
    'Parceria Público-Privada (PPP).',
    'Processo Administrativo (Lei nº 9.784/1999).',
    'Responsabilidade civil do Estado. Evolução histórica e aplicação no direito brasileiro (Atos comissivos, omissivos, requisitos, excludentes, atenuantes, reparação e regresso).',
    'Controle da Administração Pública. Controle exercido pela Administração Pública. Controle judicial. Controle legislativo.',
    'Improbidade administrativa: Lei nº 8.429/1992.',
    'Lei de Acesso à Informação (Lei nº 12.527/2011).',
    'Lei Anticorrupção (Lei nº 12.846/2013).',
    'Lei nº 10.973/2004 - ETEC - Encomenda Tecnológica - Artigos 19 a 21-A.'
  ],
  CPB: [
    'Contabilidade Pública: aspectos introdutórios.',
    'MCASP: Procedimentos Contábeis Orçamentários (I).',
    'MCASP: Procedimentos Contábeis Orçamentários (II).',
    'MCASP: Procedimentos Contábeis Patrimoniais (I).',
    'MCASP: Procedimentos Contábeis Patrimoniais (II).',
    'MCASP: Procedimentos Contábeis Patrimoniais (III).',
    'MCASP: Plano de Contas Aplicado ao Setor Público (PCASP).',
    'Balanço Orçamentário.',
    'Balanço Financeiro.',
    'Balanço Patrimonial.',
    'Demonstração das Variações Patrimoniais (DVP).',
    'Demonstração dos Fluxos de Caixa (DFC). Demonstração das Mutações do Patrimônio Líquido (DMPL). Notas Explicativas.',
    'Título IX da Lei nº 4.320/1964 (Sistemas de Contas).',
    'NBC TSP – Estrutura Conceitual.',
    'Tópicos das NBC TSP Vigentes (IPSAS convergidas) - Parte I.',
    'Tópicos das NBC TSP Vigentes (IPSAS convergidas) - Parte II.',
    'Tópicos da LRF (I): Relatório Resumido da Execução Orçamentária (RREO) e Relatório de Gestão Fiscal (RGF).',
    'Tópicos da LRF (II): Conceitos de dívida pública e restos a pagar, escrituração e consolidação das contas.',
    'Sistema de Contabilidade Federal: organização e competências (Lei nº 10.180/2001 e Decreto nº 6.976/2009).',
    'Noções de Informações de Custos no Setor Público.',
    'Sistema Integrado de Administração Financeira do Governo Federal (SIAFI): conceito, objetivos, usuários e segurança do sistema (princípios e instrumentos).'
  ],
  CGE: [
    'Noções Iniciais de Contabilidade.',
    'Noções Iniciais de Demonstrações Contábeis.',
    'Análise das Demonstrações Contábeis: Conceitos, cálculos, vantagens e desvantagens dos indicadores – Parte I (Retorno sobre o Capital Empregado, Alavancagem Financeira, Economic Value Added – EVA, EBITDA, Análise da Lucratividade, Análise Horizontal e Vertical, Análise de Tendências).',
    'Análise das Demonstrações Contábeis: Conceitos, cálculos, vantagens e desvantagens dos indicadores – Parte II (Indicadores de Liquidez).',
    'Análise das Demonstrações Contábeis: Conceitos, cálculos, vantagens e desvantagens dos indicadores – Parte III (Indicadores de estrutura de capital).',
    'Análise das Demonstrações Contábeis: Conceitos, cálculos, vantagens e desvantagens dos indicadores – Parte IV (Análise do Capital de Giro; Capital Circulante Líquido).',
    'Informações extraídas das Notas Explicativas.'
  ],
  TI: [
    'Dados estruturados e não estruturados. Dados abertos. Coleta, tratamento, armazenamento, integração e recuperação de dados. Processos de ETL.',
    'Representação de dados numéricos, textuais e estruturados; aritmética computacional. Representação de dados espaciais para georeferenciamento e geosensoriamento. Formatos e tecnologias: XML, JSON, CSV.',
    'Introdução conceitual/leitura de apoio (Tema não explícito no edital - Pré-requisito).',
    'Bancos de dados relacionais: teoria e implementação.',
    'Normalização de Bancos de Dados.',
    'Uso do SQL como DDL, DML, DCL. Processamento de transações.',
    'Introdução conceitual/leitura de apoio II (Tema não explícito no edital - Pré-requisito).',
    'Exploração de dados: conceituação e características. Noções do modelo CRISP-DM. Técnicas para pré-processamento de dados. Técnicas e tarefas de mineração de dados. Classificação. Regras de associação. Análise de agrupamentos (clusterização). Detecção de anomalias. Modelagem preditiva.',
    'Conceitos de PLN (Processamento de Linguagem Natural): semântica vetorial, redução de dimensionalidade, modelagem de tópicos latentes, classificação de textos, análise de sentimentos, representações com n-gramas.',
    'Conceitos de ML (Machine Learning): fontes de erro em modelos preditivos, validação e avaliação de modelos preditivos, underfitting, overfitting e técnicas de regularização, otimização de hiperparâmetros, separabilidade de dados, redução da dimensionalidade. Modelos lineares, árvores de decisão, redes neurais feed-forward, classificador Naive Bayes.',
    'Linguagem Python: sintaxe, variáveis, tipos de dados e estruturas de controle de fluxo. Estruturas de dados, funções e arquivos.',
    'Bibliotecas Python: NLTK, TensorFlow, Pandas, NumPy, Arrow, Scikit-Learn, SciPy.',
    'Noções da Linguagem R: Sintaxe, tipos de dados, operadores, comandos de repetição, estruturas de dados, gráficos, Data frames. Tidyverse.',
    'Lei de Acesso à Informação (Lei nº 12.527/2011): conceitos e aplicação.',
    'Lei nº 13.709/2018 - Lei Geral de Proteção de Dados Pessoais (LGPD).',
    'Segurança da informação: Confidencialidade, integridade, availability, autenticidade e não repúdio. Políticas de segurança. Políticas de classificação da informação. Sistemas de gestão de segurança da informação. Tratamento de incidentes de segurança.',
    'Pareamento de dados (Record Linkage): Processo e etapas. Classificação. Qualidade de dados pareados. Análise de dados pareados.'
  ],
  ECO: [
    'Conceitos introdutórios: oferta, demanda e equilíbrio.',
    'Conceitos introdutórios: elasticidades.',
    'Introdução às estruturas de mercado: teoria da produção.',
    'Introdução às estruturas de mercado: teoria dos custos.',
    'Estrutura de mercado: concorrência perfeita.',
    'Estrutura de mercado: monopólio.',
    'Estrutura de mercado: concorrência monopolística e oligopólio.',
    'Falhas de mercado: externalidades, bens públicos, assimetria de informação (seleção adversa e perigo moral).',
    'Introdução à Macroeconomia: o sistema de contas nacionais e as identidades macroeconômicas básicas. Produto agregado e os problemas de mensuração. Produto nominal x produto real.',
    'Balanço de pagamentos.',
    'Contas do sistema monetário.',
    'O modelo keynesiano básico: o multiplicador e o papel dos gastos do governo.',
    'O modelo IS/LM: impactos das políticas monetária e fiscal.',
    'Políticas macroeconômicas em diferentes regimes cambiais.',
    'O financiamento do setor público no Brasil. A avaliação do gasto público.',
    'Conceitos de regulação, desregulação e re-regulação. Teoria econômica de indústrias reguladas. Regulação e formação de preços para estruturas de mercado de concorrência imperfeita. Conceitos básicos sobre regimes tarifários. Tarifação por custo de serviço. Tarifação por preço teto. Regulação por incentivos. Regulação para competição.'
  ],
  POR: [
    'Ortografia. Acentuação gráfica.',
    'Morfologia: reconhecimento, emprego e sentido das classes gramaticais I – artigo, substantivo, adjetivo, numeral, advérbio, interjeição. Mecanismos de flexão dos nomes.',
    'Morfologia: reconhecimento, emprego e sentido das classes gramaticais II - preposição e conjunção.',
    'Morfologia: reconhecimento, emprego e sentido das classes gramaticais III - pronomes. Padrões gerais de colocação pronominal no português.',
    'Morfologia: reconhecimento, emprego e sentido das classes gramaticais III – verbo. Emprego de tempos e modos dos verbos em português. Mecanismos de flexão dos verbs.',
    'Morfologia: correção e vozes verbais.',
    'Morfologia: processos de formação de palavras.',
    'Sintaxe: frase e oração; termos da oração.',
    'Sintaxe: processos de coordenação e subordinação.',
    'Pontuação.',
    'Concordância nominal e verbal.',
    'Transitividade e regência de nomes e verbos. Emprego do sinal indicativo de crase.',
    'Mecanismos de coesão textual. Reescrita de frases: substituição, deslocamento, paralelismo.',
    'Semântica: sentido e emprego dos vocábulos; campos semânticos. Figuras de linguagem.',
    'Elementos de construção do texto e seu sentido: gênero do texto (literário e não literário, narrativo, descritivo e argumentativo); interpretação e organização interna.',
    'Variação linguística: norma culta.',
    'Resumo da matéria.'
  ],
  ING: [
    'Interpretação de textos, Cognatos e Resolução de Provas.',
    'Substantivos, Artigos, Pronomes, Preposições e Resolução de Provas.',
    'Adjetivos, Advérbios, Afixos e Resolução de Provas.',
    'Verbos Frasais e Resolução de provas.',
    'Tempos Verbais (Parte 1) e Resolução de Provas.',
    'Tempos Verbais (Parte 2) e Resolução Provas.',
    'Expressões (Idioms) e Resolução de Provas.',
    'Resolução Geral de Provas.'
  ],
  RLM: [
    'Frações. Razões e proporções. Escala. Proporcionalidade.',
    'Regra de Três Simples e Compostas.',
    'Porcentagem.',
    'Juros simples.',
    'Juros composto.',
    'Taxas.',
    'Operações de Desconto.',
    'Equivalência de capitais.',
    'Análise de investimentos.',
    'Sistemas de Amortização - SAC.',
    'Sistemas de Amortização (Francês, Misto e Americano).'
  ],
  EST: [
    'Apresentação de dados.',
    'Medidas de Posição: Médias.',
    'Medidas Separatrizes ou Quantis.',
    'Medidas de Posição: Moda.',
    'Medidas de Variabilidade ou Dispersão.',
    'Aula resumo de probabilidade e análise combinatória.',
    'Variáveis Aleatórias Discretas - Distribuições.',
    'Distribuições Discretas de Probabilidade.',
    'Variáveis Aleatórias Contínuas - Distribuições Contínuas.',
    'Teoria da Amostragem / Estimação Pontual e Intervalar.',
    'Testes de Hipóteses.',
    'Análise de Regressão Linear Simples.',
    'Análise multivariada: análise de variância (ANOVA).',
    'Análise multivariada: análise de regressão múltipla.',
    'Análise multivariada: Análise de Agrupamentos (Cluster), Análise de Componentes Principais (PCA), Análise Fatorial.',
    'Séries Temporais.'
  ],
  CIV: [
    'Lei de Introdução às Normas do Direito Brasileiro (LINDB). Vigência, aplicação, obrigatoriedade, interpretação e integração das leis. Conflito das leis no tempo. Eficácia das leis no espaço.',
    'Pessoas naturais. Conceito. Início da pessoa natural. Personalidade. Capacidade. Direitos da personalidade. Domicílio.',
    'Pessoas jurídicas. Disposições Gerais. Constituição. Extinção. Sociedades de fato. Associações. Fundações. Domicílio.',
    'Bens imóveis, móveis e públicos.',
    'Fato jurídico. Negócio jurídico. Disposições gerais. Invalidade.',
    'Prescrição e Decadência. Disposições gerais.',
    'Obrigações. Características.',
    'Adimplemento pelo pagamento. Inadimplemento das obrigações - disposições gerais e mora.',
    'Contratos. Princípios. Contratos em geral. Disposições gerais.',
    'Responsabilidade civil objetiva e subjetiva. Obrigação de indenizar. Dano material.',
    'Lei nº 13.709/2018 - Lei Geral de Proteção de Dados Pessoais (LGPD).'
  ],
  CPC: [
    'Princípios do processo. Princípio do devido processo legal. Princípios do contraditório, da ampla defesa e do juiz natural.',
    'Jurisdição. Ação. Condições da ação. Classificação.',
    'Atos judiciais. Despachos, decisões interlocutórias e sentenças.',
    'Sentenças. Coisa julgada material.',
    'Controle judicial dos atos administrativos.',
    'Processo Estrutural. Problema Estrutural. Decisão Estrutural.'
  ],
  PEN: [
    'Lei Anticorrupção (Lei nº 12.846/2013).',
    'Lei nº 12.850/2013 (Crime organizado).',
    'Lei nº 9.613/1998 (Crimes de lavagem de dinheiro).',
    'Lei nº 13.869/2019 (Lei de abuso de autoridade).',
    'Decreto-Lei nº 2.848/1940 - Crimes contra a Administração Pública (Parte I).',
    'Decreto-Lei nº 2.848/1940 - Crimes contra a Administração Pública (Parte II).',
    'Decreto-Lei nº 2.848/1940 - Crimes contra a Administração Pública (Parte III).',
    'Decreto-Lei nº 2.848/1940 - Crimes contra a Administração Pública (Parte IV).',
    'Convenção de Mérida (Decreto nº 5.687/2006) e Convenção de Palermo (Decreto nº 5.015/2004).'
  ],
  PUB: [
    'Administração Pública do modelo racional-legal ao paradigma pós-burocrático (Parte I).',
    'Administração Pública do modelo racional-legal ao paradigma pós-burocrático (Parte II).',
    'Accountability. Governabilidade e governança. Princípios de governança pública.',
    'Transparência da administração pública. Controle social e cidadania.',
    'Governo eletrônico.',
    'Gestão por resultados na produção de serviços públicos.',
    'Intermediação de interesses (clientelismo, corporativismo e neocorporativismo).',
    'Processos participativos de gestão pública: conselhos de gestão, orçamento participativo, parceria entre governo e sociedade.',
    'Mudanças institucionais. Conselhos, Organizações Sociais (OS), Organização da Sociedade Civil de Interesse Público (OSCIP), agência reguladora, agência executiva, consórcios públicos.',
    'Políticas públicas. O ciclo das políticas públicas (construção de agenda, formulação da política, processo decisório, implementação e avaliação).',
    'As políticas públicas no Estado brasileiro contemporâneo. Descentralização e democracia. Participação, atores sociais e controle social. Gestão local, cidadania e equidade social. Corrupção e políticas públicas: fatores que influenciam a incidência de corrupção e fatores que promovem a qualidade das políticas públicas.',
    'Gestão de Pessoas por Competências.',
    'Planejamento nas organizações públicas. O ciclo do planejamento (análise do ambiente, objetivos estratégicos, missão, visão, valores). O ciclo do planejamento em organizações (PDCA). Referencial Estratégico das Organizações. Análise de ambiente interno e externo. Ferramentas de análise de ambiente: análise SWOT, análise de cenários, matriz GUT (Parte I).',
    'Planejamento nas organizações públicas (Parte II).',
    'Indicadores de desempenho. Tipos de indicadores. Variáveis componentes dos indicadores.',
    'Gestão por resultados na produção de serviços públicos (Empreendedorismo governamental).'
  ]
};

// Mapeamento de Cores e Nomes
export const INFO_MATERIAS_17: { [id: string]: { nome: string; sigla: string; cor: string } } = {
  controle_externo: { nome: 'Controle Externo', sigla: 'CEX', cor: '#2563eb' },
  afo_dir_financeiro: { nome: 'AFO e Direito Financeiro', sigla: 'AFO', cor: '#059669' },
  auditoria_gov: { nome: 'Auditoria Governamental', sigla: 'AUD', cor: '#7c3aed' },
  dir_constitucional: { nome: 'Direito Constitucional', sigla: 'CON', cor: '#dc2626' },
  dir_administrativo: { nome: 'Direito Administrativo', sigla: 'ADM', cor: '#d97706' },
  contabilidade_publica: { nome: 'Contabilidade Pública (MCASP)', sigla: 'CPB', cor: '#0d9488' },
  contabilidade_geral: { nome: 'Contabilidade Geral', sigla: 'CGE', cor: '#4f46e5' },
  analise_dados_ti: { nome: 'Análise de Dados e TI', sigla: 'TI', cor: '#0891b2' },
  economia_setor_p: { nome: 'Economia e Finanças Públicas', sigla: 'ECO', cor: '#4b5563' },
  portugues_redacao: { nome: 'Língua Portuguesa', sigla: 'POR', cor: '#db2777' },
  lingua_inglesa: { nome: 'Língua Inglesa', sigla: 'ING', cor: '#0ea5e9' },
  raciocinio_logico: { nome: 'Raciocínio Lógico e Mat. Financeira', sigla: 'RLM', cor: '#84cc16' },
  estatistica: { nome: 'Estatística', sigla: 'EST', cor: '#8b5cf6' },
  direito_civil: { nome: 'Direito Civil', sigla: 'CIV', cor: '#f43f5e' },
  direito_processual_civil: { nome: 'Direito Processual Civil', sigla: 'CPC', cor: '#d946ef' },
  direito_penal: { nome: 'Direito Penal', sigla: 'PEN', cor: '#10b981' },
  administracao_publica: { nome: 'Administração Pública', sigla: 'PUB', cor: '#f97316' }
};

// Registro de tópicos específicos cadastrados detalhadamente
const TOPICOS_ESPECIFICOS_CADASTRADOS: Record<string, { topicos: any[]; tags?: string[]; sumarioRaw?: string }> = {
  CEX_01: {
    tags: ["controle externo", "efs", "intosai", "controle interno"],
    topicos: [
      {
        id: "topico_1_1_hzkws",
        tags: ["conceito", "controleexterno"],
        ordem: 1,
        titulo: "Controle Externo - Conceitos Iniciais e Introdução",
        concluido: false,
        paginaFim: 10,
        paginaInicio: 6
      },
      {
        id: "topico_1_2_mv3e4",
        tags: ["classificacao", "tiposdecontrole"],
        ordem: 2,
        titulo: "Classificação do Controle da Administração Pública",
        concluido: false,
        paginaFim: 35,
        paginaInicio: 11
      },
      {
        id: "topico_1_3_rtmf4",
        tags: ["efs", "intosai"],
        ordem: 3,
        titulo: "Entidades Fiscalizadoras Superiores (EFS)",
        concluido: false,
        paginaFim: 48,
        paginaInicio: 36
      },
      {
        id: "topico_1_4_q9tia",
        tags: ["controleinterno", "cf88"],
        ordem: 4,
        titulo: "Controle Interno na Administração Pública",
        concluido: false,
        paginaFim: 106,
        paginaInicio: 94
      }
    ],
    sumarioRaw: "# Aula 01: Aula 01 - Entidades Fiscalizadoras Superiores (EFS). Sistemas de Controle na Administração Pública Brasileira. Controle Interno.\nTags gerais: controle externo, efs, intosai, controle interno\n\n- [Páginas 6-10] Controle Externo - Conceitos Iniciais e Introdução #conceito #controleexterno\n- [Páginas 11-35] Classificação do Controle da Administração Pública #classificacao #tiposdecontrole\n- [Páginas 36-48] Entidades Fiscalizadoras Superiores (EFS) #efs #intosai\n- [Páginas 94-106] Controle Interno na Administração Pública #controleinterno #cf88"
  }
};

// Gerador inteligente de tópicos a partir do título do edital/estratégia
function gerarTopicosPadraoParaAula(sigla: string, numero: number, tituloCompleto: string) {
  const chave = `${sigla}_${numero.toString().padStart(2, '0')}`;
  if (TOPICOS_ESPECIFICOS_CADASTRADOS[chave]) {
    return TOPICOS_ESPECIFICOS_CADASTRADOS[chave];
  }

  // Segmenta o título temático em tópicos claros
  const segmentos = tituloCompleto
    .split(/\.\s+|\s*;\s*|\s*–\s*|\s*-\s*/)
    .map(s => s.trim().replace(/^parte\s+\w+/i, '').trim())
    .filter(s => s.length > 3 && !/^aula\s+\d+/i.test(s));

  const partes = segmentos.length > 0 ? segmentos : [tituloCompleto];
  let pagAtual = 1;
  const paginasPorTopico = Math.max(10, Math.floor(60 / partes.length));

  const topicos = partes.map((parte, idx) => {
    const inicio = pagAtual;
    const fim = idx === partes.length - 1 ? Math.max(pagAtual + paginasPorTopico, 50) : pagAtual + paginasPorTopico;
    pagAtual = fim + 1;
    const tagWord = parte
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 15);
    return {
      id: `topico_${numero}_${idx + 1}_${sigla.toLowerCase()}`,
      ordem: idx + 1,
      titulo: parte,
      paginaInicio: inicio,
      paginaFim: fim,
      tags: tagWord ? [tagWord] : [],
      concluido: false
    };
  });

  const tags = topicos.flatMap(t => t.tags).filter(Boolean);
  const sumarioRaw = `# Aula ${numero.toString().padStart(2, '0')}: ${tituloCompleto}\n` +
    topicos.map(t => `- [Páginas ${t.paginaInicio}-${t.paginaFim}] ${t.titulo}${t.tags.length > 0 ? ' #' + t.tags.join(' #') : ''}`).join('\n');

  return { topicos, tags, sumarioRaw };
}

// Gerador sistemático de Aulas
function gerarAulasParaMateria(sigla: string): Aula[] {
  if (sigla === 'AUD') {
    return getAuditoriaGovRealAulas();
  }
  if (sigla === 'CON') {
    return getDirConstitucionalRealAulas();
  }
  if (sigla === 'CGE') {
    return getContabilidadeGeralRealAulas();
  }
  const titulos = TOPICOS_REALISTAS[sigla] || [];
  return titulos.map((titulo, idx) => {
    const numero = idx + 1;
    const id = `${sigla}_${numero.toString().padStart(2, '0')}`;
    let professor: string | undefined;
    let modulo: string | undefined;

    if (sigla === 'CON') {
      if (numero <= 15) {
        professor = 'Prof. Fábio Ramos';
        modulo = 'Fábio Ramos';
      } else {
        professor = 'Prof. João Trindade';
        modulo = 'João Trindade';
      }
    } else if (sigla === 'ADM') {
      if (numero <= 22) {
        professor = 'Prof. Herbert Almeida';
        modulo = 'Herbert Almeida';
      } else {
        professor = 'Prof. Antônio Daud Jr';
        modulo = 'Antônio Daud Jr';
      }
    }

    const { topicos, tags, sumarioRaw } = gerarTopicosPadraoParaAula(sigla, numero, titulo);

    return {
      id,
      numero,
      titulo: `Aula ${numero.toString().padStart(2, '0')} - ${titulo}`,
      status: StatusAula.NaoIniciado,
      questoesResolvidas: 0,
      questoesAcertadas: 0,
      questoesErradas: 0,
      horasEstudadas: 0,
      professor,
      modulo,
      topicos,
      tags,
      sumarioRaw
    };
  });
}

// 17 MATÉRIAS OFICIAIS
export const MATERIAS_PADRAO: Materia[] = Object.keys(INFO_MATERIAS_17).map(id => {
  const info = INFO_MATERIAS_17[id];
  const defaultMeta = ['CEX', 'AFO', 'AUD'].includes(info.sigla) ? 95 : 90;
  return {
    id,
    nome: info.nome,
    sigla: info.sigla,
    cor: info.cor,
    aulas: gerarAulasParaMateria(info.sigla),
    metaAcertos: defaultMeta
  };
});

// CICLO INTEGRADO PARA AS 17 DISCIPLINAS
export const CICLO_PADRAO: CicloEstudo = {
  id: 'ciclo_superestrategico_completo',
  nome: 'Ciclo Estratégia Completo (17 Disciplinas)',
  itens: Object.keys(INFO_MATERIAS_17).map((id, idx) => ({
    id: `ic_${idx + 1}`,
    materiaId: id,
    tempoMinutos: 90,
    Ordem: idx + 1
  })),
  itemAtualIndice: 0
};

// Histórico inicial de simulados (limpo por padrão para não injetar questões fictícias)
export const SIMULADOS_ESTATICOS: Simulado[] = [];

// Dados Iniciais de Revisão (limpo por padrão)
export const REVISOES_MOCK: RevisaoEspacada[] = [];

// Histórico Inicial de Sessões (limpo por padrão)
export const HISTORICO_MOCK: LogSessao[] = [];

// Função para migrar chaves de localStorage do prefixo legado 'tcu_' para 'superestrategico_'
function migrateLocalStorageKeys() {
  try {
    const keysToMigrate: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('tcu_')) {
        keysToMigrate.push(key);
      }
    }
    keysToMigrate.forEach(key => {
      const val = localStorage.getItem(key);
      if (val !== null) {
        const newKey = key.replace('tcu_', 'superestrategico_');
        // Só migra se a chave nova ainda não existir (não sobrescreve dados mais recentes)
        if (!localStorage.getItem(newKey)) {
          localStorage.setItem(newKey, val);
        }
        localStorage.removeItem(key);
      }
    });
  } catch (e) {
    console.error("Erro na migração de localStorage keys:", e);
  }
}

// Função auxiliar para validar, completar e mesclar as matérias do usuário com as matérias padrão
export const MATERIAS_ALIASES: Record<string, string> = {
  dir_const: 'dir_constitucional',
  const: 'dir_constitucional',
  dir_adm: 'dir_administrativo',
  adm: 'dir_administrativo',
  aud: 'auditoria_gov',
  afo: 'afo_dir_financeiro',
  cex: 'controle_externo',
  cpb: 'contabilidade_publica',
  cge: 'contabilidade_geral',
  ti: 'analise_dados_ti',
  eco: 'economia_setor_p',
  por: 'portugues_redacao',
  ing: 'lingua_inglesa',
  rlm: 'raciocinio_logico',
  est: 'estatistica',
  dir_civil: 'direito_civil',
  civ: 'direito_civil',
  dir_processual_civil: 'direito_processual_civil',
  dir_proc_civil: 'direito_processual_civil',
  cpc: 'direito_processual_civil',
  dir_penal: 'direito_penal',
  pen: 'direito_penal',
  adm_publica: 'administracao_publica',
  pub: 'administracao_publica'
};

export function ajustarEMesclarMaterias(userMaterias: Materia[] | null | undefined): Materia[] {
  if (!userMaterias || !Array.isArray(userMaterias) || userMaterias.length === 0) {
    return MATERIAS_PADRAO;
  }
  try {
    const defaultMateriaIds = new Set(MATERIAS_PADRAO.map(m => m.id));
    const defaultSiglas = new Set(MATERIAS_PADRAO.map(m => m.sigla?.toUpperCase()).filter(Boolean));
    const matchedUserMateriaIds = new Set<string>();

    const materiasPadraoMapeadas = MATERIAS_PADRAO.map(defaultMat => {
      const userMat = userMaterias.find(m => 
        m && (
          m.id === defaultMat.id || 
          MATERIAS_ALIASES[m.id] === defaultMat.id || 
          (m.sigla && defaultMat.sigla && m.sigla.toUpperCase() === defaultMat.sigla.toUpperCase())
        )
      );
      if (!userMat) {
        return defaultMat;
      }
      matchedUserMateriaIds.add(userMat.id);

      // Migração automática de Auditoria Governamental (AUD) da grade antiga (sem AUD_00) para a grade real do PDF (16 aulas)
      if (defaultMat.id === 'auditoria_gov' && !userMat.aulas?.some(a => a.id === 'AUD_00')) {
        return {
          ...defaultMat,
          metaAcertos: userMat.metaAcertos ?? defaultMat.metaAcertos,
          gradeCustomizada: true
        };
      }

      // Migração automática de Direito Constitucional (CON) da grade antiga (sem CON_00) para a grade real dos 2 professores (35 aulas)
      if (defaultMat.id === 'dir_constitucional' && !userMat.aulas?.some(a => a.id === 'CON_00')) {
        return {
          ...defaultMat,
          metaAcertos: userMat.metaAcertos ?? defaultMat.metaAcertos,
          gradeCustomizada: true
        };
      }

      // Se o aluno substituiu a grade desta matéria pela grade real do PDF/NotebookLM, preserva as aulas customizadas sem reinjetar placeholders antigos
      if (userMat.gradeCustomizada && Array.isArray(userMat.aulas) && userMat.aulas.length > 0) {
        return {
          metaAcertos: defaultMat.metaAcertos,
          ...userMat,
          id: defaultMat.id,
          sigla: defaultMat.sigla,
          nome: defaultMat.nome,
          cor: defaultMat.cor,
          aulas: userMat.aulas
        };
      }

      // Preservando o status de progresso das aulas que o usuário já estudou e dados customizados (com merge de contadores por tópico)
      const aulasConcatenadas = defaultMat.aulas.map(defaultAula => {
        const userAula = userMat.aulas?.find(a => 
          a.id === defaultAula.id || 
          a.numero === defaultAula.numero
        );
        if (!userAula) return defaultAula;

        let mergedTopicos = (userAula.topicos && userAula.topicos.length > 0)
          ? userAula.topicos
          : (defaultAula.topicos && defaultAula.topicos.length > 0 ? defaultAula.topicos : undefined);

        if (userAula.topicos && userAula.topicos.length > 0 && defaultAula.topicos && defaultAula.topicos.length > 0) {
          const defTopMap = new Map<string, any>();
          defaultAula.topicos.forEach((dt: any) => {
            if (dt && dt.id) defTopMap.set(dt.id, dt);
            if (dt && dt.ordem !== undefined) defTopMap.set(`ord:${dt.ordem}`, dt);
          });
          mergedTopicos = userAula.topicos.map((ut: any) => {
            const dt = (ut && ut.id && defTopMap.get(ut.id)) || (ut && ut.ordem !== undefined && defTopMap.get(`ord:${ut.ordem}`));
            if (!dt) return ut;
            const ac = Math.max(ut.questoesAcertadas || 0, dt.questoesAcertadas || 0);
            const er = Math.max(ut.questoesErradas || 0, dt.questoesErradas || 0);
            const res = Math.max(ut.questoesResolvidas || 0, dt.questoesResolvidas || 0, ac + er);
            return {
              ...dt,
              ...ut,
              concluido: Boolean(ut.concluido),
              questoesResolvidas: res > 0 ? res : undefined,
              questoesAcertadas: res > 0 ? ac : undefined,
              questoesErradas: res > 0 ? er : undefined
            };
          });
        }

        return {
          ...defaultAula,
          ...userAula,
          id: defaultAula.id,
          numero: defaultAula.numero,
          titulo: userAula.titulo || defaultAula.titulo,
          professor: userAula.professor || defaultAula.professor,
          modulo: userAula.modulo || defaultAula.modulo,
          topicos: mergedTopicos,
          tags: (userAula.tags && userAula.tags.length > 0) ? userAula.tags : defaultAula.tags,
          sumarioRaw: userAula.sumarioRaw || defaultAula.sumarioRaw
        };
      });

      // Preservar aulas customizadas criadas pelo usuário que não constem nas aulas padrão (com deduplicação)
      const defaultAulasIds = new Set(defaultMat.aulas.map(a => a.id));
      const defaultAulasNums = new Set(defaultMat.aulas.map(a => a.numero));
      const userAulasExtrasRaw = (userMat.aulas || []).filter(a => 
        !defaultAulasIds.has(a.id) && !defaultAulasNums.has(a.numero)
      );
      const seenExtraIds = new Set<string>();
      const seenExtraNums = new Set<number>();
      const userAulasExtras: Aula[] = [];
      for (const a of userAulasExtrasRaw) {
        if (!a) continue;
        if (a.id && seenExtraIds.has(a.id)) continue;
        if (a.numero !== undefined && seenExtraNums.has(a.numero)) continue;
        if (a.id) seenExtraIds.add(a.id);
        if (a.numero !== undefined) seenExtraNums.add(a.numero);
        userAulasExtras.push(a);
      }

      return {
        metaAcertos: defaultMat.metaAcertos,
        ...userMat,
        id: defaultMat.id, // Preserva ID canônico mesmo se veio de alias legado (ex: dir_const -> dir_constitucional)
        sigla: defaultMat.sigla,
        nome: defaultMat.nome,
        cor: defaultMat.cor,
        aulas: [...aulasConcatenadas, ...userAulasExtras]
      };
    });

    // Preservar matérias customizadas criadas pelo usuário que não estejam em MATERIAS_PADRAO (com deduplicação)
    const seenMateriaIds = new Set<string>(defaultMateriaIds);
    for (const [aliasKey, canonicalId] of Object.entries(MATERIAS_ALIASES)) {
      if (defaultMateriaIds.has(canonicalId)) {
        seenMateriaIds.add(aliasKey);
      }
    }
    const materiasExtras: Materia[] = [];
    for (const m of userMaterias) {
      if (!m || !m.id) continue;
      if (matchedUserMateriaIds.has(m.id)) continue;
      if (seenMateriaIds.has(m.id)) continue;
      if (MATERIAS_ALIASES[m.id] && defaultMateriaIds.has(MATERIAS_ALIASES[m.id])) continue;
      if (m.sigla && defaultSiglas.has(m.sigla.toUpperCase())) continue;
      seenMateriaIds.add(m.id);
      materiasExtras.push(m);
    }

    return [...materiasPadraoMapeadas, ...materiasExtras];
  } catch (e) {
    console.error("Erro ao mesclar materias:", e);
    return MATERIAS_PADRAO;
  }
}

export interface ResumoAulaLinhaDoTempo {
  aula: Aula;
  logsCount: number;
  ultimaData: string | null;
  ultimoTipo: string | null;
  minutosTotais: number;
  questoesResolvidas: number;
  questoesAcertadas: number;
  questoesErradas: number;
  aproveitamento: number | null;
  concluida: boolean;
  emAndamento: boolean;
  totalTopicosAula: number;
  topicosConcluidosAula: number;
  topicosRestantesAula: number;
  percentualTopicosAula: number;
}

export interface LinhaDoTempoAulasMateria {
  aulasEstudadas: ResumoAulaLinhaDoTempo[];
  ultimaAulaEstudada: ResumoAulaLinhaDoTempo | null;
  aulaAtual: Aula | null;
  aulaAtualResumo: ResumoAulaLinhaDoTempo | null;
  aulasFuturas: Aula[];
  proximaAulaFutura: Aula | null;
  totalAulas: number;
  totalConcluidas: number;
  totalEstudadas: number;
  totalTopicos: number;
  topicosConcluidos: number;
  topicosRestantes: number;
  percentualTopicos: number;
}

export function obterLinhaDoTempoAulas(
  materia: Materia | null | undefined,
  historico: LogSessao[] = [],
  aulaVinculadaId?: string
): LinhaDoTempoAulasMateria {
  if (!materia || !Array.isArray(materia.aulas) || materia.aulas.length === 0) {
    return {
      aulasEstudadas: [],
      ultimaAulaEstudada: null,
      aulaAtual: null,
      aulaAtualResumo: null,
      aulasFuturas: [],
      proximaAulaFutura: null,
      totalAulas: 0,
      totalConcluidas: 0,
      totalEstudadas: 0,
      totalTopicos: 0,
      topicosConcluidos: 0,
      topicosRestantes: 0,
      percentualTopicos: 0
    };
  }

  // Tríade de Isolamento: apenas logs formais do TCU Local pertencentes à disciplina alimentam a linha do tempo do edital
  const logsMateria = (historico || []).filter(h => isLogTcuLocal(h) && casarMateriaLog(materia, h.materiaId));

  const resumos: ResumoAulaLinhaDoTempo[] = materia.aulas.map(aula => {
    const logsAula = logsMateria.filter(l => l.aulaId === aula.id);
    let ultimoLog: LogSessao | null = null;
    for (const lg of logsAula) {
      if (!ultimoLog || new Date(lg.data || 0).getTime() >= new Date(ultimoLog.data || 0).getTime()) {
        ultimoLog = lg;
      }
    }

    const minHist = logsAula.reduce((acc, l) => acc + (Number(l.duracaoMinutos) || 0), 0);
    const minAula = Math.round((Number(aula.horasEstudadas) || 0) * 60);
    const minutosTotais = Math.max(minHist, minAula);

    const metricasAula = obterMetricasReconciliadasAula(aula, logsMateria);
    const questoesResolvidas = metricasAula.questoesResolvidas;
    const questoesAcertadas = metricasAula.questoesAcertadas;
    const questoesErradas = metricasAula.questoesErradas;
    const aproveitamento = questoesResolvidas > 0 ? metricasAula.taxaAcerto : null;

    // Regra de Integridade Unificada (ACH-F5-03 & ACH-F8-01/02):
    // Se o aluno iniciou a marcação individual de subtópicos ou registrou questões em subtópicos e ainda restam subtópicos pendentes, a aula segue Em Andamento.
    const temAlgumTopicoAtivo = Boolean(
      aula.topicos &&
      aula.topicos.length > 0 &&
      aula.topicos.some(t => Boolean(t.concluido) || (Number(t.questoesResolvidas) || 0) > 0 || (Number(t.questoesAcertadas) || 0) > 0 || (Number(t.questoesErradas) || 0) > 0)
    );
    const temTopicosParciaisPendentes = Boolean(
      aula.topicos &&
      aula.topicos.length > 0 &&
      temAlgumTopicoAtivo &&
      aula.topicos.some(t => !t.concluido)
    );
    const temAlgumTopicoConcluido = Boolean(aula.topicos && aula.topicos.length > 0 && aula.topicos.some(t => t.concluido));
    const concluida = (aula.status === StatusAula.Concluido) && !temTopicosParciaisPendentes;
    const emAndamento =
      !concluida &&
      (aula.status !== StatusAula.NaoIniciado ||
        temTopicosParciaisPendentes ||
        temAlgumTopicoConcluido ||
        temAlgumTopicoAtivo ||
        logsAula.length > 0 ||
        minutosTotais > 0 ||
        questoesResolvidas > 0 ||
        (aula.progressoPercentual !== undefined && aula.progressoPercentual > 0) ||
        (aula.paginasLidas !== undefined && aula.paginasLidas > 0));

    const totalTopicosAula = Array.isArray(aula.topicos) ? aula.topicos.length : 0;
    const topicosMarcadosCount = Array.isArray(aula.topicos) ? aula.topicos.filter(t => Boolean(t.concluido)).length : 0;
    const topicosConcluidosAula = concluida ? totalTopicosAula : topicosMarcadosCount;
    const topicosRestantesAula = Math.max(0, totalTopicosAula - topicosConcluidosAula);
    const percentualTopicosAula = totalTopicosAula > 0
      ? Math.round((topicosConcluidosAula / totalTopicosAula) * 100)
      : (concluida ? 100 : 0);

    return {
      aula,
      logsCount: logsAula.length,
      ultimaData: ultimoLog?.data || aula.dataConclusao || null,
      ultimoTipo: ultimoLog?.tipo || null,
      minutosTotais,
      questoesResolvidas,
      questoesAcertadas,
      questoesErradas,
      aproveitamento,
      concluida,
      emAndamento,
      totalTopicosAula,
      topicosConcluidosAula,
      topicosRestantesAula,
      percentualTopicosAula
    };
  });

  const aulasEstudadas = resumos.filter(r => r.concluida || r.emAndamento);

  let ultimaAulaEstudada: ResumoAulaLinhaDoTempo | null = null;
  for (const r of aulasEstudadas) {
    if (!ultimaAulaEstudada) {
      ultimaAulaEstudada = r;
    } else {
      const tA = r.ultimaData ? new Date(r.ultimaData).getTime() : 0;
      const tB = ultimaAulaEstudada.ultimaData ? new Date(ultimaAulaEstudada.ultimaData).getTime() : 0;
      if (tA > tB || (tA === tB && r.aula.numero >= ultimaAulaEstudada.aula.numero)) {
        ultimaAulaEstudada = r;
      }
    }
  }

  const pendentes = resumos.filter(r => !r.concluida);
  let aulaAtualResumo: ResumoAulaLinhaDoTempo | null = null;

  if (aulaVinculadaId) {
    aulaAtualResumo = pendentes.find(r => r.aula.id === aulaVinculadaId) || null;
  }
  // Retenção estrita (Requisito 2 / ACH-F8-02): Se a última aula estudada ainda não foi 100% concluída (ex.: Aula 04 com 9/20 tópicos concluídos e 11 restantes),
  // manter estritamente nela no próximo ciclo até que todos os seus tópicos sejam concluídos!
  if (!aulaAtualResumo && ultimaAulaEstudada && !ultimaAulaEstudada.concluida) {
    aulaAtualResumo = pendentes.find(r => r.aula.id === ultimaAulaEstudada!.aula.id) || null;
  }
  if (!aulaAtualResumo) {
    aulaAtualResumo = pendentes.find(r => r.topicosConcluidosAula > 0 && r.topicosRestantesAula > 0) || null;
  }
  if (!aulaAtualResumo) {
    // Prioriza aula já iniciada/em andamento, senão a primeira não concluída na sequência do edital
    aulaAtualResumo = pendentes.find(r => r.emAndamento) || pendentes[0] || resumos[resumos.length - 1] || null;
  }

  const aulaAtual = aulaAtualResumo ? aulaAtualResumo.aula : null;

  // Aulas futuras: aulas não concluídas após a aulaAtual (e demais não concluídas restantes na ordem do edital)
  const futurasAposAtual = pendentes
    .filter(r => aulaAtual && r.aula.id !== aulaAtual.id && r.aula.numero > aulaAtual.numero)
    .map(r => r.aula);
  const futurasAnterioresNaoConcluidas = pendentes
    .filter(r => aulaAtual && r.aula.id !== aulaAtual.id && r.aula.numero <= aulaAtual.numero)
    .map(r => r.aula);
  const aulasFuturas = [...futurasAposAtual, ...futurasAnterioresNaoConcluidas];

  const totalTopicos = resumos.reduce((acc, r) => acc + r.totalTopicosAula, 0);
  const topicosConcluidos = resumos.reduce((acc, r) => acc + r.topicosConcluidosAula, 0);
  const topicosRestantes = Math.max(0, totalTopicos - topicosConcluidos);
  const percentualTopicos = totalTopicos > 0 ? Math.round((topicosConcluidos / totalTopicos) * 100) : 0;

  return {
    aulasEstudadas,
    ultimaAulaEstudada,
    aulaAtual,
    aulaAtualResumo,
    aulasFuturas,
    proximaAulaFutura: aulasFuturas[0] || null,
    totalAulas: materia.aulas.length,
    totalConcluidas: resumos.filter(r => r.concluida).length,
    totalEstudadas: aulasEstudadas.length,
    totalTopicos,
    topicosConcluidos,
    topicosRestantes,
    percentualTopicos
  };
}

const DIAS_SEMANA_NOMES = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
  'Domingo'
];

// Extrai a ordem do dia atual e os minutos diários exatos de cada matéria a partir do /cronograma (superestrategico_planejamento_semanal)
export function obterTemposEOrdemDoPlanejamento(
  materiasAtivas: Materia[] = MATERIAS_PADRAO,
  planejamentoOpcional?: any
): {
  ordemIds: string[];
  temposDiarios: Record<string, number>;
  hojeIdx: number;
  diaNome: string;
  metaMinutosHoje: number;
  planejamento: any | null;
} {
  const hojeIdx = obterIndiceDiaHojeBrasilia();
  const diaNome = DIAS_SEMANA_NOMES[hojeIdx] || 'Hoje';

  let plan: any = planejamentoOpcional || null;
  if (!plan) {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem('superestrategico_planejamento_semanal');
        if (raw) plan = JSON.parse(raw);
      }
    } catch {
      plan = null;
    }
  }

  const validMaterias = Array.isArray(materiasAtivas) && materiasAtivas.length > 0 ? materiasAtivas : MATERIAS_PADRAO;
  const todosIds = validMaterias.map(m => m.id);

  // Pesos padrão caso não existam no planejamento
  const pesosPadrao: Record<string, number> = {};
  validMaterias.forEach(m => {
    if (m.id === 'controle_externo' || m.id === 'afo_dir_financeiro') pesosPadrao[m.id] = 5;
    else if (m.id === 'analise_dados_ti' || m.id === 'auditoria_gov' || m.id === 'contabilidade_publica') pesosPadrao[m.id] = 4;
    else if (m.id === 'dir_constitucional' || m.id === 'dir_administrativo' || m.id === 'contabilidade_geral') pesosPadrao[m.id] = 3;
    else pesosPadrao[m.id] = 2;
  });

  const diasAtivos: boolean[] =
    plan && Array.isArray(plan.diasAtivos) && plan.diasAtivos.length === 7
      ? plan.diasAtivos
      : [true, true, true, true, true, true, false];

  const totalDiasEstudo = Math.max(1, diasAtivos.filter(Boolean).length);
  const cargaSemanalSegura =
    plan && Number.isFinite(plan.cargaHorariaSemanal) && plan.cargaHorariaSemanal > 0
      ? Number(plan.cargaHorariaSemanal)
      : 30;

  const minutosPorDiaPadrao = Math.round((cargaSemanalSegura * 60) / totalDiasEstudo);
  const tempoPorDiaCorreto: Record<number, number> = {};
  let totalMinutosSemanaisCalculados = 0;

  diasAtivos.forEach((ativo, idx) => {
    if (!ativo) {
      tempoPorDiaCorreto[idx] = 0;
    } else {
      const val = Number(plan?.tempoPorDia?.[idx]);
      tempoPorDiaCorreto[idx] = Number.isFinite(val) && val > 0 ? val : minutosPorDiaPadrao;
      totalMinutosSemanaisCalculados += tempoPorDiaCorreto[idx];
    }
  });

  const minutosSemanaisTotais =
    Number.isFinite(totalMinutosSemanaisCalculados) && totalMinutosSemanaisCalculados > 0
      ? totalMinutosSemanaisCalculados
      : cargaSemanalSegura * 60;

  const pesoMaterias: Record<string, number> = {
    ...pesosPadrao,
    ...(plan?.pesoMaterias && typeof plan.pesoMaterias === 'object' ? plan.pesoMaterias : {})
  };

  const tipoDivisao: 'igual' | 'peso' | 'blocos' = plan?.tipoDivisao || 'peso';
  const tamanhoBloco = Number(plan?.tamanhoBlocoMinutos) || 90;
  const minutosCustomizados: Record<string, number> =
    plan?.minutosCustomizados && typeof plan.minutosCustomizados === 'object' ? plan.minutosCustomizados : {};

  const idsSelecionadosPlanejamento =
    plan && Array.isArray(plan.materiasAtivas) && plan.materiasAtivas.length > 0
      ? plan.materiasAtivas.filter((id: string) => todosIds.includes(id))
      : todosIds;

  const materiasCalculo = validMaterias.filter(m => idsSelecionadosPlanejamento.includes(m.id));
  const listaBase = materiasCalculo.length > 0 ? materiasCalculo : validMaterias;

  const temposDiarios: Record<string, number> = {};

  if (tipoDivisao === 'igual') {
    const minPorMateria = minutosSemanaisTotais / Math.max(1, listaBase.length);
    validMaterias.forEach(m => {
      temposDiarios[m.id] = Math.max(15, Math.round(minPorMateria / totalDiasEstudo));
    });
  } else if (tipoDivisao === 'blocos') {
    const totalBlocos = Math.max(1, Math.floor(minutosSemanaisTotais / tamanhoBloco));
    const somaPesos = listaBase.reduce((acc, m) => acc + (Number.isFinite(pesoMaterias[m.id]) ? pesoMaterias[m.id] : 3), 0) || 1;
    let blocosAtribuidos = 0;
    const brutos = listaBase.map(m => {
      const p = Number.isFinite(pesoMaterias[m.id]) ? pesoMaterias[m.id] : 3;
      const ideal = totalBlocos * (p / somaPesos);
      const real = Math.floor(ideal);
      blocosAtribuidos += real;
      return { id: m.id, ideal, real };
    });
    const restantes = totalBlocos - blocosAtribuidos;
    const ordenados = [...brutos].sort((a, b) => (b.ideal - b.real) - (a.ideal - a.real));
    for (let i = 0; i < restantes; i++) {
      const item = ordenados[i % ordenados.length];
      if (item) item.real += 1;
    }
    brutos.forEach(b => {
      const minsSem = b.real * tamanhoBloco;
      temposDiarios[b.id] = Math.max(15, Math.round(minsSem / totalDiasEstudo));
    });
  } else {
    const somaPesos = listaBase.reduce((acc, m) => acc + (Number.isFinite(pesoMaterias[m.id]) ? pesoMaterias[m.id] : 3), 0) || 1;
    validMaterias.forEach(m => {
      const p = Number.isFinite(pesoMaterias[m.id]) ? pesoMaterias[m.id] : 3;
      const minsSem = minutosSemanaisTotais * (p / somaPesos);
      temposDiarios[m.id] = Math.max(15, Math.round(minsSem / totalDiasEstudo));
    });
  }

  // Aplicar overrides de minutosCustomizados (minutos semanais -> minutos diários)
  validMaterias.forEach(m => {
    const customSem = minutosCustomizados[m.id];
    if (customSem !== undefined && Number.isFinite(customSem) && customSem > 0) {
      temposDiarios[m.id] = Math.max(15, Math.round(customSem / totalDiasEstudo));
    }
    if (!Number.isFinite(temposDiarios[m.id]) || temposDiarios[m.id] <= 0) {
      temposDiarios[m.id] = plan ? 60 : 90;
    }
  });

  // Ordem das disciplinas: prioriza a distribuição do dia atual no /cronograma, seguida das demais por peso/ordem padrão
  const distHojeRaw: string[] = Array.isArray(plan?.distribuicaoDias?.[hojeIdx])
    ? plan.distribuicaoDias[hojeIdx]
    : [];
  const ordemIds: string[] = [];
  distHojeRaw.forEach(id => {
    if (todosIds.includes(id) && !ordemIds.includes(id)) {
      ordemIds.push(id);
    }
  });

  // Se o dia de hoje (ex.: Domingo) estiver vazio no cronograma, procura o primeiro dia ativo com distribuição
  if (ordemIds.length === 0 && plan?.distribuicaoDias) {
    for (let d = 0; d < 7; d++) {
      const listaDia = plan.distribuicaoDias[d];
      if (Array.isArray(listaDia) && listaDia.length > 0) {
        listaDia.forEach((id: string) => {
          if (todosIds.includes(id) && !ordemIds.includes(id)) {
            ordemIds.push(id);
          }
        });
        if (ordemIds.length > 0) break;
      }
    }
  }

  // Garantir que todas as 17 matérias ativas estejam presentes
  todosIds.forEach(id => {
    if (!ordemIds.includes(id)) {
      ordemIds.push(id);
    }
  });

  const metaMinutosHoje =
    tempoPorDiaCorreto[hojeIdx] > 0
      ? tempoPorDiaCorreto[hojeIdx]
      : Object.values(temposDiarios).reduce((a, b) => a + b, 0);

  return {
    ordemIds,
    temposDiarios,
    hojeIdx,
    diaNome,
    metaMinutosHoje,
    planejamento: plan
  };
}

// Função auxiliar para validar, readequar e completar o ciclo de estudos do usuário com todas as 17 matérias e metas do /cronograma
export function ajustarEMesclarCiclo(
  userCiclo: CicloEstudo | null | undefined,
  materiasAtivas: Materia[] = MATERIAS_PADRAO,
  planejamentoOpcional?: any,
  forcarOrdemDoCronograma = false
): CicloEstudo {
  const validMaterias = Array.isArray(materiasAtivas) && materiasAtivas.length > 0 ? materiasAtivas : MATERIAS_PADRAO;
  const { ordemIds, temposDiarios, planejamento } = obterTemposEOrdemDoPlanejamento(validMaterias, planejamentoOpcional);
  const temPlanejamento = Boolean(planejamento);

  const construirCicloCompletoPadrao = (indiceInicial = 0): CicloEstudo => ({
    id: userCiclo?.id || CICLO_PADRAO.id,
    nome: userCiclo?.nome || CICLO_PADRAO.nome,
    itens: ordemIds.map((materiaId, idx) => ({
      id: `ic_${idx + 1}`,
      materiaId,
      tempoMinutos: temposDiarios[materiaId] || 90,
      Ordem: idx + 1
    })),
    itemAtualIndice: Math.min(Math.max(0, indiceInicial), Math.max(0, ordemIds.length - 1))
  });

  if (!userCiclo || typeof userCiclo !== 'object' || !Array.isArray(userCiclo.itens) || userCiclo.itens.length === 0) {
    return construirCicloCompletoPadrao(0);
  }

  try {
    const materiasIdsExistentes = new Set(validMaterias.map(m => m.id));
    const indiceOriginal = typeof userCiclo.itemAtualIndice === 'number' && Number.isFinite(userCiclo.itemAtualIndice)
      ? userCiclo.itemAtualIndice
      : 0;
    const materiaAtivaOriginalId = userCiclo.itens[indiceOriginal]?.materiaId;

    // 1. Filtrar IDs inválidos (ex: "aud"), normalizar aliases para canonical IDs e deduplicar por materiaId
    const vistos = new Set<string>();
    const itensValidosUnicos = userCiclo.itens.filter(it => {
      if (!it || typeof it.materiaId !== 'string') {
        return false;
      }
      const canonicalId = MATERIAS_ALIASES[it.materiaId] || it.materiaId;
      if (!materiasIdsExistentes.has(canonicalId)) {
        return false;
      }
      if (vistos.has(canonicalId)) {
        return false;
      }
      vistos.add(canonicalId);
      it.materiaId = canonicalId;
      return true;
    });

    if (itensValidosUnicos.length === 0) {
      return construirCicloCompletoPadrao(0);
    }

    // 2. Se o ciclo estava truncado/incompleto (menos de 17 matérias) ou se foi solicitado alinhar com a ordem do /cronograma,
    // ordenamos todas as 17 disciplinas exatamente pela ordem de hoje no /cronograma
    const cicloEstavaTruncado = itensValidosUnicos.length < validMaterias.length;
    const mapaExistentes = new Map(itensValidosUnicos.map(it => [it.materiaId, it]));

    let listaFinalIds: string[];
    if (cicloEstavaTruncado || forcarOrdemDoCronograma) {
      listaFinalIds = [...ordemIds];
    } else {
      listaFinalIds = itensValidosUnicos.map(it => it.materiaId);
      ordemIds.forEach(id => {
        if (!listaFinalIds.includes(id)) {
          listaFinalIds.push(id);
        }
      });
    }

    const itensFinais = listaFinalIds.map((materiaId, idx) => {
      const existente = mapaExistentes.get(materiaId);
      const tempoDoCronograma = temposDiarios[materiaId];
      const tempoExistenteValido =
        existente && Number.isFinite(existente.tempoMinutos) && existente.tempoMinutos >= 15
          ? Math.round(existente.tempoMinutos)
          : null;

      // Se há planejamento semanal configurado (ou se o item não tinha tempo válido / estava no default 90), aplica o tempo diário do cronograma
      const tempoFinal =
        temPlanejamento && Number.isFinite(tempoDoCronograma) && tempoDoCronograma > 0
          ? tempoDoCronograma
          : (tempoExistenteValido ?? tempoDoCronograma ?? 90);

      return {
        id: existente?.id && existente.id !== 'i1' ? existente.id : `ic_${idx + 1}`,
        materiaId,
        tempoMinutos: tempoFinal,
        Ordem: idx + 1
      };
    });

    // Preservar ponteiro na matéria que estava selecionada (se válida), com clamp seguro em [0, itensFinais.length - 1]
    let novoIndice = indiceOriginal;
    const matAtivaCanonical = materiaAtivaOriginalId ? (MATERIAS_ALIASES[materiaAtivaOriginalId] || materiaAtivaOriginalId) : undefined;
    if (matAtivaCanonical && materiasIdsExistentes.has(matAtivaCanonical)) {
      const idxEncontrado = itensFinais.findIndex(it => it.materiaId === matAtivaCanonical);
      if (idxEncontrado >= 0) {
        novoIndice = idxEncontrado;
      }
    }
    if (novoIndice < 0 || novoIndice >= itensFinais.length) {
      novoIndice = 0;
    }

    return {
      ...userCiclo,
      id: userCiclo.id && userCiclo.id !== 'c1' ? userCiclo.id : CICLO_PADRAO.id,
      nome: userCiclo.nome || CICLO_PADRAO.nome,
      itens: itensFinais,
      itemAtualIndice: novoIndice
    };
  } catch (e) {
    console.error("Erro ao mesclar ciclo:", e);
    return construirCicloCompletoPadrao(0);
  }
}

// Carregar dados iniciais mesclando e atualizando para as 17 matérias de forma elegante e persistente
export function carregarDadosIniciais() {
  // Executar migração antes de carregar
  migrateLocalStorageKeys();

  const materiasRaw = localStorage.getItem('superestrategico_materias');
  const cicloRaw = localStorage.getItem('superestrategico_ciclo');
  const simuladosRaw = localStorage.getItem('superestrategico_simulados');
  const revisoesRaw = localStorage.getItem('superestrategico_revisoes');
  const historicoRaw = localStorage.getItem('superestrategico_historico');

  let materias: Materia[] = MATERIAS_PADRAO;
  if (materiasRaw) {
    try {
      const userMateriasParsed = JSON.parse(materiasRaw) as Materia[];
      materias = ajustarEMesclarMaterias(userMateriasParsed);
    } catch (e) {
      materias = MATERIAS_PADRAO;
    }
  }

  let ciclo: CicloEstudo = ajustarEMesclarCiclo(CICLO_PADRAO, materias);
  if (cicloRaw) {
    try {
      const userCicloParsed = JSON.parse(cicloRaw) as CicloEstudo;
      ciclo = ajustarEMesclarCiclo(userCicloParsed, materias);
    } catch (e) {
      ciclo = ajustarEMesclarCiclo(CICLO_PADRAO, materias);
    }
  }

  const dados = {
    materias: materias,
    ciclo: ciclo,
    simulados: (() => {
      if (simuladosRaw) {
        try {
          const parsed = JSON.parse(simuladosRaw);
          // Purga simulado mockado sim_1 caso persista no localStorage
          return Array.isArray(parsed) ? parsed.filter((s: Simulado) => s.id !== 'sim_1') : [];
        } catch (e) {
          console.error("Erro ao parsear simulados:", e);
        }
      }
      return [];
    })(),
    revisoes: (() => {
      if (revisoesRaw) {
        try {
          const parsed = JSON.parse(revisoesRaw);
          // Purga revisões mockadas de Junho/2026 caso persistam no localStorage
          return Array.isArray(parsed) ? parsed.filter((r: RevisaoEspacada) => r.id !== 'rev_1' && r.id !== 'rev_2') : [];
        } catch (e) {
          console.error("Erro ao parsear revisoes:", e);
        }
      }
      return [];
    })(),
    historico: (() => {
      if (historicoRaw) {
        try {
          const parsed = JSON.parse(historicoRaw);
          return Array.isArray(parsed)
            ? parsed.filter((l: LogSessao) => {
                if (!l) return false;
                if (l.id === 'log_1' || l.id === 'log_2' || l.id === 'log_1793910525590_0_uxp47' || l.id === 'qc_1794051338794_o8hw0') return false;
                if (l.id.startsWith('qc_') && l.comentarios && l.comentarios.includes('Q_HTTP_ONDA5_')) return false;
                if (l.tipo === 'Flashcards') {
                  const idStr = String(l.id || '');
                  if (idStr.startsWith('log_sim_') || idStr.startsWith('sim_seeder_')) return false;
                  const isNative = l.origem === 'superflash' || (l as any).source === 'superflash_tcu_android' || idStr.startsWith('superflash_');
                  return isNative;
                }
                return true;
              })
            : [];
        } catch (e) {
          console.error("Erro ao parsear historico:", e);
        }
      }
      return [];
    })()
  };

  // Salvar atualizações no localStorage para fixar as novas matérias
  salvarMaterias(dados.materias);
  salvarCiclo(dados.ciclo);
  try {
    localStorage.setItem('superestrategico_initialized', 'true');
  } catch (e) {
    console.error("Erro ao salvar initialized no localStorage:", e);
  }
  if (!simuladosRaw) salvarSimulados(dados.simulados);
  if (!revisoesRaw) salvarRevisoes(dados.revisoes);
  if (!historicoRaw) salvarHistorico(dados.historico);

  return dados;
}

export function salvarMaterias(materias: Materia[]) {
  try {
    localStorage.setItem('superestrategico_materias', JSON.stringify(materias));
  } catch (e) {
    console.error("Erro ao salvar materias no localStorage:", e);
  }
}

export function salvarCiclo(ciclo: CicloEstudo) {
  try {
    localStorage.setItem('superestrategico_ciclo', JSON.stringify(ciclo));
  } catch (e) {
    console.error("Erro ao salvar ciclo no localStorage:", e);
  }
}

export function salvarSimulados(simulados: Simulado[]) {
  try {
    localStorage.setItem('superestrategico_simulados', JSON.stringify(simulados));
  } catch (e) {
    console.error("Erro ao salvar simulados no localStorage:", e);
  }
}

export function salvarRevisoes(revisoes: RevisaoEspacada[]) {
  try {
    localStorage.setItem('superestrategico_revisoes', JSON.stringify(revisoes));
  } catch (e) {
    console.error("Erro ao salvar revisoes no localStorage:", e);
  }
}

export function salvarHistorico(historico: LogSessao[]) {
  try {
    localStorage.setItem('superestrategico_historico', JSON.stringify(historico));
  } catch (e) {
    console.error("Erro ao salvar historico no localStorage:", e);
  }
}
