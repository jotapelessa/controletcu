// background/background.js
// Service Worker para Google Chrome (Manifest V3) - v2.8.0 Oficial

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
  endpoint: 'http://tcu.local/api/qconcursos/ingest',
  fallbackEndpoint: 'http://tcu.local/api/questoes',
  lanEndpoint: 'http://192.168.1.247:3000/api/qconcursos/ingest',
  localhostEndpoint: 'http://localhost:3000/api/qconcursos/ingest',
  supabaseUrl: 'https://qfbfpksjdeibvviyserh.supabase.co',
  supabaseKey: 'sb_publishable_pLWalVz1aHnZwTc8ND_EWg_ydzk2bBI',
  autoSync: true,
  versao: '2.14.0'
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
    'http://tcu.local/api/health',
    'http://tcu.local/api/version',
    'http://192.168.1.247:3000/api/health',
    'http://localhost:3000/api/health'
  ];

  for (const u of urls) {
    try {
      const res = await fetch(u, { method: 'GET', mode: 'cors', cache: 'no-store' });
      if (res.ok) {
        return { online: true, canal: u.includes('192.168.1.247') ? 'Ubuntu Server' : (u.includes('tcu.local') ? 'tcu.local' : 'Localhost') };
      }
    } catch (e) {}
  }

  return { online: false, canal: 'Offline' };
}

const PENDING_QUEUE_KEY = 'pendingSyncQueue';
const RETRY_ALARM_NAME = 'tcu_retry_pending_sync';

function storageGetAsync(defaults) {
  return new Promise(resolve => {
    const api = typeof browser !== 'undefined' ? browser : chrome;
    api.storage.local.get(defaults, items => resolve(items || {}));
  });
}

function storageSetAsync(obj) {
  return new Promise(resolve => {
    const api = typeof browser !== 'undefined' ? browser : chrome;
    api.storage.local.set(obj, resolve);
  });
}

async function atualizarBadgePendencias(count) {
  const api = typeof browser !== 'undefined' ? browser : chrome;
  try {
    if (api.action && api.action.setBadgeText) {
      await api.action.setBadgeText({ text: count > 0 ? String(count) : '' });
      if (count > 0 && api.action.setBadgeBackgroundColor) {
        await api.action.setBadgeBackgroundColor({ color: '#f59e0b' });
      }
    }
  } catch (e) {}
}

async function enfileirarPendencia(payload) {
  const data = await storageGetAsync({ [PENDING_QUEUE_KEY]: [], retryBackoffMinutes: 1 });
  const queue = Array.isArray(data[PENDING_QUEUE_KEY]) ? data[PENDING_QUEUE_KEY] : [];
  const qId = payload.questionId || payload.questaoId;
  const subId = payload.submissionId;
  const jaExiste = subId
    ? queue.some(item => item.submissionId === subId)
    : queue.some(item => (item.questionId || item.questaoId) === qId && item.resultado === payload.resultado);
  if (!jaExiste) {
    queue.push({ ...payload, enfileiradoEm: new Date().toISOString() });
    await storageSetAsync({ [PENDING_QUEUE_KEY]: queue });
  }
  await atualizarBadgePendencias(queue.length);
  const api = typeof browser !== 'undefined' ? browser : chrome;
  if (api.alarms && api.alarms.create) {
    const delay = Math.min(15, Math.max(1, Number(data.retryBackoffMinutes) || 1));
    api.alarms.create(RETRY_ALARM_NAME, { delayInMinutes: delay });
  }
  return queue.length;
}

async function marcarSincronizadoNoHistoricoLocal(qId, resultado, canal, submissionId) {
  const data = await storageGetAsync({ historicoQuestoes: [] });
  const lista = Array.isArray(data.historicoQuestoes) ? data.historicoQuestoes : [];
  let alterou = false;
  const atualizada = lista.map(item => {
    const matchSub = submissionId
      ? item.submissionId === submissionId
      : (item.questionId === qId || item.questaoId === qId) && item.resultado === resultado;
    if (matchSub && !item.sincronizado) {
      alterou = true;
      return { ...item, sincronizado: true, canal: canal || 'Sincronizado (LAN)', sincronizadoEm: new Date().toISOString() };
    }
    return item;
  });
  if (alterou) {
    await storageSetAsync({ historicoQuestoes: atualizada });
  }
}

