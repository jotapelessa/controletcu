// interceptor-main.ts (Roda no MAIN world da página do QConcursos)
// STRICT USER-ACTION GUARD: Intercepta EXCLUSIVAMENTE requisições ativas de submissão (POST/PUT)
(function initQConcursosInterceptor() {
  const originalFetch = window.fetch;
  if (typeof originalFetch === 'function') {
    window.fetch = async function (...args) {
      const response = await originalFetch.apply(this, args);
      try {
        const input = args[0];
        const init = args[1];
        const method = (init?.method || (typeof input === 'object' && (input as Request).method) || 'GET').toUpperCase();

        // 1. REJEIÇÃO IMEDIATA: Apenas métodos mutantes de resposta ativa são considerados
        if (method !== 'POST' && method !== 'PUT' && method !== 'PATCH') {
          return response;
        }

        const url = typeof input === 'string' ? input : (input as Request)?.url || '';
        
        // 2. URL FILTER: Apenas endpoints de submissão de respostas
        const isAnswerEndpoint = (
          url.includes('/answers') ||
          url.includes('/responder') ||
          url.includes('/solve') ||
          url.includes('/submit_answer') ||
          Boolean(url.match(/\/questoes\/[0-9]+\/(?:responder|answers|solve)/i))
        );

        if (isAnswerEndpoint) {
          const clone = response.clone();
          clone.json().then(json => {
            // 3. Validação de payload de resultado de resposta
            const hasAnswerStatus = (
              json?.is_correct !== undefined ||
              json?.correct !== undefined ||
              json?.acertou !== undefined ||
              json?.status === 'correct' ||
              json?.status === 'incorrect' ||
              json?.data?.is_correct !== undefined
            );

            if (hasAnswerStatus) {
              window.postMessage(
                {
                  type: 'QC_INTERCEPTED_ANSWER',
                  url,
                  payload: json,
                  timestamp: Date.now()
                },
                '*'
              );
            }
          }).catch(() => {});
        }
      } catch (e) {
        // Ignora erros de stream
      }
      return response;
    };
  }

  // Intercepta também XMLHttpRequest com filtro de método estrito
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    (this as any)._qc_method = String(method || 'GET').toUpperCase();
    (this as any)._qc_url = String(url || '');
    return origOpen.apply(this, [method, url, ...rest] as any);
  };

  XMLHttpRequest.prototype.send = function (body) {
    this.addEventListener('load', function () {
      try {
        const method = (this as any)._qc_method || 'GET';
        if (method !== 'POST' && method !== 'PUT' && method !== 'PATCH') {
          return;
        }

        const url = (this as any)._qc_url || '';
        const isAnswerEndpoint = (
          url.includes('/answers') ||
          url.includes('/responder') ||
          url.includes('/solve') ||
          url.includes('/submit_answer')
        );

        if (isAnswerEndpoint) {
          const json = JSON.parse(this.responseText);
          const hasAnswerStatus = (
            json?.is_correct !== undefined ||
            json?.correct !== undefined ||
            json?.acertou !== undefined ||
            json?.status === 'correct' ||
            json?.status === 'incorrect' ||
            json?.data?.is_correct !== undefined
          );

          if (hasAnswerStatus) {
            window.postMessage(
              {
                type: 'QC_INTERCEPTED_ANSWER',
                url,
                payload: json,
                timestamp: Date.now()
              },
              '*'
            );
          }
        }
      } catch {}
    });
    return origSend.apply(this, [body] as any);
  };

  console.log('[QConcursos Live Collector] Interceptor estrito no MAIN world ativado com sucesso.');
})();
