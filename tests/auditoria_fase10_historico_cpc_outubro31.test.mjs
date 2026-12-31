import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MATERIAS_PADRAO, ajustarEMesclarMaterias } from '../src/data.ts';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';
import { 
  mergeHistoricoLogs, 
  reconciliarAulasComHistoricoAtivo, 
  resolveCanonicalMateriaId, 
  extractCleanLogId 
} from '../src/utils/historicoMerger.ts';

const rootDir = process.cwd();

test('Fase 10 - Validação 1: Benchmark Obrigatório das 3 Sessões de Controle (2,75h, 33 Q, 28 A, 5 E, 84,8%)', () => {
  const materias = JSON.parse(JSON.stringify(MATERIAS_PADRAO));
  const historicoBenchmark = [
    {
      id: 'bench_1',
      data: '2026-10-15T09:00:00Z',
      materiaId: 'dir_constitucional',
      aulaId: 'CON_00',
      duracaoMinutos: 45,
      questoesResolvidas: 10,
      questoesAcertadas: 8,
      questoesErradas: 2,
      tipo: 'Teoria (PDF)'
    },
    {
      id: 'bench_2',
      data: '2026-10-15T11:00:00Z',
      materiaId: 'dir_constitucional',
      aulaId: 'CON_01',
      duracaoMinutos: 60,
      questoesResolvidas: 15,
      questoesAcertadas: 12,
      questoesErradas: 3,
      tipo: 'Questões'
    },
    {
      id: 'bench_3',
      data: '2026-10-15T15:00:00Z',
      materiaId: 'auditoria_gov',
      aulaId: 'AUD_01',
      duracaoMinutos: 60,
      questoesResolvidas: 8,
      questoesAcertadas: 8,
      questoesErradas: 0,
      tipo: 'Teoria (PDF)'
    }
  ];

  const metricas = calcularMetricasConsolidadas(materias, historicoBenchmark, { hojeReferenciaStr: '2026-10-15' });

  // Invariantes Matemáticos Estritos
  assert.equal(metricas.geral.totalHoras, 2.75, 'Total de horas deve ser exatamente 2.75h (165 min / 60)');
  assert.equal(metricas.geral.totalQuestoes, 33, 'Total de questões deve ser exatamente 33');
  assert.equal(metricas.geral.totalAcertos, 28, 'Total de acertos deve ser exatamente 28');
  assert.equal(metricas.geral.totalErros, 5, 'Total de erros deve ser exatamente 5');
  assert.equal(metricas.geral.totalAcertos + metricas.geral.totalErros, metricas.geral.totalQuestoes, 'totalQuestoes === totalAcertos + totalErros');
  assert.equal(metricas.geral.taxaAcertoGeral, 85, 'Taxa de acerto arredondada deve ser 85% (84.85%)');

  // Métricas por Matéria
  const con = metricas.porMateria.find(m => m.id === 'dir_constitucional');
  assert.ok(con, 'Deve encontrar Direito Constitucional');
  assert.equal(con.horas, 1.75, 'Constitucional deve ter 1.75h (105 min)');
  assert.equal(con.questoes, 25, 'Constitucional deve ter 25 questões (10 + 15)');
  assert.equal(con.acertos, 20, 'Constitucional deve ter 20 acertos (8 + 12)');
  assert.equal(con.erros, 5, 'Constitucional deve ter 5 erros (2 + 3)');
  assert.equal(con.taxaAcerto, 80, 'Constitucional deve ter 80% de acerto');

  const aud = metricas.porMateria.find(m => m.id === 'auditoria_gov');
  assert.ok(aud, 'Deve encontrar Auditoria');
  assert.equal(aud.horas, 1.0, 'Auditoria deve ter 1.0h');
  assert.equal(aud.questoes, 8, 'Auditoria deve ter 8 questões');
  assert.equal(aud.acertos, 8, 'Auditoria deve ter 8 acertos');
  assert.equal(aud.erros, 0, 'Auditoria deve ter 0 erros');
  assert.equal(aud.taxaAcerto, 100, 'Auditoria deve ter 100% de acerto');
});

