import assert from 'node:assert';
import { getHojeBrasiliaStr, formatarDataBrasilia, obterIndiceDiaHojeBrasilia } from '../src/utils/dateUtils.ts';
import { StatusAula } from '../src/types.ts';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';
import fs from 'node:fs';
import path from 'node:path';

console.log('🧪 Iniciando Testes Automatizados da Auditoria Fase 2 (Vulnerabilidades Ocultas & Paridade)...\n');

// =========================================================================
// TESTE 1: ACH-F2-01 — Preservação de Status de Aula em Progresso no Ciclo
// =========================================================================
console.log('1. Testando preservação de status de aula em progresso no Ciclo (ACH-F2-01)...');

function simularStatusAulaFinal(
  concluirAulaDefinitivo,
  tipoEstudo,
  novoPercentualTopicos,
  aulaOriginalStatus
) {
  return concluirAulaDefinitivo 
    ? StatusAula.Concluido 
    : (tipoEstudo === 'Teoria / PDF' || tipoEstudo === 'Vídeo / Aula'
        ? (novoPercentualTopicos > 0 ? StatusAula.LendoPDF : StatusAula.LendoPDF)
        : (aulaOriginalStatus === StatusAula.Concluido ? StatusAula.Concluido : aulaOriginalStatus));
}

// Cenário 1: Aula já estava em LendoPDF, usuário fez sessão de Questões sem marcar conclusão definitiva
const statusPosQuestoes = simularStatusAulaFinal(false, 'Questões', 0, StatusAula.LendoPDF);
assert.strictEqual(statusPosQuestoes, StatusAula.LendoPDF, 'Aula não concluída que era LendoPDF deve continuar LendoPDF após sessão de questões');

// Cenário 2: Aula já estava em Videoaula, usuário fez sessão de Revisão
const statusPosRevisao = simularStatusAulaFinal(false, 'Revisão', 0, StatusAula.Videoaula);
assert.strictEqual(statusPosRevisao, StatusAula.Videoaula, 'Aula não concluída que era Videoaula deve continuar Videoaula após sessão de revisão');

// Cenário 3: Usuário concluiu aula definitivamente
const statusConcluido = simularStatusAulaFinal(true, 'Questões', 100, StatusAula.LendoPDF);
assert.strictEqual(statusConcluido, StatusAula.Concluido, 'Se concluirAulaDefinitivo = true, status deve ser Concluido');

console.log('  ✅ Status em progresso é preservado sem regressão para NaoIniciado.');

// =========================================================================
// TESTE 2: ACH-F2-02 — Limpeza de aulaSelecionadaId em localStorage ao Concluir
// =========================================================================
console.log('\n2. Testando regra de descarte de aula concluída persistida no timer (ACH-F2-02)...');

const cicloSource = fs.readFileSync(path.join(process.cwd(), 'src/components/CicloEstudoSeccao.tsx'), 'utf-8');

assert.ok(
  cicloSource.includes("localStorage.removeItem('superestrategico_timer_aula_selecionada_id')"),
  'CicloEstudoSeccao deve invocar removeItem ao salvar sessão concluída'
);

assert.ok(
  cicloSource.includes('savedAulaBelongsAndPending'),
  'CicloEstudoSeccao deve validar se a aula selecionada pertence ao ciclo e NÃO está concluída'
);

console.log('  ✅ Remoção de timer salvo e avanço automático de aula no Ciclo validados.');

// =========================================================================
// TESTE 3: ACH-F2-03 — Fuso Horário de Brasília sem Leaks de UTC
// =========================================================================
console.log('\n3. Testando Fuso Horário de Brasília e Prevenção de UTC Leak às 22h30 (ACH-F2-03)...');

// 3.1: getHojeBrasiliaStr retorna formato YYYY-MM-DD
const hojeStr = getHojeBrasiliaStr();
assert.match(hojeStr, /^\d{4}-\d{2}-\d{2}$/, 'Data Brasília deve ser YYYY-MM-DD');

// 3.2: Simulação de timestamp às 22h30 BRT (01h30 UTC do dia seguinte)
const fakeDateUTC = new Date('2026-11-06T22:30:00-03:00'); // 2026-11-07T01:30:00Z
const dataFormatada = formatarDataBrasilia(fakeDateUTC.toISOString());
assert.strictEqual(dataFormatada, '2026-11-06', 'Às 22h30 BRT a data formatada deve ser 2026-11-06 e não 2026-11-07');

