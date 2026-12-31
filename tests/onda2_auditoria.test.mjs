import assert from 'node:assert';
import { mergeHistoricoLogs } from '../src/utils/historicoMerger.ts';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';
import { getHojeBrasiliaStr } from '../src/utils/dateUtils.ts';
import {
  obterIndiceDiaHojeBrasilia,
  obterMetaSemanalHoras,
  calcularHorasSemanaAtual,
  obterInicioSemanaBrasilia
} from '../src/utils/cronogramaUtils.ts';
import {
  gerarResumoTendencias14Dias,
  DIRETRIZ_ANTI_ALUCINACAO,
  parseDiagnosticoEstruturado
} from '../src/utils/iaPromptUtils.ts';
import {
  alternarTopicoAula,
  calcularDeltaEdicaoAula,
  mesclarEditalComMaterias
} from '../src/utils/aulaUtils.ts';
import { StatusAula } from '../src/types.ts';

console.log('--- TESTES DA ONDA 2: AUDITORIA, SINCRONIZAÇÃO E INTEGRAÇÕES ---\n');

// ============================================================================
// 1. SYNC-01: Preservação de logs locais offline quando cloudTime > localTime
// ============================================================================
console.log('1. Testando SYNC-01: mergeHistoricoLogs em sincronização da nuvem...');

const localHistorico = [
  {
    id: 'local_offline_1',
    data: new Date(Date.now() - 1000 * 60 * 30).toISOString(), // 30 min atrás (criado offline)
    materiaId: 'dir_const',
    aulaId: 'CONST_01',
    tempoEstudoMinutos: 45,
    questoes: 15,
    acertos: 14,
    erros: 1,
    tipo: 'PDF/Teoria'
  },
  {
    id: 'shared_log_2',
    data: '2026-11-01T10:00:00.000Z',
    materiaId: 'dir_const',
    aulaId: 'CONST_00',
    tempoEstudoMinutos: 60,
    questoes: 20,
    acertos: 18,
    erros: 2,
    tipo: 'PDF/Teoria'
  }
];

const cloudLogsFromAnotherDevice = [
  {
    id: 'shared_log_2',
    data: '2026-11-01T10:00:00.000Z',
    materiaId: 'dir_const',
    aulaId: 'CONST_00',
    tempoEstudoMinutos: 60,
    questoes: 20,
    acertos: 18,
    erros: 2,
    tipo: 'PDF/Teoria'
  },
  {
    id: 'cloud_log_remote',
    data: '2026-11-04T12:00:00.000Z',
    materiaId: 'dir_admin',
    aulaId: 'ADM_01',
    tempoEstudoMinutos: 50,
    questoes: 10,
    acertos: 9,
    erros: 1,
    tipo: 'Questões'
  }
];

const mergedResult = mergeHistoricoLogs(localHistorico, cloudLogsFromAnotherDevice);
assert.strictEqual(mergedResult.length, 3, 'Deve conter 3 logs únicos (sem perder o offline nem duplicar o compartilhado)');
assert.ok(mergedResult.some(l => l.id === 'local_offline_1'), 'Log offline local DEVE ser preservado mesmo quando a nuvem foi modificada');
assert.ok(mergedResult.some(l => l.id === 'cloud_log_remote'), 'Log novo da nuvem DEVE ser incorporado');
console.log('✔ SYNC-01 aprovado: Logs locais offline nunca são sobrescritos cegamente por dados da nuvem.');

// ============================================================================
// 2. ACH-08 & ACH-11: calcularMetricasConsolidadas com Simulados e Redações
// ============================================================================
console.log('\n2. Testando ACH-08 & ACH-11: Métricas Consolidadas com Simulados e Redações (Q = A + E)...');

