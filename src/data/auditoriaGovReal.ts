import { Aula, StatusAula } from '../types';
import { parseNotebookLMSumario } from '../utils/sumarioParser';

const PROFESSOR_AUD = "Guilherme Sant'Anna e Tonyvan de Carvalho Oliveira";

export const AUD_NOTEBOOKLM_RAW = `
Professor: **Guilherme Sant'Anna e Tonyvan de Carvalho Oliveira**[1][2]

# Aula 00: Conceitos Iniciais de Auditoria e NBC TA 200

* [Páginas 3-5] Motivação e Contextualização #conceito #introducao[1]
* [Páginas 6-15] Classificação de Auditoria #classificacao #tiposdeauditoria[1]
* [Páginas 16-47] NBC TA 200 – Objetivos Gerais do Auditor Independente e Condução da Auditoria #nbcta200 #objetivosgerais #ceticismo #julgamentoprofissional #riscodeauditoria[1]
* [Páginas 48-54] Resumo – Conceitos Iniciais de Auditoria e NBC TA 200 #resumo #esquemas[1] Tags gerais: auditoria independente, nbc ta 200, cfc, seguranca razoavel, ceticismo profissional

# Aula 01: Planejamento da Auditoria e Papéis de Trabalho

* [Páginas 3-6] Contextualização e Fases da Auditoria #fasesdaauditoria #conceito[2]
* [Páginas 7-25] Planejamento da Auditoria (NBC TA 300) #planejamento #estrategiaglobal #planodeauditoria[2][3]
* [Páginas 26-40] Papéis de Trabalho e Documentação de Auditoria (NBC TA 230) #documentacao #papeisdetrabalho #pastacorrente #pastapermanente[4][5]
* [Páginas 41-45] Documentação de Auditoria segundo as NAT/TCU #nat #tcu #controleexterno[4]
* [Páginas 148-153] Resumo em Mapas e Esquemas #resumo #mapasmentais[6] Tags gerais: planejamento, documentacao de auditoria, papeis de trabalho, nbc ta 300, nbc ta 230, nat

# Aula 02: Evidência de Auditoria, Procedimentos de Auditoria e Testes

* [Páginas 3-6] Motivação e Contextualização da Fase de Execução #execucao #contextualizacao[7][8]
* [Páginas 7-22] Evidência de Auditoria (NBC TA 500) #evidencia #suficiencia #adequacao[7][9]
* [Páginas 23-38] Procedimentos de Auditoria para Obtenção de Evidências #procedimentos #inspecao #observacao #recalculo[7][9]
* [Páginas 39-46] Testes de Observância (Controle) e Testes Substantivos #testesdecontrole #testessubstantivos #efetividade[7][10]
* [Páginas 47-55] Confirmações Externas (Circularização - NBC TA 505) #circularizacao #confirmacaoexterna #positiva #negativa[7][11]
* [Páginas 56-69] Procedimentos Analíticos (Revisão Analítica - NBC TA 520) #procedimentosanaliticos #revisaoanalitica[7]
* [Páginas 70-76] Resumo – Evidências, Procedimentos, Testes e Circularização #resumo #esquemas[7] Tags gerais: execucao, evidencias, procedimentos, testes substantivos, confirmacoes externas, nbc ta 500

# Aula 03: Amostragem em Auditoria e Gestão de Qualidade

* [Páginas 3-8] Motivação e Contextualização #amostragem #contextualizacao[12][13]
* [Páginas 9-31] Amostragem em Auditoria (NBC TA 530) #amostragem #riscodeamostragem #estratificacao #tamanhodaamostra[12][14]
* [Páginas 32-40] Amostragem segundo a NBC T 11 #nbct11 #regrasclassicas[12]
* [Páginas 41-45] Resumo – Amostragem em Auditoria #resumo #amostragem[12]
* [Páginas 88-89] Motivação e Contextualização do Controle de Qualidade #gestaodequalidade #qualidade[12][15]
* [Páginas 90-101] Controle (Gestão) de Qualidade na Auditoria (NBC PA 01 / NBC TA 220) #controledequalidade #nbcpa01 #nbcta220 #sistemaqualidade[12][16]
* [Páginas 102-108] Revisão Externa de Qualidade pelos Pares (Peer Review) #revisaopelospares #qualidadeexterna[12]
* [Páginas 109] Resumo – Controle de Qualidade #resumo #qualidade[12] Tags gerais: amostragem, nbc ta 530, gestao de qualidade, nbc pa 01, revisao pelos pares

# Aula 03 (Adendo): Amostragem por Atributos, Unidades Monetárias e Variáveis

* [Páginas 2] Introdução e Manual de Auditoria Financeira do TCU #manualtcu #amostragemtcu[17][18]
* [Páginas 2-3] Amostragem por Atributos e Amostragem por Unidades Monetárias (MUS) #atributos #unidadesmonetarias #mus[17]
* [Páginas 3-12] Amostragem para Testes de Controles #testesdecontrole #desvios[17]
* [Páginas 13-15] Amostragem de Variáveis #variaveis #projecaodedistorcoes #estatistica[19]
* [Páginas 23] Resumo do Adendo de Amostragem #resumo #amostragemtcu[18] Tags gerais: amostragem financeira, auditoria financeira tcu, amostragem por variaveis, mus

# Aula 04: Auditoria Governamental – Tipos, Formas e Instrumentos de Fiscalização

* [Páginas 4-7] Contextualização do Controle da Administração Pública #controlepublico #nat[20][21]
* [Páginas 8-27] Auditoria Governamental: Finalidades, Objetivos, Abrangência, Formas e Tipos (Regularidade e Operacional) #auditoriagovernamental #auditoriaoperacional #auditoriadeconformidade #4es[20][22]
* [Páginas 28-39] Instrumentos de Fiscalização do TCU (RITCU) #instrumentosdefiscalizacao #levantamento #auditoria #inspecao #acompanhamento #monitoramento[20][23]
* [Páginas 111-116] Resumo em Mapas e Esquemas #resumo #controleexterno[24] Tags gerais: controle da administracao publica, auditoria governamental, instrumentos de fiscalizacao, ritcu, 4 es

# Aula 05: Normas da INTOSAI (ISSAI / NBASP)

* [Páginas 3-4] Contextualização Histórica da INTOSAI #intosai #historia[25][26]
* [Páginas 5-14] Declaração de Lima (ISSAI 1) – A Carta Magna da Auditoria Governamental #declaracaodelima #issai1 #independenciaefs[27][28]
* [Páginas 15-18] Normas da INTOSAI: Código de Ética #eticaintosai #principioseticos[27][29]
* [Páginas 19-32] Padrões de Auditoria da INTOSAI #padroesdeauditoria #postauditoria #relatorios[27]
* [Páginas 33-59] Normativa de Referência Internacional: ISSAI 100, 200, 300 e 400 (NBASP) #issai100 #issai200 #issai300 #issai400 #nbasp #certificacao #relatoriodireto[27][32]
* [Páginas 60-62] Código de Ética da INTOSAI (ISSAI 30) #issai30 #valoreseticos[27][33]
* [Páginas 124-132] Resumo em Mapas e Esquemas #resumo #mapasmentais #issai[34] Tags gerais: intosai, issai, nbasp, declaracao de lima, issai 100, issai 30, setor publico

# Aula 06: Normas de Auditoria do TCU (NAT) e Manual de Auditoria Operacional

* [Páginas 4-8] Bases Conceituais das NAT: Accountability e Auditoria Governamental #nat #accountability #tcu[35][36]
* [Páginas 9] Estrutura das Normas de Auditoria do TCU #estruturanat #padroes[36]
* [Páginas 10-26] Planejamento e Execução segundo as NAT #planejamentotcu #execucaotcu #supervisao #comunicacao[37]
* [Páginas 27-43] Comunicação de Resultados e Relatório de Auditoria nas NAT #relatoriotcu #comunicacaoderesultados[38]
* [Páginas 44-51] Manual de Auditoria Operacional (MANOP): Dimensões de Desempenho (Economicidade, Eficiência, Eficácia, Efetividade e Equidade) #manop #dimensoesdedesempenho #equidade[38]
* [Páginas 52] Processo e Critérios de Seleção de Objetos de Auditoria Operacional #selecaodetemas #criterios[39]
* [Páginas 53-57] Planejamento e Matriz de Planejamento #matrizdeplanejamento #questoesdeauditoria[40][41]
* [Páginas 58-61] Execução, Achados de Auditoria e Matriz de Achados #achadodeauditoria #matrizdeachados[42]
* [Páginas 62-63] Relatório, Monitoramento e Plano de Ação #relatoriooperacional #monitoramento #planodeacao[42][43]
* [Páginas 64] Controle de Qualidade em Auditorias Operacionais #controledequalidade #paineisdereferencia[43][44]
* [Páginas 65-70] Estratégias Metodológicas e Técnicas de Análise #metodologias #tecnicascoleta[45]
* [Páginas 71-73] Matriz de Responsabilização #matrizderesponsabilizacao #conduta #nexo #culpabilidade[44][45]
* [Páginas 74-80] Instrumentos de Fiscalização Conforme Normas do TCU #instrumentosfiscalizacao #ritcu[44][45]
* [Páginas 127-134] Resumo em Mapas e Esquemas #resumo #mapasnattcu[46] Tags gerais: tcu, nat, manop, matriz de planejamento, matriz de achados, matriz de responsabilizacao, monitoramento

# Aula 07: Fraude e Erro, Risco de Auditoria e Materialidade

* [Páginas 3-5] Motivação e Contextualização de Fraude e Erro #fraudeerro #conceitos[47]
* [Páginas 6-27] Fraude e Erro na Auditoria Independente (NBC TA 240) #nbcta240 #responsabilidadedoauditor #triangulodafraude[47]
* [Páginas 28-32] Resumo – Fraude e Erro #resumo #fraudeerro[47]
* [Páginas 66-67] Motivação e Contextualização do Risco de Auditoria #riscodeauditoria #contexto[47]
* [Páginas 68-81] Risco de Auditoria e suas Dimensões (NBC TA 315 / NBC TA 330) #riscodeauditoria #riscoinferente #riscodecontrole #riscodedeteccao #rdr[47]
* [Páginas 82] Resumo – Risco de Auditoria #resumo #modeloderiscos[47]
* [Páginas 118-119] Motivação e Contextualização de Materialidade #materialidade #relevancia[47][48]
* [Páginas 120-132] Relevância e Materialidade na Auditoria (NBC TA 320 / NBC TA 450) #nbcta320 #materialidadedeexecucao #limiaracima[47][48]
* [Páginas 133] Resumo – Relevância e Materialidade na Auditoria #resumo #materialidade[47] Tags gerais: fraude e erro, nbc ta 240, modelo de risco de auditoria, materialidade, nbc ta 320

# Aula 08: Controle Interno e Estruturas Conceituais

* [Páginas 3-4] Motivação e Contextualização de Controle Interno #controleinterno #governanca[49]
* [Páginas 5-37] Controle Interno: Conceitos, Modelos COSO I e COSO II (ERM), NBC T 16.8, NBC TA 315 (R2) e NBC TA 265 #coso #estruturacoso #componentesdocontrole #nbct168 #nbcta315r2 #comunicacaodedeficiencias[49][50]
* [Páginas 38-46] Resumo em Mapas e Esquemas – Controle Interno #resumo #mapasmentais #controleinterno[49] Tags gerais: controle interno, coso erm, componentes do controle, deficiencias de controle, nbc ta 315

# Aula 09: Formação da Opinião e Emissão do Relatório de Auditoria

* [Páginas 4-6] Contextualização da Emissão de Relatório #relatoriodauditoria #opiniao[51][52]
* [Páginas 7-19] Formação da Opinião e Emissão do Relatório (NBC TA 700) #nbcta700 #opiniaonaomodificada #estruturadorelatorio[51][53]
* [Páginas 20-29] Opinião Modificada (NBC TA 705) #nbcta705 #ressalva #opiniaoadversa #abstencaodeopiniao[51][54]
* [Páginas 30-39] Parágrafo de Ênfase e Parágrafo de Outros Assuntos (NBC TA 706) #nbcta706 #paragrafodeenfase #outrosassuntos[51]
* [Páginas 40-41] Principais Assuntos de Auditoria (PAA - NBC TA 701) e Novidades do Relatório #paa #nbcta701 #principaisassuntos[55][58]
* [Páginas 42-60] Parecer dos Auditores Independentes segundo a Antiga NBC T 11 #nbct11 #parecersemressalva #historico[55]
* [Páginas 61-65] Classificações e Tipos do Relatório de Auditoria Governamental #relatoriogovernamental #sumarioexecutivo #nags[61][62]
* [Páginas 162-166] Resumo em Mapas e Esquemas #resumo #esquemasopiniao[63][64] Tags gerais: relatorio do auditor, formacao de opiniao, opiniao modificada, paragrafos de enfase, paa, nbc ta 700

# Aula 10: Instrução Normativa TCU nº 84/2020 – Prestação e Tomada de Contas

* [Páginas 2] Contextualização e Visão Geral da IN TCU 84/2020 #intcu84 #contexto #prestacaodecontas[65]
* [Páginas 3-7] Tópico 1 – Glossário (UPC, Relato Integrado e Relatório de Gestão) #upc #relatointegrado #relatoriodegestao #glossario[65][66]
* [Páginas 8-11] Tópico 2 – Prestação de Contas (Princípios e Elementos Formadores) #prestacaodecontas #principios #transparencia #focoestrategico[65][67]
* [Páginas 12-14] Tópico 3 – Auditoria e Certificação de Contas #certificacaodecontas #auditoriadecontas #parecerci[65]
* [Páginas 15] Tópico 4 – Sistema de Controle Interno na Prestação de Contas #controleinterno #declaracaodeconformidade[65]
* [Páginas 16] Tópico 5 – Tomada de Contas Especial e Ordinária #tomadadecontas #instauracao[65]
* [Páginas 17-18] Tópico 6 – Processos e Julgamento das Contas #julgamentodecontas #processos[65]
* [Páginas 19] Critérios de Materialidade no Âmbito das UPCs #materialidade #relevanciafinanceira[65][68] Tags gerais: in tcu 84/2020, prestacao de contas, relato integrado, auditoria e certificacao de contas, upc

# Aula 11: Auditoria Interna – IIA e o Modelo das Três Linhas

* [Páginas 3-4] Estrutura IPPF/IIA: Missão e Definição da Auditoria Interna #ippf #iia #missaoauditoriainterna[69]
* [Páginas 4-44] Orientações Mandatórias: Código de Ética e Normas Internacionais (Normas de Atributos, Desempenho e Implantação) #codigodeetica #normasdeatributos #normasdedesempenho #assurance #consultoria[71]
* [Páginas 45-49] O Papel da Auditoria Interna na Gestão de Riscos Corporativos (GRC) #grc #gestaoderiscos #papeislegitimos[71][72]
* [Páginas 50-57] O Modelo das Três Linhas do The IIA (Princípios, Papéis da 1ª, 2ª e 3ª Linhas e Interações) #modelodastreslinhas #orgaodegovernanca #primeiralinha #segundalinha #terceiralinha[72][74]
* [Páginas 103-106] Resumo em Mapas e Esquemas #resumo #auditoriainterna #treslinhas[75] Tags gerais: auditoria interna, iia, ippf, modelo das tres linhas, gestao de riscos, servicos de avaliacao e consultoria

# Aula 12: Manual de Auditoria Operacional do TCU (Versão 2020)

* [Páginas 2] Considerações Iniciais e Aplicabilidade do Manual #manualtcu2020 #auditoriaoperacional[76]
* [Páginas 3-4] Capítulo 1 – Introdução, Normas Internacionais e Conceitos de Auditoria Operacional (4 E's) #conceito #4es #economicidade #eficiencia #eficacia #efetividade[76][77]
* [Páginas 5-7] Capítulo 2 – Requisitos Gerais e Papéis de Trabalho #requisitosgerais #papeisdetrabalho #qualidadedaprovadocumental[78][79]
* [Páginas 8-9] Capítulo 3 – Seleção de Temas (Materialidade, Relevância, Risco e Auditabilidade) #selecaodetemas #materialidade #risco #auditabilidade[78][80]
* [Páginas 9-11] Capítulo 4 – Planejamento (Análise Preliminar, Critérios, Matriz de Planejamento, Teste-Piloto e Plano de Auditoria) #planejamentodaoperacional #matrizdeplanejamento #testepiloto[78][81]
* [Páginas 12-13] Capítulo 5 – Execução (Técnicas Quantitativas e Qualitativas de Coleta e Análise de Dados) #execucaooperacional #coletadedados #analisededados #triangulacao[82][83]
* [Páginas 13-14] Capítulo 6 – Relatório e Divulgação (Lógica Conceitual do Relatório de Auditoria Operacional) #relatoriooperacional #logicaconceitual #achados[82][83]
* [Páginas 14-15] Capítulo 7 – Monitoramento e Formas de Monitoramento #monitoramento #deliberacoestcu #efetividade[83][84] Tags gerais: manual de auditoria operacional tcu 2020, mao, matriz de planejamento, tecnicas de coleta, monitoramento

# Aula 13: Estrutura Conceitual para Trabalhos de Asseguração

* [Páginas 3] Motivação da Aula e Contexto Normativo #asseguracao #motivacao[85]
* [Páginas 4-25] Estrutura Conceitual para Trabalhos de Asseguração (NBC TA / NBC TO 3000 / NBC TR: Asseguração Razoável vs. Limitada, Relação Tripartite, Objeto e Critérios) #trabalhosdeasseguracao #relacaotripartite #asseguracaorazoavel #asseguracaolimitada #nbcto3000[85]
* [Páginas 26-27] Resumo – Estrutura Conceitual para Trabalhos de Asseguração #resumo #esquemasasseguracao[85] Tags gerais: trabalhos de asseguracao, cfc, asseguracao razoavel, asseguracao limitada, nbc to 3000

# Aula 14 (Aula Extra): Auditoria Interna (NBC TI 01 e NBC PI 01)

* [Páginas 3] Contextualização das Normas Brasileiras de Auditoria Interna do CFC #nbcti01 #cfc #contextualizacao[86][87]
* [Páginas 4-34] Auditoria Interna: Conceito, Planejamento, Procedimentos, Papéis de Trabalho, Riscos e Relatório (NBC TI 01 e NBC PI 01) #nbcti01 #nbcpi01 #papeisdetrabalho #procedimentosinternos #relatoriodaauditoriainterna[86]
* [Páginas 35-39] Resumo em Mapas e Esquemas – Auditoria Interna segundo o CFC #resumo #auditoriainternacfc[86] Tags gerais: auditoria interna cfc, nbc ti 01, nbc pi 01, papeis de trabalho internos, recomendacoes
`;

