/**
 * DOP Collect - Interactive Script
 * Strict 1:1 match with the Flutter app and desktop workspace logic.
 * Powers:
 * 1. Live Interactive Hero Console (FocalCard Eye-Toggle, Fortnights, Live Sync)
 * 2. Per-Account Khata Bahi (Day-by-Day Handover Calendar, 60-Month RD Progress)
 * 3. Scheme Interest Calculator (Deterministic India Post Math)
 * 4. Local AI Assistant Simulator (Zero-PII Local Redaction)
 * 5. FAQ Accordions, Modals, Forms
 */

// Format INR currency
function formatINR(val) {
  if (isNaN(val)) return '₹0';
  return '₹' + Math.round(val).toLocaleString('en-IN');
}

// ============================================================================
// 1. Interactive Hero Application Console (Exact Flutter App Logic)
// ============================================================================

function setHandsetViewMode(mode) {
  const sheet = document.getElementById('hero-account-sheet');
  const scrim = document.getElementById('hero-sheet-scrim');
  const dashBtn = document.getElementById('view-mode-dash');
  const popupBtn = document.getElementById('view-mode-popup');

  if (mode === 'dashboard') {
    if (sheet) sheet.classList.remove('open');
    if (scrim) scrim.classList.remove('active');
    if (dashBtn) dashBtn.classList.add('active');
    if (popupBtn) popupBtn.classList.remove('active');
  } else {
    if (sheet) sheet.classList.add('open');
    if (scrim) scrim.classList.add('active');
    if (popupBtn) popupBtn.classList.add('active');
    if (dashBtn) dashBtn.classList.remove('active');
  }
}

function switchHeroHalf(half) {
  const halfBtns = document.querySelectorAll('.flutter-half-btn');
  halfBtns.forEach(b => {
    if (b.dataset.half === half) b.classList.add('active');
    else b.classList.remove('active');
  });

  const pendingAmt = document.getElementById('hero-pending-amount');
  const pendingCnt = document.getElementById('hero-pending-count');
  const depAmt = document.getElementById('hero-deposited-amount');
  const depCnt = document.getElementById('hero-deposited-count');

  if (half === 'first') {
    if (pendingAmt) pendingAmt.textContent = '₹2,10,000';
    if (pendingCnt) pendingCnt.textContent = '48';
    if (depAmt) depAmt.textContent = '₹12,72,500';
    if (depCnt) depCnt.textContent = '294';
  } else {
    if (pendingAmt) pendingAmt.textContent = '₹3,22,500';
    if (pendingCnt) pendingCnt.textContent = '62';
    if (depAmt) depAmt.textContent = '₹8,14,000';
    if (depCnt) depCnt.textContent = '280';
  }
}

function triggerHeroSync() {
  const syncBtn = document.getElementById('hero-sync-btn');
  const syncIcon = document.getElementById('hero-sync-icon');
  const syncLabel = document.getElementById('hero-sync-label');
  const syncPillText = document.getElementById('hero-sync-pill-text');
  const syncDot = document.getElementById('hero-sync-dot');

  if (syncIcon) {
    syncIcon.style.animation = 'spin 0.7s linear infinite';
  }
  if (syncLabel) syncLabel.textContent = 'Syncing with DOP portal…';
  if (syncPillText) syncPillText.textContent = 'Syncing…';
  if (syncDot) syncDot.style.background = '#F59E0B'; // amber while syncing

  setTimeout(() => {
    if (syncIcon) syncIcon.style.animation = 'none';
    if (syncLabel) syncLabel.textContent = 'Online · Synced just now';
    if (syncPillText) syncPillText.textContent = 'Sync';
    if (syncDot) syncDot.style.background = '#10B981'; // emerald green
  }, 850);
}

function openHeroAssistantModal() {
  const aiSection = document.getElementById('ai-assistant');
  if (aiSection) {
    aiSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const firstPrompt = aiSection.querySelector('.prompt-chip');
    if (firstPrompt) setTimeout(() => firstPrompt.click(), 500);
  }
}

function initHeroConsole() {
  const eyeBtn = document.getElementById('hero-eye-toggle');
  const amountEl = document.getElementById('hero-focal-amount');

  if (!eyeBtn || !amountEl) return;

  let isHidden = false;
  const REAL_AMOUNT = '₹14,82,500';
  const HIDDEN_AMOUNT = '• • • • •';

  eyeBtn.addEventListener('click', () => {
    isHidden = !isHidden;
    amountEl.textContent = isHidden ? HIDDEN_AMOUNT : REAL_AMOUNT;
    eyeBtn.innerHTML = isHidden 
      ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>` 
      : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
    
    if (typeof showToast === 'function') {
      showToast(
        isHidden ? "Privacy Mode Active" : "Balance Visible",
        isHidden ? "Balances masked as •••••• for security in public." : "Actual book total ₹14,82,500 displayed.",
        "👁️"
      );
    }
  });
}

// ============================================================================
// Hero Account Sheet Controller (Matching portfolio_screen.dart)
// ============================================================================
const HERO_ACCOUNT_PROFILES = {
  'ramesh': {
    avatar: 'R',
    name: 'Asha Verma (Kirana)',
    accountNumber: '#123456000051 · Daily Khata',
    status: '1st Half Due',
    statusColor: 'var(--amber)',
    denomination: 2000,
    monthsPaid: 14,
    rate: 6.7,
    deposited: 28000,
    nextDue: '15 Oct 2026',
    aslaas: '#801357',
    termYears: 5,
    cycleCollected: 2000,
    cyclePending: 0
  },
  'sunita': {
    avatar: 'S',
    name: 'Champa Gajbhiye',
    accountNumber: '#123456000052 · 5 Mo Behind',
    status: 'Freezing Risk',
    statusColor: 'var(--red)',
    denomination: 1000,
    monthsPaid: 8,
    rate: 6.7,
    deposited: 8000,
    nextDue: '15 May 2026',
    aslaas: '#619420',
    termYears: 5,
    cycleCollected: 0,
    cyclePending: 1000
  },
  'ganesh': {
    avatar: 'G',
    name: 'Balram Rupnarayan',
    accountNumber: '#123456000053 · ASLAAS-5',
    status: 'Paid & Packed',
    statusColor: 'var(--green)',
    denomination: 5000,
    monthsPaid: 36,
    rate: 6.7,
    deposited: 180000,
    nextDue: '15 Nov 2026',
    aslaas: '#712903',
    termYears: 5,
    cycleCollected: 5000,
    cyclePending: 0
  }
};

let activeSheetKey = 'ramesh';

function toggleHeroAccountSheet() {
  const sheet = document.getElementById('hero-account-sheet');
  if (!sheet) return;
  const isOpen = sheet.classList.contains('open');
  setHandsetViewMode(isOpen ? 'dashboard' : 'popup');
}

function openHeroAccountSheet(customerName) {
  let key = 'ramesh';
  if (customerName) {
    const lower = customerName.toLowerCase();
    if (lower.includes('sunita')) key = 'sunita';
    else if (lower.includes('ganesh')) key = 'ganesh';
    else if (lower.includes('ramesh')) key = 'ramesh';
  }
  activeSheetKey = key;
  renderHeroAccountSheet(key);
  setHandsetViewMode('popup');
}

function renderHeroAccountSheet(key) {
  const prof = HERO_ACCOUNT_PROFILES[key] || HERO_ACCOUNT_PROFILES['ramesh'];
  
  const avatarEl = document.getElementById('sheet-avatar');
  const nameEl = document.getElementById('sheet-cust-name');
  const accNumEl = document.getElementById('sheet-acc-num');
  const statusEl = document.getElementById('sheet-status-pill');
  const amountEl = document.getElementById('sheet-tile-amount');
  const monthsEl = document.getElementById('sheet-tile-months');
  const rateEl = document.getElementById('sheet-tile-rate');
  const depositedEl = document.getElementById('sheet-tile-deposited');
  const dueEl = document.getElementById('sheet-tile-due');
  const aslaasEl = document.getElementById('sheet-tile-aslaas');
  
  if (avatarEl) avatarEl.textContent = prof.avatar;
  if (nameEl) nameEl.textContent = prof.name;
  if (accNumEl) accNumEl.textContent = prof.accountNumber;
  if (statusEl) {
    statusEl.textContent = prof.status;
    statusEl.style.borderColor = prof.statusColor;
    statusEl.style.color = prof.statusColor;
  }
  if (amountEl) amountEl.textContent = formatINR(prof.denomination);
  if (monthsEl) monthsEl.textContent = `${prof.monthsPaid} / 60`;
  if (rateEl) rateEl.textContent = `${prof.rate}%`;
  if (depositedEl) depositedEl.textContent = formatINR(prof.deposited);
  if (dueEl) dueEl.textContent = prof.nextDue;
  if (aslaasEl) aslaasEl.textContent = prof.aslaas;

  const cycleCollEl = document.getElementById('sheet-cycle-collected');
  const cyclePendEl = document.getElementById('sheet-cycle-pending');
  if (cycleCollEl) cycleCollEl.textContent = formatINR(prof.cycleCollected !== undefined ? prof.cycleCollected : 2000);
  if (cyclePendEl) cyclePendEl.textContent = formatINR(prof.cyclePending !== undefined ? prof.cyclePending : 0);

  updateSheetMaturityCard(prof);
}

function updateSheetMaturityCard(prof) {
  const termValEl = document.getElementById('sheet-term-text');
  const rateValEl = document.getElementById('sheet-rate-val');
  const paidValEl = document.getElementById('sheet-paid-val');
  const matValEl = document.getElementById('sheet-maturity-val');

  const term = prof.termYears || 5;
  const paid = prof.denomination * term * 12;
  // Exact 6.7% quarterly compounding approximation:
  // A = P * ((1 + r/4)^(4n) - 1) / (1 - (1 + r/4)^(-1/3))
  const factor = term === 5 ? 1.1894 : 1 + (0.067 * (term / 2));
  const maturity = Math.round(paid * factor);

  if (termValEl) termValEl.textContent = `${term} Year`;
  if (rateValEl) rateValEl.textContent = `${prof.rate}%`;
  if (paidValEl) paidValEl.textContent = formatINR(paid);
  if (matValEl) matValEl.textContent = formatINR(maturity);
}

function stepSheetTerm(delta) {
  const prof = HERO_ACCOUNT_PROFILES[activeSheetKey];
  if (!prof) return;
  prof.termYears = Math.min(10, Math.max(1, (prof.termYears || 5) + delta));
  updateSheetMaturityCard(prof);
}

function switchSheetTab(tab) {
  const detailsTab = document.getElementById('sheet-tab-details');
  const khataTab = document.getElementById('sheet-tab-khata');
  const detailsPane = document.getElementById('sheet-details-content');
  const khataPane = document.getElementById('sheet-khata-content');

  if (tab === 'details') {
    if (detailsTab) detailsTab.classList.add('active');
    if (khataTab) khataTab.classList.remove('active');
    if (detailsPane) detailsPane.classList.add('active');
    if (khataPane) khataPane.classList.remove('active');
  } else {
    if (detailsTab) detailsTab.classList.remove('active');
    if (khataTab) khataTab.classList.add('active');
    if (detailsPane) detailsPane.classList.remove('active');
    if (khataPane) khataPane.classList.add('active');
  }
}

function quickSheetHandover(silent) {
  const prof = HERO_ACCOUNT_PROFILES[activeSheetKey];
  if (!prof) return;
  prof.deposited += 100;
  const depositedEl = document.getElementById('sheet-tile-deposited');
  if (depositedEl) {
    depositedEl.textContent = formatINR(prof.deposited);
    depositedEl.style.transform = 'scale(1.15)';
    depositedEl.style.transition = 'transform 0.2s ease';
    setTimeout(() => {
      depositedEl.style.transform = 'none';
    }, 250);
  }
  if (!silent && typeof showToast === 'function') {
    showToast(
      "Deposit Recorded",
      `+₹100 added to ${prof.name}'s RD ledger (${formatINR(prof.deposited)} total).`,
      "💰"
    );
  }
}

