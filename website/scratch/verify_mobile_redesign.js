const http = require('http');
const fs = require('fs');

function getWsUrl() {
  return new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9222/json/list', (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const list = JSON.parse(data);
          const page = list.find(p => p.type === 'page');
          if (page && page.webSocketDebuggerUrl) resolve(page.webSocketDebuggerUrl);
          else reject(new Error('No page found'));
        } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

function sendCommand(ws, method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = Math.floor(Math.random() * 1000000);
    const handler = (evt) => {
      const msg = JSON.parse(evt.data);
      if (msg.id === id) {
        ws.removeEventListener('message', handler);
        if (msg.error) reject(msg.error);
        else resolve(msg.result);
      }
    };
    ws.addEventListener('message', handler);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function run() {
  const wsUrl = await getWsUrl();
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve) => ws.addEventListener('open', resolve));

  // 1. Test 390px Viewport (iPhone 14/15/16)
  console.log('Testing 390px Viewport...');
  await sendCommand(ws, 'Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true
  });

  await sendCommand(ws, 'Page.navigate', { url: 'http://localhost:4242/?t=' + Date.now() });
  await new Promise(r => setTimeout(r, 2000));

  // Check overflow on 390px
  const check390 = await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const docW = document.documentElement.offsetWidth;
      const bodyW = document.body.scrollWidth;
      const winW = window.innerWidth;
      const headerCta = document.querySelector('.header-cta-btn');
      const ctaDisplay = headerCta ? window.getComputedStyle(headerCta).display : 'none';
      const fabWa = document.querySelector('.fab-whatsapp');
      const fabRect = fabWa ? fabWa.getBoundingClientRect() : null;
      return { docW, bodyW, winW, ctaDisplay, fabWidth: fabRect ? fabRect.width : 0, fabHeight: fabRect ? fabRect.height : 0 };
    })()`,
    returnByValue: true
  });
  console.log('390px Metrics:', check390.result.value);

  // Capture Hero 390px screenshot
  const shotHero390 = await sendCommand(ws, 'Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('website/mobile_hero_verified_390.png', Buffer.from(shotHero390.data, 'base64'));
  console.log('Saved website/mobile_hero_verified_390.png');

  // Open mobile menu drawer and capture
  await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const btn = document.querySelector('.menu-toggle');
      if (btn) btn.click();
    })()`
  });
  await new Promise(r => setTimeout(r, 600));
  const shotDrawer = await sendCommand(ws, 'Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('website/mobile_drawer_open_390.png', Buffer.from(shotDrawer.data, 'base64'));
  console.log('Saved website/mobile_drawer_open_390.png');

  // Close mobile drawer
  await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const btn = document.querySelector('.menu-toggle');
      if (btn) btn.click();
    })()`
  });
  await new Promise(r => setTimeout(r, 500));

  // Scroll to calculator
  await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const el = document.getElementById('calculator');
      if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
    })()`
  });
  await new Promise(r => setTimeout(r, 600));
  const shotCalc = await sendCommand(ws, 'Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('website/mobile_calc_verified_390.png', Buffer.from(shotCalc.data, 'base64'));
  console.log('Saved website/mobile_calc_verified_390.png');

  // Scroll to pricing & ROI
  await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const el = document.getElementById('pricing');
      if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
    })()`
  });
  await new Promise(r => setTimeout(r, 600));
  const shotPricing = await sendCommand(ws, 'Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('website/mobile_pricing_roi_390.png', Buffer.from(shotPricing.data, 'base64'));
  console.log('Saved website/mobile_pricing_roi_390.png');

  // 2. Test 360px Viewport (Budget Android phone, e.g. Samsung Galaxy M/Redmi)
  console.log('Testing 360px Viewport...');
  await sendCommand(ws, 'Emulation.setDeviceMetricsOverride', {
    width: 360,
    height: 800,
    deviceScaleFactor: 2,
    mobile: true
  });

  await sendCommand(ws, 'Page.navigate', { url: 'http://localhost:4242/?t=' + Date.now() });
  await new Promise(r => setTimeout(r, 2000));

  const check360 = await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const docW = document.documentElement.offsetWidth;
      const bodyW = document.body.scrollWidth;
      const winW = window.innerWidth;
      return { docW, bodyW, winW };
    })()`,
    returnByValue: true
  });
  console.log('360px Metrics:', check360.result.value);

  const shotHero360 = await sendCommand(ws, 'Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('website/mobile_hero_verified_360.png', Buffer.from(shotHero360.data, 'base64'));
  console.log('Saved website/mobile_hero_verified_360.png');

  ws.close();
}

run().catch(console.error);
