const http = require('http');
const fs = require('fs');

async function auditSite() {
  const targets = await new Promise((resolve, reject) => {
    http.get('http://localhost:9222/json', (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });

  const pageTarget = targets.find(t => t.type === 'page' && t.url.includes('4242'));
  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((resolve) => ws.onopen = resolve);

  let msgId = 1;
  function send(method, params = {}) {
    return new Promise((resolve) => {
      const id = msgId++;
      const handler = (evt) => {
        const msg = JSON.parse(evt.data);
        if (msg.id === id) {
          ws.removeEventListener('message', handler);
          resolve(msg.result);
        }
      };
      ws.addEventListener('message', handler);
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  await send('Page.reload', { ignoreCache: true });
  await new Promise(r => setTimeout(r, 800));

  console.log('--- Testing Widget Interactions ---');
  const widgetTests = await send('Runtime.evaluate', {
    expression: `
      (() => {
        const results = {};

        // 1. Eye toggle
        const eyeBtn = document.getElementById('hero-eye-toggle');
        const focalAmt = document.getElementById('hero-focal-amount');
        if (eyeBtn && focalAmt) {
          const initial = focalAmt.textContent;
          eyeBtn.click();
          const toggled = focalAmt.textContent;
          eyeBtn.click();
          const restored = focalAmt.textContent;
          results.eyeToggle = { working: initial !== toggled && initial === restored, initial, toggled };
        }

        // 2. Fortnight buttons
        const fortnightBtns = document.querySelectorAll('.hero-fortnight-btn');
        if (fortnightBtns.length >= 2) {
          fortnightBtns[1].click();
          const secondActive = fortnightBtns[1].classList.contains('active');
          fortnightBtns[0].click();
          const firstActive = fortnightBtns[0].classList.contains('active');
          results.fortnightTabs = { working: secondActive && firstActive };
        }

        // 3. Khata customer switcher
        const custBtns = document.querySelectorAll('.cust-tab-btn');
        const khataName = document.getElementById('khata-cust-name');
        if (custBtns.length >= 3 && khataName) {
          custBtns[1].click(); // Priya
          const priyaName = khataName.textContent;
          custBtns[2].click(); // Sunita
          const sunitaName = khataName.textContent;
          custBtns[0].click(); // Ramesh
          const rameshName = khataName.textContent;
          results.khataCustPicker = {
            working: priyaName.includes('Priya') && sunitaName.includes('Sunita') && rameshName.includes('Ramesh'),
            priyaName, sunitaName, rameshName
          };
        }

        // 4. Khata calendar click
        const days = document.querySelectorAll('.cal-day-cell');
        const monthSumEl = document.getElementById('khata-month-sum');
        if (days.length > 0 && monthSumEl) {
          const initialSum = monthSumEl.textContent;
          // Click day 12
          days[11].click();
          const newSum = monthSumEl.textContent;
          results.calendarClick = { working: initialSum !== newSum, initialSum, newSum };
        }

        // 5. AI Prompt chips
        const promptChips = document.querySelectorAll('.prompt-chip');
        const transcript = document.getElementById('chat-transcript');
        if (promptChips.length > 0 && transcript) {
          const initialCount = transcript.children.length;
          promptChips[0].click();
          const newCount = transcript.children.length;
          results.aiPromptChips = { working: newCount > initialCount, initialCount, newCount };
        }

        // 6. Calculator tab switch
        const calcTabs = document.querySelectorAll('.scheme-btn');
        const calcTitle = document.getElementById('calc-scheme-name');
        if (calcTabs.length >= 2 && calcTitle) {
          calcTabs[1].click(); // MIS
          const misTitle = calcTitle.textContent;
          calcTabs[0].click(); // RD
          const rdTitle = calcTitle.textContent;
          results.calculator = { working: misTitle !== rdTitle, misTitle, rdTitle };
        }

        // 7. Demo modal
        const demoBtns = document.querySelectorAll('[data-open-demo]');
        const modal = document.getElementById('demo-modal');
        if (demoBtns.length > 0 && modal) {
          demoBtns[0].click();
          const isOpen = modal.classList.contains('open');
          const closeBtn = modal.querySelector('.modal-close, [data-close-modal]');
          if (closeBtn) closeBtn.click();
          const isClosed = !modal.classList.contains('open');
          results.demoModal = { working: isOpen && isClosed };
        }

        return results;
      })()
    `,
    returnByValue: true
  });

  console.log('Widget Test Results:', JSON.stringify(widgetTests.result.value, null, 2));

  // Capture clean screenshots at 1440, 1200, 1024, 768, 390
  const screenTests = [
    { name: 'desktop_1440', w: 1440, h: 900 },
    { name: 'laptop_1200', w: 1200, h: 800 },
    { name: 'tablet_1024', w: 1024, h: 768 },
    { name: 'mobile_768', w: 768, h: 900 },
    { name: 'mobile_390', w: 390, h: 844 }
  ];

  for (const st of screenTests) {
    await send('Emulation.setDeviceMetricsOverride', {
      width: st.w,
      height: st.h,
      deviceScaleFactor: 2,
      mobile: st.w <= 768
    });
    await new Promise(r => setTimeout(r, 150));

    // Scroll to #how-it-works
    await send('Runtime.evaluate', {
      expression: `document.getElementById('how-it-works').scrollIntoView();`
    });
    await new Promise(r => setTimeout(r, 200));

    const shot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(`website/verified_${st.name}.png`, Buffer.from(shot.data, 'base64'));
    console.log(`Saved website/verified_${st.name}.png`);
  }

  // Also capture hero on desktop
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 2,
    mobile: false
  });
  await send('Runtime.evaluate', {
    expression: `window.scrollTo(0, 0);`
  });
  await new Promise(r => setTimeout(r, 200));
  const heroShot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('website/verified_hero_1440.png', Buffer.from(heroShot.data, 'base64'));
  console.log('Saved website/verified_hero_1440.png');

  ws.close();
}

auditSite().catch(console.error);
