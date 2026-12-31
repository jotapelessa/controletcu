import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import {
  GUIA_SECOES,
  GUIA_META,
  GUIA_CHECKLIST_STORAGE_KEY,
  FAIXAS_DESEMPENHO
} from '../src/content/guiaEstudosData.ts';

console.log('🧪 Iniciando Testes Automatizados do Card e Área Dedicada do Guia de Estudos...\n');

// =========================================================================
// TESTE 1: Integridade Estrutural do guiaEstudosData.ts
// =========================================================================
console.log('1. Testando integridade estrutural e quantitativa dos dados do Guia...');

assert.strictEqual(GUIA_SECOES.length, 10, 'O Guia deve conter exatamente 10 seções temáticas');
assert.strictEqual(GUIA_CHECKLIST_STORAGE_KEY, 'superestrategico_guia_checklist');
assert.strictEqual(FAIXAS_DESEMPENHO.critico, 70);
assert.strictEqual(FAIXAS_DESEMPENHO.excelencia, 85);

const secoesIdsEsperados = [
  'dashboard-numerico',
  'teoria-questoes',
  'arquitetura-ciclo',
  'revisoes-erros',
  'consumo-material',
  'nucleo-duro-1',
  'nucleo-duro-2',
  'guia-plus',
  'discursiva',
  'checklist'
];

GUIA_SECOES.forEach((s, idx) => {
  assert.strictEqual(s.numero, idx + 1, `Seção ${s.id} deve ter número ${idx + 1}`);
  assert.strictEqual(s.id, secoesIdsEsperados[idx], `ID da seção ${idx + 1} deve ser ${secoesIdsEsperados[idx]}`);
  assert.ok(s.titulo && s.titulo.length > 0, `Seção ${s.id} deve ter título`);
  assert.ok(s.blocos && s.blocos.length > 0, `Seção ${s.id} deve ter blocos de conteúdo`);
});

// Validação dos KPIs do autor na Seção 1
const secao1 = GUIA_SECOES[0];
const kpis1 = secao1.blocos.find(b => b.tipo === 'kpis');
assert.ok(kpis1, 'Seção 1 deve ter bloco de KPIs');
const itensKpi = kpis1.itens.map(i => i.valor);
assert.ok(itensKpi.includes('130.468'), 'Deve conter 130.468 questões resolvidas');
assert.ok(itensKpi.includes('~80%'), 'Deve conter ~80% de acerto');
assert.ok(itensKpi.includes('36.000'), 'Deve conter 36.000 questões pós-edital');
assert.ok(itensKpi.includes('~395'), 'Deve conter ~395 questões/dia');

// Validação das Bancas em Português na Seção 2
const secao2 = GUIA_SECOES[1];
const barrasBancas = secao2.blocos.find(b => b.tipo === 'barras');
assert.ok(barrasBancas, 'Seção 2 deve ter barras de desempenho por banca em Português');
const bancaFGV = barrasBancas.itens.find(i => i.rotulo.includes('FGV'));
const bancaFCC = barrasBancas.itens.find(i => i.rotulo.includes('FCC'));
const bancaCESPE = barrasBancas.itens.find(i => i.rotulo.includes('CESPE'));
assert.strictEqual(bancaFGV.valor, 65.2, 'FGV deve ter 65.2%');
assert.strictEqual(bancaFCC.valor, 67.2, 'FCC deve ter 67.2%');
assert.strictEqual(bancaCESPE.valor, 78.7, 'CESPE deve ter 78.7%');

// Validação do Checklist Operacional na Seção 10
const secao10 = GUIA_SECOES[9];
const blocosChecklist = secao10.blocos.filter(b => b.tipo === 'checklist');
assert.strictEqual(blocosChecklist.length, 3, 'Seção 10 deve ter 3 checklists (Fases 1, 2 e 3)');
const totalItensChecklist = blocosChecklist.reduce((acc, b) => acc + b.itens.length, 0);
assert.strictEqual(totalItensChecklist, 18, 'O checklist deve ter 18 itens operacionais no total (6 + 7 + 5)');

