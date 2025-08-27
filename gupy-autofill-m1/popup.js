async function saveProfile() {
  const raw = document.getElementById('json').value.trim();
  let obj;
  try { obj = JSON.parse(raw); }
  catch (e) { alert('JSON inválido: ' + e.message); throw e; }
  await chrome.storage.sync.set({ gupyProfile: obj });
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error('Nenhuma aba ativa.');
  return tab;
}

async function ensureContentInjected(tabId) {
  // injeta em todos os frames, por via das dúvidas
  await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    files: ['content.js']
  });
}

async function sendToAllFrames(tabId, message) {
  // lista todos os frames (precisa de "webNavigation")
  const frames = await chrome.webNavigation.getAllFrames({ tabId });
  if (!frames?.length) throw new Error('Sem frames na aba.');

  let lastErr = null;
  for (const f of frames) {
    try {
      const resp = await new Promise((resolve, reject) => {
        chrome.tabs.sendMessage(tabId, message, { frameId: f.frameId }, (r) => {
          if (chrome.runtime.lastError) {
            return resolve({ ok: false, err: chrome.runtime.lastError.message });
          }
          resolve(r || { ok: false, err: 'sem resposta' });
        });
      });
      if (resp?.ok) return resp; // sucesso em um frame
      lastErr = resp?.err || lastErr;
    } catch (e) {
      lastErr = e.message || String(e);
    }
  }
  return { ok: false, err: lastErr || 'Nenhum frame respondeu com sucesso.' };
}

document.getElementById('saveFill').addEventListener('click', async () => {
  try {
    await saveProfile();
    const tab = await getActiveTab();

    // injeta content.js (caso o content_script ainda não tenha carregado em algum frame)
    await ensureContentInjected(tab.id);

    // envia comando para todos os frames
    const res = await sendToAllFrames(tab.id, { cmd: 'fill-academico' });
    if (res.ok) alert('Preenchimento iniciado.');
    else alert('Erro ao iniciar o preenchimento: ' + (res.err || 'desconhecido'));
  } catch (e) {
    alert('Falha: ' + (e.message || String(e)));
  }
});
