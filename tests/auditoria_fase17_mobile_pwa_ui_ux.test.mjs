import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('🧪 Iniciando Verificação Contratual: Fase 17 — Auditoria Mobile PWA UI/UX...');

// =========================================================================
// TESTE 1: MOB-UI-08 & MOB-UI-09 em CicloEstudoSeccao.tsx
// =========================================================================
console.log('\n1. Verificando ergonomia touch e segmented control em CicloEstudoSeccao.tsx...');
const cicloSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'CicloEstudoSeccao.tsx'), 'utf8');

// MOB-UI-08: Botões + / - com touch targets ampliados (min 32px e touch-manipulation)
assert.ok(
  (cicloSrc.includes('w-8 h-8 sm:w-7 sm:h-7 min-w-[32px] min-h-[32px]') || cicloSrc.includes('min-w-[40px] min-h-[40px]') || cicloSrc.includes('min-w-[44px] min-h-[44px]')) &&
  cicloSrc.includes('touch-manipulation') &&
  (cicloSrc.includes('active:scale-95') || cicloSrc.includes('active:scale-90')),
  'CicloEstudoSeccao.tsx deve conter botões de + e - com dimensão mínima ergonômica (w-8 h-8 / min-w-[32px]) e touch-manipulation'
);
console.log('  ✅ MOB-UI-08: Botões de ajuste rápido (+/-) possuem touch targets adequados');

// MOB-UI-09: Segmented control adaptativo no timer livre vs regressivo
assert.ok(
  cicloSrc.includes('grid grid-cols-2 sm:flex space-x-0 sm:space-x-1 gap-1 sm:gap-0 bg-[#0C0E12] p-1 rounded-lg border border-[#1E293B] shrink-0 w-full sm:w-auto') &&
  cicloSrc.includes('min-h-[38px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-md text-xs font-semibold tracking-wide transition-all cursor-pointer flex items-center justify-center text-center touch-manipulation active:scale-98'),
  'CicloEstudoSeccao.tsx deve conter alternador de timer com grid-cols-2 responsivo e min-h-[38px]'
);
console.log('  ✅ MOB-UI-09: Segmented control do cronômetro devidamente responsivo para telas estreitas');

// =========================================================================
// TESTE 2: MOB-UI-10 em SimuladosBanca.tsx
// =========================================================================
console.log('\n2. Verificando erradicação de iOS auto-zoom em SimuladosBanca.tsx...');
const simuladosSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'SimuladosBanca.tsx'), 'utf8');

assert.ok(
  simuladosSrc.includes('className="w-full bg-[#1E293B]/70 border border-[#2D3748] rounded p-1.5 min-h-[38px] text-base sm:text-xs text-center font-mono font-bold text-white focus:border-[#C5A059] outline-none"'),
  'SimuladosBanca.tsx deve ter inputs de Questoes com text-base sm:text-xs e min-h-[38px]'
);
assert.ok(
  simuladosSrc.includes('className="w-full bg-[#1E293B]/70 border border-[#2D3748] rounded p-1.5 min-h-[38px] text-base sm:text-xs text-center font-mono font-bold text-emerald-400 focus:border-[#C5A059] outline-none"'),
  'SimuladosBanca.tsx deve ter inputs de Acertos com text-base sm:text-xs e min-h-[38px]'
);
console.log('  ✅ MOB-UI-10: Inputs de matérias em SimuladosBanca protegidos contra auto-zoom no iOS');

// =========================================================================
// TESTE 3: MOB-UI-11 em CursosEstrategia.tsx
// =========================================================================
console.log('\n3. Verificando select e botões de ação em CursosEstrategia.tsx...');
const cursosSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'CursosEstrategia.tsx'), 'utf8');

assert.ok(
  cursosSrc.includes('className="w-full bg-[#1E293B] border border-[#2D3748] rounded px-2.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-base sm:text-xs text-[#E2E8F0] outline-none focus:border-[#C5A059] font-sans"'),
  'CursosEstrategia.tsx deve usar text-base sm:text-xs min-h-[40px] no select de status'
);
assert.ok(
  cursosSrc.includes('min-h-[40px] sm:min-h-[34px] bg-[#1E293B]') &&
  cursosSrc.includes('min-h-[40px] sm:min-h-[34px] bg-[#C5A059]'),
  'CursosEstrategia.tsx deve ter botões de ação com min-h-[40px] sm:min-h-[34px]'
);
console.log('  ✅ MOB-UI-11: Select de status de aula e botões Salvar/Cancelar com ergonomia otimizada');

// =========================================================================
// TESTE 4: MOB-UI-12 em GuiaEstudos.tsx
// =========================================================================
console.log('\n4. Verificando botão Voltar ao Painel em GuiaEstudos.tsx...');
const guiaSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'GuiaEstudos.tsx'), 'utf8');

assert.ok(
  guiaSrc.includes('min-h-[40px] touch-manipulation active:scale-95') &&
  guiaSrc.includes('id="guia-voltar-painel"'),
  'GuiaEstudos.tsx deve ter botão voltar com min-h-[40px] e touch-manipulation'
);
console.log('  ✅ MOB-UI-12: Botão Voltar ao Painel em GuiaEstudos com área de toque de 40px');

// =========================================================================
// TESTE 5: MOB-UI-13 em DadosEBackup.tsx
// =========================================================================
console.log('\n5. Verificando slider de metas em DadosEBackup.tsx...');
const dadosSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'DadosEBackup.tsx'), 'utf8');

assert.ok(
  dadosSrc.includes('touch-pan-x') &&
  dadosSrc.includes('min-h-[40px] sm:min-h-0'),
  'DadosEBackup.tsx deve configurar range input com touch-pan-x e min-h-[40px]'
);
console.log('  ✅ MOB-UI-13: Range slider de metas de assertividade com touch-pan-x e touch area estendida');

// =========================================================================
// TESTE 6: MOB-UI-14 em ModalEditarTopicosAula.tsx
// =========================================================================
console.log('\n6. Verificando ordenação e campos no ModalEditarTopicosAula.tsx...');
const modalTopicosSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'ModalEditarTopicosAula.tsx'), 'utf8');

assert.ok(
  modalTopicosSrc.includes('min-w-[30px] min-h-[30px] sm:min-w-[22px] sm:min-h-[22px]') &&
  modalTopicosSrc.includes('ArrowUp size={13}') &&
  modalTopicosSrc.includes('ArrowDown size={13}'),
  'ModalEditarTopicosAula.tsx deve conter botões de ordenação com min-w-[30px] min-h-[30px] e ícones tamanho 13'
);
assert.ok(
  modalTopicosSrc.includes('min-h-[36px] sm:min-h-0 text-base sm:text-xs text-white focus:border-[#C5A059] outline-none'),
  'ModalEditarTopicosAula.tsx deve conter inputs protegidos contra auto-zoom no iOS'
);
assert.ok(
  modalTopicosSrc.includes('min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 flex items-center justify-center text-slate-500 hover:text-rose-400'),
  'ModalEditarTopicosAula.tsx deve conter botão de excluir tópico com touch target de 36px'
);
console.log('  ✅ MOB-UI-14: Controles de subtópicos com botões confortáveis e inputs sem zoom no iOS');

console.log('\n🎉 TODOS OS TESTES DA FASE 17 PASSARAM COM SUCESSO!');
