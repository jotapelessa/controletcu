import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MATERIAS_PADRAO } from '../src/data.ts';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';
import { obterMetaSemanalHoras, obterMetaDiariaHoras } from '../src/utils/cronogramaUtils.ts';
import { StatusAula } from '../src/types.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

console.log('🧪 Iniciando Suíte de Auditoria Fase 6 (Varredura Profunda Outubro/2026 — 31 Dias · 126h/sem · 18h/dia)...');

const MINUTOS_DIARIOS_CRONOGRAMA = {
  CEX: 90, AFO: 90, AUD: 90, CON: 77, ADM: 77, CPB: 77, CGE: 77, TI: 64,
  ECO: 39, POR: 90, ING: 39, RLM: 51, EST: 51, CIV: 39, CPC: 39, PEN: 39, PUB: 51
};

const pad2 = (n) => String(n).padStart(2, '0');
const padraoAcertos50 = [35, 36, 37];

const mats = JSON.parse(JSON.stringify(MATERIAS_PADRAO));
const historico = [];

for (let dia = 1; dia <= 31; dia++) {
  const dataStr = `2026-10-${pad2(dia)}`;
  mats.forEach((m, mIdx) => {
    const aulaIdx = (dia - 1) % m.aulas.length;
    const aula = m.aulas[aulaIdx];
    const duracaoMinutos = MINUTOS_DIARIOS_CRONOGRAMA[m.sigla];
    const questoesResolvidas = 50;
    const questoesAcertadas = padraoAcertos50[(dia + mIdx) % 3];
    const questoesErradas = questoesResolvidas - questoesAcertadas;

    const log = {
      id: `log_f6_2026_10_${pad2(dia)}_${m.sigla}`,
      data: dataStr,
      materiaId: m.id,
      aulaId: aula.id,
      duracaoMinutos,
      questoesResolvidas,
      questoesAcertadas,
      questoesErradas,
      tipo: 'Questões',
      progressoPercentual: 100
    };
    historico.push(log);

    aula.horasEstudadas = Number(((aula.horasEstudadas || 0) + (log.duracaoMinutos / 60)).toFixed(4));
    aula.questoesResolvidas = (aula.questoesResolvidas || 0) + log.questoesResolvidas;
    aula.questoesAcertadas = (aula.questoesAcertadas || 0) + log.questoesAcertadas;
    aula.questoesErradas = (aula.questoesErradas || 0) + log.questoesErradas;
    aula.status = StatusAula.Concluido;
    aula.progressoPercentual = 100;
    aula.dataConclusao = aula.dataConclusao || dataStr;
    if (aula.topicos && aula.topicos.length > 0) {
      aula.topicos = aula.topicos.map(t => ({ ...t, concluido: true }));
    }
  });
}

const mc = calcularMetricasConsolidadas(mats, historico, { hojeReferenciaStr: '2026-10-31', ciclosFechadosBase: 0 });

// 1. ACH-F6-02: Validar que ciclosContagem no motor SSOT reflete os giros múltiplos reais de Outubro/2026
const girosEsperados = {
  CEX: 3, AFO: 1, AUD: 1, CON: 0, ADM: 0, CPB: 1, CGE: 1, TI: 1,
  ECO: 1, POR: 1, ING: 3, RLM: 2, EST: 1, CIV: 2, CPC: 5, PEN: 3, PUB: 1
};

for (const [sigla, esperado] of Object.entries(girosEsperados)) {
  const pm = mc.porMateria.find(p => p.sigla === sigla);
  assert.equal(
    pm.ciclosContagem,
    esperado,
    `Matéria ${sigla} em 31 dias de Outubro deve registrar ${esperado}x giros completos (obtido: ${pm.ciclosContagem}x)`
  );
}