const mockMateriasOnda2 = [
  {
    id: 'mat_cex',
    nome: 'Controle Externo',
    sigla: 'CEX',
    cor: '#C5A059',
    aulas: [
      {
        id: 'CEX_00',
        numero: 0,
        titulo: 'Aula 0 - Introdução',
        status: StatusAula.Concluido,
        horasEstudadas: 2.0,
        questoesResolvidas: 20,
        questoesAcertadas: 16,
        questoesErradas: 4,
        progressoPercentual: 100
      }
    ]
  },
  {
    id: 'mat_afo',
    nome: 'AFO',
    sigla: 'AFO',
    cor: '#10B981',
    aulas: [
      {
        id: 'AFO_00',
        numero: 0,
        titulo: 'Aula 0 - LRF',
        status: StatusAula.LendoPDF,
        horasEstudadas: 1.0,
        questoesResolvidas: 10,
        questoesAcertadas: 8,
        questoesErradas: 2,
        progressoPercentual: 40
      }
    ]
  }
];

const hojeStr = getHojeBrasiliaStr();
const hojeIso = `${hojeStr}T12:00:00.000Z`;

const mockHistoricoOnda2 = [
  {
    id: 'h1',
    data: hojeIso,
    materiaId: 'mat_cex',
    aulaId: 'CEX_00',
    tempoEstudoMinutos: 60,
    questoes: 20,
    acertos: 16,
    erros: 4,
    tipo: 'PDF/Teoria'
  }
];

const mockSimuladosOnda2 = [
  {
    id: 'sim_1',
    titulo: 'Simulado TCU 1',
    data: hojeStr,
    banca: 'FGV',
    totalQuestoes: 30,
    questoesAcertadas: 25,
    questoesErradas: 5,
    tempoGastoMinutos: 120, // 2h
    desempenhoPorMateria: {
      mat_cex: { questoes: 20, acertos: 17, erros: 3 },
      mat_afo: { questoes: 10, acertos: 8, erros: 2 }
    }
  }
];

const mockRedacoesOnda2 = [
  {
    id: 'red_1',
    titulo: 'Discursiva sobre TCU e Medidas Cautelares',
    data: hojeIso,
    tema: 'Controle Externo',
    texto: 'Texto da redação...',
    notaFinal: 85,
    materiaId: 'mat_cex',
    tempoGastoMinutos: 60 // 1h
  }
];

const metricas = calcularMetricasConsolidadas(
  mockMateriasOnda2,
  mockHistoricoOnda2,
  { usarLogsParaTotais: true },
  mockSimuladosOnda2,
  mockRedacoesOnda2
);

// Verificações Globais
// Invariante Matemática Estrita: Q = A + E
assert.strictEqual(
  metricas.geral.totalQuestoes,
  metricas.geral.totalAcertos + metricas.geral.totalErros,
  'Invariante Q = A + E deve ser estritamente verdadeira para o total geral'
);

for (const mat of metricas.porMateria) {
  assert.strictEqual(
    mat.questoes,
    mat.acertos + mat.erros,
    `Invariante Q = A + E deve ser válida na matéria ${mat.sigla}`
  );
}

// Total Q = 20 (base CEX) + 10 (base AFO) + 30 (simulado) = 60
assert.strictEqual(metricas.geral.totalQuestoes, 60, `Total questoes esperado 60, obteve ${metricas.geral.totalQuestoes}`);
// Total A = 16 (base CEX) + 8 (base AFO) + 25 (simulado) = 49
assert.strictEqual(metricas.geral.totalAcertos, 49, `Total acertos esperado 49, obteve ${metricas.geral.totalAcertos}`);
// Total E = 4 (base CEX) + 2 (base AFO) + 5 (simulado) = 11
assert.strictEqual(metricas.geral.totalErros, 11, `Total erros esperado 11, obteve ${metricas.geral.totalErros}`);

// Horas Totais Gerais = 3.0h (mat_cex) + 1.0h (mat_afo) + 2.0h (simulado) = 6.0h
assert.strictEqual(metricas.geral.totalHoras, 6.0, `Horas totais esperado 6.0h, obteve ${metricas.geral.totalHoras}`);