function scrollToKhata(customerName) {
  const khataSec = document.getElementById('khata-bahi');
  if (khataSec) {
    khataSec.scrollIntoView({ behavior: 'smooth' });
    let key = 'ramesh';
    if (customerName) {
      const lower = customerName.toLowerCase();
      if (lower.includes('sunita')) key = 'sunita';
      else if (lower.includes('priya')) key = 'priya';
      else if (lower.includes('ramesh')) key = 'ramesh';
    }
    const targetBtn = document.querySelector(`.cust-tab-btn[data-cust="${key}"]`);
    if (targetBtn) {
      setTimeout(() => targetBtn.click(), 300);
    }
  }
}

// ============================================================================
// 2. Interactive Per-Account Khata Bahi (Matching khata_tab.dart)
// ============================================================================
const KHATA_CUSTOMERS = {
  ramesh: {
    name: 'Asha Verma (Daily Shopkeeper)',
    accountNumber: '123456000054',
    monthlyAmount: 2000,
    dailyRule: 100,
    monthsPaid: 14,
    totalMonths: 60,
    lifetimeTotal: 28000,
    lifetimeVisits: 32,
    currentMonthCollected: 1600,
    monthName: 'October 2026',
    activeDays: [2, 5, 7, 9, 12, 14, 16, 19, 21, 23, 26, 28] // highlighted collection days
  },
  priya: {
    name: 'Vidya Samplewala (Monthly Salaried)',
    accountNumber: '123456000055',
    monthlyAmount: 5000,
    dailyRule: 5000,
    monthsPaid: 28,
    totalMonths: 60,
    lifetimeTotal: 140000,
    lifetimeVisits: 28,
    currentMonthCollected: 5000,
    monthName: 'October 2026',
    activeDays: [4] // 1 lump-sum visit on salary day
  },
  sunita: {
    name: 'Champa Gajbhiye (Defaulter - Freezing Risk)',
    accountNumber: '123456000056',
    monthlyAmount: 1000,
    dailyRule: 1000,
    monthsPaid: 8,
    totalMonths: 60,
    lifetimeTotal: 8000,
    lifetimeVisits: 8,
    currentMonthCollected: 0,
    monthName: 'October 2026',
    activeDays: [] // 0 visits this month
  }
};

let activeKhataKey = 'ramesh';

