const http = require('http');
const fs = require('fs');

async function testWidths() {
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

  // Force reload bypassing cache
  await send('Page.reload', { ignoreCache: true });
  await new Promise(r => setTimeout(r, 1000));

  const widths = [1024, 1100, 1150, 1200, 1250, 1280, 1366, 1440];

  for (const w of widths) {
    await send('Emulation.setDeviceMetricsOverride', {
      width: w,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false
    });
    await new Promise(r => setTimeout(r, 200));

    const evalResult = await send('Runtime.evaluate', {
      expression: `
        (() => {
          const docW = document.documentElement.clientWidth;
          const scrollW = document.documentElement.scrollWidth;
          const winW = window.innerWidth;

          const overflows = [];
          for (const el of document.querySelectorAll('*')) {
            const r = el.getBoundingClientRect();
            if (r.right > winW + 1) {
              overflows.push({
                tag: el.tagName,
                cls: (el.className || '').toString().slice(0, 40),
                right: Math.round(r.right),
                width: Math.round(r.width)
              });
            }
          }

          const cards = Array.from(document.querySelectorAll('.step-card')).map((c, i) => {
            const r = c.getBoundingClientRect();
            return {
              i: i + 1,
              left: Math.round(r.left),
              right: Math.round(r.right),
              width: Math.round(r.width),
              overflow: r.right > winW
            };
          });

          return {
            w: winW,
            docW,
            scrollW,
            hasHorizontalScroll: scrollW > winW,
            overflowCount: overflows.length,
            overflowSample: overflows.slice(0, 3),
            cards
          };
        })()
      `,
      returnByValue: true
    });

    console.log('Width ' + w + ':', JSON.stringify(evalResult.result.value, null, 2));

    if (w === 1200 || w === 1280) {
      // scroll to #how-it-works and screenshot
      await send('Runtime.evaluate', {
        expression: `document.getElementById('how-it-works').scrollIntoView();`
      });
      await new Promise(r => setTimeout(r, 300));
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(`website/how_it_works_${w}.png`, Buffer.from(shot.data, 'base64'));
    }
  }

  ws.close();
}

testWidths().catch(console.error);