// Métricas da Matéria mat_cex:
// Q = 20 (base) + 20 (simulado) = 40
// A = 16 (base) + 17 (simulado) = 33
// E = 4 (base) + 3 (simulado) = 7
// Horas = 2.0h (base aula) + 1.0h (redação) = 3.0h
const statsCex = metricas.porMateria.find(m => m.id === 'mat_cex');
assert.ok(statsCex, 'Deve calcular stats de mat_cex');
assert.strictEqual(statsCex.questoes, 40, `mat_cex questoes esperado 40, obteve ${statsCex.questoes}`);
assert.strictEqual(statsCex.acertos, 33, `mat_cex acertos esperado 33, obteve ${statsCex.acertos}`);
assert.strictEqual(statsCex.erros, 7, `mat_cex erros esperado 7, obteve ${statsCex.erros}`);
assert.strictEqual(statsCex.horas, 3.0, `mat_cex horas esperado 3.0, obteve ${statsCex.horas}`);

// Métricas de Período Hoje
// Q = 20 (log hoje) + 30 (simulado hoje) = 50
// Horas = 1.0h (log hoje) + 2.0h (simulado hoje) + 1.0h (redação hoje) = 4.0h
assert.strictEqual(metricas.periodizadas.hoje.questoes, 50, 'Hoje deve incluir simulado e log');
assert.strictEqual(metricas.periodizadas.hoje.horas, 4.0, 'Hoje deve somar log + simulado + redacao');
console.log('✔ ACH-08 & ACH-11 aprovado: Métricas consolidadas integram simulados e redações respeitando Q = A + E.');

// ============================================================================
// 3. ACH-21: Transição de Status e Progresso de Subtópicos em Aulas
// ============================================================================
console.log('\n3. Testando ACH-21: Transição de Status e Progresso em toggleTopicoConcluido...');

let aulaTeste = {
  id: 'CEX_01',
  numero: 1,
  titulo: 'Competências do TCU',
  status: StatusAula.NaoIniciado,
  questoesResolvidas: 0,
  questoesAcertadas: 0,
  questoesErradas: 0,
  horasEstudadas: 0,
  topicos: [
    { id: 't1', ordem: 1, titulo: 'Fiscalização', tags: [] },
    { id: 't2', ordem: 2, titulo: 'Julgamento de Contas', tags: [] },
    { id: 't3', ordem: 3, titulo: 'Consultas', tags: [] },
    { id: 't4', ordem: 4, titulo: 'Medidas Cautelares', tags: [] }
  ],
  progressoPercentual: 0
};

// 1. Marca 1 subtópico: deve ir para LendoPDF com 25% e sem dataConclusao
aulaTeste = alternarTopicoAula(aulaTeste, 't1');
assert.strictEqual(aulaTeste.progressoPercentual, 25);
assert.strictEqual(aulaTeste.status, StatusAula.LendoPDF);
assert.strictEqual(aulaTeste.dataConclusao, undefined);

// 2. Marca mais 2 subtópicos: deve continuar LendoPDF com 75%
aulaTeste = alternarTopicoAula(aulaTeste, 't2');
aulaTeste = alternarTopicoAula(aulaTeste, 't3');
assert.strictEqual(aulaTeste.progressoPercentual, 75);
assert.strictEqual(aulaTeste.status, StatusAula.LendoPDF);

// 3. Marca o 4º subtópico: deve ir para Concluido com 100% e atribuir dataConclusao
aulaTeste = alternarTopicoAula(aulaTeste, 't4');
assert.strictEqual(aulaTeste.progressoPercentual, 100);
assert.strictEqual(aulaTeste.status, StatusAula.Concluido);
assert.ok(aulaTeste.dataConclusao, 'Data de conclusão deve ser gerada');

// 4. Desmarca 1 subtópico de aula concluída: deve voltar para LendoPDF com 75% e LIMPAR dataConclusao
aulaTeste = alternarTopicoAula(aulaTeste, 't3');
assert.strictEqual(aulaTeste.progressoPercentual, 75);
assert.strictEqual(aulaTeste.status, StatusAula.LendoPDF);
assert.strictEqual(aulaTeste.dataConclusao, undefined, 'Data de conclusão deve ser removida se aula não está concluída');
console.log('✔ ACH-21 aprovado: alternarTopicoAula sincroniza progresso percentual e status bidirecionalmente.');

// ============================================================================
// 4. ACH-12: Delta de Estudo na Edição de Aulas sem Dupla Contagem
// ============================================================================
console.log('\n4. Testando ACH-12: Disparo de Log Incremental via Delta positivo...');

