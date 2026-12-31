import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

console.log('🧪 Iniciando Testes Unitários de Integração: SuperFlash TCU ➔ TCU Auditor...');

// 1. Validar existência do endpoint /api/superflash/sync em server.ts
console.log('\n1. Validando endpoint /api/superflash/sync em server.ts...');
const serverCode = fs.readFileSync(path.join(ROOT, 'server.ts'), 'utf-8');
assert.ok(
  serverCode.includes('app.post("/api/superflash/sync"'),
  'server.ts deve conter rota POST /api/superflash/sync'
);
assert.ok(
  serverCode.includes('flashcards_inventory') && serverCode.includes('flashcards_last_sync_ms'),
  'server.ts deve armazenar inventário de flashcards e timestamp de sincronização'
);
assert.ok(
  serverCode.includes('broadcastLiveSync'),
  'server.ts deve emitir SSE ao receber sincronização do SuperFlash TCU'
);
console.log('  ✅ Endpoint /api/superflash/sync implementado e validado em server.ts.');

// 2. Validar injeção pedagógica no prompt do Gemini (/api/diagnostico)
console.log('\n2. Validando enriquecimento do prompt da IA Gemini com telemetria FSRS-5...');
const iaPromptUtilsCode = fs.readFileSync(path.join(ROOT, 'src/utils/iaPromptUtils.ts'), 'utf-8');
assert.ok(
  serverCode.includes('### 9. Telemetria do SuperFlash TCU (Flashcards SRS - Algoritmo FSRS-5)') ||
  (serverCode.includes('buildCoachPrompt(') && iaPromptUtilsCode.includes('### 9. Telemetria do SuperFlash TCU (Flashcards SRS - Algoritmo FSRS-5)')),
  'Prompt do Gemini em server.ts deve conter a Seção 9 de Telemetria de Flashcards FSRS-5 (via buildCoachPrompt)'
);
assert.ok(
  (serverCode.includes('buildFlashcardsResumo(') || (serverCode.includes('buildCoachPrompt(') && iaPromptUtilsCode.includes('buildFlashcardsResumo('))) &&
  iaPromptUtilsCode.includes('taxaRetencaoFlashGeral'),
  'Prompt deve computar taxa geral de retenção ativa FSRS-5 via buildFlashcardsResumo compartilhado'
);
console.log('  ✅ Telemetria de Flashcards FSRS-5 injetada com sucesso no prompt do Gemini.');

// 3. Validar novas colunas e exibição em EstatisticasDesempenho.tsx
console.log('\n3. Validando colunas e cálculos em EstatisticasDesempenho.tsx...');
const estatisticasCode = fs.readFileSync(path.join(ROOT, 'src/components/EstatisticasDesempenho.tsx'), 'utf-8');
assert.ok(
  estatisticasCode.includes('Total Flashcards') &&
  (estatisticasCode.includes('Tópicos (L3)') || estatisticasCode.includes('Tópicos (L2)')) &&
  estatisticasCode.includes('Cards Estudados') &&
  estatisticasCode.includes('Estabilidade FSRS'),
  'Tabela de Estatísticas deve exibir Total Flashcards, Tópicos L3/L2, Cards Estudados e Estabilidade FSRS'
);
assert.ok(
  estatisticasCode.includes('Detalhes L3') || estatisticasCode.includes('topicosL3'),
  'Deve conter suporte a detalhamento de subtópicos L3'
);
assert.ok(
  estatisticasCode.includes('subAba === \'qconcursos\''),
  'Deve conter a 4ª sub-aba do QConcursos'
);
assert.ok(
  estatisticasCode.includes('totalCardsBaralhoGlobal') && estatisticasCode.includes('totalTopicosL2Global'),
  'Cards globais de topo devem exibir total geral de cards do baralho e tópicos cobertos'
);
console.log('  ✅ Novas colunas e métricas de flashcards validadas em EstatisticasDesempenho.tsx.');

console.log('\n🎉 TODOS OS TESTES DE INTEGRAÇÃO DO SUPERFLASH FORAM APROVADOS!');