function initKhataWidget() {
  const custTabs = document.querySelectorAll('.cust-tab-btn');
  const custNameEl = document.getElementById('khata-cust-name');
  const accNumEl = document.getElementById('khata-acc-num');
  const lifetimeCollectedEl = document.getElementById('khata-lifetime-collected');
  const lifetimeMonthsEl = document.getElementById('khata-lifetime-months');
  const lifetimeVisitsEl = document.getElementById('khata-lifetime-visits');
  const monthLabelEl = document.getElementById('khata-month-label');
  const monthSumEl = document.getElementById('khata-month-sum');
  const calendarGrid = document.getElementById('khata-days-grid');
  const tenureProgressEl = document.getElementById('khata-tenure-progress');
  const tenureTextEl = document.getElementById('khata-tenure-text');
  const tenureMaturityEl = document.getElementById('khata-tenure-maturity');

  if (!calendarGrid) return;

  function renderCustomer(key) {
    const cust = KHATA_CUSTOMERS[key];
    if (!cust) return;

    if (custNameEl) custNameEl.textContent = cust.name;
    if (accNumEl) accNumEl.textContent = cust.accountNumber;
    if (lifetimeCollectedEl) lifetimeCollectedEl.textContent = formatINR(cust.lifetimeTotal);
    if (lifetimeMonthsEl) lifetimeMonthsEl.textContent = `${cust.monthsPaid} / 60`;
    if (lifetimeVisitsEl) lifetimeVisitsEl.textContent = `${cust.lifetimeVisits} visits`;
    if (monthLabelEl) monthLabelEl.textContent = cust.monthName;
    if (monthSumEl) monthSumEl.textContent = formatINR(cust.currentMonthCollected);

    // 5-Year RD Maturity
    const pct = Math.round((cust.monthsPaid / cust.totalMonths) * 100);
    if (tenureProgressEl) tenureProgressEl.style.width = `${pct}%`;
    if (tenureTextEl) tenureTextEl.textContent = `Paid: ${cust.monthsPaid} of ${cust.totalMonths} months (${pct}%)`;

    // Calculate approximate 5-year maturity for their denomination
    const maturity = cust.monthlyAmount * 60 * 1.1894; // approx 6.7%
    if (tenureMaturityEl) tenureMaturityEl.textContent = `Maturity: ${formatINR(maturity)}`;

    // Build 31 days calendar grid
    calendarGrid.innerHTML = '';
    for (let day = 1; day <= 31; day++) {
      const cell = document.createElement('div');
      const isCollected = cust.activeDays.includes(day);
      cell.className = `cal-day-cell ${isCollected ? 'collected' : ''}`;
      cell.innerHTML = `<span>${day}</span>`;

      // Interactive click to record or toggle simulated collection on that day
      cell.addEventListener('click', () => {
        const idx = cust.activeDays.indexOf(day);
        const addAmount = cust.dailyRule || 100;
        const isAdding = idx === -1;
        if (isAdding) {
          cust.activeDays.push(day);
          cust.currentMonthCollected += addAmount;
          cust.lifetimeTotal += addAmount;
          cust.lifetimeVisits += 1;
        } else {
          cust.activeDays.splice(idx, 1);
          cust.currentMonthCollected = Math.max(0, cust.currentMonthCollected - addAmount);
          cust.lifetimeTotal = Math.max(0, cust.lifetimeTotal - addAmount);
          cust.lifetimeVisits = Math.max(0, cust.lifetimeVisits - 1);
        }
        renderCustomer(key);

        if (typeof showToast === 'function') {
          const shortName = cust.name.split(' ')[0];
          showToast(
            `October ${day}: ${isAdding ? '+₹' : '-₹'}${addAmount}`,
            `${isAdding ? 'Handover recorded' : 'Handover removed'} for ${shortName}. Month Total: ${formatINR(cust.currentMonthCollected)}.`,
            "📅"
          );
        }
      });

      calendarGrid.appendChild(cell);
    }
  }

  // Expose render function for external buttons
  window.renderActiveKhataCustomer = () => renderCustomer(activeKhataKey);

  custTabs.forEach(btn => {
    btn.addEventListener('click', () => {
      custTabs.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeKhataKey = btn.dataset.cust;
      renderCustomer(activeKhataKey);
    });
  });

  // Initial render
  renderCustomer('ramesh');
}

function recordKhataToday() {
  const cust = KHATA_CUSTOMERS[activeKhataKey];
  if (!cust) return;
  const today = 14; // simulated October 14th
  const addAmount = cust.dailyRule || 100;
  if (!cust.activeDays.includes(today)) {
    cust.activeDays.push(today);
    cust.currentMonthCollected += addAmount;
    cust.lifetimeTotal += addAmount;
    cust.lifetimeVisits += 1;
  }
  if (typeof window.renderActiveKhataCustomer === 'function') {
    window.renderActiveKhataCustomer();
  }
  showToast(
    "Today's Collection Saved!",
    `+₹${addAmount} recorded on October ${today} for ${cust.name}.`,
    "⚡"
  );
}

function shareKhataWhatsApp() {
  const cust = KHATA_CUSTOMERS[activeKhataKey];
  if (!cust) return;

  const msg = `*DOP Collect · Customer Khata Bahi Update*\n\nNamaste ${cust.name} ji,\nHere is your official small-savings ledger summary:\n• Account: ${cust.accountNumber}\n• October Deposited: ${formatINR(cust.currentMonthCollected)} / ${formatINR(cust.monthlyAmount)}\n• Total Paid: ${cust.monthsPaid} of ${cust.totalMonths} months (${Math.round((cust.monthsPaid/cust.totalMonths)*100)}%)\n• Lifetime Deposited: ${formatINR(cust.lifetimeTotal)}\n• Guaranteed Maturity: ${formatINR(cust.monthlyAmount * 60 * 1.1894)}\n\n_100% verified on-device via DOP Collect._`;

  if (navigator.clipboard) {
    navigator.clipboard.writeText(msg).then(() => {
      showToast(
        "WhatsApp Receipt Copied!",
        `Detailed passbook summary for ${cust.name.split(' ')[0]} copied to clipboard.`,
        "📲"
      );
    });
  } else {
    showToast("Receipt Generated", "Share with customer via WhatsApp.", "📲");
  }
}

function resetKhataDemo() {
  const cust = KHATA_CUSTOMERS[activeKhataKey];
  if (!cust) return;
  if (activeKhataKey === 'ramesh') {
    cust.activeDays = [2, 5, 7, 9, 12, 14, 16, 19, 21, 23, 26, 28];
    cust.currentMonthCollected = 1600;
    cust.lifetimeTotal = 28000;
    cust.lifetimeVisits = 32;
  } else if (activeKhataKey === 'priya') {
    cust.activeDays = [4];
    cust.currentMonthCollected = 5000;
    cust.lifetimeTotal = 140000;
    cust.lifetimeVisits = 28;
  } else {
    cust.activeDays = [];
    cust.currentMonthCollected = 0;
    cust.lifetimeTotal = 8000;
    cust.lifetimeVisits = 8;
  }
  if (typeof window.renderActiveKhataCustomer === 'function') {
    window.renderActiveKhataCustomer();
  }
  showToast("Demo Ledger Reset", "Calendar restored to baseline state.", "↺");
}

// ============================================================================
// 3. Interactive Post Office Scheme Calculator (Matching app/lib/calc/po_calc.dart)
// ============================================================================
const SCHEMES = {
  RD: {
    name: '5-Year Recurring Deposit (RD)',
    rate: 6.7,
    min: 500,
    max: 50000,
    step: 500,
    defaultAmount: 2500,
    mode: 'monthly',
    tenureYears: 5,
    calc: (p, r, y) => {
      const months = y * 12;
      const quarterlyRate = r / 400;
      let maturity = 0;
      for (let m = 1; m <= months; m++) {
        const remainingQuarters = (months - m + 1) / 3;
        maturity += p * Math.pow(1 + quarterlyRate, remainingQuarters);
      }
      const totalDeposited = p * months;
      const interest = maturity - totalDeposited;
      return {
        deposited: totalDeposited,
        interest: interest,
        total: maturity,
        payoutLabel: 'Total at 5-Yr Maturity'
      };
    }
  },
  MIS: {
    name: 'Monthly Income Scheme (MIS)',
    rate: 7.4,
    min: 50000,
    max: 1500000,
    step: 10000,
    defaultAmount: 450000,
    mode: 'lumpsum',
    tenureYears: 5,
    calc: (p, r) => {
      const monthlyIncome = (p * (r / 100)) / 12;
      const totalIncome5Years = monthlyIncome * 60;
      return {
        deposited: p,
        interest: totalIncome5Years,
        total: monthlyIncome,
        payoutLabel: 'Guaranteed Monthly Income'
      };
    }
  },
  TD: {
    name: '5-Year Time Deposit (5TD)',
    rate: 7.5,
    min: 10000,
    max: 2000000,
    step: 10000,
    defaultAmount: 100000,
    mode: 'lumpsum',
    tenureYears: 5,
    calc: (p, r, y) => {
      const maturity = p * Math.pow(1 + (r / 400), 4 * y);
      return {
        deposited: p,
        interest: maturity - p,
        total: maturity,
        payoutLabel: 'Maturity Amount (5 Years)'
      };
    }
  },
  SCSS: {
    name: 'Senior Citizen Savings Scheme (SCSS)',
    rate: 8.2,
    min: 50000,
    max: 3000000,
    step: 50000,
    defaultAmount: 500000,
    mode: 'lumpsum',
    tenureYears: 5,
    calc: (p, r) => {
      const quarterlyIncome = (p * (r / 100)) / 4;
      const totalInterest = quarterlyIncome * 20;
      return {
        deposited: p,
        interest: totalInterest,
        total: quarterlyIncome,
        payoutLabel: 'Guaranteed Quarterly Payout'
      };
    }
  },
  PPF: {
    name: 'Public Provident Fund (PPF)',
    rate: 7.1,
    min: 5000,
    max: 150000,
    step: 5000,
    defaultAmount: 100000,
    mode: 'yearly',
    tenureYears: 15,
    calc: (p, r, y) => {
      let balance = 0;
      for (let i = 0; i < y; i++) {
        balance = (balance + p) * (1 + (r / 100));
      }
      const deposited = p * y;
      return {
        deposited: deposited,
        interest: balance - deposited,
        total: balance,
        payoutLabel: 'Tax-Free 15-Yr Maturity'
      };
    }
  },
  SSY: {
    name: 'Sukanya Samriddhi Yojana (SSY)',
    rate: 8.2,
    min: 5000,
    max: 150000,
    step: 5000,
    defaultAmount: 50000,
    mode: 'yearly',
    tenureYears: 21,
    calc: (p, r) => {
      let balance = 0;
      const rate = r / 100;
      for (let year = 1; year <= 21; year++) {
        if (year <= 15) balance += p;
        balance *= (1 + rate);
      }
      const deposited = p * 15;
      return {
        deposited: deposited,
        interest: balance - deposited,
        total: balance,
        payoutLabel: 'Total Maturity at 21 Years'
      };
    }
  }
};

