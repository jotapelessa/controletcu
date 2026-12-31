import { Aula, StatusAula } from '../types';
import { parseNotebookLMSumario } from '../utils/sumarioParser';

export const CON_PROF_1 = 'Prof. Ricardo Vale e Profa. Nádia Carolina';
export const CON_PROF_2 = 'Prof. João Trindade';

export const CON_PROF_1_RAW = `
Professor: **Prof. Ricardo Vale e Profa. Nádia Carolina** (Equipe de Direito Constitucional – Estratégia Concursos)[1][2]

# Aula 00: Teoria da Constituição, Aplicabilidade das Normas, Poder Constituinte e Princípios Fundamentais

* [Páginas 3-4] Apresentação do Curso de Direito Constitucional #apresentacao #direitoconstitucional[1][3]
* [Páginas 5-13] Aplicabilidade das Normas Constitucionais #eficaciadasnormas #normasplenas #contidas #programaticas[1][4]
* [Páginas 14-17] Hierarquia das Normas #hierarquia #piramidedekelsen #supremaciaconstitucional[1]
* [Páginas 18-30] Poder Constituinte #poderconstituinte #originario #derivado #clausulaspetreas[1][5]
* [Páginas 31-45] Princípios Fundamentais #principiosfundamentais #fundamentos #objetivos #relacoesinternacionais[1] Tags gerais: teoria da constituição, normas constitucionais, poder constituinte, princípios fundamentais, cf88[1]

# Aula 01: Teoria Geral dos Direitos Fundamentais

* [Páginas 3-7] Gerações dos Direitos Fundamentais #geracoesdedireitos #dimensoes #direitosfundamentais[8]
* [Páginas 8-11] Características dos Direitos Fundamentais #caracteristicas #universalidade #indisponibilidade #relatividade[8]
* [Páginas 12-16] Direitos Fundamentais – Limites e Eficácia #eficaciahorizontal #limites #teoriadosdireitos[8] Tags gerais: teoria geral dos direitos fundamentais, direitos humanos, eficácia horizontal, cf88[8]

# Aula 02: Direitos e Deveres Individuais e Coletivos I (Art. 5º, I a XXXI)

* [Páginas 3-54] Direitos e Deveres Individuais e Coletivos (art. 5º, I a XXXI, CF/88) #art5 #vida #igualdade #liberdade #propriedade #intimidade #inviolabilidade[9] Tags gerais: direitos individuais, direitos e garantias fundamentais, art 5 cf88[9]

# Aula 03: Direitos e Deveres Individuais e Coletivos II (Art. 5º, XXXII a LXXIX) e Remédios Constitucionais

* [Páginas 3-55] Direitos e Deveres Individuais e Coletivos (art. 5º, XXXII a LXXIX, CF/88) #art5 #garantiasprocessuais #devidoprocessolegal #juizonatural #juri[10]
* [Páginas 56-62] Habeas Corpus #habeascorpus #liberdadedelocomocao #remediosconstitucionais[10][11]
* [Páginas 63-65] Habeas Data #habeasdata #acessoainformacao #remediosconstitucionais[10]
* [Páginas 66-71] Mandado de Segurança Individual #mandadodeseguranca #direitoliquidoecerto[10]
* [Páginas 72-74] Mandado de Segurança Coletivo #mandadodesegurancacoletivo #legitimidadecoletiva[10]
* [Páginas 75-81] Mandado de Injunção #mandadodeinjuncao #omissaolegislativa #normasregulamentadoras[10]
* [Páginas 82-84] Ação Popular #acaopopular #patrimoniopublico #cidadania[10]
* [Páginas 85-88] Ação Civil Pública #acaocivilpublica #interessesdifusos #ministeriopublico[10] Tags gerais: remédios constitucionais, direitos e garantias fundamentais, ações constitucionais, art 5 cf88[10]

# Aula 04: Direitos Sociais

* [Páginas 3-11] Direitos Sociais (art. 6º, CF/88) – Introdução e Aspectos Principiológicos #direitossociais #art6 #normasprogramaticas #minimoexistencial[12]
* [Páginas 12-33] Direitos Sociais dos Trabalhadores (art. 7º - art. 11, CF/88) #trabalhadores #salariominimo #direitossindicais #greve #estabilidade[12][13]
* [Páginas 34-38] Direitos dos Trabalhadores Domésticos #trabalhadoresdomesticos #ec72 #igualdadededireitos[12] Tags gerais: direitos sociais, direitos dos trabalhadores, ordem social, cf88[12]

# Aula 05: Nacionalidade

* [Páginas 3-16] Nacionalidade (art. 12 e art. 13, CF/88) #nacionalidade #brasileironato #brasileironaturalizado #cargosprivativos #perdadanacionalidade[14][15] Tags gerais: nacionalidade, cidadania, direitos de nacionalidade, cf88[14]

# Aula 06: Direitos Políticos

* [Páginas 3-26] Direitos Políticos (art. 14 - art. 16, CF/88) #direitospoliticos #sufragio #alistabilidade #elegibilidade #inelegibilidades[16][17] Tags gerais: direitos políticos, soberania popular, sistemas eleitorais, capacidade eleitoral, cf88[16]

# Aula 07: Partidos Políticos

* [Páginas 3-14] Partidos Políticos (art. 17, CF/88) #partidospoliticos #art17 #pluralismopolitico #fidelidadepartidaria #clausuladebarreira #fundopartidario[18] Tags gerais: partidos políticos, direitos políticos, democracia representativa, cf88[18]

# Aula 08: Teoria Geral do Estado, Organização Político-Administrativa e Repartição de Competências

* [Páginas 3-5] Teoria Geral do Estado – O Estado #teoriadoestado #elementosdoestado #soberania[19][20]
* [Páginas 6-8] Teoria Geral do Estado – Características da Federação #federalismo #pactofederativo #vedacaoaosecessao[19][21]
* [Páginas 9-11] Teoria Geral do Estado – Classificação das Federações #classificacaodasfederacoes #modelosfederativos[19]
* [Páginas 12] A Federação Brasileira e a União (art. 18, CF/88) #uniao #art18 #autonomiafederativa[19][22]
* [Páginas 13-19] Organização Político-Administrativa – Estados (art. 25, CF/88) #estadosmembros #constituicaoestadual #competenciaremanescente[19]
* [Páginas 20-22] Organização Político-Administrativa – Distrito Federal (art. 32, CF/88) #distritofederal #leiorganica #competenciacumulativa[19][23]
* [Páginas 23-35] Organização Político-Administrativa – Municípios (art. 29 e art. 29-A, CF/88) #municipios #leiorganica #vereadores #subsidiomunicipal[19]
* [Páginas 36-37] Organização Político-Administrativa – Territórios Federais (art. 33, CF/88) #territoriosfederais #autarquiafederal[19][24]
* [Páginas 38-41] Alterações na estrutura da federação (art. 18, §§ 3º e 4º, CF/88) #desmembramento #fusao #incorporacao #plebiscito[19]
* [Páginas 42] Vedações Federativas (art. 19, CF/88) #vedacoesfederativas #laicidade #isonomiafederativa[19][25]
* [Páginas 43-45] Bens Públicos – Bens da União (art. 20, CF/88) #bensdauniao #art20[19]
* [Páginas 46] Bens Públicos – Bens dos Estados (art. 26, CF/88) #bensdosestados #art26[19]
* [Páginas 47-49] Repartição de Competências e a Federação Brasileira #competencias #principiodapredominanciadeinteresses[19][26]
* [Páginas 50-63] Competências Exclusivas e Privativas da União (art. 21 - art. 22, CF/88) #competenciaexclusiva #competenciaprivativa #delegacaolegislativa[19][27]
* [Páginas 64-66] Repartição de Competências – Competências Comuns dos Entes Federativos (art. 23, CF/88) #competenciacomum #cooperacaofederativa[28]
* [Páginas 67-71] Repartição de Competências – Competências Legislativas Concorrentes (art. 24, CF/88) #competenciaconcorrente #normasgerais #suplementar[28]
* [Páginas 72-74] Repartição de Competências – Competências dos Estados e do Distrito Federal (art. 25, CF/88) #competenciasestaduais #gascanalizado[28]
* [Páginas 75-83] Repartição de Competências – Competências dos Municípios (art. 30, CF/88) #competenciamunicipal #interesselocal[28]
* [Páginas 84-87] Intervenção – Intervenção Federal (art. 34, CF/88) #intervencaofederal #pressupostos #decretodeintervencao[28]
* [Páginas 88-89] Intervenção – Intervenção Estadual (art. 35, CF/88) #intervencaoestadual #municipios[28]
* [Páginas 90] Intervenção – O Controle Político na Intervenção #controlepolitico #apreciacaoparlamentar[28] Tags gerais: organização do estado, federalismo, repartição de competências, intervenção federal, bens públicos[19][28]

# Aula 09: Administração Pública

* [Páginas 3-7] Conceito e Organização da Administração Pública #administracaopublica #administracaodireta #administracaoindireta #descentralizacao[29]
* [Páginas 8] Regime Jurídico da Administração x Regime Jurídico-Administrativo #regimejuridico #supremaciadointeressepublico #indisponibilidade[29]
* [Páginas 9-14] Princípios Explícitos da Administração Pública (art. 37, CF/88) #limpe #legalidade #impessoalidade #moralidade #publicidade #eficiencia[29][32]
* [Páginas 15-16] Princípios Implícitos da Administração Pública #principiosimplicitos #proporcionalidade #razoabilidade #segurancajuridica[29]
* [Páginas 17-61] Agentes Públicos #agentespublicos #concursopublico #cargosemcomissao #acumulacaodecargos #estabilidade #tetoremuneratorio #nepotismo[29]
* [Páginas 62-63] Responsabilidade Civil do Estado #responsabilidadecivil #teoriadoriscoadministrativo #acaoregressiva[29]
* [Páginas 64-67] Outras Disposições Constitucionais #previdenciasocial #regimepropriodeprevidencia #direitossindicais[29][35]
* [Páginas 68-71] Militares dos Estados (art. 42, CF/88) #militaresestaduais #vedacaoagreve #filiacaopartidaria[29] Tags gerais: administração pública, agentes públicos, princípios administrativos, responsabilidade civil do estado, servidores públicos[29]

# Aula 10: Poder Legislativo e Fiscalização Contábil, Financeira e Orçamentária

* [Páginas 3-22] Poder Legislativo: Funções, Estrutura, Reuniões e Comissões #poderlegislativo #bicameralismo #sessaolegislativa #comissoes #cpi[36][37]
* [Páginas 23-27] Atribuições do Congresso Nacional (art. 48 - art. 50, CF/88) #congressonacional #competenciasexclusivas #competenciasprivativas[36]
* [Páginas 28] Atribuições da Câmara dos Deputados (art. 51, CF/88) #camaradosdeputados #competenciaprivativa #autorizacaodeimpeachment[36]
* [Páginas 29-32] Atribuições do Senado Federal (art. 52, CF/88) #senadofederal #julgamentodeimpeachment #sabatina[36]
* [Páginas 33-47] Estatuto dos Congressistas (art. 53 - art. 56, CF/88) #estatutodoscongressistas #imunidadematerial #imunidadeformal #incompatibilidades[36]
* [Páginas 48-67] Fiscalização Contábil, Financeira e Orçamentária (art. 70 - art. 75, CF/88) #controleexterno #tcu #fiscalizacaofinanceira #tribunaldecontas[36] Tags gerais: poder legislativo, congresso nacional, comissões parlamentares de inquérito, controle externo, tcu[36]

# Aula 11: Processo Legislativo Constitucional e Reforma Constitucional

* [Páginas 3-48] Processo Legislativo Constitucional (art. 59; art. 61 - art. 69, CF/88) #processolegislativo #iniciativalegislativa #leicomplementar #leiordinaria #medidaprovisoria #veto[38][39]
* [Páginas 49-60] Reforma Constitucional (art. 60, CF/88) #reformaconstitucional #emendasconstitucionais #limitesdereforma #clausulaspetreas[38][40] Tags gerais: processo legislativo, espécies normativas, reforma da constituição, emendas constitucionais[38]

# Aula 12: Poder Executivo

* [Páginas 3-5] Forma de Governo e Sistema de Governo #formadegoverno #republica #sistemadegoverno #presidencialismo[41][42]
* [Páginas 6-7] Chefia de Estado e Chefia de Governo #chefiadeestado #chefiadegoverno #funcoestipicas[41][42]
* [Páginas 8-10] Investidura e Posse do Presidente da República #presidentedarepublica #requisitosconstitucionais #posse[41][43]
* [Páginas 11] Poder Executivo – Impedimento e Vacância #impedimento #vacancia #duplavacancia[41]
* [Páginas 12-14] Poder Executivo – Substituição e Sucessão #sucessao #linhadesucessao[41]
* [Páginas 15-23] Atribuições do Presidente da República (art. 84, CF/88) #art84 #atribuicoespresidenciais #decretoautonomo #delegacao[41]
* [Páginas 24-32] Responsabilização do Presidente da República (art. 85 - 86, CF/88) #crimesderesponsabilidade #impeachment #crimescomuns #imunidadepenalrelativa[41]
* [Páginas 33-35] Vice-Presidente e Ministros de Estado (art. 87 - art. 88, CF/88) #vicepresidente #ministrosdeestado #atribuicoesdeministros[41]
* [Páginas 36-37] Conselho da República e Conselho de Defesa Nacional (art. 89 - art. 91, CF/88) #conselhodarepublica #conselhodedefesanacional #orgaosdeconsulta[41] Tags gerais: poder executivo, presidente da república, atribuições presidenciais, crimes de responsabilidade, ministros de estado[41]

# Aula 13: Poder Judiciário

* [Páginas 3-5] Órgãos do Poder Judiciário (art. 92, CF/88) #orgaosdojudiciario #art92 #organizacaojudiciaria[50][51]
* [Páginas 6-7] Introdução – Aspectos Gerais #jurisdicao #funcaojurisdicional #inercia[50][52]
* [Páginas 8-12] Garantias do Poder Judiciário #autonomiafinanceira #autonomiaadministrativa #propostaorcamentaria[50]
* [Páginas 13-23] Garantias e Vedações dos Juízes e Estatuto da Magistratura #estatutodamagistratura #vitaliciedade #inamovibilidade #irredutibilidade #vedacoes[50]
* [Páginas 24-29] Ininterruptabilidade, Órgão Especial, "Quinto Constitucional" e Reserva do Plenário #ininterruptabilidade #orgaoespecial #quintoconstitucional #reservadeplenario[50][56]
* [Páginas 30] Justiça de Paz e Juizados Especiais #justicadepaz #juizadosespeciais[50][57]
* [Páginas 31-39] Conselho Nacional de Justiça (art. 103-B, CF/88) #cnj #controleadministrativo #competenciasdocnj #fiscalizacao[50]
* [Páginas 40-52] Supremo Tribunal Federal (art. 101 e art. 102, CF/88) #stf #competenciadostf #recursoextraordinario #repercussaogeral[50]
* [Páginas 53-62] Superior Tribunal de Justiça (art. 104 e art. 105, CF/88) #stj #competenciadostj #recursoespecial #relevanciadaquestaofederal[50]
* [Páginas 63-68] Justiça Federal (art. 106 - art. 110, CF/88) #justicafederal #trf #juizesfederais #competenciafederal[50]
* [Páginas 69-73] Justiça do Trabalho (art. 111 - art. 117, CF/88) #justicadotrabalho #tst #trt #varasdotrabalho[50]
* [Páginas 74-76] Justiça Eleitoral (art. 118 - art. 121, CF/88) #justicaeleitoral #tse #tre #juizeseleitorais[50]
* [Páginas 77] Justiça Militar da União (art. 122 - art. 124) #justicamilitar #stm #auditoriasmilitares[50]
* [Páginas 78-81] Tribunais e Juízes dos Estados (art. 125 e art. 126, CF/88) #justicaestadual #tribunaldejustica #competenciaestadual[50]
* [Páginas 82-100] Precatórios (Art. 100) – Pós ECs 113 e 114 #precatorios #art100 #rpv #regrasdepagamento[50] Tags gerais: poder judiciário, tribunais superiores, cnj, garantias da magistratura, precatórios, cf88[50]

# Aula 14: Funções Essenciais à Justiça

* [Páginas 3-21] Ministério Público (art. 127 - art. 130, CF/88) #ministeriopublico #principiosinstitucionais #garantias #atribuicoesdoMP #pgr[64][65]
* [Páginas 22-25] Conselho Nacional do Ministério Público (art. 130-A, CF/88) #cnmp #controleadministrativo #composicaocnmp[64][66]
* [Páginas 26-30] Advocacia Pública (art. 131 - art. 132, CF/88) #advocaciapublica #agu #procuradoriasestaduais #consultoriajuridica[64][67]
* [Páginas 31] Advocacia (art. 133, CF/88) #advocacia #indispensabilidade #inviolabilidade[64]
* [Páginas 32-37] Defensoria Pública (art. 134 - art. 135, CF/88) #defensoriapublica #acessoaajustica #autonomiafuncional #autonomiaadministrativa[64] Tags gerais: funções essenciais à justiça, ministério público, advocacia pública, defensoria pública, cnmp[64]
`;