const aulaOriginal = {
  id: 'ADM_01',
  horasEstudadas: 2.0,
  questoesResolvidas: 20,
  questoesAcertadas: 18,
  questoesErradas: 2,
  status: StatusAula.LendoPDF,
  progressoPercentual: 50
};

// Edição aumentando horas de 2.0 para 3.5 e questões de 20 para 30 (acertos de 18 para 27)
const resultadoEdicao = calcularDeltaEdicaoAula('dir_admin', aulaOriginal, 3.5, 30, 27, StatusAula.Concluido);
assert.ok(resultadoEdicao.logGerado, 'Deve gerar log incremental');
assert.strictEqual(resultadoEdicao.deltaHoras, 1.5, 'Delta de horas deve ser 1.5h');
assert.strictEqual(resultadoEdicao.logGerado.duracaoMinutos, 90, 'Minutos de log deve ser 90');
assert.strictEqual(resultadoEdicao.logGerado.questoesResolvidas, 10, 'Delta questoes deve ser 10');
assert.strictEqual(resultadoEdicao.logGerado.questoesAcertadas, 9, 'Delta acertos deve ser 9');
assert.strictEqual(resultadoEdicao.logGerado.questoesErradas, 1, 'Delta erros deve ser 1');
assert.strictEqual(resultadoEdicao.logGerado.tipo, 'Questões');
assert.strictEqual(resultadoEdicao.aulaAtualizada.status, StatusAula.Concluido);
assert.strictEqual(resultadoEdicao.aulaAtualizada.progressoPercentual, 100);
console.log('✔ ACH-12 aprovado: Edição de aula gera log incremental com delta positivo sem duplicar totais.');

// ============================================================================
// 5. ACH-11: Cronograma Semanal & Fallback de 30 Horas
// ============================================================================
console.log('\n5. Testando ACH-11: Fallback 30h e cálculo da semana corrente em Brasília...');

// Obter meta semanal
assert.strictEqual(obterMetaSemanalHoras(undefined), 30, 'Sem planejamento, meta padrão deve ser 30h');
assert.strictEqual(obterMetaSemanalHoras({}), 30, 'Objeto vazio deve retornar 30h');
assert.strictEqual(obterMetaSemanalHoras({ cargaHorariaSemanal: 28 }), 28, 'cargaHorariaSemanal tem precedência');
assert.strictEqual(obterMetaSemanalHoras({ horasMetaSemanal: 35 }), 35, 'horasMetaSemanal aceito');
assert.strictEqual(obterMetaSemanalHoras({ cargaHorariaSemanal: 40, horasMetaSemanal: 20 }), 40, 'cargaHorariaSemanal vence horasMetaSemanal');

// Índice de hoje em Brasília (0 = Segunda, 6 = Domingo)
const diaIdx = obterIndiceDiaHojeBrasilia();
assert.ok(diaIdx >= 0 && diaIdx <= 6, `Índice do dia (${diaIdx}) deve estar entre 0 e 6`);

// Cálculo de horas da semana atual
const inicioSemana = obterInicioSemanaBrasilia();
const logDestaSemana = {
  id: 'sem_atual',
  data: new Date(inicioSemana.getTime() + 1000 * 60 * 60 * 10).toISOString(),
  tempoEstudoMinutos: 180, // 3h
  materiaId: 'm1'
};
const logSemanaPassada = {
  id: 'sem_passada',
  data: new Date(inicioSemana.getTime() - 1000 * 60 * 60 * 48).toISOString(),
  tempoEstudoMinutos: 300, // 5h
  materiaId: 'm1'
};

const resumoSemana = calcularHorasSemanaAtual([logDestaSemana, logSemanaPassada]);
assert.strictEqual(resumoSemana.horasRealizadas, 3.0, `Horas semana atual esperado 3.0, obteve ${resumoSemana.horasRealizadas}`);
console.log('✔ ACH-11 aprovado: Meta semanal com fallback correto de 30h e isolamento por semana civil.');