// 2. ACH-F6-01: Validar que CON e ADM (com 39,78h e 1.550 Q) NÃO são classificadas como matérias zeradas no IA Coach
const materiasZeradasReais = mc.porMateria.filter(
  m => m.ciclosContagem === 0 && m.aulasConcluidas === 0 && m.questoes === 0 && m.horas === 0
);
assert.equal(materiasZeradasReais.length, 0, 'Nenhuma disciplina deve constar como zerada após 31 dias de estudo das 17 matérias');

const iaSrc = readFileSync(resolve(rootDir, 'src/components/IADiagnostico.tsx'), 'utf-8');
assert.ok(
  iaSrc.includes('m => m.ciclosContagem === 0 && m.aulasConcluidas === 0 && m.questoes === 0 && m.horas === 0'),
  'IADiagnostico.tsx deve filtrar materiasZeradas exigindo ausência de estudo ativo (ACH-F6-01)'
);

// 3. ACH-F6-03: Validar cálculo de meta semanal/diária para todos os formatos e semáforo do IA Coach
assert.equal(obterMetaSemanalHoras({ cargaHorariaSemanal: 126 }), 126, 'Meta semanal explícita de 126h');
assert.equal(obterMetaSemanalHoras({ tipoMeta: 'diaria', metaHorasDiaria: 18, diasAtivos: [0, 1, 2, 3, 4, 5, 6] }), 126, 'Meta diária de 18h x 7 dias = 126h');
assert.equal(obterMetaDiariaHoras({ cargaHorariaSemanal: 126, diasAtivos: [0, 1, 2, 3, 4, 5, 6] }), 18, 'Meta diária derivada de 126h/7d = 18h');
assert.ok(
  iaSrc.includes('horasUltimaSemana >= metaSemanalPlanejada * 0.8'),
  'IADiagnostico.tsx deve comparar horasUltimaSemana com metaSemanalPlanejada (ACH-F6-03)'
);

// 4. ACH-F6-04: Validar partição exata de status de aulas (concluidas + emAndamento + naoIniciadas === total)
const estSrc = readFileSync(resolve(rootDir, 'src/components/EstatisticasDesempenho.tsx'), 'utf-8');
assert.ok(
  estSrc.includes('(a.status === StatusAula.Concluido && temTopicosParciaisPendentes)'),
  'EstatisticasDesempenho.tsx deve classificar aula concluída com tópico parcial pendente como Em Andamento (ACH-F6-04)'
);

// 5. ACH-F6-05: Validar que aulasConcluidasUltimos7Dias em 31/10 conta apenas as 14 aulas inéditas (7 CON + 7 ADM) e não 118 re-estudos
assert.equal(
  mc.ritmo.aulasConcluidasUltimos7Dias,
  14,
  'Entre 25/10 e 31/10 foram concluídas pela primeira vez exatamente 14 aulas inéditas (7 de CON + 7 de ADM), sem inflar com re-estudos de giros posteriores'
);

// 6. ACH-F6-06, ACH-F6-07 e ACH-F6-08: Validar código-fonte
const dashSrc = readFileSync(resolve(rootDir, 'src/components/DashboardStats.tsx'), 'utf-8');
assert.ok(
  dashSrc.includes('horasHoje / metaDiariaHorasBarra') &&
  dashSrc.includes('horasSemana / metaSemanalHorasBarra') &&
  dashSrc.includes('horasMes / metaMensalHorasBarra'),
  'DashboardStats.tsx deve usar metas reais nas barras de Horas Periodizadas (ACH-F6-07)'
);

const cursosSrc = readFileSync(resolve(rootDir, 'src/components/CursosEstrategia.tsx'), 'utf-8');
assert.ok(
  cursosSrc.includes('const aulasConcluidas = aulasExibidas.filter(isAulaConcluidaEfetiva).length;'),
  'CursosEstrategia.tsx deve calcular progresso sobre aulasExibidas com guarda de tópicos parciais (ACH-F6-08)'
);

console.log('✅ Suíte de Auditoria Fase 6 (Varredura Profunda Outubro/2026) concluída com 100% de aprovação!');