let currentSchemeKey = 'RD';

function initCalculator() {
  const schemeButtons = document.querySelectorAll('.scheme-btn');
  const slider = document.getElementById('calc-slider');
  const amountDisplay = document.getElementById('calc-amount-display');
  const schemeName = document.getElementById('calc-scheme-name');
  const schemeRate = document.getElementById('calc-scheme-rate');
  const valDeposited = document.getElementById('calc-deposited');
  const valInterest = document.getElementById('calc-interest');
  const valTotal = document.getElementById('calc-total');
  const totalLabel = document.getElementById('calc-total-label');
  const sliderMin = document.getElementById('calc-slider-min');
  const sliderMax = document.getElementById('calc-slider-max');

  if (!slider || !schemeButtons.length) return;

  function updateDisplay(schemeKey, amount) {
    const s = SCHEMES[schemeKey];
    if (!s) return;

    slider.min = s.min;
    slider.max = s.max;
    slider.step = s.step;
    slider.value = amount;

    if (sliderMin) sliderMin.textContent = formatINR(s.min);
    if (sliderMax) sliderMax.textContent = formatINR(s.max);
    if (amountDisplay) amountDisplay.textContent = formatINR(amount);
    if (schemeName) schemeName.textContent = s.name;
    if (schemeRate) schemeRate.textContent = `${s.rate}% p.a. (Govt. of India)`;

    const res = s.calc(amount, s.rate, s.tenureYears);
    if (valDeposited) valDeposited.textContent = formatINR(res.deposited);
    if (valInterest) valInterest.textContent = formatINR(res.interest);
    if (valTotal) valTotal.textContent = formatINR(res.total);
    if (totalLabel) totalLabel.textContent = res.payoutLabel;

    // Visual Split Progress Bar
    const totalPrincipal = res.deposited;
    const totalInterest = res.interest;
    const totalSum = totalPrincipal + totalInterest;
    let principalPct = 84;
    let interestPct = 16;
    if (totalSum > 0) {
      principalPct = Math.round((totalPrincipal / totalSum) * 100);
      interestPct = 100 - principalPct;
    }
    const splitBarPrincipal = document.getElementById('calc-split-bar-principal');
    const splitBarInterest = document.getElementById('calc-split-bar-interest');
    const splitPctPrincipal = document.getElementById('calc-split-pct-principal');
    const splitPctInterest = document.getElementById('calc-split-pct-interest');

    if (splitBarPrincipal) splitBarPrincipal.style.width = `${principalPct}%`;
    if (splitBarInterest) splitBarInterest.style.width = `${interestPct}%`;
    if (splitPctPrincipal) splitPctPrincipal.textContent = `${principalPct}%`;
    if (splitPctInterest) splitPctInterest.textContent = `${interestPct}%`;

    // Highlight matching quick chip if present
    const chips = document.querySelectorAll('.quick-chip-btn');
    chips.forEach(c => {
      const chipVal = Number(c.textContent.replace(/[^\d]/g, ''));
      c.classList.toggle('active', chipVal === amount);
    });
  }

  schemeButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      schemeButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentSchemeKey = btn.dataset.scheme;
      const s = SCHEMES[currentSchemeKey];
      updateDisplay(currentSchemeKey, s.defaultAmount);
    });
  });

  slider.addEventListener('input', (e) => {
    const amount = Number(e.target.value);
    updateDisplay(currentSchemeKey, amount);
  });

  updateDisplay('RD', SCHEMES.RD.defaultAmount);
}

function setCalcQuickAmount(amount) {
  const slider = document.getElementById('calc-slider');
  if (slider) {
    slider.value = amount;
    slider.dispatchEvent(new Event('input'));
  }
}

function shareCalcWhatsApp() {
  const s = SCHEMES[currentSchemeKey];
  const slider = document.getElementById('calc-slider');
  const amount = Number(slider?.value || s?.defaultAmount || 2500);
  const res = s.calc(amount, s.rate, s.tenureYears);

  const text = `*India Post Scheme Calculation*\n📋 *Scheme:* ${s.name}\n💰 *Deposit:* ${formatINR(amount)}\n🏦 *Principal:* ${formatINR(res.deposited)}\n📈 *Guaranteed Interest:* ${formatINR(res.interest)}\n✨ *${res.payoutLabel}:* ${formatINR(res.total)}\n\n_Calculated via DOP Collect (India Post Agent Companion)_`;

  if (navigator.clipboard) {
    navigator.clipboard.writeText(text).then(() => {
      showToast("Calculation Copied!", "Share text copied to clipboard for WhatsApp depositor chat.", "📲");
    });
  } else {
    showToast("Calculation Ready", "Copy and send to your depositor.", "📋");
  }
}

// ============================================================================
// 4. Local AI Assistant Simulator (Matching assistant_screen.dart)
// ============================================================================
const SIMULATION_RESPONSES = {
  en: {
    "Aaj kitna collect hua": {
      user: "Aaj kitna collect hua?",
      reply: "Today's collections: ₹18,500 across 7 customer accounts. 5 cash collections recorded in your walking Khata, and 2 direct UPI transfers.",
      redaction: "🔒 On-Device Intent Engine: Processed locally without leaving the phone."
    },
    "Aaj ke defaulters": {
      user: "Aaj ke defaulters?",
      reply: "Found 8 accounts overdue for the 1st-half cycle (1st–15th). Total pending installments: ₹14,000. 2 accounts are over 3 months late.",
      redaction: "🔒 PII Redacted: Queried anonymously via status buckets without transmitting customer identity."
    },
    "About to freeze": {
      user: "Who is about to freeze (6 mo+)?",
      reply: "Critical Alert: 2 accounts (A/C ending **4432 and **9211) are currently 5 months behind. If not deposited before this month-end, India Post portal rules will freeze them.",
      redaction: "🔒 Local Radar: Customer names anonymized on device."
    },
    "Kaunsi list submit nahi hui": {
      user: "Kaunsi list submit nahi hui?",
      reply: "Lot #103 (₹20,000, 9 accounts) was packed yesterday. Status: Local list (not submitted on portal). All 9 ASLAAS numbers are verified.",
      redaction: "🔒 Portal Integrity: Zero credentials or personal data exposed."
    },
    "Kitne total accounts": {
      user: "Kitne total accounts?",
      reply: "Your synced book has 342 active RD accounts. Monthly Book total: ₹14,82,500. 1st half dues: ₹8,40,000 · 2nd half dues: ₹6,42,500.",
      redaction: "🔒 Local Encrypted SQLite: Queried directly from on-device database."
    }
  },
  hi: {
    "आज कितना कलेक्ट हुआ": {
      user: "आज कितना कलेक्ट हुआ?",
      reply: "आज का कुल कलेक्शन: ₹18,500 (कुल 7 खाते)। 5 नकद खाते आपके वॉकिंग खाता लेजर में दर्ज हैं, और 2 ऑनलाइन प्राप्त हुए।",
      redaction: "🔒 प्राइवेसी सुरक्षा: ऑन-डिवाइस इंटेंट इंजन से तुरंत उत्तर, कोई डेटा फोन से बाहर नहीं गया।"
    },
    "आज के डिफ़ॉल्टर्स": {
      user: "आज के डिफ़ॉल्टर्स कौन हैं?",
      reply: "पहली पखवाड़े (1–15 तारीख) की देनदारी में 8 खाते पेंडिंग हैं। कुल बाकी रकम ₹14,000 है।",
      redaction: "🔒 प्राइवेसी सुरक्षा: ऑन-डिवाइस PII रेडैक्शन सक्रिय।"
    },
    "फ्रीज़ होने वाले खाते": {
      user: "फ्रीज़ होने वाले खाते कौनसे हैं?",
      reply: "सावधानी: 2 खाते (अंतिम अंक **4432 और **9211) 5 महीने से पेंडिंग हैं। इस महीने जमा न होने पर पोस्ट ऑफिस नियमानुसार खाता फ्रीज़ हो जाएगा।",
      redaction: "🔒 रिस्क अलर्ट: केवल ऑन-डिवाइस डेटा विश्लेषण।"
    },
    "कौनसी लिस्ट सबमिट नहीं हुई": {
      user: "कौनसी लिस्ट सबमिट नहीं हुई?",
      reply: "लॉट #103 (₹20,000, 9 खाते) कल पैक की गई थी। स्थिति: लोकल लिस्ट (पोर्टल पर पेंडिंग)। सभी ASLAAS नंबर सत्यापित हैं।",
      redaction: "🔒 प्राइवेसी सुरक्षा: ऑन-डिवाइस डेटा।"
    },
    "कुल कितने खाते हैं": {
      user: "कुल कितने खाते हैं?",
      reply: "आपके पास कुल 342 चालू RD खाते हैं। कुल मासिक बुक ₹14,82,500 है। पहली तारीख से 15 तारीख तक की देनदारी ₹8,40,000 है।",
      redaction: "🔒 प्राइवेसी सुरक्षा: स्थानीय AES-256 डेटाबेस।"
    }
  }
};

