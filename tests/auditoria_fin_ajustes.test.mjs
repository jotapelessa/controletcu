import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { obterMetaSemanalHoras, obterMetaDiariaHoras } from '../src/utils/cronogramaUtils.ts';
import { buildCoachPrompt, DIRETRIZ_ANTI_ALUCINACAO } from '../src/utils/iaPromptUtils.ts';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';

const ROOT = process.cwd();

console.log('🧪 Iniciando Testes Unitários dos Ajustes Finais (ACH-FIN-01, ACH-FIN-02, ACH-FIN-03b)...\n');

// 1. ACH-FIN-01: diasAtivos com 6 dias ativos (domingo false) nos modos 'diaria' e 'semanal'
const diasSegASab = [true, true, true, true, true, true, false];

const planDiario6d = {
  tipoMeta: 'diaria',
  metaHorasDiaria: 5,
  diasAtivos: diasSegASab
};
assert.strictEqual(
  obterMetaSemanalHoras(planDiario6d),
  30,
  'ACH-FIN-01: tipoMeta diaria (5h/dia x 6 dias ativos) deve retornar 30h semanais'
);
assert.strictEqual(
  obterMetaDiariaHoras(planDiario6d),
  5,
  'ACH-FIN-01: tipoMeta diaria (5h/dia) deve retornar 5h diárias'
);

const planSemanal6d = {
  tipoMeta: 'semanal',
  cargaHorariaSemanal: 30,
  diasAtivos: diasSegASab
};
assert.strictEqual(
  obterMetaSemanalHoras(planSemanal6d),
  30,
  'ACH-FIN-01: tipoMeta semanal (30h) deve retornar 30h semanais'
);
assert.strictEqual(
  obterMetaDiariaHoras(planSemanal6d),
  5,
  'ACH-FIN-01: tipoMeta semanal (30h / 6 dias ativos) deve retornar 5h diárias'
);

// Edge cases: todos false -> fallback seguro para 7
const planTodosFalse = {
  tipoMeta: 'diaria',
  metaHorasDiaria: 5,
  diasAtivos: [false, false, false, false, false, false, false]
};
assert.strictEqual(
  obterMetaSemanalHoras(planTodosFalse),
  35,
  'ACH-FIN-01: diasAtivos todos false deve fazer fallback seguro para 7 dias (35h)'
);
assert.strictEqual(
  obterMetaDiariaHoras({ tipoMeta: 'semanal', cargaHorariaSemanal: 35, diasAtivos: [false, false, false, false, false, false, false] }),
  5,
  'ACH-FIN-01: diasAtivos todos false no modo semanal deve fazer fallback seguro para 7 dias (5h)'
);
assert.strictEqual(
  obterMetaSemanalHoras({ tipoMeta: 'diaria', metaHorasDiaria: 5, diasAtivos: [NaN] }),
  35,
  'ACH-FIN-01: diasAtivos com NaN não deve ser contado como dia ativo, fazendo fallback para 7 dias (35h)'
);
console.log('  ✅ ACH-FIN-01 validado para tipoMeta diaria, semanal e fallback 7 dias.');

// 2. ACH-FIN-02: buildCoachPrompt compartilhado nos 3 caminhos
const materiasMock = [
  { id: 'cex', nome: 'Controle Externo', sigla: 'CEX', peso: 2, metaAcertos: 90, aulas: [] }
];
const historicoMock = [
  { id: 'h1', materiaId: 'cex', data: new Date().toISOString(), duracaoMinutos: 120, tipo: 'Teoria (PDF)', questoesResolvidas: 20, questoesAcertadas: 18 }
];
const metricas = calcularMetricasConsolidadas(materiasMock, historicoMock, { ciclosFechadosBase: 0 }, [], []);
const prompt = buildCoachPrompt({
  materias: materiasMock,
  metricasConsolidadas: metricas,
  historico: historicoMock,
  simulados: [],
  revisoes: [],
  redacoes: [],
  planejamentoSemanal: planDiario6d
});

assert.ok(prompt.includes('### 1. Repartição de Horas Periodizadas'), 'Prompt deve conter Seção 1');
assert.ok(prompt.includes('### 9. Telemetria do SuperFlash TCU (Flashcards SRS - Algoritmo FSRS-5)'), 'Prompt deve conter Seção 9');
assert.ok(prompt.includes('### 10. Telemetria em Tempo Real via QConcursos Live Collector'), 'Prompt deve conter Seção 10');
assert.ok(prompt.includes('### DIRETRIZ DE ISOLAMENTO DOS 3 PILARES DE ESTUDO'), 'Prompt deve conter diretriz dos 3 pilares');
assert.ok(prompt.includes(DIRETRIZ_ANTI_ALUCINACAO), 'Prompt deve conter DIRETRIZ_ANTI_ALUCINACAO');
assert.ok(prompt.includes('[DIAGNOSTICO_GERAL]') && prompt.includes('[ALERTA_FRAQUEZA]') && prompt.includes('[RECOMENDACOES]') && prompt.includes('[PASSOS]'), 'Prompt deve conter as 4 tags estruturais');
assert.ok(prompt.includes('Meta semanal de estudo: 30h planejadas'), 'Prompt deve refletir meta semanal corrigida de 30h');

const promptFallback = buildCoachPrompt({
  materias: materiasMock,
  historico: historicoMock,
  totalHoras: 2,
  totalQuestoes: 20,
  totalAcertos: 18
});
assert.ok(promptFallback.includes('90% (18 acertos em 20 questões resolvidas ao longo de 2.00h de estudo)'), 'buildCoachPrompt deve suportar fallback para totalHoras/totalQuestoes/totalAcertos sem metricasConsolidadas');

const iaDiagSrc = fs.readFileSync(path.join(ROOT, 'src/components/IADiagnostico.tsx'), 'utf-8');
const apiDiagSrc = fs.readFileSync(path.join(ROOT, 'api/diagnostico.ts'), 'utf-8');
const serverSrc = fs.readFileSync(path.join(ROOT, 'server.ts'), 'utf-8');

assert.ok(iaDiagSrc.includes('buildCoachPrompt(') && !iaDiagSrc.includes('[DIAGNOSTICO_GERAL]'), 'IADiagnostico.tsx deve delegar template a buildCoachPrompt');
assert.ok(apiDiagSrc.includes('buildCoachPrompt(') && !apiDiagSrc.includes('[DIAGNOSTICO_GERAL]'), 'api/diagnostico.ts deve delegar template a buildCoachPrompt');
assert.ok(serverSrc.includes('buildCoachPrompt(') && !serverSrc.includes('[DIAGNOSTICO_GERAL]'), 'server.ts deve delegar template a buildCoachPrompt');
console.log('  ✅ ACH-FIN-02 validado: buildCoachPrompt único nos 3 caminhos.');

// 3. ACH-FIN-03b: Tratamento de errData.error string ou objeto em IADiagnostico.tsx
assert.ok(
  iaDiagSrc.includes("typeof errData.error === 'string' ? errData.error : errData.error?.message") &&
  iaDiagSrc.includes("typeof result.error === 'string' ? result.error : result.error?.message"),
  'ACH-FIN-03b: IADiagnostico.tsx deve tratar errData.error e result.error quando vierem como string ou objeto'
);
console.log('  ✅ ACH-FIN-03b validado em IADiagnostico.tsx.');

console.log('\n🎉 TODOS OS TESTES DOS AJUSTES FINAIS PASSARAM COM SUCESSO!\n');
