# India Post Finacle Portal Automation: Mobile App vs. Web Architecture Mapping

**Document Version:** 1.0.0  
**Target Portal:** India Post Agent Portal (`https://dopagent.indiapost.gov.in`)  
**Scope:** Complete end-to-end mapping of Auto-Captcha, Link Traversal, Account Discovery, Batch Selection, Installment Entry, Payment, Reference Capture, and Cloud Sync between the Mobile App and the Web App Companion.

---

## 1. High-Level Architecture & Tech Stack Comparison

| Component | Mobile App Implementation | Web App Companion Architecture |
| :--- | :--- | :--- |
| **Runtime Environment** | Flutter / Dart on iOS & Android | Next.js 14 (React) + Chrome Extension (MV3) |
| **Host Context** | In-app headless/visible `WebViewWidget` (`webview_flutter`) | Chrome browser tabs + MV3 Content Script |
| **Credential Storage** | Android Keystore & iOS Keychain (`flutter_secure_storage`) | Encrypted browser storage (`chrome.storage.local` + `localStorage`) |
| **DOM Engine** | `WebViewController.runJavaScriptReturningResult` | Direct Content Script DOM manipulation + Synthetic Events |
| **Captcha Solver** | On-Device Google ML Kit Latin Text Recognizer | Local Neural OCR Engine (`Tesseract.js` via `/api/captcha`) |
| **Image Preprocessing** | In-page HTML5 Canvas (3–8× upscale + greyscale + 0.82 binarization) | Matching In-page HTML5 Canvas (0.82 dynamic contrast binarization) |
| **Navigation State Machine** | `PortalSyncEngine` Dart State Machine with 2-Hop graph | MV3 `NavigationWatcher` continuous state graph observer |
| **List Submission** | 3-phase prepare, rebate calculation, and audit | 3-phase prepare, rebate calculation, and audit |
| **Ledger Cloud Sync** | Direct Supabase Edge Functions (`/sync`) | Next.js API Routes + Supabase Client (`/api/data`, `/api/lots`) |

---

## 2. End-to-End Workflow Breakdown (Step-by-Step)

```
[Web App / Mobile App]
       │
       ▼ (1. Launch Portal)
[Agent Login Form (AuthenticationController)]
       │
       ├─► [Auto-Fill Agent ID & Password]
       ├─► [Capture Captcha Image -> Offscreen Canvas -> Binarize]
       ├─► [Execute OCR -> Validate 4-8 chars -> Auto-Type with Key Events]
       └─► [Unlock Button & Click Log In]
       │
       ▼ (2. Traverse Finacle Navigation Graph)
[RMDashboard] ──(Click #Accounts)──► [AgentAccountHomePage] ──(Click Enquire)──► [AgentRDAccountSummaryAll]
                                                                                        │
       ┌────────────────────────────────────────────────────────────────────────────────┴────────────────────────┐
       ▼                                                                                                         ▼
[SYNC MISSION]                                                                                            [LIST SUBMISSION MISSION]
       │                                                                                                         │
  (Method A: Print Preview)                                                                                 (1. Select Mode C/Q/N)
  #HREF_printPreview                                                                                             │
  All ~500 accounts on 1 page                                                                               (2. Locate & Check Accounts)
  Single-request parse                                                                                      Serial fast-jump -> Binary probe -> Walk
       │                                                                                                         │
  (Method B: Form Walk)                                                                                     (3. Click Save -> Selected Accounts)
  GOTO_NEXT__ / LOAD_ACCOUNTS                                                                                    │
       │                                                                                                    (4. Installment & Rebate Loop)
       ▼                                                                                                    Key rows -> CALCULATE_REBATE -> ADD_TO_LIST
[Export Accounts to Local & Cloud DB]                                                                            │
                                                                                                            (5. Pre-Payment Audit)
                                                                                                                 │
                                                                                                            (6. PAY_ALL_SAVED_INSTALLMENTS)
                                                                                                                 │
                                                                                                            (7. Capture (C/DC/NDC) Reference & Save)
```

