// content.js - DOP Collect Finacle Companion
// Injected directly into https://dopagent.indiapost.gov.in/*
(function () {
  console.log('[DOP Collect] Finacle 1-Click Companion Active on India Post Portal.');

  let currentLot = null;
  let isExpanded = false;
  let savedCredentials = { dopAgentId: 'DOP.MI8472350100005', dopPassword: '' };
  let isSolvingCaptcha = false;
  let hasAutoSubmittedLogin = false;
  let hasAutoSelectedAccounts = false;
  let hasAutoProcessedInstallments = false;

  const LOGO_URL = chrome.runtime.getURL('icons/icon48.png');

  // Load storage data on startup
  chrome.storage.local.get(
    ['activeLot', 'dopAgentId', 'targetAgentId', 'dopPassword', 'autoSyncOnLoad'],
    (res) => {
      if (res) {
        if (res.activeLot) currentLot = res.activeLot;
        if (res.dopAgentId || res.targetAgentId) {
          savedCredentials.dopAgentId = res.dopAgentId || res.targetAgentId;
        }
        if (res.dopPassword) savedCredentials.dopPassword = res.dopPassword;

        if (res.autoSyncOnLoad) {
          chrome.storage.local.remove('autoSyncOnLoad');
          setTimeout(executePortalScrapeAndSync, 1500);
        }
      }

      initAutomation();
      renderAssistant();
    }
  );

  // Listen for actions from popup, background, or web app
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === 'STAGE_LOT') {
      currentLot = msg.payload;
      if (msg.credentials) {
        if (msg.credentials.agentId) savedCredentials.dopAgentId = msg.credentials.agentId;
        if (msg.credentials.password) savedCredentials.dopPassword = msg.credentials.password;
      }
      isExpanded = true;
      renderAssistant();
      showFloatingBanner('🚀 Lot received! Ready for 1-Click Auto-Fill.');

      // If on login screen, immediately run auto-login
      const screen = detectScreen();
      if (screen === 'LOGIN') {
        attemptAutoLogin(false);
      }
      sendResponse({ ok: true });
    }

    if (msg.action === 'CREDENTIALS_UPDATED') {
      if (msg.payload.dopAgentId) savedCredentials.dopAgentId = msg.payload.dopAgentId;
      if (msg.payload.dopPassword) savedCredentials.dopPassword = msg.payload.dopPassword;
      renderAssistant();
      if (detectScreen() === 'LOGIN') {
        attemptAutoLogin(false);
      }
      sendResponse({ ok: true });
    }

    if (msg.action === 'TRIGGER_AUTO_LOGIN') {
      if (msg.credentials) {
        if (msg.credentials.agentId) savedCredentials.dopAgentId = msg.credentials.agentId;
        if (msg.credentials.password) savedCredentials.dopPassword = msg.credentials.password;
      }
      attemptAutoLogin(true);
      sendResponse({ ok: true });
    }

    if (msg.action === 'TRIGGER_PORTAL_SYNC') {
      executePortalScrapeAndSync();
      sendResponse({ ok: true });
    }
  });

  // -------------------------------------------------------------
  // SCREEN GRAPH CLASSIFICATION (Matches PortalDom.classify)
  // -------------------------------------------------------------
  function detectScreen() {
    const bodyText = document.body ? document.body.innerText || '' : '';
    const url = window.location.href;

    if (
      /Session (is |has )?Expired|session timed? ?out|invalid(ated)? session/i.test(bodyText) ||
      /close this window|new browser window|concurrent login/i.test(bodyText)
    ) {
      return 'SESSION_EXPIRED';
    }

    // Confirmation Reference Screen
    const refMatch = bodyText.match(/\b(C|DC|NDC)\d{7,14}\b/);
    if (refMatch && (bodyText.includes('Transaction Reference') || bodyText.includes('Successfully Submitted') || bodyText.includes('Payment Confirmation'))) {
      return 'CONFIRMATION';
    }

    // Login Screen
    if (
      url.includes('AuthenticationController') ||
      url.includes('LOGIN_FLAG=3') ||
      document.querySelector('[name="AuthenticationFG.ACCESS_CODE"]') ||
      document.querySelector('#IMAGECAPTCHA')
    ) {
      return 'LOGIN';
    }

    // Selected Accounts / Installment Entry Screen
    if (document.querySelector('input[name="CustomAgentRDAccountFG.SELECTED_INDEX"]')) {
      return 'INSTALLMENT_ENTRY';
    }

    // Main Account List Grid
    if (
      document.querySelector('table#SummaryList') ||
      document.querySelector('span.paginationtxt1') ||
      document.querySelector('[id*="ACCOUNT_NUMBER_ALL_ARRAY"]')
    ) {
      return 'ACCOUNT_LIST';
    }

    // Accounts Home (Interstitial)
    if (
      document.querySelector('a[name="HREF_Agent Enquire & Update Screen"]') ||
      document.querySelector('a[id="Agent Enquire & Update Screen"]') ||
      document.querySelector('a[name*="Enquire"], a[id*="Enquire"]')
    ) {
      return 'ACCOUNTS_HOME';
    }

    // Dashboard
    if (
      document.getElementById('Accounts') ||
      document.querySelector('a[name="HREF_Accounts"]') ||
      url.includes('RMDashboard')
    ) {
      return 'DASHBOARD';
    }

    return 'UNKNOWN';
  }

  // -------------------------------------------------------------
  // DOM ELEMENT LOCATORS (Resilient to Finacle whitespace quirks)
  // -------------------------------------------------------------
  function getFinacleLoginElements() {
    const userEl =
      document.querySelector('[name="AuthenticationFG.USER_PRINCIPAL"]') ||
      document.getElementById('AuthenticationFG.USER_PRINCIPAL') ||
      document.querySelector('input[name*="USER_PRINCIPAL" i]') ||
      document.querySelector('input[name*="USER_ID" i]') ||
      document.querySelector('input[name*="USER" i]');

    const passEl =
      document.querySelector('[name="AuthenticationFG.ACCESS_CODE"]') ||
      document.getElementById('AuthenticationFG.ACCESS_CODE') ||
      document.querySelector('input[name*="ACCESS_CODE" i]') ||
      document.querySelector('input[type="password"]');

    const captchaEl =
      document.querySelector('[name="AuthenticationFG.VERIFICATION_CODE"]') ||
      document.getElementById('AuthenticationFG.VERIFICATION_CODE') ||
      document.querySelector('input[name*="VERIFICATION_CODE" i]') ||
      document.querySelector('input[name*="captcha" i]');

    const captchaImg =
      document.getElementById('IMAGECAPTCHA') ||
      document.querySelector('img[id*="IMAGECAPTCHA" i]') ||
      document.querySelector('img[src*="AuthenticationController"]') ||
      document.querySelector('img[src*="Captcha" i]') ||
      document.querySelector('img[src*="captcha" i]');

    const loginBtn =
      document.getElementById('VALIDATE_RM_PLUS_CREDENTIALS_CATCHA_DISABLED') ||
      document.querySelector('input[name*="VALIDATE_CREDENTIALS" i]') ||
      document.querySelector('input[name*="VALIDATE_RM_PLUS" i]') ||
      document.querySelector('input[type="submit"][value*="Log" i]') ||
      document.querySelector('input[value="Log in" i]') ||
      document.querySelector('input[value="Log In" i]') ||
      document.querySelector('input[value*="Log" i]');

    const isLogin = detectScreen() === 'LOGIN';

    return { userEl, passEl, captchaEl, captchaImg, loginBtn, isLogin };
  }

  // -------------------------------------------------------------
  // EXACT FINACLE FIELD TYPER (Matches Flutter sync_screen.dart)
  // -------------------------------------------------------------
  function typeFinacleField(el, text) {
    if (!el || text === undefined || text === null) return;
    if (el.readOnly) el.readOnly = false;
    try { el.focus(); } catch (_) {}
    el.value = text;
    const last = String(text).slice(-1);
    function key(t) {
      try {
        el.dispatchEvent(new KeyboardEvent(t, { bubbles: true, cancelable: true, key: last }));
      } catch (_) {
        const e = document.createEvent('Event');
        e.initEvent(t, true, true);
        el.dispatchEvent(e);
      }
    }
    key('keydown');
    key('keypress');
    ['input', 'change'].forEach((t) => el.dispatchEvent(new Event(t, { bubbles: true })));
    key('keyup');
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  function looksLikeCaptcha(s) {
    return /^[A-Za-z0-9]{4,8}$/.test((s || '').trim());
  }

  // -------------------------------------------------------------
  // CAPTCHA PRE-PROCESSING WITH WHITE BORDER PADDING (Flutter Parity!)
  // -------------------------------------------------------------
  function getCaptchaVariants(img) {
    try {
      const w = img.naturalWidth || img.width || 0;
      const h = img.naturalHeight || img.height || 0;
      if (!w || !h) return [];

      const scale = Math.max(3, Math.min(8, Math.round(180 / h)));
      const rawW = w * scale;
      const rawH = h * scale;
      const pad = 20; // 20px padding prevents Tesseract PSM 7 baseline clipping

      const c = document.createElement('canvas');
      c.width = rawW + pad * 2;
      c.height = rawH + pad * 2;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, pad, pad, rawW, rawH);

      const paddedRawUrl = c.toDataURL('image/png');
      const imgData = ctx.getImageData(0, 0, c.width, c.height);
      const d = imgData.data;

      const grays = new Float32Array(d.length / 4);
      let sum = 0;
      for (let i = 0, k = 0; i < d.length; i += 4, k++) {
        const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        grays[k] = g;
        sum += g;
      }
      const avg = sum / grays.length;

      const variants = [paddedRawUrl];

      // Multi-threshold binarization (0.82, 0.68, 0.95)
      const thresholds = [0.82, 0.68, 0.95];
      for (const tf of thresholds) {
        const th = avg * tf;
        const bImgData = ctx.createImageData(c.width, c.height);
        const bd = bImgData.data;
        for (let j = 0, k = 0; j < bd.length; j += 4, k++) {
          const v = grays[k] < th ? 0 : 255;
          bd[j] = bd[j + 1] = bd[j + 2] = v;
          bd[j + 3] = 255;
        }
        ctx.putImageData(bImgData, 0, 0);
        variants.push(c.toDataURL('image/png'));
      }

      return variants;
    } catch (e) {
      console.warn('[DOP Collect] Canvas extraction fallback:', e);
      try {
        const c2 = document.createElement('canvas');
        c2.width = img.naturalWidth || 120;
        c2.height = img.naturalHeight || 30;
        const ctx2 = c2.getContext('2d');
        ctx2.drawImage(img, 0, 0);
        return [c2.toDataURL('image/png')];
      } catch (_) {
        return [];
      }
    }
  }

  function getCaptchaSignature(img) {
    if (!img) return '';
    try {
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 16;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, 32, 16);
      const d = ctx.getImageData(0, 0, 32, 16).data;
      let h = 0;
      for (let i = 0; i < d.length; i += 4) {
        h = ((h << 5) - h + d[i]) | 0;
      }
      const srcKey = (img.getAttribute('src') || img.src || '').split('?')[0];
      return srcKey + '_' + String(h);
    } catch (_) {
      return (img.getAttribute('src') || img.src || '');
    }
  }

  // -------------------------------------------------------------
  // AUTOMATION ENGINE (Auto-Fill Login & Finacle Navigation)
  // -------------------------------------------------------------
  function initAutomation() {
    const screen = detectScreen();

    if (screen === 'SESSION_EXPIRED') {
      showFloatingBanner('🔄 Finacle session expired. Reloading clean login…');
      setTimeout(() => {
        window.location.href =
          'https://dopagent.indiapost.gov.in/corp/AuthenticationController?FORMSGROUP_ID__=AuthenticationFG&__START_TRAN_FLAG__=Y&__FG_BUTTONS__=LOAD&ACTION.LOAD=Y&AuthenticationFG.LOGIN_FLAG=3&BANK_ID=DOP&AGENT_FLAG=Y';
      }, 1200);
      return;
    }

    if (screen === 'CONFIRMATION') {
      captureReferenceAndNotify();
      return;
    }

    if (screen === 'LOGIN') {
      console.log('[DOP Collect] Detected Login Screen. Executing auto-fill...');
      isExpanded = true;
      attemptAutoLogin(false);
      setTimeout(() => attemptAutoLogin(false), 500);
      return;
    }

    // Auto-navigate through Finacle post-login screen graph
    startNavigationWatcher();
  }

  function attemptAutoLogin(forceSubmit = false) {
    const { userEl, passEl, captchaEl, captchaImg, loginBtn, isLogin } = getFinacleLoginElements();
    if (!isLogin) return;

    const agentIdToFill = savedCredentials.dopAgentId || 'DOP.MI8472350100005';

    // 1. Auto-type Agent ID unconditionally
    if (userEl && (!userEl.value || userEl.value.trim() !== agentIdToFill)) {
      typeFinacleField(userEl, agentIdToFill);
    }

    // 2. Auto-type Password if saved
    if (passEl && savedCredentials.dopPassword && (!passEl.value || passEl.value !== savedCredentials.dopPassword)) {
      typeFinacleField(passEl, savedCredentials.dopPassword);
    }

    // 3. Listen for manual password entry on portal to remember it forever
    if (passEl) {
      const onPassInput = () => {
        if (passEl.value.trim()) {
          savedCredentials.dopPassword = passEl.value.trim();
          chrome.storage.local.set({ dopPassword: passEl.value.trim() });
          renderAssistant();
          if (!isSolvingCaptcha && captchaImg && captchaEl && (!captchaEl.value || captchaEl.value.trim().length < 4)) {
            setTimeout(() => solveCaptchaAndSubmit(captchaImg, captchaEl, loginBtn), 300);
          }
        }
      };
      passEl.addEventListener('input', onPassInput);
      passEl.addEventListener('change', onPassInput);
    }

    // 4. Enable Login Button (Finacle sets disabled attribute by default)
    if (loginBtn) {
      loginBtn.disabled = false;
      loginBtn.removeAttribute('disabled');
    }

    // 5. Automatic Captcha OCR Solving (Mobile-App Parity!)
    if (
      captchaEl &&
      captchaImg &&
      savedCredentials.dopPassword &&
      !isSolvingCaptcha &&
      !hasAutoSubmittedLogin &&
      (!captchaEl.value || captchaEl.value.trim().length < 4)
    ) {
      // Delay slightly (400ms) on first visit so #TEXTIMAGE.onload captchaRefresh() finishes
      setTimeout(() => solveCaptchaAndSubmit(captchaImg, captchaEl, loginBtn), 400);
    }

    // 6. Highlight captcha input with high-visibility gold ring & handle 6-char / Enter
    if (captchaEl) {
      captchaEl.style.border = '2.5px solid #EDF751';
      captchaEl.style.boxShadow = '0 0 12px rgba(237, 247, 81, 0.5)';
      captchaEl.style.borderRadius = '6px';
      captchaEl.style.background = '#FFFEE5';

      captchaEl.addEventListener('input', () => {
        const val = captchaEl.value.trim();
        if (val.length === 6 && loginBtn && !hasAutoSubmittedLogin) {
          showFloatingBanner('⚡ Captcha entered! Logging into Finacle…');
          loginBtn.disabled = false;
          loginBtn.removeAttribute('disabled');
          setTimeout(() => loginBtn.click(), 150);
        }
      });

      captchaEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (loginBtn) {
            loginBtn.disabled = false;
            loginBtn.removeAttribute('disabled');
            showFloatingBanner('⚡ Logging into Finacle…');
            loginBtn.click();
          }
        }
      });
    }

    if (forceSubmit && loginBtn) {
      loginBtn.disabled = false;
      loginBtn.removeAttribute('disabled');
      loginBtn.click();
    }
  }

  // -------------------------------------------------------------
  // AUTOMATED CAPTCHA SOLVER & SUBMITTER
  // -------------------------------------------------------------
  async function solveCaptchaAndSubmit(captchaImg, captchaEl, loginBtn) {
    if (!captchaImg || isSolvingCaptcha || hasAutoSubmittedLogin) return;

    if (!captchaImg.complete || !(captchaImg.naturalWidth || captchaImg.width)) {
      captchaImg.addEventListener(
        'load',
        () => setTimeout(() => solveCaptchaAndSubmit(captchaImg, captchaEl, loginBtn), 300),
        { once: true }
      );
      return;
    }

    isSolvingCaptcha = true;
    showFloatingBanner('🧠 Reading Finacle Captcha with AI OCR…');

    try {
      const sigAtSolve = getCaptchaSignature(captchaImg);
      const variants = getCaptchaVariants(captchaImg);
      if (!variants || variants.length === 0) {
        isSolvingCaptcha = false;
        return;
      }

      let webBase = 'http://localhost:3838';
      try {
        const stored = await chrome.storage.local.get(['webDashboardUrl']);
        if (stored && stored.webDashboardUrl) {
          webBase = stored.webDashboardUrl.replace(/\/+$/, '');
        }
      } catch (_) {}

      const res = await fetch(`${webBase}/api/captcha`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image: variants[0],
          variants: variants,
        }),
      });

      const data = await res.json();
      if (data && data.ok && data.captcha) {
        const cleaned = data.captcha.replace(/[^A-Za-z0-9]/g, '').trim();
        if (looksLikeCaptcha(cleaned)) {
          // Verify that captcha image didn't refresh under us
          const sigNow = getCaptchaSignature(captchaImg);
          if (sigAtSolve && sigNow && sigNow !== sigAtSolve) {
            console.log('[DOP Collect] Captcha changed during OCR. Re-reading fresh image…');
            isSolvingCaptcha = false;
            setTimeout(() => solveCaptchaAndSubmit(captchaImg, captchaEl, loginBtn), 400);
            return;
          }

          console.log('[DOP Collect] OCR Solved Captcha:', cleaned);
          showFloatingBanner(`⚡ Captcha solved: "${cleaned}". Auto-logging in…`);
          typeFinacleField(captchaEl, cleaned);

          // Ensure Agent ID and Password are typed
          const { userEl, passEl } = getFinacleLoginElements();
          const agentIdToFill = savedCredentials.dopAgentId || 'DOP.MI8472350100005';
          if (userEl && (!userEl.value || userEl.value.trim() !== agentIdToFill)) {
            typeFinacleField(userEl, agentIdToFill);
          }
          if (passEl && savedCredentials.dopPassword && (!passEl.value || passEl.value !== savedCredentials.dopPassword)) {
            typeFinacleField(passEl, savedCredentials.dopPassword);
          }

          if (loginBtn) {
            hasAutoSubmittedLogin = true;
            loginBtn.disabled = false;
            loginBtn.removeAttribute('disabled');
            setTimeout(() => {
              showFloatingBanner('⚡ Submitting Finacle Login…');
              loginBtn.click();
            }, 300);
          }
          return;
        }
      }

      showFloatingBanner('⚠️ Captcha OCR unsure. Type 6 letters & press Enter');
    } catch (err) {
      console.warn('[DOP Collect] Captcha OCR API unreachable:', err);
      showFloatingBanner('⚠️ Verify captcha & press Enter to Log in');
    } finally {
      setTimeout(() => {
        isSolvingCaptcha = false;
      }, 4000);
    }
  }

  // -------------------------------------------------------------
  // CONTINUOUS FINACLE MENU NAVIGATOR & SUBMISSION (Post-Login)
  // -------------------------------------------------------------
  function startNavigationWatcher() {
    let accountsClicked = false;
    let enquireClicked = false;

    const interval = setInterval(() => {
      const screen = detectScreen();

      if (screen === 'CONFIRMATION') {
        captureReferenceAndNotify();
        clearInterval(interval);
        return;
      }

      // 1. Check if on RD Account Summary / Deposit Table
      if (screen === 'ACCOUNT_LIST') {
        if (currentLot && !hasAutoSelectedAccounts) {
          hasAutoSelectedAccounts = true;
          isExpanded = true;
          renderAssistant();
          showFloatingBanner(`⚡ Automatically selecting accounts for ${currentLot.name}…`);
          setTimeout(executeFinacleAutoFill, 800);
        }
        return;
      }

      // 2. Check if on Installment Entry Screen
      if (screen === 'INSTALLMENT_ENTRY') {
        if (currentLot && !hasAutoProcessedInstallments) {
          hasAutoProcessedInstallments = true;
          isExpanded = true;
          renderAssistant();
          showFloatingBanner('⚡ Keying installments & calculating rebates…');
          setTimeout(executeKeyInstallments, 800);
        }
        return;
      }

      // 3. Check if on Accounts Sub-menu (Enquire link visible)
      if (screen === 'ACCOUNTS_HOME' && !enquireClicked) {
        enquireClicked = true;
        const enquireLink =
          document.querySelector('a[name="HREF_Agent Enquire & Update Screen"]') ||
          document.querySelector('a[id="Agent Enquire & Update Screen"]') ||
          document.querySelector('a[href*="Agent Enquire & Update Screen"]') ||
          document.querySelector('a[name*="Enquire"], a[id*="Enquire"]');

        if (enquireLink) {
          showFloatingBanner('⚡ Opening Agent Enquire & Update Screen…');
          setTimeout(() => enquireLink.click(), 300);
        }
        return;
      }

      // 4. Check if on Dashboard (Accounts menu visible)
      if (screen === 'DASHBOARD' && !accountsClicked) {
        accountsClicked = true;
        const accountsMenu =
          document.getElementById('Accounts') ||
          document.querySelector('a[name="HREF_Accounts"]') ||
          document.querySelector('a[href*="Accounts"]');

        if (accountsMenu) {
          showFloatingBanner('⚡ Login successful! Opening Accounts…');
          setTimeout(() => accountsMenu.click(), 350);
        }
        return;
      }
    }, 350);

    setTimeout(() => clearInterval(interval), 60000);
  }

  // -------------------------------------------------------------
  // FINACLE 1-CLICK LIST PREPARATION (Step 1: Select & Save)
  // -------------------------------------------------------------
  function executeFinacleAutoFill() {
    if (!currentLot || !currentLot.accounts || currentLot.accounts.length === 0) {
      showNotification('No accounts in active lot.', 'info');
      return;
    }

    showFloatingBanner('⚡ Setting payment mode & selecting lot accounts…');

    // 1. Set Payment Mode Dropdown ('C' for Cash, 'Q' for DOP Cheque, 'N' for Non-DOP Cheque)
    const modeSelect =
      document.querySelector('select[name="CustomAgentRDAccountFG.PAYMENT_MODE_ALL"]') ||
      document.querySelector('select[name*="PAYMENT_MODE"]');

    if (modeSelect) {
      const modeCode = (currentLot.mode || 'CASH').toUpperCase().includes('CHEQUE') ? 'Q' : 'C';
      modeSelect.value = modeCode;
      modeSelect.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // 2. Match & Check Target Account Rows
    const lotMap = new Map();
    currentLot.accounts.forEach((a) => {
      const clean = (a.accountNo || '').replace(/\D/g, '');
      if (clean) lotMap.set(clean, a);
    });

    let matchedCount = 0;
    let matchedSum = 0;
    const allRows = document.querySelectorAll('table tr');

    allRows.forEach((row) => {
      const rowText = (row.textContent || '').replace(/\s+/g, ' ');

      lotMap.forEach((accInfo, accNum) => {
        if (rowText.includes(accNum)) {
          matchedCount++;
          matchedSum += Number(accInfo.amount) || 0;

          row.classList.add('dop-matched-portal-row');
          row.style.background = 'rgba(74, 222, 128, 0.2)';

          const cb = row.querySelector(
            'input[type="checkbox"], input[name*="SELECTED_INDEX"]'
          );
          if (cb && !cb.checked) {
            cb.checked = true;
            cb.dispatchEvent(new Event('change', { bubbles: true }));
            cb.dispatchEvent(new Event('click', { bubbles: true }));
          }
        }
      });
    });

    if (matchedCount > 0) {
      showNotification(
        `✓ Selected ${matchedCount} accounts (₹${matchedSum.toLocaleString('en-IN')}). Saving selection…`,
        'success'
      );

      // 3. Click Finacle Save Button to transition to Installment Screen
      const saveBtn =
        document.querySelector('input[name="Action.AgentRDActSummaryAllListing.SAVE"]') ||
        document.querySelector('input[name*="AgentRDActSummaryAllListing.SAVE"]') ||
        document.querySelector('input[name*="SAVE"]');

      if (saveBtn) {
        showFloatingBanner('⚡ Saving selected accounts on Finacle…');
        setTimeout(() => saveBtn.click(), 600);
      }
    } else {
      showNotification(
        `Please open "Agent Enquire & Update Screen" to view accounts table.`,
        'info'
      );
    }
  }

  // -------------------------------------------------------------
  // FINACLE INSTALLMENT & REBATE PROCESSOR (Step 2: Selected Accounts)
  // -------------------------------------------------------------
  async function executeKeyInstallments() {
    if (isProcessingInstallments) return;
    isProcessingInstallments = true;

    showFloatingBanner('⚡ Calculating rebates and preparing final payment…');

    const calcBtn =
      document.querySelector('input[name="Action.CALCULATE_REBATE"]') ||
      document.querySelector('input[name*="CALCULATE_REBATE"]');

    const addBtn =
      document.querySelector('input[name="Action.ADD_TO_LIST"]') ||
      document.querySelector('input[name*="ADD_TO_LIST"]');

    const payAllBtn =
      document.querySelector('input[name="Action.PAY_ALL_SAVED_INSTALLMENTS"]') ||
      document.querySelector('input[name*="PAY_ALL"]');

    if (calcBtn) {
      calcBtn.click();
      await new Promise((r) => setTimeout(r, 600));
    }
    if (addBtn) {
      addBtn.click();
      await new Promise((r) => setTimeout(r, 600));
    }
    if (payAllBtn) {
      showFloatingBanner('⚡ Submitting Payment to Finacle…');
      setTimeout(() => payAllBtn.click(), 600);
    }

    isProcessingInstallments = false;
  }

  // -------------------------------------------------------------
  // REFERENCE CAPTURE & REPORTING (Step 3: Post-Payment)
  // -------------------------------------------------------------
  function captureReferenceAndNotify() {
    const bodyText = document.body ? document.body.innerText || '' : '';
    const refMatch = bodyText.match(/\b(C|DC|NDC)\d{7,14}\b/);

    if (refMatch) {
      const ref = refMatch[0];
      console.log('[DOP Collect] Captured Payment Reference Number:', ref);
      showFloatingBanner(`🎉 Finacle Payment Successful! Reference: ${ref}`);

      chrome.runtime.sendMessage({
        action: 'LOT_PAYMENT_SUCCESS',
        payload: {
          referenceNumber: ref,
          lotUid: currentLot ? currentLot.name : '',
          timestamp: new Date().toISOString(),
        },
      });

      showNotification(`✓ Reference ${ref} captured and synced to DOP Collect!`, 'success');
    }
  }

  function showFloatingBanner(text) {
    let banner = document.getElementById('dop-floating-nav-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'dop-floating-nav-banner';
      banner.style.cssText = `
        position: fixed; top: 16px; left: 50%; transform: translateX(-50%);
        background: #0E1318; color: #EDF751; border: 1.5px solid #232E3D;
        padding: 10px 22px; border-radius: 9999px; z-index: 2147483647;
        font-family: -apple-system, sans-serif; font-size: 13px; font-weight: 800;
        box-shadow: 0 12px 35px rgba(0,0,0,0.6); display: flex; align-items: center; gap: 8px;
        transition: all 0.2s ease;
      `;
      document.body.appendChild(banner);
    }
    banner.innerHTML = `<span>⚡</span> <span>${text}</span>`;
  }

  // -------------------------------------------------------------
  // ASSISTANT DOCK UI
  // -------------------------------------------------------------
  function getOrCreateRoot() {
    let root = document.getElementById('dop-assistant-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'dop-assistant-root';
      document.body.appendChild(root);
    }
    return root;
  }

  function renderAssistant() {
    const root = getOrCreateRoot();
    root.innerHTML = '';

    const screen = detectScreen();
    const isLogin = screen === 'LOGIN';
    const isInstallment = screen === 'INSTALLMENT_ENTRY';

    const totalAmount = currentLot
      ? Number(currentLot.totalAmount) ||
        currentLot.accounts.reduce((sum, a) => sum + (Number(a.amount) || 0), 0)
      : 0;

    const count = currentLot ? (currentLot.accounts || []).length : 0;

    if (!isExpanded) {
      // Minimized Pill
      const pill = document.createElement('div');
      pill.className = 'dop-launcher-pill';

      pill.innerHTML = `
        <div class="dop-badge-dot"></div>
        <img src="${LOGO_URL}" style="width: 22px; height: 22px; object-fit: contain;" alt="DOP" />
        <div class="dop-launcher-title">DOP Assistant</div>
        <div class="dop-launcher-sub">${isLogin ? '⚡ Auto-Login' : `₹${totalAmount.toLocaleString('en-IN')} Ready`}</div>
      `;

      pill.onclick = () => {
        isExpanded = true;
        renderAssistant();
      };

      root.appendChild(pill);
    } else {
      // Expanded Card
      const card = document.createElement('div');
      card.className = 'dop-card-modal';

      card.innerHTML = `
        <div class="dop-header">
          <div class="dop-brand-wrap">
            <img src="${LOGO_URL}" class="dop-brand-logo" alt="Logo" />
            <div class="dop-brand-text">
              <h4>DOP Collect Assistant</h4>
              <span>Finacle Auto-Login & Companion</span>
            </div>
          </div>
          <button class="dop-close-btn" id="dop-minimize-btn" title="Minimize">✕</button>
        </div>

        <div class="dop-body">
          <div id="dop-alert-container"></div>

          ${
            isLogin
              ? `
            <!-- Login Auto-Fill Helper -->
            <div class="dop-lot-box">
              <div class="dop-lot-box-top">
                <span class="dop-lot-badge">100% Auto-Login</span>
                <span style="font-size: 11px; color: #4ADE80; font-weight: 700;">● Active</span>
              </div>
              <div style="font-size: 12px; color: #94A3B8; margin-bottom: 12px; line-height: 1.4;">
                Credentials & Captcha are solved and submitted automatically.
              </div>

              <div style="background: #0B0E12; border: 1px solid #1E2733; border-radius: 10px; padding: 12px; margin-bottom: 12px; font-size: 12px;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                  <span style="color: #64748B;">Agent ID:</span>
                  <strong style="color: #FFFFFF; font-family: monospace;">${savedCredentials.dopAgentId || 'DOP.MI8472350100005'}</strong>
                </div>

                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <span style="color: #64748B;">Password:</span>
                  <strong style="color: #FFFFFF;">${savedCredentials.dopPassword ? '••••••••' : '<span style="color:#F87171">Not Saved</span>'}</strong>
                </div>
              </div>

              ${
                !savedCredentials.dopPassword
                  ? `
                <div style="background: #141A22; border: 1px dashed #EDF751; border-radius: 10px; padding: 12px; margin-bottom: 12px;">
                  <div style="font-size: 11px; font-weight: 700; color: #EDF751; margin-bottom: 6px;">
                    🔐 Enter Password Once (Saved Locally on Device)
                  </div>
                  <div style="display: flex; gap: 6px;">
                    <input type="password" id="dop-drawer-password" placeholder="Enter portal password" style="flex: 1; background: #0E1318; border: 1px solid #232D38; border-radius: 6px; padding: 6px 10px; color: #fff; font-size: 12px;" />
                    <button id="dop-drawer-save-pwd" style="background: #EDF751; color: #0E1318; font-weight: 800; border: none; border-radius: 6px; padding: 6px 12px; font-size: 11.5px; cursor: pointer;">Save & Log In</button>
                  </div>
                </div>
              `
                  : ''
              }

              <button class="dop-btn-primary" id="dop-login-submit-btn">
                <span>⚡</span> Auto-Solve Captcha & Log In
              </button>
            </div>
          `
              : isInstallment
              ? `
            <!-- Installment Screen Card -->
            <div class="dop-lot-box">
              <div class="dop-lot-box-top">
                <span class="dop-lot-badge">Selected Accounts Screen</span>
                <span class="dop-lot-amt">₹${totalAmount.toLocaleString('en-IN')}</span>
              </div>
              <div style="font-size: 12px; color: #94A3B8; margin-bottom: 12px;">
                Your lot accounts are saved. You can now calculate rebates or tap Pay All.
              </div>
              <button class="dop-btn-primary" id="dop-payall-btn">
                <span>⚡</span> Tap "Pay All Saved Installments" on Portal
              </button>
            </div>
          `
              : `
            <!-- Active Schedule Lot Section -->
            <div class="dop-lot-box">
              <div class="dop-lot-box-top">
                <span class="dop-lot-badge">${currentLot ? currentLot.name : 'Schedule Lot'}</span>
                <span class="dop-lot-amt">₹${totalAmount.toLocaleString('en-IN')}</span>
              </div>
              
              <div style="font-size: 11.5px; color: #94A3B8; margin-bottom: 8px; display: flex; justify-content: space-between;">
                <span>${count} accounts queued</span>
                <span style="color: #EDF751; font-weight: 700;">Mode: ${currentLot ? currentLot.mode : 'CASH'}</span>
              </div>

              <div class="dop-lot-accounts-list">
                ${(currentLot ? currentLot.accounts : [])
                  .map(
                    (a) => `
                  <div class="dop-acc-item" data-acc="${a.accountNo}">
                    <div>
                      <div class="dop-acc-name">${a.name || 'Account'}</div>
                      <div class="dop-acc-num">${a.accountNo}</div>
                    </div>
                    <div style="text-align: right;">
                      <div class="dop-acc-val">₹${(Number(a.amount) || 0).toLocaleString('en-IN')}</div>
                      <div style="font-size: 10px; color: #64748B;">${a.installments || 1} mo</div>
                    </div>
                  </div>
                `
                  )
                  .join('')}
              </div>

              <button class="dop-btn-primary" id="dop-autofill-btn">
                <span>⚡</span> 1-Click Auto-Select & Save Lot
              </button>
            </div>

            <!-- Cloud Sync Section -->
            <button class="dop-btn-secondary" id="dop-sync-btn">
              <span>🔄</span> 1-Click Fast Print-Preview Sync to Cloud
            </button>

            <!-- SPM Counter Cash Slip Split -->
            <div style="background: #11161D; border: 1px solid #1E2733; border-radius: 12px; padding: 12px;">
              <div style="font-size: 11px; font-weight: 700; color: #94A3B8; text-transform: uppercase; margin-bottom: 6px;">
                Counter Cash Slip Split
              </div>
              <div style="font-size: 12px; color: #E2E8F0; font-family: monospace;">
                ₹500 × ${Math.floor(totalAmount / 500)} = ₹${(Math.floor(totalAmount / 500) * 500).toLocaleString('en-IN')}
                ${totalAmount % 500 > 0 ? ` + ₹${totalAmount % 500}` : ''}
              </div>
            </div>
          `
          }
        </div>
      `;

      root.appendChild(card);

      // Event bindings
      document.getElementById('dop-minimize-btn').onclick = () => {
        isExpanded = false;
        renderAssistant();
      };

      const loginSubmitBtn = document.getElementById('dop-login-submit-btn');
      if (loginSubmitBtn) {
        loginSubmitBtn.onclick = () => {
          const { captchaImg, captchaEl, loginBtn } = getFinacleLoginElements();
          if (captchaImg && captchaEl && loginBtn) {
            solveCaptchaAndSubmit(captchaImg, captchaEl, loginBtn);
          } else {
            attemptAutoLogin(true);
          }
        };
      }

      const saveDrawerPwdBtn = document.getElementById('dop-drawer-save-pwd');
      if (saveDrawerPwdBtn) {
        saveDrawerPwdBtn.onclick = () => {
          const pwd = (document.getElementById('dop-drawer-password').value || '').trim();
          if (pwd) {
            savedCredentials.dopPassword = pwd;
            chrome.storage.local.set({ dopPassword: pwd }, () => {
              showNotification('Password saved on device!', 'success');
              attemptAutoLogin(false);
              renderAssistant();
              const { captchaImg, captchaEl, loginBtn } = getFinacleLoginElements();
              if (captchaImg && captchaEl && loginBtn) {
                solveCaptchaAndSubmit(captchaImg, captchaEl, loginBtn);
              }
            });
          }
        };
      }

      const autoFillBtn = document.getElementById('dop-autofill-btn');
      if (autoFillBtn) {
        autoFillBtn.onclick = () => {
          executeFinacleAutoFill();
        };
      }

      const payAllBtn = document.getElementById('dop-payall-btn');
      if (payAllBtn) {
        payAllBtn.onclick = () => {
          const btn =
            document.querySelector('input[name="Action.PAY_ALL_SAVED_INSTALLMENTS"]') ||
            document.querySelector('input[name*="PAY_ALL"]');
          if (btn) {
            btn.click();
          } else {
            showNotification('Click "Pay All Saved Installments" on the portal form.', 'info');
          }
        };
      }

      const syncBtn = document.getElementById('dop-sync-btn');
      if (syncBtn) {
        syncBtn.onclick = () => {
          executePortalScrapeAndSync();
        };
      }
    }
  }

  function showNotification(text, type = 'info') {
    const alertBox = document.getElementById('dop-alert-container');
    if (!alertBox) return;
    alertBox.innerHTML = `
      <div class="dop-status-banner ${type}">
        <span>${type === 'success' ? '✓' : 'ℹ'}</span>
        <span>${text}</span>
      </div>
    `;
    setTimeout(() => {
      if (alertBox) alertBox.innerHTML = '';
    }, 4500);
  }

  // -------------------------------------------------------------
  // 1-CLICK PORTAL SCRAPE & SYNC (Fast Print-Preview Match)
  // -------------------------------------------------------------
  function executePortalScrapeAndSync() {
    showNotification('Scraping ledger data from portal…', 'info');

    const printLink =
      document.querySelector('#HREF_printPreview') ||
      document.querySelector('a[name="HREFprintPreview"]');

    if (printLink && printLink.getAttribute('href') && !window.location.href.includes('printPreview')) {
      showFloatingBanner('⚡ Opening Finacle unpaginated Print Preview for instant full sync…');
      window.location.href = printLink.getAttribute('href');
      return;
    }

    const scrapedAccounts = [];
    const rows = document.querySelectorAll('table tr');

    rows.forEach((r) => {
      const text = r.textContent || '';
      const match = text.match(/\b(020\d{7,10}|\d{10,12})\b/);
      if (match) {
        const accNo = match[0];
        const cols = Array.from(r.querySelectorAll('td')).map((td) =>
          (td.textContent || '').trim()
        );
        if (cols.length >= 3) {
          scrapedAccounts.push({
            accountNo: accNo,
            rawCols: cols,
            scrapedAt: new Date().toISOString(),
          });
        }
      }
    });

    if (scrapedAccounts.length > 0) {
      chrome.runtime.sendMessage(
        {
          action: 'SYNC_COMPLETE_FROM_PORTAL',
          payload: {
            accounts: scrapedAccounts,
            agentId: savedCredentials.dopAgentId || 'DOP.MI8472350100005',
          },
        },
        () => {
          showNotification(
            `✓ Synced ${scrapedAccounts.length} accounts to DOP Collect Cloud!`,
            'success'
          );
        }
      );
    } else {
      showNotification('No account rows detected on this page.', 'info');
    }
  }
})();