let currentLang = 'en';

function initAssistantWidget() {
  const chatTranscript = document.getElementById('chat-transcript');
  const promptChips = document.querySelectorAll('.prompt-chip');
  const widgetInput = document.getElementById('widget-chat-input');
  const widgetSend = document.getElementById('widget-chat-send');
  const langBtns = document.querySelectorAll('.lang-btn');

  if (!chatTranscript) return;

  function setLanguage(lang) {
    currentLang = lang;
    langBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.lang === lang);
    });

    const chipKeys = Object.keys(SIMULATION_RESPONSES[lang]);
    promptChips.forEach((chip, index) => {
      if (chipKeys[index]) {
        chip.textContent = chipKeys[index];
        chip.dataset.key = chipKeys[index];
        chip.style.display = 'inline-block';
      } else {
        chip.style.display = 'none';
      }
    });
  }

  langBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      setLanguage(btn.dataset.lang);
    });
  });

  function addMessage(userText, botResponse, redactionText) {
    const userMsg = document.createElement('div');
    userMsg.className = 'chat-bubble user';
    userMsg.textContent = userText;
    chatTranscript.appendChild(userMsg);
    chatTranscript.scrollTop = chatTranscript.scrollHeight;

    // Show realistic typing indicator bubble
    const typingBubble = document.createElement('div');
    typingBubble.className = 'chat-bubble bot typing';
    typingBubble.innerHTML = '<span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span>';
    chatTranscript.appendChild(typingBubble);
    chatTranscript.scrollTop = chatTranscript.scrollHeight;

    setTimeout(() => {
      typingBubble.remove();
      const botMsg = document.createElement('div');
      botMsg.className = 'chat-bubble bot';
      botMsg.innerHTML = `
        <div>${botResponse}</div>
        <div class="pii-redaction-callout">${redactionText}</div>
        <button class="chat-bubble-copy-btn" onclick="copyBotMessage(this)" title="Copy answer">
          <span>📋 Copy Answer</span>
        </button>
      `;
      chatTranscript.appendChild(botMsg);
      chatTranscript.scrollTop = chatTranscript.scrollHeight;
    }, 450);
  }

  promptChips.forEach(chip => {
    chip.addEventListener('click', () => {
      const key = chip.dataset.key || chip.textContent.trim();
      const data = SIMULATION_RESPONSES[currentLang][key];
      if (data) {
        addMessage(data.user, data.reply, data.redaction);
      }
    });
  });

  if (widgetSend && widgetInput) {
    const handleSend = () => {
      const text = widgetInput.value.trim();
      if (!text) return;
      widgetInput.value = '';

      const lower = text.toLowerCase();
      let reply = '';
      let redaction = currentLang === 'hi'
        ? "🔒 प्राइवेसी सुरक्षा: ऑन-डिवाइस PII रेडैक्शन सक्रिय।"
        : "🔒 On-Device Intent Engine: Processed locally without leaving the phone.";

      if (lower.includes('freeze') || lower.includes('defaulter') || lower.includes('फ्रीज़') || lower.includes('डिफ़ॉल्ट')) {
        reply = currentLang === 'hi'
          ? "सावधानी अलर्ट: 2 खाते (अंतिम अंक **4432 और **9211) 5 महीने से पेंडिंग हैं। इस महीने जमा न होने पर पोस्ट ऑफिस नियमानुसार खाता फ्रीज़ हो जाएगा।"
          : "Critical Risk Alert: 2 accounts (A/C ending **4432 and **9211) are currently 5 months behind. If not deposited before this month-end, India Post portal rules will freeze them.";
      } else if (lower.includes('lot') || lower.includes('20') || lower.includes('लॉट') || lower.includes('batch')) {
        reply = currentLang === 'hi'
          ? "लॉट स्थिति: लॉट #103 (₹20,000, 9 खाते) पैक हो चुकी है। सभी ASLAAS नंबर सत्यापित हैं। काउंटर पर जमा हेतु प्रिंट तैयार है।"
          : "Lot Status: Lot #103 (₹20,000, 9 accounts) packed. All 9 ASLAAS numbers verified. Ready for counter submission with zero default fines.";
      } else if (lower.includes('sync') || lower.includes('portal') || lower.includes('पोर्टल')) {
        reply = currentLang === 'hi'
          ? "पोर्टल स्थिति: अंतिम सिंक 2 मिनट पहले हुआ। कुल 47 पेज सुरक्षित ऑन-डिवाइस SQLite में डाउनलोड हो चुके हैं।"
          : "Portal Status: Last synced 2 minutes ago. All 47 portal pages securely cached into encrypted on-device SQLite.";
      } else if (lower.includes('khata') || lower.includes('ramesh') || lower.includes('asha') || lower.includes('खाता') || lower.includes('आशा')) {
        reply = currentLang === 'hi'
          ? "आशा कुमार (किराना): अक्टूबर महीने में कुल ₹1,600 जमा हो चुके हैं। 14/60 महीने पूरे (23%), 5-वर्षीय मैच्योरिटी ₹1,78,410।"
          : "Asha Verma (Kirana): ₹1,600 collected across 16 visits this month. 14 of 60 months completed (23%), Guaranteed Maturity: ₹1,78,410.";
      } else if (lower.includes('rate') || lower.includes('interest') || lower.includes('ब्याज')) {
        reply = currentLang === 'hi'
          ? "वर्तमान पोस्ट ऑफिस ब्याज दरें: RD = 6.7% (तिमाही चक्रवृद्धी), MIS = 7.4% (मासिक आय), 5TD = 7.5%, SCSS = 8.2%।"
          : "Current Govt. of India Post Rates: 5-Yr RD = 6.7% (quarterly compounding), MIS = 7.4% (monthly payout), 5-Yr TD = 7.5%, SCSS = 8.2%.";
      } else {
        reply = currentLang === 'hi' 
          ? `आपके सवाल "${text}" का ऑन-डिवाइस सुरक्षित रूप से विश्लेषण कर लिया गया है। 342 खातों के स्थानीय डेटाबेस से प्रासंगिक परिणाम तैयार हैं।`
          : `Analyzed query: "${text}". Retrieved matching records from your local 342 accounts database with zero cloud PII exposure.`;
      }

      addMessage(text, reply, redaction);
    };

    widgetSend.addEventListener('click', handleSend);
    widgetInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleSend();
    });
  }

  setLanguage('en');
}

