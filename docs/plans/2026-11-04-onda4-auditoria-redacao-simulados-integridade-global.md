# Plano de Implementação — Onda 4: Redação IA, Simulados da Banca e Integridade Global

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Sanear as distorções da Onda 4 identificadas na perícia técnica:
1. **Redação IA:** Corrigir os modelos Gemini (`gemini-2.5-flash` e `gemini-1.5-flash`), tornar o parser de notas tolerante (evitando truncamento para nota 0), corrigir a leitura de `notaGlobal` em `api/diagnostico.ts` (eliminando a "Nota N/A/100" no Coach), adicionar seleção de disciplina TCU e tempo no formulário e blindar a sincronização na nuvem.
2. **Simulados da Banca:** Proteger contra o bug do `templateSimulado` gerando 200 erros artificiais no histórico, estruturar a prova com segregação P1 (100 Qs) vs P2 (100 Qs), adicionar regras de corte do TCU (P1 $\ge 50\%$, P2 $\ge 50\%$, Global $\ge 60\%$) e enviar o desempenho por disciplina para o Coach.
3. **Unificação da Aba Estatísticas:** Fazer `EstatisticasDesempenho.tsx` consumir as métricas consolidadas com simulados e redações repassados de `App.tsx`.
4. **Regra de Ouro:** Preservação estrita e integral de todos os layouts Desktop ($\ge 1024\text{px}$) e Mobile.

**Architecture:** 
- `CorrecaoRedacao.tsx` & `redacaoService.ts`: Modelos sanitizados, parser regex tolerante, campo de matéria e tempo, e disparo de eventos SSE/live-push.
- `api/diagnostico.ts`: Substituir `r.notaFinal || r.pontuacao` por `r.notaGlobal || r.notaFinal || r.pontuacao`.
- `metricasConsolidadas.ts`: Ignorar simulados não realizados ou marcados como modelo (`realizado !== false && (sim.questoesAcertadas > 0 || sim.questoesErradas > 0)`).
- `SimuladosBanca.tsx`: Identificação de P1 vs P2 e validação das regras de corte da banca FGV/Cebraspe.
- `EstatisticasDesempenho.tsx`: Consumir `calcularMetricasConsolidadas`.

**Tech Stack:** React 19, TypeScript, Express, Supabase, Google GenAI SDK, Vitest / TSX Test Runner.

---

## 1. Matriz de Achados da Onda 4

| Código | Localização | Problema Pericial Identificado | Impacto Técnico / Matemático | Solução Técnica Planejada |
| :--- | :--- | :--- | :--- | :--- |
| **RED-01** | [`CorrecaoRedacao.tsx#L426`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/CorrecaoRedacao.tsx#L426) | Modelos inválidos `gemini-3.5-flash` e `gemini-3.1-flash-lite` na lista de tentativas. | Toda correção discursiva dispara com falhas HTTP 404/400 inúteis antes de tentar modelos válidos. | Padronizar `modelsToTry = ['gemini-2.5-flash', 'gemini-1.5-flash']`. |
| **RED-02** | [`CorrecaoRedacao.tsx#L169`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/CorrecaoRedacao.tsx#L169) | `obterValoresNota` depende estritamente do separador `/`. Se a IA responder `85` ou `85 de 100`, retorna nota 0. | O aluno visualiza nota 0.0 e 0% indevidamente caso o Gemini omita a barra. | Implementar regex tolerante para extrair o valor numérico antes de truncar para 0. |
| **RED-03** | [`api/diagnostico.ts#L119`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/api/diagnostico.ts#L119) | Backend lê `r.notaFinal || r.pontuacao`, mas o tipo `RedacaoCorrigida` armazena em `notaGlobal`. | O prompt do Coach sempre recebe **"Nota N/A/100"**, cegando o diagnóstico discursivo da IA. | Corrigir para `r.notaGlobal || r.notaFinal || r.pontuacao || 'N/A'`. |
| **RED-04** | [`CorrecaoRedacao.tsx#L507`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/CorrecaoRedacao.tsx#L507) | Falta de seleção de disciplina TCU e tempo gasto no formulário de discursiva. | Redações não alimentam as horas periodizadas nem as estatísticas da matéria regente. | Adicionar seleção de `materiaId` (ex: Peça Técnica -> CEX) e tempo de redação no formulário. |
| **SIM-01** | [`App.tsx#L1848`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/App.tsx#L1848), [`metricasConsolidadas.ts`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/utils/metricasConsolidadas.ts) | `templateSimulado` criado com 200 questões e 0 acertos é computado por $Q = A + E$ como **200 erros no histórico**. | Derruba artificialmente a taxa de acertos global do aluno ao importar um edital com simulado planejado. | Considerar no consolidado apenas simulados realizados (`realizado !== false && (acertos > 0 || erros > 0)`). |
| **SIM-02** | [`SimuladosBanca.tsx`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/SimuladosBanca.tsx) | Grade plana sem divisão P1 vs P2 e sem avaliação das notas de corte eliminatórias do TCU. | Aluno não sabe se foi eliminado em P1 (< 50%) ou P2 (< 50%), mesmo com média geral aceitável. | Adicionar seções P1 (100 Qs) e P2 (100 Qs) e badges de corte regulamentar do TCU. |
| **SIM-03** | [`IADiagnostico.tsx#L176`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/IADiagnostico.tsx#L176), [`api/diagnostico.ts`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/api/diagnostico.ts) | Prompt omite o detalhamento de disciplinas dos simulados (`desempenhoPorMateria`). | O Coach não consegue identificar quais matérias derrubaram a pontuação do aluno no simulado. | Injetar no prompt o resumo de desempenho P1/P2 e matérias críticas do simulado. |
| **EST-01** | [`EstatisticasDesempenho.tsx#L143`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/EstatisticasDesempenho.tsx#L143), [`App.tsx#L3235`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/App.tsx#L3235) | Aba Estatísticas não recebe simulados/redações e calcula métricas iterando apenas sobre `mat.aulas`. | Divergência crônica entre os números do Painel Geral e as abas internas de Estatísticas. | Passar `simulados` e `redacoes` para `EstatisticasDesempenho` e conectar a `calcularMetricasConsolidadas`. |

---

## 2. Sequenciamento das Tarefas de Execução

```mermaid
flowchart TD
    T1["Tarefa 1: Blindagem de Simulados e Proteção Contra 200 Erros Artificiais\n(metricasConsolidadas.ts, App.tsx, types.ts)"]
    T2["Tarefa 2: Correção do Motor de Redação IA (Modelos, Parser e notaGlobal no Coach)\n(CorrecaoRedacao.tsx, api/diagnostico.ts, redacaoService.ts)"]
    T3["Tarefa 3: Vinculação de Disciplina e Tempo no Treino Discursivo\n(CorrecaoRedacao.tsx, App.tsx, types.ts)"]
    T4["Tarefa 4: Segregação P1/P2 e Regras de Corte do TCU em Simulados\n(SimuladosBanca.tsx, IADiagnostico.tsx, api/diagnostico.ts)"]
    T5["Tarefa 5: Unificação da Aba Estatísticas com Métricas Consolidadas\n(EstatisticasDesempenho.tsx, App.tsx)"]
    T6["Tarefa 6: Suíte de Testes Automatizados TDD da Onda 4\n(tests/onda4_auditoria.test.mjs & run_all_tests.mjs)"]

    T1 --> T6
    T2 --> T6
    T3 --> T6
    T4 --> T6
    T5 --> T6
```