test('Fase 10 - Validação 2: Simulação Completa de 31 Dias de Outubro/2026 (527 sessões, 17 mat/dia, 558,00h ou 557,48h UI, 26.350 Q, 72,0% acerto)', () => {
  const materias = JSON.parse(JSON.stringify(MATERIAS_PADRAO));
  assert.equal(materias.length, 17, 'Devem existir 17 disciplinas ativas no edital');

  // Grade diária da Repartição Matemática do Tempo (126h/semana = 18h/dia)
  const gradeDiariaMinutos = {
    'controle_externo': 90,
    'afo_dir_financeiro': 90,
    'auditoria_gov': 90,
    'dir_constitucional': 77,
    'dir_administrativo': 77,
    'contabilidade_publica': 77,
    'contabilidade_geral': 77,
    'analise_dados_ti': 64,
    'economia_setor_p': 39,
    'portugues_redacao': 90,
    'lingua_inglesa': 39,
    'raciocinio_logico': 51,
    'estatistica': 51,
    'direito_civil': 39,
    'direito_processual_civil': 39,
    'direito_penal': 39,
    'administracao_publica': 51
  };

  // Variação estrita entre 70% e 75% de acertos para 50 questões: 35 (70%), 36 (72%), 37 (74%)
  const acertosPorMateria = {
    'controle_externo': 36, // 72%
    'afo_dir_financeiro': 37, // 74%
    'auditoria_gov': 35, // 70%
    'dir_constitucional': 36, // 72%
    'dir_administrativo': 37, // 74%
    'contabilidade_publica': 35, // 70%
    'contabilidade_geral': 36, // 72%
    'analise_dados_ti': 37, // 74%
    'economia_setor_p': 35, // 70%
    'portugues_redacao': 36, // 72%
    'lingua_inglesa': 37, // 74%
    'raciocinio_logico': 35, // 70%
    'estatistica': 36, // 72%
    'direito_civil': 37, // 74%
    'direito_processual_civil': 35, // 70%
    'direito_penal': 36, // 72%
    'administracao_publica': 37  // 74%
  };

  const historicoOutubro = [];
  const diasOutubro = 31;

  for (let dia = 1; dia <= diasOutubro; dia++) {
    const diaStr = dia.toString().padStart(2, '0');
    const dataIso = `2026-10-${diaStr}T12:00:00Z`;

    for (const mat of materias) {
      const duracaoMin = gradeDiariaMinutos[mat.id] || 90;
      const acertos = acertosPorMateria[mat.id] || 36;
      const totalQ = 50;
      const erros = totalQ - acertos;
      const taxa = acertos / totalQ;
      assert.ok(taxa >= 0.70 && taxa <= 0.75, `Taxa de acertos deve estar entre 70% e 75% (foi ${taxa})`);

      historicoOutubro.push({
        id: `log_out26_d${diaStr}_${mat.sigla}`,
        data: dataIso,
        materiaId: mat.id,
        aulaId: `${mat.sigla}_01`,
        duracaoMinutos: duracaoMin,
        questoesResolvidas: totalQ,
        questoesAcertadas: acertos,
        questoesErradas: erros,
        tipo: 'Questões',
        comentarios: `Sessão diária Outubro dia ${diaStr} de ${mat.nome}`
      });
    }
  }

  // 1. Total de sessões
  assert.equal(historicoOutubro.length, 527, 'Devem ser exatamente 527 sessões registradas em Outubro (31 x 17)');

  // 2. Cálculo das Métricas Consolidadas
  const metricas = calcularMetricasConsolidadas(materias, historicoOutubro, { hojeReferenciaStr: '2026-10-31' });

  // Invariante de questões
  assert.equal(metricas.geral.totalQuestoes, 26350, 'Total de questões deve ser 26.350 (527 x 50)');
  assert.equal(metricas.geral.totalAcertos, 19003, 'Total de acertos deve ser 19.003 (613 por dia x 31)');
  assert.equal(metricas.geral.totalErros, 7347, 'Total de erros deve ser 7.347');
  assert.equal(metricas.geral.totalQuestoes, metricas.geral.totalAcertos + metricas.geral.totalErros, 'Invariante de paridade global');
  assert.equal(metricas.geral.taxaAcertoGeral, 72, 'Taxa geral deve ser 72%');

  // Invariante de carga horária (1.079 min/dia = 33.449 min = 557.48h líquidas acumuladas)
  assert.ok(metricas.geral.totalHoras >= 557.4 && metricas.geral.totalHoras <= 558.1, 'Carga horária acumulada compatível com a simulação de 31 dias');

  // Cada matéria individual deve ter 1.550 questões (31 x 50)
  for (const m of metricas.porMateria) {
    assert.equal(m.questoes, 1550, `Matéria ${m.sigla} deve ter 1.550 questões em 31 dias`);
    assert.equal(m.questoes, m.acertos + m.erros, `Invariante de paridade na matéria ${m.sigla}`);
    assert.ok(m.taxaAcerto >= 70 && m.taxaAcerto <= 75, `Taxa da matéria ${m.sigla} deve estar entre 70% e 75%`);
  }

  // Verificar Direito Processual Civil especificamente antes da purga
  const cpc = metricas.porMateria.find(m => m.id === 'direito_processual_civil');
  assert.ok(cpc, 'CPC deve existir');
  assert.equal(cpc.questoes, 1550);
  assert.equal(cpc.acertos, 1085); // 35 * 31
  assert.equal(cpc.erros, 465); // 15 * 31
  assert.equal(cpc.taxaAcerto, 70);
});

