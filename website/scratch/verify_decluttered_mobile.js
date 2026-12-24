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

  // 1. Test 390px Viewport
  console.log('Testing 390px Viewport...');
  await sendCommand(ws, 'Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true
  });

  await sendCommand(ws, 'Page.navigate', { url: 'http://localhost:4242/?t=' + Date.now() });
  await new Promise(r => setTimeout(r, 2000));

  const initialCheck = await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const docW = document.documentElement.offsetWidth;
      const bodyW = document.body.scrollWidth;
      const winW = window.innerWidth;
      const fabWa = document.querySelector('.fab-whatsapp');
      const fabStyle = fabWa ? window.getComputedStyle(fabWa) : null;
      const telemetry = document.querySelector('.hero-telemetry-ribbon');
      const chips = document.querySelectorAll('.hero-chip-card');
      return {
        docW, bodyW, winW,
        fabOpacity: fabStyle ? fabStyle.opacity : null,
        fabPointerEvents: fabStyle ? fabStyle.pointerEvents : null,
        telemetryPresent: !!telemetry,
        chipsCount: chips.length
      };
    })()`,
    returnByValue: true
  });
  console.log('390px Initial Metrics (at top):', initialCheck.result.value);

  // Capture Hero 390px
  const shotHero390 = await sendCommand(ws, 'Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('website/mobile_decluttered_hero_390.png', Buffer.from(shotHero390.data, 'base64'));
  console.log('Saved website/mobile_decluttered_hero_390.png');

  // Scroll down 600px and check FAB visibility
  await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      window.scrollTo(0, 600);
    })()`
  });
  await new Promise(r => setTimeout(r, 500));

  const scrolledCheck = await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const fabWa = document.querySelector('.fab-whatsapp');
      const fabStyle = fabWa ? window.getComputedStyle(fabWa) : null;
      return {
        scrollY: window.scrollY,
        fabOpacity: fabStyle ? fabStyle.opacity : null,
        fabPointerEvents: fabStyle ? fabStyle.pointerEvents : null
      };
    })()`,
    returnByValue: true
  });
  console.log('390px Scrolled Metrics (after scroll):', scrolledCheck.result.value);

  const shotScrolled390 = await sendCommand(ws, 'Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('website/mobile_scrolled_fab_390.png', Buffer.from(shotScrolled390.data, 'base64'));
  console.log('Saved website/mobile_scrolled_fab_390.png');

  // 2. Test 360px Viewport (Budget Android phone)
  console.log('Testing 360px Viewport...');
  await sendCommand(ws, 'Emulation.setDeviceMetricsOverride', {
    width: 360,
    height: 800,
    deviceScaleFactor: 2,
    mobile: true
  });

  await sendCommand(ws, 'Page.navigate', { url: 'http://localhost:4242/?t=' + Date.now() });
  await new Promise(r => setTimeout(r, 2000));

  const shotHero360 = await sendCommand(ws, 'Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('website/mobile_decluttered_hero_360.png', Buffer.from(shotHero360.data, 'base64'));
  console.log('Saved website/mobile_decluttered_hero_360.png');

  ws.close();
}

run().catch(console.error);
