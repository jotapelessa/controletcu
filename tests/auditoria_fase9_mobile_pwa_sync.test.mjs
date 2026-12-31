import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ajustarEMesclarMaterias, MATERIAS_PADRAO, obterLinhaDoTempoAulas } from '../src/data.ts';
import { mergeHistoricoLogs } from '../src/utils/historicoMerger.ts';

const rootDir = process.cwd();

test('Fase 9 (ACH-PWA-01 & ACH-PWA-02): Service Worker Network-First, Cache-Buster e Headers no-store em server.ts / index.html', () => {
  const swCode = fs.readFileSync(path.join(rootDir, 'public/sw.js'), 'utf8');
  assert.ok(swCode.includes("tcu-auditor-cache-v12-20261109") || swCode.includes("tcu-auditor-cache-v10-20261109") || swCode.includes("tcu-auditor-cache-v9-20261107"), 'SW deve ter CACHE_NAME atualizado');
  assert.ok(swCode.includes("SKIP_WAITING"), 'SW deve responder a mensagens SKIP_WAITING');
  assert.ok(swCode.includes("CLEAR_ALL_CACHES"), 'SW deve responder a mensagens CLEAR_ALL_CACHES');
  assert.ok(swCode.includes("cache: 'no-store'"), 'SW deve usar no-store para navegação/HTML');

  const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes("/sw.js?v=12") || indexHtml.includes("/sw.js?v=10") || indexHtml.includes("/sw.js?v=9"), 'index.html deve registrar sw.js com cache-buster');
  assert.ok(indexHtml.includes("updateViaCache: 'none'"), 'index.html deve usar updateViaCache: none');
  assert.ok(indexHtml.includes("/api/version"), 'index.html deve verificar /api/version para invalidação automática de bundle obsoleto');
  assert.ok(indexHtml.includes("controllerchange"), 'index.html deve escutar controllerchange para recarregar o novo bundle');

  const serverCode = fs.readFileSync(path.join(rootDir, 'server.ts'), 'utf8');
  assert.ok(serverCode.includes('app.get("/api/version"'), 'server.ts deve expor GET /api/version');
  assert.ok(serverCode.includes('no-store, no-cache, must-revalidate, proxy-revalidate'), 'server.ts deve enviar Cache-Control: no-store para index.html, sw.js e manifest');
  assert.ok(serverCode.includes('g?.topicos && Object.keys(g.topicos).length > 0'), 'server.ts hasActiveLiveSession deve detectar gabarito de tópicos ativo');
});

test('Fase 9 (ACH-PWA-03): Header Mobile visível no Mobile (< 768px) com acesso ao botão Cloud Sync e Menu Hambúrguer', () => {
  const appCode = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
  assert.ok(
    !appCode.includes('<header className="hidden md:block bg-[#0F172A]'),
    'O header principal não deve estar oculto com hidden md:block, pois ocultaria o menu mobile e botão de sync'
  );
  assert.ok(
    appCode.includes('id="superestrategico-header-brand"') &&
    appCode.includes('setMobileMenuOpen(true)'),
    'O header mobile deve estar visível e conter o gatilho setMobileMenuOpen(true)'
  );
});