test('Fase 10 - Validação 3: Erradicação Total da Ressurreição de Dados de Direito Processual Civil (CPC) Desktop e Mobile', () => {
  const materiasOriginais = JSON.parse(JSON.stringify(MATERIAS_PADRAO));
  const uid = 'f4221257-2f1b-471c-a5b2-73b629afc0e7';

  // Injetar 5 logs zumbis de Direito Processual Civil com formatos variados (IDs limpos, prefixados, e aliases)
  const logsFalsosCpc = [
    { id: 'log_cpc_falso_1', data: '2026-10-05T10:00:00Z', materiaId: 'direito_processual_civil', aulaId: 'CPC_01', duracaoMinutos: 90, questoesResolvidas: 50, questoesAcertadas: 35, questoesErradas: 15, tipo: 'Questões' },
    { id: `${uid}_log_cpc_falso_2`, data: '2026-10-06T10:00:00Z', materiaId: 'cpc', aulaId: 'CPC_01', duracaoMinutos: 90, questoesResolvidas: 50, questoesAcertadas: 35, questoesErradas: 15, tipo: 'Questões' },
    { id: 'log_cpc_falso_3', data: '2026-10-07T10:00:00Z', materiaId: 'dir_proc_civil', aulaId: 'CPC_02', duracaoMinutos: 60, questoesResolvidas: 30, questoesAcertadas: 22, questoesErradas: 8, tipo: 'Teoria (PDF)' }
  ];

  // Simular contadores órfãos gravados na aula de CPC
  const materiasComContadorOrfao = JSON.parse(JSON.stringify(materiasOriginais));
  const cpcMat = materiasComContadorOrfao.find(m => m.id === 'direito_processual_civil');
  assert.ok(cpcMat, 'Deve encontrar CPC');
  cpcMat.aulas[0].horasEstudadas = 3.0;
  cpcMat.aulas[0].questoesResolvidas = 100;
  cpcMat.aulas[0].questoesAcertadas = 70;
  cpcMat.aulas[0].questoesErradas = 30;
  cpcMat.aulas[0].status = 'Concluído';

  // 1. Simulação do usuário excluindo todos os logs de CPC (Desktop/Mobile)
  const deletedLogIds = new Set(['log_cpc_falso_1', 'log_cpc_falso_2', 'log_cpc_falso_3']);
  
  // 2. Simulação de snapshot remoto vindo da nuvem (Supabase / outro dispositivo) tentando ressuscitar os logs
  const snapshotRemotoComZumbis = [...logsFalsosCpc];
  const logsLocais = [];

  // 3. Execução do mergeHistoricoLogs com o conjunto de tombstones
  const historicoMerged = mergeHistoricoLogs(logsLocais, snapshotRemotoComZumbis, uid, deletedLogIds);

  // Deve filtrar 100% dos logs de CPC, inclusive os prefixados com userId
  assert.equal(historicoMerged.length, 0, 'Nenhum log de CPC deve sobreviver ao mergeHistoricoLogs quando há tombstones');

  // 4. Reconciliação das Aulas após a purga do histórico
  const materiasReconciliadas = reconciliarAulasComHistoricoAtivo(materiasComContadorOrfao, historicoMerged, ['direito_processual_civil']);
  const cpcReconciliado = materiasReconciliadas.find(m => m.id === 'direito_processual_civil');
  assert.ok(cpcReconciliado, 'CPC deve existir');

  // Todas as aulas de CPC devem estar zeradas (sem contadores órfãos fantasmas)
  assert.equal(cpcReconciliado.aulas[0].horasEstudadas, 0, 'Horas estudadas da aula de CPC devem ser 0 após purga');
  assert.equal(cpcReconciliado.aulas[0].questoesResolvidas, 0, 'Questões resolvidas da aula de CPC devem ser 0');
  assert.equal(cpcReconciliado.aulas[0].questoesAcertadas, 0, 'Questões acertadas da aula de CPC devem ser 0');
  assert.equal(cpcReconciliado.aulas[0].questoesErradas, 0, 'Questões erradas da aula de CPC devem ser 0');
  assert.equal(cpcReconciliado.aulas[0].status, 'Não Iniciado', 'Status da aula de CPC deve ser Não Iniciado');

  // 5. Verificação de que calcularMetricasConsolidadas reporta CPC zerado em todas as abas
  const metricasAposPurga = calcularMetricasConsolidadas(materiasReconciliadas, historicoMerged, { hojeReferenciaStr: '2026-10-31' });
  const cpcMetrica = metricasAposPurga.porMateria.find(m => m.id === 'direito_processual_civil');
  assert.ok(cpcMetrica, 'Métrica de CPC deve existir');
  assert.equal(cpcMetrica.horas, 0, 'Horas de CPC devem ser 0.0h');
  assert.equal(cpcMetrica.questoes, 0, 'Questões de CPC devem ser 0');
  assert.equal(cpcMetrica.acertos, 0, 'Acertos de CPC devem ser 0');
  assert.equal(cpcMetrica.erros, 0, 'Erros de CPC devem ser 0');
  assert.equal(cpcMetrica.taxaAcerto, 0, 'Taxa de acerto de CPC deve ser 0%');
  assert.equal(cpcMetrica.aulasConcluidas, 0, 'Aulas concluídas de CPC devem ser 0');
});