async function drenarFilaPendente() {
  const data = await storageGetAsync({ [PENDING_QUEUE_KEY]: [], retryBackoffMinutes: 1 });
  const queue = Array.isArray(data[PENDING_QUEUE_KEY]) ? data[PENDING_QUEUE_KEY] : [];
  if (queue.length === 0) {
    await atualizarBadgePendencias(0);
    await storageSetAsync({ retryBackoffMinutes: 1 });
    return { drenados: 0, restantes: 0 };
  }

  const restantes = [];
  let drenados = 0;

  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    const res = await enviarParaTcu(item);
    if (res.sucesso) {
      drenados++;
      await marcarSincronizadoNoHistoricoLocal(item.questionId || item.questaoId, item.resultado, res.endpointUsado, item.submissionId);
    } else {
      restantes.push(...queue.slice(i));
      break;
    }
  }

  await storageSetAsync({ [PENDING_QUEUE_KEY]: restantes });
  await atualizarBadgePendencias(restantes.length);

  const api = typeof browser !== 'undefined' ? browser : chrome;
  if (restantes.length > 0) {
    const nextBackoff = Math.min(15, (Number(data.retryBackoffMinutes) || 1) * 2);
    await storageSetAsync({ retryBackoffMinutes: nextBackoff });
    if (api.alarms && api.alarms.create) {
      api.alarms.create(RETRY_ALARM_NAME, { delayInMinutes: nextBackoff });
    }
  } else {
    await storageSetAsync({ retryBackoffMinutes: 1 });
    if (api.alarms && api.alarms.clear) {
      api.alarms.clear(RETRY_ALARM_NAME);
    }
  }

  return { drenados, restantes: restantes.length };
}

async function enviarParaTcu(payload) {
  const config = await getConfig();
  const endpoints = [
    config.endpoint,
    'http://tcu.local/api/qconcursos/ingest',
    'http://tcu.local/api/questoes',
    'http://192.168.1.247:3000/api/qconcursos/ingest',
    'http://localhost:3000/api/qconcursos/ingest'
  ];

  // Normaliza payload para os dois formatos suportados pelo backend
  const reqBody = {
    ...payload,
    questionId: payload.questionId || payload.questaoId,
    questaoId: payload.questaoId || payload.questionId,
    materiaRaw: payload.disciplinaQC || payload.materiaRaw,
    topicosRaw: payload.topicosRaw || (payload.assuntoQC ? [payload.assuntoQC] : ['Geral']),
    resultado: String(payload.resultado || 'ACERTO').toUpperCase(),
    banca: payload.banca || 'Banca',
    userId: 'default'
  };

  for (const ep of endpoints) {
    if (!ep) continue;
    try {
      const res = await fetch(ep, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reqBody)
      });
      if (res.ok) {
        const json = await res.json();
        return { sucesso: true, endpointUsado: ep, dados: json };
      }
    } catch (err) {}
  }

  // Fallback Supabase direto se LAN estiver offline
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
          qconcursos_id: reqBody.questionId,
          materia_nome: reqBody.materiaRaw,
          assunto_nome: payload.assuntoQC || (reqBody.topicosRaw && reqBody.topicosRaw[0]),
          banca: reqBody.banca,
          estilo: payload.formato || 'Múltipla Escolha',
          resultado: reqBody.resultado,
          materia_id: payload.mapeamento?.materiaId || null,
          aula_id: payload.mapeamento?.aulaId || null,
          created_at: new Date().toISOString()
        })
      });

      if (resSb.ok) {
        return { sucesso: true, endpointUsado: 'Supabase Direct' };
      }
    } catch (sbErr) {}
  }

  return { sucesso: false, offline: true, endpointUsado: 'Fila Offline' };
}