export const CON_PROF_2_RAW = `
Professor: **Prof. João Trindade Cavalcante Filho**[1][2]

# Aula 00: Teoria da Constituição[1]

* [Páginas 3-14] Conceitos de Constituição #conceito #teoriadaconstituicao #doutrina[1]
* [Páginas 15-30] Classificação das Constituições #classificacao #tipologiaconstitucional #cf88[1]
* [Páginas 31-39] Normas Constitucionais #aplicabilidade #eficaciadasnormas #joseafonsodasilva[1] Tags gerais: teoria da constituição, classificação das constituições, aplicabilidade das normas constitucionais[1][3]

# Aula 01: Poder Constituinte[2]

* [Páginas 3-29] Poder Constituinte Originário #poderconstituinte #originario #naturezaeincondicionamento[2]
* [Páginas 30-48] Poder Constituinte Derivado #derivado #reformador #decorrente #limitacoesconstitucionais[2]
* [Páginas 49-52] Poder Constituinte Difuso #mutacaoconstitucional #poderdifuso #interpretacaoevolutiva[2] Tags gerais: poder constituinte, reforma constitucional, mutação constitucional[2]

# Aula 02: Princípios Fundamentais[4]

* [Páginas 3-8] Introdução - Princípios e Regras #normasconstitucionais #principios #regras[4]
* [Páginas 9-12] Forma de Governo #formadegoverno #republica[4]
* [Páginas 13-17] Sistema de Governo #sistemadegoverno #presidencialismo[4]
* [Páginas 18-21] Forma de Estado #formadeestado #federacao #pactofederativo[4]
* [Páginas 22-23] Estado de Direito #estadodedireito #segurancajuridica #legalidade[4]
* [Páginas 24-27] Democracia #democracia #soberaniapopular #regimepolitico[4]
* [Páginas 28-32] Fundamentos da República #art1cf #fundamentos #dignidadedapessoahumana[4]
* [Páginas 33-34] Objetivos Fundamentais #art3cf #objetivosfundamentais #metasestatais[4]
* [Páginas 35-36] Princípios das Relações Internacionais #art4cf #relacoesinternacionais #autodeterminacao[4]
* [Páginas 37-47] Separação dos Poderes #art2cf #separacaodos poderes #freios-e-contrapesos[4] Tags gerais: princípios fundamentais, organização político-constitucional, separação de poderes[4]

# Aula 03: Teoria Geral dos Direitos Fundamentais[5]

* [Páginas 3-7] Fundamentos Teórico-Filosóficos #direitosfundamentais #jusnaturalismo #positivismo[5]
* [Páginas 8-25] Características dos Direitos Fundamentais #caracteristicas #universalidade #indisponibilidade #historicidade[5]
* [Páginas 26-31] Titularidade dos Direitos Fundamentais #titularidade #estrangeiros #pessoajuridica[5]
* [Páginas 32-41] Restrições a Direitos Fundamentais #colisaodedireitos #proporcionalidade #limitesdoslimites[5]
* [Páginas 42-48] Fontes dos Direitos Fundamentais #fontes #tratadosinternacionais #blocodeconstitucionalidade[5] Tags gerais: teoria geral dos direitos fundamentais, direitos humanos, regime constitucional[5]

# Aula 04: Direitos Individuais e Coletivos[6]

* [Páginas 3-6] Direito à Vida #direitoavida #biopolitica #aborto #penademorte[6]
* [Páginas 7-16] Direito à Igualdade #igualdade #isonomia #acoesafirmativas[6]
* [Páginas 17-31] Direito à Propriedade #propriedade #funcaosocial #desapropriacao[6]
* [Páginas 32-40] Direito à Segurança Jurídica #segurancajuridica #direitoadquirido #coisajulgada[6]
* [Páginas 41-62] Direito à Liberdade #liberdadedeexpressao #liberdadereligiosa #liberdadedeassociacao[6]
* [Páginas 63-73] Direito à Intimidade e Privacidade #intimidade #privacidade #sigilodedados #inviolabilidadedomiciliar[6] Tags gerais: direitos individuais e coletivos, art. 5º da CF, liberdades fundamentais[6]

# Aula 05: Garantias Individuais e Coletivas[7]

* [Páginas 3-4] Garantias Fundamentais #garantiasfundamentais #protecaodedireitos #instrumentalidade[7]
* [Páginas 5-17] Garantias Processuais Gerais #devidoprocessolegal #contraditorio #ampladefesa #juiznatural[7]
* [Páginas 18-33] Garantias Penais #legalidadepenal #presuncaodeinocencia #individualizacaodapena[7]
* [Páginas 34-57] Remédios Constitucionais #habeascorpus #mandadodeseguranca #habeasdata #mandadodeinjuncao #acaopopular[7] Tags gerais: garantias constitucionais, garantias penais e processuais, ações constitucionais e remédios[7]

# Aula 06: Direitos Sociais e de Nacionalidade[8]

* [Páginas 3-23] Direitos Sociais #direitossociais #art6cf #direitostrabalhistas #seguridade[8]
* [Páginas 24-45] Nacionalidade #nacionalidade #brasileironato #naturalizacao #cargosprivativos[8] Tags gerais: direitos sociais, nacionalidade, perda e reaquisição de nacionalidade[8]

# Aula 07: Direitos Políticos e Partidos Políticos[9]

* [Páginas 3-37] Direitos Políticos #direitospoliticos #cidadania #sufragio #inelegibilidades[9]
* [Páginas 38-50] Partidos Políticos #partidospoliticos #autonomiapartidaria #fidelidadepartidaria #fundopartidario[9] Tags gerais: direitos políticos, capacidade eleitoral ativa e passiva, partidos políticos[9]

# Aula 08: Organização do Estado (Parte Geral)[10]

* [Páginas 3-16] Federação #federacao #pactofederativo #caracteristicasdafederacao[10]
* [Páginas 17-21] Entes Federativos #uniao #estados #distritofederal #municipios[10]
* [Páginas 22-28] Alterações na Estrutura da Federação #criacaodeestados #incorporacao #desmembramento[10]
* [Páginas 29-32] Bens da União e dos Estados #benspublicos #dominialidade #art20cf[10]
* [Páginas 33-46] Intervenção #intervencaofederal #intervencaoestadual #requisitosprocedimentais[10] Tags gerais: organização do estado, federalismo brasileiro, intervenção federal[10]

# Aula 09: Repartição de Competências Federativas[11]

* [Páginas 3-11] Critérios de Distribuição de Competência #principiodopredominiodainteresse #criteriosdedistribuicao[11]
* [Páginas 12-24] Classificação das Competências #competenciaexclusiva #competenciaprivativa #competenciacomum #competenciaconcorrente[11]
* [Páginas 25-55] Casuística #jurisprudenciadoSTF #casuistica #normasgerais[11] Tags gerais: repartição de competências, competências legislativas e materiais, jurisprudência do STF[11]

# Aula 10: Poder Legislativo (Parte Geral)[12]

* [Páginas 3-6] Poder Legislativo - Origem e Estrutura #poderlegislativo #bicameralismo #congressonacional #camaradosdeputados #senadofederal[12] Tags gerais: poder legislativo, bicameralismo federativo, estrutura parlamentar[12]

# Aula 11: Poder Executivo[13]

* [Páginas 3-3] Presidencialismo #presidencialismo #sistemadegoverno #chefiadeestadoechefiadegoverno[13]
* [Páginas 4-12] Presidente da República #presidentedarepublica #eleicao #mandato #vacancia[13]
* [Páginas 13-27] Atribuições do Presidente da República #art84cf #competenciasexecutivas #decretosautonomos[13]
* [Páginas 28-28] Vice-Presidente da República #vicepresidente #sucessao #substituicao[13]
* [Páginas 29-29] Ministros de Estado #ministrosdeestado #requisitos #atribuicoes[13]
* [Páginas 30-35] Prerrogativas (Imunidades) do Presidente da República #imunidades #foroporterrogativadefuncao #inviolabilidade[13]
* [Páginas 36-44] Responsabilidade do Presidente da República #crimecomum #crimederesponsabilidade #impeachment[13]
* [Páginas 45-47] Conselhos Consultivos #conselhodarepublica #conselhodedefesanacional[13] Tags gerais: poder executivo, competências presidenciais, imunidades e responsabilidade[13]

# Aula 12: Poder Judiciário (Parte Geral)[14]

* [Páginas 3-11] Autonomia, Funções e Estrutura do Judiciário Brasileiro #poderjudiciario #estruturajudiciaria #autonomiafinanceira[14]
* [Páginas 12-16] Ingresso como Membro do Judiciário #ingressonamagistratura #concursopublico #quintoconstitucional[14]
* [Páginas 17-21] Garantias dos Membros #garantiasdamagistratura #vitaliciedade #inamovibilidade #irredutibilidade[14]
* [Páginas 22-26] Vedações #vedacoesdamagistratura #quarentenaeleitoralejudicial[14]
* [Páginas 27-27] Promoção #promocao #antiguidade #merecimento[14]
* [Páginas 28-30] Requisitos de Validade das Decisões Judiciais #motivacaodasdecisoes #publicidade #art93ix[14]
* [Páginas 31-35] Regras Organizatórias Básicas #orgaoespecial #reservadeplenario #sumulavinculante[14]
* [Páginas 36-46] Precatórios #precatorios #art100cf #execucaocontraafazendapublica[14] Tags gerais: poder judiciário, estatuto da magistratura, organização e garantias, precatórios[14]

# Aula 13: Competências do Poder Judiciário[15]

* [Páginas 3-16] Justiças Federais Especializadas #justicaeleitoral #justicadotrabalho #justicamilitar[15]
* [Páginas 17-25] Justiça Federal Comum #justicafederal #trf #juizesfederais #art109cf[15]
* [Páginas 26-38] Supremo Tribunal Federal (STF) #stf #guardiadaconstituicao #competenciaoriginaria #recursoextraordinario[15]
* [Páginas 39-39] STJ e Justiça Estadual #stj #tribunaisdejustica #recursoespecial[15]
* [Páginas 40-42] Conselho Nacional de Justiça (CNJ) #cnj #controlegestao #naturezaadministrativa[15]
* [Páginas 43-54] Aprofundamento Jurisprudencial #jurisprudenciadoSTF #jurisprudenciadoSTJ #repercussaogeral[15] Tags gerais: competências do judiciário, STF, STJ, Justiça Federal, Conselho Nacional de Justiça[15]

# Aula 14: Funções Essenciais à Justiça[16]

* [Páginas 3-5] Introdução #funcoesessenciais #acessoajustica #sistemaacusatorio[16]
* [Páginas 6-33] Ministério Público #ministeriopublico #principiosinstitucionais #garantias #vedacoes #atribuicoes #pgr[16]
* [Páginas 34-36] Advocacia Pública #advocaciapublica #agu #pge #pgm[16]
* [Páginas 37-37] Advocacia (Privada) #advocacia #indispensabilidade #inviolabilidade #art133cf[16]
* [Páginas 38-38] Defensoria Pública #defensoriapublica #assistenciajuridicaintegral #autonomiafuncional[16] Tags gerais: funções essenciais à justiça, Ministério Público, Advocacia Pública e Privada, Defensoria Pública[16]

# Aula 15: Controle de Constitucionalidade[17]

* [Páginas 3-4] Supremacia da Constituição #supremaciaconstitucional #hierarquiadasnormas #rigidezconstitucional[17]
* [Páginas 5-11] Espécies de Controle de Validade #controlepreventivo #controlerepressivo #sistemasdecontrole[17]
* [Páginas 12-16] Inconstitucionalidade e suas Espécies #inconstitucionalidadeformal #inconstitucionalidadematerial #viciosnormativos[17]
* [Páginas 17-25] Classificação do Controle #controledifuso #controleconcentrado #viasdecontrole[17]
* [Páginas 26-51] Controle Concentrado #adi #adc #adpf #legitimados #procedimento #medidacautelar[17]
* [Páginas 52-54] Controle Difuso #incidentedeinconstitucionalidade #reservadeplenario #art97cf[17]
* [Páginas 55-58] Controle da Omissão Inconstitucional #adoporomissao #mandadodeinjuncao #moralegislativa[17]
* [Páginas 59-67] Efeitos das Decisões #modulacaotemporal #efeitosergamones #efeitovinculante[17]
* [Páginas 68-70] Controle Estadual #controleestadual #tribunaldejustica #normadereproducaoobrigatoria[17] Tags gerais: controle de constitucionalidade, ações constitucionais, controle difuso e concentrado[17]

# Aula 16: Defesa do Estado e das Instituições Democráticas[18]

* [Páginas 3-9] Estados de Emergência #legalidadeextraordinaria #estadodedefesa #estadodesitio[18]
* [Páginas 10-16] Forças Armadas (arts. 142 e 143) #forcasarmadas #hierarquiaedisciplina #missaoconstitucional #defesanacional[18]
* [Páginas 17-23] Segurança Pública (art. 144) #segurancapublica #orgaosdeseguranca #policiafederal #policiasestaduais[18] Tags gerais: defesa do estado, sistema de crises constitucionais, Forças Armadas, segurança pública[18]

# Aula 17: Sistema Constitucional Tributário[19]

* [Páginas 3-27] Sistema Tributário Nacional #tributos #principios-tributarios #limitacoesde-tributar #imunidades #reformatributaria[19] Tags gerais: direito constitucional tributário, princípios e limitações constitucionais, reforma tributária[19][20]

# Aula 18: Finanças Públicas na CF[21]

* [Páginas 3-3] Introdução - Finanças Públicas #financaspublicas #atividadefinanceira #contextoconstitucional[21]
* [Páginas 4-6] Normas Gerais de Finanças Públicas #art163cf #dividapublica #responsabilidadefiscal[21]
* [Páginas 7-10] Orçamentos #ppa #ldo #loa #principiosorcamentarios[21]
* [Páginas 11-13] Processo Legislativo Orçamentário #processolegislativoorcamentario #art166cf #tramitacaoecomissao[21]
* [Páginas 14-15] Emendas Parlamentares Impositivas ao Orçamento #emendasimpositivas #emendasindividuais #emendasdebancada[21]
* [Páginas 16-16] Vedações Orçamentárias #vedacoesorcamentarias #art167cf #regradeouro[21] Tags gerais: finanças públicas, orçamento público, processo orçamentário, emendas impositivas[21]

# Aula 19: Ordem Econômica[22]

* [Páginas 3-10] Princípios Gerais da Ordem Econômica (arts. 170 a 175) #ordemeconomica #livreiniciativa #funcaosocial #intervencaodoestado[22]
* [Páginas 11-13] Mineração, Hidrocarbonetos Fluidos e Ordenação do Transporte (arts. 176 a 178) #mineracao #monopoliosdauniao #transporte[22]
* [Páginas 14-16] Política Urbana #politicaurbana #art182cf #planodiretor #desapropriacaourbana[22]
* [Páginas 17-19] Política Agrícola #politicaagricola #reformagraria #desapropriacaorural[22]
* [Páginas 20-21] Sistema Financeiro #sistemafinanceironacional #art192cf #regulamentacaobancaria[22] Tags gerais: ordem econômica e financeira, intervenção estatal no domínio econômico, política urbana e fundiária[22]
`;

