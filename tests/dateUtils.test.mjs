import assert from 'node:assert';
import { getHojeBrasiliaStr, formatarDataBrasilia, isMesmoDiaBrasilia, calcularDiferencaDiasBrasilia } from '../src/utils/dateUtils.ts';

// Teste 1: 22h15 em Brasília (UTC-3) é 01h15 UTC do dia seguinte (05/11/2026)
const dataNoiteUtc = new Date('2026-11-05T01:15:00.000Z');
assert.strictEqual(
  formatarDataBrasilia(dataNoiteUtc),
  '2026-11-04',
  'Uma sessão realizada às 22h15 BRT deve ser formatada como 2026-11-04 no fuso de Brasília'
);

// Teste 2: Validação de mesmo dia
assert.strictEqual(isMesmoDiaBrasilia(dataNoiteUtc, '2026-11-04'), true);
assert.strictEqual(isMesmoDiaBrasilia(dataNoiteUtc, '2026-11-05'), false);

// Teste 3: Diferença de dias
const dataAntiga = '2026-11-01T14:00:00.000Z';
const diff = calcularDiferencaDiasBrasilia(dataAntiga, '2026-11-04');
assert.strictEqual(diff, 3, 'Diferença entre 01/11 e 04/11 deve ser de 3 dias');

console.log('✅ Testes de dateUtils passaram com sucesso!');
