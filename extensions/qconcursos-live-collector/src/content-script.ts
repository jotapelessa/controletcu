// content-script.ts (Roda no ISOLATED world)
// USER-INTENT GUARD + PRE-ANSWERED IMMUNITY: Apenas questões ativamente submetidas neste instante são capturadas.
import { QCRawQuestionEvent } from './types';

const EXT_VERSION = '1.1.0';
console.log(`[QConcursos Live Collector] Content script v${EXT_VERSION} ativo com Network-First & Pre-Answered Guard.`);

const processedQuestionsInTab = new Set<string>();

interface PendingAttempt {
  questionId: string;
  container: Element;
  timestamp: number;
}

let pendingAttempt: PendingAttempt | null = null;
let activeContainerObserver: MutationObserver | null = null;
let containerObserverTimeout: any = null;

// ==============================================================================
// 1. GATILHO ATIVO DO USUÁRIO: Captura clique no botão "Responder"
// ==============================================================================
document.addEventListener('click', (event) => {
  const target = event.target as Element | null;
  if (!target) return;

  // 1.1 Ignora cliques em comentários, fórum ou modais de discussão
  if (target.closest('.js-comments, .comments, .forum, .q-comments, .js-question-comments, .modal')) {
    return;
  }

  // 1.2 Identifica se o clique foi em um botão de resposta
  const answerBtn = target.closest(
    'button.js-question-answer-btn, .q-btn-answer, button[data-action="answer"], ' +
    'input[type="submit"].js-question-submit, button[type="submit"], button'
  );

  if (!answerBtn) return;

  const btnText = (answerBtn.textContent || (answerBtn as HTMLInputElement).value || '').trim().toLowerCase();
  const isAnswerAction = (
    btnText.includes('responder') ||
    btnText.includes('enviar resposta') ||
    answerBtn.classList.contains('js-question-answer-btn') ||
    answerBtn.classList.contains('q-btn-answer') ||
    answerBtn.getAttribute('data-action') === 'answer'
  );

  if (!isAnswerAction) return;

  // 1.3 Localiza o container estrito da questão clicada
  const container = answerBtn.closest(
    '.js-question-item, .q-question-item, [data-question-id], article.q-question, .question-item'
  );

  if (!container) return;

  const meta = extrairMetadadosDOM(container);
  if (!meta || !meta.questionId) return;

  // 1.4 TRAVA PRE-ANSWERED: Se a questão já continha feedback/gabarito visível antes deste clique, descarta!
  const alreadyAnswered = Boolean(
    container.querySelector('.q-feedback-correct, .q-feedback-incorrect, .is-correct, .is-incorrect, [data-result="correct"], [data-result="incorrect"], .q-question-badge--correct, .q-question-badge--incorrect') ||
    container.classList.contains('is-answered') ||
    container.getAttribute('data-answered') === 'true'
  );

  if (alreadyAnswered) {
    console.debug(`[QConcursos Live Collector] Questão ${meta.questionId} já resolvida previamente. Clique ignorado.`);
    return;
  }

  console.log(`[QConcursos Live Collector] Clique legítimo em 'Responder' detectado na questão ${meta.questionId}. Aguardando resposta HTTP.`);

  // 1.5 Registra a tentativa pendente com TTL estrito de 8 segundos
  pendingAttempt = {
    questionId: meta.questionId,
    container,
    timestamp: Date.now()
  };

  armarObservadorContainer(container, meta);
}, true);

// ==============================================================================
// 2. OBSERVAÇÃO CIRÚRGICA DO CONTAINER ESPECÍFICO (após clique ativo)
// ==============================================================================
function armarObservadorContainer(container: Element, meta: ReturnType<typeof extrairMetadadosDOM>) {
  if (activeContainerObserver) {
    activeContainerObserver.disconnect();
    activeContainerObserver = null;
  }
  if (containerObserverTimeout) {
    clearTimeout(containerObserverTimeout);
    containerObserverTimeout = null;
  }

  const verificarResultadoNoContainer = () => {
    if (!pendingAttempt || pendingAttempt.container !== container) return;

    // Procura elementos novos de feedback que surgiram APÓS o clique
    const correctEl = container.querySelector(
      '.q-feedback-correct, .js-feedback-alert.success, .is-correct, .q-question-badge--correct, [data-result="correct"]'
    );
    const incorrectEl = container.querySelector(
      '.q-feedback-incorrect, .js-feedback-alert.danger, .is-incorrect, .q-question-badge--incorrect, [data-result="incorrect"]'
    );

    let resultado: 'ACERTO' | 'ERRO' | null = null;
    if (correctEl) {
      resultado = 'ACERTO';
    } else if (incorrectEl) {
      resultado = 'ERRO';
    }

    if (resultado && meta) {
      despacharQuestao({
        ...meta,
        resultado,
        timestamp: Date.now()
      });
      limparTentativa();
    }
  };

  activeContainerObserver = new MutationObserver(() => {
    verificarResultadoNoContainer();
  });

  activeContainerObserver.observe(container, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'data-result', 'data-status']
  });

  // Janela de expiração de 8 segundos (evita falsos positivos tardios)
  containerObserverTimeout = setTimeout(() => {
    limparTentativa();
  }, 8000);
}

