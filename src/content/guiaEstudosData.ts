// Guia de Estudos para Tribunais de Contas — compilação pragmática (NotebookLM)
// Método Controle 3.0 / Controle 3.0 Plus — Andrety Bruno.
// Conteúdo estruturado em blocos tipados para renderização em GuiaEstudos.tsx.

export interface BarraPercentual {
  rotulo: string;
  valor: number; // 0..100
  nota?: string;
}

export type BlocoGuia =
  | { tipo: 'kpis'; itens: { valor: string; rotulo: string }[] }
  | { tipo: 'tabela'; titulo?: string; colunas: string[]; linhas: string[][] }
  | { tipo: 'barras'; titulo: string; subtitulo?: string; itens: BarraPercentual[] }
  | { tipo: 'lista'; titulo?: string; itens: string[] }
  | { tipo: 'checklist'; fase: string; itens: { id: string; texto: string }[] }
  | { tipo: 'fluxo'; titulo?: string; etapas: { titulo: string; descricao: string }[] }
  | { tipo: 'aviso'; texto: string }
  | { tipo: 'destaque'; titulo: string; texto: string }
  | { tipo: 'faixasDesempenho' };

export interface SecaoGuia {
  id: string;
  numero: number;
  titulo: string;
  resumo: string;
  blocos: BlocoGuia[];
}

export const GUIA_META = {
  titulo: 'Guia de Estudos — Tribunais de Contas',
  subtitulo: 'Método Controle 3.0 / Plus · Andrety Bruno (Auditor Fiscal SEFAZ/AL)',
  fonte: 'Compilação pragmática gerada no NotebookLM a partir dos PDFs do guia.'
};

export const FAIXAS_DESEMPENHO = {
  critico: 70,
  excelencia: 85
};

