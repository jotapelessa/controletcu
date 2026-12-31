import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { casarMateriaLog, isLogTcuLocal } from '../src/utils/historicoMerger';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas';
import { PRECOS_GEMINI_POR_MILHAO, calcularCustoEstimadoUsd } from '../src/utils/geminiTokenTracker';
import { StatusAula } from '../src/types';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

console.log('🧪 Iniciando Testes dos Refinamentos Pós-AUD-18 (AUD-04, AUD-08, AUD-10)...\n');

// 1. AUD-04: casarMateriaLog em DashboardStats.tsx
{
  const dashSrc = readFileSync(resolve(rootDir, 'src/components/DashboardStats.tsx'), 'utf8');
  assert.ok(
    dashSrc.includes('materias.find(m => casarMateriaLog(m, log.materiaId))'),
    'DashboardStats.tsx deve usar casarMateriaLog(m, log.materiaId) nas tags de matérias da semana'
  );
  assert.ok(
    dashSrc.includes('item.materiasEstudadas[mat.id]'),
    'DashboardStats.tsx deve agrupar materiasEstudadas pelo mat.id canônico'
  );

  const matCex = { id: 'controle_externo', nome: 'Controle Externo', sigla: 'CEX', cor: '#000', aulas: [] };
  assert.equal(casarMateriaLog(matCex, 'controle_externo'), true, 'Casa por ID canônico');
  assert.equal(casarMateriaLog(matCex, 'CEX'), true, 'Casa por sigla');
  assert.equal(casarMateriaLog(matCex, 'cex'), true, 'Casa por sigla minúscula');
  assert.equal(casarMateriaLog(matCex, 'dir_const'), false, 'Não casa com outra matéria');
  console.log('  ✅ AUD-04: casarMateriaLog validado em DashboardStats.tsx e historicoMerger.ts');
}

// 2. AUD-08: Precisão inteira (Math.round) preservada em metricasConsolidadas.ts
{
  const matCex = {
    id: 'controle_externo',
    nome: 'Controle Externo',
    sigla: 'CEX',
    cor: '#38BDF8',
    aulas: [{
      id: 'CEX_00',
      numero: 0,
      titulo: 'Aula 00',
      status: StatusAula.Concluido,
      questoesResolvidas: 0,
      questoesAcertadas: 0,
      questoesErradas: 0,
      horasEstudadas: 0
    }]
  };

  // 28/33 = 84.8484... -> Math.round = 85 (contrato exigido pelos benchmarks da suíte)
  const logs = [{
    id: 'log_1',
    data: '2026-10-15T14:00:00-03:00',
    materiaId: 'controle_externo',
    aulaId: 'CEX_00',
    duracaoMinutos: 60,
    questoesResolvidas: 33,
    questoesAcertadas: 28,
    questoesErradas: 5,
    tipo: 'Questões'
  }];

  const metricas = calcularMetricasConsolidadas([matCex], logs, { ciclosFechadosBase: 0 }, [], []);
  assert.strictEqual(metricas.porMateria[0].taxaAcerto, 85, 'taxaAcerto por matéria deve ser 85 (Math.round de 28/33)');
  assert.strictEqual(metricas.geral.taxaAcertoGeral, 85, 'taxaAcertoGeral deve ser 85 (Math.round de 28/33)');
  console.log('  ✅ AUD-08: Precisão Math.round preservada sem quebrar invariantes de benchmark (28/33 = 85%)');
}

