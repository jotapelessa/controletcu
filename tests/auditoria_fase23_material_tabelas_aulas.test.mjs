import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('🧪 Iniciando Testes de Auditoria Fase 23: Remediação Mobile UI/UX das Tabelas de Aulas e Abas (Material)...');

// 1. Ler CursosEstrategia.tsx
const cursosPath = path.join(rootDir, 'src', 'components', 'CursosEstrategia.tsx');
const cursosSrc = fs.readFileSync(cursosPath, 'utf8');

// MOB-UI-46: Checkbox de seleção de aula em lote com w-5 h-5 sm:w-4 sm:h-4
console.log('\n1. Testando MOB-UI-46: Checkbox individual em lote...');
assert.ok(
  cursosSrc.includes('className="w-5 h-5 sm:w-4 sm:h-4 rounded bg-[#0C0E12] border-[#2D3748] text-[#C5A059] focus:ring-[#C5A059]/30 focus:ring-offset-[#0C0E12] accent-[#C5A059] cursor-pointer touch-manipulation"'),
  'CursosEstrategia.tsx deve conter checkbox de lote individual com w-5 h-5 sm:w-4 sm:h-4 e touch-manipulation'
);
console.log('  ✅ MOB-UI-46: Checkboxes de seleção em lote com touch target ampliado.');

// MOB-UI-48: Ações rápidas de aula sem tópicos
console.log('\n2. Testando MOB-UI-48: Ações rápidas de aula sem tópicos...');
assert.ok(
  cursosSrc.includes('min-h-[32px] sm:min-h-0 px-2.5 py-1 text-xs sm:text-[11px] bg-[#1E293B]/70 hover:bg-[#1E293B] border border-[#2D3748] rounded text-[#C5A059] font-medium transition-all cursor-pointer inline-flex items-center gap-1.5 touch-manipulation active:scale-95'),
  'CursosEstrategia.tsx deve conter botão tátil "Indexar tópicos" para aulas sem tópicos'
);
assert.ok(
  cursosSrc.includes('min-h-[32px] sm:min-h-0 px-2.5 py-1 text-xs sm:text-[11px] bg-[#1E293B]/70 hover:bg-[#1E293B] border border-[#2D3748] rounded text-[#94A3B8] hover:text-white font-medium transition-all cursor-pointer inline-flex items-center gap-1.5 touch-manipulation active:scale-95'),
  'CursosEstrategia.tsx deve conter botão tátil "+ Cadastrar Tópicos" para aulas sem tópicos'
);
console.log('  ✅ MOB-UI-48: Ações rápidas de aulas sem tópicos elevadas para min-h-[32px] táteis.');

// MOB-UI-49: Botão de expandir tópicos indexados
console.log('\n3. Testando MOB-UI-49: Botão de expandir tópicos da aula...');
assert.ok(
  cursosSrc.includes('min-h-[32px] sm:min-h-0 py-1 px-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#C5A059] hover:text-[#C5A059]/80 transition-colors cursor-pointer touch-manipulation active:scale-95'),
  'CursosEstrategia.tsx deve conter botão de expandir tópicos com min-h-[32px]'
);
console.log('  ✅ MOB-UI-49: Alternador de tópicos com preenchimento tátil vertical.');

// MOB-UI-50: Barra de Abas Rápidas Deslizantes por Disciplina
console.log('\n4. Testando MOB-UI-50: Abas rápidas deslizantes por disciplina...');
assert.ok(
  cursosSrc.includes('id="courses-subject-tabs"'),
  'CursosEstrategia.tsx deve conter barra deslizante de abas id="courses-subject-tabs"'
);
assert.ok(
  cursosSrc.includes('overflow-x-auto whitespace-nowrap no-scrollbar py-1 px-1 touch-pan-x'),
  'CursosEstrategia.tsx deve conter classes de rolagem horizontal fluida touch-pan-x'
);
console.log('  ✅ MOB-UI-50: Barra de abas horizontais deslizantes por disciplina validada.');

// 2. Ler ModalEditarTopicosAula.tsx
const modalEditPath = path.join(rootDir, 'src', 'components', 'ModalEditarTopicosAula.tsx');
const modalEditSrc = fs.readFileSync(modalEditPath, 'utf8');

// MOB-UI-47: Botão de fechar (X) >= 44x44px
console.log('\n5. Testando MOB-UI-47: Botões de fechar dos modais...');
assert.ok(
  modalEditSrc.includes('min-w-[44px] min-h-[44px] flex items-center justify-center p-2 text-slate-400 hover:text-white hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer shrink-0 touch-manipulation active:scale-95'),
  'ModalEditarTopicosAula.tsx deve conter botão de fechar com min-w-[44px] e min-h-[44px]'
);

// 3. Ler ModalIndexacaoAulas.tsx
const modalIndexPath = path.join(rootDir, 'src', 'components', 'ModalIndexacaoAulas.tsx');
const modalIndexSrc = fs.readFileSync(modalIndexPath, 'utf8');
assert.ok(
  modalIndexSrc.includes('min-w-[44px] min-h-[44px] flex items-center justify-center p-2 text-[#64748B] hover:text-white hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer shrink-0 touch-manipulation active:scale-95'),
  'ModalIndexacaoAulas.tsx deve conter botão de fechar com min-w-[44px] e min-h-[44px]'
);
console.log('  ✅ MOB-UI-47: Botões de fechar dos modais com touch target mínimo de 44x44px.');

// MOB-UI-51: Inputs de página com inputMode="numeric"
console.log('\n6. Testando MOB-UI-51: Inputs de páginas com inputMode="numeric"...');
assert.ok(
  modalEditSrc.includes('inputMode="numeric"'),
  'ModalEditarTopicosAula.tsx deve conter inputMode="numeric" nos inputs de páginas'
);
console.log('  ✅ MOB-UI-51: Teclado numérico otimizado para preenchimento de páginas.');

// 7. Versão do Servidor
console.log('\n7. Testando versão do servidor...');
const serverSrc = fs.readFileSync(path.join(rootDir, 'server.ts'), 'utf8');
assert.ok(/v(2[3-9]|[3-9][0-9])-202611/.test(serverSrc), 'server.ts deve reportar versão v23-202611 ou superior');
console.log('  ✅ Versão do servidor configurada para v23-20261107+.');

console.log('\n🎯 Todos os testes da Fase 23 (Tabelas de Aulas & Abas Mobile PWA) passaram com sucesso!');
