/**
 * TCU Auditor — QConcursos Live Collector (v2.1.0)
 * interceptor-main.js (Executa no MAIN WORLD da página do QConcursos)
 * Interceptação de Fetch & XMLHttpRequest em tempo real para captura precisa de gabaritos.
 */
(function initQConcursosMainInterceptor() {
  if (window.__TCU_QC_INTERCEPTOR_ACTIVE__) return;
  window.__TCU_QC_INTERCEPTOR_ACTIVE__ = true;

  console.log('[TCU Sync] 🚀 Interceptor Ativo no MAIN World (Fetch + XHR Hook)');

  function extrairQuestionIdDeUrlOuPayload(url, json, reqBody) {
    if (!url && !json && !reqBody) return null;

    // 1. Tentar extrair do JSON de resposta
    if (json) {
      if (json.question_id) return String(json.question_id);
      if (json.questao_id) return String(json.questao_id);
      if (json.id && (json.is_correct !== undefined || json.correct !== undefined)) return String(json.id);
      if (json.data?.question_id) return String(json.data.question_id);
      if (json.data?.id) return String(json.data.id);
      if (json.question?.id) return String(json.question.id);
      if (json.question?.code) return String(json.question.code);
    }

    // 2. Tentar extrair do corpo da requisição
    if (reqBody) {
      try {
        const parsed = typeof reqBody === 'string' ? JSON.parse(reqBody) : reqBody;
        if (parsed.question_id) return String(parsed.question_id);
        if (parsed.questao_id) return String(parsed.questao_id);
      } catch (e) {}
    }

    // 3. Tentar extrair da URL
    if (url) {
      const match = url.match(/quest(?:oes|ions)\/(?:Q)?(\d+)/i) ||
                    url.match(/answers\/(?:Q)?(\d+)/i) ||
                    url.match(/\/(\d{3,10})(?:\/|\?|$)/);
      if (match) return match[1];
    }

    return null;
  }

  function isEndpointRespostaQConcursos(url, json) {
    const u = String(url || '').toLowerCase();
    // Excluir explicitamente endpoints secundários (favoritar, caderno, comentário, estatística, etc.)
    if (/(favorit|bookmark|caderno|notebook|coment|comment|like|dislike|report|denunc|estatist|stats|analytics|track|notification)/.test(u)) {
      return false;
    }
    // Aceitar endpoints reais de resposta
    if (/\/quest(?:oes|ions)\/(?:q)?\d+.*(?:responder|answer|submit|gabarito)/i.test(u) ||
        /\/answers?(?:\/|$|\?)/i.test(u) ||
        /\/submissions?(?:\/|$|\?)/i.test(u) ||
        /\/responder(?:\/|$|\?)/i.test(u)) {
      return true;
    }
    // Ou se o JSON trouxer indicador booleano explícito de correção
    if (json && typeof json === 'object') {
      const hasExplicitBool =
        typeof json.is_correct === 'boolean' ||
        typeof json.correct === 'boolean' ||
        typeof json.acertou === 'boolean' ||
        typeof json.data?.is_correct === 'boolean' ||
        typeof json.data?.correct === 'boolean' ||
        typeof json.data?.acertou === 'boolean';
      if (hasExplicitBool) return true;
    }
    return false;
  }

  function avaliarStatusResposta(json) {
    if (!json || typeof json !== 'object') return null;

    // Campos booleanos diretos
    if (json.is_correct === true || json.correct === true || json.acertou === true || json.data?.is_correct === true || json.data?.correct === true || json.data?.acertou === true) {
      return 'ACERTO';
    }
    if (json.is_correct === false || json.correct === false || json.acertou === false || json.data?.is_correct === false || json.data?.correct === false || json.data?.acertou === false) {
      return 'ERRO';
    }

    // Campos de status string explícitos (NUNCA tratar status === 'success' como ACERTO)
    const status = String(json.status || json.result || json.data?.status || json.data?.result || '').toLowerCase();
    if (status === 'correct' || status === 'certo' || status === 'acertou') {
      return 'ACERTO';
    }
    if (status === 'incorrect' || status === 'errado' || status === 'errou' || status === 'wrong') {
      return 'ERRO';
    }

    return null;
  }

  function notificarRespostaInterceptada(url, json, reqBody) {
    if (!isEndpointRespostaQConcursos(url, json)) return;
    const resultado = avaliarStatusResposta(json);
    if (!resultado) return;

    const rawId = extrairQuestionIdDeUrlOuPayload(url, json, reqBody);
    const questionId = rawId ? (rawId.startsWith('Q') ? rawId.toUpperCase() : `Q${rawId}`) : null;

    window.postMessage({
      type: 'TCU_QC_INTERCEPTED_ANSWER',
      detail: {
        resultado,
        questionId,
        url,
        payload: json,
        timestamp: Date.now()
      }
    }, '*');

    console.log(`[TCU Sync] ⚡ Resposta Interceptada na Rede: ${questionId || 'N/A'} -> ${resultado}`);
  }

  // =========================================================================
  // 1. INTERCEPTAÇÃO DE FETCH
  // =========================================================================
  const originalFetch = window.fetch;
  if (typeof originalFetch === 'function') {
    window.fetch = async function (...args) {
      const response = await originalFetch.apply(this, args);
      try {
        const input = args[0];
        const init = args[1];
        const method = (init?.method || (typeof input === 'object' && input.method) || 'GET').toUpperCase();

        if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
          const url = typeof input === 'string' ? input : input?.url || '';
          const reqBody = init?.body || (typeof input === 'object' && input.body) || null;

          // Se for endpoint provável de resposta ou se tiver payload de resposta
          const clone = response.clone();
          clone.json().then(json => {
            notificarRespostaInterceptada(url, json, reqBody);
          }).catch(() => {});
        }
      } catch (e) {}
      return response;
    };
  }

  // =========================================================================
  // 2. INTERCEPTAÇÃO DE XMLHTTPREQUEST
  // =========================================================================
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this._tcu_method = String(method || 'GET').toUpperCase();
    this._tcu_url = String(url || '');
    return origOpen.apply(this, [method, url, ...rest]);
  };

  XMLHttpRequest.prototype.send = function (body) {
    this.addEventListener('load', () => {
      try {
        const method = this._tcu_method || 'GET';
        if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
          const json = JSON.parse(this.responseText);
          notificarRespostaInterceptada(this._tcu_url, json, body);
        }
      } catch (e) {}
    });
    return origSend.apply(this, [body]);
  };
})();
