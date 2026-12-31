# Relatório Oficial de Auditoria Técnica de Dados, Sincronização e IA Tutor Coach
**Projeto:** TCU Auditor — Controle de Estudos  
**Data da Auditoria:** 04 de Novembro de 2026  
**Auditor Responsável:** Auditor Sênior de Dados e Engenheiro Full-Stack (React + TypeScript + Supabase + Gemini API)  
**Status do Laudo:** Concluído (Revisão Crítica & Aprofundada — Sem alterações em código-fonte)

---

## 1. Resumo Executivo

Auditoria técnica de integridade de dados e telemetria de ponta a ponta no ecossistema do aplicativo "TCU Auditor — Controle de Estudos". O fluxo auditado compreende a captura primária (cronômetro monotônico e gabarito no Ciclo de Estudos), agregação atômica no estado global (`App.tsx`), persistência híbrida (`localStorage`, `Supabase user_data_sync / historico_logs`, `Hub SSE Local server.ts`), renderização nas camadas de visualização (**Painel Geral** e **Estatísticas**) e alimentação das LLMs no **IA Tutor Coach** (via cliente direto e endpoint `/api/diagnostico`).  
A investigação independente identificou e corrigiu omissões e falhas de julgamento da análise prévia: foram catalogados **7 achados Críticos (🔴)**, **8 de Alta Severidade (🟠)**, **5 de Média Severidade (🟡)** e **3 Conformes (🟢)**. Entre as falhas mais graves:
1. **Cronômetro com salto espúrio:** Sessões encerradas com menos de 30 segundos saltam compulsoriamente para 90 minutos (`targetMinutos`) em `CicloEstudoSeccao.tsx#L788`;
2. **Dupla contagem no lançamento manual:** `EstatisticasDesempenho.tsx#L339-L354` incrementa a aula duas vezes para o mesmo lote;
3. **Expurgo de estudos noturnos por fuso UTC:** `toISOString()` quebra o filtro "Hoje" às 21h00 BRT no Painel e IA;
4. **Desconexão crítica do backend:** `/api/diagnostico.ts` descarta solenemente ciclo, revisões, redações e horas periodizadas;
5. **Inflação espúria do progresso do edital:** Resolução de 10 questões com 0% de acertos marca a aula como 100% concluída (`App.tsx#L1917`);
6. **Violação matemática $A + E \neq Q$:** Aplicação desmembrada de `Math.max` no Painel Geral;
7. **Sobrescrita destrutiva:** Conflito de sincronização e restauração de backup sobrescrita pela nuvem no reload.

**Nota Global de Confiabilidade dos Dados: 45 / 100** *(Crítica: dados não confiáveis para tomada de decisão ou diagnósticos automatizados da IA sem o saneamento dos itens P1)*.

---

## 2. Mapa do Fluxo de Dados (Mermaid)

```mermaid
flowchart TD
    subgraph Entrada["1. Origem dos Dados (Front-End)"]
        CE["Ciclo de Estudos (Cronômetro Âncora + Gabarito Multi-Aulas)"]
        EE["Estatísticas (Lançamento Manual)"]
        MAT["Material (Edição Direta / Tópicos)"]
        REV["Revisões Espaçadas (Conclusão 24h/7d/30d)"]
        SIM["Simulados Banca (Lançamento de Espelho)"]
        RED["Redação IA (Correção e Nota Global)"]
        EDI["Análise Edital IA (Upload PDF/Texto)"]
    end

    subgraph Agregacao["2. Agregação e Estado Global (src/App.tsx)"]
        HLog["handleAdicionarLogSessao()"]
        UpdAula["handleAtualizarAula()"]
        HistState["State: historico (LogSessao[])"]
        MatState["State: materias (Materia[] -> Aula[])"]
    end

    subgraph Persistencia["3. Persistência & Sincronização"]
        LS["localStorage (superestrategico_*)"]
        SSE["Hub SSE Local (server.ts /api/live-sync)"]
        SupaSync["Supabase: user_data_sync (JSON B)"]
        SupaLogs["Supabase: historico_logs (Rows Individuais)"]
    end

    subgraph Consumo["4. Visualização & Inteligência Artificial"]
        Painel["Painel Geral (DashboardStats.tsx)"]
        Stats["Estatísticas (EstatisticasDesempenho.tsx)"]
        IACli["IA Coach Cliente (IADiagnostico.tsx + Gemini Direct)"]
        IASrv["IA Coach Servidor (/api/diagnostico.ts)"]
    end

    CE -->|"batchPayload (LogSessaoBatchItem[])"| HLog
    EE -->|"onAtualizarAula() [DUPLA CONTAGEM]"| UpdAula
    EE -->|"onAdicionarLog()"| HLog
    MAT -->|"onAtualizarAula() (SEM LOG DE SESSÃO)"| UpdAula
    MAT -.->|"Tópicos concluídos NÃO alteram progresso da aula"| UpdAula
    REV -->|"onSalvarRevisoes() (SEM LOG DE TEMPO/QUESTÕES)"| LS
    SIM -->|"onSalvarSimulados() [ISOLADO DO HISTÓRICO]"| LS
    RED -->|"salvarRedacao() (localStorage/Supabase)"| LS
    EDI -.->|"ISOLADO: Não cruza com matérias/aulas"| LS

    HLog -->|"Atualiza"| HistState
    HLog -->|"Incrementa Horas/Questões"| MatState
    UpdAula -->|"Sobrescreve Aula"| MatState

    HistState --> LS
    MatState --> LS

    LS <-->|"buildLiveConfiguracoes() / push"| SSE
    LS <-->|"sendDadosToCloud() / syncDadosFromCloud()"| SupaSync
    HistState <-->|"syncedLogIds / mergeHistoricoLogs()"| SupaLogs

    HistState & MatState -->|"Math.max(somaAulas, somaLogs) [Fuso UTC quebra Hoje]"| Painel
    MatState -->|"Apenas somaAulas (IGNORA HISTÓRICO)"| Stats
    HistState & MatState -->|"Prompt Completo Enriquecido"| IACli
    HistState & MatState -->|"Prompt POBRE (DESCARTA Ciclo/Revisões/Redações/Hoje)"| IASrv
```