async function registrarNoHistoricoLocal(registro) {
  const api = typeof browser !== 'undefined' ? browser : chrome;
  return new Promise(resolve => {
    api.storage.local.get({ historicoQuestoes: [] }, data => {
      const lista = data.historicoQuestoes || [];
      const qId = registro.questionId || registro.questaoId;
      const res = registro.resultado;
      if (lista.length > 0 && (lista[0].questionId === qId || lista[0].questaoId === qId) && lista[0].resultado === res) {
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
  if (message.tipo === 'GET_STATUS' || message.type === 'GET_STATUS') {
    Promise.all([
      testarConexaoAtiva(),
      storageGetAsync({ [PENDING_QUEUE_KEY]: [] })
    ]).then(([st, qData]) => {
      const ver = runtimeApi.runtime.getManifest()?.version || '2.0.0';
      const pendingCount = Array.isArray(qData[PENDING_QUEUE_KEY]) ? qData[PENDING_QUEUE_KEY].length : 0;
      if (st.online && pendingCount > 0) {
        drenarFilaPendente().catch(() => {});
      }
      sendResponse({ sucesso: true, status: st, versao: ver, pendingCount });
    });
    return true;
  }

  if (message.tipo === 'FLUSH_PENDING_QUEUE') {
    drenarFilaPendente()
      .then(r => sendResponse({ sucesso: true, ...r }))
      .catch(err => sendResponse({ sucesso: false, erro: err.message }));
    return true;
  }

  if (message.tipo === 'LIMPAR_HISTORICO' || message.type === 'LIMPAR_HISTORICO') {
    runtimeApi.storage.local.set({ historicoQuestoes: [] }, () => {
      sendResponse({ sucesso: true });
    });
    return true;
  }

  if (message.tipo === 'NOVA_QUESTAO_RESOLVIDA' || message.type === 'INGEST_QC_QUESTION') {
    const rawData = message.data || message;
    handleNovaQuestao(rawData)
      .then(res => sendResponse(res))
      .catch(err => sendResponse({ sucesso: false, erro: err.message }));
    return true;
  }

  if (message.tipo === 'GET_SERVER_STATS') {
    (async () => {
      const config = await getConfig();
      const baseUrls = Array.from(new Set([
        (config.endpoint || '').replace(/\/api\/.*$/, ''),
        'http://tcu.local',
        'http://192.168.1.247:3000',
        'http://localhost:3000'
      ].filter(Boolean)));
      for (const base of baseUrls) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 3000);
          const res = await fetch(`${base}/api/qconcursos/stats?userId=default`, { signal: controller.signal });
          clearTimeout(timer);
          if (res.ok) {
            const json = await res.json();
            if (json && json.success) {
              sendResponse({ sucesso: true, baseUrl: base, stats: json });
              return;
            }
          }
        } catch (e) {}
      }
      sendResponse({ sucesso: false });
    })();
    return true;
  }

  if (message.tipo === 'TESTE_SINCRONIZACAO') {
    const mock = {
      tipo: 'NOVA_QUESTAO_RESOLVIDA',
      questionId: 'Q' + Math.floor(Math.random() * 900000 + 100000),
      questaoId: 'Q' + Math.floor(Math.random() * 900000 + 100000),
      disciplinaQC: 'Controle Externo',
      materiaRaw: 'Controle Externo',
      assuntoQC: 'Tribunal de Contas da União - Competências',
      topicosRaw: ['Tribunal de Contas da União', 'Competências'],
      banca: 'CEBRASPE',
      ano: '2024',
      formato: 'Certo/Errado',
      resultado: 'ACERTO',
      timestamp: Date.now()
    };
    handleNovaQuestao(mock)
      .then(res => sendResponse(res))
      .catch(err => sendResponse({ sucesso: false, erro: err.message }));
    return true;
  }
});

async function handleNovaQuestao(data) {
  const qId = data.questionId || data.questaoId;
  console.log('[TCU Background] Processando questão recebida:', qId);

  let mapeamento = data.mapeamento;
  if (!mapeamento && typeof mapearQuestaoParaAula === 'function') {
    mapeamento = mapearQuestaoParaAula(data.disciplinaQC || data.materiaRaw, data.assuntoQC || (data.topicosRaw && data.topicosRaw[0]));
  }

  const submissionId = data.submissionId || `${qId}_${Date.now()}`;
  const payloadCompleto = {
    ...data,
    questionId: qId,
    questaoId: qId,
    submissionId,
    resultado: String(data.resultado || 'ACERTO').toUpperCase(),
    mapeamento
  };

  const res = await enviarParaTcu(payloadCompleto);
  const sincronizado = Boolean(res && res.sucesso);
  const canal = res?.endpointUsado || (sincronizado ? 'tcu.local' : 'Fila Offline');
  const mapeamentoFinal = res?.dados?.mapeamento || mapeamento || null;

  const registroLocal = {
    ...payloadCompleto,
    mapeamento: mapeamentoFinal,
    sincronizado,
    canal: sincronizado ? canal : 'Pendente (Offline)',
    sincronizadoEm: sincronizado ? new Date().toISOString() : null
  };
  await registrarNoHistoricoLocal(registroLocal);

  let pendingCount = 0;
  if (!sincronizado) {
    pendingCount = await enfileirarPendencia(payloadCompleto);
  } else {
    // Aproveita conexão ativa para drenar eventuais pendências antigas
    drenarFilaPendente().catch(() => {});
  }

  return {
    sucesso: sincronizado,
    sincronizado,
    offline: !sincronizado,
    pendingCount,
    mapeamento: mapeamentoFinal,
    canal
  };
}

if (runtimeApi.alarms && runtimeApi.alarms.onAlarm) {
  runtimeApi.alarms.onAlarm.addListener(alarm => {
    if (alarm && alarm.name === RETRY_ALARM_NAME) {
      drenarFilaPendente().catch(() => {});
    }
  });
}

if (runtimeApi.runtime && runtimeApi.runtime.onStartup) {
  runtimeApi.runtime.onStartup.addListener(() => {
    drenarFilaPendente().catch(() => {});
  });
}
