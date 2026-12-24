// popup.js - DOP Collect Extension Popup
document.addEventListener('DOMContentLoaded', () => {
  const lotNameEl = document.getElementById('pop-lot-name');
  const syncTimeEl = document.getElementById('pop-sync-time');
  const agentIdInput = document.getElementById('input-agent-id');
  const passwordInput = document.getElementById('input-password');
  const saveCredsBtn = document.getElementById('btn-save-creds');
  const credsToast = document.getElementById('creds-saved-toast');

  // Load storage data
  chrome.storage.local.get(['activeLot', 'lastSyncTime', 'dopAgentId', 'targetAgentId', 'dopPassword'], (res) => {
    if (res) {
      if (res.activeLot) {
        const sum =
          Number(res.activeLot.totalAmount) ||
          (res.activeLot.accounts || []).reduce((acc, a) => acc + (Number(a.amount) || 0), 0);
        lotNameEl.textContent = `${res.activeLot.name} (₹${sum.toLocaleString('en-IN')})`;
      } else {
        lotNameEl.textContent = 'None staged';
      }

      if (res.lastSyncTime) {
        try {
          const d = new Date(res.lastSyncTime);
          syncTimeEl.textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        } catch (_) {
          syncTimeEl.textContent = 'Recent';
        }
      }

      const activeAgentId = res.dopAgentId || res.targetAgentId || '';
      if (activeAgentId) agentIdInput.value = activeAgentId;
      if (res.dopPassword) passwordInput.value = res.dopPassword;
    }
  });

  // Save Credentials
  saveCredsBtn.onclick = () => {
    const dopAgentId = agentIdInput.value.trim();
    const dopPassword = passwordInput.value.trim();

    chrome.storage.local.set({ dopAgentId, targetAgentId: dopAgentId, dopPassword }, () => {
      credsToast.style.display = 'block';
      setTimeout(() => {
        credsToast.style.display = 'none';
      }, 3000);
    });
  };

  // 1-Click Launch & Auto-Login Portal
  document.getElementById('btn-open-portal').onclick = () => {
    const DOP_PORTAL_URL =
      'https://dopagent.indiapost.gov.in/corp/AuthenticationController?FORMSGROUP_ID__=AuthenticationFG&__START_TRAN_FLAG__=Y&__FG_BUTTONS__=LOAD&ACTION.LOAD=Y&AuthenticationFG.LOGIN_FLAG=3&BANK_ID=DOP&AGENT_FLAG=Y';
    chrome.tabs.query({ url: '*://dopagent.indiapost.gov.in/*' }, (tabs) => {
      if (tabs && tabs.length > 0) {
        chrome.tabs.update(tabs[0].id, { active: true }, () => {
          chrome.tabs.sendMessage(tabs[0].id, { action: 'TRIGGER_AUTO_LOGIN' });
        });
      } else {
        chrome.tabs.create({ url: DOP_PORTAL_URL });
      }
    });
  };

  // Sync Portal Accounts
  document.getElementById('btn-sync-portal').onclick = () => {
    chrome.tabs.query({ url: '*://dopagent.indiapost.gov.in/*' }, (tabs) => {
      if (tabs && tabs.length > 0) {
        chrome.tabs.update(tabs[0].id, { active: true }, () => {
          chrome.tabs.sendMessage(tabs[0].id, { action: 'TRIGGER_PORTAL_SYNC' });
        });
      } else {
        // Open portal and tell it to sync once loaded
        chrome.storage.local.set({ autoSyncOnLoad: true }, () => {
          chrome.tabs.create({ url: 'https://dopagent.indiapost.gov.in' });
        });
      }
    });
  };

  // Open Web Dashboard
  document.getElementById('btn-open-web').onclick = () => {
    chrome.storage.local.get(['webDashboardUrl'], (res) => {
      chrome.tabs.create({ url: res.webDashboardUrl || 'http://localhost:3838' });
    });
  };
});
