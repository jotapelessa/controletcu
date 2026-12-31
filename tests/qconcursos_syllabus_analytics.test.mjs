import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analisarQConcursosPorEdital } from '../src/utils/qconcursosSyllabusAnalytics.ts';
import { reconciliarAulasComHistoricoAtivo } from '../src/utils/historicoMerger.ts';
import { StatusAula } from '../src/types.ts';
import { buildCoachContextFields } from '../src/utils/iaPromptUtils.ts';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';
import { MATERIAS_PADRAO } from '../src/data.ts';

console.log('🧪 Testando Análise Isolada QConcursos × /material (Matéria → Aula → Tópico) & IA Coach...');

const dirConst = MATERIAS_PADRAO.find(m => m.id === 'dir_constitucional');
assert.ok(dirConst && dirConst.aulas.length >= 10, 'Direito Constitucional deve possuir aulas no catálogo /material');

const aula00 = dirConst.aulas[0];
const topico00 = aula00.topicos && aula00.topicos[0];

// Cenário 1: 3.000 questões de Direito Constitucional concentradas exclusivamente em CON_00 (95% acerto)
const logs3000 = [];
for (let i = 0; i < 3000; i++) {
  const acerto = i < 2850;
  logs3000.push({
    id: `qc_test_${i}`,
    data: '2026-11-18T10:00:00-03:00',
    materiaId: 'dir_constitucional',
    aulaId: aula00.id,
    topicoId: topico00 ? topico00.id : undefined,
    duracaoMinutos: 1,
    questoesResolvidas: 1,
    questoesAcertadas: acerto ? 1 : 0,
    questoesErradas: acerto ? 0 : 1,
    tipo: 'Questões',
    origem: 'qconcursos',
    banca: 'CEBRASPE',
    comentarios: `QConcursos Q${100000 + i}: [CEBRASPE] Princípios Constitucionais`
  });
}

// Adiciona 10 questões críticas (40% acerto) em outra aula para validar detecção de ponto fraco
const aula01 = dirConst.aulas[1];
for (let i = 0; i < 10; i++) {
  const acerto = i < 4;
  logs3000.push({
    id: `qc_crit_${i}`,
    data: '2026-11-18T11:00:00-03:00',
    materiaId: 'dir_constitucional',
    aulaId: aula01.id,
    duracaoMinutos: 1,
    questoesResolvidas: 1,
    questoesAcertadas: acerto ? 1 : 0,
    questoesErradas: acerto ? 0 : 1,
    tipo: 'Questões',
    origem: 'qconcursos',
    banca: 'FGV',
    comentarios: `QConcursos Q${200000 + i}: [FGV] Controle de Constitucionalidade`
  });
}

const analytics = analisarQConcursosPorEdital(MATERIAS_PADRAO, logs3000);
const conStats = analytics.porMateria['dir_constitucional'];

assert.ok(conStats, 'Deve retornar analytics de dir_constitucional');
assert.equal(conStats.total, 3010);
assert.equal(conStats.aulasTestadas, 2, 'Exatamente 2 aulas testadas dentre todas as do /material');
assert.equal(conStats.aulasNaoTestadas.length, dirConst.aulas.length - 2, 'Demais aulas devem aparecer como Pontos Cegos');
assert.equal(conStats.aulasFortes.length, 1, 'CON_00 (95%) deve ser classificada como Forte');
assert.equal(conStats.aulasCriticas.length, 1, 'CON_01 (40%) deve ser classificada como Crítica');
assert.ok(conStats.concentracaoMaxAulaPct >= 99, `Concentração na aula 00 deve ser >= 99%, obteve ${conStats.concentracaoMaxAulaPct}%`);

// Valida Regra de Ouro: zero vazamento para tcu.local e zero mutação em materias
const materiasAntes = JSON.stringify(MATERIAS_PADRAO.map(m => m.aulas.map(a => a.status)));
const metricas = calcularMetricasConsolidadas(MATERIAS_PADRAO, logs3000);
const promptCtx = buildCoachContextFields({
  materias: MATERIAS_PADRAO,
  metricasConsolidadas: metricas,
  historico: logs3000,
  simulados: [],
  revisoes: [],
  redacoes: [],
  ciclo: null,
  planejamentoSemanal: null
});
const materiasDepois = JSON.stringify(MATERIAS_PADRAO.map(m => m.aulas.map(a => a.status)));

