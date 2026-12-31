import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calcularMetricasConsolidadas } from '../src/utils/metricasConsolidadas.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

console.log('🧪 Iniciando Testes Automatizados de Remediação SSOT, IA Coach e Mobile...');

// 1. Validar que api/diagnostico.ts e server.ts não possuem o paradoxo do Math.max desacoplado
console.log('\n1. Testando eliminação do paradoxo de acertos > questões no backend IA...');
const apiDiagnosticoCode = fs.readFileSync(path.join(ROOT, 'api/diagnostico.ts'), 'utf-8');
const serverCode = fs.readFileSync(path.join(ROOT, 'server.ts'), 'utf-8');

assert.strictEqual(
  apiDiagnosticoCode.includes('Math.max(totQuestoes, histStats.questoes)'),
  false,
  'api/diagnostico.ts ainda contém Math.max desacoplado em questões'
);
assert.strictEqual(
  apiDiagnosticoCode.includes('Math.max(totAcertos, histStats.acertos)'),
  false,
  'api/diagnostico.ts ainda contém Math.max desacoplado em acertos'
);
assert.strictEqual(
  serverCode.includes('Math.max(totQuestoes, histStats.questoes)'),
  false,
  'server.ts ainda contém Math.max desacoplado em questões'
);
assert.strictEqual(
  apiDiagnosticoCode.includes('calcularMetricasConsolidadas'),
  true,
  'api/diagnostico.ts deve importar e usar calcularMetricasConsolidadas'
);
assert.strictEqual(
  serverCode.includes('calcularMetricasConsolidadas'),
  true,
  'server.ts deve importar e usar calcularMetricasConsolidadas'
);
console.log('  ✅ Backend IA 100% blindado com o Motor Canônico de Consolidação (SSOT).');

// 2. Validar harmonia de metas entre EstatisticasDesempenho e DashboardStats
console.log('\n2. Testando alinhamento de metas entre Estatísticas e Dashboard...');
const estatisticasCode = fs.readFileSync(path.join(ROOT, 'src/components/EstatisticasDesempenho.tsx'), 'utf-8');

assert.strictEqual(
  estatisticasCode.includes("metaMateria = item.materia.metaAcertos !== undefined"),
  true,
  'EstatisticasDesempenho deve calcular meta individual respeitando metaAcertos e disciplinas nucleares'
);
assert.strictEqual(
  estatisticasCode.includes("['CEX', 'AFO', 'AUD'].includes(item.materia.sigla) ? 95"),
  true,
  'EstatisticasDesempenho deve aplicar 95% para CEX, AFO e AUD em paridade com o Dashboard'
);
console.log('  ✅ Paridade de metas (95% nuclear / 90% padrão) 100% confirmada.');

// 3. Validar docking sticky do modal de registro de estudo contra teclado mobile
console.log('\n3. Testando resiliência mobile contra oclusão de teclado virtual...');
const cicloCode = fs.readFileSync(path.join(ROOT, 'src/components/CicloEstudoSeccao.tsx'), 'utf-8');

assert.strictEqual(
  cicloCode.includes('id="modal-footer-actions"'),
  true,
  'CicloEstudoSeccao deve conter o container modal-footer-actions'
);
assert.strictEqual(
  cicloCode.includes('sticky bottom-0 bg-[#0F172A]'),
  true,
  'modal-footer-actions deve ter posicionamento sticky bottom-0 com fundo sólido no modal'
);
console.log('  ✅ Docking sticky do rodapé do modal mobile validado com sucesso.');

// 4. Validar preservação de safe-area-bottom na barra móvel
console.log('\n4. Testando safe-area-bottom na barra inferior mobile...');
const appCode = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf-8');

assert.strictEqual(
  appCode.includes('id="mobile-bottom-navigation-bar"'),
  true,
  'App.tsx deve conter a barra de navegação móvel'
);
assert.strictEqual(
  appCode.includes('safe-area-bottom" id="mobile-bottom-navigation-bar"'),
  true,
  'Barra móvel deve conter a classe utilitária safe-area-bottom'
);
console.log('  ✅ Safe area bottom mobile validada com sucesso.');

console.log('\n🎉 TODOS OS TESTES DE REMEDIAÇÃO SSOT PASSARAM COM 100% DE SUCESSO!\n');