test('Fase 9 (ACH-PWA-04): Preservação de concluido, questoesResolvidas, questoesAcertadas e questoesErradas de tópicos em ajustarEMesclarMaterias e Cloud Sync', () => {
  const cloneMats = JSON.parse(JSON.stringify(MATERIAS_PADRAO));
  const cex = cloneMats.find(m => m.id === 'controle_externo');
  assert.ok(cex && cex.aulas.length > 0, 'Deve encontrar Controle Externo');

  // Simular tópicos indexados na Aula 01 com progresso parcial (10 de 20 tópicos concluídos e 50 questões distribuídas)
  const topicosIniciais = Array.from({ length: 20 }, (_, idx) => ({
    id: `top_cex_${idx + 1}`,
    ordem: idx + 1,
    titulo: `Tópico ${idx + 1}`,
    concluido: idx < 10,
    questoesResolvidas: idx < 10 ? 5 : 0,
    questoesAcertadas: idx < 10 ? 4 : 0,
    questoesErradas: idx < 10 ? 1 : 0
  }));
  cex.aulas[0].topicos = topicosIniciais;

  const mescladas = ajustarEMesclarMaterias(cloneMats);
  const cexMesclada = mescladas.find(m => m.id === 'controle_externo');
  const topicosMesclados = cexMesclada.aulas[0].topicos;

  assert.equal(topicosMesclados.length, 20, 'Deve preservar todos os 20 tópicos');
  const concluidos = topicosMesclados.filter(t => t.concluido);
  assert.equal(concluidos.length, 10, 'Deve preservar exatamente os 10 tópicos concluídos');
  const somaQ = topicosMesclados.reduce((acc, t) => acc + (t.questoesResolvidas || 0), 0);
  const somaAc = topicosMesclados.reduce((acc, t) => acc + (t.questoesAcertadas || 0), 0);
  const somaEr = topicosMesclados.reduce((acc, t) => acc + (t.questoesErradas || 0), 0);
  assert.equal(somaQ, 50, 'Deve preservar as 50 questões resolvidas nos tópicos');
  assert.equal(somaAc, 40, 'Deve preservar os 40 acertos nos tópicos');
  assert.equal(somaEr, 10, 'Deve preservar os 10 erros nos tópicos');

  // Verificar que mergeHistoricoLogs preserva concluido e topicosQuestoes entre Desktop e Mobile
  const logMobile = {
    id: 'log_mob_1',
    data: '2026-10-15T12:00:00.000Z',
    materiaId: 'controle_externo',
    aulaId: cex.aulas[0].id,
    duracaoMinutos: 90,
    questoesResolvidas: 50,
    questoesAcertadas: 40,
    questoesErradas: 10,
    tipo: 'Questões',
    concluido: false,
    topicosQuestoes: {
      top_cex_1: { acertos: 4, erros: 1, concluido: true }
    }
  };
  const mergedLogs = mergeHistoricoLogs([], [logMobile], 'user_123');
  assert.equal(mergedLogs.length, 1);
  assert.equal(mergedLogs[0].concluido, false);
  assert.deepEqual(mergedLogs[0].topicosQuestoes, {
    top_cex_1: { acertos: 4, erros: 1, concluido: true }
  });
});

test('Fase 9 (ACH-PWA-05 & ACH-PWA-06): CicloEstudoSeccao Mobile possui chips de progresso de tópicos, grid responsivo de Certas/Erradas e controles de questões por tópico no Modal', () => {
  const cicloCode = fs.readFileSync(path.join(rootDir, 'src/components/CicloEstudoSeccao.tsx'), 'utf8');
  assert.ok(
    cicloCode.includes('tópicos da aula') && cicloCode.includes('tlMateriaAtiva.percentualTopicos'),
    'Deve exibir chips mobile com progresso de tópicos da aula e da disciplina'
  );
  assert.ok(
    cicloCode.includes('grid grid-cols-2 sm:flex'),
    'Registradoras [Certas] e [Erradas] devem usar grid-cols-2 no mobile para toque ergonômico sem overflow'
  );
  assert.ok(
    cicloCode.includes('handleModalTopicoQuestoesChange'),
    'Modal de Salvar Registro de Estudo deve permitir visualizar e editar questões (+C / -E) por tópico no mobile'
  );

  // Validar cálculo de linha do tempo com tópicos parciais
  const cloneMats = JSON.parse(JSON.stringify(MATERIAS_PADRAO));
  const cex = cloneMats.find(m => m.id === 'controle_externo');
  cex.aulas[0].topicos = Array.from({ length: 20 }, (_, idx) => ({
    id: `top_cex_${idx + 1}`,
    ordem: idx + 1,
    titulo: `Tópico ${idx + 1}`,
    concluido: idx < 10,
    questoesResolvidas: idx < 10 ? 5 : 0,
    questoesAcertadas: idx < 10 ? 4 : 0,
    questoesErradas: idx < 10 ? 1 : 0
  }));

  const tl = obterLinhaDoTempoAulas(cex, [], cex.aulas[0].id);
  assert.equal(tl.topicosConcluidos, 10, 'Deve contabilizar 10 tópicos concluídos na matéria');
  assert.ok(tl.totalTopicos >= 20, 'Total de tópicos da matéria deve incluir os 20 tópicos da Aula 01');
});
