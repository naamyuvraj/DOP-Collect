const http = require('http');
const fs = require('fs');

async function findExactMatch() {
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

  // Reload ignoring cache
  await send('Page.reload', { ignoreCache: true });
  await new Promise(r => setTimeout(r, 800));

  for (let w = 1050; w <= 1250; w += 50) {
    await send('Emulation.setDeviceMetricsOverride', {
      width: w,
      height: 750,
      deviceScaleFactor: 2, // Retina!
      mobile: false
    });
    await new Promise(r => setTimeout(r, 150));
    await send('Runtime.evaluate', {
      expression: `document.getElementById('how-it-works').scrollIntoView();`
    });
    await new Promise(r => setTimeout(r, 150));
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(`website/match_${w}.png`, Buffer.from(shot.data, 'base64'));
  }

  ws.close();
}

findExactMatch().catch(console.error);
