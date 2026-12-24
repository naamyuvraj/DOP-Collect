const http = require('http');

function getWsUrl() {
  return new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9222/json/list', (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const list = JSON.parse(data);
          const page = list.find(p => p.type === 'page');
          if (page && page.webSocketDebuggerUrl) {
            resolve(page.webSocketDebuggerUrl);
          } else {
            http.get('http://127.0.0.1:9222/json/new?http://localhost:4242/', (newRes) => {
              let newData = '';
              newRes.on('data', chunk => newData += chunk);
              newRes.on('end', () => {
                const newPage = JSON.parse(newData);
                resolve(newPage.webSocketDebuggerUrl);
              });
            });
          }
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

  const overflowCheck = await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const docWidth = document.documentElement.offsetWidth;
      const bodyWidth = document.body.scrollWidth;
      const elements = Array.from(document.querySelectorAll('*'));
      const overflowing = [];
      for (const el of elements) {
        const rect = el.getBoundingClientRect();
        if (rect.right > window.innerWidth + 1) {
          overflowing.push({
            tag: el.tagName,
            id: el.id,
            className: typeof el.className === 'string' ? el.className : '',
            right: Math.round(rect.right),
            width: Math.round(rect.width)
          });
        }
      }
      return { docWidth, bodyWidth, windowWidth: window.innerWidth, overflowing: overflowing.slice(0, 25) };
    })()`,
    returnByValue: true
  });

  console.log('Mobile 390px Overflow Check:', JSON.stringify(overflowCheck.result.value, null, 2));

  // Capture viewport screenshot (top / hero)
  const heroScreenshot = await sendCommand(ws, 'Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: false
  });
  require('fs').writeFileSync('website/mobile_hero_top.png', Buffer.from(heroScreenshot.data, 'base64'));
  console.log('Saved website/mobile_hero_top.png');

  ws.close();
}

run().catch(console.error);