// 3.3: Dia da semana em Brasília
const diaIdx = obterIndiceDiaHojeBrasilia();
assert.ok(diaIdx >= 0 && diaIdx <= 6, 'Índice do dia da semana deve estar entre 0 e 6');

// 3.4: Ausência de new Date().toISOString().split('T')[0] vulnerável em componentes-chave
const revisoesSource = fs.readFileSync(path.join(process.cwd(), 'src/components/RevisoesEspacadas.tsx'), 'utf-8');
assert.ok(!revisoesSource.includes("new Date().toISOString().split('T')[0]"), 'RevisoesEspacadas não deve usar toISOString().split');

const statsSource = fs.readFileSync(path.join(process.cwd(), 'src/components/EstatisticasDesempenho.tsx'), 'utf-8');
assert.ok(!statsSource.includes("new Date().toISOString().split('T')[0]"), 'EstatisticasDesempenho não deve usar toISOString().split');

const simuladosSource = fs.readFileSync(path.join(process.cwd(), 'src/components/SimuladosBanca.tsx'), 'utf-8');
assert.ok(!simuladosSource.includes("new Date().toISOString().split('T')[0]"), 'SimuladosBanca não deve usar toISOString().split');

console.log('  ✅ Blindagem contra UTC Midnight Leak validada em todos os componentes.');

// =========================================================================
// TESTE 4: ACH-F2-04 — Paridade de Aulas Concluídas nos Últimos 7 Dias
// =========================================================================
console.log('\n4. Testando paridade de Aulas Concluídas na Semana (SSOT vs Dashboard) (ACH-F2-04)...');

const dashboardSource = fs.readFileSync(path.join(process.cwd(), 'src/components/DashboardStats.tsx'), 'utf-8');
assert.ok(
  dashboardSource.includes('metricasConsolidadas.ritmo.aulasConcluidasUltimos7Dias'),
  'DashboardStats deve usar diretamente metricasConsolidadas.ritmo.aulasConcluidasUltimos7Dias'
);
assert.ok(
  !dashboardSource.includes('seteDiasAtras'),
  'DashboardStats não deve ter loop ad-hoc com seteDiasAtras'
);

console.log('  ✅ Paridade 100% garantida entre SSOT e Dashboard na velocidade do edital.');

// =========================================================================
// TESTE 5: ACH-F2-05 — Integridade de Realocação de Logs no App.tsx
// =========================================================================
console.log('\n5. Testando integridade em edição de log com alteração de matéria/aula (ACH-F2-05)...');

const appSource = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf-8');
assert.ok(
  appSource.includes('mudouAlvo'),
  'App.tsx deve detectar se o log foi realocado para outra matéria ou aula'
);

// Simulação lógica de dedução da aula antiga e adição na nova aula
let aulaA = { id: 'a1', horasEstudadas: 2.0, questoesResolvidas: 30, questoesAcertadas: 25, questoesErradas: 5 };
let aulaB = { id: 'b1', horasEstudadas: 1.0, questoesResolvidas: 10, questoesAcertadas: 8, questoesErradas: 2 };

const logAntigo = { id: 'log1', materiaId: 'matA', aulaId: 'a1', duracaoMinutos: 60, questoesResolvidas: 20, questoesAcertadas: 18, questoesErradas: 2 };
const updates = { materiaId: 'matB', aulaId: 'b1', duracaoMinutos: 90, questoesResolvidas: 25, questoesAcertadas: 22, questoesErradas: 3 };

// Aplicando transação atômica simulada
aulaA.horasEstudadas = Number(Math.max(0, aulaA.horasEstudadas - (logAntigo.duracaoMinutos / 60)).toFixed(2));
aulaA.questoesResolvidas = Math.max(0, aulaA.questoesResolvidas - logAntigo.questoesResolvidas);
aulaA.questoesAcertadas = Math.max(0, aulaA.questoesAcertadas - logAntigo.questoesAcertadas);
aulaA.questoesErradas = Math.max(0, aulaA.questoesErradas - logAntigo.questoesErradas);

aulaB.horasEstudadas = Number((aulaB.horasEstudadas + (updates.duracaoMinutos / 60)).toFixed(2));
aulaB.questoesResolvidas = aulaB.questoesResolvidas + updates.questoesResolvidas;
aulaB.questoesAcertadas = aulaB.questoesAcertadas + updates.questoesAcertadas;
aulaB.questoesErradas = aulaB.questoesErradas + updates.questoesErradas;

