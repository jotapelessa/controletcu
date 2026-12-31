// background.ts (Service Worker MV3)
import { QCRawQuestionEvent, QueueItem } from './types';

const DEFAULT_SERVER_URL = 'http://tcu.local/api/qconcursos/ingest';
const QUEUE_KEY = 'pending_questions_queue';

// Inicialização
chrome.runtime.onInstalled.addListener(() => {
  console.log('[QConcursos Live Collector] Extensão instalada com sucesso.');
  chrome.action.setBadgeText({ text: 'ON' });
  chrome.action.setBadgeBackgroundColor({ color: '#3B82F6' });
});

// Listener de mensagens do Content Script ou Popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'INGEST_QC_QUESTION') {
    handleIngestQuestion(message.data)
      .then(res => sendResponse({ success: true, result: res }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true; // Mantém a porta de resposta assíncrona aberta
  }

  if (message.type === 'GET_STATUS') {
    getStatusInfo().then(info => sendResponse(info));
    return true;
  }

  if (message.type === 'FORCE_DRAIN_QUEUE') {
    drenarFilaOffline().then(res => sendResponse(res));
    return true;
  }
});

async function getServerUrl(): Promise<string> {
  const data = await chrome.storage.local.get(['serverUrl']);
  return data.serverUrl || DEFAULT_SERVER_URL;
}

async function handleIngestQuestion(question: QCRawQuestionEvent) {
  const serverUrl = await getServerUrl();

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000); // 4s timeout

    const res = await fetch(serverUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(question),
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    }

    const json = await res.json();
    console.log('[QConcursos Live Collector] Enviado com sucesso para tcu.local:', json);

    // Sucesso: Badge verde
    chrome.action.setBadgeText({ text: '✓' });
    chrome.action.setBadgeBackgroundColor({ color: '#10B981' });

    // Se havia itens na fila, tenta drenar
    drenarFilaOffline();

    return json;
  } catch (err: any) {
    console.warn('[QConcursos Live Collector] Servidor tcu.local offline ou inacessível. Enfileirando...', err.message);
    await enfileirarOffline(question);

    // Badge amarela indicando pendências
    chrome.action.setBadgeText({ text: '!' });
    chrome.action.setBadgeBackgroundColor({ color: '#F59E0B' });

    return { enqueued: true, error: err.message };
  }
}

async function enfileirarOffline(question: QCRawQuestionEvent) {
  const data = await chrome.storage.local.get([QUEUE_KEY]);
  const queue: QueueItem[] = Array.isArray(data[QUEUE_KEY]) ? data[QUEUE_KEY] : [];

  // Evita duplicar o mesmo item na fila offline
  const exists = queue.some(it => it.data.questionId === question.questionId && it.data.resultado === question.resultado);
  if (!exists) {
    queue.push({
      id: `${question.questionId}_${Date.now()}`,
      data: question,
      attempts: 0,
      createdAt: Date.now()
    });
    await chrome.storage.local.set({ [QUEUE_KEY]: queue });
  }
}

export async function drenarFilaOffline() {
  const data = await chrome.storage.local.get([QUEUE_KEY]);
  const queue: QueueItem[] = Array.isArray(data[QUEUE_KEY]) ? data[QUEUE_KEY] : [];

  if (queue.length === 0) {
    chrome.action.setBadgeText({ text: '✓' });
    chrome.action.setBadgeBackgroundColor({ color: '#10B981' });
    return { drained: 0, remaining: 0 };
  }

  console.log(`[QConcursos Live Collector] Tentando drenar fila offline (${queue.length} pendentes)...`);
  const serverUrl = await getServerUrl();
  const remainingQueue: QueueItem[] = [];
  let drainedCount = 0;

  for (const item of queue) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);

      const res = await fetch(serverUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item.data),
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (res.ok) {
        drainedCount++;
      } else {
        item.attempts++;
        remainingQueue.push(item);
      }
    } catch {
      item.attempts++;
      remainingQueue.push(item);
      break; // Se o primeiro falhou, o servidor ainda está offline
    }
  }

  await chrome.storage.local.set({ [QUEUE_KEY]: remainingQueue });

  if (remainingQueue.length > 0) {
    chrome.action.setBadgeText({ text: String(remainingQueue.length) });
    chrome.action.setBadgeBackgroundColor({ color: '#F59E0B' });
  } else {
    chrome.action.setBadgeText({ text: '✓' });
    chrome.action.setBadgeBackgroundColor({ color: '#10B981' });
  }

  return { drained: drainedCount, remaining: remainingQueue.length };
}

async function getStatusInfo() {
  const data = await chrome.storage.local.get([QUEUE_KEY, 'serverUrl']);
  const queue: QueueItem[] = Array.isArray(data[QUEUE_KEY]) ? data[QUEUE_KEY] : [];
  return {
    serverUrl: data.serverUrl || DEFAULT_SERVER_URL,
    pendingCount: queue.length,
    online: navigator.onLine
  };
}

// Alarme para tentar drenar periodicamente a cada 1 minuto
chrome.alarms.create('flush_offline_queue', { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'flush_offline_queue') {
    drenarFilaOffline();
  }
});
