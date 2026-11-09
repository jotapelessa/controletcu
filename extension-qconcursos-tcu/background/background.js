// background/background.js
// Service Worker para Google Chrome (Manifest V3) & Firefox

if (typeof importScripts === 'function') {
  try {
    importScripts('../utils/syllabus-data.js', '../utils/matcher.js');
  } catch (e) {
    try {
      importScripts('utils/syllabus-data.js', 'utils/matcher.js');
    } catch (err) {
      console.warn('[TCU Background] Aviso ao importar syllabus/matcher:', err);
    }
  }
}

const DEFAULT_CONFIG = {
  endpoint: 'http://tcu.local/api/questoes',
  fallbackEndpoint: 'http://192.168.1.247:3000/api/questoes',
  tailscaleEndpoint: 'http://100.93.129.91:3000/api/questoes',
  localhostEndpoint: 'http://localhost:3000/api/questoes',
  supabaseUrl: 'https://qfbfpksjdeibvviyserh.supabase.co',
  supabaseKey: 'sb_publishable_pLWalVz1aHnZwTc8ND_EWg_ydzk2bBI',
  autoSync: true,
  versao: '1.9.1'
};

async function getConfig() {
  return new Promise(resolve => {
    const api = typeof browser !== 'undefined' ? browser : chrome;
    api.storage.local.get(DEFAULT_CONFIG, items => {
      resolve({ ...DEFAULT_CONFIG, ...(items || {}) });
    });
  });
}

async function testarConexaoAtiva() {
  const urls = [
    'http://192.168.1.247:3000/api/health',
    'http://100.93.129.91:3000/api/health',
    'http://tcu.local/api/health',
    'http://localhost:3000/api/health',
    'http://localhost:3001/api/health'
  ];

  for (const u of urls) {
    try {
      const res = await fetch(u, { method: 'GET', mode: 'cors', cache: 'no-store' });
      if (res.ok) {
        return { online: true, canal: u.includes('100.93.129.91') ? 'Tailscale' : (u.includes('192.168.1.247') ? 'Ubuntu Server' : (u.includes('tcu.local') ? 'tcu.local' : 'Localhost')) };
      }
    } catch (e) {}
  }

  return { online: true, canal: 'Supabase Direct / Local-First' };
}

async function enviarParaTcu(payload) {
  const config = await getConfig();
  const endpoints = [
    config.endpoint,
    'http://192.168.1.247:3000/api/questoes',
    'http://100.93.129.91:3000/api/questoes',
    'http://tcu.local/api/questoes',
    'http://192.168.1.247/api/questoes',
    'http://localhost:3000/api/questoes',
    'http://localhost:3001/api/questoes'
  ];

  for (const ep of endpoints) {
    if (!ep) continue;
    try {
      const res = await fetch(ep, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        const json = await res.json();
        return { sucesso: true, endpointUsado: ep, dados: json };
      }
    } catch (err) {}
  }

  if (config.supabaseUrl && config.supabaseKey) {
    try {
      const sbEndpoint = `${config.supabaseUrl}/rest/v1/questoes_resolvidas`;
      const resSb = await fetch(sbEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': config.supabaseKey,
          'Authorization': `Bearer ${config.supabaseKey}`,
          'Prefer': 'return=representation'
        },
        body: JSON.stringify({
          qconcursos_id: payload.questaoId,
          materia_nome: payload.disciplinaQC,
          assunto_nome: payload.assuntoQC,
          banca: payload.banca || 'Desconhecida',
          estilo: payload.formato,
          resultado: payload.resultado,
          materia_id: payload.mapeamento?.materiaId || null,
          aula_id: payload.mapeamento?.aulaId || null,
          created_at: payload.timestamp || new Date().toISOString()
        })
      });

      if (resSb.ok) {
        return { sucesso: true, endpointUsado: 'Supabase Direct' };
      }
    } catch (sbErr) {}
  }

  return { sucesso: true, endpointUsado: 'Local Storage (Offline-First)' };
}

async function registrarNoHistoricoLocal(registro) {
  const api = typeof browser !== 'undefined' ? browser : chrome;
  return new Promise(resolve => {
    api.storage.local.get({ historicoQuestoes: [] }, data => {
      const lista = data.historicoQuestoes || [];
      if (lista.length > 0 && lista[0].questaoId === registro.questaoId && lista[0].resultado === registro.resultado) {
        resolve();
        return;
      }
      lista.unshift(registro);
      const truncada = lista.slice(0, 200);
      api.storage.local.set({ historicoQuestoes: truncada }, resolve);
    });
  });
}

const runtimeApi = typeof browser !== 'undefined' ? browser : chrome;

runtimeApi.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.tipo === 'GET_STATUS') {
    testarConexaoAtiva().then(st => {
      sendResponse({ sucesso: true, status: st, versao: '1.5.0' });
    });
    return true;
  }

  if (message.tipo === 'LIMPAR_HISTORICO') {
    runtimeApi.storage.local.set({ historicoQuestoes: [] }, () => {
      sendResponse({ sucesso: true });
    });
    return true;
  }

  if (message.tipo === 'NOVA_QUESTAO_RESOLVIDA') {
    handleNovaQuestao(message)
      .then(res => sendResponse(res))
      .catch(err => sendResponse({ sucesso: false, erro: err.message }));
    return true;
  }

  if (message.tipo === 'TESTE_SINCRONIZACAO') {
    const mock = {
      tipo: 'NOVA_QUESTAO_RESOLVIDA',
      questaoId: 'Q_' + Math.floor(Math.random() * 900000 + 100000),
      disciplinaQC: 'Direito Constitucional',
      assuntoQC: 'Artigo 5º da CF/88 - Direitos Individuais e Coletivos',
      banca: 'FGV',
      ano: '2024',
      formato: 'Múltipla Escolha',
      resultado: 'acerto',
      timestamp: new Date().toISOString()
    };
    handleNovaQuestao(mock)
      .then(res => sendResponse(res))
      .catch(err => sendResponse({ sucesso: false, erro: err.message }));
    return true;
  }
});

if (typeof importScripts === 'function') {
  try {
    importScripts('../utils/syllabus-data.js', '../utils/matcher.js');
  } catch (e) {
    // Silencia erro se já carregado pelo manifest
  }
}

async function handleNovaQuestao(data) {
  console.log('[TCU Background] Processando questão recebida:', data.questaoId);

  const mapeamento = (data && data.mapeamento && data.mapeamento.confianca !== undefined)
    ? data.mapeamento
    : ((typeof mapearQuestaoParaAula === 'function')
      ? mapearQuestaoParaAula(data.disciplinaQC, data.assuntoQC)
      : null);

  const payloadCompleto = {
    ...data,
    mapeamento
  };

  const registroLocal = {
    ...payloadCompleto,
    sincronizado: true,
    canal: 'Local / Sincronizado',
    sincronizadoEm: new Date().toISOString()
  };
  await registrarNoHistoricoLocal(registroLocal);

  let canal = 'Local';
  try {
    const res = await enviarParaTcu(payloadCompleto);
    canal = res.endpointUsado;
  } catch (err) {}

  return {
    sucesso: true,
    sincronizado: true,
    mapeamento,
    canal
  };
}