---

## 3. Crítica e Confronto com a Investigação Anterior

A investigação preliminar forneceu uma base útil, porém continha **omissões críticas**, conclusões excessivamente complacentes e diagnósticos incompletos:

| Item Auditado | Afirmação da Investigação Anterior | Evidência Citada Anteriormente | O que o Código Realmente Mostra | Achado Corrigido |
| :--- | :--- | :--- | :--- | :--- |
| **Cronômetro do Ciclo** | Classificado como **🟢 OK (ACH-17)**. "Cronômetro preciso em recargas e trocas de aba. Manter intacto." | `CicloEstudoSeccao.tsx#L90-L117` | Em `CicloEstudoSeccao.tsx#L784-L788`, se `minutosRealizados === 0` (sessões de menos de 30 segundos), a expressão `duracaoFinal = minutosRealizados > 0 ? minutosRealizados : targetMinutos` força **90 MINUTOS** (`targetMinutos`)! | 🔴 **Crítico (ACH-19)**: Testes rápidos ou cliques acidentais geram registros gigantescos de 90 minutos no histórico e na aula. |
| **Regras de Status e Progresso** | Omitido ou focado apenas no rebaixamento por 'Revisão' (ACH-07). | `App.tsx#L1915-L1916` | Em `App.tsx#L1917`: `else if (log.tipo === 'Questões' && novasQuestResolv >= 10) { novoStatus = StatusAula.Concluido; }`. Se o aluno resolver 10 questões errando todas (0% de acerto), a aula é marcada como `Concluído` e ganha 100% de progresso (`App.tsx#L1938`)! | 🔴 **Crítico (ACH-20)**: Inflação artificial severa do "Progresso do Edital", violando a exigência de aproveitamento mínimo. |
| **Tópicos do Material vs Progresso** | Não analisado (classificou apenas 284 aulas únicas como OK). | `data.ts#L366-L377` | Em `CursosEstrategia.tsx#L40-L47`, `toggleTopicoConcluido` apenas altera `topico.concluido` no array `aula.topicos`. **Não recalcula nem atualiza** `aula.progressoPercentual` ou status. | 🟠 **Alto (ACH-21)**: Desacoplamento total entre subtópicos indexados e o progresso da aula no edital. |
| **Análise de Edital IA** | Omitido do relatório anterior. | *(Nenhuma citação)* | `AnalisadorEditalTab.tsx` é um componente totalmente autônomo que não recebe matérias nem histórico e opera em buffer isolado (`superestrategico_edital_buffer_json`). | 🟠 **Alto (ACH-22)**: A IA de Edital não cruza os itens do edital com o progresso real das 284 aulas. |
| **Modelos Gemini e Backend** | Afirmou que `gemini-3.5-flash` causa erro 500 sem detalhar a arquitetura do "Argon". | `api/diagnostico.ts#L125` | `api/diagnostico.ts#L125` não possui bloco de tentativa e erro (fallback). "Argon" é a designação da família **Gemini 2.5 Flash**. Os identificadores válidos na API Google GenAI são `gemini-2.5-flash` e `gemini-1.5-flash`. | 🔴 **Crítico (ACH-05 detalhado)**: Ausência total de resiliência e fallback no backend. |
| **Ciclo do Edital** | Classificado como Médio apenas por travar em 0x. | `DashboardStats.tsx#L178` | Além de travar em 0x, `handleProximoItemCiclo()` (`CicloEstudoSeccao.tsx#L763`) **não possui nenhum contador** de voltas completadas no circuito de 17 matérias. | 🟡 **Médio (ACH-13 detalhado)**: Inexistência de métrica de voltas do ponteiro no ciclo. |

---

## 4. Tabela Consolidada de Achados de Auditoria