function limparTentativa() {
  if (activeContainerObserver) {
    activeContainerObserver.disconnect();
    activeContainerObserver = null;
  }
  if (containerObserverTimeout) {
    clearTimeout(containerObserverTimeout);
    containerObserverTimeout = null;
  }
  pendingAttempt = null;
}

// ==============================================================================
// 3. ESCUTA RESPOSTAS INTERCEPTADAS DO MAIN WORLD (Network First)
// ==============================================================================
window.addEventListener('message', (event) => {
  if (event.data?.type === 'QC_INTERCEPTED_ANSWER') {
    handleInterceptedApiResponse(event.data.payload, event.data.url, event.data.timestamp);
  }
});

function handleInterceptedApiResponse(payload: any, url: string, timestamp: number) {
  if (!payload || typeof payload !== 'object') return;

  // TRAVA DE SEGURANÇA: Se não houve clique ativo do usuário nos últimos 8 segundos, ignora!
  const now = Date.now();
  if (!pendingAttempt || (now - pendingAttempt.timestamp) > 8000) {
    console.debug('[QConcursos Live Collector] Resposta de API ignorada (sem clique ativo pendente do usuário).');
    return;
  }

  const isAcerto = Boolean(
    payload.is_correct === true ||
    payload.correct === true ||
    payload.acertou === true ||
    payload.status === 'correct' ||
    payload.data?.is_correct === true
  );

  const isErro = Boolean(
    payload.is_correct === false ||
    payload.correct === false ||
    payload.acertou === false ||
    payload.status === 'incorrect' ||
    payload.data?.is_correct === false
  );

  if (!isAcerto && !isErro) return;

  // Extrai o ID da questão a partir do payload ou URL
  const idMatch = url.match(/questoes\/([0-9]+)/) || url.match(/questions\/([0-9]+)/);
  const qIdNum = payload.question_id || payload.id || (idMatch ? idMatch[1] : null);
  const qId = qIdNum ? `Q${qIdNum}` : pendingAttempt.questionId;

  const container = pendingAttempt.container;
  const meta = extrairMetadadosDOM(container);

  if (meta) {
    despacharQuestao({
      ...meta,
      questionId: qId,
      resultado: isAcerto ? 'ACERTO' : 'ERRO',
      timestamp: Date.now()
    });
    limparTentativa();
  }
}

// ==============================================================================
// 4. EXTRAÇÃO PRECISA DE METADADOS (restrita ao cabeçalho da questão)
// ==============================================================================
function extrairMetadadosDOM(container: Element) {
  const idEl = container.querySelector('.q-id, [data-question-id], a[href*="/questoes/"]');
  const rawIdAttr = container.getAttribute('data-question-id');
  const rawId = rawIdAttr || idEl?.textContent?.trim().replace(/[^0-9]/g, '') || '';
  
  if (!rawId) return null;
  const questionId = `Q${rawId}`;

  // Extração de Breadcrumbs RESTRITA ao cabeçalho da questão
  const header = container.querySelector(
    '.q-question-header, .js-question-header, .q-question-breadcrumb, .question-header'
  ) || container;

  const breadcrumbEls = Array.from(
    header.querySelectorAll('.q-question-breadcrumb a, .breadcrumb a')
  );

  const breadcrumbs = breadcrumbEls
    .map(el => el.textContent?.trim() || '')
    .filter(t => t.length > 0 && !t.toLowerCase().includes('início') && !t.toLowerCase().includes('questões'));

  const materiaRaw = breadcrumbs[0] || 'Controle Externo';
  const topicosRaw = breadcrumbs.slice(1);

  const metaText = container.querySelector('.q-question-info, .q-meta, .q-meta-items, .q-question-header')?.textContent || '';
  const bancaMatch = metaText.match(/Banca:\s*([^\s,]+(?:\s+[^\s,]+)*)/i) ||
                     metaText.match(/(CEBRASPE|CESPE|FGV|FCC|VUNESP|QUADRIX|AOCP|IBFC)/i);
  const banca = bancaMatch ? bancaMatch[1].trim() : 'CEBRASPE';

  return {
    questionId,
    materiaRaw,
    topicosRaw: topicosRaw.length > 0 ? topicosRaw : ['Geral'],
    tags: breadcrumbs,
    banca
  };
}

// ==============================================================================
// 5. DESPACHO SEGURO E IDEMPOTENTE
// ==============================================================================
function despacharQuestao(dados: QCRawQuestionEvent) {
  const dedupKey = `${dados.questionId}_${dados.resultado}`;
  if (processedQuestionsInTab.has(dedupKey)) {
    console.debug(`[QConcursos Live Collector] Questão ${dedupKey} já processada nesta aba. Ignorando.`);
    return;
  }
  processedQuestionsInTab.add(dedupKey);

  console.log(`[QConcursos Live Collector] ✅ Capturada questão legítima: ${dados.questionId} (${dados.materiaRaw}) -> ${dados.resultado}`);

  try {
    chrome.runtime.sendMessage(
      {
        type: 'INGEST_QC_QUESTION',
        data: dados
      },
      (response) => {
        if (chrome.runtime.lastError) {
          console.warn('[QConcursos Live Collector] Aviso no envio:', chrome.runtime.lastError.message);
        }
      }
    );
  } catch (e) {
    console.warn('[QConcursos Live Collector] Falha na comunicação com Background:', e);
  }
}