// 3. AUD-10: Campo opcional tempoGastoMinutos em SimuladosBanca.tsx e contabilização em totalHoras
{
  const simSrc = readFileSync(resolve(rootDir, 'src/components/SimuladosBanca.tsx'), 'utf8');
  assert.ok(
    simSrc.includes('const [tempoGastoMinutos, setTempoGastoMinutos] = useState'),
    'SimuladosBanca.tsx deve possuir estado tempoGastoMinutos'
  );
  assert.ok(
    simSrc.includes('Tempo Gasto (min)'),
    'SimuladosBanca.tsx deve renderizar label Tempo Gasto (min)'
  );
  assert.ok(
    simSrc.includes('tempoArredondado > 0 ? { tempoGastoMinutos: tempoArredondado }'),
    'SimuladosBanca.tsx deve incluir tempoGastoMinutos no objeto Simulado apenas quando arredondado > 0'
  );
  assert.ok(
    simSrc.includes('(sim.tempoGastoMinutos ?? 0) > 0'),
    'SimuladosBanca.tsx não deve usar `sim.tempoGastoMinutos && ...` no JSX para evitar renderizar "0" quando tempoGastoMinutos === 0'
  );

  // Testar impacto de tempoGastoMinutos no motor consolidado (opcional: com e sem)
  const simComTempo = {
    id: 'sim_1',
    titulo: 'Simulado 1',
    data: '2026-10-15',
    banca: 'FGV',
    totalQuestoes: 10,
    questoesAcertadas: 8,
    questoesErradas: 2,
    tempoGastoMinutos: 240,
    desempenhoPorMateria: {},
    realizado: true
  };
  const simSemTempo = {
    id: 'sim_2',
    titulo: 'Simulado 2',
    data: '2026-10-16',
    banca: 'FGV',
    totalQuestoes: 10,
    questoesAcertadas: 8,
    questoesErradas: 2,
    desempenhoPorMateria: {},
    realizado: true
  };

  const mCom = calcularMetricasConsolidadas([], [], {}, [simComTempo], []);
  const mSem = calcularMetricasConsolidadas([], [], {}, [simSemTempo], []);
  assert.strictEqual(mCom.geral.totalHoras, 4, 'Simulado com 240 min deve somar 4h em totalHoras');
  assert.strictEqual(mSem.geral.totalHoras, 0, 'Simulado sem tempoGastoMinutos deve somar 0h');
  console.log('  ✅ AUD-10: Campo opcional tempoGastoMinutos validado em SimuladosBanca.tsx e metricasConsolidadas.ts');
}

// 4. AUD-REV-01: Isolamento em /ciclos (CicloEstudoSeccao.tsx)
{
  const cicloSrc = readFileSync(resolve(rootDir, 'src/components/CicloEstudoSeccao.tsx'), 'utf8');
  assert.ok(
    /import\s*\{[^}]*isLogTcuLocal[^}]*\}\s*from\s*'\.\.\/utils\/historicoMerger'/.test(cicloSrc),
    'CicloEstudoSeccao.tsx deve importar isLogTcuLocal de ../utils/historicoMerger'
  );
  assert.ok(
    cicloSrc.includes('isLogTcuLocal(log) && casarMateriaLog(materiaAnaliticaObjeto, log.materiaId)'),
    'CicloEstudoSeccao.tsx deve filtrar logsMateriaAnalitica com isLogTcuLocal(log) && casarMateriaLog(materiaAnaliticaObjeto, log.materiaId)'
  );
  assert.ok(
    cicloSrc.includes('isLogTcuLocal(x) && casarMateriaLog(m, x.materiaId)'),
    'CicloEstudoSeccao.tsx deve filtrar logsM da lista de disciplinas com isLogTcuLocal(x) && casarMateriaLog(m, x.materiaId)'
  );
  assert.ok(
    cicloSrc.includes('historico.filter(isLogTcuLocal).length'),
    'CicloEstudoSeccao.tsx deve filtrar Sessões Totais do Ciclo com historico.filter(isLogTcuLocal).length'
  );

  const matCex = { id: 'controle_externo', nome: 'Controle Externo', sigla: 'CEX', cor: '#38BDF8', aulas: [] };
  const logsMistos = [
    { id: 'log_local_1', materiaId: 'CEX', tipo: 'Questões', duracaoMinutos: 45 },
    { id: 'qc_999', materiaId: 'controle_externo', tipo: 'Questões', origem: 'qconcursos', duracaoMinutos: 15 },
    { id: 'superflash_999', materiaId: 'CEX', tipo: 'Flashcards', origem: 'superflash', duracaoMinutos: 20 }
  ];
  const filtrados = logsMistos.filter(log => isLogTcuLocal(log) && casarMateriaLog(matCex, log.materiaId));
  assert.strictEqual(filtrados.length, 1, 'Filtro de ciclos deve manter apenas o log TCU local');
  assert.strictEqual(filtrados[0].id, 'log_local_1');
  console.log('  ✅ AUD-REV-01: Isolamento de logs TCU local em CicloEstudoSeccao.tsx validado');
}

