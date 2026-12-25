// DOP Collect website script: FAQ, mobile menu, header state, the
// details form (opens WhatsApp) and the hero phone demo. Every function
// checks for its elements first, because all pages share this file.

// ---------------------------------------------------------------------------
// FAQ accordion (keyboard accessible)
// ---------------------------------------------------------------------------
function initFaq() {
  const items = document.querySelectorAll('.faq-item');
  items.forEach(item => {
    const q = item.querySelector('.faq-question');
    if (!q) return;
    q.setAttribute('role', 'button');
    q.setAttribute('tabindex', '0');
    q.setAttribute('aria-expanded', item.classList.contains('active') ? 'true' : 'false');
    const toggle = () => {
      const wasOpen = item.classList.contains('active');
      items.forEach(other => {
        other.classList.remove('active');
        other.querySelector('.faq-question')?.setAttribute('aria-expanded', 'false');
      });
      if (!wasOpen) {
        item.classList.add('active');
        q.setAttribute('aria-expanded', 'true');
      }
    };
    q.addEventListener('click', toggle);
    q.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
    });
  });
}

// ---------------------------------------------------------------------------
// Mobile menu
// ---------------------------------------------------------------------------
function initMobileMenu() {
  const toggle = document.querySelector('.menu-toggle');
  const nav = document.querySelector('.nav-links');
  if (!toggle || !nav) return;
  const ham = toggle.querySelector('.icon-hamburger');
  const close = toggle.querySelector('.icon-close');

  const setOpen = open => {
    nav.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (ham) ham.style.display = open ? 'none' : 'block';
    if (close) close.style.display = open ? 'block' : 'none';
    document.body.style.overflow = open ? 'hidden' : '';
  };

  toggle.addEventListener('click', e => { e.stopPropagation(); setOpen(!nav.classList.contains('open')); });
  nav.querySelectorAll('a, button').forEach(el => el.addEventListener('click', () => setOpen(false)));
  document.addEventListener('click', e => {
    if (nav.classList.contains('open') && !nav.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setOpen(false); });
}

// ---------------------------------------------------------------------------
// Header shadow, WhatsApp button on mobile, and the active nav link
// ---------------------------------------------------------------------------
function initScrollEffects() {
  const header = document.getElementById('site-header');
  const fab = document.querySelector('.fab-whatsapp');
  const links = document.querySelectorAll('.nav-link[href^="#"]');
  const sections = document.querySelectorAll('main section[id]');

  const update = () => {
    const y = window.scrollY;
    if (header) header.classList.toggle('scrolled', y > 40);
    if (fab) fab.classList.toggle('fab-visible', window.innerWidth > 768 || y > 420);

    let current = '';
    sections.forEach(sec => {
      if (y >= sec.offsetTop - 120 && y < sec.offsetTop - 120 + sec.offsetHeight) current = sec.id;
    });
    links.forEach(link => link.classList.toggle('active-scroll', current !== '' && link.getAttribute('href') === '#' + current));
  };

  update();
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update, { passive: true });
}

