import { Aula, StatusAula } from '../types';

const CGE_AULAS_RAW: Array<{ id: string; numero: number; titulo: string; professor: string; topicos: Array<{ id: string; ordem: number; titulo: string; tags: string[]; concluido: boolean }> }> = [
  {
    "id": "CGE_00",
    "numero": 0,
    "titulo": "Aula 00 - Contabilidade: Aspectos Introdutórios",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_0_1_hsd5w",
        "ordem": 1,
        "titulo": "Conceito de Contabilidade e sua Natureza como Ciência Social",
        "tags": [
          "conceito",
          "cienciasocial",
          "doutrina"
        ],
        "concluido": false
      },
      {
        "id": "topico_0_2_orza8",
        "ordem": 2,
        "titulo": "Objeto de Estudo da Contabilidade: O Patrimônio e seus Aspectos Qualitativo e Quantitativo",
        "tags": [
          "objeto",
          "patrimonio",
          "aspectosqualiquantitativos"
        ],
        "concluido": false
      },
      {
        "id": "topico_0_3_bqr3l",
        "ordem": 3,
        "titulo": "Campo de Aplicação: Entidades Econômico-Administrativas (Aziendas)",
        "tags": [
          "campodeaplicacao",
          "aziendas",
          "entidades"
        ],
        "concluido": false
      },
      {
        "id": "topico_0_4_lduy7",
        "ordem": 4,
        "titulo": "Finalidades e Funções da Contabilidade: Controle Patrimonial e Tomada de Decisão (Funções Administrativa e Econômica)",
        "tags": [
          "finalidade",
          "funcoes",
          "controle"
        ],
        "concluido": false
      },
      {
        "id": "topico_0_5_btudo",
        "ordem": 5,
        "titulo": "Técnicas Contábeis: Escrituração, Demonstrações Contábeis, Auditoria e Análise das Demonstrações",
        "tags": [
          "tecnicascontabeis",
          "escrituracao",
          "auditoria"
        ],
        "concluido": false
      },
      {
        "id": "topico_0_6_2f1nt",
        "ordem": 6,
        "titulo": "Usuários da Informação Contábil: Usuários Internos e Externos",
        "tags": [
          "usuarios",
          "governanca",
          "informacaocontabil"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_01",
    "numero": 1,
    "titulo": "Aula 01 - Patrimônio e Situação Líquida Patrimonial",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_1_1_vm52k",
        "ordem": 1,
        "titulo": "Conceito de Patrimônio, Bens (Tangíveis e Intangíveis), Direitos e Obrigações",
        "tags": [
          "patrimonio",
          "bens",
          "direitos",
          "obrigacoes"
        ],
        "concluido": false
      },
      {
        "id": "topico_1_2_m8zkm",
        "ordem": 2,
        "titulo": "Ativo: Definição segundo a Estrutura Conceitual (CPC 00 R2) como Recurso Econômico Controlado",
        "tags": [
          "ativo",
          "cpc00",
          "recursoeconomico",
          "controle"
        ],
        "concluido": false
      },
      {
        "id": "topico_1_3_a3jbj",
        "ordem": 3,
        "titulo": "Passivo Exigível: Conceito de Obrigação Presente e Saída de Recursos",
        "tags": [
          "passivo",
          "passivoexigivel",
          "obrigacoes"
        ],
        "concluido": false
      },
      {
        "id": "topico_1_4_pqm5a",
        "ordem": 4,
        "titulo": "Patrimônio Líquido (PL) e Conceito Residual: Capital Social Subscrito, Integralizado e a Realizar",
        "tags": [
          "patrimonioliquido",
          "capitalsocial",
          "capitalintegralizado",
          "capitalarealizar"
        ],
        "concluido": false
      },
      {
        "id": "topico_1_5_pc3t1",
        "ordem": 5,
        "titulo": "Equação Fundamental do Patrimônio e Representação Gráfica: Fontes de Financiamento versus Aplicações de Recursos",
        "tags": [
          "equacaopatrimonial",
          "origenseaplicacoes",
          "balancopatrimonial"
        ],
        "concluido": false
      },
      {
        "id": "topico_1_6_5bjmc",
        "ordem": 6,
        "titulo": "Situações Líquidas Patrimoniais (Ativa/Superavitária, Nula/Equilibrada e Passiva/Passivo a Descoberto)",
        "tags": [
          "situacaoliquida",
          "passivoadescoberto"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_02",
    "numero": 2,
    "titulo": "Aula 02 - Contas Contábeis e Plano de Contas",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_2_1_j2fyv",
        "ordem": 1,
        "titulo": "Conceito, Função e Estrutura das Contas Contábeis e Razonetes (\"Conta em T\")",
        "tags": [
          "contascontabeis",
          "estrutura",
          "razonete"
        ],
        "concluido": false
      },
      {
        "id": "topico_2_2_ngctu",
        "ordem": 2,
        "titulo": "Mecanismo de Débito, Crédito e Regras de Movimentação segundo a Natureza das Contas",
        "tags": [
          "debitoecredito",
          "metododaspartidasdobradas",
          "saldocontabil"
        ],
        "concluido": false
      },
      {
        "id": "topico_2_3_cebn6",
        "ordem": 3,
        "titulo": "Teorias das Contas: Teoria Personalística, Teoria Materialística e Teoria Patrimonialista",
        "tags": [
          "teoriasdascontas",
          "personalista",
          "materialistica",
          "patrimonialista"
        ],
        "concluido": false
      },
      {
        "id": "topico_2_4_b1mor",
        "ordem": 4,
        "titulo": "Classificação das Contas: Contas Patrimoniais e de Resultado; Sintéticas e Analíticas; Contas Estáveis, Instáveis e Retificadoras",
        "tags": [
          "contassinteticas",
          "contasanaliticas",
          "contasretificadoras",
          "contasestaveis"
        ],
        "concluido": false
      },
      {
        "id": "topico_2_5_x9xrs",
        "ordem": 5,
        "titulo": "Plano de Contas: Estrutura, Finalidade e Componentes (Elenco/Rol de Contas, Manual de Contas e Modelos Padronizados)",
        "tags": [
          "planodecontas",
          "elencodecontas",
          "manualdecontas"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_03",
    "numero": 3,
    "titulo": "Aula 03 - Atos e Fatos Administrativos (Fatos Contábeis)",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_3_1_0mt3v",
        "ordem": 1,
        "titulo": "Distinção entre Atos Administrativos e Fatos Administrativos (Fatos Contábeis)",
        "tags": [
          "atosadministrativos",
          "fatoscontabeis"
        ],
        "concluido": false
      },
      {
        "id": "topico_3_2_d6i68",
        "ordem": 2,
        "titulo": "Fatos Permutativos (Compensativos ou Qualitativos): Trocas Patrimoniais sem Alteração do PL Total",
        "tags": [
          "fatospermutativos",
          "variacaoqualitativa"
        ],
        "concluido": false
      },
      {
        "id": "topico_3_3_zzmtq",
        "ordem": 3,
        "titulo": "Fatos Modificativos (Quantitativos): Modificativos Aumentativos e Diminutivos Decorrentes de Receitas e Despesas",
        "tags": [
          "fatosmodificativos",
          "variacaoquantitativa",
          "receitasedespesas"
        ],
        "concluido": false
      },
      {
        "id": "topico_3_4_i59da",
        "ordem": 4,
        "titulo": "Fatos Mistos (Compostos): Mistos Aumentativos e Diminutivos (Operações de Venda com Lucro/Prejuízo, Descontos e Juros)",
        "tags": [
          "fatosmistos",
          "juros",
          "descontos",
          "vendacomlucro"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_04",
    "numero": 4,
    "titulo": "Aula 04 - Escrituração Contábil, Livros e Balancete de Verificação",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_4_1_762a2",
        "ordem": 1,
        "titulo": "Conceito, Objetivos e Métodos de Escrituração Contábil: Partidas Dobradas (Método Veneziano) e ITG 2000 (R1)",
        "tags": [
          "escrituracao",
          "partidasdobradas",
          "itg2000"
        ],
        "concluido": false
      },
      {
        "id": "topico_4_2_58ffn",
        "ordem": 2,
        "titulo": "Livros Contábeis e Societários: Diário, Razão e Livro Caixa (Classificação, Finalidades e Obrigatoriedade Legal no Código Civil e RIR)",
        "tags": [
          "livrodiario",
          "livrorazao",
          "livrocaixa",
          "codigocivil"
        ],
        "concluido": false
      },
      {
        "id": "topico_4_3_ogy2p",
        "ordem": 3,
        "titulo": "Formalidades Intrínsecas e Formalidades Extrínsecas nos Formatos Físico e Digital",
        "tags": [
          "formalidadesintrinsecas",
          "formalidadesextrinsecas",
          "livrodigital"
        ],
        "concluido": false
      },
      {
        "id": "topico_4_4_nniws",
        "ordem": 4,
        "titulo": "Fórmulas de Lançamento Contábil: 1ª Fórmula (1D:1C), 2ª Fórmula (1D:2+C), 3ª Fórmula (2+D:1C) e 4ª Fórmula (2+D:2+C)",
        "tags": [
          "formulasdelancamento",
          "lancamentocomposto",
          "lancamentocontabil"
        ],
        "concluido": false
      },
      {
        "id": "topico_4_5_5321j",
        "ordem": 5,
        "titulo": "Retificação de Erros de Escrituração: Estorno Total, Transferência, Complementação e Ressalva",
        "tags": [
          "retificacaodeerros",
          "estorno",
          "transferencia",
          "complementacao"
        ],
        "concluido": false
      },
      {
        "id": "topico_4_6_zwqje",
        "ordem": 6,
        "titulo": "Balancete de Verificação: Conceito, Periodicidade, Modelos em Colunas (2 a 8 colunas) e Graus (Sintético e Analítico)",
        "tags": [
          "balancetedeverificacao",
          "balancetesintetico",
          "balanceteanalitico"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_05",
    "numero": 5,
    "titulo": "Aula 05 - Demonstrações Contábeis e Balanço Patrimonial",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_5_1_zec1w",
        "ordem": 1,
        "titulo": "Demonstrações Contábeis: Aspectos Introdutórios e Conjunto Completo de Demonstrações (Lei nº 6.404/76 e CPC 26 / NBC TG 26)",
        "tags": [
          "demonstracoescontabeis",
          "cpc26",
          "lei6404",
          "conjuntocompleto"
        ],
        "concluido": false
      },
      {
        "id": "topico_5_2_4ftpn",
        "ordem": 2,
        "titulo": "Balanço Patrimonial: Conceito, Posição Estática e Estruturação de Ativos (Ordem Decrescente de Liquidez: Circulante e Não Circulante – RLP, Investimentos, Imobilizado e Intangível) e Passivos/PL (Ordem Decrescente de Exigibilidade, Critérios de Avaliação e Teste de Recuperabilidade)",
        "tags": [
          "balancopatrimonial",
          "ativonaocirculante",
          "passivonaocirculante",
          "imobilizado",
          "intangivel",
          "impairment"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_06",
    "numero": 6,
    "titulo": "Aula 06 - Reservas e Dividendos",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_6_1_0i80m",
        "ordem": 1,
        "titulo": "Destinação do Resultado do Exercício: Sistemática de Alocação do Lucro Líquido para Reservas e Dividendos",
        "tags": [
          "destinacaodoresultado",
          "lucroliquido",
          "patrimonioliquido"
        ],
        "concluido": false
      },
      {
        "id": "topico_6_2_o18dg",
        "ordem": 2,
        "titulo": "Reservas de Lucros: Conceito, Base de Cálculo, Limites e Finalidades (Reserva Legal, Reservas Estatutárias, Reserva para Contingências, Reserva de Lucros a Realizar, Reserva de Incentivos Fiscais e Retenção/Expansão)",
        "tags": [
          "reservasdelucros",
          "reservalegal",
          "reservaparacontingencias",
          "lucrosarealizar"
        ],
        "concluido": false
      },
      {
        "id": "topico_6_3_ny2o8",
        "ordem": 3,
        "titulo": "Reservas de Capital e Ajustes de Avaliação Patrimonial (Ágio na Emissão de Ações, Bônus de Subscrição, Partes Beneficiárias e Avaliação a Valor Justo)",
        "tags": [
          "reservasdecapital",
          "agionaemissao",
          "aap"
        ],
        "concluido": false
      },
      {
        "id": "topico_6_4_ndo6d",
        "ordem": 4,
        "titulo": "Utilização, Compensação de Prejuízos e Reversão de Reservas",
        "tags": [
          "reversaodereservas",
          "compensacaodeprejuizos"
        ],
        "concluido": false
      },
      {
        "id": "topico_6_5_jadte",
        "ordem": 5,
        "titulo": "Distribuição de Dividendos: Dividendos Obrigatórios e Dividendos Adicionais Propostos (Tratamento Contábil e Evidenciação no Passivo vs. PL segundo a ICPC 08)",
        "tags": [
          "dividendos",
          "dividendoobrigatorio",
          "dividendoadicional",
          "icpc08"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_07",
    "numero": 7,
    "titulo": "Aula 07 - Demonstração do Resultado do Exercício (DRE)",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_7_1_kv3q1",
        "ordem": 1,
        "titulo": "DRE: Conceito, Finalidade de Evidenciação do Desempenho Econômico, Regime de Competência e Apuração do Resultado do Exercício (ARE)",
        "tags": [
          "dre",
          "regimedecompetencia",
          "are",
          "desempenhoeconomico"
        ],
        "concluido": false
      },
      {
        "id": "topico_7_2_3ht3h",
        "ordem": 2,
        "titulo": "Estrutura da DRE segundo a Lei nº 6.404/76: Receita Bruta, Deduções da Receita, Receita Líquida, Lucro Bruto, Despesas Operacionais e Lucro Líquido",
        "tags": [
          "lei6404",
          "receitabruta",
          "receitaliquida",
          "lucrobruto"
        ],
        "concluido": false
      },
      {
        "id": "topico_7_3_vnt21",
        "ordem": 3,
        "titulo": "Estrutura da DRE conforme o CPC 26 / NBC TG 26: Início pela Receita Líquida e Critérios de Subclassificação de Despesas",
        "tags": [
          "cpc26",
          "receitaliquida",
          "nbctg26"
        ],
        "concluido": false
      },
      {
        "id": "topico_7_4_u0xiz",
        "ordem": 4,
        "titulo": "Métodos de Apresentação das Despesas: Método da Função da Despesa (Funcional) versus Método da Natureza da Despesa",
        "tags": [
          "metododafuncao",
          "metododanatureza",
          "classificacaodedespesas"
        ],
        "concluido": false
      },
      {
        "id": "topico_7_5_ta1bo",
        "ordem": 5,
        "titulo": "Deduções da Receita Bruta: Devoluções de Vendas, Abatimentos, Descontos Incondicionais (Comerciais) e Tributos sobre Vendas (ICMS, ISS, PIS, COFINS)",
        "tags": [
          "deducoesdareceita",
          "tributossobrevendas",
          "descontosincondicionais"
        ],
        "concluido": false
      },
      {
        "id": "topico_7_6_pb84k",
        "ordem": 6,
        "titulo": "Despesas Operacionais (Vendas, Administrativas, Gerais), Resultado Financeiro Líquido e Outras Receitas/Despesas (Baixas de Investimentos, Imobilizado e Intangível)",
        "tags": [
          "despesasoperacionais",
          "resultadofinanceiro",
          "outrasreceitasedespesas"
        ],
        "concluido": false
      },
      {
        "id": "topico_7_7_pfn2a",
        "ordem": 7,
        "titulo": "Participações Estatutárias: Base de Cálculo e Ordem Legal DEAPF (Debêntures, Empregados, Administradores, Partes Beneficiárias e Fundos de Previdência)",
        "tags": [
          "participacoesestatutarias",
          "deapf",
          "lucroliquido"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_08",
    "numero": 8,
    "titulo": "Aula 08 - Operações com Mercadorias",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_8_1_yxlga",
        "ordem": 1,
        "titulo": "Fatores que Alteram o Valor das Compras e Apuração do Custo das Mercadorias Vendidas (CMV): Fretes e Seguros sobre Compras, Devoluções de Compras, Abatimentos e Descontos Comerciais Obtidos",
        "tags": [
          "cmv",
          "comprasliquidas",
          "estoques",
          "inventario"
        ],
        "concluido": false
      },
      {
        "id": "topico_8_2_xkp40",
        "ordem": 2,
        "titulo": "Fatores que Alteram o Valor das Vendas: Vendas Canceladas, Abatimentos sobre Vendas e Descontos Comerciais Concedidos",
        "tags": [
          "vendas",
          "receitadevendas",
          "deducoesdevendas"
        ],
        "concluido": false
      },
      {
        "id": "topico_8_3_ytxas",
        "ordem": 3,
        "titulo": "Tributos sobre Compras e Vendas: Mecânica do ICMS (Não Cumulatividade, ICMS a Recuperar no Ativo e ICMS a Recolher no Passivo)",
        "tags": [
          "icms",
          "icmsarecuperar",
          "icmsarecolher",
          "naocumulatividade"
        ],
        "concluido": false
      },
      {
        "id": "topico_8_4_tmha5",
        "ordem": 4,
        "titulo": "IPI: Base de Cálculo, Incidência \"Por Fora\" e Critérios de Recuperabilidade (IPI a Recuperar na Indústria versus Componente do Custo no Comércio)",
        "tags": [
          "ipi",
          "ipiarecuperar",
          "custodeaquisicao"
        ],
        "concluido": false
      },
      {
        "id": "topico_8_5_ciwum",
        "ordem": 5,
        "titulo": "Tributos Municipais e Federais: Contabilização do ISS sobre Serviços e PIS/COFINS sobre Faturamento (Regimes Cumulativo e Não Cumulativo)",
        "tags": [
          "iss",
          "piscofins",
          "tributacaosobrefaturamento"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_09",
    "numero": 9,
    "titulo": "Aula 09 - Demonstração de Lucros ou Prejuízos Acumulados (DLPA)",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_9_1_qnt1n",
        "ordem": 1,
        "titulo": "Conceito, Finalidade e Obrigatoriedade Legal da DLPA (Lei nº 6.404/76 versus CPC 26)",
        "tags": [
          "dlpa",
          "lei6404",
          "demonstracoescontabeis",
          "obrigatoriedade"
        ],
        "concluido": false
      },
      {
        "id": "topico_9_2_c0p4b",
        "ordem": 2,
        "titulo": "Estrutura e Discriminação de Saldos na DLPA: Saldo Inicial, Reversões de Reservas de Lucro, Lucro Líquido do Período, Transferências para Reservas e Saldo Final",
        "tags": [
          "estruturadlpa",
          "reversaodereservas",
          "destinacaodoresultado"
        ],
        "concluido": false
      },
      {
        "id": "topico_9_3_5xrwv",
        "ordem": 3,
        "titulo": "Ajustes de Exercícios Anteriores: Retificação de Erros de Exercícios Anteriores e Efeitos de Mudança de Políticas Contábeis (Normas do CPC 23)",
        "tags": [
          "ajustesexerciciosanteriores",
          "cpc23",
          "retificacaodeerros"
        ],
        "concluido": false
      },
      {
        "id": "topico_9_4_mv18v",
        "ordem": 4,
        "titulo": "Evidenciação do Dividendo por Ação e Integração/Inclusão da DLPA na DMPL (§2º do Art. 186 da Lei 6.404/76)",
        "tags": [
          "dividendoporacao",
          "integracaodmpl",
          "art186"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_10",
    "numero": 10,
    "titulo": "Aula 10 - Demonstração das Mutações do Patrimônio Líquido (DMPL)",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_10_1_jjphp",
        "ordem": 1,
        "titulo": "Conceito, Finalidade e Obrigatoriedade da DMPL (Facultatividade pela Lei nº 6.404/76 versus Obrigatoriedade pela CVM nº 59/86 e CPC 26 / NBC TG 26)",
        "tags": [
          "dmpl",
          "cpc26",
          "cvm",
          "obrigatoriedade"
        ],
        "concluido": false
      },
      {
        "id": "topico_10_2_pu09n",
        "ordem": 2,
        "titulo": "Estrutura Colunar da DMPL: Capital Social, Reservas de Capital, Ajustes de Avaliação Patrimonial, Reservas de Lucros, Ações em Tesouraria e Lucros/Prejuízos Acumulados",
        "tags": [
          "estruturadmpl",
          "colunasdodmpl",
          "patrimonioliquido"
        ],
        "concluido": false
      },
      {
        "id": "topico_10_3_pu4rr",
        "ordem": 3,
        "titulo": "Mutações que Afetam o Total do Patrimônio Líquido (Mutações Externas / Variação Global do PL: Aumento de Capital em Dinheiro/Bens, Lucro Líquido, Distribuição de Dividendos Obrigatórios e Outros Resultados Abrangentes)",
        "tags": [
          "mutacoesexternas",
          "variacaodopl",
          "aumentodecapital",
          "lucroliquido"
        ],
        "concluido": false
      },
      {
        "id": "topico_10_4_af5no",
        "ordem": 4,
        "titulo": "Mutações que Não Afetam o Total do Patrimônio Líquido (Mutações Internas / Permutativas no PL: Constituição de Reservas de Lucro, Compensação de Prejuízos com Reservas e Incorporação de Reservas ao Capital)",
        "tags": [
          "mutacoesinternas",
          "permutasinterpl",
          "incorporacaodereservas"
        ],
        "concluido": false
      },
      {
        "id": "topico_10_5_map6r",
        "ordem": 5,
        "titulo": "Relação e Apresentação Integrada da DMPL com a Demonstração do Resultado Abrangente (DRA) e a DLPA",
        "tags": [
          "dra",
          "outrosresultadosabrangentes",
          "cpc26"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_11",
    "numero": 11,
    "titulo": "Aula 11 - Apresentação das Demonstrações Contábeis (CPC 26 / NBC TG 26)",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_11_1_h2ruv",
        "ordem": 1,
        "titulo": "Objetivo, Alcance e Conjunto Completo de Demonstrações Contábeis (Princípio da Igualdade de Importância)",
        "tags": [
          "cpc26",
          "demonstracoescontabeis",
          "nbctg26",
          "conjuntocompleto"
        ],
        "concluido": false
      },
      {
        "id": "topico_11_2_km54t",
        "ordem": 2,
        "titulo": "Considerações Gerais: Apresentação Apropriada, Continuidade, Regime de Competência, Consistência, Materialidade, Agregação e Não Compensação",
        "tags": [
          "pressupostoscontabeis",
          "materialidade",
          "regimedecompetencia",
          "continuidade"
        ],
        "concluido": false
      },
      {
        "id": "topico_11_3_5g27x",
        "ordem": 3,
        "titulo": "Balanço Patrimonial: Critérios de Segregação Circulante versus Não Circulante e Rol Obrigatório de Contas Mínimas",
        "tags": [
          "balancopatrimonial",
          "circulante",
          "naocirculante",
          "contasminimas"
        ],
        "concluido": false
      },
      {
        "id": "topico_11_4_ewsa5",
        "ordem": 4,
        "titulo": "Demonstração do Resultado do Exercício (DRE): Critérios de Divulgação e Classificação das Despesas (Método da Natureza versus Método da Função)",
        "tags": [
          "dre",
          "subclassificacaodedespesas",
          "metododafuncao",
          "metododanatureza"
        ],
        "concluido": false
      },
      {
        "id": "topico_11_5_amcz6",
        "ordem": 5,
        "titulo": "Demonstração do Resultado Abrangente (DRA): Conceito de Resultado Abrangente, Outros Resultados Abrangentes (ORA) e Divulgações Obrigatórias",
        "tags": [
          "dra",
          "resultadoabrangente",
          "ora",
          "ajustesdeavaliacao"
        ],
        "concluido": false
      },
      {
        "id": "topico_11_6_1myac",
        "ordem": 6,
        "titulo": "Notas Explicativas: Estrutura Conceitual, Divulgação de Políticas Contábeis, Bases de Mensuração e Informações de Suporte",
        "tags": [
          "notasexplicativas",
          "politicascontabeis",
          "divulgacao"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_12",
    "numero": 12,
    "titulo": "Aula 12 - Demonstração dos Fluxos de Caixa (CPC 03 / NBC TG 03)",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_12_1_57mh2",
        "ordem": 1,
        "titulo": "Conceito, Finalidade e Obrigatoriedade Legal da DFC (Lei nº 6.404/76 versus CPC 03)",
        "tags": [
          "dfc",
          "cpc03",
          "fluxodecaixa",
          "obrigatoriedade"
        ],
        "concluido": false
      },
      {
        "id": "topico_12_2_0fpo4",
        "ordem": 2,
        "titulo": "Definição e Requisitos de Caixa e Equivalentes de Caixa",
        "tags": [
          "caixa",
          "equivalentesdecaixa",
          "liquidez",
          "riscoinsignificante"
        ],
        "concluido": false
      },
      {
        "id": "topico_12_3_g9j62",
        "ordem": 3,
        "titulo": "Classificação dos Fluxos: Atividades Operacionais, Atividades de Investimento e Atividades de Financiamento",
        "tags": [
          "atividadesoperacionais",
          "atividadesdeinvestimento",
          "atividadesdefinanciamento"
        ],
        "concluido": false
      },
      {
        "id": "topico_12_4_nueit",
        "ordem": 4,
        "titulo": "Métodos de Apresentação do Fluxo Operacional: Método Direto versus Método Indireto (Ajustes e Reconciliação do Lucro Líquido)",
        "tags": [
          "metododireto",
          "metodoindireto",
          "ajustesdolucro",
          "conciliacao"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_13",
    "numero": 13,
    "titulo": "Aula 13 - Demonstração do Valor Adicionado (CPC 09 / NBC TG 09)",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_13_1_2nyuu",
        "ordem": 1,
        "titulo": "Conceito, Finalidade Socioeconômica e Obrigatoriedade Legal da DVA (Companhias Abertas conforme a Lei nº 11.638/07 e CPC 09)",
        "tags": [
          "dva",
          "cpc09",
          "valoradicionado",
          "balancosocial",
          "lei11638"
        ],
        "concluido": false
      },
      {
        "id": "topico_13_2_2kxam",
        "ordem": 2,
        "titulo": "Parte I – Formação da Riqueza Criada: Vendas Brutas (com Tributos Incidentes), Insumos Adquiridos de Terceiros e Retenções (Depreciação, Amortização e Exaustão)",
        "tags": [
          "riquezacriada",
          "faturamentobruto",
          "insumosdeterceiros",
          "retencoes"
        ],
        "concluido": false
      },
      {
        "id": "topico_13_3_bantz",
        "ordem": 3,
        "titulo": "Valor Adicionado Recebido em Transferência: Receitas Financeiras, Resultado de Equivalência Patrimonial, Dividendos e Aluguéis",
        "tags": [
          "recebimentoemtransferencia",
          "receitasfinanceiras",
          "equivalenciapatrimonial"
        ],
        "concluido": false
      },
      {
        "id": "topico_13_4_gxoqy",
        "ordem": 4,
        "titulo": "Parte II – Distribuição da Riqueza Criada: Pessoal e Encargos, Impostos, Taxas e Contribuições, Remuneração de Capitais de Terceiros e Remuneração de Capitais Próprios",
        "tags": [
          "distribuicaoderiqueza",
          "pessoal",
          "tributos",
          "capitaisdeterceiros",
          "jcp",
          "dividendos"
        ],
        "concluido": false
      },
      {
        "id": "topico_13_5_y86wz",
        "ordem": 5,
        "titulo": "Casos Especiais: Construção de Ativos Próprios e Tratamento dos Tributos Recuperáveis",
        "tags": [
          "ativosproprios",
          "tributosrecuperaveis",
          "regrasdeprecisao"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_14",
    "numero": 14,
    "titulo": "Aula 14 - Estrutura Conceitual para Relatório Financeiro (CPC 00 R2 / NBC TG 00 R2)",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_14_1_b4437",
        "ordem": 1,
        "titulo": "Objetivo do Relatório Contábil-Financeiro para Fins Gerais e Usuários Primários (Investidores, Credores por Empréstimos e Outros Credores)",
        "tags": [
          "cpc00",
          "objetivodorelatório",
          "usuariosprimarios"
        ],
        "concluido": false
      },
      {
        "id": "topico_14_2_p6fpk",
        "ordem": 2,
        "titulo": "Características Qualitativas de Informações Financeiras Úteis: Fundamentais (Relevância e Representação Fidedigna) e de Melhoria (Comparabilidade, Verificabilidade, Tempestividade e Compreensibilidade)",
        "tags": [
          "caracteristicasqualitativas",
          "relevancia",
          "fidedigna",
          "tempestividade",
          "compreensibilidade"
        ],
        "concluido": false
      },
      {
        "id": "topico_14_3_1h0e0",
        "ordem": 3,
        "titulo": "Demonstrações Contábeis e a Entidade que Reporta (Premissa da Continuidade Operacional)",
        "tags": [
          "entidadequereporta",
          "continuidade"
        ],
        "concluido": false
      },
      {
        "id": "topico_14_4_cgb26",
        "ordem": 4,
        "titulo": "Elementos das Demonstrações Contábeis: Novas Definições de Ativo (Recurso Econômico Controlado), Passivo (Obrigação Presente de Transferir Recurso Econômico), Patrimônio Líquido, Receitas e Despesas",
        "tags": [
          "elementoscontabeis",
          "ativo",
          "passivo",
          "patrimonioliquido",
          "receitasedespesas"
        ],
        "concluido": false
      },
      {
        "id": "topico_14_5_yf01n",
        "ordem": 5,
        "titulo": "Critérios de Reconhecimento e Desreconhecimento de Ativos e Passivos",
        "tags": [
          "reconhecimento",
          "desreconhecimento"
        ],
        "concluido": false
      },
      {
        "id": "topico_14_6_6qcgb",
        "ordem": 6,
        "titulo": "Bases de Mensuração: Custo Histórico versus Valor Atual (Valor Justo, Valor em Uso/Valor de Cumprimento e Custo Corrente)",
        "tags": [
          "mensuracao",
          "custohistorico",
          "valorjusto",
          "valoremuso",
          "custocorrente"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_15",
    "numero": 15,
    "titulo": "Aula 15 - Estoques (CPC 16 / NBC TG 16)",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_15_1_bacpv",
        "ordem": 1,
        "titulo": "Objetivo, Alcance e Definição Técnica de Estoques segundo o CPC 16",
        "tags": [
          "cpc16",
          "estoques",
          "nbctg16",
          "conceitodeestoques"
        ],
        "concluido": false
      },
      {
        "id": "topico_15_2_m2gak",
        "ordem": 2,
        "titulo": "Mensuração Inicial e Composição dos Custos de Aquisição e Transformação: Elementos Integrantes versus Despesas do Período (Perdas Anormais de Produção e Custos de Armazenamento)",
        "tags": [
          "custodeaquisicao",
          "custosdetransformacao",
          "perdasanormais",
          "despesasoperacionais"
        ],
        "concluido": false
      },
      {
        "id": "topico_15_3_r2sof",
        "ordem": 3,
        "titulo": "Mensuração Subsequente: Critério do Custo ou Valor Realizável Líquido (VRL), dos dois o Menor, e Contabilização do Ajuste para Perdas em Estoques",
        "tags": [
          "mensuracaosubsequente",
          "valorealizavelliquido",
          "vrl",
          "ajustedeperdas"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_16",
    "numero": 16,
    "titulo": "Aula 16 - Métodos de Avaliação e Controle de Estoques",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_16_1_owm1t",
        "ordem": 1,
        "titulo": "Sistemas de Controle de Estoques: Inventário Periódico versus Inventário Permanente e Mecânica da Ficha de Estoque",
        "tags": [
          "inventarioperiodico",
          "inventariopermanente",
          "fichadeestoque"
        ],
        "concluido": false
      },
      {
        "id": "topico_16_2_q1wl3",
        "ordem": 2,
        "titulo": "Método PEPS (Primeiro que Entra, Primeiro que Sai / FIFO): Dinâmica de Controle e Impactos Contábeis",
        "tags": [
          "peps",
          "fifo",
          "cmv",
          "estoquefinal"
        ],
        "concluido": false
      },
      {
        "id": "topico_16_3_4rdii",
        "ordem": 3,
        "titulo": "Método UEPS (Último que Entra, Primeiro que Sai / LIFO): Sistemática, Efeitos Patrimoniais e Vedação pela Legislação Societária e Tributária Brasileira",
        "tags": [
          "ueps",
          "lifo",
          "vedacaolegal",
          "regulamentodoIR"
        ],
        "concluido": false
      },
      {
        "id": "topico_16_4_8ydov",
        "ordem": 4,
        "titulo": "Método do Custo Médio Ponderado Móvel (CMPM): Recálculo do Custo Unitário a Cada Nova Aquisição",
        "tags": [
          "customedio",
          "cmpm",
          "mediaponderadamovel"
        ],
        "concluido": false
      },
      {
        "id": "topico_16_5_3ypiw",
        "ordem": 5,
        "titulo": "Análise Comparativa dos Métodos em Cenários de Inflação: Efeitos sobre o Custo das Mercadorias Vendidas (CMV), Lucro Bruto e Estoque Final",
        "tags": [
          "comparacaodemetodos",
          "cenarioinflacionario",
          "lucrobruto"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_17",
    "numero": 17,
    "titulo": "Aula 17 - Redução ao Valor Recuperável de Ativos (CPC 01 / NBC TG 01)",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_17_1_h5pu9",
        "ordem": 1,
        "titulo": "Objetivo, Alcance, Exceções e Obrigatoriedade do Teste de Recuperabilidade (Impairment Test)",
        "tags": [
          "cpc01",
          "impairment",
          "recuperabilidade",
          "alcance"
        ],
        "concluido": false
      },
      {
        "id": "topico_17_2_wg5l2",
        "ordem": 2,
        "titulo": "Indicadores de Desvalorização: Fontes Externas e Fontes Internas de Informação",
        "tags": [
          "indicadoresdeimpairment",
          "fontesexternas",
          "fontesinternas"
        ],
        "concluido": false
      },
      {
        "id": "topico_17_3_mbjui",
        "ordem": 3,
        "titulo": "Mensuração do Valor Recuperável: O Maior entre o Valor Justo Líquido de Despesas de Venda e o Valor em Uso (Fluxos de Caixa Futuros Descontados)",
        "tags": [
          "valorrecuperavel",
          "valorjustoliquido",
          "valoremuso",
          "fluxodecaixa"
        ],
        "concluido": false
      },
      {
        "id": "topico_17_4_idxj7",
        "ordem": 4,
        "titulo": "Reconhecimento e Contabilização da Perda por Desvalorização no Balanço Patrimonial e no Resultado",
        "tags": [
          "perdaderecuperabilidade",
          "lancamentocontabil",
          "contaredutora"
        ],
        "concluido": false
      },
      {
        "id": "topico_17_5_53oqc",
        "ordem": 5,
        "titulo": "Reversão de Perdas por Desvalorização: Limites Legais e Recálculo da Depreciação Subsequente",
        "tags": [
          "reversaodeperda",
          "depreciacaosubsequente"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_18",
    "numero": 18,
    "titulo": "Aula 18 - Ativo Intangível (CPC 04 / NBC TG 04)",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_18_1_fj37z",
        "ordem": 1,
        "titulo": "Conceito, Critérios Cumulativos de Identificabilidade (Separabilidade ou Contratual/Legal), Controle e Futuros Benefícios Econômicos",
        "tags": [
          "cpc04",
          "ativointangivel",
          "identificabilidade",
          "controle"
        ],
        "concluido": false
      },
      {
        "id": "topico_18_2_j5gl9",
        "ordem": 2,
        "titulo": "Reconhecimento e Mensuração Inicial: Aquisição Separada, Adquiridos em Combinação de Negócios e Subvenções Governamentais",
        "tags": [
          "mensuracaoinicial",
          "custodeaquisicao",
          "combinacaodenegocios"
        ],
        "concluido": false
      },
      {
        "id": "topico_18_3_cc8t7",
        "ordem": 3,
        "titulo": "Ativos Intangíveis Gerados Internamente: Distinção entre Fase de Pesquisa (Despesa Imediata) e Fase de Desenvolvimento (Ativação após Critérios Cumulativos)",
        "tags": [
          "geracaointerna",
          "fasedepesquisa",
          "fasededesenvolvimento",
          "criterioscumulativos"
        ],
        "concluido": false
      },
      {
        "id": "topico_18_4_p827u",
        "ordem": 4,
        "titulo": "Vedações ao Reconhecimento: Gastos com Treinamento de Pessoal, Despesas Pré-Operacionais, Marcas e Títulos de Publicações Gerados Internamente",
        "tags": [
          "gastosnaoativaveis",
          "treinamento",
          "marcasinternas"
        ],
        "concluido": false
      },
      {
        "id": "topico_18_5_l27ci",
        "ordem": 5,
        "titulo": "Mensuração Subsequente: Intangíveis com Vida Útil Definida (Amortização e Valor Residual) versus Vida Útil Indefinida (Não Amortizáveis e Teste Anual Obrigatório de Impairment)",
        "tags": [
          "vidautildefinida",
          "amortizacao",
          "vidautilindefinida",
          "testeimpaiment"
        ],
        "concluido": false
      },
      {
        "id": "topico_18_6_89x10",
        "ordem": 6,
        "titulo": "Baixa, Alienação e Exigências Mínimas de Divulgação em Notas Explicativas",
        "tags": [
          "baixadointangivel",
          "divulgacao",
          "notasexplicativas"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_19",
    "numero": 19,
    "titulo": "Aula 19 - Ativo Imobilizado (CPC 27 / NBC TG 27)",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_19_1_lcea6",
        "ordem": 1,
        "titulo": "Conceito, Alcance e Critérios Cumulativos para Reconhecimento de Itens do Imobilizado",
        "tags": [
          "cpc27",
          "ativoimobilizado",
          "nbctg27",
          "criteriosdereconhecimento"
        ],
        "concluido": false
      },
      {
        "id": "topico_19_2_yyguz",
        "ordem": 2,
        "titulo": "Mensuração Inicial e Composição do Custo: Gastos Diretamente Atribuíveis versus Custos Não Ativáveis (Custos Administrativos, de Abertura, Treinamento e Manutenção Periódica)",
        "tags": [
          "custoinicial",
          "gastosdiretamenteatribuiveis",
          "manutencaoperiodica",
          "despesas"
        ],
        "concluido": false
      },
      {
        "id": "topico_19_3_cvvtm",
        "ordem": 3,
        "titulo": "Mensuração Subsequente ao Reconhecimento: Modelo de Custo e Descontinuidade Legal da Reavaliação no Brasil",
        "tags": [
          "mensuracaosubsequente",
          "modelodocusto",
          "reavaliacao"
        ],
        "concluido": false
      },
      {
        "id": "topico_19_4_ge5k8",
        "ordem": 4,
        "titulo": "Depreciação: Momento de Início (Disponibilidade para Uso), Base Depreciável, Valor Residual, Revisão Anual de Vida Útil e Métodos de Cálculo (Linear, Saldos Decrescentes/Soma dos Dígitos e Unidades Produzidas)",
        "tags": [
          "depreciacao",
          "valordepreciavel",
          "valorresidual",
          "metodosdedepreciacao"
        ],
        "concluido": false
      },
      {
        "id": "topico_19_5_d0n86",
        "ordem": 5,
        "titulo": "Baixa, Alienação (Apuração de Ganhos ou Perdas Operacionais) e Requisitos de Divulgação",
        "tags": [
          "baixadoimobilizado",
          "ganhosenaperdas",
          "divulgacoes"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_20",
    "numero": 20,
    "titulo": "Aula 20 - Investimento em Coligada, Controlada e Empreendimento Controlado em Conjunto (CPC 18 / NBC TG 18)",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_20_1_9ev0q",
        "ordem": 1,
        "titulo": "Aspectos Societários e Introdutórios: Conceitos de Coligadas, Controladas, Controle Conjunto e Presunção de Influência Significativa (Lei nº 6.404/76 e CPC 18)",
        "tags": [
          "cpc18",
          "coligadas",
          "controladas",
          "influenciasignificativa"
        ],
        "concluido": false
      },
      {
        "id": "topico_20_2_nmfol",
        "ordem": 2,
        "titulo": "Método da Equivalência Patrimonial (MEP): Obrigatoriedade Legal, Reconhecimento Inicial ao Custo, Datas de Avaliação e Ajustes Decorrentes do Resultado da Investida",
        "tags": [
          "mep",
          "equivalenciapatrimonial",
          "reconhecimentoinicial",
          "resultadoequivalencia"
        ],
        "concluido": false
      },
      {
        "id": "topico_20_3_dz4fk",
        "ordem": 3,
        "titulo": "Tratamento de Resultados Não Realizados em Operações Intercompanhias (Operações Downstream e Upstream conforme ICPC 09)",
        "tags": [
          "lucrosnaorealizados",
          "icpc09",
          "transacoesintercompanhias"
        ],
        "concluido": false
      },
      {
        "id": "topico_20_4_8lvsy",
        "ordem": 4,
        "titulo": "Distribuição de Dividendos e JCP pela Investida: Reflexos Contábeis no MEP (Redução do Saldo da Conta de Investimentos)",
        "tags": [
          "dividendos",
          "jcp",
          "reducaodoinvestimento",
          "fluxofinanceiro"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_21",
    "numero": 21,
    "titulo": "Aula 21 - Provisões, Passivos Contingentes e Ativos Contingentes (CPC 25 / NBC TG 25)",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_21_1_lde7q",
        "ordem": 1,
        "titulo": "Conceito Técnico de Provisão, Alcance da Norma e Distinção entre Passivos Genuínos (*Accruals*), Contas Retificadoras do Ativo (Perdas Estimadas) e Provisões",
        "tags": [
          "cpc25",
          "provisao",
          "accruals",
          "perdasestimadas"
        ],
        "concluido": false
      },
      {
        "id": "topico_21_2_crnjf",
        "ordem": 2,
        "titulo": "Critérios Cumulativos de Reconhecimento: Obrigação Presente (Legal ou Não Formalizada), Evento Passado Gerador de Obrigação, Saída Provável de Recursos (&gt; 50%) e Estimativa Confiável",
        "tags": [
          "reconhecimento",
          "obrigacaolegal",
          "obrigacaonaoformalizada",
          "saidaprovavel"
        ],
        "concluido": false
      },
      {
        "id": "topico_21_3_bynr9",
        "ordem": 3,
        "titulo": "Mensuração e Reavaliação: Melhor Estimativa do Desembolso, Método do Valor Esperado (Grande População de Itens), Ponto Médio de Escala Contínua e Desconto a Valor Presente",
        "tags": [
          "mensuracao",
          "valoresperado",
          "melhorestimativa",
          "descontovalorpresente"
        ],
        "concluido": false
      },
      {
        "id": "topico_21_4_pqtyj",
        "ordem": 4,
        "titulo": "Regras de Movimentação Contábil: Constituição, Reavaliação Periódica, Uso Específico da Provisão e Reversão ao Resultado",
        "tags": [
          "contabilizacao",
          "reversaodeprovisao",
          "despesacomprovisao"
        ],
        "concluido": false
      },
      {
        "id": "topico_21_5_nd8zm",
        "ordem": 5,
        "titulo": "Aplicações Práticas e Casos Específicos: Provisão para Garantias, Contratos Onerosos e Planos de Reestruturação (Plano Detalhado Formal e Expectativa Válida)",
        "tags": [
          "garantias",
          "contratosonerosos",
          "reestruturacao"
        ],
        "concluido": false
      },
      {
        "id": "topico_21_6_7vx9s",
        "ordem": 6,
        "titulo": "Passivos Contingentes e Ativos Contingentes: Conceito, Incerteza e Matriz Decisória de Tratamento Contábil (Provável, Possível e Remoto)",
        "tags": [
          "passivocontingente",
          "ativocontingente",
          "arvorededecisao",
          "notapexplicativa"
        ],
        "concluido": false
      },
      {
        "id": "topico_21_7_i3l8i",
        "ordem": 7,
        "titulo": "Requisitos de Divulgação em Notas Explicativas para Provisões e Contingências Ativas e Passivas",
        "tags": [
          "notasexplicativas",
          "divulgacao",
          "evidenciacao"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_22",
    "numero": 22,
    "titulo": "Aula 22 - Ajuste a Valor Presente (CPC 12 / NBC TG 12)",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_22_1_h51lz",
        "ordem": 1,
        "titulo": "Objetivo, Fundamento Econômico e Relevância do Ajuste a Valor Presente (AVP) para o Valor Preditivo da Informação Contábil",
        "tags": [
          "cpc12",
          "avp",
          "valorpreditivo",
          "relevancia"
        ],
        "concluido": false
      },
      {
        "id": "topico_22_2_ljbpp",
        "ordem": 2,
        "titulo": "Alcance e Diretrizes Gerais da Lei nº 6.404/76 e CPC 12: Obrigatoriedade para Longo Prazo e Aplicação ao Curto Prazo em Casos de Efeito Relevante",
        "tags": [
          "lei6404",
          "longoprazo",
          "curtoprazo",
          "efeitorelevante"
        ],
        "concluido": false
      },
      {
        "id": "topico_22_3_bwo3a",
        "ordem": 3,
        "titulo": "Exceções e Restrições ao AVP: Vedação para Imposto de Renda e Contribuição Social Diferidos e Tratamento de Mútuos/Financiamentos Especiais (Ex.: BNDES)",
        "tags": [
          "excecoesavp",
          "tributosdiferidos",
          "mutuos",
          "bndes"
        ],
        "concluido": false
      },
      {
        "id": "topico_22_4_j4g0q",
        "ordem": 4,
        "titulo": "Diretrizes de Mensuração: Sistemática da Taxa Efetiva de Juros Compostos em Base Exponencial (*Pro Rata Die*), Risco de Crédito da Entidade e Não Equivalência entre Valor Presente e Valor Justo",
        "tags": [
          "taxaefetiva",
          "juroscompostos",
          "proratadie",
          "riscodecredito"
        ],
        "concluido": false
      },
      {
        "id": "topico_22_5_os57l",
        "ordem": 5,
        "titulo": "Contabilização do AVP para Contas Ativas: Operações de Venda a Prazo, Reconhecimento da Receita pelo Valor à Vista e Apropriação Linear vs. Exponencial da Receita Financeira",
        "tags": [
          "contasativas",
          "vendaaprazo",
          "receitafinanceira",
          "contasareceber"
        ],
        "concluido": false
      },
      {
        "id": "topico_22_6_4wsxp",
        "ordem": 6,
        "titulo": "Contabilização do AVP para Contas Passivas: Compras a Prazo de Estoques e Imobilizado e Despesas Financeiras a Apropriar (Juros a Transcorrer)",
        "tags": [
          "contaspassivas",
          "compraaprazo",
          "despesasfinanceiras",
          "fornecedores"
        ],
        "concluido": false
      },
      {
        "id": "topico_22_7_l8o8w",
        "ordem": 7,
        "titulo": "Passivos Não Contratuais, Reversões Operacionais vs. Financeiras e Requisitos Mínimos de Evidenciação em Notas Explicativas",
        "tags": [
          "passivosnaocontratuais",
          "reversaoavp",
          "notasexplicativas"
        ],
        "concluido": false
      }
    ]
  },
  {
    "id": "CGE_23",
    "numero": 23,
    "titulo": "Aula 23 - Mensuração do Valor Justo (CPC 46 / NBC TG 46)",
    "professor": "Gilmar Possati",
    "topicos": [
      {
        "id": "topico_23_1_11ht0",
        "ordem": 1,
        "titulo": "Definição Conceitual de Valor Justo (*Fair Value*): Preço de Saída (*Exit Price*) em Transação Não Forçada entre Participantes do Mercado",
        "tags": [
          "cpc46",
          "valorjusto",
          "fairvalue",
          "precodeceida",
          "transacaonaoforcada"
        ],
        "concluido": false
      },
      {
        "id": "topico_23_2_nv6i0",
        "ordem": 2,
        "titulo": "Elementos da Mensuração: Ativo ou Passivo (Individual ou em Grupo), Participantes Independentes e Conhecedores do Mercado",
        "tags": [
          "participantesdomercado",
          "partesindependentes",
          "unidadegeradoradecaixa"
        ],
        "concluido": false
      },
      {
        "id": "topico_23_3_prz7e",
        "ordem": 3,
        "titulo": "Local de Negociação: Definição de Mercado Principal vs. Mercado Mais Vantajoso e Tratamento Contábil de Custos de Transação e Custos de Transporte",
        "tags": [
          "mercadoprincipal",
          "mercadomaisvantajoso",
          "custosdetransacao",
          "custosdetransporte"
        ],
        "concluido": false
      },
      {
        "id": "topico_23_4_xr8yc",
        "ordem": 4,
        "titulo": "Aplicação a Ativos Não Financeiros: Conceito de Melhor Uso Possível (*Highest and Best Use*) Física, Legal e Financeiramente Viável",
        "tags": [
          "ativosnaofinanceiros",
          "melhorusopossivel",
          "highestbestuse"
        ],
        "concluido": false
      },
      {
        "id": "topico_23_5_x2nge",
        "ordem": 5,
        "titulo": "Técnicas de Avaliação do Valor Justo: Abordagem de Mercado (Múltiplos e Cotações), Abordagem de Custo (Custo de Reposição Atual) e Abordagem de Receita (Fluxo de Caixa Descontado e Modelos de Opções)",
        "tags": [
          "tecnicasdeavaliacao",
          "abordagemdemercado",
          "abordagemdecusto",
          "abordagemdereceita"
        ],
        "concluido": false
      },
      {
        "id": "topico_23_6_umqzt",
        "ordem": 6,
        "titulo": "Hierarquia do Valor Justo e *Inputs*: Nível 1 (Preços Cotados em Mercados Ativos para Itens Idênticos), Nível 2 (Dados Observáveis Direta ou Indiretamente) e Nível 3 (Dados Não Observáveis e Estimativas Internas)",
        "tags": [
          "hierarquiadovalorjusto",
          "nivel1",
          "nivel2",
          "nivel3",
          "dadosobservaveis"
        ],
        "concluido": false
      },
      {
        "id": "topico_23_7_4ldeb",
        "ordem": 7,
        "titulo": "Exigências de Divulgação em Notas Explicativas: Conciliação de Saldos de Nível 3, Transferências entre Níveis e Análise de Sensibilidade",
        "tags": [
          "divulgacao",
          "sensibilidade",
          "notasexplicativas"
        ],
        "concluido": false
      }
    ]
  }
];

export function getContabilidadeGeralRealAulas(): Aula[] {
  return CGE_AULAS_RAW.map(a => ({
    id: a.id,
    numero: a.numero,
    titulo: a.titulo,
    status: StatusAula.NaoIniciado,
    questoesResolvidas: 0,
    questoesAcertadas: 0,
    questoesErradas: 0,
    horasEstudadas: 0,
    professor: a.professor,
    topicos: a.topicos.map(t => ({ ...t }))
  }));
}