// 5. AUD-REV-02: Isolamento em /painel -> Ciclos por Disciplina (DashboardStats.tsx)
{
  const dashSrc = readFileSync(resolve(rootDir, 'src/components/DashboardStats.tsx'), 'utf8');
  assert.ok(
    dashSrc.includes('isLogTcuLocal(l) && casarMateriaLog(m, l.materiaId)'),
    'DashboardStats.tsx deve filtrar logsMateria com isLogTcuLocal(l) && casarMateriaLog(m, l.materiaId)'
  );

  const matAud = { id: 'auditoria_gov', nome: 'Auditoria Governamental', sigla: 'AUD', cor: '#F59E0B', aulas: [] };
  const logsMistos = [
    { id: 'log_local_aud', materiaId: 'AUD', tipo: 'Teoria / PDF', duracaoMinutos: 60 },
    { id: 'qc_aud_1', materiaId: 'auditoria_gov', tipo: 'Questões', comentarios: 'QConcursos' },
    { id: 'sf_aud_1', materiaId: 'auditoria_gov', tipo: 'Flashcards', comentarios: 'SuperFlash FSRS-5' }
  ];
  const filtrados = logsMistos.filter(l => isLogTcuLocal(l) && casarMateriaLog(matAud, l.materiaId));
  assert.strictEqual(filtrados.length, 1, 'Filtro de Ciclos por Disciplina deve isolar QConcursos e SuperFlash');
  assert.strictEqual(filtrados[0].id, 'log_local_aud');
  console.log('  ✅ AUD-REV-02: Isolamento de logs TCU local em DashboardStats.tsx validado');
}

// 6. AUD-REV-03: Preços de fallback e match exato antes de parcial em geminiTokenTracker.ts
{
  assert.deepStrictEqual(
    PRECOS_GEMINI_POR_MILHAO['gemini-2.5-flash-lite'],
    { input: 0.0375, output: 0.15 },
    'PRECOS_GEMINI_POR_MILHAO deve conter gemini-2.5-flash-lite'
  );
  assert.deepStrictEqual(
    PRECOS_GEMINI_POR_MILHAO['gemini-3.8-flash'],
    { input: 0.075, output: 0.30 },
    'PRECOS_GEMINI_POR_MILHAO deve conter gemini-3.8-flash'
  );

  // Match exato antes de parcial: gemini-2.5-pro deve custar 1.25 + 5.00 = 6.25 (não 0.375 do fallback 2.5-flash)
  assert.strictEqual(
    calcularCustoEstimadoUsd(1_000_000, 1_000_000, 'gemini-2.5-pro'),
    6.25,
    'gemini-2.5-pro deve usar match exato (6.25 USD / 1M+1M)'
  );
  assert.strictEqual(
    calcularCustoEstimadoUsd(1_000_000, 1_000_000, ' Gemini-2.5-Pro '),
    6.25,
    'gemini-2.5-pro deve ser normalizado com trim/lowercase'
  );
  assert.strictEqual(
    calcularCustoEstimadoUsd(1_000_000, 1_000_000, 'gemini-2.5-flash-lite'),
    0.1875,
    'gemini-2.5-flash-lite deve usar match exato (0.1875 USD / 1M+1M)'
  );

  // Fallbacks parciais e modelo desconhecido / chave de prototype
  assert.strictEqual(calcularCustoEstimadoUsd(1_000_000, 1_000_000, 'gemini-custom-pro'), 6.25);
  assert.strictEqual(calcularCustoEstimadoUsd(1_000_000, 1_000_000, 'gemini-custom-lite'), 0.1875);
  assert.strictEqual(calcularCustoEstimadoUsd(1_000_000, 1_000_000, 'gemini-desconhecido'), 0.375);
  assert.strictEqual(calcularCustoEstimadoUsd(1_000_000, 1_000_000, 'toString'), 0.375);
  assert.strictEqual(calcularCustoEstimadoUsd(1_000_000, 1_000_000, undefined), 0.375);
  console.log('  ✅ AUD-REV-03: Preços e match exato antes de parcial em geminiTokenTracker.ts validados');
}

console.log('\n🎉 TODOS OS TESTES PÓS-AUD-18 PASSARAM COM SUCESSO!');