// ============================================================================
// 6. ACH-09 & ACH-10: IA Diagnóstico 14 Dias & Parser Estruturado
// ============================================================================
console.log('\n6. Testando ACH-09 & ACH-10: Tendências 14d, Anti-Alucinação & Parser Estruturado...');

// Anti-alucinação
assert.ok(DIRETRIZ_ANTI_ALUCINACAO.includes('PROIBIÇÃO ABSOLUTA DE ALUCINAÇÃO'));

// Tendências de 14 dias
const logs14d = [
  // Semana 1 (recente)
  { id: 'l1', data: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString(), materiaId: 'mat_cex', tempoEstudoMinutos: 120, questoes: 20, acertos: 18, erros: 2, tipo: 'PDF/Teoria' },
  // Semana 2 (anterior)
  { id: 'l2', data: new Date(Date.now() - 1000 * 60 * 60 * 24 * 10).toISOString(), materiaId: 'mat_cex', tempoEstudoMinutos: 120, questoes: 20, acertos: 14, erros: 6, tipo: 'Questões' }
];

const resumoTendencias = gerarResumoTendencias14Dias(mockMateriasOnda2, logs14d);
assert.strictEqual(resumoTendencias.semanaRecente.questoes, 20);
assert.strictEqual(resumoTendencias.semanaRecente.taxaAcerto, 90);
assert.strictEqual(resumoTendencias.semanaAnterior.questoes, 20);
assert.strictEqual(resumoTendencias.semanaAnterior.taxaAcerto, 70);
assert.strictEqual(resumoTendencias.deltaTaxaAcerto, 20, 'Evolução de 70% para 90% = +20%');

// Matéria AFO não estudada há mais de 10 dias deve estar na lista de alerta de inércia
assert.ok(resumoTendencias.materiasEmInercia.includes('AFO'), 'AFO deve ser listada em inércia');

// Teste do Parser Estruturado tolerante a tags e markdown
const textoDiagnosticoComTags = `
[DIAGNOSTICO_GERAL]
O aluno apresentou excelente consistência em Controle Externo (+20% de precisão), mas AFO está sem estudo há mais de 10 dias.
[ALERTA_FRAQUEZA]
Risco severo de esquecimento em AFO devido à inércia.
[RECOMENDACOES]
- Retomar AFO imediatamente com foco em LRF
- Fazer 30 questões de fixação
[PASSOS]
1. Revisar mapa mental de AFO
2. Executar simulado temático
`;

const parsed1 = parseDiagnosticoEstruturado(textoDiagnosticoComTags);
assert.ok(parsed1.geral.includes('excelente consistência'));
assert.ok(parsed1.alerta.includes('inércia'));
assert.ok(parsed1.recomendacoes.includes('Retomar AFO'));
assert.strictEqual(parsed1.passos.length, 2);
assert.strictEqual(parsed1.passos[0], 'Revisar mapa mental de AFO');

const textoDiagnosticoComMarkdown = `
## Diagnóstico Geral
Desempenho sólido na última semana, acumulando 4h de estudo e 90% de acerto.

## Alerta de Fraqueza
A matéria AFO precisa de atenção emergencial.

## Recomendações
* Resolver 50 questões da banca FGV
* Ler PDF da aula 01

## Próximos Passos
- [ ] Agendar revisão de 24h
- [x] Concluir ciclo atual
`;

const parsed2 = parseDiagnosticoEstruturado(textoDiagnosticoComMarkdown);
assert.ok(parsed2.geral.includes('Desempenho sólido'));
assert.ok(parsed2.alerta.includes('AFO'));
assert.ok(parsed2.recomendacoes.includes('Resolver 50 questões'));
assert.strictEqual(parsed2.passos.length, 2);
assert.strictEqual(parsed2.passos[0], 'Agendar revisão de 24h');
assert.strictEqual(parsed2.passos[1], 'Concluir ciclo atual');
console.log('✔ ACH-09 & ACH-10 aprovado: Tendências de 14 dias calculadas, prompt protegido contra alucinações e parser tolerante a múltiplas formatações.');

