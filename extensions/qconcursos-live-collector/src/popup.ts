// popup.ts
const serverInput = document.getElementById('server-url-input') as HTMLInputElement;
const statusBadge = document.getElementById('status-badge') as HTMLSpanElement;
const extVersionBadge = document.getElementById('ext-version') as HTMLSpanElement;
const footerBuildEl = document.getElementById('footer-build') as HTMLDivElement;
const pendingCountEl = document.getElementById('pending-count') as HTMLDivElement;
const btnSave = document.getElementById('btn-save-settings') as HTMLButtonElement;
const btnSyncNow = document.getElementById('btn-sync-now') as HTMLButtonElement;
const btnPurgeGhost = document.getElementById('btn-purge-ghost') as HTMLButtonElement;

async function carregarDadosPopup() {
  // Sincroniza versão dinâmica a partir do manifest
  try {
    const manifest = chrome.runtime.getManifest();
    const ver = manifest?.version || '1.1.0';
    if (extVersionBadge) extVersionBadge.textContent = `v${ver}`;
    if (footerBuildEl) footerBuildEl.textContent = `Extensão Oficial MV3 • v${ver} (Build Ativo)`;
  } catch (e) {
    // fallback
  }

  chrome.runtime.sendMessage({ type: 'GET_STATUS' }, (res) => {
    if (res) {
      if (serverInput) serverInput.value = res.serverUrl;
      if (pendingCountEl) pendingCountEl.textContent = `${res.pendingCount || 0} questões`;

      if (res.pendingCount > 0) {
        statusBadge.className = 'badge badge-offline';
        statusBadge.textContent = 'Pendências';
      } else {
        statusBadge.className = 'badge badge-online';
        statusBadge.textContent = 'Pronto';
      }
    }
  });
}

btnSave?.addEventListener('click', async () => {
  const url = serverInput.value.trim();
  if (url) {
    await chrome.storage.local.set({ serverUrl: url });
    btnSave.textContent = 'Salvo com sucesso!';
    setTimeout(() => {
      btnSave.textContent = 'Salvar Configurações';
    }, 1500);
  }
});

btnSyncNow?.addEventListener('click', () => {
  btnSyncNow.textContent = 'Enviando...';
  chrome.runtime.sendMessage({ type: 'FORCE_DRAIN_QUEUE' }, (res) => {
    btnSyncNow.textContent = 'Sincronizar';
    carregarDadosPopup();
  });
});

btnPurgeGhost?.addEventListener('click', async () => {
  if (!confirm('Deseja realmente expurgar do servidor os logs de questões fantasmas capturados hoje indevidamente?')) {
    return;
  }

  btnPurgeGhost.textContent = 'Limpando servidor...';
  try {
    const rawUrl = serverInput.value.trim() || 'http://tcu.local/api/qconcursos/ingest';
    const baseUrl = rawUrl.replace(/\/ingest.*$/, '');
    const purgeUrl = `${baseUrl}/purge-ghost-logs`;

    const res = await fetch(purgeUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'default', confirm: true, todayOnly: true })
    });

    const data = await res.json();
    if (data.success) {
      btnPurgeGhost.textContent = `✅ ${data.purgedCount || 0} logs expurgados!`;
    } else {
      btnPurgeGhost.textContent = `Erro: ${data.error || 'Falha ao purgar'}`;
    }
  } catch (err: any) {
    btnPurgeGhost.textContent = 'Falha na conexão com servidor';
  }

  setTimeout(() => {
    btnPurgeGhost.textContent = '🧹 Limpar Logs Fantasmas (Hoje)';
  }, 3000);
});

document.addEventListener('DOMContentLoaded', carregarDadosPopup);
