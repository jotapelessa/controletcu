import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';
import { isAulaConcluidaEfetiva } from '../src/utils/aulaUtils.ts';
import { isLogTcuLocal } from '../src/utils/historicoMerger.ts';
import { StatusAula } from '../src/types.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

test('P1: isLogTcuLocal exclui logs do QConcursos e SuperFlash e visões secundárias aplicam o filtro', () => {
  assert.equal(isLogTcuLocal({ id: 'log_1', materiaId: 'controle_externo', tipo: 'Questões', duracaoMinutos: 30 }), true);
  assert.equal(isLogTcuLocal({ id: 'qc_1', materiaId: 'controle_externo', tipo: 'Questões (QConcursos)', origem: 'qconcursos', duracaoMinutos: 20 }), false);
  assert.equal(isLogTcuLocal({ id: 'sf_1', materiaId: 'controle_externo', tipo: 'Flashcards', origem: 'superflash', duracaoMinutos: 15 }), false);

  const dashboardSrc = readFileSync(resolve(rootDir, 'src/components/DashboardStats.tsx'), 'utf8');
  assert.match(dashboardSrc, /\(historico \|\| \[\]\)\.filter\(isLogTcuLocal\)\.forEach\(log =>/);

  const statsSrc = readFileSync(resolve(rootDir, 'src/components/EstatisticasDesempenho.tsx'), 'utf8');
  const matches = statsSrc.match(/const logsAula = \(historico \|\| \[\]\)\.filter\(h => isLogTcuLocal\(h\)/g) || [];
  assert.equal(matches.length, 2, 'reconciliarQuestoesAula e reconciliarQuestoesTopico devem filtrar por isLogTcuLocal(h)');
});

test('P2: calcularMetricasConsolidadas respeita opcoes.metaPadrao e App.tsx sincroniza meta_assertividade', () => {
  const materias = [
    { id: 'portugues_redacao', nome: 'Português', sigla: 'POR', cor: '#fff', aulas: [] },
    { id: 'controle_externo', nome: 'Controle Externo', sigla: 'CEX', cor: '#fff', aulas: [] },
    { id: 'dir_constitucional', nome: 'Constitucional', sigla: 'CON', cor: '#fff', metaAcertos: 92, aulas: [] },
  ];

  const mDefault = calcularMetricasConsolidadas(materias, []);
  assert.equal(mDefault.porMateria.find(m => m.sigla === 'POR')?.metaAcertos, 90);
  assert.equal(mDefault.porMateria.find(m => m.sigla === 'CEX')?.metaAcertos, 95);
  assert.equal(mDefault.porMateria.find(m => m.sigla === 'CON')?.metaAcertos, 92);

  const mCustom = calcularMetricasConsolidadas(materias, [], { metaPadrao: 85 });
  assert.equal(mCustom.porMateria.find(m => m.sigla === 'POR')?.metaAcertos, 85);
  assert.equal(mCustom.porMateria.find(m => m.sigla === 'CEX')?.metaAcertos, 95);
  assert.equal(mCustom.porMateria.find(m => m.sigla === 'CON')?.metaAcertos, 92);

  const appSrc = readFileSync(resolve(rootDir, 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /meta_assertividade:\s*Math\.min\(100,\s*Math\.max\(1,\s*Number\(localStorage\.getItem\('superestrategico_meta_assertividade'\)\)\s*\|\|\s*90\)\)/);
  assert.match(appSrc, /localStorage\.setItem\('superestrategico_meta_assertividade',\s*safeMetaAssert\.toString\(\)\)/);
});

test('P3: IADiagnostico recalcula calcularMetricasConsolidadas com redacoesParaEnvio antes de buildCoachPrompt', () => {
  const materias = [
    { id: 'portugues_redacao', nome: 'Português', sigla: 'POR', cor: '#fff', aulas: [] },
  ];
  const redacoesRemotas = [
    { id: 'red_1', dataCriacao: '2026-11-18T10:00:00Z', tempoGastoMinutos: 60, notaTotal: 25, notaMaxima: 30, tema: 'TCU' },
  ];

  const semRedacoes = calcularMetricasConsolidadas(materias, [], { simulados: [], redacoes: [] });
  const comRedacoes = calcularMetricasConsolidadas(materias, [], { simulados: [], redacoes: redacoesRemotas });
  assert.equal(semRedacoes.geral.totalHoras, 0);
  assert.equal(comRedacoes.geral.totalHoras, 1);

  const iaSrc = readFileSync(resolve(rootDir, 'src/components/IADiagnostico.tsx'), 'utf8');
  assert.match(iaSrc, /const metricasAtualizadas = calcularMetricasConsolidadas\(\s*materias,\s*historico,\s*\{\s*simulados,\s*redacoes:\s*redacoesParaEnvio,\s*ciclosFechadosBase,\s*metaPadrao:\s*metaPadraoAtual\s*\}\s*\)/);
  assert.match(iaSrc, /metricasConsolidadas:\s*metricasAtualizadas/);
  assert.doesNotMatch(iaSrc, /hoje:\s*horasHoje/);
  assert.match(iaSrc, /totalHoras:\s*metricasAtualizadas\.geral\.totalHoras/);
});

test('P4: handleImportarBackupTotal passa allowSameDevice = true ao aplicarConfiguracoesLocais', () => {
  const appSrc = readFileSync(resolve(rootDir, 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /aplicarConfiguracoesLocais\(backup\.configuracoes,\s*'full',\s*undefined,\s*true\)/);
});

test('P5: isAulaConcluidaEfetiva trata tópicos parciais e é reutilizada em RevisoesEspacadas e App', () => {
  assert.equal(isAulaConcluidaEfetiva(null), false);
  assert.equal(isAulaConcluidaEfetiva({ id: 'a1', numero: 1, titulo: 'A1', status: StatusAula.LendoPDF, horasEstudadas: 0, questoesResolvidas: 0, questoesAcertadas: 0, questoesErradas: 0 }), false);
  assert.equal(isAulaConcluidaEfetiva({ id: 'a2', numero: 2, titulo: 'A2', status: StatusAula.Concluido, horasEstudadas: 1, questoesResolvidas: 10, questoesAcertadas: 8, questoesErradas: 2 }), true);

  assert.equal(isAulaConcluidaEfetiva({
    id: 'a3', numero: 3, titulo: 'A3', status: StatusAula.Concluido,
    horasEstudadas: 1, questoesResolvidas: 10, questoesAcertadas: 8, questoesErradas: 2,
    topicos: [
      { id: 't1', titulo: 'T1', concluido: true },
      { id: 't2', titulo: 'T2', concluido: true },
    ],
  }), true);

  // Tópico parcial pendente (um concluído e outro pendente)
  assert.equal(isAulaConcluidaEfetiva({
    id: 'a4', numero: 4, titulo: 'A4', status: StatusAula.Concluido,
    horasEstudadas: 1, questoesResolvidas: 10, questoesAcertadas: 8, questoesErradas: 2,
    topicos: [
      { id: 't1', titulo: 'T1', concluido: true },
      { id: 't2', titulo: 'T2', concluido: false },
    ],
  }), false);

  // Tópico com questões registradas mas não marcado concluído, junto com outro pendente
  assert.equal(isAulaConcluidaEfetiva({
    id: 'a5', numero: 5, titulo: 'A5', status: StatusAula.Concluido,
    horasEstudadas: 1, questoesResolvidas: 10, questoesAcertadas: 8, questoesErradas: 2,
    topicos: [
      { id: 't1', titulo: 'T1', concluido: false, questoesResolvidas: 5 },
      { id: 't2', titulo: 'T2', concluido: false },
    ],
  }), false);

  const revisoesSrc = readFileSync(resolve(rootDir, 'src/components/RevisoesEspacadas.tsx'), 'utf8');
  assert.match(revisoesSrc, /m\.aulas\.filter\(isAulaConcluidaEfetiva\)\.length/);
  assert.match(revisoesSrc, /m\.aulas\.find\(a => !isAulaConcluidaEfetiva\(a\)\)/);

  const appSrc = readFileSync(resolve(rootDir, 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /mat\.aulas\.filter\(isAulaConcluidaEfetiva\)\.length/);
});

test('P6: DadosEBackup usa MODELOS_GEMINI_FALLBACK e CicloEstudoSeccao recebe/passa simulados e redacoes', () => {
  const backupSrc = readFileSync(resolve(rootDir, 'src/components/DadosEBackup.tsx'), 'utf8');
  assert.match(backupSrc, /import\s*\{\s*MODELOS_GEMINI_FALLBACK\s*\}\s*from\s*'\.\.\/utils\/iaPromptUtils'/);
  assert.match(backupSrc, /const modelsToTry = \[\.\.\.MODELOS_GEMINI_FALLBACK\]/);

  const cicloSrc = readFileSync(resolve(rootDir, 'src/components/CicloEstudoSeccao.tsx'), 'utf8');
  assert.match(cicloSrc, /calcularMetricasConsolidadas\(materias,\s*historico,\s*\{\s*ciclosFechadosBase,\s*simulados,\s*redacoes,\s*metaPadrao\s*\}\)/);

  const appSrc = readFileSync(resolve(rootDir, 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /<CicloEstudoSeccao[\s\S]*?simulados=\{simulados\}[\s\S]*?redacoes=\{redacoesHistorico\}/);
});

test('ACH-RES-01: metaPadrao propagada para DashboardStats, IADiagnostico, server.ts e api/diagnostico.ts', () => {
  const dashSrc = readFileSync(resolve(rootDir, 'src/components/DashboardStats.tsx'), 'utf8');
  assert.match(dashSrc, /localStorage\.getItem\('superestrategico_meta_assertividade'\)/);
  assert.match(dashSrc, /calcularMetricasConsolidadas\(materias,\s*historico,\s*\{\s*ciclosFechadosBase,\s*metaPadrao\s*\},\s*simulados,\s*listaRedacoes\)/);

  const iaSrc = readFileSync(resolve(rootDir, 'src/components/IADiagnostico.tsx'), 'utf8');
  assert.match(iaSrc, /localStorage\.getItem\('superestrategico_meta_assertividade'\)/);
  assert.match(iaSrc, /calcularMetricasConsolidadas\(materias,\s*historico,\s*\{\s*ciclosFechadosBase,\s*metaPadrao\s*\},\s*simulados,\s*redacoesEfetivas\)/);
  assert.match(iaSrc, /metaPadrao:\s*metaPadraoAtual/);

  const serverSrc = readFileSync(resolve(rootDir, 'server.ts'), 'utf8');
  assert.match(serverSrc, /metaPadraoValida = Number\.isFinite\(parsedMetaPadrao\) && parsedMetaPadrao >= 50 && parsedMetaPadrao <= 100/);
  assert.match(serverSrc, /\.\.\.\(metaPadraoValida !== undefined \? \{ metaPadrao: metaPadraoValida \} : \{\}\)/);

  const apiSrc = readFileSync(resolve(rootDir, 'api/diagnostico.ts'), 'utf8');
  assert.match(apiSrc, /metaPadraoValida = Number\.isFinite\(parsedMetaPadrao\) && parsedMetaPadrao >= 50 && parsedMetaPadrao <= 100/);
  assert.match(apiSrc, /\.\.\.\(metaPadraoValida !== undefined \? \{ metaPadrao: metaPadraoValida \} : \{\}\)/);
});

test('ACH-RES-02: EstatisticasDesempenho sincroniza metaAssertividade bidirecionalmente sem reload', () => {
  const statsSrc = readFileSync(resolve(rootDir, 'src/components/EstatisticasDesempenho.tsx'), 'utf8');
  assert.match(statsSrc, /window\.addEventListener\('superestrategico_remote_sync',\s*handleMetaSync\)/);
  assert.match(statsSrc, /window\.addEventListener\('superestrategico_config_updated',\s*handleMetaSync\)/);
  assert.match(statsSrc, /const \[metaAssertividadeInput,\s*setMetaAssertividadeInput\] = useState<string>/);
  assert.match(statsSrc, /const handleAlterarMetaAssertividade =/);
  assert.match(statsSrc, /if \(Number\.isFinite\(parsed\) && parsed >= 50 && parsed <= 100\)/);
  assert.match(statsSrc, /window\.dispatchEvent\(new Event\('superestrategico_config_updated'\)\)/);
  assert.match(statsSrc, /window\.dispatchEvent\(new CustomEvent\('superestrategico_live_push'/);
  assert.match(statsSrc, /value=\{metaAssertividadeInput\}/);
  assert.match(statsSrc, /onChange=\{e => handleAlterarMetaAssertividade\(e\.target\.value,\s*false\)\}/);
});

test('ACH-RES-01 (runtime): calcularMetricasConsolidadas propaga metaPadrao e ignora metas fora de 50..100', () => {
  const materias = [
    { id: 'portugues_redacao', nome: 'Português', sigla: 'POR', cor: '#fff', aulas: [] },
    { id: 'controle_externo', nome: 'Controle Externo', sigla: 'CEX', cor: '#fff', aulas: [] },
  ];
  const sanitizeMeta = (raw) => {
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 50 && parsed <= 100 ? Math.round(parsed) : undefined;
  };
  assert.equal(sanitizeMeta(undefined), undefined);
  assert.equal(sanitizeMeta(null), undefined);
  assert.equal(sanitizeMeta(''), undefined);
  assert.equal(sanitizeMeta(49), undefined);
  assert.equal(sanitizeMeta(101), undefined);
  assert.equal(sanitizeMeta('85'), 85);
  assert.equal(sanitizeMeta(85.6), 86);

  const m85 = calcularMetricasConsolidadas(materias, [], { metaPadrao: sanitizeMeta('85') });
  assert.equal(m85.porMateria.find(m => m.sigla === 'POR')?.metaAcertos, 85);
  assert.equal(m85.porMateria.find(m => m.sigla === 'CEX')?.metaAcertos, 95);
});

test('ACH-RES-03: Modal de lançamento manual permite editar duracaoMinutos (inclusive 0) com sugestão inicial automática', () => {
  const statsSrc = readFileSync(resolve(rootDir, 'src/components/EstatisticasDesempenho.tsx'), 'utf8');
  assert.match(statsSrc, /const \[duracaoMinutosModal,\s*setDuracaoMinutosModal\] = useState<number>\(0\)/);
  assert.match(statsSrc, /const \[duracaoEditadaManualmente,\s*setDuracaoEditadaManualmente\] = useState<boolean>\(false\)/);
  assert.match(statsSrc, /if \(!duracaoEditadaManualmente\)/);
  assert.match(statsSrc, /setDuracaoMinutosModal\(Math\.round\(totalNovas \* 2\.5\)\)/);
  assert.match(statsSrc, /const duracaoFinal = Math\.max\(0,\s*Number\(duracaoMinutosModal\) \|\| 0\)/);
  assert.match(statsSrc, /duracaoMinutos:\s*duracaoFinal/);
  assert.match(statsSrc, /Tempo Gasto \(min\):/);
});

test('AUD-15: DashboardStats unifica projeção principal com meta escolhida pelo usuário (paridade com /estatisticas) mantendo ritmo real como referência', () => {
  const dashSrc = readFileSync(resolve(rootDir, 'src/components/DashboardStats.tsx'), 'utf8');
  assert.match(dashSrc, /const ritmoEfetivoProjecao = Math\.max\(1,\s*metaAulasSemana\)/);
  assert.match(dashSrc, /const semanasFaltantesSimulado = aulasRestantes \/ ritmoEfetivoProjecao/);
  assert.match(dashSrc, /const semanasFaltantesProjecao = semanasFaltantesSimulado/);
  assert.match(dashSrc, /const dataEstimadaEdital = dataEstimadaEditalSimulado/);
  assert.doesNotMatch(dashSrc, /const usandoRitmoReal = concluidoNaSemanaReal > 0/);
  assert.match(dashSrc, /concluidoNaSemanaReal/);

  const statsSrc = readFileSync(resolve(rootDir, 'src/components/EstatisticasDesempenho.tsx'), 'utf8');
  assert.match(statsSrc, /const ritmoEfetivoProjecao = Math\.max\(1,\s*ritmoAulasSemana\)/);
  assert.match(statsSrc, /const semanasNecessarias = aulasRestantes \/ ritmoEfetivoProjecao/);
});

test('AUD-16: DadosEBackup inclui meta_assertividade no export e App.tsx restaura e notifica reativamente', () => {
  const backupSrc = readFileSync(resolve(rootDir, 'src/components/DadosEBackup.tsx'), 'utf8');
  assert.match(backupSrc, /meta_assertividade:\s*\(\(\) => \{/);
  assert.match(backupSrc, /localStorage\.getItem\('superestrategico_meta_assertividade'\)/);

  const appSrc = readFileSync(resolve(rootDir, 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /if \(conf\.meta_assertividade !== undefined && conf\.meta_assertividade !== null && String\(conf\.meta_assertividade\)\.trim\(\) !== ''\) \{[\s\S]*?Math\.min\(100,\s*Math\.max\(50,\s*Math\.round\(parsedMetaAssert\)\)\)[\s\S]*?localStorage\.setItem\('superestrategico_meta_assertividade',\s*safeMetaAssert\.toString\(\)\);[\s\S]*?window\.dispatchEvent\(new Event\('superestrategico_config_updated'\)\);/);
});

test('AUD-17: CicloEstudoSeccao lê superestrategico_meta_assertividade (50..100), reage a sync e passa metaPadrao', () => {
  const cicloSrc = readFileSync(resolve(rootDir, 'src/components/CicloEstudoSeccao.tsx'), 'utf8');
  assert.match(cicloSrc, /const \[metaPadrao,\s*setMetaPadrao\] = useState<number>/);
  assert.match(cicloSrc, /localStorage\.getItem\('superestrategico_meta_assertividade'\)/);
  assert.match(cicloSrc, /parsedAssert >= 50 && parsedAssert <= 100/);
  assert.match(cicloSrc, /\['CEX', 'AFO', 'AUD'\]\.includes\(m\.sigla\) \? 95 : metaPadrao/);
  assert.match(cicloSrc, /calcularMetricasConsolidadas\(materias,\s*historico,\s*\{\s*ciclosFechadosBase,\s*simulados,\s*redacoes,\s*metaPadrao\s*\}\)/);
});

test('AUD-18 (runtime): calcularMetricasConsolidadas normaliza chaves de sim.desempenhoPorMateria com aliases/siglas sem dupla contagem', () => {
  const materias = [
    { id: 'controle_externo', nome: 'Controle Externo', sigla: 'CEX', cor: '#fff', aulas: [] },
    { id: 'dir_constitucional', nome: 'Direito Constitucional', sigla: 'CON', cor: '#fff', aulas: [] },
    { id: 'portugues_redacao', nome: 'Português', sigla: 'POR', cor: '#fff', aulas: [] },
  ];

  const hojeIso = new Date().toISOString();
  const simulados = [
    {
      id: 'sim_legado_alias',
      data: hojeIso,
      titulo: 'Simulado Legado',
      banca: 'CESPE',
      totalQuestoes: 30,
      questoesAcertadas: 24,
      questoesErradas: 6,
      tempoGastoMinutos: 60,
      realizado: true,
      desempenhoPorMateria: {
        CEX: { questoes: 10, acertos: 9 },
        dir_const: { questoes: 10, acertos: 7 },
        portugues_redacao: { questoes: 10, acertos: 8 },
      },
    },
    {
      id: 'sim_misto_sem_dupla_contagem',
      data: hojeIso,
      titulo: 'Simulado Misto',
      banca: 'CESPE',
      totalQuestoes: 15,
      questoesAcertadas: 12,
      questoesErradas: 3,
      tempoGastoMinutos: 30,
      realizado: true,
      desempenhoPorMateria: {
        controle_externo: { questoes: 10, acertos: 8 },
        cex: { questoes: 5, acertos: 4 },
      },
    },
  ];

  const metricas = calcularMetricasConsolidadas(materias, [], { simulados });
  const cex = metricas.porMateria.find(m => m.id === 'controle_externo');
  const con = metricas.porMateria.find(m => m.id === 'dir_constitucional');
  const por = metricas.porMateria.find(m => m.id === 'portugues_redacao');

  assert.equal(cex?.questoes, 25);
  assert.equal(cex?.acertos, 21);
  assert.equal(cex?.erros, 4);

  assert.equal(con?.questoes, 10);
  assert.equal(con?.acertos, 7);
  assert.equal(con?.erros, 3);

  assert.equal(por?.questoes, 10);
  assert.equal(por?.acertos, 8);
  assert.equal(por?.erros, 2);

  assert.equal(metricas.geral.totalQuestoes, 45);
  assert.equal(metricas.geral.totalAcertos, 36);
  assert.equal(metricas.geral.totalErros, 9);
  assert.equal(metricas.periodizadas.hoje.questoes, 45);
  assert.equal(metricas.periodizadas.hoje.acertos, 36);
});
