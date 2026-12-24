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

  // 390px mobile view
  await sendCommand(ws, 'Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true
  });

  await sendCommand(ws, 'Page.navigate', { url: 'http://localhost:4242/?t=' + Date.now() });
  await new Promise(r => setTimeout(r, 2000));

  // Check prompt chip dimensions
  const metrics = await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const widget = document.querySelector('.ai-interactive-widget');
      if (widget) widget.scrollIntoView({ behavior: 'instant', block: 'center' });
      const chips = Array.from(document.querySelectorAll('.prompt-chip'));
      return chips.map(c => {
        const r = c.getBoundingClientRect();
        const cs = window.getComputedStyle(c);
        return {
          text: c.textContent.trim(),
          width: Math.round(r.width),
          height: Math.round(r.height),
          whiteSpace: cs.whiteSpace,
          flexShrink: cs.flexShrink,
          borderRadius: cs.borderRadius
        };
      });
    })()`,
    returnByValue: true
  });
  console.log('Prompt Chips Metrics:', metrics.result.value);

  await new Promise(r => setTimeout(r, 500));

  // Capture screenshot of the widget
  const shot = await sendCommand(ws, 'Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('website/verify_prompt_chips_fixed.png', Buffer.from(shot.data, 'base64'));
  console.log('Saved website/verify_prompt_chips_fixed.png');

  ws.close();
}

run().catch(console.error);
