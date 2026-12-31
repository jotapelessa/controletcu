import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const testFiles = readdirSync(__dirname).filter(f => f.endsWith('.test.mjs'));

console.log(`🚀 Executando ${testFiles.length} suítes de testes automatizados...\n`);

let passedCount = 0;
let failedCount = 0;

for (const file of testFiles) {
  const filePath = resolve(__dirname, file);
  console.log(`▶ Executando ${file}...`);
  const nodeOptions = `${process.env.NODE_OPTIONS || ''} --experimental-websocket`.trim();
  const result = spawnSync('npx', ['tsx', filePath], {
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, NODE_OPTIONS: nodeOptions }
  });
  if (result.status === 0) {
    passedCount++;
  } else {
    failedCount++;
    console.error(`❌ Falha na suíte: ${file}`);
  }
}

console.log(`\n========================================`);
console.log(`📊 Resultado dos Testes: ${passedCount} aprovadas, ${failedCount} falhas`);
console.log(`========================================\n`);

if (failedCount > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