// ---------------------------------------------------------------------------
// Details form: builds a WhatsApp message from the fields and opens it.
// Nothing is sent from the website itself.
// ---------------------------------------------------------------------------
function initForms() {
  document.querySelectorAll('form[data-demo-form]').forEach(form => {
    form.addEventListener('submit', e => {
      e.preventDefault();
      const val = name => (form.querySelector(`[name="${name}"]`)?.value || '').trim();
      const parts = ['Namaste DEEE Solutions! I am an India Post agent and want to join the DOP Collect pilot.'];
      if (val('name')) parts.push(`Name: ${val('name')}`);
      if (val('phone')) parts.push(`Mobile: ${val('phone')}`);
      if (val('region')) parts.push(`Post office / town: ${val('region')}`);
      if (val('agency_type')) parts.push(`Agency: ${val('agency_type')}`);
      if (val('accounts')) parts.push(`Accounts: ${val('accounts')}`);
      if (val('message')) parts.push(`Note: ${val('message')}`);
      const url = 'https://wa.me/919153471582?text=' + encodeURIComponent(parts.join('\n'));

      // window.open returns null when 'noopener' is passed, so drop opener by hand
      const win = window.open(url, '_blank');
      if (win) win.opener = null;
      let note = form.querySelector('.form-sent-note');
      if (!note) {
        note = document.createElement('p');
        note.className = 'form-sent-note';
        note.setAttribute('role', 'status');
        form.appendChild(note);
      }
      note.textContent = '';
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = 'open WhatsApp';
      note.append(win ? 'WhatsApp opened in a new tab. If it did not, ' : 'Your browser blocked the new tab. Please ', link, '.');
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initFaq();
  initMobileMenu();
  initScrollEffects();
  initForms();
  initHeroAutoDemo();
});

// ============================================================================
// Hero phone auto-demo (real app screenshots)
// The phone shows real DOP Collect screens (Flutter build, sample data). The
// demo steps through them with a "finger" dot over the exact spot that is
// tapped in the app. Tap coordinates are in the screenshots' 390x844 space.
// Any real tap/scroll on the phone pauses it; it resumes after 15s idle.
// Skipped for visitors who ask for reduced motion.
// ============================================================================
function initHeroAutoDemo() {
  const chassis = document.querySelector('.handset-chassis');
  const wrapper = document.querySelector('.hero-workstation-wrapper');
  const box = document.getElementById('app-shots');
  if (!chassis || !wrapper || !box) return;
  const shots = [...box.querySelectorAll('.app-shot')];
  if (!shots.length) return;

  const finger = document.createElement('div');
  finger.className = 'demo-finger';
  finger.setAttribute('aria-hidden', 'true');
  chassis.appendChild(finger);

  const caption = document.createElement('div');
  caption.className = 'demo-caption';
  caption.setAttribute('aria-live', 'polite');
  caption.innerHTML = '<span class="demo-dot"></span><span class="demo-caption-text">Real app · live demo</span>';
  chassis.insertAdjacentElement('afterend', caption);
  const captionText = caption.querySelector('.demo-caption-text');

  // Warm the lazy frames once the phone is near the screen
  const warm = () => shots.forEach(img => { img.loading = 'eager'; });

  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { captionText.textContent = 'Real app screen'; return; }

  // [caption, tapX, tapY, nextFrame] — tap happens on the current frame, then nextFrame shows
  const SCRIPT = [
    { show: 0, say: 'Home · your monthly book, hidden for privacy', hold: 2200 },
    { tap: [337, 144], show: 1, say: '1 · Tap the eye to see your book', hold: 2200 },
    { tap: [322, 345], show: 2, say: '2 · Switch to 2nd-half dues', hold: 2000 },
    { tap: [253, 345], show: 1, say: '3 · Back to 1st half', hold: 900 },
    { tap: [195, 428], show: 3, say: '3 · Open pending customers', hold: 2300 },
    { tap: [150, 160], show: 4, say: '4 · Customer detail and maturity', hold: 2600 },
    { tap: [14, 28], show: 3, say: '4 · Back', hold: 500 },
    { tap: [14, 28], show: 1, say: '5 · Home', hold: 700 },
    { tap: [195, 800], show: 5, say: '5 · Today\'s collection round', hold: 2200 },
    { tap: [36, 403], show: 6, say: '6 · Tap when paid: ₹50 in your bag', hold: 3000 },
  ];

  const RESUME_AFTER_MS = 15000;
  let paused = false, visible = true, resumeTimer = null, runId = 0;

  const wait = ms => new Promise((res, rej) => {
    const id = runId;
    setTimeout(() => (id === runId && !paused && visible) ? res() : rej('stop'), ms);
  });
  const say = t => { if (captionText) captionText.textContent = t; };
  const show = n => shots.forEach((img, i) => img.classList.toggle('active', i === n));

  async function tap(x, y) {
    const c = chassis.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    const k = b.width / 390;
    // chassis has a 10px border; absolute children are placed from the padding box
    const px = b.left - c.left - 10 + x * k;
    const py = b.top - c.top - 10 + y * k;
    finger.style.transform = `translate(${px}px, ${py}px)`;
    finger.classList.add('show');
    await wait(600);
    finger.classList.add('press');
    await wait(220);
    finger.classList.remove('press');
  }

  async function loop() {
    const id = ++runId;
    try {
      await wait(1800);
      while (id === runId) {
        for (const step of SCRIPT) {
          if (step.tap) await tap(step.tap[0], step.tap[1]);
          else finger.classList.remove('show');
          show(step.show);
          say(step.say);
          await wait(step.hold);
        }
        finger.classList.remove('show');
      }
    } catch (e) { /* stopped: paused, hidden or restarted */ }
  }

  function pause() {
    paused = true; runId++;
    finger.classList.remove('show', 'press');
    caption.classList.add('paused');
    say('Demo paused · it restarts in a few seconds');
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => { paused = false; caption.classList.remove('paused'); if (visible) loop(); }, RESUME_AFTER_MS);
  }

  ['pointerdown', 'wheel', 'keydown'].forEach(ev =>
    chassis.addEventListener(ev, e => { if (e.isTrusted) pause(); }, { passive: true }));

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      const e = entries[0];
      if (e.isIntersecting) warm();
      const v = e.isIntersecting && !document.hidden;
      if (v && !visible && !paused) { visible = true; loop(); }
      else if (!v) { visible = false; runId++; }
    }, { threshold: 0.35, rootMargin: '200px 0px' }).observe(chassis);
  } else { warm(); }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { visible = false; runId++; }
    else if (!paused) { visible = true; loop(); }
  });

  loop();
}
