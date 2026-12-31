import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('🧪 Iniciando Testes de Auditoria Fase 22: Remediação Mobile UI/UX na Aba Material (CursosEstrategia.tsx)...');

// 1. Ler CursosEstrategia.tsx
const cursosPath = path.join(rootDir, 'src', 'components', 'CursosEstrategia.tsx');
const cursosSrc = fs.readFileSync(cursosPath, 'utf8');

// MOB-UI-40: Checkbox de Subtópicos com Touch Target Mínimo (w-5 h-5 sm:w-4 sm:h-4)
console.log('\n1. Testando MOB-UI-40: Checkboxes de conclusão de subtópicos...');
assert.ok(
  cursosSrc.includes('w-5 h-5 sm:w-4 sm:h-4 mt-0.5 rounded bg-[#0C0E12] border-[#2D3748] text-[#C5A059] accent-[#C5A059] cursor-pointer touch-manipulation shrink-0'),
  'CursosEstrategia.tsx deve conter checkbox de subtópico com w-5 h-5 sm:w-4 sm:h-4 e touch-manipulation'
);
console.log('  ✅ MOB-UI-40: Checkboxes dimensionados com área de toque mínima para polegares.');

// MOB-UI-41: Botões "Editar Índices" e "Editar" do sub-painel de tópicos
console.log('\n2. Testando MOB-UI-41: Botões de edição de tópicos com altura tátil ergonômica...');
assert.ok(
  cursosSrc.includes('min-h-[32px] sm:min-h-0 inline-flex items-center gap-1 text-xs sm:text-[11px] text-slate-300 sm:text-slate-400 hover:text-[#C5A059] bg-[#1E293B]/80 sm:bg-[#1E293B]/60 hover:bg-[#1E293B] px-2.5 py-1 sm:px-2 sm:py-0.5 rounded border border-[#2D3748] transition-all cursor-pointer font-sans touch-manipulation active:scale-95'),
  'CursosEstrategia.tsx deve conter botão "Editar Índices" com min-h-[32px]'
);
assert.ok(
  cursosSrc.includes('min-h-[30px] sm:min-h-0 inline-flex items-center gap-1 text-xs sm:text-[10px] text-slate-300 sm:text-slate-400 hover:text-[#C5A059] bg-[#1E293B] px-2 py-1 sm:px-1.5 sm:py-0.5 rounded border border-[#2D3748] cursor-pointer touch-manipulation active:scale-95'),
  'CursosEstrategia.tsx deve conter botão "Editar" de tópicos com min-h-[30px]'
);
console.log('  ✅ MOB-UI-41: Botões de edição de subtópicos ampliados com touch-manipulation e active:scale-95.');

// MOB-UI-42: Botão "Editar" da aula
console.log('\n3. Testando MOB-UI-42: Botão Editar da linha da aula...');
assert.ok(
  cursosSrc.includes('min-h-[36px] sm:min-h-0 px-3 py-1.5 sm:py-1 bg-[#1E293B] hover:bg-[#1E293B]/80 hover:text-[#C5A059] border border-[#2D3748] rounded text-xs font-semibold text-[#94A3B8] transition-all font-sans cursor-pointer touch-manipulation active:scale-95 inline-flex items-center justify-center'),
  'CursosEstrategia.tsx deve conter botão Editar de aula com min-h-[36px] e touch-manipulation'
);
console.log('  ✅ MOB-UI-42: Botão Editar da aula elevado para min-h-[36px].');

// MOB-UI-43: Botões do cabeçalho de acordeão ("Indexar Conteúdo" e "Gerenciar")
console.log('\n4. Testando MOB-UI-43: Botões do cabeçalho de matéria...');
assert.ok(
  cursosSrc.includes('min-h-[36px] sm:min-h-0 px-3 py-1.5 rounded text-xs sm:text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer border bg-[#1E293B] border-[#2D3748] text-[#C5A059] hover:bg-[#C5A059]/10 hover:border-[#C5A059]/40 shadow-sm shrink-0 touch-manipulation active:scale-95'),
  'CursosEstrategia.tsx deve conter botão "Indexar Conteúdo" com min-h-[36px]'
);
assert.ok(
  cursosSrc.includes('min-h-[36px] sm:min-h-0 px-3 py-1.5 rounded text-xs sm:text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer border shrink-0 touch-manipulation active:scale-95'),
  'CursosEstrategia.tsx deve conter botão "Gerenciar" com min-h-[36px]'
);
console.log('  ✅ MOB-UI-43: Botões do cabeçalho de acordeão ampliados para evitar fechamento acidental.');

// MOB-UI-44: Barra de ações em lote e filtros de professores
console.log('\n5. Testando MOB-UI-44: Ações em lote e pílulas de professor...');
assert.ok(
  cursosSrc.includes('min-h-[34px] sm:min-h-0 px-3 py-1.5 sm:px-2.5 sm:py-1 bg-[#1E293B] hover:bg-[#1E293B]/80 text-white border border-[#2D3748] rounded text-xs sm:text-[11px] font-bold transition-all cursor-pointer touch-manipulation active:scale-95'),
  'CursosEstrategia.tsx deve conter ações em lote com min-h-[34px] e touch-manipulation'
);
assert.ok(
  cursosSrc.includes('min-h-[34px] sm:min-h-0 px-3 py-1.5 sm:px-2.5 sm:py-1 rounded text-xs font-semibold transition-all cursor-pointer touch-manipulation active:scale-95'),
  'CursosEstrategia.tsx deve conter pílulas de filtro de professor com min-h-[34px]'
);
console.log('  ✅ MOB-UI-44: Botões de lote e chips de filtro de professor com min-h-[34px].');

// MOB-UI-45: Inputs no editor inline com inputMode apropriado
console.log('\n6. Testando MOB-UI-45: Teclado virtual otimizado no editor inline...');
assert.ok(cursosSrc.includes('inputMode="decimal"'), 'Editor inline deve conter inputMode="decimal" para horas');
assert.ok(cursosSrc.includes('inputMode="numeric"'), 'Editor inline deve conter inputMode="numeric" para questões/acertos/erros');
console.log('  ✅ MOB-UI-45: Teclado virtual numérico e decimal configurado.');

// 7. Servidor versão v22-20261107 ou superior
console.log('\n7. Testando versão do servidor...');
const serverSrc = fs.readFileSync(path.join(rootDir, 'server.ts'), 'utf8');
assert.ok(/v(2[2-9]|[3-9][0-9])-202611/.test(serverSrc), 'server.ts deve reportar versão v22-202611 ou superior');
console.log('  ✅ Versão do servidor configurada para v22-20261107+.');

console.log('\n🎯 Todos os testes da Fase 22 (Material / Cursos Mobile PWA) passaram com sucesso!');
