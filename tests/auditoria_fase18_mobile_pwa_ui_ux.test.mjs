import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('🧪 Iniciando Verificação Contratual: Fase 18 — Auditoria Mobile PWA UI/UX...');

// =========================================================================
// TESTE 1: MOB-UI-15 & MOB-UI-16 em App.tsx
// =========================================================================
console.log('\n1. Verificando safe area de toasts e drawer em App.tsx...');
const appSrc = fs.readFileSync(path.join(rootDir, 'src', 'App.tsx'), 'utf8');

// MOB-UI-15: Toasts com cálculo de safe-area-inset-bottom evitando colisão com a bottom bar
const safeBottomMatches = appSrc.match(/bottom-\[calc\(4\.75rem\+env\(safe-area-inset-bottom,0px\)\)\]/g);
assert.ok(
  safeBottomMatches && safeBottomMatches.length >= 2,
  'App.tsx deve conter o cálculo bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] nos toasts de erro e de sucesso'
);
console.log('  ✅ MOB-UI-15: Toasts de erro e sucesso devidamente elevados acima da bottom bar e safe area');

// MOB-UI-16: Touch target do botão de fechar do bottom sheet
assert.ok(
  appSrc.includes('min-w-[44px] min-h-[44px] p-2 flex items-center justify-center rounded-full text-slate-300 hover:text-white bg-[#1E293B] cursor-pointer touch-manipulation active:scale-95'),
  'App.tsx deve conter botão de fechar do bottom sheet com touch target >= 38px'
);
console.log('  ✅ MOB-UI-16: Botão de fechar do drawer "Mais..." possui touch target ampliado e active scale');

// =========================================================================
// TESTE 2: MOB-UI-17 em CorrecaoRedacao.tsx
// =========================================================================
console.log('\n2. Verificando CTA primário e padding mobile em CorrecaoRedacao.tsx...');
const redacaoSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'CorrecaoRedacao.tsx'), 'utf8');

assert.ok(
  redacaoSrc.includes('id="essay-form-panel"') && redacaoSrc.includes('p-4 sm:p-6'),
  'CorrecaoRedacao.tsx deve usar p-4 sm:p-6 no container do formulário para economizar espaço em telas de 360px'
);
assert.ok(
  redacaoSrc.includes('w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer touch-manipulation active:scale-98'),
  'CorrecaoRedacao.tsx deve conter botão de envio com w-full no mobile, min-h-[44px] e touch-manipulation'
);
console.log('  ✅ MOB-UI-17: Botão Solicitar Correção IA e formulário otimizados para thumb-zone mobile');

// =========================================================================
// TESTE 3: MOB-UI-18 em JurisprudenciaTCU.tsx
// =========================================================================
console.log('\n3. Verificando filtros rápidos, ordenação e selects em JurisprudenciaTCU.tsx...');
const jurSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'JurisprudenciaTCU.tsx'), 'utf8');

assert.ok(
  jurSrc.includes('min-h-[34px] flex items-center rounded-lg bg-[#1E293B]/70') &&
  jurSrc.includes('touch-manipulation active:scale-95'),
  'JurisprudenciaTCU.tsx deve ter pílulas de temas quentes com min-h-[34px] e touch-manipulation'
);
assert.ok(
  jurSrc.includes('px-3 py-1.5 min-h-[36px] flex items-center rounded-lg text-xs font-mono transition-all cursor-pointer touch-manipulation active:scale-95'),
  'JurisprudenciaTCU.tsx deve ter botões de ordenação com min-h-[36px]'
);
assert.ok(
  jurSrc.includes('px-2.5 py-1.5 sm:py-1 min-h-[38px] text-base sm:text-xs'),
  'JurisprudenciaTCU.tsx deve ter selects de filtros com min-h-[38px] e text-base sm:text-xs'
);
console.log('  ✅ MOB-UI-18: Temas quentes, ordenação e dropdowns com ergonomia tátil e sem zoom no iOS');

// =========================================================================
// TESTE 4: MOB-UI-19 em RevisoesEspacadas.tsx
// =========================================================================
console.log('\n4. Verificando modal de conclusão de revisão em RevisoesEspacadas.tsx...');
const revSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'RevisoesEspacadas.tsx'), 'utf8');

assert.ok(
  revSrc.includes('min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-[#1E293B]'),
  'RevisoesEspacadas.tsx deve conter botão de fechar modal com min-w-[36px] min-h-[36px]'
);
assert.ok(
  revSrc.includes('px-3 py-1.5 min-h-[36px] text-xs rounded-lg border font-mono transition-all cursor-pointer touch-manipulation active:scale-95 flex items-center justify-center'),
  'RevisoesEspacadas.tsx deve conter chips de duração com min-h-[36px]'
);
assert.ok(
  revSrc.includes('w-full p-2 min-h-[38px] bg-[#0C0E12] border border-[#1E293B] rounded-lg text-center text-base sm:text-xs font-mono font-bold text-white focus:border-[#C5A059] outline-none') &&
  revSrc.includes('text-emerald-400') &&
  revSrc.includes('text-rose-400'),
  'RevisoesEspacadas.tsx deve usar text-base sm:text-xs min-h-[38px] nos campos de Questoes/Acertos/Erros para evitar auto-zoom no iOS'
);
console.log('  ✅ MOB-UI-19: Modal de conclusão com touch targets confortáveis e inputs protegidos contra auto-zoom');

// =========================================================================
// TESTE 5: MOB-UI-20 em PlanejamentoSemanal.tsx
// =========================================================================
console.log('\n5. Verificando calendário semanal e sliders em PlanejamentoSemanal.tsx...');
const planSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'PlanejamentoSemanal.tsx'), 'utf8');

assert.ok(
  planSrc.includes('px-3 py-1.5 min-h-[34px] rounded-md text-xs font-serif italic border transition-colors cursor-pointer touch-manipulation active:scale-95'),
  'PlanejamentoSemanal.tsx deve ter botão Ajustar Matérias com min-h-[34px]'
);
assert.ok(
  planSrc.includes('px-2.5 py-1.5 min-h-[34px] rounded-md text-xs font-mono font-bold border transition-all cursor-pointer flex items-center gap-1 touch-manipulation active:scale-95'),
  'PlanejamentoSemanal.tsx deve ter pílulas de matérias com min-h-[34px]'
);
assert.ok(
  planSrc.includes('touch-pan-x') && planSrc.includes('min-h-[38px] sm:min-h-0'),
  'PlanejamentoSemanal.tsx deve conter range slider com touch-pan-x e min-h-[38px]'
);
assert.ok(
  planSrc.includes('min-w-[34px] min-h-[34px] px-2 py-1 rounded-md text-xs font-mono border transition-all cursor-pointer touch-manipulation active:scale-95 flex items-center justify-center'),
  'PlanejamentoSemanal.tsx deve conter atalhos de horas com min-w-[34px] min-h-[34px]'
);
console.log('  ✅ MOB-UI-20: Controles do cronograma semanal e range slider otimizados para toque no celular');

console.log('\n🎉 TODOS OS TESTES DA FASE 18 PASSARAM COM SUCESSO!');