test('Fase 10 - Validação 4: Conformidade Arquitetural do Hub SSE, Tombstones Globais e UI Histórico Mobile', () => {
  // 1. Verificar server.ts
  const serverCode = fs.readFileSync(path.join(rootDir, 'server.ts'), 'utf8');
  assert.ok(serverCode.includes('deletedLogIds: deletedArr'), 'server.ts deve incluir deletedLogIds no authoritativePacket do Hub SSE');
  assert.ok(serverCode.includes('incomingTombstones'), 'server.ts deve registrar tombstones vindos de configuracoes.deleted_log_ids');
  assert.ok(/v[1-9][0-9]-202611/.test(serverCode), 'server.ts deve reportar versão v10-202611 ou superior');

  // 2. Verificar src/App.tsx
  const appCode = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
  assert.ok(appCode.includes('deleted_log_ids: Array.from(deletedLogIdsRef.current)'), 'App.tsx deve persistir deleted_log_ids no snapshot de configurações da nuvem');
  assert.ok(appCode.includes('absorverTombstonesRemotos'), 'App.tsx deve ter a rotina de absorção remota de tombstones');
  assert.ok(appCode.includes("from('historico_logs')") && appCode.includes(".delete()"), 'App.tsx deve executar DELETE físico na tabela historico_logs');
  assert.ok(appCode.includes('handleLimparHistoricoMateria'), 'App.tsx deve prover função dedicada para purgar disciplina');

  // 3. Verificar src/components/DashboardStats.tsx
  const statsCode = fs.readFileSync(path.join(rootDir, 'src/components/DashboardStats.tsx'), 'utf8');
  assert.ok(statsCode.includes('buscaLog') && statsCode.includes('setBuscaLog'), 'DashboardStats deve possuir campo de busca rápida no Histórico');
  assert.ok(statsCode.includes('Zerar Matéria') || statsCode.includes('Zerar Histórico da Disciplina'), 'DashboardStats deve conter botão para zerar histórico de disciplina');
  assert.ok(statsCode.includes('md:hidden') && statsCode.includes('hidden md:block'), 'DashboardStats deve renderizar Cards Mobile (<768px) e Tabela Desktop separadamente');
});
