const http = require('http');
const fs = require('fs');

async function captureHandsetScreens() {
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

  await send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 950,
    deviceScaleFactor: 2,
    mobile: false
  });
  await new Promise(r => setTimeout(r, 200));

  // 1. Capture Handset Chassis with Ramesh Account Popup OPEN
  const chassisBox = await send('Runtime.evaluate', {
    expression: `
      (() => {
        const el = document.querySelector('.handset-chassis');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left - 20, y: r.top - 20, width: r.width + 40, height: r.height + 40 };
      })()
    `,
    returnByValue: true
  });

  console.log('Chassis box:', chassisBox.result.value);

  if (chassisBox.result.value) {
    const box = chassisBox.result.value;
    const shotOpen = await send('Page.captureScreenshot', {
      format: 'png',
      clip: { x: Math.max(0, box.x), y: Math.max(0, box.y), width: box.width, height: box.height, scale: 1 }
    });
    fs.writeFileSync('website/handset_acc_popup_open.png', Buffer.from(shotOpen.data, 'base64'));
    console.log('Saved website/handset_acc_popup_open.png');
  }

  // 2. Click step sheet term to 6 years and take a test
  await send('Runtime.evaluate', {
    expression: `stepSheetTerm(1);`
  });
  await new Promise(r => setTimeout(r, 100));

  // 3. Test Sunita Patil popup
  await send('Runtime.evaluate', {
    expression: `openHeroAccountSheet('Sunita Patil');`
  });
  await new Promise(r => setTimeout(r, 150));
  if (chassisBox.result.value) {
    const box = chassisBox.result.value;
    const shotSunita = await send('Page.captureScreenshot', {
      format: 'png',
      clip: { x: Math.max(0, box.x), y: Math.max(0, box.y), width: box.width, height: box.height, scale: 1 }
    });
    fs.writeFileSync('website/handset_sunita_popup.png', Buffer.from(shotSunita.data, 'base64'));
    console.log('Saved website/handset_sunita_popup.png');
  }

  // 4. Close popup to show underlying raw dashboard
  await send('Runtime.evaluate', {
    expression: `toggleHeroAccountSheet();`
  });
  await new Promise(r => setTimeout(r, 400));
  if (chassisBox.result.value) {
    const box = chassisBox.result.value;
    const shotClosed = await send('Page.captureScreenshot', {
      format: 'png',
      clip: { x: Math.max(0, box.x), y: Math.max(0, box.y), width: box.width, height: box.height, scale: 1 }
    });
    fs.writeFileSync('website/handset_dash_closed.png', Buffer.from(shotClosed.data, 'base64'));
    console.log('Saved website/handset_dash_closed.png');
  }

  // 5. Restore Ramesh open by default
  await send('Runtime.evaluate', {
    expression: `
      openHeroAccountSheet('Ramesh Kumar');
    `
  });
  await new Promise(r => setTimeout(r, 200));

  // Capture hero section
  const heroBox = await send('Runtime.evaluate', {
    expression: `
      (() => {
        const el = document.querySelector('.hero-section');
        const r = el.getBoundingClientRect();
        return { x: r.left, y: r.top, width: r.width, height: r.height };
      })()
    `,
    returnByValue: true
  });
  if (heroBox.result.value) {
    const box = heroBox.result.value;
    const shotHero = await send('Page.captureScreenshot', {
      format: 'png',
      clip: { x: Math.max(0, box.x), y: Math.max(0, box.y), width: box.width, height: box.height, scale: 1 }
    });
    fs.writeFileSync('website/hero_with_acc_popup.png', Buffer.from(shotHero.data, 'base64'));
    console.log('Saved website/hero_with_acc_popup.png');
  }

  ws.close();
}

captureHandsetScreens().catch(console.error);