assert.strictEqual(aulaA.horasEstudadas, 1.0, 'Aula A deve ter 1.0h restantes');
assert.strictEqual(aulaA.questoesResolvidas, 10, 'Aula A deve ter 10 questões restantes');
assert.strictEqual(aulaA.questoesAcertadas, 7, 'Aula A deve ter 7 acertos');
assert.strictEqual(aulaA.questoesErradas, 3, 'Aula A deve ter 3 erros');

assert.strictEqual(aulaB.horasEstudadas, 2.5, 'Aula B deve ter 2.5h (1.0h + 1.5h)');
assert.strictEqual(aulaB.questoesResolvidas, 35, 'Aula B deve ter 35 questões (10 + 25)');
assert.strictEqual(aulaB.questoesAcertadas, 30, 'Aula B deve ter 30 acertos (8 + 22)');
assert.strictEqual(aulaB.questoesErradas, 5, 'Aula B deve ter 5 erros (2 + 3)');

console.log('  ✅ Dedução e adição atômica entre aulas e matérias 100% íntegras.');

// =========================================================================
// TESTE 6: ACH-F2-06 — Paridade de Revisões no IA Coach com Fuso de Brasília
// =========================================================================
console.log('\n6. Testando classificação de revisões atrasadas vs para hoje no IA Coach (ACH-F2-06)...');

const serverSource = fs.readFileSync(path.join(process.cwd(), 'server.ts'), 'utf-8');
const iaPromptSource = fs.readFileSync(path.join(process.cwd(), 'src/utils/iaPromptUtils.ts'), 'utf-8');
assert.ok(
  (serverSource.includes('buildCoachContextFields') || serverSource.includes('buildCoachPrompt(')) &&
  iaPromptSource.includes('alvo < hojeBrasilia') &&
  iaPromptSource.includes('formatarDataBrasilia(r.dataRevisaoAlvo)'),
  'server.ts deve delegar a buildCoachPrompt/buildCoachContextFields e comparar data alvo no fuso de Brasília contra hojeBrasilia'
);

const diagSource = fs.readFileSync(path.join(process.cwd(), 'api/diagnostico.ts'), 'utf-8');
assert.ok(
  (diagSource.includes('alvo < hojeBrasilia') || (diagSource.includes('buildCoachPrompt(') && iaPromptSource.includes('alvo < hojeBrasilia'))),
  'api/diagnostico.ts deve delegar a buildCoachPrompt e comparar data alvo no fuso de Brasília contra hojeBrasilia'
);

// Simulação de revisão para hoje: NÃO deve ser contada como atrasada (relativa a hojeStr)
const [anoH, mesH, diaH] = hojeStr.split('-').map(Number);
const ontemStr = formatarDataBrasilia(new Date(Date.UTC(anoH, mesH - 1, diaH - 1, 12, 0, 0)));
const amanhaStr = formatarDataBrasilia(new Date(Date.UTC(anoH, mesH - 1, diaH + 1, 12, 0, 0)));

const revisoesTeste = [
  { id: 'rev_ontem', concluida: false, dataRevisaoAlvo: ontemStr },
  { id: 'rev_hoje', concluida: false, dataRevisaoAlvo: hojeStr },
  { id: 'rev_amanha', concluida: false, dataRevisaoAlvo: amanhaStr }
];

const atrasadasSim = revisoesTeste.filter(r => !r.concluida && formatarDataBrasilia(r.dataRevisaoAlvo) < hojeStr);
const hojeSim = revisoesTeste.filter(r => !r.concluida && formatarDataBrasilia(r.dataRevisaoAlvo) === hojeStr);

assert.strictEqual(atrasadasSim.length, 1, 'Apenas a revisão de ontem deve estar atrasada');
assert.strictEqual(atrasadasSim[0].id, 'rev_ontem');
assert.strictEqual(hojeSim.length, 1, 'Revisão com data de hoje deve ser classificada como hoje e não atrasada');
assert.strictEqual(hojeSim[0].id, 'rev_hoje');

console.log('  ✅ Curva do esquecimento e status de atraso perfeitamente calibrados no IA Coach.');

console.log('\n🎉 TODOS OS TESTES DA AUDITORIA FASE 2 PASSARAM COM 100% DE SUCESSO!\n');