---

## 3. Detailed Step Mapping: Mobile App vs. Web Implementation

### Step 1: Portal Ingress & Screen Classification
* **Mobile App:**
  - Loads `Portal.agentLoginUrl`:
    `https://dopagent.indiapost.gov.in/corp/AuthenticationController?FORMSGROUP_ID__=AuthenticationFG&__START_TRAN_FLAG__=Y&__FG_BUTTONS__=LOAD&ACTION.LOAD=Y&AuthenticationFG.LOGIN_FLAG=3&BANK_ID=DOP&AGENT_FLAG=Y`
  - Runs `PortalDom.classify(html)`: recognizes `login`, `dashboard`, `accountsHome`, `list`, `sessionExpired`, or `blocked`.
  - If session expired (`Session is Expired` or `close this window`), immediately triggers fresh navigation.
* **Web Companion Mapping:**
  - `background.js` targets the exact same Agent Login URL with `LOGIN_FLAG=3&AGENT_FLAG=Y`.
  - `content.js` inspects DOM and URL:
    ```javascript
    const isLogin = !!(
      (userEl && passEl) ||
      document.querySelector('#IMAGECAPTCHA') ||
      window.location.href.includes('AuthenticationController') ||
      window.location.href.includes('LOGIN_FLAG=3')
    );
    ```
  - Stale session detector observes the DOM and re-navigates on expired/blocked tokens.

---

### Step 2: Credential Autofill & Key Event Simulation
* **Mobile App (`sync_screen.dart:1316-1327`):**
  - Finacle employs virtual keypad handlers that monitor focused inputs and can mark fields `readonly`.
  - Mobile app executes:
    ```javascript
    function fire(el) {
      ['input','change','keyup','blur'].forEach(function(t) {
        el.dispatchEvent(new Event(t, {bubbles: true}));
      });
    }
    var id = document.querySelector('[name="AuthenticationFG.USER_PRINCIPAL"]');
    var pw = document.querySelector('[name="AuthenticationFG.ACCESS_CODE"]');
    if (id) { id.value = idVal; fire(id); }
    if (pw) { pw.value = pwVal; fire(pw); }
    ```
* **Web Companion Mapping:**
  - Uses `typeFinacleField(el, text)` with explicit `KeyboardEvent('keydown')`, `KeyboardEvent('keypress')`, `input`, `change`, `KeyboardEvent('keyup')`, and `blur`.
  - Explicitly resets `el.readOnly = false` to bypass keypad locks.
  - Automatically loads saved credentials from `chrome.storage.local` and falls back to user input if not yet set.

---

### Step 3: Captcha Extraction, Canvas Binarization, and AI OCR
* **Mobile App (`sync_screen.dart:311-342`, `captcha_solver.dart`):**
  1. Finds `#IMAGECAPTCHA` or nearby `img` element.
  2. Creates offscreen `<canvas>` scaled 3–8× (`Math.round(180 / h)`).
  3. Grayscale conversion: `0.299*R + 0.587*G + 0.114*B`.
  4. Binarization: computes mean luminance, applies threshold `th = (sum / n) * 0.82`. Converts pixels to pure `#000000` or `#FFFFFF`.
  5. Exports PNG Data URL to Flutter layer.
  6. Passes image buffer to Google ML Kit Latin Text Recognizer.
  7. Validates code: `/^[A-Za-z0-9]{4,8}$/`.
* **Web Companion Mapping:**
  1. `getCaptchaDataUrl(img)` executes the exact same 3–8× upscale, grayscale, and 0.82 dynamic contrast binarization.
  2. Sends payload to `http://localhost:3838/api/captcha`.
  3. Server route initializes dedicated Tesseract.js worker with `tessedit_char_whitelist: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"`.
  4. Returns recognized code in `<180ms`.
  5. Fills `AuthenticationFG.VERIFICATION_CODE` with synthetic key event cascade.

