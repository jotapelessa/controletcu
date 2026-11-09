import assert from 'node:assert';
import React from 'react';
import { renderToString } from 'react-dom/server';
import EstatisticasDesempenho from '../src/components/EstatisticasDesempenho.tsx';
import { MATERIAS_PADRAO } from '../src/data.ts';

console.log('🧪 Iniciando Testes Unitários de Renderização SSR de EstatisticasDesempenho...\n');

// 1. Cenário Base: Renderização com matérias padrão e histórico vazio
console.log('1. Testando montagem com MATERIAS_PADRAO e histórico vazio...');
let htmlVazio = '';
assert.doesNotThrow(() => {
  htmlVazio = renderToString(
    React.createElement(EstatisticasDesempenho, {
      materias: MATERIAS_PADRAO,
      historico: [],
      simulados: [],
      redacoes: [],
      onAtualizarAula: () => {},
      onAdicionarLog: () => {},
      onSalvarMaterias: () => {}
    })
  );
}, 'EstatisticasDesempenho não deve lançar exceção na montagem');

assert.ok(htmlVazio.length > 10000, 'HTML renderizado deve conter estrutura completa (>10KB)');
assert.ok(htmlVazio.includes('Questões &amp; Assertividade') || htmlVazio.includes('Questões & Assertividade'), 'Deve conter sub-aba 1');
assert.ok(htmlVazio.includes('Aulas &amp; Projeção do Edital') || htmlVazio.includes('Aulas & Projeção do Edital'), 'Deve conter sub-aba 2');
assert.ok(htmlVazio.includes('Flashcards &amp; Retenção') || htmlVazio.includes('Flashcards & Retenção'), 'Deve conter sub-aba 3');
assert.ok(htmlVazio.includes('QConcursos (Extensão)'), 'Deve conter sub-aba 4');
console.log(`  ✅ Cenário Base aprovado: HTML gerado com ${htmlVazio.length} bytes.`);

// 2. Cenário Misto: Renderização com histórico de Flashcards e QConcursos
console.log('\n2. Testando montagem com sessões de Flashcards e resoluções do QConcursos...');

const historicoMisto = [
  {
    id: 'superflash_test_1',
    tipo: 'Flashcards',
    materiaId: 'controle_externo',
    duracaoMinutos: 45,
    questoesResolvidas: 120,
    questoesAcertadas: 110,
    comentarios: 'SuperFlash TCU FSRS-5'
  },
  {
    id: 'qc_test_1',
    tipo: 'Questões',
    materiaId: 'afo',
    duracaoMinutos: 2,
    questoesResolvidas: 1,
    questoesAcertadas: 1,
    comentarios: 'QConcursos Q1234: [FGV] Orçamento Público'
  },
  {
    id: 'qc_test_geral',
    tipo: 'Questões',
    materiaId: 'geral',
    duracaoMinutos: 2,
    questoesResolvidas: 1,
    questoesAcertadas: 0,
    comentarios: 'QConcursos Q5678: [Cebraspe] Sem matéria mapeada'
  }
];

let htmlMisto = '';
assert.doesNotThrow(() => {
  htmlMisto = renderToString(
    React.createElement(EstatisticasDesempenho, {
      materias: MATERIAS_PADRAO,
      historico: historicoMisto,
      simulados: [],
      redacoes: [],
      onAtualizarAula: () => {},
      onAdicionarLog: () => {},
      onSalvarMaterias: () => {}
    })
  );
}, 'Montagem com histórico misto não deve lançar exceção');

assert.ok(htmlMisto.includes('QConcursos (Extensão)'), 'Deve conter aba de QConcursos');
assert.ok(htmlMisto.length > 10000, 'HTML misto deve conter estrutura completa');
console.log(`  ✅ Cenário Misto aprovado: HTML gerado com ${htmlMisto.length} bytes.`);

console.log('\n🎉 TODOS OS TESTES DE RENDERIZAÇÃO DE ESTATÍSTICAS PASSARAM COM SUCESSO!\n');
