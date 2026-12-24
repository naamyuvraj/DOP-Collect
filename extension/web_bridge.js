// web_bridge.js - Injected into DOP Collect Web App (localhost:3838)
(function () {
  console.log('[DOP Collect Bridge] Chrome Extension bridge initialized on Web App.');

  // Signal to the Web App that the extension is active
  window.__DOP_EXTENSION_INSTALLED__ = true;
  window.__DOP_EXTENSION_VERSION__ = '1.0.0';
  document.documentElement.setAttribute('data-dop-extension', 'true');
  window.dispatchEvent(new CustomEvent('dop-extension-ready', { detail: { version: '1.0.0' } }));

  // Remember active web dashboard URL for popup and companion calls
  try {
    chrome.storage.local.set({ webDashboardUrl: window.location.origin });
  } catch (_) {}

  // Listen for actions from the Next.js React Web App
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;

    const data = event.data;
    if (!data || typeof data !== 'object') return;

    if (data.type === 'DOP_CHECK_EXTENSION' || data.type === 'DOP_EXTENSION_PING') {
      window.postMessage({
        type: 'DOP_EXTENSION_PONG',
        installed: true,
        version: '1.0.0',
      }, '*');
      window.postMessage({
        type: 'DOP_CHECK_EXTENSION_RESPONSE',
        installed: true,
        version: '1.0.0',
      }, '*');
    }

    if (data.type === 'DOP_SAVE_CREDENTIALS') {
      chrome.runtime.sendMessage({
        action: 'SAVE_CREDENTIALS',
        payload: {
          dopAgentId: data.agentId,
          dopPassword: data.password,
        },
      });
    }

    if (data.type === 'DOP_SUBMIT_LOT_TO_EXTENSION') {
      chrome.runtime.sendMessage({
        action: 'OPEN_PORTAL_WITH_LOT',
        payload: {
          lot: data.lot,
          agentId: data.agentId,
          password: data.password,
        },
      }, (response) => {
        window.postMessage({
          type: 'DOP_SUBMIT_LOT_TO_EXTENSION_RESPONSE',
          ok: response && response.ok,
          tabId: response && response.tabId,
          status: response && response.status,
        }, '*');
      });
    }

    if (data.type === 'DOP_TRIGGER_PORTAL_SYNC') {
      chrome.runtime.sendMessage({
        action: 'OPEN_PORTAL_WITH_LOT',
        payload: {
          lot: null,
          syncOnly: true,
          agentId: data.agentId,
          password: data.password,
        },
      }, (response) => {
        window.postMessage({
          type: 'DOP_TRIGGER_PORTAL_SYNC_RESPONSE',
          ok: response && response.ok,
        }, '*');
      });
    }
  });

  // Forward portal sync & submission events back to web app window
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.action === 'PORTAL_SYNC_RECEIVED') {
      window.postMessage({
        type: 'DOP_CLOUD_SYNC_SUCCESS',
        payload: msg.payload,
      }, '*');
    }
    if (msg.action === 'LOT_SUBMISSION_COMPLETED') {
      window.postMessage({
        type: 'DOP_LOT_SUBMITTED_SUCCESS',
        payload: msg.payload,
      }, '*');
    }
  });
})();
