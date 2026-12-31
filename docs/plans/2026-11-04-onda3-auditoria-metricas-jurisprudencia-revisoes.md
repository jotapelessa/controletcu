# Plano de Implementação — Onda 3 (Ajustado): Ciclos Sucessivos do Edital, Ritmo de 284 Aulas/Semana, Jurisprudência e Revisões

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Atender com precisão cirúrgica às diretrizes do usuário:
1. **Ritmo de Fechamento em 1 Semana:** Manter e unificar a meta em **284 aulas por semana** (tanto no Painel Geral quanto na aba Estatísticas), assegurando que ambas as telas projetem a conclusão de todo o edital em **1.0 semana (~0.2 meses)**.
2. **Contador Progressivo de Fechamento do Edital:** Substituir o `Math.min` limitante por uma regra de fechamento real e sucessivo: ao completar as 284 aulas, o contador marca **1 ciclo**, permitindo reiniciar/avançar e somar sucessivamente **+1 ciclo a cada fechamento do edital** (1x, 2x, 3x...), persistido na nuvem e no `localStorage`.
3. **Telemetria de Revisões Espaçadas:** Registrar horas e questões no histórico de estudos ao concluir revisões.
4. **Jurisprudência TCU:** Corrigir tipagem de favoritos, sincronização na nuvem e cache de análises da IA.
5. **Telemetria de IA:** Acumuladores permanentes de custos para não perder histórico após 100 requisições.

---

## 1. Diretrizes Estritas do Usuário e Ajustes de Regra de Negócio

### A. Ritmo de 284 Aulas por Semana (Meta de 1 Semana)
- **Decisão do Usuário:** O usuário estuda em ritmo ultra-intensivo e determinou expressamente: *"Eu realmente quero fechar as 284 aulas em uma semana , faça com que isso permaneça assim"*.
- **Ação:**
  - Em [`DashboardStats.tsx`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/DashboardStats.tsx) e [`App.tsx`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/App.tsx), a `meta_aulas_semana` permanecerá com valor padrão de **284 aulas/semana**.
  - Em [`EstatisticasDesempenho.tsx`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/components/EstatisticasDesempenho.tsx), o `ritmoAulasSemana` (que antes vinha com valor fixo local de 6) agora lerá a chave unificada `superestrategico_meta_aulas_semana` com fallback **284**.
  - **Resultado:** Ambas as abas passam a projetar de forma perfeitamente idêntica: $\frac{284 \text{ aulas restantes}}{284 \text{ aulas/semana}} = \mathbf{1.0 \text{ semana}}$ de prazo estimado!

### B. Contador Sucessivo de Edital Ciclado (+1 a Cada Fechamento)
- **Decisão do Usuário:** *"toda vez que eu fechar o edital o contador irá adicionar 1 ciclo , e assim sucessivamente toda vez que eu fechar o edital irá somar mais 1 ciclo."*
- **Ação Técnica:**
  - Criar a chave persistente `superestrategico_edital_ciclos_fechados` (número inteiro, padrão 0) sincronizada no Supabase (`configuracoes.edital_ciclos_fechados`).
  - No motor consolidado ([`src/utils/metricasConsolidadas.ts`](file:///Users/jotapelessa/antigravity/TCU-Auditor---Controle-de-Estudos/src/utils/metricasConsolidadas.ts)):
    ```typescript
    const ciclosBasePersistidos = opcoes.ciclosFechadosBase || 0;
    const editalFechadoAtual = totalAulasGeral > 0 && aulasConcluidasGeral >= totalAulasGeral;
    const vezesEditalCiclado = ciclosBasePersistidos + (editalFechadoAtual ? 1 : 0);
    ```
  - Quando o aluno fecha as 284 aulas (`284/284`), o painel exibe: **"1x do edital (100% concluído)"** e disponibiliza o botão destacado:
    **"🎉 Edital Fechado! Iniciar Próximo Ciclo (+1 Ciclo)"**.
  - Ao clicar, o sistema incrementa `edital_ciclos_fechados` em +1 (passa para 1), permitindo reciclar as aulas da grade mantendo todo o histórico de horas acumuladas, e na próxima conclusão somará +1 (2x, 3x, etc.), sucessivamente!
  - Para cada matéria: `ciclosContagem = ciclosBasePersistidos + (concluidasMat >= totalAulasMat && totalAulasMat > 0 ? 1 : 0)`.

---

## 2. Sequenciamento das Tarefas de Execução

```mermaid
flowchart TD
    T1["Tarefa 1: Unificação do Ritmo de 284 Aulas/Semana (Projeção de 1 Semana em Ambas as Abas)\n(App.tsx, DashboardStats.tsx, EstatisticasDesempenho.tsx)"]
    T2["Tarefa 2: Motor de Ciclos Sucessivos do Edital (+1 a Cada Fechamento)\n(metricasConsolidadas.ts, DashboardStats.tsx, App.tsx)"]
    T3["Tarefa 3: Telemetria de Revisões Espaçadas no Histórico de Estudos\n(RevisoesEspacadas.tsx, App.tsx)"]
    T4["Tarefa 4: Jurisprudência TCU: Tipagem, Persistência, Cache e Vínculo com CEX\n(JurisprudenciaTCU.tsx, App.tsx, server.ts)"]
    T5["Tarefa 5: Telemetria de Tokens IA: Acumuladores Permanentes e Jurisprudência\n(geminiTokenTracker.ts, server.ts, App.tsx)"]
    T6["Tarefa 6: Suíte de Testes Automatizados TDD da Onda 3\n(tests/onda3_auditoria.test.mjs & run_all_tests.mjs)"]

    T1 --> T6
    T2 --> T6
    T3 --> T6
    T4 --> T6
    T5 --> T6
```