export function getAuditoriaGovRealAulas(): Aula[] {
  const parsed = parseNotebookLMSumario(AUD_NOTEBOOKLM_RAW);
  return parsed.map((p) => {
    const isAdendo = !Number.isInteger(p.numero);
    const numStr = isAdendo
      ? `${String(Math.floor(p.numero)).padStart(2, '0')}A`
      : String(p.numero).padStart(2, '0');
    const id = `AUD_${numStr}`;
    const baseTitulo = (p.titulo || '').replace(/^\(Adendo\)\s*/i, '').trim();
    const titulo = isAdendo
      ? `Aula ${String(Math.floor(p.numero)).padStart(2, '0')} (Adendo) - ${baseTitulo}`
      : `Aula ${numStr} - ${p.titulo || ''}`;

    return {
      id,
      numero: p.numero,
      titulo,
      status: StatusAula.NaoIniciado,
      questoesResolvidas: 0,
      questoesAcertadas: 0,
      questoesErradas: 0,
      horasEstudadas: 0,
      professor: p.professor || PROFESSOR_AUD,
      topicos: p.topicos.map((t, idx) => ({
        id: `aud_${numStr.toLowerCase()}_t${idx + 1}`,
        ordem: t.ordem,
        titulo: t.titulo,
        paginaInicio: t.paginaInicio,
        paginaFim: t.paginaFim,
        tags: t.tags,
        concluido: false
      })),
      tags: p.tags,
      sumarioRaw: p.sumarioRaw
    };
  });
}
