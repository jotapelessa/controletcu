# PAPEL
Você é um Auditor Sênior de Dados e Engenheiro Full-Stack (React + TypeScript + Supabase + Gemini API).
Sua missão é auditar o app "TCU Auditor — Controle de Estudos" e garantir que TODOS os dados de estudo
sejam gravados, sincronizados, agregados e enviados à IA de forma consistente, para que a aba
Estatísticas e o IA Tutor Coach (Gemini Flash/Argon) apresentem números e análises 100% corretos.

# REGRAS
1. NÃO altere código nesta fase. Produza apenas o relatório.
2. Toda afirmação deve citar arquivo e linha (ex.: src/App.tsx#L1901).
3. Para cada métrica, prove matematicamente com um cenário de teste (entrada → saída esperada → saída real).
4. Classifique cada achado: 🔴 Crítico (número errado na tela/IA) | 🟠 Alto (divergência entre abas) | 🟡 Médio (UX/precisão) | 🟢 OK.
5. Preserve a Regra de Ouro: nenhuma recomendação pode quebrar o layout Desktop.

# CONTEXTO DO SISTEMA
- Modelo de dados: src/types.ts (Materia, Aula, TopicoAula, CicloEstudo, ItemCiclo, LogSessao,
  LogSessaoBatchItem, RevisaoEspacada, Simulado, RedacaoCorrigida).
- Estado global e persistência: src/App.tsx (handleAdicionarLogSessao, sendDadosToCloud,
  syncDadosFromCloud, buildLiveConfiguracoes, aplicarConfiguracoesLocais), src/data.ts.
- Persistência: localStorage (superestrategico_*), Supabase (user_data_sync, historico_logs),
  Hub local SSE (server.ts /api/live-sync/*).
- IA: src/components/IADiagnostico.tsx (chamada direta com chave do usuário) e api/diagnostico.ts (servidor).

# ESCOPO — AUDITE CADA ABA

## 1. Ciclo de Estudo (src/components/CicloEstudoSeccao.tsx) — ORIGEM DOS DADOS
- Cronômetro: o tempo registrado (duracaoMinutos) bate com o tempo real (âncora monotônica, pausa,
  modo regressivo, recarga de página, troca de dispositivo)?
- Gabarito quantitativo: N bolinhas verdes = questoesAcertadas = N; M vermelhas = questoesErradas = M;
  questoesResolvidas = N + M. Teste: 20 acertos + 3 erros → 23 resolvidas, 87%.
- Multi-aulas: ao dividir uma sessão entre várias aulas, a soma das durações é igual ao tempo total
  e cada aula recebe seu próprio gabarito?
- O log gerado (LogSessaoBatchItem) contém materiaId, aulaId, data, tipo, páginas e progresso corretos?
- Formato de `data` do log: ISO completo ou só YYYY-MM-DD? Em qual fuso?
- Avanço do ciclo (itemAtualIndice) e contagem de "vezes que ciclei o edital".

## 2. Agregação em App.tsx (handleAdicionarLogSessao)
- Confirme que Aula.horasEstudadas / questoes* são incrementados UMA única vez por log.
- Verifique dupla contagem em: sync da nuvem, Realtime, SSE, import de backup, reenvio de logs
  (syncedLogIds, mergeHistoricoLogs).
- Regras de status automático (≥10 questões / ≥15 com ≥70%): avalie se inflam o "Progresso do Edital".

## 3. Painel Geral (src/components/DashboardStats.tsx)
- Fonte de verdade: Math.max(somaAulas, somaLogs) por matéria. Quando diverge? O Math.max aplicado
  separadamente a questões, acertos e erros pode gerar acertos + erros ≠ questões? Prove com exemplo.
- "Hoje", "7 dias", "30 dias": hojeStr usa UTC (toISOString). Teste um log às 22h de Brasília.
- Média Geral de Acertos, Ritmo Real, Projeção Dupla, Regressiva, Ciclos Realizados, Disciplina Mais Sincronizada.

## 4. Cronograma (src/components/PlanejamentoSemanal.tsx + data.ts obterTemposEOrdemDoPlanejamento)
- Minutos planejados por matéria/dia são refletidos no ciclo (tempoMinutos) e na meta do dia?
- diasAtivos com 7 posições; domingo; sincronização entre dispositivos.
- Comparação "planejado x realizado" existe e está correta?

## 5. Material (src/components/CursosEstrategia.tsx, ModalIndexacaoAulas, ModalEditarTopicosAula)
- Edição manual de questões/horas de uma aula: cria log ou só altera a Aula? Isso dessincroniza do histórico?
- Total de 284 aulas por 17 matérias; IDs ${sigla}_${numero} únicos; tópicos concluídos x progresso.

## 6. Estatísticas (src/components/EstatisticasDesempenho.tsx)
- Os mesmos totais do Painel? Liste qualquer métrica que mostre valor diferente para o mesmo dado.
- ritmoAulasSemana local (padrão 6) x meta_aulas_semana do Painel: unificar?
- Meta de assertividade (80% aqui x 90/95% no Painel): qual vale?
- Registro manual de questões: gera LogSessao válido?

## 7. Revisões Espaçadas (src/components/RevisoesEspacadas.tsx)
- Criação automática após sessão; intervalos 1/7/30 dias; atraso calculado com fuso correto;
  revisão concluída gera log de tempo/questões?

## 8. Simulado (src/components/SimuladosBanca.tsx)
- totalQuestoes = acertos + erros; desempenhoPorMateria soma = total; simulados entram nas
  Estatísticas por matéria? (Decidir: devem entrar ou ficar separados?)

## 9. IA Tutor Coach (src/components/IADiagnostico.tsx + api/diagnostico.ts)
- Liste EXATAMENTE quais números entram no prompt enviado ao Gemini e compare cada um com o valor
  exibido na tela. Qualquer diferença é 🔴.
- historico.slice(0,5): está ordenado por data desc? É suficiente? Proponha um resumo agregado
  (por matéria, por semana, tendência) em vez de logs crus.
- Paridade entre caminho cliente (chave do usuário) e servidor (/api/diagnostico): mesmos campos
  (revisões, cronograma, redações, simulados, ciclos)?
- Modelos: confirme a cadeia de fallback e o nome correto do modelo "Argon". Registre o modelo usado.
- Prompt do sistema: obriga a IA a usar apenas os números fornecidos (sem inventar)? Pede saída estruturada?
- Tamanho de contexto e consumo de tokens (geminiTokenTracker).

## 10. Análise Edital IA, Redação IA, Jurisprudência TCU
- Edital: os tópicos do edital estão mapeados para Materia/Aula? A IA cruza o edital com o progresso real?
- Redação: notaGlobal em formato parseável ("15 / 20")? Histórico sincronizado e enviado ao Coach?
- Jurisprudência: favoritos persistem e sincronizam? (Não afeta métricas, mas confirme.)

## 11. Sincronização e Persistência
- Mesma resposta em Desktop e Mobile para todos os totais acima (localStorage x Supabase x SSE).
- Conflito de versões: cloudTime x localTime; hasRecentLiveHubState; risco de sobrescrever logs.
- Backup/Restore (DadosEBackup.tsx): round-trip sem perda (exporte, limpe, importe e compare totais).

# TESTE DE CONSISTÊNCIA OBRIGATÓRIO (execute mentalmente ou com script)
Cenário: 3 sessões
 1) CEX Aula 01, 90 min, 20 ac / 3 er, às 10h
 2) AFO Aula 00, 45 min, 8 ac / 2 er, às 22h30 (horário de Brasília)
 3) CEX Aula 01, 30 min, 0 questões, tipo Revisão, dia seguinte
Valores esperados em TODAS as telas e no prompt da IA:
 - Horas totais = 2,75h | Questões = 33 | Acertos = 28 | Erros = 5 | Média = 84,8%
 - CEX: 2,0h, 23 Q, 87% | AFO: 0,75h, 10 Q, 80%
 - "Hoje" no dia 1 deve incluir a sessão 2 (22h30)
Informe, para cada tela, o valor esperado x obtido.

# FORMATO DO RELATÓRIO
1. Resumo executivo (até 10 linhas) com a nota de confiabilidade dos dados (0–100).
2. Mapa de fluxo de dados (mermaid): Ciclo → Log → Aula/Histórico → Supabase/SSE → Painel/Estatísticas/IA.
3. Tabela de achados: ID | Aba | Arquivo:linha | Severidade | Evidência | Impacto na IA/Estatística | Correção proposta.
4. Matriz de paridade: métrica × (Painel, Estatísticas, Coach tela, Prompt Gemini, Mobile).
5. Proposta de "Fonte Única de Verdade" (ex.: derivar tudo de historico via função pura
   `calcularMetricas(materias, historico, opts)` reutilizada por todas as abas e pela IA).
6. Proposta de payload padronizado para o Gemini (JSON schema) + instruções anti-alucinação.
7. Plano de correção priorizado (🔴 → 🟢) com estimativa de esforço.
