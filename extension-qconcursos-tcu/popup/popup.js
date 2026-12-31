// popup/popup.js (v2.0.0)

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
  const dashLastTopic = document.getElementById('dash-last-topic');
  const dashLastMeta = document.getElementById('dash-last-meta');
  const progressScopeLbl = document.getElementById('progress-scope-lbl');
  const scopeCountHojeEl = document.getElementById('scope-count-hoje');
  const scopeCountTotalEl = document.getElementById('scope-count-total');

  const materiasListEl = document.getElementById('materias-list');
  const materiasOverviewEl = document.getElementById('materias-overview-view');
  const materiaDetalhesEl = document.getElementById('materia-detalhes-view');
  const btnVoltarMaterias = document.getElementById('btn-voltar-materias');
  const detMateriaSiglaEl = document.getElementById('det-materia-sigla');
  const detMateriaNomeEl = document.getElementById('det-materia-nome');
  const detMateriaBodyEl = document.getElementById('detalhes-materia-body');
  const historyListEl = document.getElementById('history-list');

  const countTodosEl = document.getElementById('count-todos');
  const countHojeEl = document.getElementById('count-hoje');
  const countAcertosEl = document.getElementById('count-acertos');
  const countErrosEl = document.getElementById('count-erros');

  const endpointInput = document.getElementById('endpoint-input');
  const supabaseUrlInput = document.getElementById('supabase-url-input');
  const supabaseKeyInput = document.getElementById('supabase-key-input');
  const btnSalvar = document.getElementById('btn-salvar-config');
  const btnTeste = document.getElementById('btn-teste');
  const btnLimpar = document.getElementById('btn-limpar-historico');
  const btnPurgeGhost = document.getElementById('btn-purge-ghost');

  let filtroAtual = 'todos';
  let escopoAtual = 'hoje';
  let dadosCache = [];
  let serverStatsCache = null;

  // Exibe versão do manifest
  try {
    const ver = api.runtime.getManifest()?.version || '2.14.0';
    if (extVersionEl) extVersionEl.innerText = `v${ver}`;
  } catch (e) {}

  // Seletor Hoje vs Total
  const scopePills = document.querySelectorAll('.scope-pill');
  scopePills.forEach(pill => {
    pill.addEventListener('click', () => {
      scopePills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      escopoAtual = pill.getAttribute('data-scope') || 'hoje';
      atualizarDashboard(dadosCache, serverStatsCache);
      renderizarMaterias(dadosCache, serverStatsCache);
    });
  });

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
      renderizarHistorico(getHistoricoAtivo());
    });
  });

  function getHistoricoAtivo() {
    if (serverStatsCache && Array.isArray(serverStatsCache.recentes)) {
      const pendingNorm = (dadosCache || [])
        .filter(q => q && q.sincronizado === false)
        .map(q => {
          const map = q.mapeamento || {};
          return {
            ...q,
            questaoId: q.questaoId || q.questionId || 'Q',
            materiaSigla: map.materiaSigla || 'TCU',
            materiaNome: map.materiaNome || q.disciplinaQC || q.materiaRaw || 'Geral',
            aulaTitulo: map.aulaTitulo || q.assuntoQC || '',
            topico: q.assuntoQC || (Array.isArray(q.topicosRaw) ? q.topicosRaw.join(' > ') : ''),
            data: q.timestamp ? new Date(q.timestamp).toISOString() : new Date().toISOString()
          };
        });
      const vistos = new Set(pendingNorm.map(p => `${p.questaoId}_${p.resultado}`));
      const srvUnicos = serverStatsCache.recentes.filter(r => !vistos.has(`${r.questaoId}_${r.resultado}`));
      return [...pendingNorm, ...srvUnicos];
    }
    return dadosCache || [];
  }

  // 3. Carregar dados (local instantâneo + sincronização autoritativa com /api/qconcursos/stats)
  function carregarTudo() {
    api.storage.local.get({
      endpoint: 'http://tcu.local/api/qconcursos/ingest',
      supabaseUrl: 'https://qfbfpksjdeibvviyserh.supabase.co',
      supabaseKey: 'sb_publishable_pLWalVz1aHnZwTc8ND_EWg_ydzk2bBI',
      historicoQuestoes: []
    }, items => {
      if (endpointInput) endpointInput.value = items.endpoint;
      if (supabaseUrlInput) supabaseUrlInput.value = items.supabaseUrl;
      if (supabaseKeyInput) supabaseKeyInput.value = items.supabaseKey;

      dadosCache = items.historicoQuestoes || [];
      atualizarDashboard(dadosCache, serverStatsCache);
      renderizarMaterias(dadosCache, serverStatsCache);
      renderizarHistorico(getHistoricoAtivo());
      consultarStatusAoBackground();
      buscarEstatisticasServidor();
    });
  }

  function buscarEstatisticasServidor() {
    if (!api.runtime || !api.runtime.sendMessage) return;
    api.runtime.sendMessage({ tipo: 'GET_SERVER_STATS' }, resp => {
      if (api.runtime.lastError || !resp || !resp.sucesso || !resp.stats) return;
      serverStatsCache = resp.stats;
      atualizarDashboard(dadosCache, serverStatsCache);
      renderizarMaterias(dadosCache, serverStatsCache);
      renderizarHistorico(getHistoricoAtivo());
    });
  }

  function consultarStatusAoBackground() {
    if (api.runtime && api.runtime.sendMessage) {
      api.runtime.sendMessage({ tipo: 'GET_STATUS' }, resp => {
        if (api.runtime.lastError) {
          statusEl.className = 'status-pill status-disconnected';
          statusEl.innerText = 'Offline (Sem conexão)';
          return;
        }
        if (resp && resp.sucesso && resp.status) {
          const pending = Number(resp.pendingCount) || 0;
          if (resp.status.online) {
            statusEl.className = 'status-pill status-connected';
            statusEl.innerText = pending > 0
              ? `Online (${resp.status.canal || 'tcu.local'} • ${pending} pend.)`
              : `Online (${resp.status.canal || 'tcu.local'})`;
          } else {
            statusEl.className = 'status-pill status-disconnected';
            statusEl.innerText = pending > 0
              ? `Offline (${pending} na fila)`
              : 'Offline (Fila Local)';
          }
          if (extVersionEl && resp.versao) extVersionEl.innerText = `v${resp.versao}`;
        } else {
          statusEl.className = 'status-pill status-disconnected';
          statusEl.innerText = 'Offline (Sem resposta)';
        }
      });
    }
  }

  function getHojeBrtStr() {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  }

  function atualizarDashboard(historico, serverStats) {
    const hojeStr = getHojeBrtStr();
    const pendingLocal = (historico || []).filter(q => q && q.sincronizado === false);
    const pendingAcertos = pendingLocal.filter(q => q.resultado === 'acerto' || q.resultado === 'ACERTO').length;
    const pendingErros = pendingLocal.filter(q => q.resultado === 'erro' || q.resultado === 'ERRO').length;

    const totalGeral = serverStats ? (Number(serverStats.totalQuestoes) || 0) + pendingLocal.length : historico.length;
    const acertosGeral = serverStats
      ? (Number(serverStats.totalAcertos) || 0) + pendingAcertos
      : historico.filter(q => q.resultado === 'acerto' || q.resultado === 'ACERTO').length;
    const errosGeral = serverStats
      ? (Number(serverStats.totalErros) || 0) + pendingErros
      : historico.filter(q => q.resultado === 'erro' || q.resultado === 'ERRO').length;

    const localHoje = (historico || []).filter(q => {
      const dt = q?.data || q?.timestamp;
      if (!dt) return true;
      return new Date(dt).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) === hojeStr;
    });
    const hojeServer = serverStats?.hoje;
    const totalHoje = hojeServer ? (Number(hojeServer.totalQuestoes) || 0) + pendingLocal.length : localHoje.length;
    const acertosHoje = hojeServer
      ? (Number(hojeServer.totalAcertos) || 0) + pendingAcertos
      : localHoje.filter(q => q.resultado === 'acerto' || q.resultado === 'ACERTO').length;
    const errosHoje = hojeServer
      ? (Number(hojeServer.totalErros) || 0) + pendingErros
      : localHoje.filter(q => q.resultado === 'erro' || q.resultado === 'ERRO').length;

    if (scopeCountHojeEl) scopeCountHojeEl.innerText = totalHoje;
    if (scopeCountTotalEl) scopeCountTotalEl.innerText = totalGeral;

    const usarHoje = escopoAtual === 'hoje';
    const total = usarHoje ? totalHoje : totalGeral;
    const acertos = usarHoje ? acertosHoje : acertosGeral;
    const erros = usarHoje ? errosHoje : errosGeral;
    const taxa = total > 0 ? Math.round((acertos / total) * 100) : 0;

    if (progressScopeLbl) {
      progressScopeLbl.innerText = usarHoje ? 'Aproveitamento de Hoje' : 'Aproveitamento Total Acumulado';
    }

    totalResolvidasEl.innerText = total;
    totalAcertosEl.innerText = acertos;
    totalErrosEl.innerText = erros;
    taxaAcertoEl.innerText = `${taxa}%`;

    progressPercentageLbl.innerText = `${taxa}%`;
    progressFillEl.style.width = `${taxa}%`;

    const listaAtiva = getHistoricoAtivo();
    const acertosLista = listaAtiva.filter(q => q.resultado === 'acerto' || q.resultado === 'ACERTO').length;
    const errosLista = listaAtiva.filter(q => q.resultado === 'erro' || q.resultado === 'ERRO').length;
    const hojeLista = listaAtiva.filter(q => {
      const dt = q?.data || q?.timestamp;
      if (!dt) return false;
      return new Date(dt).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) === hojeStr;
    }).length;
    countTodosEl.innerText = listaAtiva.length;
    if (countHojeEl) countHojeEl.innerText = hojeLista;
    countAcertosEl.innerText = acertosLista;
    countErrosEl.innerText = errosLista;

    if (listaAtiva.length > 0) {
      const last = listaAtiva[0];
      const ehAcerto = last.resultado === 'acerto' || last.resultado === 'ACERTO';
      const map = last.mapeamento || {};

      dashLastEmpty.classList.add('hidden');
      dashLastFilled.classList.remove('hidden');

      dashLastCode.innerText = last.questaoId || last.questionId || 'Q';
      dashLastStatus.innerText = ehAcerto ? 'ACERTO' : 'ERRO';
      dashLastStatus.className = `badge-status-pill ${ehAcerto ? 'acerto' : 'erro'}`;
      dashLastChannel.innerText = last.canal || (last.sincronizado === false ? 'Pendente (Offline)' : 'tcu.local');

      const metaParts = [];
      if (last.banca && last.banca !== 'Banca' && last.banca !== 'Desconhecida') metaParts.push(last.banca);
      if (last.ano) metaParts.push(last.ano);
      if (dashLastMeta) dashLastMeta.innerText = metaParts.join(' • ');

      const sigla = map.materiaSigla || last.materiaSigla || 'TCU';
      const nomeMat = map.materiaNome || last.materiaNome || last.disciplinaQC || last.materiaRaw || 'Matéria';
      dashLastTitle.innerText = `${sigla}: ${nomeMat}`;
      const aulaLbl = map.aulaTitulo || last.aulaTitulo || last.aulaId || 'Mapeamento automático';
      dashLastAula.innerText = last.aulaId && !String(aulaLbl).startsWith(last.aulaId) ? `${last.aulaId} · ${aulaLbl}` : aulaLbl;
      const topicoTxt = last.topico || last.assuntoQC || (Array.isArray(last.topicosQC) ? last.topicosQC.join(' > ') : '');
      if (dashLastTopic) {
        dashLastTopic.innerText = topicoTxt ? `📌 ${topicoTxt}` : '';
      }
    } else {
      dashLastEmpty.classList.remove('hidden');
      dashLastFilled.classList.add('hidden');
    }
  }

  if (btnVoltarMaterias) {
    btnVoltarMaterias.addEventListener('click', () => {
      if (materiaDetalhesEl) materiaDetalhesEl.classList.add('hidden');
      if (materiasOverviewEl) materiasOverviewEl.classList.remove('hidden');
    });
  }

  function calcularDetalhesLocalFallback(matId, sigla, nome) {
    const hojeStr = getHojeBrtStr();
    const dSemana = new Date(Date.now() - 6 * 86400000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    const dMes = new Date(Date.now() - 29 * 86400000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

    const lista = getHistoricoAtivo().filter(q => {
      const m = q.mapeamento || {};
      const qMatId = q.materiaId || m.materiaId || '';
      const qSigla = m.materiaSigla || q.materiaSigla || '';
      return qMatId === matId || qSigla === sigla;
    });

    const calcP = arr => {
      const total = arr.length;
      const acertos = arr.filter(x => x.resultado === 'acerto' || x.resultado === 'ACERTO').length;
      const erros = total - acertos;
      return { total, acertos, erros, taxa: total > 0 ? Math.round((acertos / total) * 100) : 0 };
    };

    const getBrt = q => {
      const dt = q?.data || q?.timestamp;
      return dt ? new Date(dt).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) : hojeStr;
    };

    const hoje = calcP(lista.filter(q => getBrt(q) === hojeStr));
    const semana = calcP(lista.filter(q => getBrt(q) >= dSemana && getBrt(q) <= hojeStr));
    const mes = calcP(lista.filter(q => getBrt(q) >= dMes && getBrt(q) <= hojeStr));
    const total = calcP(lista);

    const diasMap = {};
    lista.forEach(q => {
      const d = getBrt(q);
      if (!diasMap[d]) diasMap[d] = { data: d, total: 0, acertos: 0, erros: 0 };
      diasMap[d].total++;
      if (q.resultado === 'acerto' || q.resultado === 'ACERTO') diasMap[d].acertos++;
      else diasMap[d].erros++;
    });

    const evolucaoDiaria = Object.values(diasMap)
      .sort((a, b) => a.data.localeCompare(b.data))
      .slice(-7)
      .map(d => ({ ...d, label: d.data.slice(5).split('-').reverse().join('/'), taxa: d.total > 0 ? Math.round((d.acertos / d.total) * 100) : 0 }));

    const ultimas15Crono = lista.slice(0, 15).reverse();
    const sequenciaRecente = ultimas15Crono.map(q => (q.resultado === 'acerto' || q.resultado === 'ACERTO' ? 'A' : 'E'));

    return {
      materiaId: matId,
      materiaSigla: sigla,
      materiaNome: nome,
      total,
      hoje,
      semana,
      mes,
      tempoTotalMin: Number((total.total * 2).toFixed(1)),
      tempoMedioSegundos: 120,
      bancasStats: [],
      topicosStats: [],
      evolucaoDiaria,
      sequenciaRecente,
      tendenciaPct: null,
      ultimasQuestoes: lista.slice(0, 15).map(q => ({
        questaoId: q.questaoId || q.questionId || 'Q',
        resultado: String(q.resultado || 'ACERTO').toUpperCase(),
        banca: q.banca || '',
        ano: q.ano || '',
        topico: q.topico || q.assuntoQC || '',
        dataBrasilia: getBrt(q)
      }))
    };
  }

  function abrirDetalhesMateria(matId, sigla, nome) {
    if (!materiasOverviewEl || !materiaDetalhesEl || !detMateriaBodyEl) return;
    if (detMateriaSiglaEl) detMateriaSiglaEl.innerText = sigla || 'TCU';
    if (detMateriaNomeEl) detMateriaNomeEl.innerText = nome || 'Matéria';

    const detalhesMap = serverStatsCache?.detalhesPorMateria || {};
    let det = detalhesMap[matId];
    if (!det) {
      det = Object.values(detalhesMap).find(d => d.materiaSigla === sigla) || calcularDetalhesLocalFallback(matId, sigla, nome);
    }

    const corTaxa = t => (t >= 80 ? 'taxa-alta' : t >= 60 ? 'taxa-media' : 'taxa-baixa');
    const tendHtml = det.tendenciaPct === null || det.tendenciaPct === undefined
      ? '<span class="det-trend-pill flat">Estável</span>'
      : det.tendenciaPct > 0
        ? `<span class="det-trend-pill up">↗ +${det.tendenciaPct}%</span>`
        : det.tendenciaPct < 0
          ? `<span class="det-trend-pill down">↘ ${det.tendenciaPct}%</span>`
          : '<span class="det-trend-pill flat">→ 0%</span>';

    const barsHtml = (det.evolucaoDiaria && det.evolucaoDiaria.length > 0)
      ? `<div class="det-bars-row">${det.evolucaoDiaria.map(d => `
          <div class="det-bar-col" title="${d.label}: ${d.acertos}/${d.total} (${d.taxa}%)">
            <div class="det-bar-track"><div class="det-bar-fill" style="height:${Math.max(8, d.taxa)}%;"></div></div>
            <span class="det-bar-lbl">${d.label}</span>
          </div>
        `).join('')}</div>`
      : '<div class="det-stat-muted">Sem atividade nos últimos 7 dias.</div>';

    const seqHtml = (det.sequenciaRecente && det.sequenciaRecente.length > 0)
      ? `<div class="det-seq-row">${det.sequenciaRecente.map(s => `<span class="det-seq-chip ${s === 'A' ? 'acerto' : 'erro'}">${s === 'A' ? '✓' : '✗'}</span>`).join('')}</div>`
      : '';

    const bancasHtml = (det.bancasStats && det.bancasStats.length > 0)
      ? det.bancasStats.map(b => `<div class="det-stat-row"><span>🏛️ ${b.banca}</span><span><strong>${b.acertos}/${b.total}</strong> (${b.taxa}%)</span></div>`).join('')
      : '<div class="det-stat-muted">Sem dados de banca.</div>';

    const topicosHtml = (det.topicosStats && det.topicosStats.length > 0)
      ? det.topicosStats.map(t => `<div class="det-stat-row"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">📌 ${t.topico}</span><span style="flex-shrink:0;"><strong>${t.acertos}/${t.total}</strong> (${t.taxa}%)</span></div>`).join('')
      : '<div class="det-stat-muted">Sem tópicos registrados.</div>';

    const questoesHtml = (det.ultimasQuestoes && det.ultimasQuestoes.length > 0)
      ? det.ultimasQuestoes.slice(0, 8).map(q => {
          const ok = q.resultado === 'ACERTO';
          return `<div class="det-stat-row"><span><strong class="${ok ? 'text-green' : 'text-red'}">${ok ? '✓' : '✗'}</strong> <strong>${q.questaoId}</strong> ${q.banca ? `· ${q.banca}` : ''}</span><span class="det-stat-muted">${q.dataBrasilia || ''}</span></div>`;
        }).join('')
      : '<div class="det-stat-muted">Nenhuma questão registrada.</div>';

    detMateriaBodyEl.innerHTML = `
      <div class="det-periodos-grid">
        <div class="det-periodo-card">
          <span class="det-periodo-lbl">Hoje</span>
          <span class="det-periodo-taxa ${corTaxa(det.hoje.taxa)}">${det.hoje.taxa}%</span>
          <span class="det-periodo-sub">${det.hoje.acertos}/${det.hoje.total} Q</span>
        </div>
        <div class="det-periodo-card">
          <span class="det-periodo-lbl">Semana (7d)</span>
          <span class="det-periodo-taxa ${corTaxa(det.semana.taxa)}">${det.semana.taxa}%</span>
          <span class="det-periodo-sub">${det.semana.acertos}/${det.semana.total} Q</span>
        </div>
        <div class="det-periodo-card">
          <span class="det-periodo-lbl">Mês (30d)</span>
          <span class="det-periodo-taxa ${corTaxa(det.mes.taxa)}">${det.mes.taxa}%</span>
          <span class="det-periodo-sub">${det.mes.acertos}/${det.mes.total} Q</span>
        </div>
      </div>

      <div class="det-section-box">
        <div class="det-section-title"><span>📈 Progressão de Acertos</span>${tendHtml}</div>
        ${barsHtml}
        ${seqHtml}
      </div>

      <div class="det-section-box">
        <div class="det-section-title"><span>📊 Estatísticas Gerais</span><span>${det.total.total} resolvidas</span></div>
        <div class="det-stat-row"><span>Acertos / Erros</span><span>✅ ${det.total.acertos} | ❌ ${det.total.erros} (${det.total.taxa}%)</span></div>
        <div class="det-stat-row"><span>Tempo Acumulado / Médio</span><span>${det.tempoTotalMin} min (~${det.tempoMedioSegundos}s/Q)</span></div>
      </div>

      <div class="det-section-box">
        <div class="det-section-title"><span>🏛️ Por Banca</span></div>
        ${bancasHtml}
      </div>

      <div class="det-section-box">
        <div class="det-section-title"><span>📌 Principais Tópicos</span></div>
        ${topicosHtml}
      </div>

      <div class="det-section-box">
        <div class="det-section-title"><span>📝 Últimas Questões</span></div>
        ${questoesHtml}
      </div>
    `;

    materiasOverviewEl.classList.add('hidden');
    materiaDetalhesEl.classList.remove('hidden');
  }

  function renderizarMaterias(historico, serverStats) {
    if (!materiasListEl) return;
    const mapMaterias = {};
    const porMatFonte = escopoAtual === 'hoje' && serverStats?.hoje?.porMateria
      ? serverStats.hoje.porMateria
      : serverStats?.porMateria;

    if (porMatFonte && Object.keys(porMatFonte).length > 0) {
      Object.entries(porMatFonte).forEach(([matId, info]) => {
        const key = info.materiaSigla || matId;
        if (!mapMaterias[key]) {
          mapMaterias[key] = {
            materiaId: info.materiaId || matId,
            sigla: info.materiaSigla || 'TCU',
            nome: info.materiaNome || matId,
            total: 0,
            acertos: 0,
            erros: 0,
            bancas: Array.isArray(info.bancas) ? [...info.bancas] : []
          };
        }
        mapMaterias[key].total += Number(info.total) || 0;
        mapMaterias[key].acertos += Number(info.acertos) || 0;
        mapMaterias[key].erros += Number(info.erros) || 0;
      });
    }

    const origemLocal = serverStats
      ? (historico || []).filter(q => q && q.sincronizado === false)
      : (historico || []);

    origemLocal.forEach(q => {
      const map = q.mapeamento || {};
      const key = map.materiaSigla || q.disciplinaQC || q.materiaRaw || 'EXT';
      if (!mapMaterias[key]) {
        mapMaterias[key] = {
          materiaId: q.materiaId || map.materiaId || key,
          sigla: key,
          nome: map.materiaNome || q.disciplinaQC || q.materiaRaw || 'Outras Disciplinas',
          total: 0,
          acertos: 0,
          erros: 0,
          bancas: []
        };
      }
      mapMaterias[key].total++;
      if (q.resultado === 'acerto' || q.resultado === 'ACERTO') mapMaterias[key].acertos++;
      else mapMaterias[key].erros++;
    });

    const lista = Object.values(mapMaterias).sort((a, b) => b.total - a.total);
    if (lista.length === 0) {
      materiasListEl.innerHTML = `<div class="empty-state">${escopoAtual === 'hoje' ? 'Nenhuma questão resolvida hoje ainda.' : 'Nenhum dado por matéria disponível.'}</div>`;
      return;
    }

    let html = '';

    lista.forEach(m => {
      const taxa = Math.round((m.acertos / m.total) * 100);
      const taxaClass = taxa >= 80 ? 'taxa-alta' : (taxa >= 60 ? 'taxa-media' : 'taxa-baixa');
      const bancasTxt = Array.isArray(m.bancas) && m.bancas.length > 0 ? m.bancas.slice(0, 3).join(', ') : 'Bancas variadas';
      html += `
        <div class="materia-item">
          <div class="materia-header">
            <div class="materia-title-wrap">
              <span class="materia-sigla">${m.sigla}</span>
              <span class="materia-nome" title="${m.nome}">${m.nome}</span>
            </div>
            <span class="materia-taxa ${taxaClass}">${taxa}%</span>
          </div>
          <div class="materia-progress-bar">
            <div class="materia-progress-fill" style="width: ${taxa}%;"></div>
          </div>
          <div class="materia-footer">
            <span>Resolvidas: <strong>${m.total}</strong></span>
            <span>✅ ${m.acertos} acertos · ❌ ${m.erros} erros</span>
          </div>
          <div class="materia-footer-actions">
            <span class="materia-bancas" title="${bancasTxt}">🏛️ ${bancasTxt}</span>
            <button type="button" class="btn-materia-detalhes" data-mat-id="${m.materiaId}" data-mat-sigla="${m.sigla}" data-mat-nome="${m.nome}">Detalhes ↗</button>
          </div>
        </div>
      `;
    });

    materiasListEl.innerHTML = html;

    materiasListEl.querySelectorAll('.btn-materia-detalhes').forEach(btn => {
      btn.addEventListener('click', () => {
        abrirDetalhesMateria(
          btn.getAttribute('data-mat-id') || '',
          btn.getAttribute('data-mat-sigla') || 'TCU',
          btn.getAttribute('data-mat-nome') || 'Matéria'
        );
      });
    });
  }

  function renderizarHistorico(historico) {
    if (!historyListEl) return;
    const hojeStr = getHojeBrtStr();
    let filtrado = historico;
    if (filtroAtual === 'hoje') {
      filtrado = historico.filter(q => {
        const dt = q?.data || q?.timestamp;
        return dt ? new Date(dt).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) === hojeStr : false;
      });
    } else if (filtroAtual === 'acerto') {
      filtrado = historico.filter(q => q.resultado === 'acerto' || q.resultado === 'ACERTO');
    } else if (filtroAtual === 'erro') {
      filtrado = historico.filter(q => q.resultado === 'erro' || q.resultado === 'ERRO');
    }

    if (filtrado.length === 0) {
      historyListEl.innerHTML = '<div class="empty-state">Nenhuma questão encontrada para este filtro.</div>';
      return;
    }

    let html = '';
    filtrado.forEach(q => {
      const ehAcerto = q.resultado === 'acerto' || q.resultado === 'ACERTO';
      const map = q.mapeamento || {};
      const dtRef = q.data || q.timestamp;
      const dataObj = dtRef ? new Date(dtRef) : null;
      const horaStr = dataObj
        ? dataObj.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
        : '';
      const qId = q.questaoId || q.questionId || 'Q_';
      const metaArr = [];
      if (q.banca && q.banca !== 'Banca' && q.banca !== 'Desconhecida') metaArr.push(q.banca);
      if (q.ano) metaArr.push(q.ano);
      if (q.orgao) metaArr.push(q.orgao);
      const metaStr = metaArr.join(' · ');

      const sigla = map.materiaSigla || q.materiaSigla || 'TCU';
      const aulaLbl = map.aulaTitulo || q.aulaTitulo || q.disciplinaQC || '';
      const aulaPrefix = q.aulaId && !String(aulaLbl).startsWith(q.aulaId) ? `${q.aulaId} · ` : '';
      const topicoStr = q.topico || q.assuntoQC || (Array.isArray(q.topicosQC) ? q.topicosQC.join(' > ') : '');

      html += `
        <div class="history-item">
          <div class="history-top">
            <div class="history-top-left">
              <span class="badge-status-pill ${ehAcerto ? 'acerto' : 'erro'}">${ehAcerto ? 'ACERTO' : 'ERRO'}</span>
              <span class="history-id">${qId}</span>
              ${metaStr ? `<span class="history-meta" title="${metaStr}">${metaStr}</span>` : ''}
            </div>
            <div class="history-right">
              <span class="history-time">${horaStr}</span>
              <a href="https://www.qconcursos.com/questoes-de-concursos/questoes/${String(qId).replace(/[^0-9]/g, '')}" target="_blank" class="history-link" title="Abrir no QConcursos">↗</a>
            </div>
          </div>
          <div class="history-materia" title="${sigla}: ${aulaPrefix}${aulaLbl}">${sigla}: ${aulaPrefix}${aulaLbl}</div>
          ${topicoStr ? `<div class="history-topic" title="${topicoStr}">📌 ${topicoStr}</div>` : ''}
        </div>
      `;
    });

    historyListEl.innerHTML = html;
  }

  // Salvar Configurações
  btnSalvar?.addEventListener('click', () => {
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

  // Teste Simulado
  btnTeste?.addEventListener('click', () => {
    btnTeste.innerText = '⏳ Enviando...';
    api.runtime.sendMessage({ tipo: 'TESTE_SINCRONIZACAO' }, resp => {
      btnTeste.innerText = '✅ Registrado!';
      setTimeout(() => btnTeste.innerText = '🧪 Simular Questão', 1800);
      carregarTudo();
    });
  });

  // Limpar Histórico Local
  btnLimpar?.addEventListener('click', () => {
    if (confirm('Deseja limpar todo o histórico local desta sessão?')) {
      api.runtime.sendMessage({ tipo: 'LIMPAR_HISTORICO' }, () => {
        carregarTudo();
      });
    }
  });

  // Purga no Servidor
  btnPurgeGhost?.addEventListener('click', async () => {
    if (!confirm('Deseja purgar os logs de questões fantasmas gerados hoje no servidor tcu.local?')) return;
    btnPurgeGhost.innerText = '⏳ Limpando servidor...';
    try {
      const ep = endpointInput.value || 'http://tcu.local/api/qconcursos/ingest';
      const base = ep.replace(/\/api\/.*$/, '');
      const res = await fetch(`${base}/api/qconcursos/purge-ghost-logs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: 'default', confirm: true, todayOnly: true })
      });
      const d = await res.json();
      if (d.success) {
        btnPurgeGhost.innerText = `✅ ${d.purgedCount || 0} expurgados!`;
        api.runtime.sendMessage({ tipo: 'LIMPAR_HISTORICO' }, () => {
          serverStatsCache = null;
          carregarTudo();
        });
      } else {
        btnPurgeGhost.innerText = `Erro: ${d.error}`;
      }
    } catch (e) {
      btnPurgeGhost.innerText = '❌ Falha na conexão com servidor';
    }
    setTimeout(() => {
      btnPurgeGhost.innerText = '🧹 Limpar Falsos Positivos no Servidor';
    }, 3000);
  });

  if (api.storage && api.storage.onChanged) {
    api.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.historicoQuestoes) {
        dadosCache = changes.historicoQuestoes.newValue || [];
        atualizarDashboard(dadosCache, serverStatsCache);
        renderizarMaterias(dadosCache, serverStatsCache);
        renderizarHistorico(getHistoricoAtivo());
        buscarEstatisticasServidor();
      }
    });
  }

  carregarTudo();
});
