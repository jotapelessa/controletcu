// content/qconcursos-observer.js
// Script injetado nas páginas de questões do QConcursos (v1.9.0 - Seletores Tailwind Nativos & Detecção Multimodal)

(function () {
  'use strict';

  console.log('[TCU Sync] 🚀 Content Script v1.9.0 ativado em:', window.location.href);

  const questoesSincronizadas = new Set();
  const api = typeof browser !== 'undefined' ? browser : chrome;

  let isMinimizado = false;
  try {
    isMinimizado = localStorage.getItem('tcu_hud_minimizado') === 'true';
  } catch (e) {}

  const estadoSessao = {
    total: 0,
    acertos: 0,
    erros: 0,
    ultimaQuestao: null,
    ultimoMapeamento: null
  };

  // Seletores padrão calibrados especificamente para a árvore Tailwind do QConcursos
  const SELETORES_PADRAO = {
    questaoId: 'div.print-hidden > div.flex > a.text-xs',
    disciplina: 'ol.text-muted-foreground > li.inline-flex > a.hover\\:text-foreground, ol.text-muted-foreground > li:first-child a',
    assunto: 'li.inline-flex > span.flex > a.text-foreground, ol.text-muted-foreground li:last-child a',
    acerto: {
      seletor: 'div.flex > div.flex > span.text-sm',
      cor: 'verde'
    },
    erro: {
      seletor: 'div.print-hidden > div.flex > div.flex',
      cor: 'vermelho'
    }
  };

  let customSelectors = { ...SELETORES_PADRAO };
  try {
    const saved = localStorage.getItem('tcu_custom_selectors');
    if (saved) {
      const parsed = JSON.parse(saved);
      customSelectors = { ...SELETORES_PADRAO, ...parsed };
    }
  } catch (e) {}

  // =========================================================================
  // 1. ALTERNAR MINIMIZADO
  // =========================================================================
  function alternarMinimizado(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const hud = document.getElementById('tcu-floating-hud');
    const bodyEl = document.getElementById('tcu-hud-body');
    const btnMin = document.getElementById('tcu-hud-btn-minimize');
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
  // 2. FERRAMENTA ELEMENT PICKER (ESTILO ADBLOCK)
  // =========================================================================
  let isPickerActive = false;
  let hoveredElement = null;

  function ativarElementPicker(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    if (isPickerActive) {
      desativarElementPicker();
      return;
    }

    isPickerActive = true;
    document.body.style.cursor = 'crosshair';

    // Banner no topo
    let banner = document.getElementById('tcu-picker-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'tcu-picker-banner';
      banner.innerHTML = `
        <span>🎯 Modo Inspetor Ativo — Clique no elemento que deseja calibrar</span>
        <button id="tcu-picker-banner-btn">Cancelar (ESC)</button>
      `;
      document.body.appendChild(banner);
      banner.querySelector('#tcu-picker-banner-btn').addEventListener('click', desativarElementPicker);
    } else {
      banner.style.display = 'flex';
    }

    const btn = document.getElementById('tcu-hud-btn-picker');
    if (btn) btn.innerText = '🛑 Parar';

    document.addEventListener('mouseover', onPickerMouseOver, true);
    document.addEventListener('mouseout', onPickerMouseOut, true);
    document.addEventListener('click', onPickerClick, true);
    document.addEventListener('keydown', onPickerKeyDown, true);
  }

  function desativarElementPicker() {
    isPickerActive = false;
    document.body.style.cursor = 'default';

    const banner = document.getElementById('tcu-picker-banner');
    if (banner) banner.style.display = 'none';

    if (hoveredElement) {
      hoveredElement.classList.remove('tcu-picker-highlight');
      hoveredElement = null;
    }
    const btn = document.getElementById('tcu-hud-btn-picker');
    if (btn) btn.innerText = '🎯 Inspecionar';

    document.removeEventListener('mouseover', onPickerMouseOver, true);
    document.removeEventListener('mouseout', onPickerMouseOut, true);
    document.removeEventListener('click', onPickerClick, true);
    document.removeEventListener('keydown', onPickerKeyDown, true);
  }

  function onPickerKeyDown(e) {
    if (e.key === 'Escape') {
      desativarElementPicker();
    }
  }

  function onPickerMouseOver(e) {
    if (!isPickerActive) return;
    const el = e.target;
    if (el.closest('#tcu-floating-hud') || el.closest('#tcu-picker-modal') || el.closest('#tcu-picker-banner')) return;

    if (hoveredElement && hoveredElement !== el) {
      hoveredElement.classList.remove('tcu-picker-highlight');
    }
    hoveredElement = el;
    hoveredElement.classList.add('tcu-picker-highlight');
  }

  function onPickerMouseOut(e) {
    if (!isPickerActive) return;
    const el = e.target;
    el.classList.remove('tcu-picker-highlight');
  }

  function getElementCssSelector(el) {
    if (el.id) return `#${el.id}`;
    let path = [];
    while (el && el.nodeType === Node.ELEMENT_NODE && el !== document.body) {
      let selector = el.nodeName.toLowerCase();
      if (el.className && typeof el.className === 'string') {
        const classes = el.className.trim().split(/\s+/).filter(c => !c.startsWith('tcu-'));
        if (classes.length > 0) selector += '.' + classes[0];
      }
      path.unshift(selector);
      el = el.parentNode;
      if (path.length >= 3) break;
    }
    return path.join(' > ');
  }

  function onPickerClick(e) {
    if (!isPickerActive) return;
    const el = e.target;
    if (el.closest('#tcu-floating-hud') || el.closest('#tcu-picker-modal') || el.closest('#tcu-picker-banner')) return;

    e.preventDefault();
    e.stopPropagation();

    const selector = getElementCssSelector(el);
    const textPreview = (el.innerText || el.textContent || '').trim().substring(0, 60);

    abrirModalClassificacao(el, selector, textPreview, e.clientX, e.clientY);
  }

  function abrirModalClassificacao(el, selector, textPreview, x, y) {
    let modal = document.getElementById('tcu-picker-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'tcu-picker-modal';
      document.body.appendChild(modal);
    }

    modal.style.left = `${Math.min(x + 10, window.innerWidth - 310)}px`;
    modal.style.top = `${Math.min(y + 10, window.innerHeight - 320)}px`;
    modal.style.display = 'block';

    modal.innerHTML = `
      <div class="tcu-picker-title">Classificar Elemento Selecionado</div>
      <div class="tcu-picker-snippet">"${textPreview}"</div>
      <button class="tcu-picker-btn" data-type="questaoId">📌 Número da Questão (ex: Q123456)</button>
      <button class="tcu-picker-btn" data-type="disciplina">📚 Nome da Matéria</button>
      <button class="tcu-picker-btn" data-type="assunto">📝 Nome do Assunto / Tópico</button>
      <button class="tcu-picker-btn" data-type="acerto">✅ Indicador de Acerto</button>
      <button class="tcu-picker-btn" data-type="erro">❌ Indicador de Erro</button>
      <button class="tcu-picker-btn tcu-picker-btn-cancel" id="tcu-picker-cancel">Cancelar</button>
    `;

    modal.querySelectorAll('.tcu-picker-btn:not(#tcu-picker-cancel)').forEach(btn => {
      btn.addEventListener('click', () => {
        const tipo = btn.getAttribute('data-type');
        
        let valorParaSalvar = selector;
        if (tipo === 'acerto' || tipo === 'erro') {
          const comp = extrairCoresComputadas(el);
          const corDetectada = classificarPorCor(comp.bgColor) || classificarPorCor(comp.color) || classificarPorCor(comp.borderColor) || (tipo === 'acerto' ? 'verde' : 'vermelho');
          valorParaSalvar = {
            seletor: selector,
            textoPadrao: textPreview,
            cor: corDetectada
          };
        }

        customSelectors[tipo] = valorParaSalvar;
        try {
          localStorage.setItem('tcu_custom_selectors', JSON.stringify(customSelectors));
        } catch (e) {}

        modal.style.display = 'none';
        desativarElementPicker();

        if (api && api.storage && api.storage.local) {
          api.storage.local.set({ customSelectors });
        }

        const infoExtra = typeof valorParaSalvar === 'object' ? `\nCor Computada: ${valorParaSalvar.cor}\nTexto: "${valorParaSalvar.textoPadrao}"` : '';
        alert(`✅ Elemento salvo como [${tipo.toUpperCase()}]!\nSeletor: ${selector}${infoExtra}\n\nA extensão agora utilizará este elemento com validação cromática e textual.`);
        varrerTodas();
      });
    });

    modal.querySelector('#tcu-picker-cancel').addEventListener('click', () => {
      modal.style.display = 'none';
      desativarElementPicker();
    });
  }

  // Escuta mensagens vindas do Popup (para ativar o Inspetor via popup)
  if (api && api.runtime && api.runtime.onMessage) {
    api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (msg.tipo === 'ATIVAR_ELEMENT_PICKER') {
        ativarElementPicker();
        sendResponse({ sucesso: true });
        return true;
      }
    });
  }

  // =========================================================================
  // 3. BARRA FLUTUANTE (HUD)
  // =========================================================================
  function obterOuCriarHud() {
    let hud = document.getElementById('tcu-floating-hud');
    if (!hud) {
      hud = document.createElement('div');
      hud.id = 'tcu-floating-hud';
      hud.className = 'tcu-floating-hud' + (isMinimizado ? ' tcu-hud-collapsed' : '');
      hud.innerHTML = `
        <div id="tcu-hud-toggle-bar">
          <div class="tcu-hud-title">
            <span class="tcu-hud-status-dot" id="tcu-hud-dot"></span>
            <span id="tcu-hud-header-label">⚡ TCU AUDITOR <span style="font-size: 10px; color: #94a3b8; font-weight: normal;">v1.9.1</span></span>
          </div>
          <div class="tcu-hud-controls">
            <button class="tcu-hud-btn-action" id="tcu-hud-btn-forcar" title="Forçar captura e sincronização da questão na tela" style="background: #2563eb; color: #fff; font-weight: bold;">⚡ Capturar</button>
            <button class="tcu-hud-btn-action" id="tcu-hud-btn-picker" title="Inspecionar elementos da tela estilo AdBlock">🎯 Inspecionar</button>
            <button class="tcu-hud-btn-toggle" id="tcu-hud-btn-minimize" title="Minimizar / Expandir">${isMinimizado ? '+' : '—'}</button>
          </div>
        </div>
        <div id="tcu-hud-body" style="${isMinimizado ? 'display: none !important;' : ''}">
          <div class="tcu-hud-stats-grid">
            <div class="tcu-hud-stat-cell">
              <span class="tcu-hud-stat-val" id="tcu-hud-total">0</span>
              <span class="tcu-hud-stat-lbl">Resolvidas</span>
            </div>
            <div class="tcu-hud-stat-cell">
              <span class="tcu-hud-stat-val tcu-text-green" id="tcu-hud-acertos">0</span>
              <span class="tcu-hud-stat-lbl">Acertos</span>
            </div>
            <div class="tcu-hud-stat-cell">
              <span class="tcu-hud-stat-val tcu-text-red" id="tcu-hud-erros">0</span>
              <span class="tcu-hud-stat-lbl">Erros</span>
            </div>
            <div class="tcu-hud-stat-cell">
              <span class="tcu-hud-stat-val tcu-text-blue" id="tcu-hud-taxa">0%</span>
              <span class="tcu-hud-stat-lbl">% Acerto</span>
            </div>
          </div>
          <div class="tcu-hud-last-sync" id="tcu-hud-last-sync-box">
            <div class="tcu-hud-last-title">
              <span class="tcu-hud-last-materia" id="tcu-hud-last-materia">Aguardando questão...</span>
              <span id="tcu-hud-last-status" style="font-weight: bold; font-size: 10px;"></span>
            </div>
            <div class="tcu-hud-last-aula" id="tcu-hud-last-aula">Resolva uma questão para mapear a aula.</div>
            <a href="http://tcu.local/material" target="_blank" class="tcu-hud-link" id="tcu-hud-link">Abrir Material TCU ↗</a>
          </div>
        </div>
      `;

      document.body.appendChild(hud);

      // Event Listeners Nativos
      const btnForcar = hud.querySelector('#tcu-hud-btn-forcar');
      const btnPicker = hud.querySelector('#tcu-hud-btn-picker');
      const btnMin = hud.querySelector('#tcu-hud-btn-minimize');
      const toggleBar = hud.querySelector('#tcu-hud-toggle-bar');

      if (btnForcar) {
        btnForcar.addEventListener('click', (e) => {
          e.stopPropagation();
          console.log('[TCU Sync] Botão "⚡ Capturar" acionado pelo usuário');
          varrerTodas(true);
        });
      }

      btnPicker.addEventListener('click', (e) => {
        e.stopPropagation();
        ativarElementPicker(e);
      });

      btnMin.addEventListener('click', (e) => {
        e.stopPropagation();
        alternarMinimizado(e);
      });

      toggleBar.addEventListener('click', (e) => {
        if (e.target !== btnPicker && e.target !== btnMin && e.target !== btnForcar) {
          alternarMinimizado(e);
        }
      });
    }
    return hud;
  }

  function atualizarHudVisual() {
    obterOuCriarHud();

    const totalEl = document.getElementById('tcu-hud-total');
    const acertosEl = document.getElementById('tcu-hud-acertos');
    const errosEl = document.getElementById('tcu-hud-erros');
    const taxaEl = document.getElementById('tcu-hud-taxa');
    const lastMateriaEl = document.getElementById('tcu-hud-last-materia');
    const lastAulaEl = document.getElementById('tcu-hud-last-aula');
    const lastStatusEl = document.getElementById('tcu-hud-last-status');
    const lastSyncBox = document.getElementById('tcu-hud-last-sync-box');
    const headerLabel = document.getElementById('tcu-hud-header-label');

    if (!totalEl) return;

    totalEl.innerText = estadoSessao.total;
    acertosEl.innerText = estadoSessao.acertos;
    errosEl.innerText = estadoSessao.erros;
    const taxa = estadoSessao.total > 0 ? Math.round((estadoSessao.acertos / estadoSessao.total) * 100) : 0;
    taxaEl.innerText = `${taxa}%`;

    if (headerLabel) {
      if (isMinimizado) {
        if (estadoSessao.total > 0) {
          headerLabel.innerHTML = `⚡ ${estadoSessao.acertos}/${estadoSessao.total} <span style="color: #38bdf8; font-weight: normal;">(${taxa}%)</span>`;
        } else {
          headerLabel.innerHTML = `⚡ TCU <span style="color: #94a3b8; font-size: 10px;">v1.9.0</span>`;
        }
      } else {
        headerLabel.innerHTML = `⚡ TCU AUDITOR <span style="font-size: 10px; color: #94a3b8; font-weight: normal;">v1.9.0</span>`;
      }
    }

    if (estadoSessao.ultimaQuestao && estadoSessao.ultimoMapeamento) {
      const q = estadoSessao.ultimaQuestao;
      const m = estadoSessao.ultimoMapeamento;
      const ehAcerto = q.resultado === 'acerto';

      lastMateriaEl.innerText = `${q.questaoId} • ${m.materiaSigla || 'TCU'}`;
      lastAulaEl.innerText = m.aulaTitulo || q.assuntoQC;
      lastStatusEl.innerText = ehAcerto ? 'ACERTO' : 'ERRO';
      lastStatusEl.style.color = ehAcerto ? '#34d399' : '#f87171';
      lastSyncBox.style.borderLeftColor = ehAcerto ? '#10b981' : '#ef4444';
    }
  }

  // Sincroniza com armazenamento local
  if (api && api.storage && api.storage.local) {
    api.storage.local.get({ historicoQuestoes: [], customSelectors: {} }, (data) => {
      if (data.customSelectors) customSelectors = data.customSelectors;
      const historico = data.historicoQuestoes || [];
      estadoSessao.total = historico.length;
      estadoSessao.acertos = historico.filter(q => q.resultado === 'acerto').length;
      estadoSessao.erros = historico.filter(q => q.resultado === 'erro').length;
      if (historico.length > 0) {
        estadoSessao.ultimaQuestao = historico[0];
        estadoSessao.ultimoMapeamento = historico[0].mapeamento;
      }
      atualizarHudVisual();
    });

    api.storage.onChanged.addListener((changes, area) => {
      if (area === 'local') {
        if (changes.customSelectors) customSelectors = changes.customSelectors.newValue || {};
        if (changes.historicoQuestoes) {
          const hist = changes.historicoQuestoes.newValue || [];
          estadoSessao.total = hist.length;
          estadoSessao.acertos = hist.filter(q => q.resultado === 'acerto').length;
          estadoSessao.erros = hist.filter(q => q.resultado === 'erro').length;
          if (hist.length > 0) {
            estadoSessao.ultimaQuestao = hist[0];
            estadoSessao.ultimoMapeamento = hist[0].mapeamento;
          }
          atualizarHudVisual();
        }
      }
    });
  }

  // =========================================================================
  // 4. EXTRAÇÃO REFINADA (Q123456 vs UUID)
  // =========================================================================
  function buscarContainersQuestoes() {
    let containers = Array.from(document.querySelectorAll(
      '.q-question, .js-question, article[class*="question"], [class*="QuestionCard"], [class*="question-item"], [data-question-id], .q-item, div[id^="question_"], div:has(> div.print-hidden)'
    ));

    if (containers.length === 0) {
      // Se não encontrou contêineres específicos mas há perguntas renderizadas
      const linksQuestao = document.querySelectorAll('a.text-xs[href*="/questoes/"], div.print-hidden');
      if (linksQuestao.length > 0) {
        containers = Array.from(linksQuestao).map(el => el.closest('article, section, form, div.border, div.rounded-lg') || el.parentElement?.parentElement).filter(Boolean);
      }
    }

    if (containers.length === 0) {
      if (document.querySelector('input[type="radio"], [role="radio"], button, form')) {
        containers = [document.body];
      }
    }
    return containers;
  }

  function extrairIdQuestaoReal(container) {
    if (!container) return 'Q_' + Date.now();

    // 1. Prioridade para o seletor calibrado no Element Picker (busca relativa e global)
    if (customSelectors.questaoId) {
      const elCustom = (container !== document.body ? container.querySelector(customSelectors.questaoId) : null) || document.querySelector(customSelectors.questaoId);
      if (elCustom && elCustom.innerText) {
        const m = elCustom.innerText.match(/\b(Q\d{4,8})\b/i) || elCustom.innerText.match(/(\d{4,8})/);
        if (m) return (m[1].startsWith('Q') ? m[1] : 'Q' + m[1]).toUpperCase();
      }
    }

    const text = container.innerText || '';
    const matchPadrao = text.match(/\b(Q\d{4,8})\b/i);
    if (matchPadrao) return matchPadrao[1].toUpperCase();

    const matchQuestao = text.match(/quest[ãa]o\s*(?:n[º°.]?)?\s*([\d.]+)/i) || text.match(/código[:\s]+(\d+)/i);
    if (matchQuestao) {
      const numLimpo = matchQuestao[1].replace(/\./g, '');
      if (numLimpo.length >= 4) return `Q${numLimpo}`;
    }

    const links = container.querySelectorAll('a[href*="/questoes/"]');
    for (const a of links) {
      const match = a.href.match(/questoes\/(Q\d+)/i) || a.href.match(/questoes\/(\d{4,8})/);
      if (match) return (match[1].startsWith('Q') ? match[1] : 'Q' + match[1]).toUpperCase();
    }

    const dataId = container.getAttribute('data-question-id') || container.getAttribute('data-id');
    if (dataId && /^\d+$/.test(dataId)) {
      return `Q${dataId}`;
    }

    const urlMatch = window.location.href.match(/questoes\/([a-f0-9-]{6,})/i);
    if (urlMatch) {
      return 'QC_' + urlMatch[1].substring(0, 6).toUpperCase();
    }

    return 'Q_' + Math.floor(Math.random() * 900000 + 100000);
  }

  function extrairDisciplinaEAssunto(container) {
    let disciplina = '';
    let assunto = '';

    // 1. Extração via Seletores Personalizados Calibrados
    if (customSelectors.disciplina) {
      const elCustom = (container !== document.body ? container.querySelector(customSelectors.disciplina) : null) || document.querySelector(customSelectors.disciplina);
      if (elCustom && elCustom.innerText) {
        disciplina = elCustom.innerText.trim();
      }
    }

    if (customSelectors.assunto) {
      const elCustomAssunto = (container !== document.body ? container.querySelector(customSelectors.assunto) : null) || document.querySelector(customSelectors.assunto);
      if (elCustomAssunto && elCustomAssunto.innerText) {
        assunto = elCustomAssunto.innerText.trim();
      }
    }

    // Se ambos foram capturados pelos seletores personalizados, retorna imediatamente
    if (disciplina && assunto) {
      return { disciplina, assunto };
    }

    // 2. Extração via Breadcrumb padrão do QConcursos
    const breadcrumbLinks = container.querySelectorAll(
      'a[href*="/disciplinas/"], [class*="breadcrumb"] a, [class*="discipline"] a, [class*="subject"] a, [class*="tag"]'
    );

    if (breadcrumbLinks && breadcrumbLinks.length > 0) {
      if (!disciplina) disciplina = breadcrumbLinks[0].innerText.trim();
      if (!assunto) {
        const restantes = Array.from(breadcrumbLinks).slice(1).map(el => el.innerText.trim()).filter(Boolean);
        if (restantes.length > 0) assunto = restantes.join(' > ');
      }
    }

    // 3. Fallback inteligente via vocabulário do edital do TCU
    if (!disciplina) {
      const text = (container.innerText || '') + ' ' + (document.title || '');
      const disciplinasConhecidas = [
        'Direito Constitucional', 'Direito Administrativo', 'Controle Externo',
        'Auditoria Governamental', 'Administração Financeira e Orçamentária',
        'AFO', 'Contabilidade Pública', 'Contabilidade Geral', 'Língua Portuguesa',
        'Português', 'Direito Civil', 'Direito Penal', 'Direito Processual Civil',
        'Análise de Dados', 'Tecnologia da Informação', 'Informática', 'Economia',
        'Raciocínio Lógico', 'Estatística', 'Administração Pública'
      ];
      for (const disc of disciplinasConhecidas) {
        if (new RegExp('\\b' + disc + '\\b', 'i').test(text)) {
          disciplina = disc;
          break;
        }
      }
    }

    return {
      disciplina: disciplina || 'Direito Constitucional',
      assunto: assunto || disciplina || 'Tópicos Gerais'
    };
  }

  function extrairBanca(container) {
    const text = (container.innerText || '') + ' ' + (document.title || '');
    let banca = 'FGV';
    let ano = '2024';

    const matchBanca = text.match(/\b(FGV|CEBRASPE|CESPE|FCC|VUNESP|QUADRIX|CESGRANRIO|IBFC|AOCP)\b/i);
    if (matchBanca) banca = matchBanca[0].toUpperCase();

    const matchAno = text.match(/\b(20\d\d)\b/);
    if (matchAno) ano = matchAno[1];

    const opcoes = container.querySelectorAll('input[type="radio"], [role="radio"], [class*="option"], [class*="item-enum"]');
    const formato = (opcoes.length === 2) ? 'Certo/Errado' : 'Múltipla Escolha';

    return { banca, ano, formato };
  }

  // =========================================================================
  // 5. DETECÇÃO ROBUSTA DE ACERTO VS ERRO (MULTIMODAL: CSS + CORES + TEXTO)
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

    // Evita falsos positivos com fundo branco / cinza / preto
    const diff = Math.max(r, g, b) - Math.min(r, g, b);
    if (diff < 20) return null;

    // Verde dominante: canal G alto e superando R e B
    if (g > 80 && g > r * 1.15 && g > b * 0.9) return 'verde';

    // Vermelho dominante: canal R alto e superando G e B
    if (r > 100 && r > g * 1.25 && r > b * 1.25) return 'vermelho';

    return null;
  }

  function verificarCorDominanteEmElementoOuFilhos(el) {
    if (!el) return null;
    const comp = extrairCoresComputadas(el);
    let cor = classificarPorCor(comp.bgColor) || classificarPorCor(comp.color) || classificarPorCor(comp.borderColor);
    if (cor) return cor;

    const filhos = el.querySelectorAll('span, div, p, svg, strong, i');
    for (const f of filhos) {
      const cFilho = extrairCoresComputadas(f);
      cor = classificarPorCor(cFilho.bgColor) || classificarPorCor(cFilho.color) || classificarPorCor(cFilho.borderColor);
      if (cor) return cor;
    }
    return null;
  }

  function obterSeletorString(item) {
    if (!item) return null;
    return typeof item === 'object' ? item.seletor : item;
  }

  function verificarResultado(container) {
    if (!container) return null;

    // 1. Prioridade: Validação Multimodal do Seletor Calibrado de ERRO
    const seletorErro = obterSeletorString(customSelectors.erro);
    if (seletorErro) {
      const elErro = (container !== document.body ? container.querySelector(seletorErro) : null) || document.querySelector(seletorErro);
      if (elErro && !elErro.closest('#tcu-floating-hud') && !elErro.closest('#tcu-picker-modal')) {
        // Verifica se o elemento está visível
        const isVisivel = elErro.offsetParent !== null || elErro.offsetWidth > 0 || elErro.offsetHeight > 0;
        if (isVisivel) {
          const txtErro = (elErro.innerText || elErro.textContent || '').toLowerCase();
          const corErro = verificarCorDominanteEmElementoOuFilhos(elErro);

          // Se a cor for vermelha OU tiver termos semânticos explícitos de erro
          if (corErro === 'vermelho' || txtErro.includes('errou') || txtErro.includes('incorret') || txtErro.includes('ops') || txtErro.includes('errad')) {
            return 'erro';
          }
          // Se o usuário calibrou especificamente e não for verde, assume erro
          if (corErro !== 'verde') {
            return 'erro';
          }
        }
      }
    }

    // 2. Prioridade: Validação Multimodal do Seletor Calibrado de ACERTO
    const seletorAcerto = obterSeletorString(customSelectors.acerto);
    if (seletorAcerto) {
      const elAcerto = (container !== document.body ? container.querySelector(seletorAcerto) : null) || document.querySelector(seletorAcerto);
      if (elAcerto && !elAcerto.closest('#tcu-floating-hud') && !elAcerto.closest('#tcu-picker-modal')) {
        const isVisivel = elAcerto.offsetParent !== null || elAcerto.offsetWidth > 0 || elAcerto.offsetHeight > 0;
        if (isVisivel) {
          const txtAcerto = (elAcerto.innerText || elAcerto.textContent || '').toLowerCase();
          const corAcerto = verificarCorDominanteEmElementoOuFilhos(elAcerto);

          if (corAcerto === 'verde' || txtAcerto.includes('acertou') || txtAcerto.includes('corret') || txtAcerto.includes('parabéns')) {
            return 'acerto';
          }
          if (corAcerto !== 'vermelho') {
            return 'acerto';
          }
        }
      }
    }

    // 3. Análise da alternativa marcada pelo usuário (prioriza o erro para não ser enganado pelo gabarito verde)
    const opcaoMarcada = container.querySelector(
      'input[type="radio"]:checked, [aria-checked="true"], .is-selected, [class*="selected"]'
    );

    if (opcaoMarcada) {
      const containerOpcao = opcaoMarcada.closest('.q-item-enum, [class*="option"], li, div') || opcaoMarcada.parentElement;
      if (containerOpcao) {
        const classesOpcao = (containerOpcao.className || '').toLowerCase();
        const corOpcao = verificarCorDominanteEmElementoOuFilhos(containerOpcao);

        if (
          classesOpcao.includes('wrong') ||
          classesOpcao.includes('danger') ||
          classesOpcao.includes('red') ||
          corOpcao === 'vermelho' ||
          containerOpcao.querySelector('[class*="wrong"], [class*="danger"], [class*="red"]')
        ) {
          return 'erro';
        }

        if (
          classesOpcao.includes('correct') ||
          classesOpcao.includes('success') ||
          classesOpcao.includes('green') ||
          corOpcao === 'verde' ||
          containerOpcao.querySelector('[class*="correct"], [class*="success"], [class*="green"]')
        ) {
          return 'acerto';
        }
      }
    }

    // 4. Análise Semântica de Texto no Container da Questão
    const texto = (container.innerText || '').toLowerCase();

    if (
      texto.includes('você errou') ||
      texto.includes('resposta incorreta') ||
      texto.includes('ops! resposta incorreta') ||
      texto.includes('resposta errada') ||
      (texto.includes('gabarito:') && texto.includes('sua resposta foi'))
    ) {
      return 'erro';
    }

    if (
      texto.includes('parabéns, você acertou') ||
      texto.includes('você acertou!') ||
      texto.includes('resposta certa') ||
      texto.includes('alternativa correta') ||
      texto.includes('você acertou')
    ) {
      return 'acerto';
    }

    // 5. Classes Globais de Feedback
    const feedbackErro = container.querySelector(
      '.is-wrong, .q-is-wrong, [class*="is-wrong"], [class*="feedback--wrong"], [data-result="wrong"]'
    );
    if (feedbackErro && !feedbackErro.closest('#tcu-floating-hud')) return 'erro';

    const feedbackAcerto = container.querySelector(
      '.is-correct, .q-is-correct, [class*="is-correct"], [class*="feedback--correct"], [data-result="correct"]'
    );
    if (feedbackAcerto && !feedbackAcerto.closest('#tcu-floating-hud')) return 'acerto';

    // 6. Novos seletores Tailwind do QConcursos (v1.9+)
    const alertFeedback = container.querySelector('[role="alert"], [class*="alert"], [class*="feedback"], [class*="result"]');
    if (alertFeedback && !alertFeedback.closest('#tcu-floating-hud')) {
      const txt = (alertFeedback.innerText || alertFeedback.textContent || '').toLowerCase();
      const cor = verificarCorDominanteEmElementoOuFilhos(alertFeedback);
      if (cor === 'vermelho' || txt.includes('errou') || txt.includes('incorret') || txt.includes('ops')) return 'erro';
      if (cor === 'verde' || txt.includes('acertou') || txt.includes('corret') || txt.includes('parabéns')) return 'acerto';
    }

    // 7. Verificação em elementos de alternativas pós-gabarito
    const alternativaMarcadaErrada = container.querySelector('[data-state="incorrect"], [data-correct="false"], [class*="border-red"], [class*="border-destructive"], [class*="bg-red"]');
    if (alternativaMarcadaErrada && !alternativaMarcadaErrada.closest('#tcu-floating-hud')) return 'erro';

    const alternativaMarcadaCorreta = container.querySelector('[data-state="correct"], [data-correct="true"], [class*="border-green"], [class*="border-emerald"], [class*="bg-green"]');
    if (alternativaMarcadaCorreta && !alternativaMarcadaCorreta.closest('#tcu-floating-hud')) return 'acerto';

    return null;
  }

  function exibirBadgeNaQuestao(container, payload, mapeamento) {
    if (!container || container === document.body) return;
    let badgeBox = container.querySelector('.tcu-sync-badge-container');
    if (!badgeBox) {
      badgeBox = document.createElement('div');
      badgeBox.className = 'tcu-sync-badge-container';
      container.prepend(badgeBox);
    }

    const ehAcerto = payload.resultado === 'acerto';
    const statusCor = ehAcerto ? '#10b981' : '#ef4444';
    const statusTexto = ehAcerto ? 'Acertou (+1)' : 'Errou (-1)';

    badgeBox.innerHTML = `
      <div class="tcu-sync-badge" style="border-left: 4px solid ${statusCor};">
        <div class="tcu-sync-icon">⚡ TCU Sync</div>
        <div class="tcu-sync-details">
          <span class="tcu-badge-status" style="color: ${statusCor}; font-weight: bold;">${statusTexto}</span>
          <span class="tcu-badge-dot">•</span>
          <span class="tcu-badge-materia">${mapeamento.materiaSigla || 'TCU'}: <strong>${mapeamento.aulaTitulo || 'Aula'}</strong>${mapeamento.topicoTitulo ? ` <span style="color:#C5A059; font-size:10px;">› ${mapeamento.topicoTitulo}</span>` : ''}</span>
          <span class="tcu-badge-banca">[${payload.banca} - ${payload.formato}]</span>
        </div>
        <a href="http://tcu.local/material" target="_blank" class="tcu-sync-link">Ver Aula ↗</a>
      </div>
    `;
  }

  function avaliarQuestao(container, forcar = false) {
    let resultado = verificarResultado(container);
    if (!resultado && forcar) {
      const marcada = container.querySelector('input[type="radio"]:checked, [aria-checked="true"], .is-selected, [class*="selected"]');
      if (marcada) {
        const cor = verificarCorDominanteEmElementoOuFilhos(container);
        if (cor === 'verde') resultado = 'acerto';
        else if (cor === 'vermelho') resultado = 'erro';
        else resultado = 'acerto';
      }
    }

    if (!resultado) {
      if (forcar) {
        console.warn('[TCU Sync] Não foi possível identificar gabarito ou alternativa na questão.');
        const statusEl = document.getElementById('tcu-hud-last-status');
        if (statusEl) {
          statusEl.innerText = 'Gabarito ainda não exibido!';
          statusEl.style.color = '#f59e0b';
        }
      }
      return;
    }

    const questaoId = extrairIdQuestaoReal(container);
    const chave = `${questaoId}_${resultado}`;
    if (!forcar && questoesSincronizadas.has(chave)) return;
    questoesSincronizadas.add(chave);

    const { disciplina, assunto } = extrairDisciplinaEAssunto(container);
    const { banca, ano, formato } = extrairBanca(container);

    const payload = {
      tipo: 'NOVA_QUESTAO_RESOLVIDA',
      questaoId,
      disciplinaQC: disciplina,
      assuntoQC: assunto,
      banca,
      ano,
      formato,
      resultado,
      url: window.location.href,
      timestamp: new Date().toISOString()
    };

    console.log('[TCU Sync] 🎯 QUESTÃO RESOLVIDA DETECTADA:', payload);

    let mapeamento = { materiaSigla: 'TCU', aulaTitulo: 'Aula Geral' };
    if (typeof mapearQuestaoParaAula === 'function') {
      mapeamento = mapearQuestaoParaAula(disciplina, assunto);
    }
    payload.mapeamento = mapeamento;

    estadoSessao.total++;
    if (resultado === 'acerto') estadoSessao.acertos++;
    else estadoSessao.erros++;
    estadoSessao.ultimaQuestao = payload;
    estadoSessao.ultimoMapeamento = mapeamento;
    atualizarHudVisual();
    exibirBadgeNaQuestao(container, payload, mapeamento);

    if (api && api.runtime && api.runtime.sendMessage) {
      api.runtime.sendMessage(payload, resposta => {
        console.log('[TCU Sync] Resposta do Background:', resposta);
      });
    }
  }

  function varrerTodas(forcar = false) {
    obterOuCriarHud();
    const containers = buscarContainersQuestoes();
    containers.forEach(c => avaliarQuestao(c, forcar));
  }

  let deb = null;
  const obs = new MutationObserver(() => {
    if (deb) clearTimeout(deb);
    deb = setTimeout(varrerTodas, 300);
  });
  obs.observe(document.body, { childList: true, subtree: true, attributes: true });

  document.addEventListener('click', e => {
    const target = e.target;
    if (!target) return;
    const btn = target.closest('button, input[type="submit"], [role="button"], a');
    if (!btn) return;

    const txt = (btn.innerText || btn.value || '').toLowerCase();
    if (txt.includes('responder') || txt.includes('confirmar') || txt.includes('enviar') || txt.includes('gabarito')) {
      console.log('[TCU Sync] Clique detectado em botão de resposta:', txt);
      setTimeout(varrerTodas, 400);
      setTimeout(varrerTodas, 1000);
      setTimeout(varrerTodas, 2000);
      setTimeout(varrerTodas, 3500);
    }
  }, true);

  setTimeout(varrerTodas, 800);
})();