// ============================================================================
// 7. ACH-22: Cruzamento de Edital e Aplicação ao Plano
// ============================================================================
console.log('\n7. Testando ACH-22: Cruzamento de Edital e Preservação ao Aplicar Grade...');

const editalExtraidoMock = {
  materias_planejador: [
    {
      id: 'controle_externo',
      nome: 'Controle Externo',
      sigla: 'CEX',
      cor: '#C5A059',
      metaAcertos: 90,
      aulas: [
        { id: 'CEX_00', numero: 0, titulo: 'Aula 0 - Introdução ao TCU' },
        { id: 'CEX_01', numero: 1, titulo: 'Aula 1 - Jurisdição e Competência' }
      ]
    },
    {
      id: 'economia_setor_publico',
      nome: 'Economia do Setor Público',
      sigla: 'ECO',
      cor: '#3B82F6',
      metaAcertos: 85,
      aulas: [
        { id: 'ECO_00', numero: 0, titulo: 'Aula 0 - Falhas de Mercado' }
      ]
    }
  ],
  ciclo_estudo_sugerido: [
    { materiaId: 'controle_externo', tempoMinutos: 90, ordem: 1 },
    { materiaId: 'economia_setor_publico', tempoMinutos: 90, ordem: 2 }
  ],
  simulado_distribuicao: {
    banca: 'FGV',
    totalQuestoes: 100,
    distribuicao: {
      controle_externo: 60,
      economia_setor_publico: 40
    }
  }
};

const materiasAtualizadas = mesclarEditalComMaterias(mockMateriasOnda2, editalExtraidoMock.materias_planejador);

// Deve ter mesclado Controle Externo mantendo as estatísticas existentes da CEX_00
const cexMat = materiasAtualizadas.find(m => m.sigla === 'CEX');
assert.ok(cexMat, 'Deve conter Controle Externo');
assert.strictEqual(cexMat.id, 'mat_cex', 'ID pré-existente deve ser preservado');
const aulaCex0 = cexMat.aulas.find(a => a.numero === 0);
assert.ok(aulaCex0, 'Aula 0 de CEX deve ser preservada');
assert.strictEqual(aulaCex0.status, StatusAula.Concluido, 'Status de conclusão deve ser preservado');
assert.strictEqual(aulaCex0.horasEstudadas, 2.0, 'Horas estudadas devem ser preservadas');

// A nova aula de CEX do edital (CEX_01) deve ter sido adicionada com os nomes de campo corretos
const aulaCex1 = cexMat.aulas.find(a => a.numero === 1);
assert.ok(aulaCex1, 'Aula 1 de CEX deve ser adicionada do edital');
assert.strictEqual(aulaCex1.horasEstudadas, 0, 'Campo correto horasEstudadas deve ser 0');
assert.strictEqual(aulaCex1.questoesResolvidas, 0, 'Campo correto questoesResolvidas deve ser 0');
assert.strictEqual(aulaCex1.questoesAcertadas, 0, 'Campo correto questoesAcertadas deve ser 0');
assert.strictEqual(aulaCex1.questoesErradas, 0, 'Campo correto questoesErradas deve ser 0');

// Nova matéria do edital (ECO) deve ser criada
const ecoMat = materiasAtualizadas.find(m => m.sigla === 'ECO');
assert.ok(ecoMat, 'Economia do Setor Público deve ser adicionada');
assert.strictEqual(ecoMat.aulas.length, 1);
assert.strictEqual(ecoMat.aulas[0].horasEstudadas, 0);

// Matéria pré-existente (AFO) NÃO mencionada no edital deve ser estritamente PRESERVADA
const afoMat = materiasAtualizadas.find(m => m.sigla === 'AFO');
assert.ok(afoMat, 'AFO não mencionada no edital NÃO pode ser excluída');
assert.strictEqual(afoMat.id, 'mat_afo');

console.log('✔ ACH-22 aprovado: Cruzamento de edital reconhece disciplinas equivalentes preservando histórico de estudo e disciplinas pré-existentes.');

console.log('\n============================================================');
console.log('🎉 TODAS AS VERIFICAÇÕES DA ONDA 2 FORAM CONCLUÍDAS COM SUCESSO!');
console.log('============================================================\n');
