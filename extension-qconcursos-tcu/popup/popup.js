// popup/popup.js (v1.9.0)

document.addEventListener('DOMContentLoaded', async () => {
  const api = typeof browser !== 'undefined' ? browser : chrome;

  const statusEl = document.getElementById('connection-status');
  const extVersionEl = document.getElementById('ext-version');
  const totalResolvidasEl = document.getElementById('total-resolvidas');
  const totalAcertosEl = document.getElementById('total-acertos');
  const totalErrosEl = document.getElementById('total-erros');
  const taxaAcertoEl = document.getElementById('taxa-acerto');
  const progressFillEl = document.getElementById('progress-bar-fill');
  const progressPercentageLbl = document.getElementById('progress-percentage-lbl');

  const dashLastEmpty = document.getElementById('dashboard-last-empty');
  const dashLastFilled = document.getElementById('dashboard-last-filled');
  const dashLastCode = document.getElementById('dash-last-code');
  const dashLastStatus = document.getElementById('dash-last-status');
  const dashLastChannel = document.getElementById('dash-last-channel');
  const dashLastTitle = document.getElementById('dash-last-title');
  const dashLastAula = document.getElementById('dash-last-aula');

  const materiasListEl = document.getElementById('materias-list');
  const historyListEl = document.getElementById('history-list');

  const countTodosEl = document.getElementById('count-todos');
  const countAcertosEl = document.getElementById('count-acertos');
  const countErrosEl = document.getElementById('count-erros');

  const endpointInput = document.getElementById('endpoint-input');
  const supabaseUrlInput = document.getElementById('supabase-url-input');
  const supabaseKeyInput = document.getElementById('supabase-key-input');
  const btnSalvar = document.getElementById('btn-salvar-config');
  const btnTeste = document.getElementById('btn-teste');
  const btnLimpar = document.getElementById('btn-limpar-historico');
  const btnPopupPicker = document.getElementById('btn-popup-picker');
  const customSelectorsReport = document.getElementById('custom-selectors-report');
  const btnResetSeletores = document.getElementById('btn-reset-seletores');

  let filtroAtual = 'todos';
  let dadosCache = [];

  // 1. Abas
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanes = document.querySelectorAll('.tab-pane');

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      tabBtns.forEach(b => b.classList.remove('active'));
      tabPanes.forEach(p => p.classList.remove('active'));

      btn.classList.add('active');
      const targetId = btn.getAttribute('data-tab');
      const targetPane = document.getElementById(targetId);
      if (targetPane) targetPane.classList.add('active');
    });
  });

  // 2. Filtros
  const filterPills = document.querySelectorAll('.filter-pill');
  filterPills.forEach(pill => {
    pill.addEventListener('click', () => {
      filterPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      filtroAtual = pill.getAttribute('data-filter');
      renderizarHistorico(dadosCache);
    });
  });

  // 3. Ativar Element Picker via Popup
  if (btnPopupPicker) {
    btnPopupPicker.addEventListener('click', () => {
      api.tabs.query({ active: true, currentWindow: true }, tabs => {
        if (tabs && tabs[0]) {
          api.tabs.sendMessage(tabs[0].id, { tipo: 'ATIVAR_ELEMENT_PICKER' }, resp => {
            window.close(); // Fecha o popup para dar foco à mira na página
          });
        }
      });
    });
  }

  // 4. Carregar dados
  function carregarTudo() {
    const DEFAULT_SELECTORS = {
      questaoId: 'div.print-hidden > div.flex > a.text-xs',
      disciplina: 'ol.text-muted-foreground > li.inline-flex > a.hover:text-foreground',
      assunto: 'li.inline-flex > span.flex > a.text-foreground',
      acerto: {
        seletor: 'div.flex > div.flex > span.text-sm',
        cor: 'verde'
      },
      erro: {
        seletor: 'div.print-hidden > div.flex > div.flex',
        cor: 'vermelho'
      }
    };

    api.storage.local.get({
      endpoint: 'http://tcu.local/api/questoes',
      supabaseUrl: 'https://qfbfpksjdeibvviyserh.supabase.co',
      supabaseKey: 'sb_publishable_pLWalVz1aHnZwTc8ND_EWg_ydzk2bBI',
      historicoQuestoes: [],
      customSelectors: DEFAULT_SELECTORS
    }, items => {
      if (endpointInput) endpointInput.value = items.endpoint;
      if (supabaseUrlInput) supabaseUrlInput.value = items.supabaseUrl;
      if (supabaseKeyInput) supabaseKeyInput.value = items.supabaseKey;

      if (customSelectorsReport) {
        const keys = Object.keys(items.customSelectors || {});
        if (keys.length > 0) {
          const labels = {
            questaoId: '📌 Questão ID',
            disciplina: '📚 Disciplina',
            assunto: '📝 Assunto',
            acerto: '✅ Acerto',
            erro: '❌ Erro'
          };
          let html = '<ul style="margin: 4px 0 0 0; padding-left: 14px;">';
          for (const k of keys) {
            const rotulo = labels[k] || k;
            const itemVal = items.customSelectors[k];
            const selectorStr = typeof itemVal === 'object' && itemVal !== null ? itemVal.seletor : itemVal;
            const extraMeta = typeof itemVal === 'object' && itemVal !== null ? ` <span style="color: #a7f3d0; font-size: 10px;">[cor: ${itemVal.cor || 'auto'}]</span>` : '';
            html += `<li style="margin-bottom: 2px;"><strong>${rotulo}:</strong> <code style="color: #38bdf8; word-break: break-all;">${selectorStr}</code>${extraMeta}</li>`;
          }
          html += '</ul>';
          customSelectorsReport.innerHTML = html;
        } else {
          customSelectorsReport.innerText = 'Nenhum seletor personalizado ativo (usando seletores padrão).';
        }
      }

      dadosCache = items.historicoQuestoes || [];
      atualizarDashboard(dadosCache);
      renderizarMaterias(dadosCache);
      renderizarHistorico(dadosCache);
      consultarStatusAoBackground();
    });
  }

  function consultarStatusAoBackground() {
    if (api.runtime && api.runtime.sendMessage) {
      api.runtime.sendMessage({ tipo: 'GET_STATUS' }, resp => {
        if (resp && resp.sucesso && resp.status) {
          statusEl.className = 'status-pill status-connected';
          statusEl.innerText = `Online (${resp.status.canal || 'tcu.local'})`;
          if (extVersionEl && resp.versao) extVersionEl.innerText = `v${resp.versao}`;
        } else {
          statusEl.className = 'status-pill status-connected';
          statusEl.innerText = 'Online (Local-First)';
        }
      });
    }
  }

  function atualizarDashboard(historico) {
    const total = historico.length;
    const acertos = historico.filter(q => q.resultado === 'acerto').length;
    const erros = historico.filter(q => q.resultado === 'erro').length;
    const taxa = total > 0 ? Math.round((acertos / total) * 100) : 0;

    totalResolvidasEl.innerText = total;
    totalAcertosEl.innerText = acertos;
    totalErrosEl.innerText = erros;
    taxaAcertoEl.innerText = `${taxa}%`;

    progressPercentageLbl.innerText = `${taxa}%`;
    progressFillEl.style.width = `${taxa}%`;

    countTodosEl.innerText = total;
    countAcertosEl.innerText = acertos;
    countErrosEl.innerText = erros;

    if (total > 0) {
      const last = historico[0];
      const ehAcerto = last.resultado === 'acerto';
      const map = last.mapeamento || {};

      dashLastEmpty.classList.add('hidden');
      dashLastFilled.classList.remove('hidden');

      dashLastCode.innerText = last.questaoId;
      dashLastStatus.innerText = ehAcerto ? 'ACERTO' : 'ERRO';
      dashLastStatus.className = `badge-status-pill ${ehAcerto ? 'acerto' : 'erro'}`;
      dashLastChannel.innerText = last.canal || 'Sincronizado';
      dashLastTitle.innerText = `${map.materiaSigla || 'TCU'}: ${map.materiaNome || last.disciplinaQC}`;
      dashLastAula.innerText = map.aulaTitulo || last.assuntoQC;
    } else {
      dashLastEmpty.classList.remove('hidden');
      dashLastFilled.classList.add('hidden');
    }
  }

  function renderizarMaterias(historico) {
    if (!materiasListEl) return;
    if (historico.length === 0) {
      materiasListEl.innerHTML = '<div class="empty-state">Nenhum dado por matéria disponível.</div>';
      return;
    }

    const agrupado = {};
    historico.forEach(q => {
      const mat = q.mapeamento?.materiaNome || q.disciplinaQC || 'Geral';
      if (!agrupado[mat]) {
        agrupado[mat] = { total: 0, acertos: 0, erros: 0, sigla: q.mapeamento?.materiaSigla || 'TCU' };
      }
      agrupado[mat].total++;
      if (q.resultado === 'acerto') agrupado[mat].acertos++;
      else agrupado[mat].erros++;
    });

    materiasListEl.innerHTML = '';
    Object.keys(agrupado).forEach(nome => {
      const item = agrupado[nome];
      const perc = Math.round((item.acertos / item.total) * 100);
      const card = document.createElement('div');
      card.className = 'materia-item-card';
      card.innerHTML = `
        <div class="materia-card-head">
          <span class="materia-card-name"><strong>[${item.sigla}]</strong> ${nome}</span>
          <span class="materia-card-score ${perc >= 80 ? 'text-green' : (perc >= 60 ? 'text-blue' : 'text-red')}">${perc}%</span>
        </div>
        <div class="materia-card-details">
          <span>${item.total} questão(ões)</span>
          <span>✅ ${item.acertos} | ❌ ${item.erros}</span>
        </div>
      `;
      materiasListEl.appendChild(card);
    });
  }

  function renderizarHistorico(historico) {
    if (!historyListEl) return;

    let filtradas = historico;
    if (filtroAtual === 'acerto') filtradas = historico.filter(q => q.resultado === 'acerto');
    else if (filtroAtual === 'erro') filtradas = historico.filter(q => q.resultado === 'erro');

    if (filtradas.length === 0) {
      historyListEl.innerHTML = '<div class="empty-state">Nenhuma questão encontrada com este filtro.</div>';
      return;
    }

    historyListEl.innerHTML = '';
    filtradas.slice(0, 30).forEach(q => {
      const ehAcerto = q.resultado === 'acerto';
      const map = q.mapeamento || {};
      const row = document.createElement('div');
      row.className = 'question-row';
      row.innerHTML = `
        <div class="q-main">
          <div class="q-header">
            <span>${q.questaoId}</span>
            <span style="color: #64748b;">•</span>
            <span style="color: #38bdf8;">${map.materiaSigla || 'TCU'}</span>
            <span style="font-size: 10px; color: #94a3b8; font-weight: normal;">[${q.banca || 'FGV'}]</span>
          </div>
          <div class="q-sub" title="${map.aulaTitulo || q.assuntoQC}">
            ${map.aulaTitulo || q.assuntoQC}
          </div>
        </div>
        <div>
          <span class="q-badge ${ehAcerto ? 'acerto' : 'erro'}">
            ${ehAcerto ? 'Acerto' : 'Erro'}
          </span>
        </div>
      `;
      historyListEl.appendChild(row);
    });
  }

  btnSalvar.addEventListener('click', () => {
    const novoEndpoint = endpointInput.value.trim();
    const novaUrl = supabaseUrlInput.value.trim();
    const novaKey = supabaseKeyInput.value.trim();

    api.storage.local.set({
      endpoint: novoEndpoint,
      supabaseUrl: novaUrl,
      supabaseKey: novaKey
    }, () => {
      btnSalvar.innerText = '✅ Salvo!';
      setTimeout(() => btnSalvar.innerText = 'Salvar Configurações', 1500);
      consultarStatusAoBackground();
    });
  });

  btnTeste.addEventListener('click', () => {
    btnTeste.innerText = '⏳ Enviando...';
    api.runtime.sendMessage({ tipo: 'TESTE_SINCRONIZACAO' }, resp => {
      btnTeste.innerText = '✅ Registrado!';
      setTimeout(() => btnTeste.innerText = '🧪 Simular Questão', 1800);
      carregarTudo();
    });
  });

  btnLimpar.addEventListener('click', () => {
    if (confirm('Deseja limpar todo o histórico local desta sessão?')) {
      api.runtime.sendMessage({ tipo: 'LIMPAR_HISTORICO' }, () => {
        carregarTudo();
      });
    }
  });

  if (btnResetSeletores) {
    btnResetSeletores.addEventListener('click', () => {
      const DEFAULT_SELECTORS = {
        questaoId: 'div.print-hidden > div.flex > a.text-xs',
        disciplina: 'ol.text-muted-foreground > li.inline-flex > a.hover:text-foreground',
        assunto: 'li.inline-flex > span.flex > a.text-foreground',
        acerto: {
          seletor: 'div.flex > div.flex > span.text-sm',
          cor: 'verde'
        },
        erro: {
          seletor: 'div.print-hidden > div.flex > div.flex',
          cor: 'vermelho'
        }
      };
      if (confirm('Deseja restaurar os seletores para o padrão calibrado do QConcursos?')) {
        api.storage.local.set({ customSelectors: DEFAULT_SELECTORS }, () => {
          try {
            localStorage.setItem('tcu_custom_selectors', JSON.stringify(DEFAULT_SELECTORS));
          } catch (e) {}
          carregarTudo();
          alert('Seletores restaurados para o padrão oficial calibrado!');
        });
      }
    });
  }

  if (api.storage && api.storage.onChanged) {
    api.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.historicoQuestoes) {
        dadosCache = changes.historicoQuestoes.newValue || [];
        atualizarDashboard(dadosCache);
        renderizarMaterias(dadosCache);
        renderizarHistorico(dadosCache);
      }
    });
  }

  carregarTudo();
});