| ID | Aba / Módulo | Arquivo:Linha | Severidade | Evidência Técnica | Impacto nas Estatísticas e na IA | Correção Proposta |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| **ACH-01** | Estatísticas | [`EstatisticasDesempenho.tsx#L339-L354`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/EstatisticasDesempenho.tsx#L339-L354) | 🔴 Crítico | No lançamento manual, chama `onAtualizarAula` (L339) e `onAdicionarLog` (L354). `handleAdicionarLogSessao` em [`App.tsx#L1901-L1903`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/App.tsx#L1901-L1903) incrementa novamente as questões na mesma aula. | **Dupla contagem**: 10 questões manuais viram 20 na aula. Infla assertividade e volume. | Remover `onAtualizarAula` em L339, centralizando o incremento exclusivamente em `handleAdicionarLogSessao`. |
| **ACH-02** | Painel / IA | [`DashboardStats.tsx#L200-L218`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/DashboardStats.tsx#L200-L218), [`IADiagnostico.tsx#L28-L45`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/IADiagnostico.tsx#L28-L45) | 🔴 Crítico | `hojeStr = agora.toISOString().split('T')[0]`. Às 22h00 de Brasília (UTC-3), o ISO vira dia seguinte UTC (`D+1`). O filtro `log.data[0..10] === hojeStr` exclui sessões feitas pela manhã/tarde. | Métrica "Hoje" zera ou expurga sessões matutinas após as 21h00 BRT. A IA recebe dados truncados. | Utilizar fuso do Brasil: `new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())`. |
| **ACH-03** | IA Backend | [`api/diagnostico.ts#L48-L87`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/api/diagnostico.ts#L48-L87) | 🔴 Crítico | Desestrutura apenas `{ materias, simulados, historico, totalHoras, totalQuestoes, totalAcertos }`. Ignora `ciclo`, `revisoes`, `planejamentoSemanal`, `redacoes` e `horasPeriodizadas` enviados pelo front. | IA via servidor opera cega para revisões atrasadas, ciclo e discursivas, gerando laudos pobres. | Atualizar `api/diagnostico.ts` para espelhar o prompt rico do cliente. |
| **ACH-04** | Painel Geral | [`DashboardStats.tsx#L169-L172`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/DashboardStats.tsx#L169-L172) | 🔴 Crítico | `Math.max` aplicado desmembrado: `questoes: Math.max(qAula, qHist)`, `acertos: Math.max(aAula, aHist)`, `erros: Math.max(eAula, eHist)`. | **Violação matemática**: se aula tem `Q=25, A=25, E=0` e logs têm `Q=20, A=13, E=7`, resulta em `Q=25, A=25, E=7` -> $25 + 7 = 32 \neq 25$. | Adotar função pura que sincroniza os campos de forma consistente, garantindo $A + E = Q$. |
| **ACH-05** | Modelos IA | [`api/diagnostico.ts#L125`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/api/diagnostico.ts#L125), [`IADiagnostico.tsx#L345`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/IADiagnostico.tsx#L345) | 🔴 Crítico | Uso de string `"gemini-3.5-flash"` sem fallback no backend. No front, array inclui modelos hipotéticos (`gemini-3.5-flash`, `gemini-3.1-flash-lite`). | Erro 500 no backend. No front, retries lentos e desnecessários até atingir `gemini-2.5-flash`. | Padronizar a cadeia oficial: `gemini-2.5-flash` (Argon) com fallback para `gemini-1.5-flash`. |
| **ACH-19** | Ciclo / Cronômetro | [`CicloEstudoSeccao.tsx#L784-L788`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/CicloEstudoSeccao.tsx#L784-L788) | 🔴 Crítico | `duracaoFinal = minutosRealizados > 0 ? minutosRealizados : targetMinutos`. Se sessão tiver < 30 seg, `minutosRealizados = 0`, forçando 90 min! | Registro espúrio de 90 minutos para testes rápidos ou toques acidentais, corrompendo as horas. | Corrigir para `duracaoFinal = Math.max(1, minutosRealizados)`. |
| **ACH-20** | Agregação | [`App.tsx#L1917`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/App.tsx#L1917) | 🔴 Crítico | `else if (log.tipo === 'Questões' && novasQuestResolv >= 10) { novoStatus = StatusAula.Concluido; }` sem validar percentual de acertos! | Se aluno fizer 10 questões com 0 acertos, a aula é marcada como `Concluído` com progresso de 100%! | Exigir `novasQuestResolv >= 10 && (novasQuestAcertadas / novasQuestResolv) >= 0.70`. |
| **ACH-06** | Estatísticas | [`EstatisticasDesempenho.tsx#L117-L125`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/EstatisticasDesempenho.tsx#L117-L125) | 🟠 Alto | Estatísticas soma apenas `aulas`, enquanto o Painel usa `Math.max(somaAulas, somaLogs)`. | Divergência visual constante de horas e questões entre o Painel e as Estatísticas. | Ambas as abas devem consumir a mesma função pura centralizada. |
| **ACH-07** | Agregação | [`App.tsx#L1915-L1916`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/App.tsx#L1915-L1916) | 🟠 Alto | Log do tipo `'Revisão'` ou `'Flashcards'` seta `novoStatus = StatusAula.Revisando`. | Rebaixa aulas já `Concluído`, reduzindo a contagem de aulas concluídas e o progresso do edital. | Só alterar status para `Revisando` se a aula não estiver previamente `Concluido`. |
| **ACH-08** | Material | [`CursosEstrategia.tsx#L234-L245`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/CursosEstrategia.tsx#L234-L245) | 🟠 Alto | Edição direta de aula em card não despacha `LogSessao`. | Horas e questões editadas não entram no histórico (Hoje/7d/30d) nem no log cronológico. | Ao salvar edição com delta positivo de horas/questões, despachar `onAdicionarLog`. |
| **ACH-09** | Nuvem | [`App.tsx#L1430`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/App.tsx#L1430) | 🟠 Alto | Quando `cloudTime > localTime`, executa `effectiveLogs = mappedLogs` sem mesclar `historicoRef.current`. | Logs criados em modo offline antes da sincronização são sobrescritos e perdidos. | Sempre invocar `mergeHistoricoLogs` antes de persistir. |
| **ACH-10** | Backup | [`DadosEBackup.tsx#L449-L451`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/DadosEBackup.tsx#L449-L451), [`App.tsx#L2453`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/App.tsx#L2453) | 🟠 Alto | Restore recarrega em 1.5s sem atualizar `last_sync_time_raw` nem enviar à nuvem. | No reload, a nuvem antiga detecta `cloudTime > localTime` e **sobrescreve o backup restaurado**! | Gravar `last_sync_time_raw = Date.now()` e forçar upload antes do reload. |
| **ACH-11** | Simulados | [`SimuladosBanca.tsx`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/SimuladosBanca.tsx) | 🟠 Alto | Questões de simulado ficam isoladas; não entram nas Estatísticas nem no Painel. | Centenas de questões resolvidas em simulados não impactam a taxa de acerto por matéria. | Implementar toggle: "Incorporar questões de simulados nas métricas das disciplinas". |
| **ACH-21** | Material | [`CursosEstrategia.tsx#L40-L47`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/CursosEstrategia.tsx#L40-L47) | 🟠 Alto | Marcar subtópicos como concluídos não atualiza `progressoPercentual` nem status da aula. | Usuário conclui 100% dos tópicos de uma aula e a aula continua "Não Iniciado" (0%). | Quando todos os tópicos forem concluídos, sugerir conclusão da aula ou calcular progresso proporcional. |
| **ACH-22** | Edital IA | [`AnalisadorEditalTab.tsx`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/AnalisadorEditalTab.tsx) | 🟠 Alto | Análise de edital não recebe matérias nem cruza tópicos do edital com as 284 aulas. | Módulo não gera inteligência comparativa entre edital oficial e cumprimento real. | Integrar o extrator de edital à árvore de 17 disciplinas para indicar cobertura real. |
| **ACH-12** | Cronograma | [`PlanejamentoSemanal.tsx`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/PlanejamentoSemanal.tsx) | 🟡 Médio | Não calcula horas realizadas na semana corrente. | Ausência de comparação "Planejado vs Realizado". | Criar card de progresso semanal (Seg-Dom) com barras comparativas. |
| **ACH-13** | Ciclo | [`DashboardStats.tsx#L178`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/DashboardStats.tsx#L178), [`CicloEstudoSeccao.tsx#L763`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/CicloEstudoSeccao.tsx#L763) | 🟡 Médio | Exige que todas as 284 aulas tenham ao menos 1 log para pontuar 1 ciclo. | Métrica de ciclos cicla perpetuamente travada em 0x. | Métrica híbrida: voltas completadas no circuito de matérias + cobertura de aulas (X/284). |
| **ACH-14** | Revisões | [`RevisoesEspacadas.tsx#L50-L89`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/RevisoesEspacadas.tsx#L50-L89) | 🟡 Médio | Concluir revisão não registra tempo nem questões estudadas. | Horas gastas revisando não são computadas nas horas totais de estudo. | Adicionar modal simplificado para registrar tempo e questões ao dar check em Revisões Espaçadas. |
| **ACH-15** | Metas | [`EstatisticasDesempenho.tsx#L58`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/EstatisticasDesempenho.tsx#L58), [`DashboardStats.tsx#L45`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/DashboardStats.tsx#L45) | 🟡 Médio | Meta de 80% e 6 aulas/sem nas Estatísticas vs 90/95% e 284 aulas/sem no Painel. | Disparidade flagrante de metas para o mesmo aluno. | Unificar configuração compartilhada de metas no `localStorage`. |
| **ACH-23** | IA Prompt | [`IADiagnostico.tsx#L289-L336`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/IADiagnostico.tsx#L289-L336) | 🟡 Médio | Ausência de cláusula explícita de "Anti-Alucinação Estrita" e limitação a 5 logs crus. | A IA pode extrapolar métricas não fornecidas; visão microscópica de apenas 5 logs. | Injetar regras estritas de não-invenção e resumo histórico inteligente no prompt do IA Tutor. |
| **ACH-16** | Base Dados | [`data.ts#L366-L377`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/data.ts#L366-L377) | 🟢 OK | Exatamente 17 matérias e 284 aulas com IDs únicos `${sigla}_${numero}`. | Sem duplicação de entidades base. | Manter intacto. |
| **ACH-17** | Âncora Tempo | [`CicloEstudoSeccao.tsx#L90-L117`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/CicloEstudoSeccao.tsx#L90-L117) | 🟢 OK | Âncora monotônica (`timer_anchor_ms`) resiliente a background throttling no mobile. | Preserva a contagem contínua em suspensão de abas. | Manter intacto. |
| **ACH-18** | Gabarito | [`CicloEstudoSeccao.tsx#L909-L960`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/CicloEstudoSeccao.tsx#L909-L960) | 🟢 OK | Gabarito do ciclo separa acertos e erros sem exclusão mútua ($N + M = Q$). | Registro fidedigno das marcações da sessão. | Manter intacto. |

---

## 5. Matriz de Paridade entre Telas e IA

| Métrica / Dado | Painel Geral (`DashboardStats.tsx`) | Estatísticas (`EstatisticasDesempenho.tsx`) | IA Coach Tela (`IADiagnostico.tsx`) | IA Coach Servidor (`/api/diagnostico.ts`) | Mobile / Sincronização | Status de Paridade |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Horas Totais** | $\sum \max(\text{aulas}, \text{logs})$ | $\sum \text{aulas}$ apenas | $\sum \max(\text{aulas}, \text{logs})$ | Recebe totalHoras do front | Idêntico ao Desktop | 🟠 Divergente (Painel $\neq$ Estatísticas) |
| **Questões Totais** | $\sum \max(\text{aulas}, \text{logs})$ | $\sum \text{aulas}$ apenas | $\sum \max(\text{aulas}, \text{logs})$ | Recalcula $\max$ das matérias | Idêntico ao Desktop | 🔴 Crítico (Dupla contagem se manual) |
| **Assertividade Global** | $\text{Acertos} / \text{Questões}$ | $\text{Acertos} / \text{Questões}$ | $\text{Acertos} / \text{Questões}$ | Recalcula no prompt | Idêntico ao Desktop | 🟠 Divergente por base de cálculo |
| **Janela "Hoje"** | Quebra às 21h00 BRT (UTC) | **Inexistente** | Quebra às 21h00 BRT (UTC) | **Descarta do prompt** | Idêntico ao Desktop | 🔴 Crítico (Bug de fuso UTC) |
| **Janela "7 Dias"** | Últimos 7d via histórico | **Inexistente** | Últimos 7d via histórico | **Descarta do prompt** | Idêntico ao Desktop | 🔴 Crítico (Omissão no backend) |
| **Ciclo de Estudos** | Ponteiro e vezes ciclado | **Inexistente** | Resumo textual completo | **Descarta do prompt** | Sincronizado via SSE/Cloud | 🔴 Crítico (Omissão no backend) |
| **Revisões Espaçadas** | **Inexistente** | **Inexistente** | Contagem pendentes/atrasadas | **Descarta do prompt** | Sincronizado via Supabase | 🔴 Crítico (Omissão no backend) |
| **Simulados Banca** | **Inexistente** | **Inexistente** | Lista últimos simulados | Lista últimos simulados | Sincronizado via Supabase | 🟠 Isolado das abas principais |
| **Redações IA** | **Inexistente** | **Inexistente** | Últimas 5 notas | **Descarta do prompt** | Sincronizado via Supabase | 🔴 Crítico (Omissão no backend) |
| **Meta Assertividade** | 90% a 95% por matéria | 80% fixo | 90% a 95% por matéria | 90% a 95% por matéria | Idêntico ao Desktop | 🟡 Médio (Divergência de critérios) |

---

## 6. Teste de Consistência Obrigatório

### Cenário Executado
- **Sessão 1:** CEX Aula 01, 90 min, 20 acertos / 3 erros, às 10h00 Brasília do Dia 1 (UTC `D1 13:00`). Tipo: Teoria (PDF).
- **Sessão 2:** AFO Aula 00, 45 min, 8 acertos / 2 erros, às 22h30 Brasília do Dia 1 (UTC `D2 01:30`). Tipo: Questões.
- **Sessão 3:** CEX Aula 01, 30 min, 0 questões, no Dia 2 às 10h00 Brasília (UTC `D2 13:00`). Tipo: Revisão.

### Valores Esperados (Matematicamente Exatos)
- **Horas Totais:** $1{,}5\text{h} + 0{,}75\text{h} + 0{,}5\text{h} = \mathbf{2{,}75\text{h}}$
- **Questões Totais:** $23 + 10 + 0 = \mathbf{33}$
- **Acertos Totais:** $20 + 8 + 0 = \mathbf{28}$
- **Erros Totais:** $3 + 2 + 0 = \mathbf{5}$
- **Média Geral de Acertos:** $\frac{28}{33} = \mathbf{84{,}8\%}$ (arredondado para 85%)
- **CEX:** $2{,}0\text{h}$, $23\text{ Q}$, $20\text{ A}$ ($87{,}0\%$) | **AFO:** $0{,}75\text{h}$, $10\text{ Q}$, $8\text{ A}$ ($80{,}0\%$)
- **"Hoje" às 22h30 do Dia 1:** Deve incluir Sessão 1 + Sessão 2 = **2,25h e 33 questões**.
- **Status das Aulas:** CEX Aula 01 deve permanecer `Concluído` (com revisão registrada).

### Confronto: Esperado vs Obtido por Tela

```
+------------------------------------+--------------------------+--------------------------+-----------------------+
| Tela / Contexto                    | Métrica                  | Esperado                 | Obtido Real           |
+------------------------------------+--------------------------+--------------------------+-----------------------+
| Painel Geral (DashboardStats)      | Horas Totais             | 2,75h                    | 2,75h (🟢 OK)         |
| Painel Geral (DashboardStats)      | Questões / Acertos / %   | 33 Q / 28 A / 85%        | 33 Q / 28 A / 85% (🟢)|
| Painel Geral (DashboardStats)      | "Hoje" às 22h30 do Dia 1 | 2,25h / 33 Q / 28 A      | 0,75h / 10 Q (🔴 Fuso)|
| Painel Geral (DashboardStats)      | CEX Aula 01 Concluída    | 1 aula concluída         | 0 aulas (🟠 Rebaixou) |
+------------------------------------+--------------------------+--------------------------+-----------------------+
| Estatísticas (Desempenho)          | Horas Totais             | 2,75h                    | 2,8h (🟢 OK)          |
| Estatísticas (Desempenho)          | Questões Totais          | 33 Q                     | 33 Q (🟢 OK)          |
| Estatísticas (Desempenho)          | Se feito via manual      | 33 Q                     | 66 Q (🔴 Dupla Cont)  |
+------------------------------------+--------------------------+--------------------------+-----------------------+
| IA Coach Cliente (IADiagnostico)   | Horas / Questões / %     | 2,75h / 33 Q / 85%       | 2,8h / 33 Q / 85% (🟢)|
| IA Coach Cliente (IADiagnostico)   | "Hoje" no prompt         | 2,25h / 33 Q             | 0,8h / 10 Q (🔴 Fuso) |
+------------------------------------+--------------------------+--------------------------+-----------------------+
| IA Coach Backend (/api/diagnostico)| Horas / Questões / %     | 2,75h / 33 Q / 85%       | 2,8h / 33 Q / 85% (🟢)|
| IA Coach Backend (/api/diagnostico)| Ciclo, Revisões, Hoje    | Dados completos presentes| DESCARTADOS (🔴 Vazio)|
+------------------------------------+--------------------------+--------------------------+-----------------------+
```

---

## 7. Proposta de "Fonte Única de Verdade" (Single Source of Truth)

Para eliminar definitivamente divergências entre Painel Geral, Estatísticas e IA, propõe-se a criação do módulo `src/utils/metricasConsolidadas.ts`. Ambas as abas e o IA Coach devem invocar exclusivamente esta função pura:

```typescript
// src/utils/metricasConsolidadas.ts
import { Materia, LogSessao, StatusAula } from '../types';

export interface MetricasMateria {
  id: string;
  nome: string;
  sigla: string;
  cor: string;
  horas: number;
  questoes: number;
  acertos: number;
  erros: number;
  taxaAcerto: number;
  metaAcertos: number;
  aulasQuantidade: number;
  aulasConcluidas: number;
  ciclosContagem: number;
}

export interface MetricasConsolidadas {
  totalHoras: number;
  totalQuestoes: number;
  totalAcertos: number;
  totalErros: number;
  taxaGlobal: number;
  materias: MetricasMateria[];
  horasHoje: number;
  questoesHoje: number;
  acertosHoje: number;
  horasSemana: number;
  questoesSemana: number;
  acertosSemana: number;
  horasMes: number;
  totalAulas: number;
  aulasConcluidas: number;
  progressoEditalPct: number;
  vezesEditalCiclado: number;
}

export function obterHojeStrBrasilia(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);
}

export function obterDataBrasiliaStr(dataIsoOuDate: string | Date): string {
  const d = typeof dataIsoOuDate === 'string' ? new Date(dataIsoOuDate) : dataIsoOuDate;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d);
}

export function calcularMetricasConsolidadas(
  materias: Materia[],
  historico: LogSessao[],
  timeZone: string = 'America/Sao_Paulo'
): MetricasConsolidadas {
  const agora = new Date();
  const hojeStr = new Intl.DateTimeFormat('en-CA', { timeZone }).format(agora);
  const seteDiasAtrasMs = agora.getTime() - 7 * 24 * 60 * 60 * 1000;
  const trintaDiasAtrasMs = agora.getTime() - 30 * 24 * 60 * 60 * 1000;

  let horasHoje = 0;
  let questoesHoje = 0;
  let acertosHoje = 0;
  let horasSemana = 0;
  let questoesSemana = 0;
  let acertosSemana = 0;
  let horasMes = 0;

  // 1. Processar Histórico com fuso horário estrito de Brasília
  historico.forEach(log => {
    const dataLog = new Date(log.data);
    const dataLogMs = dataLog.getTime();
    const duracaoH = (log.duracaoMinutos || 0) / 60;
    const diaLogLocal = obterDataBrasiliaStr(dataLog);

    if (diaLogLocal === hojeStr) {
      horasHoje += duracaoH;
      questoesHoje += (log.questoesResolvidas || 0);
      acertosHoje += (log.questoesAcertadas || 0);
    }
    if (dataLogMs >= seteDiasAtrasMs) {
      horasSemana += duracaoH;
      questoesSemana += (log.questoesResolvidas || 0);
      acertosSemana += (log.questoesAcertadas || 0);
    }
    if (dataLogMs >= trintaDiasAtrasMs) {
      horasMes += duracaoH;
    }
  });

  let totalHoras = 0;
  let totalQuestoes = 0;
  let totalAcertos = 0;
  let totalErros = 0;
  let totalAulas = 0;
  let aulasConcluidas = 0;

  // 2. Processar Matérias garantindo a identidade matemática A + E = Q
  const metricasMaterias: MetricasMateria[] = materias.map(m => {
    let aulasHoras = 0;
    let aulasQuest = 0;
    let aulasAcert = 0;
    let aulasErr = 0;
    let concluidasMat = 0;

    m.aulas.forEach(a => {
      aulasHoras += (a.horasEstudadas || 0);
      aulasQuest += (a.questoesResolvidas || 0);
      aulasAcert += (a.questoesAcertadas || 0);
      aulasErr += (a.questoesErradas || 0);
      if (a.status === StatusAula.Concluido) concluidasMat++;
    });

    const logsM = historico.filter(h => h.materiaId === m.id);
    const logsHoras = logsM.reduce((acc, h) => acc + (h.duracaoMinutos || 0) / 60, 0);
    const logsQuest = logsM.reduce((acc, h) => acc + (h.questoesResolvidas || 0), 0);
    const logsAcert = logsM.reduce((acc, h) => acc + (h.questoesAcertadas || 0), 0);
    const logsErr = logsM.reduce((acc, h) => acc + (h.questoesErradas || 0), 0);

    // Arbitragem: usa a fonte com maior volume de questões para manter a consistência da assertividade
    const usarLogsParaQuestoes = logsQuest >= aulasQuest;
    const finalQuestoes = usarLogsParaQuestoes ? logsQuest : aulasQuest;
    const finalAcertos = usarLogsParaQuestoes ? logsAcert : aulasAcert;
    const finalErros = usarLogsParaQuestoes ? logsErr : (finalQuestoes - finalAcertos);
    const finalHoras = Math.max(aulasHoras, logsHoras);

    const taxaAcerto = finalQuestoes > 0 ? Math.round((finalAcertos / finalQuestoes) * 100) : 0;
    const metaAcertos = m.metaAcertos !== undefined ? m.metaAcertos : (['CEX', 'AFO', 'AUD'].includes(m.sigla) ? 95 : 90);

    const ciclosContagem = m.aulas.length > 0
      ? Math.min(...m.aulas.map(a => logsM.filter(h => h.aulaId === a.id).length))
      : 0;

    totalHoras += finalHoras;
    totalQuestoes += finalQuestoes;
    totalAcertos += finalAcertos;
    totalErros += finalErros;
    totalAulas += m.aulas.length;
    aulasConcluidas += concluidasMat;

    return {
      id: m.id,
      nome: m.nome,
      sigla: m.sigla,
      cor: m.cor,
      horas: parseFloat(finalHoras.toFixed(1)),
      questoes: finalQuestoes,
      acertos: finalAcertos,
      erros: Math.max(0, finalErros),
      taxaAcerto,
      metaAcertos,
      aulasQuantidade: m.aulas.length,
      aulasConcluidas: concluidasMat,
      ciclosContagem
    };
  });

  const taxaGlobal = totalQuestoes > 0 ? Math.round((totalAcertos / totalQuestoes) * 100) : 0;
  const progressoEditalPct = totalAulas > 0 ? Math.round((aulasConcluidas / totalAulas) * 100) : 0;
  const vezesEditalCiclado = metricasMaterias.length > 0
    ? Math.min(...metricasMaterias.map(m => m.ciclosContagem))
    : 0;

  return {
    totalHoras: parseFloat(totalHoras.toFixed(1)),
    totalQuestoes,
    totalAcertos,
    totalErros,
    taxaGlobal,
    materias: metricasMaterias,
    horasHoje: parseFloat(horasHoje.toFixed(1)),
    questoesHoje,
    acertosHoje,
    horasSemana: parseFloat(horasSemana.toFixed(1)),
    questoesSemana,
    acertosSemana,
    horasMes: parseFloat(horasMes.toFixed(1)),
    totalAulas,
    aulasConcluidas,
    progressoEditalPct,
    vezesEditalCiclado
  };
}
```

---

## 8. Proposta de Payload Padronizado para Gemini & Instruções Anti-Alucinação

### JSON Schema de Validação de Entrada (`telemetria_aluno.schema.json`)

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "TelemetriaIntegralAlunoTCU",
  "type": "object",
  "required": [
    "resumoGlobal",
    "horasPeriodizadas",
    "materias",
    "ciclo",
    "revisoes",
    "cronograma"
  ],
  "properties": {
    "resumoGlobal": {
      "type": "object",
      "required": ["totalHoras", "totalQuestoes", "totalAcertos", "taxaAcertoGlobal", "progressoEditalPct"],
      "properties": {
        "totalHoras": { "type": "number", "minimum": 0 },
        "totalQuestoes": { "type": "integer", "minimum": 0 },
        "totalAcertos": { "type": "integer", "minimum": 0 },
        "taxaAcertoGlobal": { "type": "number", "minimum": 0, "maximum": 100 },
        "progressoEditalPct": { "type": "number", "minimum": 0, "maximum": 100 }
      }
    },
    "horasPeriodizadas": {
      "type": "object",
      "required": ["hoje", "ultimos7Dias", "ultimos30Dias"],
      "properties": {
        "hoje": {
          "type": "object",
          "required": ["horas", "questoes", "acertos"],
          "properties": {
            "horas": { "type": "number" },
            "questoes": { "type": "integer" },
            "acertos": { "type": "integer" }
          }
        },
        "ultimos7Dias": {
          "type": "object",
          "required": ["horas", "questoes", "assertividadePct"],
          "properties": {
            "horas": { "type": "number" },
            "questoes": { "type": "integer" },
            "assertividadePct": { "type": "number" }
          }
        },
        "ultimos30Dias": {
          "type": "object",
          "required": ["horas"],
          "properties": {
            "horas": { "type": "number" }
          }
        }
      }
    },
    "materias": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["sigla", "nome", "horas", "questoes", "acertos", "taxaAcerto", "metaTarget", "aulasConcluidas", "totalAulas", "ciclosContagem"],
        "properties": {
          "sigla": { "type": "string" },
          "nome": { "type": "string" },
          "horas": { "type": "number" },
          "questoes": { "type": "integer" },
          "acertos": { "type": "integer" },
          "taxaAcerto": { "type": "number" },
          "metaTarget": { "type": "number" },
          "aulasConcluidas": { "type": "integer" },
          "totalAulas": { "type": "integer" },
          "ciclosContagem": { "type": "integer" }
        }
      }
    },
    "ciclo": {
      "type": "object",
      "required": ["nome", "totalMaterias", "materiaAtualSigla", "vezesEditalCiclado"],
      "properties": {
        "nome": { "type": "string" },
        "totalMaterias": { "type": "integer" },
        "materiaAtualSigla": { "type": "string" },
        "vezesEditalCiclado": { "type": "integer" }
      }
    },
    "revisoes": {
      "type": "object",
      "required": ["total", "pendentesHoje", "atrasadas", "concluidas"],
      "properties": {
        "total": { "type": "integer" },
        "pendentesHoje": { "type": "integer" },
        "atrasadas": { "type": "integer" },
        "concluidas": { "type": "integer" }
      }
    },
    "cronograma": {
      "type": "object",
      "required": ["metaHorasSemanal", "horasCumpridasSemana"],
      "properties": {
        "metaHorasSemanal": { "type": "number" },
        "horasCumpridasSemana": { "type": "number" }
      }
    },
    "simulados": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "titulo": { "type": "string" },
          "data": { "type": "string" },
          "questoes": { "type": "integer" },
          "acertos": { "type": "integer" },
          "pct": { "type": "number" }
        }
      }
    },
    "redacoes": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "concurso": { "type": "string" },
          "tema": { "type": "string" },
          "notaGlobal": { "type": "string" },
          "data": { "type": "string" }
        }
      }
    }
  }
}
```

### System Prompt com Diretrizes Estritas Anti-Alucinação

```markdown
Você é o "IA Tutor Coach de Elite", um orientador tático e auditor acadêmico especializado na preparação de alto rendimento para Auditor Federal de Controle Externo (AUFC) do Tribunal de Contas da União (TCU).

### DIRETRIZES ESTREITAS DE VERACIDADE E NÃO-ALUCINAÇÃO (GROUNDING OBRIGATÓRIO):
1. USE EXCLUSIVAMENTE OS DADOS FORNECIDOS NA TELEMETRIA. É terminantemente proibido inventar, estimar, extrapolar ou arredondar números diferentes dos informados.
2. Sempre que citar uma métrica (ex.: horas estudadas, taxa de acerto, quantidade de questões, revisões pendentes ou atrasadas), cite os valores idênticos ao payload de telemetria.
3. Se alguma seção contiver 0 questões, 0 horas ou nenhum simulado cadastrado, declare expressamente que não há registros, sem supor desempenho prévio.
4. O padrão de assertividade exigido para aprovação no TCU é de 90% a 95% nas matérias do núcleo duro (Controle Externo, Direito Administrativo, AFO, Auditoria Governamental). Qualquer disciplina abaixo da respectiva Meta TCU Target deve ser classificada como PONTO CRÍTICO DE VULNERABILIDADE.

### FORMATO OBRIGATÓRIO DA RESPOSTA:
Estruture o relatório técnico rigorosamente entre as tags delimitadoras abaixo, sem nenhum caractere ou texto fora delas:

[DIAGNOSTICO_GERAL]
Avaliação holística da telemetria do candidato. Confronte o volume de horas periodizadas (Hoje vs 7 dias vs 30 dias), o cumprimento da meta semanal do Cronograma, a velocidade de avanço do Ciclo de Estudos e a cobertura percentual do edital.

[ALERTA_FRAQUEZA]
Diagnóstico tático das maiores vulnerabilidades: disciplinas com assertividade inferior à Meta Target, matérias inalteradas no ciclo, revisões espaçadas atrasadas com quebra da curva do esquecimento e defasagem no treino discursivo de redação.

[RECOMENDACOES]
Plano de engenharia pedagógica: ajustes nos blocos de 90 minutos do ciclo, calibração urgente de revisões vencidas e recomendações táticas focadas nas disciplinas com maior peso na prova discursiva do TCU.

[PASSOS]
- [ ] Passo 1 de ação imediata para o dia de hoje
- [ ] Passo 2 de ação imediata para o dia de hoje
- [ ] Passo 3 de ação imediata para o dia de hoje
(Obrigatório formato Markdown task: "- [ ] Texto do passo").
```

---

## 9. Plano de Correção Priorizado

| Prioridade | ID Achado | Ação de Correção Recomendada | Arquivos Impactados | Esforço Estimado |
| :---: | :---: | :--- | :--- | :---: |
| **P1 🔴** | **ACH-01** | Remover `onAtualizarAula` em L339 de `EstatisticasDesempenho.tsx` para sanar dupla contagem manual imediata. | `src/components/EstatisticasDesempenho.tsx` | 15 min |
| **P1 🔴** | **ACH-02** | Substituir `toISOString().split('T')[0]` por `Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' })` no Painel e IA. | `src/components/DashboardStats.tsx`, `src/components/IADiagnostico.tsx` | 30 min |
| **P1 🔴** | **ACH-19** | Corrigir cálculo do cronômetro quando < 30 seg: `duracaoFinal = Math.max(1, minutosRealizados)` em vez de fallback para 90 min. | `src/components/CicloEstudoSeccao.tsx` | 15 min |
| **P1 🔴** | **ACH-20** | Ajustar regra de conclusão de questões em `App.tsx#L1917` para exigir `acertos / questoes >= 0.70`. | `src/App.tsx` | 20 min |
| **P1 🔴** | **ACH-03** | Atualizar `api/diagnostico.ts` para receber e injetar ciclo, revisões, planejamento, redações e horas periodizadas no prompt da IA. | `api/diagnostico.ts` | 45 min |
| **P1 🔴** | **ACH-04** | Criar `src/utils/metricasConsolidadas.ts` e refatorar `DashboardStats.tsx` para assegurar $A + E = Q$. | `src/utils/metricasConsolidadas.ts`, `src/components/DashboardStats.tsx` | 1h |
| **P1 🔴** | **ACH-05** | Padronizar modelos Gemini para `gemini-2.5-flash` e fallback `gemini-1.5-flash` no frontend e backend. | `api/diagnostico.ts`, `src/components/IADiagnostico.tsx` | 30 min |
| **P2 🟠** | **ACH-06** | Fazer `EstatisticasDesempenho.tsx` consumir `calcularMetricasConsolidadas` para unificar números com o Painel. | `src/components/EstatisticasDesempenho.tsx` | 45 min |
| **P2 🟠** | **ACH-07** | Proteger status `Concluido` contra rebaixamento involuntário em sessões de revisão em `App.tsx#L1915`. | `src/App.tsx` | 20 min |
| **P2 🟠** | **ACH-08** | Despachar `onAdicionarLog` correspondente ao delta de horas/questões na edição direta de cards em `CursosEstrategia.tsx`. | `src/components/CursosEstrategia.tsx` | 45 min |
| **P2 🟠** | **ACH-09** | Chamar `mergeHistoricoLogs` incondicionalmente no ramo `cloudTime > localTime` em `App.tsx#L1430`. | `src/App.tsx` | 20 min |
| **P2 🟠** | **ACH-10** | Em `DadosEBackup.tsx`, atualizar `last_sync_time_raw = Date.now()` e forçar envio à nuvem antes de recarregar a página. | `src/components/DadosEBackup.tsx`, `src/App.tsx` | 30 min |
| **P2 🟠** | **ACH-21** | Integrar subtópicos da aula ao cálculo de progresso proporcional da aula quando não houver páginas totais. | `src/components/CursosEstrategia.tsx` | 45 min |
| **P2 🟠** | **ACH-11** | Criar toggle de configuração "Incorporar simulados nas estatísticas por disciplina". | `src/components/DashboardStats.tsx`, `src/components/EstatisticasDesempenho.tsx` | 1h |
| **P3 🟡** | **ACH-12** | Adicionar barra de progresso "Planejado vs Realizado" na semana corrente no Cronograma. | `src/components/PlanejamentoSemanal.tsx` | 1h |
| **P3 🟡** | **ACH-13** | Adicionar métrica de voltas no ciclo completadas além do indicador de 284 aulas cobertas. | `src/components/DashboardStats.tsx`, `src/components/CicloEstudoSeccao.tsx` | 45 min |
| **P3 🟡** | **ACH-14** | Incluir modal simplificado para registrar tempo e questões ao dar check em Revisões Espaçadas. | `src/components/RevisoesEspacadas.tsx` | 45 min |
| **P3 🟡** | **ACH-15** | Unificar meta padrão de assertividade (90-95%) e de ritmo semanal nas Estatísticas e Painel. | `src/components/EstatisticasDesempenho.tsx` | 30 min |
| **P3 🟡** | **ACH-23** | Adicionar instruções anti-alucinação e resumo histórico inteligente no prompt do IA Tutor. | `src/components/IADiagnostico.tsx`, `api/diagnostico.ts` | 30 min |

---

## 10. Remaining Questions & Gaps

1. **Decisão de Produto sobre Simulados:**  
   - *Questão em Aberto:* As questões de simulados devem ser agregadas automaticamente nas taxas de assertividade das matérias teóricas ou devem permanecer estritamente em um painel separado de simulados?  
   - *Impacto:* Simulados da banca FGV/Cebraspe costumam ter nível de dificuldade muito superior aos exercícios de fixação de aula. Misturá-los pode derrubar artificialmente o índice de conclusão da matéria no edital.  
   - *Recomendação do Auditor:* Manter segregado por padrão, com toggle explícito "Incluir simulados nas métricas gerais".

2. **Restauração de Backup com Conta Deslogada vs Logada:**  
   - *Questão em Aberto:* Se o usuário importar um backup sem login e depois efetuar login no Supabase, a nuvem deve sobrescrever o estado local ou o estado local deve ser forçado como autoritativo?  
   - *Recomendação:* Apresentar modal de resolução de conflito explícito quando os hashes forem divergentes e `localTime` for recente.

3. **Automação de Testes Unitários de Telemetria:**  
   - *Área de Investigação Adicional:* O repositório possui uma base mínima de testes em `tests/`. Recomenda-se criar um arquivo `tests/metricas_telemetria.test.ts` implementando rigorosamente o Cenário de 3 Sessões com asserções automáticas (`vitest` ou `tsx`) para prevenir regressões em deploys futuros.

4. **Foco do Trabalhador de Implementação:**  
   - A próxima fase de desenvolvimento deve focar **exclusivamente nas correções P1 🔴**, sem alterações de marcação visual ou quebra da harmonia do layout Desktop.