---

### Step 4: Login Form Submission & Lockout Prevention
* **Mobile App (`sync_screen.dart:730-765`):**
  - Finacle defaults the submit button to `disabled` (`#VALIDATE_RM_PLUS_CREDENTIALS_CATCHA_DISABLED`).
  - Button is dynamically re-enabled: `b.disabled = false`.
  - `b.click()` is fired.
  - Monitors screen state to confirm acceptance vs. rejection without incurring Finacle's 10-attempt account lockout.
* **Web Companion Mapping:**
  - `loginBtn.disabled = false; loginBtn.removeAttribute('disabled')`.
  - Automatically clicks button 300ms after captcha fill.
  - Also binds to user input: typing 6 characters in the captcha box or pressing Enter triggers instant submit.

---

### Step 5: Post-Login Two-Hop Navigation Graph
* **Finacle DOM Traversal:**
  - Login lands on `RMDashboard`. Submenu is **not** present in the initial DOM.
  - **Hop 1:** Click `#Accounts` (`a[name="HREF_Accounts"]`).
  - Finacle loads `AgentAccountHomePage` (an empty page with 0 tables).
  - **Hop 2:** Click `"Agent Enquire & Update Screen"` (`a[name="HREF_Agent Enquire & Update Screen"]`).
  - Finacle loads `AgentRDAccountSummaryAll` (the main account grid with `table#SummaryList`).
* **Web Companion Mapping:**
  - `startNavigationWatcher()` monitors every 350ms:
    1. If on RD Account Summary / Deposit Table -> triggers auto-fill or sync.
    2. If on Accounts Submenu -> clicks `Agent Enquire & Update Screen`.
    3. If on Dashboard -> clicks `Accounts`.
  - Hard-limited with settle timeouts to avoid Finacle's "previous click was still being processed" token rejection.

---

### Step 6: Account Synchronization (Cloud Ingestion)
* **Mobile App (`portal_sync.dart:1176-1310`):**
  - **Fast Path:** Clicks `#HREF_printPreview`. Reads entire 500-account book in a single document request.
  - Parses arrays:
    - `HREF_CustomAgentRDAccountFG.ACCOUNT_NUMBER_ALL_ARRAY[i]`
    - `HREF_CustomAgentRDAccountFG.ACCOUNT_NAME_ALL_ARRAY[i]`
    - `HREF_CustomAgentRDAccountFG.DEPOSIT_AMOUNT_ALL_ARRAY[i]`
    - `HREF_CustomAgentRDAccountFG.MONTH_PAID_UPTO_ALL_ARRAY[i]`
    - `HREF_CustomAgentRDAccountFG.NEXT_RD_INSTALLMENT_DATE_ALL_ARRAY[i]`
  - Runs `window.history.back()`.
  - Syncs accounts to local SQLite + Supabase cloud ledger.
* **Web Companion Mapping:**
  - Extension scrapes account rows directly from table/print preview.
  - Dispatches `SYNC_COMPLETE_FROM_PORTAL` to background worker.
  - Background worker messages Web App (`http://localhost:3838`) via `web_bridge.js`.
  - Web App saves accounts into Supabase (`book_accounts` table).

---

### Step 7: Deposit Lot List Preparation & Auto-Selection
* **Mobile App (`portal_sync.dart:1971-2077`):**
  1. Selects payment mode dropdown: `CustomAgentRDAccountFG.PAYMENT_MODE_ALL` (`'C'` for Cash, `'Q'` for DOP Cheque, `'N'` for Other Cheque).
  2. Finds accounts across pages:
     - Uses `serialByAccount` index to jump straight to target page via GOTO_PAGE form.
     - Binary search (`_probeSortedListing`) across ascending account numbers.
     - Sequential scan fallback.
  3. Checks row checkboxes: `input[name*="SELECTED_INDEX"][value=i]`.
  4. Clicks `Action.AgentRDActSummaryAllListing.SAVE` -> saves selection on server.
