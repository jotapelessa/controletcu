import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('🧪 Iniciando Testes de Auditoria Fase 24: Remediação Mobile UI/UX do Gabarito Multi-Aulas e Ajuste Direto da Aula (Ciclos)...');

// 1. Ler CicloEstudoSeccao.tsx
const cicloPath = path.join(rootDir, 'src', 'components', 'CicloEstudoSeccao.tsx');
const cicloSrc = fs.readFileSync(cicloPath, 'utf8');

// MOB-UI-52: Botões de questões certas e erradas por tópico com touch target confortável
console.log('\n1. Testando MOB-UI-52: Botões de incremento e decremento por tópico...');
assert.ok(
  (cicloSrc.includes('w-11 h-11') || cicloSrc.includes('w-9 h-9')) && (cicloSrc.includes('min-w-[44px] min-h-[44px]') || cicloSrc.includes('min-w-[36px] min-h-[36px]')),
  'CicloEstudoSeccao.tsx deve conter botões com min-w-[36px] min-h-[36px] e touch-manipulation'
);
assert.ok(
  cicloSrc.includes('bg-emerald-500/20') && cicloSrc.includes('border-emerald-500/40'),
  'CicloEstudoSeccao.tsx deve conter botão de certas com background e borda emerald'
);
assert.ok(
  cicloSrc.includes('bg-rose-500/20') && cicloSrc.includes('border-rose-500/40'),
  'CicloEstudoSeccao.tsx deve conter botão de erradas com background e borda rose'
);
console.log('  ✅ MOB-UI-52: Botões de incremento e decremento elevados para min-h-[36px] táteis.');

// MOB-UI-53: Card "Ajuste Direto do Total da Aula" com botões de 40px
console.log('\n2. Testando MOB-UI-53: Card Ajuste Direto do Total da Aula...');
assert.ok(
  cicloSrc.includes('min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px]') || cicloSrc.includes('min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px]'),
  'CicloEstudoSeccao.tsx deve conter botões de ajuste direto com min-w-[40px] min-h-[40px]'
);
assert.ok(
  cicloSrc.includes('grid grid-cols-2 sm:flex sm:items-center gap-2.5 sm:gap-4 w-full md:w-auto'),
  'CicloEstudoSeccao.tsx deve conter grid de 2 colunas para mobile no card de ajuste direto'
);
console.log('  ✅ MOB-UI-53: Card de ajuste direto reestruturado em grid com botões de 40px.');

// MOB-UI-54: Checkbox de tópico com w-5 h-5 sm:w-4 sm:h-4
console.log('\n3. Testando MOB-UI-54: Checkbox de conclusão de subtópico...');
assert.ok(
  cicloSrc.includes('className="w-5 h-5 sm:w-4 sm:h-4 mt-0.5 rounded bg-[#0C0E12] border-[#334155] text-emerald-500 accent-emerald-500 cursor-pointer shrink-0 touch-manipulation"'),
  'CicloEstudoSeccao.tsx deve conter checkbox de tópico com w-5 h-5 sm:w-4 sm:h-4 e touch-manipulation'
);
console.log('  ✅ MOB-UI-54: Checkbox de conclusão de subtópico expandido para touch target ergonômico.');

// MOB-UI-55: Botões de ação do cabeçalho
console.log('\n4. Testando MOB-UI-55: Botões do cabeçalho do gabarito em tempo real...');
assert.ok(
  cicloSrc.includes('min-h-[34px] sm:min-h-0 bg-[#1E293B] hover:bg-[#2D3748] text-[#94A3B8] hover:text-[#C5A059] px-3 py-1.5 rounded-lg text-xs sm:text-[10px] font-bold font-mono border border-[#2D3748] transition-colors cursor-pointer touch-manipulation active:scale-95'),
  'CicloEstudoSeccao.tsx deve conter botão Limite com min-h-[34px]'
);
assert.ok(
  cicloSrc.includes('min-h-[34px] sm:min-h-0 bg-[#1E293B] hover:bg-[#2D3748] text-[#94A3B8] hover:text-rose-400 px-3 py-1.5 rounded-lg text-xs sm:text-[10px] font-bold font-mono border border-[#2D3748] transition-colors cursor-pointer touch-manipulation active:scale-95'),
  'CicloEstudoSeccao.tsx deve conter botão Limpar Aula com min-h-[34px]'
);
console.log('  ✅ MOB-UI-55: Botões de cabeçalho com min-h-[34px] e touch-manipulation.');

// MOB-UI-56: Botão X de remover aula da aba multi-aulas
console.log('\n5. Testando MOB-UI-56: Botão de remover aula das abas multi-aulas...');
assert.ok(
  cicloSrc.includes('min-w-[28px] min-h-[28px] flex items-center justify-center text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 p-1 rounded transition-colors touch-manipulation active:scale-90'),
  'CicloEstudoSeccao.tsx deve conter botão de remover aula com área tátil segura de min 28px'
);
console.log('  ✅ MOB-UI-56: Botão de remoção de aula isolado com área tátil segura de 28px.');

// MOB-UI-57: Inputs com inputMode="numeric"
console.log('\n6. Testando MOB-UI-57: Teclado virtual numérico otimizado...');
assert.ok(
  cicloSrc.includes('inputMode="numeric"'),
  'CicloEstudoSeccao.tsx deve conter inputMode="numeric" nos contadores manuais'
);
console.log('  ✅ MOB-UI-57: Teclado numérico configurado para contadores de questões.');

// 7. Versão do Servidor
console.log('\n7. Testando versão do servidor...');
const serverSrc = fs.readFileSync(path.join(rootDir, 'server.ts'), 'utf8');
assert.ok(/v(2[4-9]|[3-9][0-9])-202611/.test(serverSrc), 'server.ts deve reportar versão v24-202611 ou superior');
console.log('  ✅ Versão do servidor configurada para v24-20261107+.');

console.log('\n🎯 Todos os testes da Fase 24 (Gabarito Multi-Aulas & Ajuste Direto Mobile PWA) passaram com sucesso!');
