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

  await sendCommand(ws, 'Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true
  });

  await sendCommand(ws, 'Page.navigate', { url: 'http://localhost:4242/?t=' + Date.now() });
  await new Promise(r => setTimeout(r, 2000));

  const sections = [
    { id: 'hero-phone', selector: '.hero-visual' },
    { id: 'stats', selector: '.proof-bar' },
    { id: 'khata', selector: '#khata' },
    { id: 'how', selector: '#how-it-works' },
    { id: 'features', selector: '#features' },
    { id: 'ai', selector: '#ai' },
    { id: 'security', selector: '#security' },
    { id: 'calculator', selector: '#calculator' },
    { id: 'pricing', selector: '#pricing' },
    { id: 'faq', selector: '#faq' },
    { id: 'footer', selector: '.site-footer' }
  ];

  for (const sec of sections) {
    const res = await sendCommand(ws, 'Runtime.evaluate', {
      expression: `(() => {
        const el = document.querySelector('${sec.selector}');
        if (!el) return null;
        el.scrollIntoView({ behavior: 'instant', block: 'start' });
        const r = el.getBoundingClientRect();
        return { top: r.top, left: r.left, width: r.width, height: r.height, y: window.scrollY };
      })()`,
      returnByValue: true
    });

    await new Promise(r => setTimeout(r, 500));

    const shot = await sendCommand(ws, 'Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false
    });
    fs.writeFileSync(`website/mobile_sec_${sec.id}.png`, Buffer.from(shot.data, 'base64'));
    console.log(`Captured mobile_sec_${sec.id}.png`, res.result.value);
  }

  // Also test opening the mobile navigation menu
  await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      window.scrollTo(0, 0);
      const btn = document.querySelector('.menu-toggle');
      if (btn) btn.click();
    })()`
  });
  await new Promise(r => setTimeout(r, 600));
  const navShot = await sendCommand(ws, 'Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('website/mobile_nav_drawer.png', Buffer.from(navShot.data, 'base64'));
  console.log('Captured mobile_nav_drawer.png');

  ws.close();
}

run().catch(console.error);