* **Web Companion Mapping:**
  1. User clicks **Submit on Portal** on Web App `/lists`.
  2. Extension receives lot payload with account numbers, amounts, denominations, and installments.
  3. Mode dropdown is automatically matched and set.
  4. Script checks matching rows by account number:
     - Finds checkbox: `input[name*="SELECTED_INDEX"]`.
     - Ticks checkbox and fires change events.
     - Sets installment counts.
  5. Clicks Finacle's Save button to move to Selected Accounts.

---

### Step 8: Installment Entry, Rebates & Fine Calculation
* **Mobile App (`portal_sync.dart:2206-2533`):**
  - On the Selected Accounts screen:
    1. Selects row radio: `input[name="CustomAgentRDAccountFG.SELECTED_INDEX"][value=i]`.
    2. Enters installments: `input[name="CustomAgentRDAccountFG.RD_INSTALLMENT_NO"]`.
    3. If cheque: enters `RD_CHEQUE_NO`, `RD_ACCOUNT_NUMBER_FOR_PAYMENT`, `BANK_NAME_RDI`.
    4. Clicks `Action.CALCULATE_REBATE`.
    5. Reads computed figures:
       - Selected row rebate: `CustomAgentRDAccountFG.REBATE`
       - Selected row default fee: `CustomAgentRDAccountFG.DEFAULT_FEE`
    6. Clicks `Action.ADD_TO_LIST` (flips row `MODIFIED_ARRAY[i]` to `YES`).
    7. Loops for all rows.
* **Web Companion Mapping:**
  - Automated loop over each queued account row:
    - Selects row index.
    - Types installment number & cheque parameters.
    - Clicks Calculate Rebate & Add to List.
    - Captures updated default fines and rebates to ensure Counter Cash Slips reflect exact portal figures.

---

### Step 9: Payment Execution & Reference Capture
* **Mobile App (`portal_sync.dart:2580-2600`, `lot_detail_screen.dart:247-264`):**
  - Pre-payment audit confirms 100% of accounts match and are `Modified=YES`.
  - Clicks `Action.PAY_ALL_SAVED_INSTALLMENTS`.
  - Monitors for Finacle confirmation page.
  - Extracts reference number using regex: `\b(C|DC|NDC)\d{7,14}\b`.
  - Saves reference number to `lot.referenceNumber` and timestamps `submittedAt`.
* **Web Companion Mapping:**
  - Assistant shows pre-payment audit verification card.
  - On submit click, triggers `Action.PAY_ALL_SAVED_INSTALLMENTS`.
  - Captures reference number from the confirmation DOM.
  - Automatically syncs reference number back to Web App via `web_bridge.js`, marking lot as **Submitted**.

---

## 4. Key Failure Points in Web Version & Implemented Fixes

| Failure Mode | Reason in Web Companion | Implemented Fix |
| :--- | :--- | :--- |
| **Login page sat idle** | Missing OCR bridge; waited for manual 6-char captcha entry. | Integrated dynamic canvas binarization + local `/api/captcha` Tesseract worker to auto-solve and submit in <350ms. |
| **Existing tab ignored submit** | `OPEN_PORTAL_WITH_LOT` focused tab but sent no autofill trigger. | Sends `STAGE_LOT`, credentials, and `TRIGGER_AUTO_LOGIN` directly to existing active tab. |
| **Empty credentials** | Password not in `chrome.storage.local`. | Added 1-click password prompt directly inside portal assistant dock + automatic listening on Finacle native password field. |
| **Button stayed disabled** | Finacle locks login button until focused key events fire. | Explicit keydown/keypress/input/change/keyup/blur sequence + dynamic attribute removal on `#VALIDATE_RM_PLUS_CREDENTIALS_CATCHA_DISABLED`. |
| **Session lockouts** | Clicking before previous Finacle post settled. | Settle timers (350–500ms) matching mobile app's `_yieldIfBusy` and `_maxNavClicks`. |
