# Correção dos Achados Críticos (P1) de Dados, Sincronização e IA Tutor Coach - Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Sanear integralmente os 7 achados Críticos (🔴) de integridade de dados e telemetria (dupla contagem, fuso UTC, ghost sessions, inflação de progresso, inconsistência matemática $Q=A+E$, fallback de modelos Gemini e paridade de payload no backend) garantindo 100% de precisão nos números e na IA sem alterar o layout Desktop/Mobile.

**Architecture:** Criar a biblioteca de cálculo unificada `src/utils/metricasConsolidadas.ts` como Fonte Única da Verdade matemática e o helper de fuso horário `src/utils/dateUtils.ts` (America/Sao_Paulo). Refatorar os pontos de entrada (`CicloEstudoSeccao.tsx`, `EstatisticasDesempenho.tsx`, `App.tsx`, `DashboardStats.tsx`, `api/diagnostico.ts` e `IADiagnostico.tsx`) para consumir esses motores puros e garantir isolamento, validação e resiliência via TDD.

**Tech Stack:** React 19, TypeScript, Vitest / TSX Test Runner, Google GenAI SDK (`@google/genai`), Supabase, Express.

---

### Diretrizes de Segurança e Regra de Ouro
1. **Regra de Ouro:** Nenhuma alteração pode quebrar, deslocar ou alterar os estilos e layouts Desktop ($\ge 1024\text{px}$) ou Mobile do sistema.
2. **Atomicidade e TDD:** Cada tarefa deve conter testes automatizados correspondentes para validar regressões antes da integração.
3. **Preservação de Dados:** As correções atuam na lógica de gravação e agregação, sem corromper estruturas persistidas no `localStorage` ou Supabase.

---

## Estrutura das Tarefas

```mermaid
flowchart TD
    T1["Tarefa 1: Helper de Fuso Horário de Brasília (dateUtils.ts)"]
    T2["Tarefa 2: Motor Central de Métricas Consolidadas (metricasConsolidadas.ts)"]
    T3["Tarefa 3: Eliminação de Dupla Contagem Manual (EstatisticasDesempenho.tsx)"]
    T4["Tarefa 4: Bloqueio de Sessões Fantasmas de 90 Minutos (CicloEstudoSeccao.tsx)"]
    T5["Tarefa 5: Saneamento das Regras de Status e Conclusão de Aulas (App.tsx)"]
    T6["Tarefa 6: Unificação do Painel Geral com MetricasConsolidadas (DashboardStats.tsx)"]
    T7["Tarefa 7: Paridade de Payload e Resiliência de Modelos Gemini (api/diagnostico.ts & IADiagnostico.tsx)"]
    T8["Tarefa 8: Suíte de Integração e Testes Finais do Benchmark"]

    T1 --> T2
    T2 --> T6
    T3 --> T8
    T4 --> T8
    T5 --> T8
    T6 --> T8
    T7 --> T8
```

---

### Tarefa 1: Helper Centralizado de Datas e Fuso Horário de Brasília (`src/utils/dateUtils.ts`)
**Severidade Atendida:** 🔴 **ACH-02** (Fuso UTC quebra filtro "Hoje" às 21h de Brasília)

**Arquivos:**
- Criar: `src/utils/dateUtils.ts`
- Criar: `tests/dateUtils.test.mjs`

---

### Tarefa 2: Motor de Métricas Consolidadas (`src/utils/metricasConsolidadas.ts`)
**Severidade Atendida:** 🔴 **ACH-04**, 🟠 **ACH-06** (Incoerência $Q = A + E$, divergência entre Painel Geral, Estatísticas e IA)

**Arquivos:**
- Criar: `src/utils/metricasConsolidadas.ts`
- Criar: `tests/metricasConsolidadas.test.mjs`

---

### Tarefa 3: Eliminação da Dupla Contagem no Lançamento Manual (`EstatisticasDesempenho.tsx`)
**Severidade Atendida:** 🔴 **ACH-01** (Manual question entry incrementa a aula duas vezes)

**Arquivos:**
- Modificar: `src/components/EstatisticasDesempenho.tsx:330-355`
- Testar: `tests/duplaContagemManual.test.mjs`

---

### Tarefa 4: Bloqueio de Sessões Fantasmas de 90 Minutos (`CicloEstudoSeccao.tsx`)
**Severidade Atendida:** 🔴 **ACH-19** (Sessão de < 30s salva 90 minutos de estudo)

**Arquivos:**
- Modificar: `src/components/CicloEstudoSeccao.tsx:783-805`
- Testar: `tests/cicloEstudoTimer.test.mjs`

---

### Tarefa 5: Saneamento das Regras de Status e Conclusão de Aula (`src/App.tsx`)
**Severidade Atendida:** 🔴 **ACH-20**, 🟠 **ACH-07** (10 questões erradas concluem aula; revisão rebaixa aula concluída)

**Arquivos:**
- Modificar: `src/App.tsx:1905-1925`
- Testar: `tests/statusAulaRegras.test.mjs`

---

### Tarefa 6: Unificação do Painel Geral com `metricasConsolidadas` (`src/components/DashboardStats.tsx`)
**Severidade Atendida:** 🔴 **ACH-02**, 🔴 **ACH-04** (Painel exibindo dados com fuso quebrado e $A+E \neq Q$)

**Arquivos:**
- Modificar: `src/components/DashboardStats.tsx`

---

### Tarefa 7: Paridade de Payload e Resiliência de Modelos Gemini (`api/diagnostico.ts` e `IADiagnostico.tsx`)
**Severidade Atendida:** 🔴 **ACH-03**, 🔴 **ACH-05** (Backend omite 60% dos dados, modelo inválido `gemini-3.5-flash` e queda 500)

**Arquivos:**
- Modificar: `api/diagnostico.ts`
- Modificar: `src/components/IADiagnostico.tsx`
- Criar: `tests/geminiFallback.test.mjs`

---

### Tarefa 8: Suíte de Integração e Testes Finais do Benchmark
**Arquivos:**
- Criar: `tests/benchmark_auditoria_completo.test.mjs`
- Executar testes unitários e build de produção:
```bash
npm test
npm run build
```