export function getDirConstitucionalRealAulas(): Aula[] {
  const parsed1 = parseNotebookLMSumario(CON_PROF_1_RAW);
  const parsed2 = parseNotebookLMSumario(CON_PROF_2_RAW);

  const aulas1: Aula[] = parsed1.map((p) => {
    const numStr = String(p.numero).padStart(2, '0');
    const id = `CON_${numStr}`;
    return {
      id,
      numero: p.numero,
      titulo: `Aula ${numStr} - ${p.titulo || ''}`,
      status: StatusAula.NaoIniciado,
      questoesResolvidas: 0,
      questoesAcertadas: 0,
      questoesErradas: 0,
      horasEstudadas: 0,
      professor: CON_PROF_1,
      modulo: 'Ricardo Vale & Nádia Carolina',
      topicos: p.topicos.map((t, idx) => ({
        id: `con_p1_${numStr}_t${idx + 1}`,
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

  const offsetProf2 = aulas1.length; // 15
  const aulas2: Aula[] = parsed2.map((p, idx) => {
    const seqNum = offsetProf2 + idx;
    const seqStr = String(seqNum).padStart(2, '0');
    const pdfNumStr = String(p.numero).padStart(2, '0');
    const id = `CON_${seqStr}`;
    return {
      id,
      numero: seqNum,
      titulo: `Aula ${pdfNumStr} - ${p.titulo || ''}`,
      status: StatusAula.NaoIniciado,
      questoesResolvidas: 0,
      questoesAcertadas: 0,
      questoesErradas: 0,
      horasEstudadas: 0,
      professor: CON_PROF_2,
      modulo: 'João Trindade',
      topicos: p.topicos.map((t, tIdx) => ({
        id: `con_p2_${pdfNumStr}_t${tIdx + 1}`,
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

  return [...aulas1, ...aulas2];
}
