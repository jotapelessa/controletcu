import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('🧪 Iniciando Verificação Contratual: Fase 19 — Auditoria Mobile PWA UI/UX...');

// =========================================================================
// TESTE 1: MOB-UI-21 em AnalisadorEditalTab.tsx
// =========================================================================
console.log('\n1. Verificando layout de ações no AnalisadorEditalTab.tsx...');
const editalSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'AnalisadorEditalTab.tsx'), 'utf8');

assert.ok(
  editalSrc.includes('flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-3 border-t border-[#1E293B]') &&
  editalSrc.includes('w-full sm:w-auto min-h-[42px]') &&
  editalSrc.includes('w-full sm:w-auto min-h-[44px]'),
  'AnalisadorEditalTab.tsx deve conter barra de ações responsiva em coluna reversa no mobile com botões de 42px e 44px'
);
console.log('  ✅ MOB-UI-21: Ações de edital configuradas com layout adaptativo e touch targets adequados');

// =========================================================================
// TESTE 2: MOB-UI-22 em ModalInstalarPWA.tsx
// =========================================================================
console.log('\n2. Verificando áreas táteis no ModalInstalarPWA.tsx...');
const pwaSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'ModalInstalarPWA.tsx'), 'utf8');

assert.ok(
  pwaSrc.includes('p-2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white bg-[#1E293B] cursor-pointer touch-manipulation active:scale-95'),
  'ModalInstalarPWA.tsx deve conter botão fechar com min-w-[38px] min-h-[38px]'
);
assert.ok(
  pwaSrc.includes('min-h-[34px] px-3 py-1.5 bg-[#C5A059]/20 hover:bg-[#C5A059]/30 text-[#C5A059] rounded-lg text-xs font-bold shrink-0 cursor-pointer touch-manipulation active:scale-95 flex items-center justify-center'),
  'ModalInstalarPWA.tsx deve conter botão de copiar URL com min-h-[34px]'
);
assert.ok(
  pwaSrc.includes('w-full sm:w-auto min-h-[42px] px-6 py-2.5 bg-[#1E293B] hover:bg-slate-700 text-xs font-mono font-bold text-white rounded-lg active:scale-95 cursor-pointer touch-manipulation flex items-center justify-center'),
  'ModalInstalarPWA.tsx deve conter botão Entendido com w-full no mobile e min-h-[42px]'
);
console.log('  ✅ MOB-UI-22: Botões de fechar, copiar URL e confirmação otimizados no modal de instalação');

// =========================================================================
// TESTE 3: MOB-UI-23 em SupabaseAuthModal.tsx
// =========================================================================
console.log('\n3. Verificando ergonomia no SupabaseAuthModal.tsx...');
const authSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'SupabaseAuthModal.tsx'), 'utf8');

assert.ok(
  authSrc.includes('absolute top-3 right-3 p-2 min-w-[38px] min-h-[38px] flex items-center justify-center text-[#64748B] hover:text-[#E2E8F0] rounded-lg hover:bg-[#1E293B] transition-colors cursor-pointer touch-manipulation active:scale-95'),
  'SupabaseAuthModal.tsx deve conter botão fechar com min-w-[38px] min-h-[38px]'
);
assert.ok(
  authSrc.includes('py-2 px-3 min-h-[38px] inline-flex items-center justify-center rounded-lg hover:bg-[#1E293B]/50 text-[#C5A059] font-medium transition-colors cursor-pointer touch-manipulation active:scale-95'),
  'SupabaseAuthModal.tsx deve conter alternador de autenticação com min-h-[38px] e touch-manipulation'
);
console.log('  ✅ MOB-UI-23: Botão fechar e alternador de autenticação devidamente ampliados para o polegar');

// =========================================================================
// TESTE 4: MOB-UI-24 em ModalIndexacaoAulas.tsx
// =========================================================================
console.log('\n4. Verificando abas no ModalIndexacaoAulas.tsx...');
const indexSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'ModalIndexacaoAulas.tsx'), 'utf8');

assert.ok(
  indexSrc.includes('flex border-b border-[#1E293B] bg-[#0C0E12]/30 px-3 sm:px-5 pt-2 sm:pt-3 gap-2 overflow-x-auto whitespace-nowrap no-scrollbar touch-pan-x') &&
  indexSrc.includes('min-h-[42px] pb-2.5 sm:pb-3 px-3.5 sm:px-4 text-xs font-bold transition-all flex items-center gap-2 border-b-2 cursor-pointer shrink-0 touch-manipulation active:scale-95'),
  'ModalIndexacaoAulas.tsx deve conter touch-pan-x e min-h-[42px] nas abas de indexação'
);
console.log('  ✅ MOB-UI-24: Abas de indexação configuradas com touch-pan-x e altura mínima ergonômica');

// =========================================================================
// TESTE 5: MOB-UI-25 em DashboardStats.tsx
// =========================================================================
console.log('\n5. Verificando abas do Cockpit em DashboardStats.tsx...');
const dashSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'DashboardStats.tsx'), 'utf8');

assert.ok(
  dashSrc.includes('min-h-[44px] px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition-all border-b-2 cursor-pointer shrink-0 touch-manipulation active:scale-95 flex items-center justify-center'),
  'DashboardStats.tsx deve conter abas do histórico com min-h-[44px] e touch-manipulation'
);
console.log('  ✅ MOB-UI-25: Seletor de abas do Cockpit histórico com touch targets confortáveis de 44px');

// =========================================================================
// TESTE 6: MOB-UI-26 em TopicosAulaVisualizador.tsx
// =========================================================================
console.log('\n6. Verificando acordeão e checkboxes em TopicosAulaVisualizador.tsx...');
const topicosSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'TopicosAulaVisualizador.tsx'), 'utf8');

assert.ok(
  topicosSrc.includes('min-h-[36px] py-1 inline-flex items-center gap-1.5 font-semibold transition-colors cursor-pointer text-left touch-manipulation active:scale-98'),
  'TopicosAulaVisualizador.tsx deve ter botão do acordeão com min-h-[36px]'
);
assert.ok(
  topicosSrc.includes('inline-flex items-center justify-center gap-1 min-h-[34px] min-w-[34px] px-2.5 py-1 text-xs text-slate-300 hover:text-[#C5A059] bg-[#1E293B]/80 hover:bg-[#1E293B] rounded-lg border border-[#2D3748] transition-all cursor-pointer font-sans touch-manipulation active:scale-95'),
  'TopicosAulaVisualizador.tsx deve ter botão de edição lápis com min-h-[34px] e min-w-[34px]'
);
assert.ok(
  topicosSrc.includes('w-5 h-5 sm:w-4 sm:h-4 mt-0.5 rounded bg-[#0C0E12] border-[#2D3748] text-[#C5A059] accent-[#C5A059] cursor-pointer shrink-0 touch-manipulation'),
  'TopicosAulaVisualizador.tsx deve ter checkboxes de leitura com w-5 h-5 no mobile'
);
console.log('  ✅ MOB-UI-26: Acordeão, botão de edição e checkboxes de subtópicos com ergonomia touch validada');

console.log('\n🎉 TODOS OS TESTES DA FASE 19 PASSARAM COM SUCESSO!');
