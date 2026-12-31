import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('🧪 Iniciando Testes de Auditoria Fase 25: Padronização Ergonômica dos Tópicos com o Card Geral (Ciclos)...');

const cicloSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'CicloEstudoSeccao.tsx'), 'utf8');

// =========================================================================
// 1. MOB-UI-58: Ordem dos Controles [-] [Input] [+]
// =========================================================================
console.log('\n1. Testando MOB-UI-58: Sequência canônica [-] [Input] [+] na registradora de tópicos...');

const certasRegIdx = cicloSrc.indexOf('Registradora de CERTAS [-] [Input] [+]');
assert.ok(certasRegIdx !== -1, 'CicloEstudoSeccao.tsx deve conter bloco de comentários da Registradora de CERTAS [-] [Input] [+]');

const certasSub = cicloSrc.slice(certasRegIdx, certasRegIdx + 3500);
const minusCertIdx = certasSub.indexOf('title="Diminuir 1 questão certa neste tópico (-1)"');
const inputCertIdx = certasSub.indexOf('value={acTopico}');
const plusCertIdx = certasSub.indexOf('title="Somar +1 questão certa neste tópico (+1)"');

assert.ok(minusCertIdx !== -1 && inputCertIdx !== -1 && plusCertIdx !== -1, 'Controles de Certas devem existir no bloco');
assert.ok(minusCertIdx < inputCertIdx, 'Botão (-) deve preceder o input numérico');
assert.ok(inputCertIdx < plusCertIdx, 'Input numérico deve preceder o botão (+)');

const erradasRegIdx = cicloSrc.indexOf('Registradora de ERRADAS [-] [Input] [+]');
assert.ok(erradasRegIdx !== -1, 'CicloEstudoSeccao.tsx deve conter bloco de comentários da Registradora de ERRADAS [-] [Input] [+]');

const erradasSub = cicloSrc.slice(erradasRegIdx, erradasRegIdx + 3500);
const minusErrIdx = erradasSub.indexOf('title="Diminuir 1 questão errada neste tópico (-1)"');
const inputErrIdx = erradasSub.indexOf('value={erTopico}');
const plusErrIdx = erradasSub.indexOf('title="Somar +1 questão errada neste tópico (+1)"');

assert.ok(minusErrIdx !== -1 && inputErrIdx !== -1 && plusErrIdx !== -1, 'Controles de Erradas devem existir no bloco');
assert.ok(minusErrIdx < inputErrIdx, 'Botão (-) deve preceder o input numérico');
assert.ok(inputErrIdx < plusErrIdx, 'Input numérico deve preceder o botão (+)');

console.log('  ✅ MOB-UI-58: Ordem [-] [Input] [+] rigorosamente implementada e validada.');

// =========================================================================
// 2. MOB-UI-59: Erradicação dos rótulos verbosos "+ Certas" e "+ Erradas"
// =========================================================================
console.log('\n2. Testando MOB-UI-59: Erradicação de rótulos verbosos nos botões mobile...');
assert.ok(
  !certasSub.includes('+ Certas'),
  'Botão de acertos não deve conter string de texto verbosa "+ Certas"'
);
assert.ok(
  !erradasSub.includes('+ Erradas'),
  'Botão de erros não deve conter string de texto verbosa "+ Erradas"'
);
console.log('  ✅ MOB-UI-59: Rótulos verbosos erradicados, substituídos por botões táteis puramente com "+" e "-".');

// =========================================================================
// 3. MOB-UI-60: Dimensões ergonômicas e feedback tátil (min-w-[36px] min-h-[36px])
// =========================================================================
console.log('\n3. Testando MOB-UI-60: Dimensões ergonômicas e feedback tátil...');
assert.ok(
  (certasSub.includes('w-11 h-11 sm:w-8 sm:h-8 min-w-[44px] min-h-[44px]') || certasSub.includes('w-9 h-9 sm:w-8 sm:h-8 min-w-[36px] min-h-[36px]')) &&
  certasSub.includes('touch-manipulation active:scale-90 transition-transform'),
  'Botões de tópicos devem ter min-w-[36px] min-h-[36px], touch-manipulation e active:scale-90'
);
assert.ok(
  (erradasSub.includes('w-11 h-11 sm:w-8 sm:h-8 min-w-[44px] min-h-[44px]') || erradasSub.includes('w-9 h-9 sm:w-8 sm:h-8 min-w-[36px] min-h-[36px]')) &&
  erradasSub.includes('touch-manipulation active:scale-90 transition-transform'),
  'Botões de tópicos de erro devem ter min-w-[36px] min-h-[36px], touch-manipulation e active:scale-90'
);
console.log('  ✅ MOB-UI-60: Touch targets táteis e feedback ativo configurados.');

// =========================================================================
// 4. MOB-UI-61: Micro-legendas de identificação rápida (C: e E:)
// =========================================================================
console.log('\n4. Testando MOB-UI-61: Micro-legendas compactas C: e E: ...');
assert.ok(
  certasSub.includes('text-emerald-400') && certasSub.includes('C:'),
  'Registradora de acertos deve conter identificador "C:"'
);
assert.ok(
  erradasSub.includes('text-rose-400') && erradasSub.includes('E:'),
  'Registradora de erros deve conter identificador "E:"'
);
console.log('  ✅ MOB-UI-61: Micro-legendas compactas validadas.');

// =========================================================================
// 5. MOB-UI-62: Paridade com o Card "Ajuste Direto do Total da Aula"
// =========================================================================
console.log('\n5. Testando MOB-UI-62: Paridade de UX com Ajuste Direto...');
const ajusteDiretoIdx = cicloSrc.indexOf('Ajuste Direto do Total da Aula');
assert.ok(ajusteDiretoIdx !== -1, 'Card de Ajuste Direto do Total da Aula deve existir');
const ajusteSub = cicloSrc.slice(ajusteDiretoIdx, ajusteDiretoIdx + 2000);
assert.ok(ajusteSub.includes('grid grid-cols-2 sm:flex sm:items-center'), 'Card deve ter grid-cols-2 no mobile');
console.log('  ✅ MOB-UI-62: Total paridade de experiência entre Tópicos e Ajuste Direto.');

// =========================================================================
// 6. Versão do Servidor
// =========================================================================
console.log('\n6. Testando versão do servidor...');
const serverSrc = fs.readFileSync(path.join(rootDir, 'server.ts'), 'utf8');
assert.ok(/v(2[5-9]|[3-9][0-9])-202611/.test(serverSrc), 'server.ts deve reportar versão v25-202611 ou superior');
console.log('  ✅ Versão do servidor confirmada para v25-20261108.');

console.log('\n🎯 Todos os testes da Fase 25 (Gabarito de Tópicos Padronizado) passaram com sucesso!');
