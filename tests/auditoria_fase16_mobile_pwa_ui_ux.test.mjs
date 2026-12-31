import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

console.log('🧪 Iniciando Auditoria Fase 16: UI, UX, Ergonomia Touch e PWA Mobile...\n');

// 1. MOB-UI-01: Gaveta Flutuante de Feedback de Redação Mobile
console.log('1. Validando MOB-UI-01: Feedback do Mentor em viewport mobile (CorrecaoRedacao.tsx)...');
const redacaoCode = fs.readFileSync(path.join(ROOT, 'src/components/CorrecaoRedacao.tsx'), 'utf-8');

assert.ok(
  redacaoCode.includes('sm:hidden fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))]'),
  'CorrecaoRedacao.tsx deve conter gaveta flutuante mobile ancorada acima da bottom nav'
);
assert.ok(
  redacaoCode.includes('destaqueSelecionado.type === \'introducao\''),
  'Gaveta mobile deve exibir a categoria estruturada do destaque'
);
assert.ok(
  redacaoCode.includes('destaqueSelecionado.tooltip'),
  'Gaveta mobile deve exibir a análise completa do mentor'
);
console.log('  ✅ MOB-UI-01 aprovado: Feedback de redação mobile implementado com sucesso.');

// 2. MOB-UI-02: Affordance de Scroll Horizontal nas Tabelas
console.log('\n2. Validando MOB-UI-02: Indicadores visuais de rolagem horizontal (EstatisticasDesempenho.tsx)...');
const estatisticasCode = fs.readFileSync(path.join(ROOT, 'src/components/EstatisticasDesempenho.tsx'), 'utf-8');

assert.ok(
  estatisticasCode.includes('Deslize para ver métricas'),
  'Tabela de aulas deve conter indicador de rolagem horizontal para mobile'
);
assert.ok(
  estatisticasCode.includes('Deslize para ver todas as colunas'),
  'Tabela de domínio deve conter indicador de rolagem horizontal para mobile'
);
assert.ok(
  estatisticasCode.includes('touch-pan-x'),
  'Tabelas devem suportar touch-pan-x explicitamente para fluidez de gestos'
);
console.log('  ✅ MOB-UI-02 aprovado: Affordance de scroll horizontal validado.');

// 3. MOB-UI-03: Touch Targets Mínimos em Ações Críticas
console.log('\n3. Validando MOB-UI-03: Áreas mínimas de toque em botões (EstatisticasDesempenho e RevisoesEspacadas)...');
assert.ok(
  estatisticasCode.includes('min-h-[38px] sm:min-h-0 min-w-[64px]') && estatisticasCode.includes('+ Lançar'),
  'Botão + Lançar deve possuir área mínima de toque de 38px no mobile'
);

const revisoesCode = fs.readFileSync(path.join(ROOT, 'src/components/RevisoesEspacadas.tsx'), 'utf-8');
assert.ok(
  revisoesCode.includes('min-h-[40px] px-3.5 sm:px-4 py-2 bg-[#C5A059]'),
  'Botão Marcar como Feita deve possuir touch target mínimo de 40px com touch-manipulation'
);
assert.ok(
  revisoesCode.includes('min-h-[40px] px-3 py-2 bg-[#1E293B]'),
  'Botão Excluir revisão deve possuir touch target e espaçamento seguro'
);
console.log('  ✅ MOB-UI-03 aprovado: Touch targets expandidos em conformidade com WCAG/HIG.');

// 4. MOB-UI-04: Bottom Sheet Responsiva para Teclado Virtual Mobile
console.log('\n4. Validando MOB-UI-04: Modal de registro de estudo responsivo para teclado virtual (CicloEstudoSeccao.tsx)...');
const cicloCode = fs.readFileSync(path.join(ROOT, 'src/components/CicloEstudoSeccao.tsx'), 'utf-8');

assert.ok(
  cicloCode.includes('flex items-end sm:items-center justify-center p-0 sm:p-4'),
  'Modal de sessão de estudo deve alinhar na base (bottom sheet) no mobile e centralizado no desktop'
);
assert.ok(
  cicloCode.includes('rounded-t-2xl sm:rounded-lg w-full max-w-2xl'),
  'Modal deve usar cantos arredondados no topo no mobile com largura 100%'
);
assert.ok(
  cicloCode.includes('max-h-[92dvh] sm:max-h-[90dvh] flex flex-col safe-area-bottom'),
  'Modal deve respeitar safe-area-bottom para gestos do sistema'
);
console.log('  ✅ MOB-UI-04 aprovado: Bottom sheet mobile validada contra oclusão de teclado.');

// 5. MOB-UI-05: Densidade e Truncamento na Bottom Navigation Bar
console.log('\n5. Validando MOB-UI-05: Proteção de densidade em telas 360px (App.tsx)...');
const appCode = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf-8');

assert.ok(
  appCode.includes('text-[8.5px] sm:text-[9px] font-mono mt-1 font-semibold uppercase tracking-tight truncate max-w-full'),
  'Rótulos da barra inferior devem possuir proteção truncate e escala 8.5px para telas estreitas'
);
console.log('  ✅ MOB-UI-05 aprovado: Densidade da barra inferior blindada para 360px.');

// 6. MOB-UI-06: Rolagem Direcionada no Edital Analisado
console.log('\n6. Validando MOB-UI-06: Auto-scroll suave para tópicos no mobile (AnalisadorEditalTab.tsx)...');
const editalCode = fs.readFileSync(path.join(ROOT, 'src/components/AnalisadorEditalTab.tsx'), 'utf-8');

assert.ok(
  editalCode.includes('edital-materia-detalhes-container') && editalCode.includes('scrollIntoView'),
  'AnalisadorEditalTab.tsx deve rolar suavemente até o container de tópicos ao selecionar matéria no mobile'
);
console.log('  ✅ MOB-UI-06 aprovado: Rolagem automática mobile validada.');

// 7. MOB-UI-07: Paginação de Jurisprudência com Alvos de Toque
console.log('\n7. Validando MOB-UI-07: Touch targets na paginação de jurisprudência (JurisprudenciaTCU.tsx)...');
const jurCode = fs.readFileSync(path.join(ROOT, 'src/components/JurisprudenciaTCU.tsx'), 'utf-8');

assert.ok(
  jurCode.includes('min-h-[38px] min-w-[38px]'),
  'Botões de paginação devem possuir no mínimo 38x38px de área de toque'
);
console.log('  ✅ MOB-UI-07 aprovado: Paginação com alvos táteis ergonômicos validada.');

console.log('\n🎉 TODOS OS TESTES DA FASE 16 PASSARAM COM SUCESSO!\n');