assert.equal(materiasAntes, materiasDepois, 'Análise não pode mutar status das aulas do /material');
assert.equal(promptCtx.totalSessoesTcuLocal, 0, 'Logs do QConcursos NÃO podem entrar em totalSessoesTcuLocal');
assert.ok(promptCtx.qconcursosResumo.includes('ALERTA DE CONCENTRAÇÃO'), 'Prompt da IA Coach deve alertar concentração em 1 aula');
assert.ok(promptCtx.qconcursosResumo.includes('Cobertura /material'), 'Prompt da IA Coach deve incluir cobertura real do /material');
assert.ok(promptCtx.qconcursosResumo.includes('Críticas (<60%)'), 'Prompt da IA Coach deve listar aulas críticas');
assert.ok(promptCtx.qconcursosResumo.includes('Pontos Cegos'), 'Prompt da IA Coach deve listar pontos cegos sem questões');

// Valida que EstatisticasDesempenho (Aba 2 Aulas) filtra temLogAula com isLogTcuLocal e não usa 284 fixo
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const estSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/EstatisticasDesempenho.tsx'), 'utf8');
assert.ok(estSrc.includes('isLogTcuLocal(h) && casarMateriaLog(mat, h.materiaId) && h.aulaId === a.id'), 'Aba 2 deve isolar temLogAula com isLogTcuLocal');
assert.ok(!estSrc.includes('das 284 aulas') && !estSrc.includes('das 284 Aulas'), 'Aba 2 deve exibir totalAulasGeral dinâmico em vez de 284 fixo');
assert.ok(estSrc.includes('Progressão por Tópicos') && estSrc.includes('Ver Tópicos'), 'Aba 2 deve exibir progressão por tópicos em cada matéria');

const cicloSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/CicloEstudoSeccao.tsx'), 'utf8');
assert.ok(cicloSrc.includes('temQuestoesNoTopico'), 'CicloEstudoSeccao deve marcar tópico como concluído quando houver questões registradas nele');

const appSrc = fs.readFileSync(path.resolve(__dirname, '../src/App.tsx'), 'utf8');
assert.ok(appSrc.includes('Boolean(t.concluido) || (addAc + addErr) > 0'), 'App.tsx deve concluir tópico quando questões do tópico forem registradas na sessão');

// Valida reconciliarAulasComHistoricoAtivo concluindo aula quando todos os tópicos têm questões em sessões incrementais
const matReconc = JSON.parse(JSON.stringify(MATERIAS_PADRAO.find(m => m.id === 'dir_constitucional')));
const aulaAlvoReconc = matReconc.aulas.find(a => a.topicos && a.topicos.length >= 2);
aulaAlvoReconc.status = StatusAula.NaoIniciado;
aulaAlvoReconc.topicos = aulaAlvoReconc.topicos.slice(0, 2).map(t => ({ ...t, concluido: false, questoesResolvidas: 0, questoesAcertadas: 0, questoesErradas: 0 }));

const logsIncrementais = [
  {
    id: 'sess_inc_1',
    data: '2026-11-19T08:00:00-03:00',
    materiaId: matReconc.id,
    aulaId: aulaAlvoReconc.id,
    duracaoMinutos: 30,
    questoesResolvidas: 5,
    questoesAcertadas: 4,
    questoesErradas: 1,
    tipo: 'Teoria (PDF)',
    topicosQuestoes: { [aulaAlvoReconc.topicos[0].id]: { acertos: 4, erros: 1 } }
  },
  {
    id: 'sess_inc_2',
    data: '2026-11-19T08:30:00-03:00',
    materiaId: matReconc.id,
    aulaId: aulaAlvoReconc.id,
    duracaoMinutos: 30,
    questoesResolvidas: 5,
    questoesAcertadas: 5,
    questoesErradas: 0,
    tipo: 'Teoria (PDF)',
    topicosQuestoes: { [aulaAlvoReconc.topicos[1].id]: { acertos: 5, erros: 0 } }
  }
];
const [matReconcResult] = reconciliarAulasComHistoricoAtivo([matReconc], logsIncrementais, [matReconc.id]);
const aulaReconcResult = matReconcResult.aulas.find(a => a.id === aulaAlvoReconc.id);
assert.ok(aulaReconcResult.topicos.every(t => t.concluido), 'Todos os tópicos com questões registradas devem ficar concluídos na reconciliação');
assert.equal(aulaReconcResult.status, StatusAula.Concluido, 'Aula com todos os tópicos concluídos deve permanecer StatusAula.Concluido após reconciliação');

console.log('  ✅ Cenário 3.000 Q em 1 aula + aula crítica + pontos cegos + isolamento tcu.local validados com 100% de precisão.');
