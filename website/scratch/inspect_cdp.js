const http = require('http');

async function queryCDP() {
  const targets = await new Promise((resolve, reject) => {
    http.get('http://localhost:9222/json', (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });

  const pageTarget = targets.find(t => t.type === 'page' && t.url.includes('4242'));
  if (!pageTarget) {
    console.error('No page target found');
    return;
  }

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

  // Evaluate script to inspect page overflow and layout at various viewport widths
  const evalResult = await send('Runtime.evaluate', {
    expression: `
      (() => {
        const docWidth = document.documentElement.clientWidth;
        const scrollW = document.documentElement.scrollWidth;
        const bodyScrollW = document.body.scrollWidth;
        const winW = window.innerWidth;

        // Check overflowing elements
        const overflowElements = [];
        const all = document.querySelectorAll('*');
        for (const el of all) {
          const rect = el.getBoundingClientRect();
          if (rect.right > winW + 1) {
            overflowElements.push({
              tag: el.tagName,
              id: el.id,
              className: el.className,
              rect: { left: rect.left, right: rect.right, width: rect.width },
              parent: el.parentElement ? { tag: el.parentElement.tagName, class: el.parentElement.className } : null
            });
          }
        }

        // Also check .how-section and .steps-timeline specifically
        const howSec = document.querySelector('.how-section');
        const stepsTimeline = document.querySelector('.steps-timeline');
        const cards = Array.from(document.querySelectorAll('.step-card')).map((c, i) => {
          const r = c.getBoundingClientRect();
          return { i, left: r.left, right: r.right, width: r.width };
        });

        return {
          winW,
          docWidth,
          scrollW,
          bodyScrollW,
          overflowCount: overflowElements.length,
          topOverflowElements: overflowElements.slice(0, 10),
          cards,
          timelineRect: stepsTimeline ? stepsTimeline.getBoundingClientRect() : null
        };
      })()
    `,
    returnByValue: true
  });

  console.log('Result:', JSON.stringify(evalResult.result.value, null, 2));
  ws.close();
}

queryCDP().catch(console.error);