// ============================================================================
// 5. FAQ Accordion Toggle
// ============================================================================
function initFaq() {
  const faqItems = document.querySelectorAll('.faq-item');
  faqItems.forEach(item => {
    const question = item.querySelector('.faq-question');
    if (!question) return;
    question.setAttribute('role', 'button');
    question.setAttribute('tabindex', '0');
    question.setAttribute('aria-expanded', item.classList.contains('active') ? 'true' : 'false');
    const toggle = () => {
      const isActive = item.classList.contains('active');
      faqItems.forEach(other => {
        other.classList.remove('active');
        other.querySelector('.faq-question')?.setAttribute('aria-expanded', 'false');
      });
      if (!isActive) {
        item.classList.add('active');
        question.setAttribute('aria-expanded', 'true');
      }
    };
    question.addEventListener('click', toggle);
    question.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    });
  });
}

// ============================================================================
// 6. Mobile Menu Navigation
// ============================================================================
function initMobileMenu() {
  const toggle = document.querySelector('.menu-toggle');
  const navLinks = document.querySelector('.nav-links');
  if (toggle && navLinks) {
    const iconHam = toggle.querySelector('.icon-hamburger');
    const iconClose = toggle.querySelector('.icon-close');

    function setMenuState(open) {
      if (open) {
        navLinks.classList.add('open');
        toggle.setAttribute('aria-expanded', 'true');
        if (iconHam) iconHam.style.display = 'none';
        if (iconClose) iconClose.style.display = 'block';
        document.body.style.overflow = 'hidden';
      } else {
        navLinks.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        if (iconHam) iconHam.style.display = 'block';
        if (iconClose) iconClose.style.display = 'none';
        document.body.style.overflow = '';
      }
    }

    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = navLinks.classList.contains('open');
      setMenuState(!isOpen);
    });

    navLinks.querySelectorAll('a, button').forEach(el => {
      el.addEventListener('click', () => {
        setMenuState(false);
      });
    });

    document.addEventListener('click', (e) => {
      if (navLinks.classList.contains('open') && !navLinks.contains(e.target) && !toggle.contains(e.target)) {
        setMenuState(false);
      }
    });

    // Close on Escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && navLinks.classList.contains('open')) {
        setMenuState(false);
      }
    });
  }
}

// ============================================================================
// 7. Modals (Demo Request & Video)
// ============================================================================
function initModals() {
  const demoModal = document.getElementById('demo-modal');
  const videoModal = document.getElementById('video-modal');
  const demoTriggers = document.querySelectorAll('[data-open-demo]');
  const videoTriggers = document.querySelectorAll('[data-open-video]');
  const closeButtons = document.querySelectorAll('.modal-close, [data-close-modal]');

  function openModal(modal) {
    if (modal) modal.classList.add('open');
  }

  function closeModal(modal) {
    if (modal) modal.classList.remove('open');
  }

  demoTriggers.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      openModal(demoModal);
    });
  });

  videoTriggers.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      openModal(videoModal);
    });
  });

  closeButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      closeModal(demoModal);
      closeModal(videoModal);
    });
  });

  const allModals = [demoModal, videoModal, document.getElementById('captcha-demo-modal'), document.getElementById('lot-packer-modal')];

  window.addEventListener('click', (e) => {
    allModals.forEach(m => {
      if (m && e.target === m) closeModal(m);
    });
  });
}

// ============================================================================
// 8. Demo & Contact Forms
// ============================================================================
function initForms() {
  const forms = document.querySelectorAll('form[data-demo-form]');
  forms.forEach(form => {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = form.querySelector('[name="name"]')?.value || 'Agent';
      const phone = form.querySelector('[name="phone"]')?.value || '';
      const region = form.querySelector('[name="region"]')?.value || 'Pune';
      const count = form.querySelector('[name="accounts"]')?.value || '150-300';

      const btn = form.querySelector('button[type="submit"]');
      if (btn) {
        btn.textContent = 'Registering Pilot Access...';
        btn.disabled = true;
      }

      setTimeout(() => {
        if (btn) {
          btn.textContent = '✓ Pilot Access Granted!';
          btn.style.backgroundColor = '#0E9F6E';
          btn.style.color = '#FFFFFF';
        }

        const whatsappMsg = encodeURIComponent(
          `Namaste DEEE Solutions! I am ${name}, an India Post Agent from ${region} managing ~${count} accounts. I want to join the DOP Collect Pilot.`
        );
        const waUrl = `https://wa.me/918102300528?text=${whatsappMsg}`;

        const successNotice = document.createElement('div');
        successNotice.className = 'callout-box accent';
        successNotice.style.marginTop = '16px';
        successNotice.innerHTML = `
          <strong>Namaste, ${name}!</strong> Your pilot request has been registered.
          <br><br>
          <a href="${waUrl}" target="_blank" class="btn btn-whatsapp btn-sm" style="margin-top:6px;">
            Open WhatsApp to Download the Android APK
          </a>
        `;

        form.appendChild(successNotice);
        showToast("Pilot Registered", `Welcome aboard ${name}! WhatsApp APK invitation created.`, "🎉");
      }, 600);
    });
  });
}

// ============================================================================
// 9. Interactive On-Device ML Captcha Demo Rig
// ============================================================================
let currentCaptchaSolution = '7B9X2';

function openCaptchaDemoModal() {
  const modal = document.getElementById('captcha-demo-modal');
  if (modal) {
    modal.classList.add('open');
    generateNewCaptchaSample();
  }
}

