# Plano de Implementação — Onda 2: Sincronização, Integridade & Acoplamento das Abas

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Sanear integralmente as vulnerabilidades de Alta Severidade (Onda 2) e os riscos de sincronização/persistência identificados na auditoria: blindar backups contra sobrescrita na nuvem, proteger logs offline, integrar Simulados e Redações ao motor de métricas consolidadas, corrigir a meta semanal (119h -> carga real), acoplar subtópicos ao progresso da aula e estruturar a saída da IA sem alterar layouts Desktop/Mobile (Regra de Ouro).

**Architecture:** 
1. **Camada de Persistência & Sync (`src/App.tsx`, `src/components/DadosEBackup.tsx`):** Trocar atribuição direta de logs por `mergeHistoricoLogs` em `cloudTime > localTime`, sincronizar refs antes do reload de backup, hidratar `syncedLogIds` no `localStorage` e escutar eventos `online`.
2. **Camada de Dados & Tipagem (`src/types.ts`, `src/utils/metricasConsolidadas.ts`):** Estender `LogSessao.tipo` para `'Discursiva/Redação'`, adicionar `materiaId` e `tempoGastoMinutos` em `RedacaoCorrigida`, e alimentar simulados/redações em `calcularMetricasConsolidadas`.
3. **Camada de Abas e Componentes (`CursosEstrategia.tsx`, `PlanejamentoSemanal.tsx`, `IADiagnostico.tsx`, `AnalisadorEditalTab.tsx`, `server.ts`):** Acoplar subtópicos ao percentual da aula, corrigir leitura da propriedade `cargaHorariaSemanal`, unificar o prompt de tendências com Structured Output e conectar `handleImportarEditalCompleto` à aba de Edital.

**Tech Stack:** React 19, TypeScript, Express, Supabase, Google GenAI SDK (`@google/genai`), Vitest / TSX Test Runner.

---

## Matriz de Achados da Onda 2 e Riscos de Sincronização

| Código | Localização | Problema Identificado | Risco / Impacto | Proposta de Solução Técnica |
| :--- | :--- | :--- | :--- | :--- |
| **SYNC-01** | [`src/App.tsx#L1430`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/App.tsx#L1430) | `effectiveLogs = mappedLogs;` quando `cloudTime > localTime` descarta `historicoRef.current`. | **Perda irreversível de logs criados offline** caso haja qualquer atualização posterior na nuvem. | Usar `mergeHistoricoLogs(historicoRef.current, mappedLogs, activeUserId)` em todos os ramos. |
| **SYNC-02** | [`src/components/DadosEBackup.tsx#L449`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/DadosEBackup.tsx#L449) | Restauração de backup não atualiza `last_sync_time_raw` nem sincroniza as refs antes do `reload()`. | **A nuvem antiga sobrescreve e destrói o backup restaurado** no reload imediato. | Atualizar refs, carimbar timestamp atual, enviar à nuvem via `sendDadosToCloud` e só depois recarregar. |
| **SYNC-03** | [`src/App.tsx#L147,L994`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/App.tsx#L147) | `syncedLogIds` vive apenas na RAM e ausência de listener `window.addEventListener('online')`. | Ao recarregar offline ou recuperar sinal, o app reenvia batches gigantescos e não sincroniza reativamente. | Persistir `syncedLogIds` no `localStorage` e adicionar listener reativo `online`. |
| **ACH-08** | [`SimuladosBanca.tsx`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/SimuladosBanca.tsx), [`CorrecaoRedacao.tsx`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/CorrecaoRedacao.tsx) | Simulados e Redações vivem em silos isolados fora do motor consolidado. | Centenas de questões de simulados e horas de discursivas somem do radar geral e das matérias. | Estender `calcularMetricasConsolidadas` para incorporar questões de simulados e horas de redação. |
| **ACH-11** | [`PlanejamentoSemanal.tsx#L36`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/PlanejamentoSemanal.tsx#L36), [`IADiagnostico.tsx#L228`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/IADiagnostico.tsx#L228) | Tentativa de ler `horasMetaSemanal` (propriedade inexistente; o nome real é `cargaHorariaSemanal`). | A IA e o servidor sempre caem no fallback de **119h semanais (17h/dia)**, gerando alertas irreais. | Ler `cargaHorariaSemanal` com fallback defensivo para 30h. |
| **ACH-12** | [`CursosEstrategia.tsx#L224`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/CursosEstrategia.tsx#L224) | Edição manual de aula altera a aula diretamente sem gerar log de sessão para o histórico. | Os cards "Hoje" e "7 Dias" não refletem o tempo/questões editados manualmente. | Calcular delta positivo e emitir `onAdicionarLog` sem duplicar a contagem na aula. |
| **ACH-21** | [`CursosEstrategia.tsx#L40`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/CursosEstrategia.tsx#L40) | Marcar subtópicos concluídos não recalcula `progressoPercentual` nem altera o status da aula. | Desacoplamento entre checklist de tópicos indexados e o avanço da disciplina no edital. | Recalcular percentual com base em $\frac{\text{tópicos concluídos}}{\text{total de tópicos}}$ e atualizar status. |
| **ACH-22** | [`AnalisadorEditalTab.tsx`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/AnalisadorEditalTab.tsx) | Aba opera em silo e `handleImportarEditalCompleto` está órfã no `App.tsx:1791`. | O edital analisado pela IA não cruza com as 284 aulas reais do curso. | Conectar as props de matérias, histórico e o handler de importação completa do edital. |
| **ACH-09/10** | [`IADiagnostico.tsx`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/IADiagnostico.tsx), [`api/diagnostico.ts`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/api/diagnostico.ts) | Truncamento cego de logs crus, ausência de síntese de tendências e parser frágil de tags. | Diagnóstico com visão míope temporal e perda do checklist de passos se a IA variar delimitadores. | Sumarização dos últimos 14 dias (mix teoria/questões e inércias) com parser tolerante/JSON schema. |

---

## Sequenciamento das Tarefas (TDD & Regra de Ouro)

```mermaid
flowchart TD
    T1["Tarefa 1: Blindagem de Sincronização, Anti-Destruição de Backup e Listener Online\n(App.tsx & DadosEBackup.tsx)"]
    T2["Tarefa 2: Tipagem e Métricas Consolidadas com Simulados e Redações\n(types.ts & metricasConsolidadas.ts)"]
    T3["Tarefa 3: Acoplamento de Subtópicos ao Progresso da Aula\n(CursosEstrategia.tsx)"]
    T4["Tarefa 4: Despacho de Delta Log na Edição de Aulas\n(CursosEstrategia.tsx & App.tsx)"]
    T5["Tarefa 5: Correção da Meta Semanal no Cronograma e IA (119h -> Carga Real)\n(PlanejamentoSemanal.tsx, IADiagnostico.tsx, server.ts)"]
    T6["Tarefa 6: Sumarização de Tendências IA e Parser Resiliente\n(IADiagnostico.tsx, api/diagnostico.ts, server.ts)"]
    T7["Tarefa 7: Conexão da Aba Analisador de Edital com as Disciplinas\n(AnalisadorEditalTab.tsx & App.tsx)"]
    T8["Tarefa 8: Suíte de Testes Automatizados TDD da Onda 2\n(tests/onda2_auditoria.test.mjs & run_all_tests.mjs)"]

    T1 --> T8
    T2 --> T8
    T3 --> T8
    T4 --> T8
    T5 --> T8
    T6 --> T8
    T7 --> T8
```
