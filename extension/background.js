// background.js - DOP Collect Service Worker
// Direct Finacle Corporate Agent Login URL with AGENT_FLAG=Y & LOGIN_FLAG=3
const DOP_PORTAL_URL =
  'https://dopagent.indiapost.gov.in/corp/AuthenticationController?FORMSGROUP_ID__=AuthenticationFG&__START_TRAN_FLAG__=Y&__FG_BUTTONS__=LOAD&ACTION.LOAD=Y&AuthenticationFG.LOGIN_FLAG=3&BANK_ID=DOP&AGENT_FLAG=Y';

chrome.runtime.onInstalled.addListener(() => {
  console.log('[DOP Collect] Extension installed successfully.');
  chrome.storage.local.set({
    extensionEnabled: true,
    autoFillDelayMs: 200,
    maxLotCashLimit: 20000,
  });
});

// Message hub
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const { action, payload } = message || {};

  if (action === 'GET_STATUS') {
    chrome.storage.local.get(
      ['activeLot', 'dopAgentId', 'targetAgentId', 'dopPassword', 'lastSyncTime'],
      (data) => {
        sendResponse({ ok: true, data });
      }
    );
    return true;
  }

  if (action === 'SAVE_CREDENTIALS') {
    const toSave = {};
    if (payload.dopAgentId !== undefined) toSave.dopAgentId = payload.dopAgentId;
    if (payload.dopPassword !== undefined) toSave.dopPassword = payload.dopPassword;
    chrome.storage.local.set(toSave, () => {
      // Propagate updated credentials immediately to any open portal tabs
      chrome.tabs.query({ url: '*://dopagent.indiapost.gov.in/*' }, (tabs) => {
        if (tabs) {
          tabs.forEach((tab) => {
            chrome.tabs.sendMessage(tab.id, {
              action: 'CREDENTIALS_UPDATED',
              payload: toSave,
            });
          });
        }
      });
      sendResponse({ ok: true });
    });
    return true;
  }

  if (action === 'OPEN_PORTAL_WITH_LOT') {
    const storeObj = {};
    if (payload.lot) storeObj.activeLot = payload.lot;
    if (payload.agentId) {
      storeObj.dopAgentId = payload.agentId;
      storeObj.targetAgentId = payload.agentId;
    }
    if (payload.password) {
      storeObj.dopPassword = payload.password;
    }

    chrome.storage.local.set(storeObj, () => {
      chrome.tabs.query({ url: '*://dopagent.indiapost.gov.in/*' }, (tabs) => {
        if (tabs && tabs.length > 0) {
          const tab = tabs[0];
          chrome.tabs.update(tab.id, { active: true }, () => {
            if (payload.lot) {
              chrome.tabs.sendMessage(tab.id, {
                action: 'STAGE_LOT',
                payload: payload.lot,
                credentials: {
                  agentId: payload.agentId,
                  password: payload.password,
                },
              });
            } else {
              chrome.tabs.sendMessage(tab.id, {
                action: 'TRIGGER_AUTO_LOGIN',
                credentials: {
                  agentId: payload.agentId,
                  password: payload.password,
                },
              });
            }
            sendResponse({ ok: true, tabId: tab.id, status: 'focused' });
          });
        } else {
          chrome.tabs.create({ url: DOP_PORTAL_URL }, (newTab) => {
            sendResponse({ ok: true, tabId: newTab.id, status: 'opened' });
          });
        }
      });
    });
    return true;
  }

  if (action === 'SYNC_COMPLETE_FROM_PORTAL') {
    const timestamp = new Date().toISOString();
    chrome.storage.local.set(
      {
        lastScrapedAccounts: payload.accounts,
        lastSyncTime: timestamp,
        portalAgentId: payload.agentId,
      },
      () => {
        chrome.tabs.query({ url: ['*://localhost:3838/*', '*://127.0.0.1:3838/*', 'https://deee.in/*', 'https://*.deee.in/*'] }, (webTabs) => {
          if (webTabs) {
            webTabs.forEach((wTab) => {
              chrome.tabs.sendMessage(wTab.id, {
                action: 'PORTAL_SYNC_RECEIVED',
                payload: { accounts: payload.accounts, timestamp },
              });
            });
          }
        });
        sendResponse({ ok: true, savedCount: (payload.accounts || []).length });
      }
    );
    return true;
  }

  if (action === 'LOT_PAYMENT_SUCCESS') {
    chrome.tabs.query({ url: ['*://localhost:3838/*', '*://127.0.0.1:3838/*', 'https://deee.in/*', 'https://*.deee.in/*'] }, (webTabs) => {
      if (webTabs) {
        webTabs.forEach((wTab) => {
          chrome.tabs.sendMessage(wTab.id, {
            action: 'LOT_SUBMISSION_COMPLETED',
            payload,
          });
        });
      }
    });
    sendResponse({ ok: true });
    return true;
  }

  if (action === 'PING') {
    sendResponse({ ok: true, version: '1.0.0', name: 'DOP Collect Finacle Companion' });
    return true;
  }
});