console.log('  ✅ Dados do Guia (10 seções, KPIs, bancas e checklists) 100% íntegros.');

// =========================================================================
// TESTE 2: Renderização e Posicionamento do Card no Banner (DashboardStats.tsx)
// =========================================================================
console.log('\n2. Testando posicionamento do Card Guia de Estudos no DashboardStats...');

const dashboardSource = fs.readFileSync(path.join(process.cwd(), 'src/components/DashboardStats.tsx'), 'utf-8');

assert.ok(
  dashboardSource.includes('id="card-guia-estudos"'),
  'DashboardStats deve conter o elemento id="card-guia-estudos"'
);

assert.ok(
  dashboardSource.includes('id="welcome-countdown-banner"'),
  'DashboardStats deve conter o banner imperial'
);

assert.ok(
  dashboardSource.includes('onClick={() => alternarGuia(true)}'),
  'Clique no card deve chamar alternarGuia(true)'
);

assert.ok(
  dashboardSource.includes('<GuiaEstudos onVoltar={() => alternarGuia(false)} materias={materias} />'),
  'Quando mostrarGuia for true, deve renderizar GuiaEstudos com botão voltar'
);

console.log('  ✅ Card Guia de Estudos inserido no banner ao lado do cronômetro da prova.');

// =========================================================================
// TESTE 3: Roteamento SPA e Integração no App.tsx (/guia)
// =========================================================================
console.log('\n3. Testando Roteamento SPA (/guia) e histórico no App.tsx...');

const appSource = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf-8');

assert.ok(
  appSource.includes("cleanPath === 'guia'"),
  "App.tsx deve reconhecer a rota '/guia' em getAbaInfoFromPath"
);

assert.ok(
  appSource.includes("if (aba === 'painel' && guiaAberto) return '/guia';"),
  "getPathForAba deve retornar '/guia' quando guiaAberto for true"
);

assert.ok(
  appSource.includes('inicialMostrarGuia={guiaAberto}'),
  'App.tsx deve passar inicialMostrarGuia para DashboardStats'
);

assert.ok(
  appSource.includes('onToggleGuia={(aberto) => navegarParaAba(\'painel\', false, aberto)}'),
  'App.tsx deve atualizar a rota e o histórico ao abrir ou fechar o guia'
);

// Garantir que NENHUMA aba dedicada foi criada no menu de navegação
assert.ok(
  !appSource.includes("case 'guia': return"),
  'O Guia de Estudos NÃO deve possuir aba própria no switch de abas principais'
);

console.log('  ✅ Roteamento SPA (/guia) sem criação de aba no menu validado com sucesso.');

// =========================================================================
// TESTE 4: Funcionalidades do GuiaEstudos.tsx
// =========================================================================
console.log('\n4. Testando lógica de faixas e persistência no GuiaEstudos.tsx...');

const guiaComponentSource = fs.readFileSync(path.join(process.cwd(), 'src/components/GuiaEstudos.tsx'), 'utf-8');

assert.ok(
  guiaComponentSource.includes('GUIA_CHECKLIST_STORAGE_KEY'),
  'GuiaEstudos deve usar a chave de armazenamento para persistir os checks'
);

assert.ok(
  guiaComponentSource.includes('desempenhoMaterias'),
  'GuiaEstudos deve computar o desempenho do usuário classificado nas faixas do guia'
);

assert.ok(
  guiaComponentSource.includes('onVoltar'),
  'GuiaEstudos deve prover o botão de voltar ao Painel'
);

console.log('  ✅ Componente GuiaEstudos validado com sucesso.');

console.log('\n🎉 TODOS OS TESTES DO GUIA DE ESTUDOS FORAM APROVADOS COM 100% DE SUCESSO!\n');