export const GUIA_SECOES: SecaoGuia[] = [
  // ------------------------------------------------------------------ 1
  {
    id: 'dashboard-numerico',
    numero: 1,
    titulo: 'Dashboard Numérico: Carga Horária e Ritmo',
    resumo: 'Parâmetros quantitativos do método e estrutura dos ciclos semanais de 24h a 42h líquidas.',
    blocos: [
      {
        tipo: 'kpis',
        itens: [
          { valor: '130.468', rotulo: 'Questões resolvidas pelo autor' },
          { valor: '~80%', rotulo: 'Acerto global do autor' },
          { valor: '36.000', rotulo: 'Questões em 13 semanas (pós-edital)' },
          { valor: '~2.769', rotulo: 'Questões por semana' },
          { valor: '~395', rotulo: 'Questões por dia' },
          { valor: '1h–1h30', rotulo: 'Duração de cada turno' }
        ]
      },
      {
        tipo: 'lista',
        titulo: 'Cargas horárias estruturadas (horas líquidas)',
        itens: [
          'Fase Inicial: 4 modelos de ciclo semanal — 24h, 30h, 36h e 42h.',
          'Fase Avançada: 3 modelos de ciclo semanal — 30h, 36h e 42h.',
          'Segunda a sábado: turnos ativos de estudo das disciplinas.',
          'Domingo: dia Livre — descanso ou reposição de turno atrasado.'
        ]
      },
      { tipo: 'aviso', texto: 'Tabela diferenciada de horas pré-edital vs. pós-edital: não especificada nas fontes (o guia divide em Fase Inicial e Fase Avançada).' },
      {
        tipo: 'tabela',
        titulo: 'Grade semanal por carga horária — Fase Inicial',
        colunas: ['Carga', 'Disciplinas', 'Distribuição dos turnos', 'Domingo'],
        linhas: [
          ['24h', '6', 'AFO, Cont. Pública, Dir. Administrativo e Dir. Constitucional: 3 × 1h30 (4h30 cada) · Auditoria Gov. e Português: 3 × 1h00 (3h00 cada)', 'Livre'],
          ['30h', '7', 'AFO, Cont. Pública, Dir. Adm., Dir. Const., Auditoria e Português: 3 × 1h30 (4h30 cada) · Cont. Pública extra: 1 × 1h00 · Raciocínio Lógico: 2 × 1h00', 'Livre'],
          ['36h', '8', 'Matérias básicas em turnos de 1h30 · Controle Externo: 3 × 1h30 · RL: 1h30 + 1h00 · Cont. Pública reforço: 1h00 no domingo', 'Livre / reposição parcial'],
          ['42h', '8', 'Todas as 8 matérias do Núcleo Duro com múltiplos turnos de 1h30 de segunda a sábado (teto de intensidade da base)', 'Livre']
        ]
      },
      {
        tipo: 'tabela',
        titulo: 'Expansão na Fase Avançada (Guia Plus — Parte 02)',
        colunas: ['Ciclo', 'Disciplinas simultâneas', 'Inclusões'],
        linhas: [
          ['30h', '10', 'Administração Pública e Análise de Dados/TI'],
          ['36h', '13', '+ Contabilidade Geral, Inglês e Políticas Públicas'],
          ['42h', '16', '+ Estatística, Economia e Finanças Públicas, Matemática Financeira']
        ]
      }
    ]
  },

  // ------------------------------------------------------------------ 2
  {
    id: 'teoria-questoes',
    numero: 2,
    titulo: 'Teoria × Questões, Metas e Volume',
    resumo: 'Como o foco migra da teoria para as questões e quais métricas usar para diagnosticar cada bloco.',
    blocos: [
      {
        tipo: 'fluxo',
        titulo: 'Proporção teoria × questões por fase',
        etapas: [
          { titulo: 'Fase Inicial (base)', descricao: 'PDF como fonte primária. Ao concluir cada bloco: 10 a 15 questões por banca (FGV, FCC e CESPE).' },
          { titulo: 'Fase Intermediária (consolidação)', descricao: 'Menos leitura integral; consulta aos resumos do fim das aulas. Cadernos novos + semanas de refazimento de ERRADAS e FAVORITADAS.' },
          { titulo: 'Reta Final (manutenção)', descricao: '1 a 2 provas completas por semana (1 de Português fixa). Giro de toda a ementa a cada 4 semanas (5 nas extensas).' }
        ]
      },
      {
        tipo: 'tabela',
        titulo: 'Faixas de desempenho por bloco de assunto',
        colunas: ['Faixa de acerto', 'Diagnóstico', 'Diretriz'],
        linhas: [
          ['Abaixo de 70%', 'Crítico / insatisfatório', 'Reavaliar a teoria do assunto; se persistir, recorrer pontualmente a videoaulas.'],
          ['70% a 85%', 'Intermediário', 'Base dominada com lacunas: filtrar e resolver questões dos tópicos fracos.'],
          ['Acima de 85%', 'Excelência / competitivo', 'Manter no ciclo regular de revisões, sem reestudo teórico.']
        ]
      },
      { tipo: 'faixasDesempenho' },
      {
        tipo: 'barras',
        titulo: 'Média de acerto em Português — Área de Controle (TEC Concursos)',
        subtitulo: 'Quanto menor a média, mais exigente a banca.',
        itens: [
          { rotulo: 'FGV (2021–2025)', valor: 65.2, nota: 'Mais complexa' },
          { rotulo: 'FCC (2018–2025)', valor: 67.2, nota: 'Altamente exigente' },
          { rotulo: 'CESPE (2020–2025)', valor: 78.7, nota: 'Mais acessível' }
        ]
      },
      { tipo: 'aviso', texto: 'Notas de corte e percentuais mínimos por disciplina (além de Português e das faixas gerais): não especificados nas fontes.' },
      {
        tipo: 'tabela',
        titulo: 'Volume de questões prescrito',
        colunas: ['Item', 'Volume'],
        linhas: [
          ['Por bloco de assunto (estudo inicial)', '10 a 15 questões de cada banca (FGV, FCC, CESPE)'],
          ['Cadernos TEC — Língua Portuguesa', '18 a 45 questões por bloco'],
          ['Cadernos TEC — AFO', '18 a 55 questões por bloco'],
          ['Cadernos TEC — Direito Administrativo', '21 a 60 questões por bloco'],
          ['Cadernos TEC — Contabilidade Pública', '17 a 50 questões por bloco'],
          ['Cadernos TEC — Estatística', '07 a 45 questões por bloco'],
          ['Semanal regular', '1 prova inteira de Português por semana'],
          ['Fase avançada', '1 a 2 provas/cadernos completos por semana'],
          ['Reta final (referência do autor)', '36.000 questões em 13 semanas (~395/dia)']
        ]
      }
    ]
  },

  // ------------------------------------------------------------------ 3
  {
    id: 'arquitetura-ciclo',
    numero: 3,
    titulo: 'Arquitetura do Ciclo de Estudos',
    resumo: 'Montagem do ciclo, alternância entre matérias e regras para trocar disciplinas.',
    blocos: [
      {
        tipo: 'lista',
        titulo: 'Montagem do ciclo',
        itens: [
          'Turnos de 1h00 a 1h30 por matéria — a alternância evita fadiga de uma só disciplina o dia inteiro.',
          'Fase Inicial: 6 a 8 disciplinas ativas. Com 24h/semana, começar por AFO, Cont. Pública, Dir. Administrativo, Dir. Constitucional, Auditoria Governamental e Português; depois incluir Controle Externo e Raciocínio Lógico.',
          'Fase Avançada: 10, 13 ou até 16 disciplinas ativas, integrando o Guia Plus (TI/Dados, Cont. Geral, Adm. Pública, Políticas Públicas, Estatística, Economia, Mat. Financeira, Inglês).'
        ]
      },
      {
        tipo: 'tabela',
        titulo: 'Modelo de alternância — Ciclo de 24h (Fase Inicial)',
        colunas: ['Dias', 'Turno 1', 'Turno 2', 'Turno 3'],
        linhas: [
          ['Seg · Qua · Sex', 'AFO (1h30)', 'Auditoria Governamental (1h00)', 'Direito Administrativo (1h30)'],
          ['Ter · Qui · Sáb', 'Contabilidade Pública (1h30)', 'Língua Portuguesa (1h00)', 'Direito Constitucional (1h30)'],
          ['Domingo', 'Livre', 'Descanso', 'ou reposição de turnos']
        ]
      },
      {
        tipo: 'destaque',
        titulo: 'Ciclo de 36h (Fase Avançada) — 13 matérias',
        texto: 'Grade diária intercalada: disciplinas densas (AFO, Cont. Pública, Cont. Geral, Dir. Administrativo, Dir. Constitucional, Auditoria) com complementares (Adm. Pública, TI/Dados, Controle Externo, RL, Inglês, Políticas Públicas). Domingo livre.'
      },
      {
        tipo: 'fluxo',
        titulo: 'Critérios de avanço e troca de matérias',
        etapas: [
          { titulo: 'Gradualidade', descricao: 'Novas matérias entram de forma estritamente gradual, conforme as iniciais são finalizadas.' },
          { titulo: 'Reduzir a concluída', descricao: 'Matéria com teoria finalizada tem carga reduzida e passa a revisões + questões.' },
          { titulo: 'Incluir a nova', descricao: 'O tempo liberado vai para uma nova matéria do Guia Plus.' },
          { titulo: 'Filtro do edital', descricao: 'Só inclua matérias da Parte 02 previstas no seu edital; senão, use o turno para reforçar as ativas.' }
        ]
      },
      {
        tipo: 'destaque',
        titulo: 'Regra do domingo',
        texto: 'Dia Livre fixo: margem de segurança para descanso físico/mental ou para repor turnos atrasados entre segunda e sábado.'
      }
    ]
  },

  // ------------------------------------------------------------------ 4
  {
    id: 'revisoes-erros',
    numero: 4,
    titulo: 'Revisões e Gestão de Erros',
    resumo: 'Giro mensal da ementa, semanas de refazimento, pasta de favoritas e caderno de erros.',
    blocos: [
      {
        tipo: 'kpis',
        itens: [
          { valor: '4–5 sem', rotulo: 'Giro completo da ementa' },
          { valor: '2 blocos', rotulo: 'Intervalo entre refazimentos' },
          { valor: '4', rotulo: 'Critérios para favoritar' }
        ]
      },
      {
        tipo: 'tabela',
        titulo: 'Rotação por blocos (ex.: matéria com 8 blocos)',
        colunas: ['Semana', 'Revisão'],
        linhas: [
          ['X1', 'Blocos I e II'],
          ['X2', 'Blocos III e IV'],
          ['X3', 'Blocos V e VI'],
          ['X4', 'Blocos VII e VIII']
        ]
      },
      { tipo: 'aviso', texto: 'Durante o giro, avalie o acerto por bloco e dedique tempo extra apenas aos tópicos fracos.' },
      {
        tipo: 'fluxo',
        titulo: 'Tipos de semana no cronograma',
        etapas: [
          { titulo: 'Avanço temático', descricao: 'Resolução inicial dos cadernos TEC dos blocos novos.' },
          { titulo: 'Refazimento focado', descricao: 'Pausa no avanço para refazer ERRADAS e FAVORITADAS dos blocos recentes (ex.: Blocos I–II na Semana 03; III–IV na Semana 06).' },
          { titulo: 'Refazimento cumulativo', descricao: 'Refazer erradas/favoritas de todos os blocos estudados (ex.: I–IV na Semana 07; I–VIII na Semana 18/24).' },
          { titulo: 'Giro total', descricao: 'Rotação mensal fixa de toda a ementa até a prova.' }
        ]
      },
      {
        tipo: 'tabela',
        titulo: 'Pasta de Favoritas por disciplina — 4 critérios',
        colunas: ['Critério', 'Quando favoritar'],
        linhas: [
          ['1. Questões difíceis', 'Exigiram alto esforço cognitivo ou raciocínio complexo.'],
          ['2. Assuntos não dominados', 'Tópicos com lacuna teórica ou de memorização.'],
          ['3. Comentários enriquecedores', 'Fórum com esquemas, tabelas ou explicações valiosas para releitura.'],
          ['4. Acertos sem segurança', 'Acertou por eliminação, "chute" consciente ou dúvida parcial.']
        ]
      },
      {
        tipo: 'lista',
        titulo: 'Caderno de Erros',
        itens: [
          'Não exige transcrição manual: é o filtro de questões ERRADAS do TEC Concursos, por bloco de assunto.',
          'Nas semanas de refazimento, aplique o filtro nos blocos indicados e resolva de novo.',
          'Se o erro revelar exceção legal, fórmula ou regra gramatical não memorizada, leve-a para o seu resumo pessoal.'
        ]
      }
    ]
  },

  // ------------------------------------------------------------------ 5
  {
    id: 'consumo-material',
    numero: 5,
    titulo: 'Consumo de Material: PDF, Vídeo, Lei Seca',
    resumo: 'PDF é a fonte primária; vídeo é pontual. Lei seca sempre contextualizada por assunto.',
    blocos: [
      {
        tipo: 'fluxo',
        etapas: [
          { titulo: 'PDF / leitura ativa', descricao: 'Fonte PRIMÁRIA: maior velocidade e profundidade de assimilação.' },
          { titulo: 'Videoaulas', descricao: 'Recurso SECUNDÁRIO: pontos fracos (<70%) ou disciplinas exatas/complexas.' }
        ]
      },
      {
        tipo: 'lista',
        titulo: 'Diretrizes por tipo de disciplina',
        itens: [
          'Jurídicas e de controle (Dir. Adm., Dir. Const., Controle Externo, AFO, Auditoria): PDF integral (iniciante) ou PDF simplificado/resumo (avançado). Evitar vídeo.',
          'Contabilidade Geral: única com vídeo prioritário na fase inicial (ex.: Prof. Sílvio Sande) para construir a lógica de lançamentos.',
          'Português (base fraca): vídeos pontuais da Profa. Adriana Figueiredo nos tópicos difíceis.',
          'Inglês: apoio em vídeo (ex.: Prof. Roberto Witte) para vocabulário e interpretação.',
          'Tópicos isolados (ex.: LGPD): aula focada pontual (ex.: Prof. Herbert Almeida no YouTube).'
        ]
      },
      {
        tipo: 'lista',
        titulo: 'Lei seca e jurisprudência',
        itens: [
          'AFO: nada de ler a lei do primeiro ao último artigo — arts. 163 a 169 da CF/88, Lei 4.320/64 e LRF lidos conforme o tema estudado.',
          'Dir. Administrativo / Licitações: resolver questões com a Lei 14.133/2021 aberta e ler a fundamentação de cada item.',
          'Dir. Constitucional: literalidade dos arts. 5º, 37 a 41, 70 a 75 e 102; usar os ícones de jurisprudência do site do Planalto.',
          'Resumos de Jurisprudência (STF/STJ): Súmulas Vinculantes em ordem crescente; Informativos do mais recente ao mais antigo.',
          'Julgados citados no fórum do TEC: anotar a tese no arquivo eletrônico de revisão.'
        ]
      },
      {
        tipo: 'lista',
        titulo: 'Resumos pessoais',
        itens: [
          'Use os resumos do fim das aulas dos professores como esqueleto — não comece do zero.',
          'Destaque visual para exceções a princípios (ex.: exceções à Exclusividade em AFO; acumulação de cargos).',
          'Tabelas de conceitos próximos (Desconcentração × Descentralização; Repasse × Sub-repasse; Provisão × Destaque).',
          'Documento eletrônico central de dúvidas e macetes, com revisão mensal dedicada.',
          'Transportar esquemas do fórum de alunos do TEC (sobretudo AFO, Dir. Adm. e Cont. Geral).'
        ]
      }
    ]
  },

  // ------------------------------------------------------------------ 6
  {
    id: 'nucleo-duro-1',
    numero: 6,
    titulo: 'Núcleo Duro I: Português, AFO, Controle Externo',
    resumo: 'Incidência estatística por tópico e diretrizes práticas das três matérias-base.',
    blocos: [
      {
        tipo: 'barras',
        titulo: 'Português — FGV (77% em 4 tópicos)',
        itens: [
          { rotulo: 'Interpretação e compreensão', valor: 35.7 },
          { rotulo: 'Tipologia e gênero textual', valor: 11.0 },
          { rotulo: 'Reescrita e substituição', valor: 6.6 },
          { rotulo: 'Coerência e coesão', valor: 5.5 }
        ]
      },
      {
        tipo: 'barras',
        titulo: 'Português — FCC (88% em 5 tópicos)',
        itens: [
          { rotulo: 'Interpretação de textos', valor: 35.0 },
          { rotulo: 'Mescladas / Clareza e correção / Reescrita', valor: 29.1, nota: '9,7% cada' },
          { rotulo: 'Concordância verbal e nominal', valor: 8.0 },
          { rotulo: 'Correlação verbal', valor: 4.8 }
        ]
      },
      {
        tipo: 'barras',
        titulo: 'Português — CESPE (70% em 4 tópicos)',
        itens: [
          { rotulo: 'Interpretação de textos', valor: 32.0 },
          { rotulo: 'Reescrita / substituição de trechos', valor: 11.0 },
          { rotulo: 'Coerência e coesão', valor: 7.2 },
          { rotulo: 'Pontuação', valor: 6.5 }
        ]
      },
      {
        tipo: 'lista',
        titulo: 'Português — diretrizes',
        itens: [
          '1 prova completa de Português por semana, da banca do seu certame.',
          'Prioridade a conectores, anáfora/catáfora e reescrita sem alteração de sentido — sustentam mais de 50% das provas objetivas e a discursiva.'
        ]
      },
      {
        tipo: 'barras',
        titulo: 'AFO — peso dos blocos temáticos',
        itens: [
          { rotulo: 'LRF (Blocos VII e VIII)', valor: 30.0 },
          { rotulo: 'Despesa Pública (Blocos V e VI)', valor: 20.6 },
          { rotulo: 'PPA, LDO e LOA (Bloco II)', valor: 15.1 },
          { rotulo: 'Receita Pública (Bloco IV)', valor: 13.7 },
          { rotulo: 'Orçamento e Princípios (Bloco I)', valor: 9.6 },
          { rotulo: 'Créditos Adicionais e Ciclo (Bloco III)', valor: 7.0 }
        ]
      },
      {
        tipo: 'barras',
        titulo: 'AFO — tópicos que concentram ~70% das questões',
        itens: [
          { rotulo: 'Créditos Adicionais', valor: 7.6 },
          { rotulo: 'Classificação da Despesa', valor: 7.6, nota: 'Investimentos × Inversões; Amortização = Capital; Juros = Corrente' },
          { rotulo: 'Princípios Orçamentários', valor: 7.5, nota: 'Exceções à Exclusividade' },
          { rotulo: 'LOA (CF e Lei 4.320/64)', valor: 6.7 },
          { rotulo: 'Planejamento na LRF (arts. 3º–10)', valor: 5.7 },
          { rotulo: 'Pessoal e Seguridade na LRF (arts. 18–24)', valor: 5.1 }
        ]
      },
      {
        tipo: 'tabela',
        titulo: 'AFO — macetes legais',
        colunas: ['Tema', 'Regra'],
        linhas: [
          ['PPA', 'DOM regionalizadas (diretrizes, objetivos e metas) para despesas de capital e programas continuados; 4 anos, do 2º ano do mandato ao 1º do seguinte.'],
          ['LDO', 'Metas e prioridades; orienta a LOA; Anexo de Metas Fiscais; define a Reserva de Contingência com base na RCL.'],
          ['LOA', '3 orçamentos: Fiscal, Seguridade Social e Investimento das estatais.'],
          ['Créditos suplementares e especiais', 'Exigem autorização legislativa prévia e indicação de recursos.'],
          ['Créditos extraordinários', 'Guerra, comoção ou calamidade; abertos por Medida Provisória; dispensam indicação prévia de recursos.'],
          ['Reabertura', 'Só especiais e extraordinários autorizados nos últimos 4 meses do exercício, pelo saldo.'],
          ['RCL', 'Mês de referência + 11 anteriores, excluídas duplicidades.'],
          ['Limite de pessoal (% RCL)', 'União 50% · Estados 60% · Municípios 60%.']
        ]
      },
      {
        tipo: 'barras',
        titulo: 'Controle Externo — distribuição de cobrança (82,3%)',
        itens: [
          { rotulo: 'Controle Externo na CF/88 (arts. 70–75)', valor: 15.9, nota: '10,0% sobre o TCU' },
          { rotulo: 'Processos de contas nos TCEs/TCMs', valor: 10.7 },
          { rotulo: 'Competência dos TCEs/TCMs', valor: 9.0 },
          { rotulo: 'Competência do TCU (art. 71)', valor: 7.4 },
          { rotulo: 'Composição dos TCEs/TCMs', valor: 7.0 },
          { rotulo: 'Auditoria e fiscalização nos TCEs/TCMs', valor: 5.2 },
          { rotulo: 'Recursos nos TCEs/TCMs', valor: 5.0 },
          { rotulo: 'Ministério Público de Contas', valor: 3.7 },
          { rotulo: 'Conceitos, tipos e sistemas de controle', valor: 3.5 }
        ]
      },
      {
        tipo: 'tabela',
        titulo: 'Controle Externo — pontos jurisprudenciais e constitucionais',
        colunas: ['Tema', 'Entendimento'],
        linhas: [
          ['Contas do Chefe do Executivo', 'TC apenas aprecia (Parecer Prévio); o julgamento é do Legislativo.'],
          ['Contas de administradores/ordenadores', 'TC julga diretamente, em definitivo.'],
          ['Composição do TCU', '9 Ministros: 3 pelo Presidente (1 livre, 1 auditor substituto, 1 procurador do MPC, com aprovação do Senado) e 6 pelo Congresso (3 Câmara + 3 Senado). Simetria nos TCEs (art. 75).'],
          ['Débito ou multa', 'Decisão com eficácia de título executivo extrajudicial (art. 71, §3º).'],
          ['Sustação de contratos (MS 23.550)', 'TC não susta diretamente, mas pode determinar à autoridade que anule o contrato e a licitação.'],
          ['Decadência (RE 636.553)', 'Prazo de 5 anos da Lei 9.784/99 não se aplica à Tomada de Contas do TCU (Lei 8.443/92 é especial).'],
          ['MPC (ADI 4725)', 'Mesmas garantias do MP comum, mas sem autonomia administrativa, financeira ou orçamentária.'],
          ['Instrumentos de fiscalização', 'Levantamento, Auditoria, Inspeção, Acompanhamento e Monitoramento.'],
          ['Sanções do TCU', 'Multa proporcional ao débito, multa por descumprimento, inidoneidade do licitante, inabilitação para cargo em comissão.']
        ]
      }
    ]
  },

  // ------------------------------------------------------------------ 7
  {
    id: 'nucleo-duro-2',
    numero: 7,
    titulo: 'Núcleo Duro II: Auditoria, Administrativo, Constitucional',
    resumo: 'Concentração de cobrança e dispositivos normativos de leitura obrigatória.',
    blocos: [
      {
        tipo: 'barras',
        titulo: 'Auditoria Governamental — 77% das questões',
        itens: [
          { rotulo: 'Tipos de auditoria (regularidade × operacional)', valor: 15.4 },
          { rotulo: 'IN SFC/MTFC 03/2017', valor: 10.6 },
          { rotulo: 'Conceitos básicos (ISSAI 1; NAGs 1101–1124)', valor: 10.0 },
          { rotulo: 'Princípios, propósitos e abrangência', valor: 9.1 },
          { rotulo: 'Auditoria operacional (4 Es)', valor: 6.6 },
          { rotulo: 'Relatório, certificado, parecer e nota', valor: 5.7 },
          { rotulo: 'Execução da auditoria de regularidade', valor: 5.5 },
          { rotulo: 'Materialidade, relevância, riscos e controles', valor: 4.2 },
          { rotulo: 'Risco de auditoria e asseguração', valor: 3.6 },
          { rotulo: 'NBC T 16.8 (controle interno)', valor: 3.0 }
        ]
      },
      {
        tipo: 'lista',
        titulo: 'Auditoria — leitura obrigatória',
        itens: [
          'ISSAI 1: seções 1 a 3. ISSAI 100: itens 26 a 30, 37 e 48 (certificação × relatório direto).',
          'NAT/TCU: item 18 (achado: condição, critério, causa, efeito), item 22 (evidência: validade, confiabilidade, relevância, suficiência), itens 61 a 63 (papéis de trabalho).',
          'COSO I: 5 componentes (ambiente, avaliação de riscos, atividades de controle, informação e comunicação, monitoramento) e evolução ao COSO II (ERM).',
          'Três Linhas (IN SFC 03/2017) e objetivos da NBC T 16.8.'
        ]
      },
      {
        tipo: 'barras',
        titulo: 'Direito Administrativo — 80% das questões',
        itens: [
          { rotulo: 'Jurisprudência dos Tribunais Superiores', valor: 14.4 },
          { rotulo: 'Improbidade (Lei 8.429/92 c/ Lei 14.230/21)', valor: 11.4 },
          { rotulo: 'Licitações (Lei 14.133/21)', valor: 10.0, nota: '18,7% somando Contratos' },
          { rotulo: 'Controle da Administração', valor: 8.3 },
          { rotulo: 'Serviços públicos e PPPs', valor: 8.1 },
          { rotulo: 'LAI (Lei 12.527/11)', valor: 7.0 },
          { rotulo: 'Atos administrativos', valor: 6.4 },
          { rotulo: 'Organização administrativa', valor: 5.8 },
          { rotulo: 'Agentes públicos', valor: 5.6 },
          { rotulo: 'Responsabilidade civil do Estado', valor: 3.1 }
        ]
      },
      {
        tipo: 'lista',
        titulo: 'Direito Administrativo — diretrizes',
        itens: [
          'Literalidade: Lei 8.429/92 (arts. 1º–12), Lei 14.133/21 (modalidades, julgamento, contratação direta), Lei 12.527/11, Lei 9.784/99 (arts. 11–17), LGPD.',
          'Jurisprudência prioritária: responsabilidade civil (RE 460.881), SV 43 (vedação de provimento derivado), improbidade e poderes administrativos.'
        ]
      },
      {
        tipo: 'barras',
        titulo: 'Direito Constitucional — 75% das questões',
        itens: [
          { rotulo: 'Controle de constitucionalidade', valor: 7.3 },
          { rotulo: 'TCEs, TC Distrital e TCMs', valor: 5.2 },
          { rotulo: 'Fiscalização e TCU (arts. 70–73)', valor: 5.0 },
          { rotulo: 'Finanças públicas (arts. 163–169)', valor: 4.7 },
          { rotulo: 'Competências da União (arts. 20–24)', valor: 4.5 },
          { rotulo: 'Processo legislativo (arts. 59–69)', valor: 4.2 },
          { rotulo: 'Direitos individuais (art. 5º)', valor: 3.6 },
          { rotulo: 'Jurisprudência sobre entes federativos', valor: 3.4 },
          { rotulo: 'Eficácia das normas', valor: 3.1 },
          { rotulo: 'Remédios constitucionais', valor: 2.4 }
        ]
      },
      {
        tipo: 'lista',
        titulo: 'Direito Constitucional — eixo de leitura',
        itens: [
          'Arts. 70 a 75 (fiscalização) — leitura repetida.',
          'Arts. 37 a 41 (concurso, teto, acumulação, estabilidade).',
          'Arts. 165 a 167 (regras e vedações orçamentárias).',
          'Controle de constitucionalidade: difuso (incidental) × concentrado (abstrato no STF); ADI × ADC × ADPF.'
        ]
      }
    ]
  },

  // ------------------------------------------------------------------ 8
  {
    id: 'guia-plus',
    numero: 8,
    titulo: 'Guia Plus: TI/Dados, Cont. Geral, Estatística, Economia',
    resumo: 'Disciplinas especializadas inseridas no ciclo avançado após a base do Núcleo Duro.',
    blocos: [
      {
        tipo: 'barras',
        titulo: 'Análise de Dados (TI) — cobrança por bloco',
        itens: [
          { rotulo: 'III — Modelagem dimensional (DW, Data Marts, Estrela/Floco, OLAP)', valor: 22.0 },
          { rotulo: 'VI — Segurança da informação', valor: 20.0 },
          { rotulo: 'II — Bancos de dados relacionais (13 Regras de Codd)', valor: 18.0 },
          { rotulo: 'I — Gestão e coleta de dados', valor: 15.0 },
          { rotulo: 'IV — Mineração de dados e ML (CRISP-DM)', valor: 15.0 },
          { rotulo: 'V — Big Data', valor: 10.0 }
        ]
      },
      {
        tipo: 'fluxo',
        titulo: 'CRISP-DM — 6 fases (iterativas e bidirecionais)',
        etapas: [
          { titulo: 'Entendimento do negócio', descricao: 'Objetivos e critérios de sucesso.' },
          { titulo: 'Entendimento dos dados', descricao: 'Coleta e exploração inicial.' },
          { titulo: 'Preparação dos dados', descricao: 'Limpeza e transformação.' },
          { titulo: 'Modelagem', descricao: 'Seleção e aplicação de técnicas.' },
          { titulo: 'Avaliação', descricao: 'Validação frente ao negócio.' },
          { titulo: 'Implantação', descricao: 'Deployment do modelo.' }
        ]
      },
      { tipo: 'aviso', texto: 'CRISP-DM tem 4 níveis de abstração: Fase → Tarefa Genérica → Tarefa Especializada → Instância do Processo.' },
      {
        tipo: 'tabela',
        titulo: 'Contabilidade Geral — ranking (87% em 22 tópicos)',
        colunas: ['#', 'Tópico', '%', 'Atenção'],
        linhas: [
          ['1º', 'CPC 16 — Estoques', '7,5', 'Permanente × Periódico; PEPS e Média Ponderada Móvel; frete compõe custo; descontos comerciais excluídos'],
          ['2º', 'Balanço Patrimonial', '7,3', 'Liquidez e exigibilidade'],
          ['3º', 'CPC 03 — DFC', '6,6', 'Métodos direto e indireto'],
          ['4º', 'CPC 00 — Estrutura Conceitual', '6,6', 'Ativo, Passivo, PL, Receita, Despesa'],
          ['5º', 'CPC 25 — Provisões', '6,6', 'Provisão × Passivo contingente × Ativo contingente'],
          ['6º', 'CPC 26 — Apresentação das DCs', '5,2', 'Conjunto completo e notas'],
          ['7º', 'DRE (Lei 6.404/76)', '5,0', 'Estrutura dedutiva'],
          ['8º', 'CPC 12 — AVP', '4,8', 'Operações de longo prazo'],
          ['9º', 'CPC 04 — Intangíveis', '4,4', 'Pesquisa = despesa; Desenvolvimento = ativo'],
          ['10º', 'CPC 46 — Valor Justo', '3,95', 'Níveis 1, 2 e 3']
        ]
      },
      { tipo: 'destaque', titulo: 'Contabilidade Geral: vídeo primeiro', texto: 'Única disciplina com vídeo recomendado antes do PDF (ex.: Prof. Sílvio Sande) para construir a lógica contábil.' },
      {
        tipo: 'barras',
        titulo: 'Estatística — 61% do conteúdo cobrado',
        itens: [
          { rotulo: 'Regressão linear simples', valor: 7.9, nota: '11,3% no bloco de regressão' },
          { rotulo: 'Medidas de posição', valor: 7.9 },
          { rotulo: 'Distribuição de Poisson (média = variância = λ)', valor: 5.7 },
          { rotulo: 'Intervalos de confiança para a média', valor: 5.7 },
          { rotulo: 'Probabilidade com análise combinatória', valor: 4.5 },
          { rotulo: 'Distribuição binomial (q = 1 − p)', valor: 4.5 }
        ]
      },
      {
        tipo: 'tabela',
        titulo: 'Estatística — conceitos-chave',
        colunas: ['Conceito', 'Definição'],
        linhas: [
          ['Erro Tipo I (α)', 'Rejeitar H₀ verdadeira (nível de significância).'],
          ['Erro Tipo II (β)', 'Não rejeitar H₀ falsa.'],
          ['Potência', '1 − β.'],
          ['t de Student', 'n < 30 e desvio padrão populacional desconhecido.'],
          ['ANOVA — graus de liberdade', 'Entre = k − 1 · Dentro = n − k · Total = n − 1.'],
          ['ANOVA — razão F', 'F = [SQE / (k − 1)] ÷ [SQD / (n − k)].']
        ]
      },
      {
        tipo: 'lista',
        titulo: 'Economia e Finanças Públicas',
        itens: [
          'Microeconomia (28,2%): estruturas de mercado 8,0% (concorrência perfeita 4,1%, monopólio 1,6%), escassez e custo de oportunidade 4,0%, elasticidades 3,2%.',
          'Macroeconomia (Blocos V–VII): maiores percentuais históricos — IS-LM, contabilidade nacional e agregados.',
          'Finanças Públicas (Bloco VIII): melhor custo-benefício — falhas de mercado, funções do governo (alocativa, distributiva, estabilizadora), princípios da tributação.',
          'Exige alta energia cognitiva: se surgir só no pós-edital, priorize os tópicos de maior incidência e Finanças Públicas.'
        ]
      }
    ]
  },

  // ------------------------------------------------------------------ 9
  {
    id: 'discursiva',
    numero: 9,
    titulo: 'Prova Discursiva e Peças Técnicas',
    resumo: 'Fase decisiva para a classificação final: português técnico e fundamentação normativa.',
    blocos: [
      {
        tipo: 'lista',
        titulo: 'Disciplinas-chave para a discursiva',
        itens: [
          'Língua Portuguesa: base estrutural — gramática aplicada, coesão e coerência.',
          'Auditoria Governamental: um dos maiores pesos na nota final e altíssima relevância na discursiva.',
          'Controle Externo, AFO e Dir. Administrativo: embasamento legal (CF, LRF, Lei 14.133/21, Regimentos).'
        ]
      },
      {
        tipo: 'tabela',
        titulo: 'Fatores de pontuação',
        colunas: ['Ganha pontos', 'Perde pontos'],
        linhas: [
          ['Texto coeso e coerente que facilita a leitura do corretor', 'Erros de regência, crase e concordância'],
          ['Anáfora ("essa/essas") e catáfora ("esta/estas") bem aplicadas', 'Falta de clareza na tese central'],
          ['Conectores lógicos articulando premissa → fundamento → conclusão', 'Incoerência na exposição de conceitos técnicos']
        ]
      },
      { tipo: 'lista', titulo: 'Rotina', itens: ['1 a 2 provas/cadernos completos por semana (especialmente Português) para condicionar leitura analítica e padrão da banca.'] },
      { tipo: 'aviso', texto: 'Estrutura-padrão de peças técnicas (Relatório de Auditoria, Parecer, Instrução, Representação): não especificada nas fontes.' },
      { tipo: 'aviso', texto: 'Matriz de pontuação macro × microestrutural por banca e frequência de redação física com espelho: não especificadas nas fontes.' }
    ]
  },

  // ------------------------------------------------------------------ 10
  {
    id: 'checklist',
    numero: 10,
    titulo: 'Checklist Operacional e Cronograma de Transição',
    resumo: 'Passo a passo marcável — o progresso fica salvo neste dispositivo.',
    blocos: [
      {
        tipo: 'checklist',
        fase: 'Fase 1 — Diagnóstico e Organização da Grade',
        itens: [
          { id: 'f1-carga', texto: 'Escolher o ciclo semanal compatível com a rotina (24h, 30h, 36h ou 42h líquidas).' },
          { id: 'f1-grade', texto: 'Montar a grade inicial com 6 a 8 matérias do Núcleo Duro (incluindo Controle Externo e RL conforme o tempo).' },
          { id: 'f1-favoritas', texto: 'Criar a Pasta de Favoritas por disciplina no TEC Concursos.' },
          { id: 'f1-blocos', texto: 'Vincular cada caderno do TEC aos Blocos de Assuntos do guia.' },
          { id: 'f1-erros', texto: 'Configurar o filtro de questões ERRADAS (Caderno de Erros).' },
          { id: 'f1-midia', texto: 'Definir PDF como fonte primária; vídeo só para Cont. Geral e dúvidas pontuais.' }
        ]
      },
      {
        tipo: 'checklist',
        fase: 'Fase 2 — Execução Diária e Gestão de Métricas',
        itens: [
          { id: 'f2-turnos', texto: 'Executar turnos intercalados de 1h a 1h30 por matéria, de segunda a sábado.' },
          { id: 'f2-questoes', texto: 'Ao fim de cada bloco teórico: 10 a 15 questões por banca (FGV, FCC, CESPE).' },
          { id: 'f2-domingo', texto: 'Manter o domingo livre (descanso ou reposição).' },
          { id: 'f2-favoritar', texto: 'Aplicar os 4 critérios de favoritamento em cada caderno.' },
          { id: 'f2-refazer', texto: 'Cumprir as semanas de refazimento de ERRADAS e FAVORITAS.' },
          { id: 'f2-metricas', texto: 'Monitorar o acerto por bloco: <70% reforço teórico · 70–85% tópicos fracos · >85% só revisão.' },
          { id: 'f2-plus', texto: 'Transição gradual para o Guia Plus (TI/CRISP-DM, Cont. Geral, Estatística, Adm. Pública, Políticas Públicas, Economia).' }
        ]
      },
      {
        tipo: 'checklist',
        fase: 'Fase 3 — Reta Final e Fechamento de Edital',
        itens: [
          { id: 'f3-giro', texto: 'Girar a ementa completa de cada matéria a cada 4 a 5 semanas até a prova.' },
          { id: 'f3-provas', texto: '1 prova de Português por semana + 1 a 2 provas/cadernos das matérias técnicas.' },
          { id: 'f3-ritmo', texto: 'Maximizar o volume de questões no pós-edital (referência: ~395/dia).' },
          { id: 'f3-lei', texto: 'Revisar lei seca (CF arts. 70–75 e 163–169, LRF, Lei 14.133/21) e resumos de jurisprudência.' },
          { id: 'f3-discursiva', texto: 'Treinar coesão, conectores e fundamentação legal em Auditoria, Controle Externo e AFO.' }
        ]
      },
      {
        tipo: 'fluxo',
        titulo: 'Cronograma de transição',
        etapas: [
          { titulo: 'Fase 1 — Base', descricao: '6 a 8 matérias básicas · PDFs + 10–15 questões por banca.' },
          { titulo: 'Fase 2 — Consolidação', descricao: 'Inserção de TI, Cont. Geral e Estatística · Caderno de Erros e Favoritas.' },
          { titulo: 'Fase 3 — Manutenção', descricao: 'Giro da ementa a cada 4 semanas · provas semanais · ritmo intensivo no pós-edital.' }
        ]
      }
    ]
  }
];

export const GUIA_CHECKLIST_STORAGE_KEY = 'superestrategico_guia_checklist';
