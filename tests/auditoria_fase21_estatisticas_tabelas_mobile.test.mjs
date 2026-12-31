import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('--- INICIANDO TESTES DA FASE 21: AUDITORIA E REMEDIAÇÃO MOBILE PWA UI/UX (ESTATÍSTICAS & TABELAS) ---');

const estatisticasSrc = fs.readFileSync(path.join(rootDir, 'src/components/EstatisticasDesempenho.tsx'), 'utf8');
const dashboardSrc = fs.readFileSync(path.join(rootDir, 'src/components/DashboardStats.tsx'), 'utf8');

// 1. MOB-UI-34: Primeira coluna da tabela de aulas sticky left-0
console.log('1. Testando primeira coluna sticky da tabela de aulas (MOB-UI-34)...');
assert.ok(
  estatisticasSrc.includes('sticky left-0 z-20 bg-[#0C0E12] border-r border-[#1E293B]/80 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.7)] min-w-[170px]'),
  'Cabeçalho da 1ª coluna deve ser sticky left-0 com z-20 e sombra'
);
assert.ok(
  estatisticasSrc.includes('sticky left-0 z-10 bg-[#0F172A] border-r border-[#1E293B]/80 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.7)] min-w-[170px]'),
  'Célula da 1ª coluna deve ser sticky left-0 com z-10 e sombra'
);
console.log('  ✅ MOB-UI-34 aprovado: coluna de aula ancorada e sem perda de contexto no scroll horizontal');

// 2. MOB-UI-35: Modal de Lançamento Manual (Touch target X + Teclado Numérico)
console.log('2. Testando modal de lançamento manual de questões (MOB-UI-35)...');
assert.ok(
  estatisticasSrc.includes('p-2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg hover:bg-[#1E293B]'),
  'Botão de fechar (X) do modal deve ter touch target mínimo de 38x38px'
);
assert.ok(
  estatisticasSrc.includes('inputMode="numeric"') && estatisticasSrc.includes('min-h-[42px] sm:min-h-0 p-2 bg-[#0C0E12] border border-emerald-500/40'),
  'Campos de questões certas/erradas devem possuir inputMode="numeric" e min-h responsivo'
);
console.log('  ✅ MOB-UI-35 aprovado: modal com fechamento tátil e teclado numérico em dispositivos móveis');

// 3. MOB-UI-36: Ancoragem de tópicos retráteis (sticky left-0)
console.log('3. Testando ancoragem do sub-painel de tópicos (MOB-UI-36)...');
assert.ok(
  estatisticasSrc.includes('sticky left-0 max-w-[calc(100vw-2.5rem)] sm:max-w-none shadow-md'),
  'Sub-painel de tópicos deve ser sticky left-0 com largura restrita à viewport mobile'
);
console.log('  ✅ MOB-UI-36 aprovado: sub-painel de tópicos ancorado com visibilidade integral');

// 4. MOB-UI-37: Gráfico SVG de assertividade com largura fluida
console.log('4. Testando gráfico SVG de assertividade fluido (MOB-UI-37)...');
assert.ok(
  estatisticasSrc.includes('flex items-center gap-2 min-w-0 flex-1 mr-2') && estatisticasSrc.includes('truncate min-w-0'),
  'Nome da matéria no gráfico SVG deve ser fluido sem estouro em 360px'
);
console.log('  ✅ MOB-UI-37 aprovado: gráfico SVG fluido sem colisão com porcentagem');

// 5. MOB-UI-38: Radar de Pontos Fracos protegido contra colisão
console.log('5. Testando Radar de Pontos Fracos (MOB-UI-38)...');
assert.ok(
  estatisticasSrc.includes('truncate min-w-0" title={pf.aula.titulo}>{pf.aula.titulo}</span>') && estatisticasSrc.includes('shrink-0">'),
  'Radar de pontos fracos deve proteger o badge de taxa contra colisão com título longo'
);
console.log('  ✅ MOB-UI-38 aprovado: layout do radar de pontos fracos blindado');

// 6. MOB-UI-39: Cockpit sem scroll trap de 80px
console.log('6. Testando eliminação de scroll trap no Cockpit (MOB-UI-39)...');
assert.ok(
  dashboardSrc.includes('max-h-none sm:max-h-[80px] sm:overflow-y-auto pr-1 no-scrollbar'),
  'Cockpit de matérias deve usar max-h-none no mobile para não travar scroll vertical'
);
console.log('  ✅ MOB-UI-39 aprovado: scroll trap de 80px erradicado no mobile');

console.log('\n🎉 TODOS OS 6 TESTES DA FASE 21 FORAM APROVADOS COM SUCESSO!\n');