function generateNewCaptchaSample() {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let str = '';
  for (let i = 0; i < 5; i++) {
    str += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  currentCaptchaSolution = str;
  const display = document.getElementById('captcha-chars-display');
  const input = document.getElementById('captcha-demo-input');
  const timer = document.getElementById('captcha-timer-val');
  const status = document.getElementById('captcha-rig-status');
  const scanline = document.getElementById('captcha-scanline');

  if (display) display.textContent = str.split('').join(' ');
  if (input) {
    input.value = '';
    input.placeholder = 'Awaiting recognition...';
    input.style.borderColor = '#374151';
  }
  if (timer) timer.textContent = '0.00s';
  if (status) {
    status.textContent = 'Ready for on-device ML test';
    status.style.color = '#9AA5B3';
  }
  if (scanline) scanline.classList.remove('scanning');
}

function runCaptchaDemoTest() {
  const scanline = document.getElementById('captcha-scanline');
  const input = document.getElementById('captcha-demo-input');
  const timer = document.getElementById('captcha-timer-val');
  const status = document.getElementById('captcha-rig-status');
  const btn = document.getElementById('run-captcha-btn');

  if (scanline) scanline.classList.add('scanning');
  if (status) {
    status.textContent = 'Scanning neural tensor layers (MobileNet-v3)...';
    status.style.color = '#EDF751';
  }
  if (btn) btn.disabled = true;

  const startTime = Date.now();
  const timerInterval = setInterval(() => {
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
    if (timer) timer.textContent = elapsed + 's';
  }, 40);

  setTimeout(() => {
    clearInterval(timerInterval);
    if (timer) timer.textContent = '0.81s';
    if (scanline) scanline.classList.remove('scanning');
    if (input) {
      input.value = currentCaptchaSolution;
      input.style.borderColor = '#10B981';
    }
    if (status) {
      status.textContent = '✓ Auto-filled in 812ms with 99.4% confidence';
      status.style.color = '#10B981';
    }
    if (btn) btn.disabled = false;
    showToast("Captcha Solved!", `Decoded "${currentCaptchaSolution}" in 0.81s with zero cloud transfer.`, "⚡");
  }, 812);
}

// ============================================================================
// 10. Interactive ₹20,000 Cash Lot Auto-Packer Rig
// ============================================================================
const DEMO_LOT_POOL = [
  { acc: '123456000057', name: 'Asha Verma (Kirana)', aslaas: '#801357', amt: 2000, inLot: true },
  { acc: '123456000058', name: 'Balram Rupnarayan', aslaas: '#712903', amt: 5000, inLot: true },
  { acc: '123456000059', name: 'Vidya Samplewala', aslaas: '#993102', amt: 5000, inLot: true },
  { acc: '123456000060', name: 'Mangal Demopur', aslaas: '#482019', amt: 2000, inLot: true },
  { acc: '123456000061', name: 'Tulsi Kalpanik', aslaas: '#592014', amt: 1000, inLot: true },
  { acc: '123456000062', name: 'Hira Namdev', aslaas: '#301928', amt: 2000, inLot: true },
  { acc: '123456000063', name: 'Janki Sukhdev', aslaas: '#671920', amt: 1000, inLot: true },
  { acc: '123456000064', name: 'Gulab Bhagat', aslaas: '#551928', amt: 1000, inLot: true },
  { acc: '123456000065', name: 'Indra Chandel', aslaas: '#441920', amt: 1000, inLot: true },
  { acc: '123456000066', name: 'Champa Gajbhiye', aslaas: '#619420', amt: 1000, inLot: false },
  { acc: '123456000067', name: 'Kesar Dhangar', aslaas: '#192837', amt: 3000, inLot: false },
  { acc: '123456000068', name: 'Savitri Khare', aslaas: '#882910', amt: 2500, inLot: false }
];

function openLotPackerModal() {
  const modal = document.getElementById('lot-packer-modal');
  if (modal) {
    modal.classList.add('open');
    renderLotAccountsTable();
  }
}

function renderLotAccountsTable() {
  const tbody = document.getElementById('lot-accounts-tbody');
  if (!tbody) return;

  tbody.innerHTML = '';
  let packedSum = 0;
  let packedCount = 0;

  DEMO_LOT_POOL.forEach(item => {
    if (item.inLot) {
      packedSum += item.amt;
      packedCount++;
    }
    const tr = document.createElement('tr');
    tr.className = item.inLot ? 'in-lot' : '';
    tr.innerHTML = `
      <td>${item.inLot ? '<span style="color:#10B981; font-weight:800;">✓ In Lot</span>' : '<span style="color:#9AA5B3;">Next Lot</span>'}</td>
      <td style="font-family:var(--font-mono);">${item.acc}</td>
      <td>${item.name}</td>
      <td style="font-family:var(--font-mono); color:#9AA5B3;">${item.aslaas}</td>
      <td style="font-family:var(--font-mono); font-weight:700;">${formatINR(item.amt)}</td>
    `;
    tbody.appendChild(tr);
  });

  const sumEl = document.getElementById('lot-packed-sum');
  const countEl = document.getElementById('lot-packed-count');
  if (sumEl) sumEl.textContent = formatINR(packedSum);
  if (countEl) countEl.textContent = `${packedCount} accounts`;
}

function shuffleLotDemoAccounts() {
  const first = DEMO_LOT_POOL.shift();
  DEMO_LOT_POOL.push(first);
  renderLotAccountsTable();
  showToast("Lot Re-Packed", "Knapsack algorithm re-calculated batch to exact ₹20,000 cap.", "📦");
}

function printLotDemoSchedule() {
  const scheduleText = `DEPARTMENT OF POSTS - INDIA
LOT DEPOSIT SCHEDULE (FORM SB-103)
=====================================
Target Batch Amount: ₹20,000
Accounts In Lot: 9
ASLAAS Validation: 9/9 PASS
Default Penalty: ₹0.00
Rebate Credited: ₹0.00
Net Cash Payable: ₹20,000.00
=====================================
Batch generated via DOP Collect v2.4`;

  if (navigator.clipboard) {
    navigator.clipboard.writeText(scheduleText).then(() => {
      showToast("Lot Slip Exported!", "Official printable schedule copied to clipboard for post office counter.", "🖨️");
    });
  } else {
    showToast("Schedule Ready", "Schedule formatted for postal counter submission.", "🖨️");
  }
}

// ============================================================================
// 11. Agent ROI Calculator & Billing Switcher
// ============================================================================
function updateAgentRoi(val) {
  const accounts = Number(val);
  const badge = document.getElementById('roi-accounts-display');
  const hoursEl = document.getElementById('roi-hours-saved');
  const finesEl = document.getElementById('roi-fines-saved');

  if (badge) badge.textContent = `${accounts} accounts`;
  if (hoursEl) {
    const hours = Math.round(accounts * 0.06);
    hoursEl.textContent = `${hours} Hours`;
  }
  if (finesEl) {
    const fines = Math.round((accounts / 300) * 2400);
    finesEl.textContent = `₹${fines.toLocaleString('en-IN')} / yr`;
  }
}

function setBillingPeriod(period) {
  const yearly = period === 'annual';
  const monthlyBtn = document.getElementById('bill-toggle-monthly');
  const annualBtn = document.getElementById('bill-toggle-annual');
  if (monthlyBtn) { monthlyBtn.classList.toggle('active', !yearly); monthlyBtn.setAttribute('aria-pressed', String(!yearly)); }
  if (annualBtn) { annualBtn.classList.toggle('active', yearly); annualBtn.setAttribute('aria-pressed', String(yearly)); }
  document.querySelectorAll('.pricing-grid-3 [data-monthly]').forEach(el => {
    el.textContent = yearly ? el.dataset.yearly : el.dataset.monthly;
  });
}

// ============================================================================
// 12. FAQ Instant Search Filter
// ============================================================================
function initFaqSearch() {
  const input = document.getElementById('faq-search-input');
  const clearBtn = document.getElementById('faq-search-clear');
  const countEl = document.getElementById('faq-search-count');
  const faqItems = document.querySelectorAll('.faq-item');

  if (!input) return;

  input.addEventListener('input', (e) => {
    const query = e.target.value.toLowerCase().trim();
    if (clearBtn) clearBtn.style.display = query ? 'block' : 'none';

    let matchCount = 0;
    faqItems.forEach(item => {
      const qText = item.querySelector('.faq-question')?.textContent.toLowerCase() || '';
      const aText = item.querySelector('.faq-answer')?.textContent.toLowerCase() || '';
      const matches = !query || qText.includes(query) || aText.includes(query);

      if (matches) {
        item.classList.remove('search-hidden');
        if (query) item.classList.add('active');
        matchCount++;
      } else {
        item.classList.add('search-hidden');
        item.classList.remove('active');
      }
    });

    if (countEl) {
      if (query) {
        countEl.style.display = 'block';
        countEl.textContent = `Showing ${matchCount} of ${faqItems.length} questions`;
      } else {
        countEl.style.display = 'none';
      }
    }
  });
}

function clearFaqSearch() {
  const input = document.getElementById('faq-search-input');
  if (input) {
    input.value = '';
    input.dispatchEvent(new Event('input'));
    input.focus();
  }
}

// ============================================================================
// 13. Scroll Reading Progress, ScrollSpy, and Back-to-Top
// ============================================================================
function initScrollEffects() {
  const progressBar = document.getElementById('scroll-progress-bar');
  const header = document.getElementById('site-header');
  const backToTopBtn = document.getElementById('back-to-top');
  const fabWhatsapp = document.querySelector('.fab-whatsapp');
  const navLinks = document.querySelectorAll('.nav-link');
  const sections = document.querySelectorAll('section[id], header[id]');

  function updateFab() {
    if (!fabWhatsapp) return;
    const scrollTop = window.scrollY;
    if (window.innerWidth <= 768) {
      if (scrollTop > 420) fabWhatsapp.classList.add('fab-visible');
      else fabWhatsapp.classList.remove('fab-visible');
    } else {
      fabWhatsapp.classList.add('fab-visible');
    }
  }

  // Initial check
  updateFab();
  window.addEventListener('resize', updateFab, { passive: true });

  window.addEventListener('scroll', () => {
    const scrollTop = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const progress = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;

    if (progressBar) progressBar.style.width = `${progress}%`;
    if (header) {
      if (scrollTop > 40) header.classList.add('scrolled');
      else header.classList.remove('scrolled');
    }
    if (backToTopBtn) {
      if (scrollTop > 350) backToTopBtn.classList.add('visible');
      else backToTopBtn.classList.remove('visible');
    }
    updateFab();

    // ScrollSpy active indicator
    let currentSectionId = '';
    sections.forEach(sec => {
      const secTop = sec.offsetTop - 120;
      const secHeight = sec.offsetHeight;
      if (scrollTop >= secTop && scrollTop < secTop + secHeight) {
        currentSectionId = sec.getAttribute('id');
      }
    });

    if (currentSectionId) {
      navLinks.forEach(link => {
        const href = link.getAttribute('href');
        if (href === `#${currentSectionId}`) link.classList.add('active-scroll');
        else link.classList.remove('active-scroll');
      });
    }
  }, { passive: true });
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ============================================================================
// 14. Animated Hero Metrics Count-Up
// ============================================================================
function initHeroCounters() {
  const counterEls = document.querySelectorAll('.hero-stat-val[data-counter]');
  if (!counterEls.length) return;

  let hasAnimated = false;

  function runCounters() {
    if (hasAnimated) return;
    hasAnimated = true;

    counterEls.forEach(el => {
      const target = parseFloat(el.dataset.counter);
      const decimals = parseInt(el.dataset.decimals || '0', 10);
      const prefix = el.dataset.prefix || '';
      const suffix = el.dataset.suffix || '';
      const duration = 1400;
      const startTime = performance.now();

      function animate(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const ease = 1 - (1 - progress) * (1 - progress);
        const currentVal = target * ease;

        let formatted = decimals > 0 
          ? currentVal.toFixed(decimals) 
          : Math.round(currentVal).toLocaleString('en-IN');

        el.textContent = `${prefix}${formatted}${suffix}`;

        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          el.textContent = `${prefix}${decimals > 0 ? target.toFixed(decimals) : target.toLocaleString('en-IN')}${suffix}`;
        }
      }

      requestAnimationFrame(animate);
    });
  }

  const statsRow = document.getElementById('hero-stats-row');
  if (statsRow && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        runCounters();
        observer.disconnect();
      }
    }, { threshold: 0.2 });
    observer.observe(statsRow);
  } else {
    setTimeout(runCounters, 400);
  }
}

