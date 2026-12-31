// content/qconcursos-observer.js
// Script injetado nas páginas de questões do QConcursos (v2.14.0 - Timer 30s & Top 5 HUD)

(function () {
  'use strict';

  console.log('[TCU Sync] 🚀 Content Script v2.14.0 ativado em:', window.location.href);

  const ultimaSubmissaoPorQuestao = new Map();
  const COOLDOWN_SUBMISSAO_MS = 1500;
  const submissoesAtivas = new Map();
  const cardStartTimes = new WeakMap();

  function isEmCooldownSubmissao(questaoId) {
    if (!questaoId) return false;
    const ultimo = ultimaSubmissaoPorQuestao.get(questaoId);
    return typeof ultimo === 'number' && (Date.now() - ultimo) < COOLDOWN_SUBMISSAO_MS;
  }

  function registrarCooldownSubmissao(questaoId) {
    if (questaoId) {
      ultimaSubmissaoPorQuestao.set(questaoId, Date.now());
    }
  }
  const pageLoadTimeMs = Date.now();
  const api = typeof browser !== 'undefined' ? browser : chrome;
  let contextoInvalidado = false;

  function isContextoExtensaoValido() {
    try {
      return Boolean(api && api.runtime && api.runtime.id);
    } catch (e) {
      return false;
    }
  }

  function exibirAvisoContextoInvalidado() {
    contextoInvalidado = true;
    try {
      obterOuCriarHud();
      if (hudShadow) {
        const warnEl = hudShadow.getElementById('tcu-hud-context-warning');
        if (warnEl) {
          warnEl.style.display = 'block';
        }
      }
    } catch (e) {}
  }

  function safeStorageSet(obj) {
    if (!isContextoExtensaoValido()) return;
    try {
      if (api && api.storage && api.storage.local) {
        api.storage.local.set(obj, () => {
          try {
            if (api.runtime && api.runtime.lastError && String(api.runtime.lastError.message || '').includes('invalidated')) {
              exibirAvisoContextoInvalidado();
            }
          } catch (e) {}
        });
      }
    } catch (e) {
      exibirAvisoContextoInvalidado();
    }
  }

  function safeStorageGet(keys, cb) {
    if (!isContextoExtensaoValido()) return;
    try {
      if (api && api.storage && api.storage.local) {
        api.storage.local.get(keys, res => {
          try {
            if (api.runtime && api.runtime.lastError) {
              if (String(api.runtime.lastError.message || '').includes('invalidated')) {
                exibirAvisoContextoInvalidado();
              }
              return;
            }
            cb(res);
          } catch (err) {}
        });
      }
    } catch (e) {
      exibirAvisoContextoInvalidado();
    }
  }

  function safeStorageRemove(keys) {
    if (!isContextoExtensaoValido()) return;
    try {
      if (api && api.storage && api.storage.local) {
        api.storage.local.remove(keys, () => {
          try { void api.runtime?.lastError; } catch (e) {}
        });
      }
    } catch (e) {
      exibirAvisoContextoInvalidado();
    }
  }

  function safeSendMessage(payload, cb) {
    if (!isContextoExtensaoValido()) {
      exibirAvisoContextoInvalidado();
      return;
    }
    try {
      if (api && api.runtime && api.runtime.sendMessage) {
        api.runtime.sendMessage(payload, resposta => {
          try {
            const err = api.runtime && api.runtime.lastError;
            if (err) {
              console.warn('[TCU Sync] Aviso sendMessage:', err.message);
              if (String(err.message || '').includes('invalidated')) {
                exibirAvisoContextoInvalidado();
              }
              return;
            }
            if (typeof cb === 'function') cb(resposta);
          } catch (e) {}
        });
      }
    } catch (e) {
      console.warn('[TCU Sync] Contexto da extensão invalidado:', e);
      exibirAvisoContextoInvalidado();
    }
  }

  function calcularTempoGastoSegundos(container) {
    const startMs = (container && cardStartTimes.get(container)) || pageLoadTimeMs;
    const diffSec = Math.round((Date.now() - startMs) / 1000);
    return Math.min(600, Math.max(1, diffSec));
  }

  function hashDeterministicoEnunciado(container) {
    const raw = (container && (container.innerText || container.textContent)) ? String(container.innerText || container.textContent) : '';
    const norm = raw.replace(/\s+/g, ' ').trim().slice(0, 400);
    if (!norm) return 'QH_EMPTY';
    let hash = 2166136261;
    for (let i = 0; i < norm.length; i++) {
      hash ^= norm.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return 'QH_' + (hash >>> 0).toString(36).toUpperCase();
  }

  let isMinimizado = false;
  try {
    isMinimizado = localStorage.getItem('tcu_hud_minimizado') === 'true';
  } catch (e) {}

  let hudHost = null;
  let hudShadow = null;

  const INATIVIDADE_TIMER_MS = 30000;
  let timerIntervalId = null;

  const estadoSessao = {
    total: 0,
    acertos: 0,
    erros: 0,
    ultimaQuestao: null,
    ultimoMapeamento: null,
    recentes: [],
    timer: {
      accumulatedMs: 0,
      running: false,
      started: false,
      lastActivityMs: 0,
      pausedByInactivity: false
    }
  };

  function formatarDuracaoTimer(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    const pad = n => String(n).padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  function atualizarEstadoTimerPorInatividade() {
    const t = estadoSessao.timer;
    if (!t || !t.running) return false;
    const now = Date.now();
    const diff = now - (t.lastActivityMs || now);
    if (diff >= INATIVIDADE_TIMER_MS) {
      t.accumulatedMs += INATIVIDADE_TIMER_MS;
      t.running = false;
      t.pausedByInactivity = true;
      salvarEstadoSessaoPersistido();
      return true;
    }
    return false;
  }

  function getTempoTimerAtualMs() {
    const t = estadoSessao.timer;
    if (!t) return 0;
    atualizarEstadoTimerPorInatividade();
    if (!t.running) return t.accumulatedMs || 0;
    const elapsed = Math.min(INATIVIDADE_TIMER_MS, Math.max(0, Date.now() - (t.lastActivityMs || Date.now())));
    return (t.accumulatedMs || 0) + elapsed;
  }

  function registrarAtividadeTimer(iniciarSeParado = false) {
    const t = estadoSessao.timer;
    if (!t) return;
    if (!t.started && !iniciarSeParado) return;
    const now = Date.now();
    if (t.running && t.lastActivityMs > 0) {
      t.accumulatedMs += Math.min(INATIVIDADE_TIMER_MS, Math.max(0, now - t.lastActivityMs));
    }
    t.started = true;
    t.running = true;
    t.pausedByInactivity = false;
    t.lastActivityMs = now;
    iniciarLoopTimerHud();
    atualizarTimerHudVisual();
  }

  function iniciarLoopTimerHud() {
    if (timerIntervalId) return;
    timerIntervalId = setInterval(() => {
      if (!estadoSessao.timer.started) return;
      atualizarEstadoTimerPorInatividade();
      atualizarTimerHudVisual();
    }, 1000);
  }

  function registrarRecenteNoHud(payload, mapeamento) {
    const m = mapeamento || payload.mapeamento || {};
    const item = {
      questaoId: payload.questaoId || payload.questionId || 'Q',
      resultado: String(payload.resultado || 'ACERTO').toUpperCase(),
      banca: payload.banca && payload.banca !== 'Banca' ? payload.banca : '',
      materiaSigla: m.materiaSigla || 'TCU',
      materiaNome: m.materiaNome || payload.disciplinaQC || 'Matéria',
      assunto: payload.assuntoQC || m.aulaTitulo || '',
      timestamp: payload.timestamp || Date.now()
    };
    estadoSessao.recentes = [item, ...(Array.isArray(estadoSessao.recentes) ? estadoSessao.recentes : [])].slice(0, 5);
  }

  // =========================================================================
  // =========================================================================
  // PERSISTÊNCIA DA SESSÃO CONTRA F5 / RECARREGAMENTO DE PÁGINA (v2.8.0)
  // =========================================================================
  function salvarEstadoSessaoPersistido() {
    try {
      localStorage.setItem('tcu_estado_sessao_v2_8', JSON.stringify(estadoSessao));
    } catch (e) {}
    try {
      safeStorageSet({
        tcu_estado_sessao_v2_8: estadoSessao
      });
    } catch (e) {}
  }

  function carregarEstadoSessaoPersistido() {
    try {
      const salvo = localStorage.getItem('tcu_estado_sessao_v2_8') || localStorage.getItem('tcu_estado_sessao_v2_7') || localStorage.getItem('tcu_estado_sessao_v2_6');
      if (salvo) {
        const dados = JSON.parse(salvo);
        if (dados && typeof dados.total === 'number') {
          estadoSessao.total = dados.total;
          estadoSessao.acertos = dados.acertos || 0;
          estadoSessao.erros = dados.erros || 0;
          estadoSessao.ultimaQuestao = dados.ultimaQuestao || null;
          estadoSessao.ultimoMapeamento = dados.ultimoMapeamento || null;
          if (Array.isArray(dados.recentes)) {
            estadoSessao.recentes = dados.recentes.slice(0, 5);
          }
          if (dados.timer && typeof dados.timer.accumulatedMs === 'number') {
            estadoSessao.timer = { ...estadoSessao.timer, ...dados.timer };
            atualizarEstadoTimerPorInatividade();
            if (estadoSessao.timer.started) iniciarLoopTimerHud();
          }
        }
      }
    } catch (e) {}

    safeStorageGet(['tcu_estado_sessao_v2_8', 'tcu_estado_sessao_v2_7'], res => {
      const d = res?.tcu_estado_sessao_v2_8 || res?.tcu_estado_sessao_v2_7;
      if (d && typeof d.total === 'number') {
        estadoSessao.total = d.total || estadoSessao.total;
        estadoSessao.acertos = d.acertos || estadoSessao.acertos;
        estadoSessao.erros = d.erros || estadoSessao.erros;
        estadoSessao.ultimaQuestao = d.ultimaQuestao || estadoSessao.ultimaQuestao;
        estadoSessao.ultimoMapeamento = d.ultimoMapeamento || estadoSessao.ultimoMapeamento;
        if (Array.isArray(d.recentes) && estadoSessao.recentes.length === 0) {
          estadoSessao.recentes = d.recentes.slice(0, 5);
        }
      }
      atualizarHudVisual();
    });

    // Sincroniza o HUD flutuante com os totais autoritativos de Hoje em tcu.local (paridade com Popup)
    safeSendMessage({ tipo: 'GET_SERVER_STATS' }, resp => {
      if (resp && resp.sucesso && resp.stats && resp.stats.hoje) {
        const h = resp.stats.hoje;
        estadoSessao.total = Number(h.totalQuestoes) || 0;
        estadoSessao.acertos = Number(h.totalAcertos) || 0;
        estadoSessao.erros = Number(h.totalErros) || 0;
        if (Array.isArray(resp.stats.recentes) && resp.stats.recentes.length > 0) {
          const r0 = resp.stats.recentes[0];
          estadoSessao.ultimaQuestao = {
            questionId: r0.questaoId || r0.questionId,
            disciplinaQC: r0.disciplinaQC || r0.materiaNome,
            resultado: r0.resultado
          };
          estadoSessao.ultimoMapeamento = {
            materiaSigla: r0.materiaSigla,
            aulaTitulo: r0.aulaTitulo
          };
          estadoSessao.recentes = resp.stats.recentes.slice(0, 5).map(r => ({
            questaoId: r.questaoId || r.questionId || 'Q',
            resultado: String(r.resultado || 'ACERTO').toUpperCase(),
            banca: r.banca && r.banca !== 'Banca' && r.banca !== 'Desconhecida' ? r.banca : '',
            materiaSigla: r.materiaSigla || 'TCU',
            materiaNome: r.materiaNome || r.disciplinaQC || 'Matéria',
            assunto: r.topico || r.assuntoQC || r.aulaTitulo || '',
            timestamp: r.data ? new Date(r.data).getTime() : Date.now()
          }));
        }
        atualizarHudVisual();
      }
    });
  }

  // Purga compulsória de todas as chaves residuais de seletores customizados
  try {
    localStorage.removeItem('tcu_custom_selectors');
    localStorage.removeItem('tcu_custom_selectors_v2_3');
    localStorage.removeItem('tcu_custom_selectors_v2_4');
    localStorage.removeItem('tcu_custom_selectors_v2_5');
  } catch (e) {}
  safeStorageRemove(['customSelectors', 'tcu_custom_selectors']);

  function resetarSessaoContadores() {
    estadoSessao.total = 0;
    estadoSessao.acertos = 0;
    estadoSessao.erros = 0;
    estadoSessao.ultimaQuestao = null;
    estadoSessao.ultimoMapeamento = null;
    estadoSessao.recentes = [];
    estadoSessao.timer = {
      accumulatedMs: 0,
      running: false,
      started: false,
      lastActivityMs: 0,
      pausedByInactivity: false
    };
    ultimaSubmissaoPorQuestao.clear();
    try {
      localStorage.removeItem('tcu_estado_sessao_v2_8');
      localStorage.removeItem('tcu_questoes_sincronizadas_v2_8');
      localStorage.removeItem('tcu_estado_sessao_v2_7');
      localStorage.removeItem('tcu_questoes_sincronizadas_v2_7');
      localStorage.removeItem('tcu_estado_sessao_v2_6');
      localStorage.removeItem('tcu_questoes_sincronizadas_v2_6');
    } catch (e) {}
    safeStorageRemove([
      'tcu_estado_sessao_v2_8', 'tcu_questoes_sincronizadas_v2_8',
      'tcu_estado_sessao_v2_7', 'tcu_questoes_sincronizadas_v2_7',
      'tcu_estado_sessao_v2_6', 'tcu_questoes_sincronizadas_v2_6'
    ]);
    console.log('[TCU Sync] ↺ Contadores locais da sessão zerados!');
    atualizarHudVisual();
  }

  // =========================================================================
  // 1. RECEPÇÃO DE RESPOSTAS DA CAMADA 1 (MAIN WORLD NETWORK INTERCEPT)
  // =========================================================================
  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.type !== 'TCU_QC_INTERCEPTED_ANSWER') return;

    const { resultado, questionId, payload: netPayload } = event.data.detail || {};
    if (!resultado) return;

    console.log(`[TCU Sync] ⚡ Resposta Interceptada (Camada 1): ${questionId || 'N/A'} -> ${resultado}`);

    let container = null;
    if (questionId) {
      container = localizarContainerPorId(questionId);
    }
    if (!container) {
      container = buscarContainerAtivoOuMaisRecente();
    }

    if (container) {
      avaliarQuestao(container, false, resultado.toLowerCase(), questionId);
    } else {
      avaliarQuestaoDireta(questionId, resultado.toLowerCase(), netPayload);
    }
    if (questionId) {
      limparSubmissao(questionId);
    }
  });

  // =========================================================================
  // 2. ALTERNAR MINIMIZADO DO FLOATING HUD
  // =========================================================================
  function alternarMinimizado(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!hudShadow) return;
    const hud = hudShadow.getElementById('tcu-floating-hud');
    const bodyEl = hudShadow.getElementById('tcu-hud-body');
    const btnMin = hudShadow.getElementById('tcu-hud-btn-minimize');
    if (!hud || !bodyEl || !btnMin) return;

    isMinimizado = !isMinimizado;
    try {
      localStorage.setItem('tcu_hud_minimizado', isMinimizado ? 'true' : 'false');
    } catch (err) {}

    if (isMinimizado) {
      hud.classList.add('tcu-hud-collapsed');
      bodyEl.style.setProperty('display', 'none', 'important');
      btnMin.innerText = '+';
    } else {
      hud.classList.remove('tcu-hud-collapsed');
      bodyEl.style.removeProperty('display');
      btnMin.innerText = '—';
    }
    atualizarHudVisual();
  }

  // =========================================================================
  // 3. ELEMENT PICKER TOTALMENTE DESATIVADO (v2.5.0)
  // Conforme solicitação do usuário, o Element Picker e seletores manuais foram
  // completamente desativados para evitar corrupção e seletores inválidos.
  // =========================================================================

  // =========================================================================
  // 4. FLOATING HUD REDESENHADO (SHADOW DOM ENCAPSULATION - v2.5.0)
  // =========================================================================
  function obterOuCriarHud() {
    hudHost = document.getElementById('tcu-floating-hud-root');
    if (!hudHost) {
      hudHost = document.createElement('div');
      hudHost.id = 'tcu-floating-hud-root';
      hudShadow = hudHost.attachShadow({ mode: 'open' });

      let cssUrl = '';
      try {
        cssUrl = (isContextoExtensaoValido() && api.runtime && api.runtime.getURL) ? api.runtime.getURL('content/styles.css') : '';
      } catch (e) {}

      hudShadow.innerHTML = `
        <style>
          :host {
            all: initial;
            position: fixed;
            top: 76px;
            right: 20px;
            z-index: 2147483647;
            display: block;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            color: #f8fafc;
            line-height: 1.4;
            user-select: none;
          }
          *, *::before, *::after {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
            font-family: inherit;
          }
          .tcu-hud-container {
            width: 332px;
            max-width: calc(100vw - 28px);
            background: rgba(15, 23, 42, 0.96);
            backdrop-filter: blur(16px);
            -webkit-backdrop-filter: blur(16px);
            border: 1px solid rgba(148, 163, 184, 0.25);
            border-radius: 14px;
            box-shadow: 0 16px 32px -4px rgba(0, 0, 0, 0.65), 0 0 1px 1px rgba(255, 255, 255, 0.08) inset;
            transition: width 0.25s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s ease;
            overflow: visible;
          }
          .tcu-hud-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 10px 13px;
            background: rgba(30, 41, 59, 0.9);
            border-bottom: 1px solid rgba(148, 163, 184, 0.15);
            border-radius: 14px 14px 0 0;
            cursor: grab;
          }
          .tcu-hud-header:active {
            cursor: grabbing;
          }
          .tcu-hud-title {
            display: flex;
            align-items: center;
            gap: 7px;
            font-weight: 700;
            font-size: 12px;
            color: #f1f5f9;
          }
          .tcu-hud-logo {
            font-size: 14px;
            line-height: 1;
          }
          .tcu-hud-pulse {
            width: 7px;
            height: 7px;
            background: #10b981;
            border-radius: 50%;
            box-shadow: 0 0 8px #10b981;
            animation: tcu-pulse-glow 2s infinite ease-in-out;
          }
          @keyframes tcu-pulse-glow {
            0%, 100% { opacity: 1; transform: scale(1); }
            50% { opacity: 0.4; transform: scale(0.85); }
          }
          .tcu-hud-badge {
            font-size: 10px;
            font-weight: 600;
            padding: 2px 5px;
            background: rgba(59, 130, 246, 0.15);
            color: #60a5fa;
            border: 1px solid rgba(59, 130, 246, 0.3);
            border-radius: 4px;
            letter-spacing: 0.3px;
          }
          .tcu-hud-actions {
            display: flex;
            align-items: center;
            gap: 4px;
          }
          .tcu-hud-btn-icon {
            background: transparent;
            border: 1px solid transparent;
            border-radius: 6px;
            color: #94a3b8;
            cursor: pointer;
            font-size: 12px;
            width: 24px;
            height: 24px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            transition: all 0.15s ease;
            padding: 0;
          }
          .tcu-hud-btn-icon:hover {
            background: rgba(255, 255, 255, 0.08);
            color: #f8fafc;
            border-color: rgba(255, 255, 255, 0.1);
          }
          .tcu-hud-body {
            padding: 12px 13px;
            display: flex;
            flex-direction: column;
            gap: 10px;
          }
          .tcu-hud-metrics-grid {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 6px;
          }
          .tcu-metric-item {
            background: rgba(30, 41, 59, 0.6);
            border: 1px solid rgba(148, 163, 184, 0.15);
            border-radius: 8px;
            padding: 6px 3px;
            text-align: center;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
          }
          .tcu-metric-num {
            font-size: 14px;
            font-weight: 800;
            line-height: 1.1;
            font-variant-numeric: tabular-nums;
          }
          .tcu-metric-num.tcu-total { color: #f8fafc; }
          .tcu-metric-num.tcu-acerto { color: #10b981; }
          .tcu-metric-num.tcu-erro { color: #ef4444; }
          .tcu-metric-num.tcu-taxa { color: #38bdf8; }
          .tcu-metric-lbl {
            font-size: 9px;
            color: #94a3b8;
            font-weight: 500;
            text-transform: uppercase;
            margin-top: 3px;
            letter-spacing: 0.3px;
          }
          .tcu-hud-timer-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            background: rgba(15, 23, 42, 0.72);
            border: 1px solid rgba(56, 189, 248, 0.22);
            border-radius: 8px;
            padding: 7px 10px;
          }
          .tcu-hud-timer-left {
            display: flex;
            align-items: center;
            gap: 6px;
            font-size: 11px;
            color: #cbd5e1;
            font-weight: 600;
          }
          .tcu-hud-timer-right {
            display: flex;
            align-items: center;
            gap: 6px;
          }
          .tcu-hud-timer-val {
            font-size: 14px;
            font-weight: 800;
            font-variant-numeric: tabular-nums;
            color: #38bdf8;
          }
          .tcu-hud-timer-pill {
            font-size: 9px;
            font-weight: 700;
            padding: 2px 6px;
            border-radius: 999px;
            text-transform: uppercase;
            letter-spacing: 0.3px;
          }
          .tcu-hud-timer-pill.ativo {
            background: rgba(16, 185, 129, 0.2);
            color: #34d399;
            border: 1px solid rgba(16, 185, 129, 0.4);
          }
          .tcu-hud-timer-pill.pausado {
            background: rgba(245, 158, 11, 0.2);
            color: #fbbf24;
            border: 1px solid rgba(245, 158, 11, 0.4);
          }
          .tcu-hud-timer-pill.aguardando {
            background: rgba(148, 163, 184, 0.15);
            color: #94a3b8;
            border: 1px solid rgba(148, 163, 184, 0.25);
          }
          .tcu-hud-recent-list {
            display: flex;
            flex-direction: column;
            gap: 5px;
          }
          .tcu-hud-recent-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
            padding: 5px 7px;
            background: rgba(15, 23, 42, 0.55);
            border: 1px solid rgba(148, 163, 184, 0.1);
            border-radius: 6px;
            font-size: 10.5px;
          }
          .tcu-hud-recent-main {
            display: flex;
            align-items: center;
            gap: 5px;
            min-width: 0;
            flex: 1;
          }
          .tcu-hud-recent-text {
            color: #e2e8f0;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .tcu-hud-recent-sigla {
            font-size: 9px;
            font-weight: 700;
            color: #38bdf8;
            background: rgba(56, 189, 248, 0.12);
            border: 1px solid rgba(56, 189, 248, 0.25);
            padding: 1px 4px;
            border-radius: 4px;
            flex-shrink: 0;
          }
          .tcu-hud-status-card {
            background: rgba(30, 41, 59, 0.45);
            border: 1px solid rgba(148, 163, 184, 0.12);
            border-radius: 8px;
            padding: 8px 10px;
            font-size: 11px;
          }
          .tcu-hud-status-title {
            font-size: 10px;
            color: #94a3b8;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.4px;
            margin-bottom: 5px;
          }
          .tcu-hud-status-content {
            font-size: 11px;
            color: #e2e8f0;
            line-height: 1.35;
            word-break: break-word;
          }
          .tcu-status-pill {
            display: inline-block;
            font-size: 9px;
            font-weight: 700;
            padding: 2px 6px;
            border-radius: 4px;
            margin-right: 4px;
            text-transform: uppercase;
            letter-spacing: 0.3px;
            vertical-align: middle;
          }
          .tcu-status-pill.acerto {
            background: rgba(16, 185, 129, 0.2);
            color: #34d399;
            border: 1px solid rgba(16, 185, 129, 0.4);
          }
          .tcu-status-pill.erro {
            background: rgba(239, 68, 68, 0.2);
            color: #f87171;
            border: 1px solid rgba(239, 68, 68, 0.4);
          }
          .tcu-hud-footer {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding-top: 3px;
            border-top: 1px solid rgba(148, 163, 184, 0.1);
            gap: 8px;
          }
          .tcu-hud-btn-link {
            color: #38bdf8;
            text-decoration: none;
            font-size: 11px;
            font-weight: 600;
            transition: color 0.15s ease;
          }
          .tcu-hud-btn-link:hover {
            color: #7dd3fc;
            text-decoration: underline;
          }
          .tcu-hud-btn-subtle {
            background: rgba(255, 255, 255, 0.05);
            border: 1px solid rgba(148, 163, 184, 0.2);
            border-radius: 6px;
            color: #cbd5e1;
            font-size: 10px;
            font-weight: 600;
            padding: 3px 8px;
            cursor: pointer;
            transition: all 0.15s ease;
          }
          .tcu-hud-btn-subtle:hover {
            background: rgba(255, 255, 255, 0.1);
            color: #f8fafc;
          }
          .tcu-hud-collapsed {
            width: auto !important;
            border-radius: 10px !important;
          }
          .tcu-hud-collapsed .tcu-hud-header {
            border-bottom: none !important;
            padding: 7px 11px !important;
          }
        </style>
        ${cssUrl ? `<link rel="stylesheet" href="${cssUrl}">` : ''}
        <div class="tcu-hud-container" id="tcu-floating-hud">
          <div class="tcu-hud-header" id="tcu-hud-drag-handle">
            <div class="tcu-hud-title">
              <span class="tcu-hud-logo">⚖️</span>
              <span id="tcu-hud-title-text">${isMinimizado ? 'TCU Live' : 'TCU Live Sync'}</span>
              <span class="tcu-hud-pulse" title="Conexão LAN Ativa"></span>
              <span class="tcu-hud-badge" id="tcu-hud-version">v2.14.0</span>
            </div>
            <div class="tcu-hud-actions">
              <button id="tcu-hud-btn-reset" class="tcu-hud-btn-icon" title="Resetar Contadores da Sessão">↺</button>
              <button id="tcu-hud-btn-minimize" class="tcu-hud-btn-icon" title="Minimizar / Expandir">${isMinimizado ? '+' : '—'}</button>
            </div>
          </div>
          <div class="tcu-hud-body" id="tcu-hud-body" ${isMinimizado ? 'style="display:none!important;"' : ''}>
            <div class="tcu-hud-metrics-grid">
              <div class="tcu-metric-item">
                <span class="tcu-metric-num tcu-total" id="tcu-metric-total">0</span>
                <span class="tcu-metric-lbl">Total</span>
              </div>
              <div class="tcu-metric-item">
                <span class="tcu-metric-num tcu-acerto" id="tcu-metric-acertos">0</span>
                <span class="tcu-metric-lbl">Acertos</span>
              </div>
              <div class="tcu-metric-item">
                <span class="tcu-metric-num tcu-erro" id="tcu-metric-erros">0</span>
                <span class="tcu-metric-lbl">Erros</span>
              </div>
              <div class="tcu-metric-item">
                <span class="tcu-metric-num tcu-taxa" id="tcu-metric-taxa">0%</span>
                <span class="tcu-metric-lbl">Taxa</span>
              </div>
            </div>
            <div class="tcu-hud-timer-bar">
              <div class="tcu-hud-timer-left">
                <span>⏱️</span>
                <span>Tempo de Questões</span>
              </div>
              <div class="tcu-hud-timer-right">
                <span class="tcu-hud-timer-val" id="tcu-hud-timer-val">00:00</span>
                <span class="tcu-hud-timer-pill aguardando" id="tcu-hud-timer-pill">AGUARDANDO</span>
              </div>
            </div>
            <div id="tcu-hud-context-warning" style="display:${contextoInvalidado ? 'block' : 'none'};background:rgba(244,63,94,0.18);border:1px solid rgba(244,63,94,0.45);color:#fda4af;font-size:10px;padding:6px 8px;border-radius:8px;margin-bottom:8px;">
              ⚠️ Extensão atualizada. Pressione <strong>F5</strong> nesta aba para reconectar.
            </div>
            <div class="tcu-hud-status-card">
              <div class="tcu-hud-status-title">Últimas 5 Questões Resolvidas</div>
              <div class="tcu-hud-recent-list" id="tcu-hud-last-status">
                <div class="tcu-hud-status-content">Aguardando resolução ativa...</div>
              </div>
            </div>
            <div class="tcu-hud-footer">
              <a href="http://tcu.local/material" target="_blank" class="tcu-hud-btn-link">Ver no TCU Auditor ↗</a>
              <div style="display:flex;gap:5px;">
                <button id="tcu-hud-btn-reset-footer" class="tcu-hud-btn-subtle" title="Zerar contadores da sessão">Zerar</button>
                <button id="tcu-hud-btn-forcar" class="tcu-hud-btn-subtle" title="Sincronizar questão manualmente">Manual</button>
              </div>
            </div>
          </div>
        </div>
      `;

      if (isMinimizado) {
        const hudEl = hudShadow.getElementById('tcu-floating-hud');
        if (hudEl) hudEl.classList.add('tcu-hud-collapsed');
      }
      document.body.appendChild(hudHost);

      hudShadow.getElementById('tcu-hud-btn-minimize')?.addEventListener('click', alternarMinimizado);
      hudShadow.getElementById('tcu-hud-btn-reset')?.addEventListener('click', resetarSessaoContadores);
      hudShadow.getElementById('tcu-hud-btn-reset-footer')?.addEventListener('click', resetarSessaoContadores);
      hudShadow.getElementById('tcu-hud-btn-forcar')?.addEventListener('click', () => {
        const containers = buscarContainersQuestoes();
        containers.forEach(c => avaliarQuestao(c, true));
      });

      configurarDragHud(hudHost, hudShadow);
    }
    return hudShadow ? hudShadow.getElementById('tcu-floating-hud') : null;
  }

  function atualizarTimerHudVisual() {
    if (!hudShadow) return;
    const valEl = hudShadow.getElementById('tcu-hud-timer-val');
    const pillEl = hudShadow.getElementById('tcu-hud-timer-pill');
    const ms = getTempoTimerAtualMs();
    if (valEl) valEl.innerText = formatarDuracaoTimer(ms);
    if (pillEl) {
      const t = estadoSessao.timer;
      if (!t || !t.started) {
        pillEl.innerText = 'AGUARDANDO';
        pillEl.className = 'tcu-hud-timer-pill aguardando';
      } else if (t.running) {
        pillEl.innerText = 'ATIVO';
        pillEl.className = 'tcu-hud-timer-pill ativo';
      } else {
        pillEl.innerText = 'PAUSADO 30s';
        pillEl.className = 'tcu-hud-timer-pill pausado';
      }
    }
  }

  function atualizarHudVisual() {
    if (!hudShadow) return;
    const totalEl = hudShadow.getElementById('tcu-metric-total');
    const acertosEl = hudShadow.getElementById('tcu-metric-acertos');
    const errosEl = hudShadow.getElementById('tcu-metric-erros');
    const taxaEl = hudShadow.getElementById('tcu-metric-taxa');
    const lastEl = hudShadow.getElementById('tcu-hud-last-status');
    const titleText = hudShadow.getElementById('tcu-hud-title-text');

    if (totalEl) totalEl.innerText = estadoSessao.total;
    if (acertosEl) acertosEl.innerText = estadoSessao.acertos;
    if (errosEl) errosEl.innerText = estadoSessao.erros;

    const taxa = estadoSessao.total > 0 ? Math.round((estadoSessao.acertos / estadoSessao.total) * 100) : 0;
    if (taxaEl) taxaEl.innerText = `${taxa}%`;

    if (titleText) {
      titleText.innerText = isMinimizado
        ? `TCU: ${estadoSessao.total} res • ${taxa}%`
        : 'TCU Live Sync';
    }

    atualizarTimerHudVisual();

    if (lastEl) {
      const lista = Array.isArray(estadoSessao.recentes) ? estadoSessao.recentes.slice(0, 5) : [];
      if (lista.length > 0) {
        lastEl.innerHTML = lista.map(item => {
          const ehAcerto = item.resultado === 'acerto' || item.resultado === 'ACERTO';
          const detalhe = [item.banca, item.assunto || item.materiaNome].filter(Boolean).join(' · ');
          return `
            <div class="tcu-hud-recent-row">
              <div class="tcu-hud-recent-main">
                <span class="tcu-status-pill ${ehAcerto ? 'acerto' : 'erro'}">${ehAcerto ? '✓' : '✗'}</span>
                <strong>${item.questaoId}</strong>
                <span class="tcu-hud-recent-text" title="${detalhe}">${detalhe || item.materiaNome || ''}</span>
              </div>
              <span class="tcu-hud-recent-sigla">${item.materiaSigla || 'TCU'}</span>
            </div>
          `;
        }).join('');
      } else if (estadoSessao.ultimaQuestao) {
        const q = estadoSessao.ultimaQuestao;
        const m = estadoSessao.ultimoMapeamento || {};
        const ehAcerto = q.resultado === 'acerto' || q.resultado === 'ACERTO';
        lastEl.innerHTML = `
          <div class="tcu-hud-recent-row">
            <div class="tcu-hud-recent-main">
              <span class="tcu-status-pill ${ehAcerto ? 'acerto' : 'erro'}">${ehAcerto ? '✓' : '✗'}</span>
              <strong>${q.questaoId}</strong>
              <span class="tcu-hud-recent-text">${m.aulaTitulo || q.assuntoQC || ''}</span>
            </div>
            <span class="tcu-hud-recent-sigla">${m.materiaSigla || 'TCU'}</span>
          </div>
        `;
      } else {
        lastEl.innerHTML = '<div class="tcu-hud-status-content">Aguardando resolução ativa...</div>';
      }
    }
  }

  function configurarDragHud(host, shadow) {
    const handle = shadow.getElementById('tcu-hud-drag-handle');
    if (!handle || !host) return;
    let isDragging = false;
    let startX, startY, initialLeft, initialTop;

    handle.addEventListener('mousedown', e => {
      if (e.target.tagName === 'BUTTON' || e.target.closest('button')) return;
      isDragging = true;
      startX = e.clientX;
      startY = e.clientY;
      const rect = host.getBoundingClientRect();
      initialLeft = rect.left;
      initialTop = rect.top;
      host.style.bottom = 'auto';
      host.style.right = 'auto';
      host.style.left = initialLeft + 'px';
      host.style.top = initialTop + 'px';
      e.preventDefault();
    });

    document.addEventListener('mousemove', e => {
      if (!isDragging) return;
      host.style.left = (initialLeft + (e.clientX - startX)) + 'px';
      host.style.top = (initialTop + (e.clientY - startY)) + 'px';
    });

    document.addEventListener('mouseup', () => {
      isDragging = false;
    });
  }

  // =========================================================================
  // 5. LOCALIZAÇÃO E ISOLAMENTO DE CONTAINERS POR QUESTÃO (v2.3.0)
  // =========================================================================
  function obterContainerQuestaoIndividual(elemento) {
    if (!elemento) return null;

    // Se o elemento for um botão, input, ou estiver dentro de um botão, começamos a subir a partir do pai
    const btnOuInput = elemento.closest('button, input, [role="button"], a');
    let alvo = (btnOuInput && btnOuInput.parentElement) ? btnOuInput.parentElement : elemento;

    // 1. Busca por cards canônicos do QConcursos (js-question-item, q-question-item, article)
    const cardCanonica = alvo.closest(
      '.js-question-item, .q-question-item, .q-item, div.js-question, div[id^="question_"], div[id^="q_"], article[class*="question"], article'
    );
    if (cardCanonica && cardCanonica.tagName !== 'BUTTON') {
      return cardCanonica;
    }

    // 2. Escalada hierárquica garantindo que o card englobe código, alternativas e feedback
    let atual = alvo;
    let fallback = null;
    while (atual && atual !== document.body && atual !== document.documentElement) {
      if (atual.tagName === 'BUTTON' || atual.tagName === 'INPUT') {
        atual = atual.parentElement;
        continue;
      }

      const temRadioOuAlternativa = atual.querySelector('input[type="radio"], [role="radio"], .q-item-enum, [class*="option"], .js-question-option');
      const temBtnResp = atual.querySelector('.js-answer-btn, button');
      const temLinkOuCodigo = atual.querySelector('a[href*="/questoes/"], .js-question-id') || /\bQ\d{4,8}\b/i.test(atual.innerText || '');

      if ((temRadioOuAlternativa || temBtnResp) && temLinkOuCodigo) {
        // Garantir que não engloba múltiplos botões de responder
        const botoesResponder = atual.querySelectorAll('.js-answer-btn, button[type="submit"]');
        if (botoesResponder.length <= 1) {
          return atual;
        }
        return fallback || atual;
      }

      fallback = atual;
      atual = atual.parentElement;
    }

    return alvo.closest('div.border, div.rounded-lg') || alvo.parentElement || alvo;
  }

  function localizarContainerPorId(qid) {
    if (!qid) return null;
    const numLimpo = qid.replace(/\D/g, '');
    const seletores = [
      `[data-question-id="${qid}"]`,
      `[data-question-id="${numLimpo}"]`,
      `a[href*="/questoes/${qid}"]`,
      `a[href*="/questoes/${numLimpo}"]`,
      `div[id*="${qid}"]`,
      `div[id*="${numLimpo}"]`
    ];

    for (const sel of seletores) {
      const el = document.querySelector(sel);
      if (el) return obterContainerQuestaoIndividual(el);
    }

    const containers = buscarContainersQuestoes();
    for (const c of containers) {
      if ((c.innerText || '').includes(qid)) return c;
    }
    return null;
  }

  function buscarContainerAtivoOuMaisRecente() {
    const marcado = document.querySelector('input[type="radio"]:checked, [aria-checked="true"]');
    if (marcado) {
      const c = obterContainerQuestaoIndividual(marcado);
      if (c && c !== document.body) return c;
    }

    const containers = buscarContainersQuestoes();
    return containers[0] || null;
  }

  function buscarContainersQuestoes() {
    let containers = Array.from(document.querySelectorAll(
      '.js-question-item, .q-question-item, .q-question, .js-question, article[class*="question"], [class*="QuestionCard"], [class*="question-item"], div:has(> div.print-hidden)'
    ));

    if (containers.length === 0) {
      const links = document.querySelectorAll('a.text-xs[href*="/questoes/"], div.print-hidden, a[href*="/questoes/"], .js-answer-btn');
      if (links.length > 0) {
        containers = Array.from(links).map(obterContainerQuestaoIndividual).filter(Boolean);
      }
    }

    return Array.from(new Set(containers.filter(c => c && c !== document.body && c.tagName !== 'BUTTON')));
  }

  function extrairIdQuestaoReal(container) {
    if (!container) return hashDeterministicoEnunciado(null);

    // 1. Atributo direto no botão .js-answer-btn ou dentro do container
    const btnComId = container.querySelector ? container.querySelector('[data-question-id]') : null;
    if (btnComId) {
      const qid = btnComId.getAttribute('data-question-id');
      if (qid && /^\d+$/.test(qid)) return `Q${qid}`;
      if (qid && /^Q\d+$/i.test(qid)) return qid.toUpperCase();
    }

    const text = container.innerText || '';
    const matchPadrao = text.match(/\b(Q\d{4,8})\b/i);
    if (matchPadrao) return matchPadrao[1].toUpperCase();

    const matchQuestao = text.match(/quest[ãa]o\s*(?:n[º°.]?)?\s*([\d.]+)/i) || text.match(/código[:\s]+(\d+)/i);
    if (matchQuestao) {
      const numLimpo = matchQuestao[1].replace(/\./g, '');
      if (numLimpo.length >= 4) return `Q${numLimpo}`;
    }

    const links = container.querySelectorAll ? container.querySelectorAll('a[href*="/questoes/"]') : [];
    for (const a of links) {
      const match = a.href.match(/questoes\/(Q\d+)/i) || a.href.match(/questoes\/(\d{4,8})/);
      if (match) return (match[1].startsWith('Q') ? match[1] : 'Q' + match[1]).toUpperCase();
    }

    return hashDeterministicoEnunciado(container);
  }

  function extrairDisciplinaETopicos(container) {
    let disciplina = '';
    let topicos = [];

    // 1. Atributo direto no botão .js-answer-btn: data-discipline
    const btnComDisc = container.querySelector ? container.querySelector('.js-answer-btn[data-discipline], [data-discipline]') : null;
    if (btnComDisc) {
      const d = (btnComDisc.getAttribute('data-discipline') || '').replace(/,\s*$/, '').trim();
      if (d) disciplina = d;
    }

    const breadcrumbContainer = container.querySelector
      ? container.querySelector('.q-question-header .q-question-breadcrumb, .q-question-breadcrumb')
      : null;
    const breadcrumbLinks = breadcrumbContainer
      ? breadcrumbContainer.querySelectorAll('a.q-link, a[href*="/disciplinas/"], a')
      : (container.querySelectorAll
        ? container.querySelectorAll('ol.text-muted-foreground a, nav[aria-label="breadcrumb"] a, [class*="breadcrumb"] a, a[href*="/disciplinas/"]')
        : []);

    if (breadcrumbLinks && breadcrumbLinks.length > 0) {
      const linkTexts = Array.from(breadcrumbLinks)
        .map(el => (el.innerText || el.textContent || '').replace(/,\s*$/, '').trim())
        .filter(t => t.length > 0 && !t.includes('Questões de Concursos') && !t.includes('Disciplinas') && !t.includes('Início'));

      if (linkTexts.length > 0) {
        if (!disciplina) disciplina = linkTexts[0];
        const discNorm = disciplina.toLowerCase();
        topicos = Array.from(new Set(
          linkTexts
            .slice(linkTexts[0].toLowerCase() === discNorm ? 1 : 0)
            .filter(t => t.toLowerCase() !== discNorm)
        ));
      }
    }

    if (!disciplina) {
      const text = (container.innerText || '') + ' ' + (document.title || '');
      const disciplinasConhecidas = [
        'Direito Constitucional', 'Direito Administrativo', 'Controle Externo',
        'Auditoria Governamental', 'Administração Financeira e Orçamentária',
        'AFO', 'Contabilidade Pública', 'Contabilidade Geral', 'Língua Portuguesa',
        'Português', 'Direito Civil', 'Direito Penal', 'Direito Processual Civil',
        'Análise de Dados', 'Tecnologia da Informação', 'Informática', 'Economia',
        'Raciocínio Lógico', 'Estatística', 'Administração Pública', 'Psicologia'
      ];
      for (const disc of disciplinasConhecidas) {
        if (new RegExp('\\b' + disc + '\\b', 'i').test(text)) {
          disciplina = disc;
          break;
        }
      }
    }

    disciplina = disciplina || '';
    const assunto = topicos.length > 0 ? topicos.join(' > ') : (disciplina || '');

    return { disciplina, topicos, assunto };
  }

  function extrairMetadadosProva(container) {
    if (!container) return { banca: 'Banca', ano: '', orgao: '', cargo: '', formato: 'Múltipla Escolha' };

    let banca = '';
    let ano = '';
    let orgao = '';
    let cargo = '';

    // 1. Link canônico de banca no container da questão: .q-question-info a[href*="/bancas/"]
    const linkBanca = container.querySelector ? container.querySelector('.q-question-info a[href*="/bancas/"], a[href*="/bancas/"], [data-banca], .q-question-info a[href*="banca"]') : null;
    if (linkBanca) {
      const txt = (linkBanca.innerText || linkBanca.textContent || '').trim();
      if (txt) banca = txt;
    }

    // 2. Link canônico de órgão: .q-question-info a[href*="/concursos/"]
    const linkOrgao = container.querySelector ? container.querySelector('.q-question-info a[href*="/concursos/"], a[href*="/concursos/"]') : null;
    if (linkOrgao) {
      const txtOrgao = (linkOrgao.innerText || linkOrgao.textContent || '').trim();
      if (txtOrgao) orgao = txtOrgao;
    }

    // 3. Link canônico de prova: .q-question-info .q-exams a[href*="/provas/"]
    const linkProva = container.querySelector ? container.querySelector('.q-question-info .q-exams a[href*="/provas/"], a[href*="/provas/"]') : null;
    const txtProva = linkProva ? (linkProva.innerText || linkProva.textContent || '').trim() : '';

    const text = (container.innerText || '') + ' ' + (document.title || '');

    // Extração semântica por regex nos metadados da questão
    if (!banca) {
      const matchBancaHeader = text.match(/Banca:\s*\[?([A-Za-z0-9_.\s-]+?)\]?(?:\s*Órgão:|\s*Prova:|\s*Ano:|\s*Cargo:|\s*\n|$)/i);
      if (matchBancaHeader && matchBancaHeader[1].trim()) {
        banca = matchBancaHeader[1].trim();
      }
    }

    if (!banca) {
      const matchBanca = text.match(/\b(SELECON|FGV|CEBRASPE|CESPE|FCC|VUNESP|QUADRIX|CESGRANRIO|IBFC|AOCP|IDECAN|CONSULPLAN|FUNDATEC|FEPESE|FAU)\b/i);
      if (matchBanca) banca = matchBanca[0].toUpperCase();
    }
    if (!banca) banca = 'Banca';

    // Ano
    const matchAnoHeader = text.match(/Ano:\s*\[?(\d{4})\]?/i);
    if (matchAnoHeader) {
      ano = matchAnoHeader[1];
    } else {
      const matchAno = text.match(/\b(20\d\d)\b/);
      ano = matchAno ? matchAno[1] : '';
    }

    // Órgão
    if (!orgao) {
      const matchOrgao = text.match(/Órgão:\s*\[?([^\]\n]+?)\]?(?:\s*Prova:|\s*Cargo:|\s*Ano:|\s*Banca:|\s*\n|$)/i);
      if (matchOrgao && matchOrgao[1].trim()) {
        orgao = matchOrgao[1].trim();
      }
    }

    // Cargo
    const matchCargoHeader = text.match(/Cargo:\s*\[?([^\]\n]+?)\]?(?:\s*Ano:|\s*Banca:|\s*Órgão:|\s*\n|$)/i);
    if (matchCargoHeader && matchCargoHeader[1].trim()) {
      cargo = matchCargoHeader[1].trim();
    } else if (txtProva && txtProva.includes(' - ')) {
      const partes = txtProva.split(' - ').map(p => p.trim());
      if (partes.length >= 3) {
        cargo = partes[partes.length - 1];
      }
    }

    const opcoes = container.querySelectorAll ? container.querySelectorAll('input[type="radio"], [role="radio"], [class*="option"], [class*="item-enum"]') : [];
    const formato = (opcoes.length === 2) ? 'Certo/Errado' : 'Múltipla Escolha';

    return { banca, ano, orgao, cargo, formato };
  }

  // =========================================================================
  // 6. DETECÇÃO ROBUSTA DE ACERTO VS ERRO NO DOM
  // =========================================================================
  function extrairCoresComputadas(el) {
    if (!el || typeof window === 'undefined') return { color: '', bgColor: '', borderColor: '' };
    try {
      const s = window.getComputedStyle(el);
      return {
        color: s.color || '',
        bgColor: s.backgroundColor || '',
        borderColor: s.borderColor || ''
      };
    } catch (e) {
      return { color: '', bgColor: '', borderColor: '' };
    }
  }

  function classificarPorCor(colorStr) {
    if (!colorStr) return null;
    const m = colorStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    if (!m) return null;
    const r = parseInt(m[1], 10);
    const g = parseInt(m[2], 10);
    const b = parseInt(m[3], 10);

    if (g > 35 && g > r * 1.25 && g > b * 1.25) return 'verde';
    if (r > 35 && r > g * 1.25 && r > b * 1.25) return 'vermelho';
    return null;
  }

  function verificarCorDominanteEmElementoOuFilhos(el) {
    if (!el) return null;
    const comp = extrairCoresComputadas(el);
    let cor = classificarPorCor(comp.bgColor) || classificarPorCor(comp.color) || classificarPorCor(comp.borderColor);
    if (cor) return cor;

    const filhos = el.querySelectorAll ? el.querySelectorAll('*') : [];
    for (let i = 0; i < Math.min(filhos.length, 10); i++) {
      const c = extrairCoresComputadas(filhos[i]);
      const corFilho = classificarPorCor(c.bgColor) || classificarPorCor(c.color) || classificarPorCor(c.borderColor);
      if (corFilho) return corFilho;
    }
    return null;
  }

  // =========================================================================
  // 6. DETECÇÃO ROBUSTA DE ACERTO VS ERRO NO DOM (ANCHORED FEEDBACK ENGINE - v2.5.0)
  // =========================================================================
  function verificarResultado(container) {
    if (!container || !container.querySelector) return null;

    const textoCompleto = (container.innerText || container.textContent || '');

    // CHECK 0: ATRIBUTOS CANÔNICOS DO CARD .js-question-item (data-status="solved" + data-correct)
    const itemStatusEl = container.matches && container.matches('.js-question-item[data-status]')
      ? container
      : (container.closest ? container.closest('.js-question-item[data-status]') : null);
    if (itemStatusEl) {
      const st = (itemStatusEl.getAttribute('data-status') || '').toLowerCase();
      const dc = (itemStatusEl.getAttribute('data-correct') || '').toLowerCase();
      if (st === 'solved' || st === 'answered') {
        if (dc === 'true') return 'acerto';
        if (dc === 'false') return 'erro';
      }
    }

    // CHECK 1: FRASE EXCLUSIVA E INEQUÍVOCA DE ACERTO
    // "Parabéns! Você acertou!", "Você acertou!", "Acertou! (+1)", "Resposta correta!"
    // Esta frase NUNCA aparece no enunciado da questão nem em resoluções com erro.
    const regexAcertoInquestionavel = /\b(?:parab[ée]ns!??\s*voc[êe]\s+acertou|voc[êe]\s+acertou!?|acertou!\s*\(\+1\)|resposta\s+correta!?)\b/i;
    if (regexAcertoInquestionavel.test(textoCompleto)) {
      return 'acerto';
    }

    // CHECK 2: FRASE EXCLUSIVA E ANCORADA DE ERRO
    // "Incorreta. Gabarito oficial da banca:", "Você errou!", "Ops! Resposta incorreta", "Resposta incorreta"
    // ATENÇÃO CRÍTICA: NUNCA testar a palavra "incorreta" solta!
    // Questões com enunciado tipo "Assinale a alternativa incorreta" contêm essa palavra e geravam falso erro.
    const regexErroAncorado = /\b(?:incorreta\.?\s*gabarito|voc[êe]\s+errou!?|resposta\s+incorreta!?|ops!?\s*resposta\s+incorreta|errou\s*\(-1\))\b/i;
    if (regexErroAncorado.test(textoCompleto)) {
      return 'erro';
    }

    // CHECK 3: CLASSES MODERNAS / TAILWIND DO QCONCURSOS
    const elFeedbackErro = container.querySelector(
      '.q-feedback-incorrect, .is-wrong, .is-incorrect, [data-state="incorrect"], [data-result="incorrect"], .js-answer-feedback-wrong'
    );
    if (elFeedbackErro && (!hudHost || !hudHost.contains(elFeedbackErro))) {
      return 'erro';
    }

    const elFeedbackAcerto = container.querySelector(
      '.q-feedback-correct, .is-correct, [data-state="correct"], [data-correct="true"], [data-result="correct"], .js-answer-feedback-correct'
    );
    if (elFeedbackAcerto && (!hudHost || !hudHost.contains(elFeedbackAcerto))) {
      return 'acerto';
    }

    // CHECK 4: COR E ESTILO DA ALTERNATIVA MARCADA PELO ALUNO
    const opcaoMarcada = container.querySelector('input[type="radio"]:checked, [aria-checked="true"], .is-selected, [class*="selected"]');
    if (opcaoMarcada) {
      const containerOpcao = opcaoMarcada.closest('.q-item-enum, [class*="option"], li, div') || opcaoMarcada.parentElement;
      if (containerOpcao) {
        const classesOpcao = (containerOpcao.className || '').toLowerCase();
        const corOpcao = verificarCorDominanteEmElementoOuFilhos(containerOpcao);
        if (classesOpcao.includes('wrong') || classesOpcao.includes('danger') || classesOpcao.includes('incorrect') || corOpcao === 'vermelho') {
          return 'erro';
        }
        if (classesOpcao.includes('correct') || classesOpcao.includes('success') || corOpcao === 'verde') {
          return 'acerto';
        }
      }
    }

    return null;
  }

  function containerJaFoiResolvido(container, questaoId) {
    if (!container || container === document.body) return false;
    // Bloqueia apenas duplo-clique / disparo simultâneo Camada 1+2 dentro da janela de cooldown (1.5s),
    // permitindo re-tentativas intencionais na mesma questão após esse intervalo.
    return isEmCooldownSubmissao(questaoId);
  }

  // =========================================================================
  // 7. AVALIAÇÃO E INGESTÃO DE QUESTÃO
  // =========================================================================
  function avaliarQuestao(container, forcar = false, resultadoForcado = null, idForcado = null) {
    let resultado = resultadoForcado || verificarResultado(container);
    if (!resultado && forcar) resultado = 'acerto';
    if (!resultado) return;

    resultado = resultado.toUpperCase();
    const questaoId = idForcado || extrairIdQuestaoReal(container);

    if (!forcar && isEmCooldownSubmissao(questaoId)) return;
    registrarCooldownSubmissao(questaoId);

    if (container && container.dataset) {
      container.dataset.tcuSyncHandled = 'true';
    }

    const { disciplina, topicos, assunto } = extrairDisciplinaETopicos(container);
    const { banca, ano, orgao, cargo, formato } = extrairMetadadosProva(container);
    const tempoGastoSegundos = calcularTempoGastoSegundos(container);
    const nowTs = Date.now();
    const submissionId = `${questaoId}_${nowTs}`;

    const payload = {
      tipo: 'NOVA_QUESTAO_RESOLVIDA',
      questionId: questaoId,
      questaoId,
      submissionId,
      disciplinaQC: disciplina,
      materiaRaw: disciplina,
      assuntoQC: assunto,
      topicosRaw: topicos.length > 0 ? topicos : (assunto ? [assunto] : []),
      banca,
      ano,
      orgao,
      cargo,
      formato,
      tempoGastoSegundos,
      resultado,
      url: window.location.href,
      timestamp: nowTs
    };

    console.log('[TCU Sync] 🎯 QUESTÃO RESOLVIDA DETECTADA:', payload);

    let mapeamento = { materiaSigla: 'TCU', aulaTitulo: 'Aula Geral' };
    if (typeof mapearQuestaoParaAula === 'function') {
      mapeamento = mapearQuestaoParaAula(disciplina, assunto);
    }
    payload.mapeamento = mapeamento;

    estadoSessao.total++;
    if (resultado === 'ACERTO') estadoSessao.acertos++;
    else estadoSessao.erros++;
    estadoSessao.ultimaQuestao = payload;
    estadoSessao.ultimoMapeamento = mapeamento;
    registrarRecenteNoHud(payload, mapeamento);
    registrarAtividadeTimer(true);

    salvarEstadoSessaoPersistido();

    obterOuCriarHud();
    atualizarHudVisual();

    safeSendMessage(payload, resposta => {
      console.log('[TCU Sync] Resposta do Background:', resposta);
    });
    limparSubmissao(questaoId);
  }

  function avaliarQuestaoDireta(questionId, resultado, netPayload) {
    if (!questionId || !resultado) return;
    const resUpper = resultado.toUpperCase();
    if (isEmCooldownSubmissao(questionId)) return;
    registrarCooldownSubmissao(questionId);

    const qObj = netPayload?.question || netPayload?.data?.question || netPayload?.data || netPayload || {};
    const disciplina = String(qObj.discipline?.name || qObj.discipline_name || qObj.disciplina || qObj.subject || '').trim();
    const topicoNet = String(qObj.subject_name || qObj.topic?.name || qObj.assunto || '').trim();
    const topicos = Array.isArray(qObj.topics) ? qObj.topics.map(t => String(t?.name || t || '').trim()).filter(Boolean) : (topicoNet ? [topicoNet] : []);
    const assunto = topicos.length > 0 ? topicos.join(' > ') : disciplina;
    const banca = String(qObj.exam_board?.name || qObj.banca || 'Banca').trim();
    const ano = qObj.year || qObj.ano ? String(qObj.year || qObj.ano) : '';
    const orgao = String(qObj.organization?.name || qObj.orgao || '').trim();
    const cargo = String(qObj.role?.name || qObj.cargo || '').trim();
    const formato = qObj.type === 'certo_errado' ? 'Certo/Errado' : 'Múltipla Escolha';
    const tempoGastoSegundos = calcularTempoGastoSegundos(null);
    const nowTs = Date.now();
    const submissionId = `${questionId}_${nowTs}`;

    const payload = {
      tipo: 'NOVA_QUESTAO_RESOLVIDA',
      questionId,
      questaoId: questionId,
      submissionId,
      disciplinaQC: disciplina,
      materiaRaw: disciplina,
      assuntoQC: assunto,
      topicosRaw: topicos,
      banca,
      ano,
      orgao,
      cargo,
      formato,
      tempoGastoSegundos,
      resultado: resUpper,
      url: window.location.href,
      timestamp: nowTs
    };

    let mapeamento = { materiaSigla: 'TCU', aulaTitulo: 'Aula Geral' };
    if (typeof mapearQuestaoParaAula === 'function') {
      mapeamento = mapearQuestaoParaAula(disciplina, assunto);
    }
    payload.mapeamento = mapeamento;

    estadoSessao.total++;
    if (resUpper === 'ACERTO') estadoSessao.acertos++;
    else estadoSessao.erros++;
    estadoSessao.ultimaQuestao = payload;
    estadoSessao.ultimoMapeamento = mapeamento;
    registrarRecenteNoHud(payload, mapeamento);
    registrarAtividadeTimer(true);

    salvarEstadoSessaoPersistido();

    obterOuCriarHud();
    atualizarHudVisual();

    safeSendMessage(payload);
    limparSubmissao(questionId);
  }

  // =========================================================================
  // 8. GATILHO ATIVO DO USUÁRIO NO DOM (USER-INTENT GUARD + TECLADO + TEMPO)
  // =========================================================================
  function isBotaoSecundarioQConcursos(btn, txt) {
    const cls = String(btn.className || '').toLowerCase();
    const aria = String(btn.getAttribute('aria-label') || '').toLowerCase();
    const dataAction = String(btn.getAttribute('data-action') || '').toLowerCase();
    const combined = `${txt} ${cls} ${aria} ${dataAction}`;
    return /(favorit|bookmark|caderno|notebook|coment|comment|estatist|stats|report|denunc|compartilh|share|salvar|save|imprimir|print|filtro|gabarito\s+comentado)/.test(combined);
  }

  function isBotaoResponderQConcursos(btn) {
    if (!btn) return false;
    const txt = (btn.innerText || btn.value || '').trim().toLowerCase();
    if (isBotaoSecundarioQConcursos(btn, txt)) return false;

    return (
      btn.classList.contains('js-answer-btn') ||
      btn.classList.contains('js-question-answer-btn') ||
      btn.getAttribute('data-action') === 'answer' ||
      txt === 'responder' ||
      txt === 'confirmar' ||
      txt.includes('responder questão') ||
      txt.includes('confirmar resposta') ||
      txt.includes('enviar resposta')
    );
  }

  document.addEventListener('change', (e) => {
    const target = e.target;
    if (!target || (hudHost && hudHost.contains(target))) return;
    if (target.matches && target.matches('input[type="radio"], [role="radio"]')) {
      const container = obterContainerQuestaoIndividual(target);
      if (container && container !== document.body && !cardStartTimes.has(container)) {
        cardStartTimes.set(container, Date.now());
      }
      registrarAtividadeTimer(false);
    }
  }, true);

  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!target) return;

    if (hudHost && (hudHost.contains(target) || (target.getRootNode && target.getRootNode() === hudShadow))) {
      return;
    }

    if (target.closest && target.closest('.js-comments, .comments, .forum, .q-comments, #tcu-floating-hud, #tcu-floating-hud-root, #tcu-picker-modal')) {
      return;
    }

    const optionEl = target.closest && target.closest('.q-item-enum, .js-question-option, [role="radio"], label.q-option');
    if (optionEl) {
      const cOpt = obterContainerQuestaoIndividual(optionEl);
      if (cOpt && cOpt !== document.body && !cardStartTimes.has(cOpt)) {
        cardStartTimes.set(cOpt, Date.now());
      }
      registrarAtividadeTimer(false);
    }

    const btn = target.closest('button, input[type="submit"], [role="button"], a');
    if (!btn) return;

    if (!isBotaoResponderQConcursos(btn)) return;

    // Obtém o card real da questão (NUNCA o botão!)
    const container = obterContainerQuestaoIndividual(btn);
    if (!container || container.tagName === 'BUTTON' || container === document.body) return;

    const questaoId = extrairIdQuestaoReal(container) || (btn.getAttribute('data-question-id') ? `Q${btn.getAttribute('data-question-id')}` : null);

    if (containerJaFoiResolvido(container, questaoId)) {
      console.log(`[TCU Sync] Questão ${questaoId} em cooldown de duplo clique. Clique ignorado.`);
      return;
    }

    const isRetentativa = Boolean(container.dataset && container.dataset.tcuSyncHandled === 'true');
    if (isRetentativa) {
      delete container.dataset.tcuSyncHandled;
      cardStartTimes.set(container, Date.now());
    }

    console.log(`[TCU Sync] 🎯 Clique ativo em 'Responder' na questão ${questaoId}. Monitorando gabarito no card...`);

    armarObservacaoSubmissao(container, questaoId, isRetentativa);
  }, true);

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const target = e.target;
    if (!target) return;
    if (hudHost && (hudHost.contains(target) || (target.getRootNode && target.getRootNode() === hudShadow))) return;
    if (target.matches && target.matches('textarea, input[type="text"], input[type="search"], select, [contenteditable="true"]')) return;
    if (target.closest && target.closest('.js-comments, .comments, .forum, .q-comments')) return;

    let container = obterContainerQuestaoIndividual(target);
    if (!container || container === document.body || container.tagName === 'BUTTON') {
      const marcado = document.querySelector('input[type="radio"]:checked, [aria-checked="true"], .is-selected');
      if (!marcado) return;
      container = obterContainerQuestaoIndividual(marcado);
    }
    if (!container || container === document.body || container.tagName === 'BUTTON') return;

    const temAlternativaMarcada = container.querySelector('input[type="radio"]:checked, [aria-checked="true"], .is-selected');
    if (!temAlternativaMarcada) return;

    const questaoId = extrairIdQuestaoReal(container);
    if (containerJaFoiResolvido(container, questaoId)) return;

    const isRetentativa = Boolean(container.dataset && container.dataset.tcuSyncHandled === 'true');
    if (isRetentativa) {
      delete container.dataset.tcuSyncHandled;
      cardStartTimes.set(container, Date.now());
    }

    console.log(`[TCU Sync] ⌨️ Atalho Enter detectado na questão ${questaoId}. Monitorando gabarito no card...`);
    armarObservacaoSubmissao(container, questaoId, isRetentativa);
  }, true);

  function armarObservacaoSubmissao(container, questaoId, isRetentativa = false) {
    if (submissoesAtivas.has(questaoId)) {
      const antiga = submissoesAtivas.get(questaoId);
      if (antiga.observer) antiga.observer.disconnect();
      if (antiga.timeout) clearTimeout(antiga.timeout);
      submissoesAtivas.delete(questaoId);
    }

    const verificar = () => {
      const res = verificarResultado(container);
      if (res) {
        avaliarQuestao(container, false, res, questaoId);
        limparSubmissao(questaoId);
      }
    };

    const atrasos = isRetentativa ? [450, 900, 1600, 2600, 4000] : [300, 700, 1200, 2200, 3800];
    atrasos.forEach(ms => setTimeout(verificar, ms));

    const observer = new MutationObserver(() => {
      verificar();
    });

    const iniciarObserver = () => {
      if (!submissoesAtivas.has(questaoId)) return;
      observer.observe(container, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'style', 'data-state', 'data-result', 'data-status', 'data-correct']
      });
    };

    if (isRetentativa) {
      setTimeout(iniciarObserver, 250);
    } else {
      iniciarObserver();
    }

    const timeout = setTimeout(() => {
      limparSubmissao(questaoId);
    }, 9000);

    submissoesAtivas.set(questaoId, { container, observer, timeout });
  }

  function limparSubmissao(questaoId) {
    if (submissoesAtivas.has(questaoId)) {
      const sub = submissoesAtivas.get(questaoId);
      if (sub.observer) sub.observer.disconnect();
      if (sub.timeout) clearTimeout(sub.timeout);
      submissoesAtivas.delete(questaoId);
    }
  }

  // Listener para mensagens vindas do Popup (ex: Reset de Contadores)
  try {
    if (isContextoExtensaoValido() && api.runtime && api.runtime.onMessage) {
      api.runtime.onMessage.addListener((msg, sender, sendResp) => {
        if (msg && msg.tipo === 'RESETAR_CONTADORES_SESSAO') {
          resetarSessaoContadores();
          sendResp({ ok: true });
        }
      });
    }
  } catch (e) {}

  // Carrega estado prévio da sessão persistida (imune a F5) e inicializa o HUD imediatamente
  carregarEstadoSessaoPersistido();

  function inicializarHudSemAtraso() {
    obterOuCriarHud();
    atualizarHudVisual();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializarHudSemAtraso);
  } else {
    inicializarHudSemAtraso();
  }
  // Garantia secundária caso o DOM tenha sofrido mutação inicial pelo SPA
  setTimeout(inicializarHudSemAtraso, 800);
})();
