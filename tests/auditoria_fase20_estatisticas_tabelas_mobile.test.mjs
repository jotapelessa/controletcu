import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('--- INICIANDO TESTES DA FASE 20: AUDITORIA E REMEDIAÇÃO DA ABA ESTATÍSTICAS E TABELAS DE MATÉRIAS ---');

const estatisticasSrc = fs.readFileSync(path.join(rootDir, 'src/components/EstatisticasDesempenho.tsx'), 'utf8');

// 1. MOB-UI-27: Botão de Tópicos por Aula com min-h móvel e active:scale-95
console.log('1. Testando botão de tópicos por aula (MOB-UI-27)...');
assert.ok(
  estatisticasSrc.includes('min-h-[32px] sm:min-h-0 touch-manipulation active:scale-95'),
  'Botão de tópicos deve possuir min-h-[32px] sm:min-h-0 e active:scale-95 para touch'
);
console.log('  ✅ MOB-UI-27 aprovado: botão de tópicos ergonômico');

// 2. MOB-UI-28: Dual-View de Flashcards (Cards móveis + Tabela desktop)
console.log('2. Testando Dual-View da tabela de flashcards (MOB-UI-28)...');
assert.ok(
  estatisticasSrc.includes('id="flashcards-mobile-cards"'),
  'Deve conter visualização mobile de cards para flashcards'
);
assert.ok(
  estatisticasSrc.includes('id="flashcards-desktop-table"'),
  'Deve conter container desktop isolado para a tabela de flashcards'
);
assert.ok(
  estatisticasSrc.includes('md:hidden') && estatisticasSrc.includes('hidden md:block overflow-x-auto touch-pan-x'),
  'Deve chavear via breakpoint md:hidden / hidden md:block'
);
console.log('  ✅ MOB-UI-28 aprovado: Dual-View implementado com cards móveis e tabela desktop');

// 3. MOB-UI-29: Barra de Filtros responsiva com min-h e empilhamento móvel
console.log('3. Testando barra de filtros e ações (MOB-UI-29)...');
assert.ok(
  estatisticasSrc.includes('min-h-[42px] sm:min-h-0') && estatisticasSrc.includes('min-h-[38px] px-3.5 py-1.5'),
  'Filtros devem conter min-h-[42px] em inputs/selects e min-h-[38px] nos botões'
);
assert.ok(
  estatisticasSrc.includes('flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shadow-sm'),
  'Barra de filtros deve usar flex-col no mobile e flex-row no desktop'
);
console.log('  ✅ MOB-UI-29 aprovado: filtros e botões com empilhamento flexível e touch targets');

// 4. MOB-UI-30: Sub-abas com min-h-[44px] e touch-pan-x
console.log('4. Testando sub-abas superiores (MOB-UI-30)...');
assert.ok(
  estatisticasSrc.includes('touch-pan-x') && estatisticasSrc.includes('min-h-[44px] px-4 sm:px-5 py-2.5 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2.5'),
  'Sub-abas de estatísticas devem possuir min-h-[44px], touch-manipulation e touch-pan-x'
);
console.log('  ✅ MOB-UI-30 aprovado: sub-abas com 44px de altura e rolagem tátil suave');

// 5. MOB-UI-31: Cabeçalho do Accordion de Matérias semântico
console.log('5. Testando semântica e ergonomia do accordion de matérias (MOB-UI-31)...');
assert.ok(
  estatisticasSrc.includes('role="button"') && estatisticasSrc.includes('aria-expanded={isAberta}') && estatisticasSrc.includes('active:scale-[0.99]'),
  'Cabeçalho do accordion deve possuir role="button", aria-expanded e active:scale-[0.99]'
);
console.log('  ✅ MOB-UI-31 aprovado: cabeçalho acessível e com feedback tátil');

// 6. MOB-UI-32: Inputs numéricos de meta e ritmo com inputMode="numeric" e min-h-[38px]
console.log('6. Testando inputs numéricos móveis (MOB-UI-32)...');
assert.ok(
  estatisticasSrc.includes('inputMode="numeric"') && estatisticasSrc.includes('min-h-[38px] p-2 bg-[#0C0E12]'),
  'Inputs numéricos devem possuir inputMode="numeric" e min-h-[38px]'
);
console.log('  ✅ MOB-UI-32 aprovado: inputs numéricos ergonômicos');

// 7. MOB-UI-33: Truncamento flexível no grid de matérias
console.log('7. Testando flexibilidade de texto no grid de cobertura (MOB-UI-33)...');
assert.ok(
  estatisticasSrc.includes('flex items-center gap-2 min-w-0 flex-1 mr-2'),
  'Grid de matérias deve usar flex-1 min-w-0 para evitar corte artificial'
);
console.log('  ✅ MOB-UI-33 aprovado: nomes de disciplinas fluídos');

console.log('\n🎉 TODOS OS 7 TESTES DA FASE 20 FORAM APROVADOS COM SUCESSO!\n');