// ============================================================================
// 15. Universal Toast Notification System & Copy Helper
// ============================================================================
let toastTimer = null;
function showToast(title, desc, icon = '✓') {
  const toast = document.getElementById('site-toast');
  const iconEl = document.getElementById('toast-icon');
  const titleEl = document.getElementById('toast-title');
  const descEl = document.getElementById('toast-desc');

  if (!toast) return;

  if (iconEl) iconEl.textContent = icon;
  if (titleEl) titleEl.textContent = title;
  if (descEl) descEl.textContent = desc;

  toast.classList.add('show');

  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 3200);
}

function copyBotMessage(btn) {
  const bubble = btn.closest('.chat-bubble.bot');
  if (!bubble) return;
  const clone = bubble.cloneNode(true);
  clone.querySelectorAll('.pii-redaction-callout, .chat-bubble-copy-btn').forEach(n => n.remove());
  const text = clone.textContent.trim();

  if (navigator.clipboard) {
    navigator.clipboard.writeText(text).then(() => {
      showToast("Copied!", "Assistant reply copied to clipboard.", "📋");
    });
  }
}

// ============================================================================
// Initialization
// ============================================================================
document.addEventListener('DOMContentLoaded', () => {
  initHeroConsole();
  initHeroCounters();
  initScrollEffects();
  initKhataWidget();
  initCalculator();
  initAssistantWidget();
  initFaq();
  initFaqSearch();
  initMobileMenu();
  initModals();
  initForms();
  initHeroAutoDemo();
});


// ============================================================================
// Hero phone auto-demo (real app screenshots)
// The phone shows real DOP Collect screens (Flutter build, sample data). The
// demo steps through them with a "finger" dot over the exact spot that is
// tapped in the app. Tap coordinates are in the screenshots' 390x844 space.
// Any real tap/scroll on the phone pauses it; it resumes after 15s idle.
// Skipped for visitors who ask for reduced motion.
// ============================================================================
function initHeroAutoDemo() {
  const chassis = document.querySelector('.handset-chassis');
  const wrapper = document.querySelector('.hero-workstation-wrapper');
  const box = document.getElementById('app-shots');
  if (!chassis || !wrapper || !box) return;
  const shots = [...box.querySelectorAll('.app-shot')];
  if (!shots.length) return;

  const finger = document.createElement('div');
  finger.className = 'demo-finger';
  finger.setAttribute('aria-hidden', 'true');
  chassis.appendChild(finger);

  const caption = document.createElement('div');
  caption.className = 'demo-caption';
  caption.setAttribute('aria-live', 'polite');
  caption.innerHTML = '<span class="demo-dot"></span><span class="demo-caption-text">Real app · live demo</span>';
  chassis.insertAdjacentElement('afterend', caption);
  const captionText = caption.querySelector('.demo-caption-text');

  // Warm the lazy frames once the phone is near the screen
  const warm = () => shots.forEach(img => { img.loading = 'eager'; });

  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { captionText.textContent = 'Real app screen'; return; }

  // [caption, tapX, tapY, nextFrame] — tap happens on the current frame, then nextFrame shows
  const SCRIPT = [
    { show: 0, say: 'Home · your monthly book, hidden for privacy', hold: 2200 },
    { tap: [337, 144], show: 1, say: '1 · Tap the eye to see your book', hold: 2200 },
    { tap: [322, 345], show: 2, say: '2 · Switch to 2nd-half dues', hold: 2000 },
    { tap: [253, 345], show: 1, say: '3 · Back to 1st half', hold: 900 },
    { tap: [195, 428], show: 3, say: '3 · Open pending customers', hold: 2300 },
    { tap: [150, 160], show: 4, say: '4 · Customer detail and maturity', hold: 2600 },
    { tap: [14, 28], show: 3, say: '4 · Back', hold: 500 },
    { tap: [14, 28], show: 1, say: '5 · Home', hold: 700 },
    { tap: [195, 800], show: 5, say: '5 · Today\'s collection round', hold: 2200 },
    { tap: [36, 403], show: 6, say: '6 · Tap when paid: ₹50 in your bag', hold: 3000 },
  ];

  const RESUME_AFTER_MS = 15000;
  let paused = false, visible = true, resumeTimer = null, runId = 0;

  const wait = ms => new Promise((res, rej) => {
    const id = runId;
    setTimeout(() => (id === runId && !paused && visible) ? res() : rej('stop'), ms);
  });
  const say = t => { if (captionText) captionText.textContent = t; };
  const show = n => shots.forEach((img, i) => img.classList.toggle('active', i === n));

  async function tap(x, y) {
    const c = chassis.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    const k = b.width / 390;
    // chassis has a 10px border; absolute children are placed from the padding box
    const px = b.left - c.left - 10 + x * k;
    const py = b.top - c.top - 10 + y * k;
    finger.style.transform = `translate(${px}px, ${py}px)`;
    finger.classList.add('show');
    await wait(600);
    finger.classList.add('press');
    await wait(220);
    finger.classList.remove('press');
  }

  async function loop() {
    const id = ++runId;
    try {
      await wait(1800);
      while (id === runId) {
        for (const step of SCRIPT) {
          if (step.tap) await tap(step.tap[0], step.tap[1]);
          else finger.classList.remove('show');
          show(step.show);
          say(step.say);
          await wait(step.hold);
        }
        finger.classList.remove('show');
      }
    } catch (e) { /* stopped: paused, hidden or restarted */ }
  }

  function pause() {
    paused = true; runId++;
    finger.classList.remove('show', 'press');
    caption.classList.add('paused');
    say('Demo paused · it restarts in a few seconds');
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => { paused = false; caption.classList.remove('paused'); if (visible) loop(); }, RESUME_AFTER_MS);
  }

  ['pointerdown', 'wheel', 'keydown'].forEach(ev =>
    chassis.addEventListener(ev, e => { if (e.isTrusted) pause(); }, { passive: true }));

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      const e = entries[0];
      if (e.isIntersecting) warm();
      const v = e.isIntersecting && !document.hidden;
      if (v && !visible && !paused) { visible = true; loop(); }
      else if (!v) { visible = false; runId++; }
    }, { threshold: 0.35, rootMargin: '200px 0px' }).observe(chassis);
  } else { warm(); }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { visible = false; runId++; }
    else if (!paused) { visible = true; loop(); }
  });

  loop();
}
