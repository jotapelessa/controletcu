import assert from 'node:assert';

function calcularDuracaoSessao(segundos, targetMinutos, modoRegressivo) {
  const segundosRealizados = modoRegressivo 
    ? Math.max(0, targetMinutos * 60 - segundos)
    : Math.max(0, segundos);

  if (segundosRealizados < 15) {
    return { descartado: true, duracaoFinal: 0 };
  }

  const minutosRealizados = Math.round(segundosRealizados / 60);
  const duracaoFinal = Math.max(1, minutosRealizados);
  return { descartado: false, duracaoFinal };
}

// Caso 1: Progressivo - 5 segundos (deve sugerir descarte, não 90 min)
const caso1 = calcularDuracaoSessao(5, 90, false);
assert.strictEqual(caso1.descartado, true, 'Sessão de 5s deve ser descartada ou alertada');

// Caso 2: Progressivo - 50 segundos (1 minuto, não 90 min)
const caso2 = calcularDuracaoSessao(50, 90, false);
assert.strictEqual(caso2.duracaoFinal, 1, '50s de estudo deve ser registrado como 1 min');

// Caso 3: Regressivo - 5 segundos corridos de 90min (segundos restantes = 5395)
const caso3 = calcularDuracaoSessao(5395, 90, true);
assert.strictEqual(caso3.descartado, true, 'Regressivo de 5s não deve virar 90 min');

// Caso 4: Regressivo - 30 minutos corridos de 90min (segundos restantes = 3600)
const caso4 = calcularDuracaoSessao(3600, 90, true);
assert.strictEqual(caso4.duracaoFinal, 30, '30 min decorridos deve registrar 30 min');

// Caso 5: Regressivo - 90 minutos concluídos (segundos restantes = 0)
const caso5 = calcularDuracaoSessao(0, 90, true);
assert.strictEqual(caso5.duracaoFinal, 90, '90 min concluídos deve registrar 90 min');

console.log('✅ Testes de cálculo de duração do timer passaram com sucesso!');
