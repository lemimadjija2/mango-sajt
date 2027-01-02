/* ---------- FORM ----------
   Messages go to this Make.com webhook, and from there to the Google Sheet. If it is ever emptied, visitors are told to call instead. */
const FORM_ENDPOINT = 'https://hook.eu1.make.com/h2n5nwapc5ld6w1x6hh109amt069trsr';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (p, a, b) => { const t = clamp((p - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ROOT = new URL(document.documentElement.dataset.root, location.href).href, PAGE = document.documentElement.dataset.page;
const ARRIVED = {url: location.href, at: Date.now()}; /* kept because the language switch drops the ad labels from the address */

/* full addresses, so pictures further down still load after the language switch changes the page address */
$$('img[loading=lazy]').forEach(i => i.setAttribute('src', i.src)); $('link[rel=icon]').href = ROOT + 'assets/mark.svg';

/* ---------- words ---------- */
const WORDS = window.MANGO_WORDS, held = $('#held'), reply = $('#reply');
let T = WORDS[PAGE], replyKey = null;
function split(el, text){
  const words = text.split(' ');
  el.textContent = ''; el.classList.toggle('long', text.length > 70); /* a long line gets a slightly smaller size */
  const full = document.createElement('span'); full.className = 'sr'; full.textContent = text;
  const vis = document.createElement('span'); vis.setAttribute('aria-hidden', 'true');
  words.forEach((w, i) => {
    const s = document.createElement('span'); s.className = 'w'; s.textContent = w;
    s.style.setProperty('--th', (i / words.length * .62).toFixed(3));
    s.style.setProperty('--sx', (i % 2 ? 46 : -46) + 'px');
    vis.append(s, /\.$/.test(w) && i < words.length - 1 ? document.createElement('br') : ' ');
  });
  el.append(full, vis);
}
function setLang(l, save){
  T = WORDS[l];
  document.documentElement.lang = l === 'sr' ? 'sr-Latn' : 'en';
  document.title = T.title; $('meta[name=description]').content = T.desc;
  $$('[data-i]').forEach(e => { const t = T[e.dataset.i]; 'split' in e.dataset ? split(e, t) : e.textContent = t; });
  $$('[data-ia]').forEach(e => e.setAttribute('aria-label', T[e.dataset.ia]));
  $$('[data-ip]').forEach(e => { e.placeholder = T[e.dataset.ip]; });
  $$('[data-ialt]').forEach(e => { e.alt = T[e.dataset.ialt]; });
  $$('[data-privacy]').forEach(a => { a.href = ROOT + (l === 'en' ? 'en/privacy/' : 'privatnost/'); });
  $$('.lang button').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === l));
  if (held.textContent) held.textContent = T.held;
  if (replyKey) reply.textContent = T[replyKey];
  $$('.err').forEach(e => { if (e.dataset.key) e.textContent = T[e.dataset.key]; });
  if (save) try { localStorage.setItem('mango-lang', l); } catch {}
  /* keep the address honest, so a copied link opens in the language being read */
  try { const u = ROOT + (l === 'en' ? 'en/' : ''); if (location.protocol !== 'file:' && location.href.split(/[?#]/)[0] !== u) history.replaceState(null, '', u + location.hash); } catch {}
}
$$('.lang button').forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang, true)));

/* ---------- glass mango: transparent frames drawn on canvas ----------
   The pictures come from tools/build-frames.mjs. A new video only needs that tool; nothing here changes. */
const SEQ = window.MANGO_FRAMES, FRAMES = ROOT + 'assets/frames/';
const store = (() => {
  const small = Math.min(innerWidth, innerHeight) <= 600, step = small ? 2 : 1, dir = small ? 'sm/' : 'lg/', v = '?v=' + SEQ.version;
  const list = []; for (let i = 0; i < SEQ.count; i += step) list.push(i); if (list.at(-1) !== SEQ.count - 1) list.push(SEQ.count - 1);
  const n = list.length, blobs = new Array(n), maps = new Map(), busy = new Set(), KEEP = small ? 60 : 44, views = new Set(), progress = new Set();
  const st = {n, small, views, progress, loaded: 0, failed: false, started: false, first: null, last: null};
  const still = (name, key) => { const i = new Image(); i.onload = () => i.decode().catch(() => {}).then(() => { st[key] = i; views.forEach(g => g.redraw()); }); i.src = FRAMES + name + v; };
  async function get(i){
    for (let t = 0; t < 2; t++) try {
      const c = new AbortController(), dog = setTimeout(() => c.abort(), 20000);
      const r = await fetch(FRAMES + dir + String(list[i]).padStart(3, '0') + '.webp' + v, {signal: c.signal}); if (!r.ok) throw 0;
      blobs[i] = await r.blob(); clearTimeout(dog); return true;
    } catch {}
    return false;
  }
  st.start = () => {
    if (st.started) return; st.started = true; still(SEQ.first, 'first'); still(SEQ.last, 'last');
    if (window.MANGO_MODE.lite) { st.failed = true; st.progress.forEach(f => f()); return; }
    /* every 8th picture first, then the gaps: scrolling works early and sharpens as the rest arrives */
    const order = [], has = new Set(); for (const s of [8, 4, 2, 1]) for (let i = 0; i < n; i += s) if (!has.has(i)) { has.add(i); order.push(i); }
    let at = 0, bad = 0;
    const worker = async () => { while (at < order.length && !st.failed) { const ok = await get(order[at++]); if (ok) st.loaded++; else if (++bad > 8 && st.loaded < 8) st.failed = true; views.forEach(g => g.redraw()); st.progress.forEach(f => f()); } };
    Promise.all(Array.from({length: 6}, worker)).then(() => { if (!st.loaded) st.failed = true; views.forEach(g => g.redraw()); st.progress.forEach(f => f()); });
  };
  function decode(i){
    if (i < 0 || i >= n || !blobs[i] || busy.has(i)) return;
    if (maps.has(i)) { const b = maps.get(i); maps.delete(i); maps.set(i, b); return; }
    busy.add(i);
    createImageBitmap(blobs[i]).then(b => {
      maps.set(i, b); while (maps.size > KEEP) { const [k, old] = maps.entries().next().value; maps.delete(k); old.close(); }
      views.forEach(g => g.arrived(i));
    }).catch(() => { blobs[i] = null; }).finally(() => busy.delete(i));
  }
  /* the wanted picture, or the closest one that is ready */
  st.pick = (i, way) => {
    for (let k = 10; k > 0; k--) { decode(i + k * way); if (k < 4) decode(i - k * way); } decode(i);
    if (!blobs[i]) for (let k = 1; k < 8; k++) { if (blobs[i - k]) { decode(i - k); break; } if (blobs[i + k]) { decode(i + k); break; } }
    for (let k = 0; k < n; k++) { if (maps.has(i - k)) return [i - k, maps.get(i - k)]; if (maps.has(i + k)) return [i + k, maps.get(i + k)]; }
    return null;
  };
  return st;
})();
class Glass {
  constructor(box){
    this.box = box; this.cv = $('canvas', box); this.img = $('img', box); this.ctx = this.cv.getContext('2d'); this.want = -1; this.drawn = -1; this.way = 1; this.state = null; store.views.add(this);
    new ResizeObserver(() => { const s = Math.min(SEQ.rest, Math.round(this.cv.clientWidth * Math.min(devicePixelRatio || 1, 3))); if (s && s !== this.cv.width) { this.cv.width = this.cv.height = s; this.redraw(); } }).observe(this.cv);
  }
  /* pos: 0 to 1 through the frames. a / b: how much of the sharp opening and closing picture to show */
  show(pos, a, b){ this.state = [pos, a, b]; this.redraw(); }
  arrived(i){ if (this.state && i !== this.drawn && Math.abs(i - this.want) < Math.abs(this.drawn - this.want)) this.redraw(); }
  redraw(){
    if (!this.state || !this.cv.width) return;
    const [pos, a, b] = this.state, {ctx, cv} = this, W = cv.width, put = (im, o) => { ctx.globalAlpha = o; ctx.drawImage(im, 0, 0, W, W); if (this.img) { this.img.style.opacity = 0; this.img = null; } }; /* the canvas takes over from the plain picture */
    const i = Math.round(pos * (store.n - 1)); if (i !== this.want) { this.way = i > this.want ? 1 : -1; this.want = i; }
    const A = store.first && a > .004 ? a : 0, B = store.last && b > .004 ? b : 0, f = store.failed ? null : store.pick(i, this.way);
    if (!f && !A && !B) { if (store.failed && store.last) { ctx.clearRect(0, 0, W, W); put(store.last, 1); } return; }
    ctx.imageSmoothingQuality = 'high'; ctx.clearRect(0, 0, W, W);
    if (f && A < .996 && B < .996) { put(f[1], 1); this.drawn = f[0]; }
    if (A) put(store.first, A); if (B) put(store.last, B); ctx.globalAlpha = 1;
  }
}

/* ---------- hero ---------- */
const scrub = $('#scrub'), stage = $('#stage'), ring = $('.ring'), cue = $('#cue'), nav = $('.nav'), heroBox = $('#heroGlass'), heroGlass = new Glass(heroBox);
const bands = $$('.band').map(el => ({el, a: +el.dataset.a, b: +el.dataset.b, op: -1, k: -1}));
const CLOSED = .84; /* the fruit is whole here; the rest of the scroll belongs to the last words */
let target = 0, shown = 0, rafId = null, lastTick = 0, onScreen = true, lastG = -1;
const heroProgress = () => clamp((scrollY - scrub.offsetTop) / (scrub.offsetHeight - stage.offsetHeight), 0, 1);
function drawHero(p){
  if (store.failed) heroGlass.show(0, 1 - smooth(p, .3, .7), smooth(p, .3, .7));
  else heroGlass.show(clamp(p / CLOSED, 0, 1), 1 - smooth(p, .004, .022), smooth(p, CLOSED - .012, CLOSED + .02));
  const g = .35 + .65 * smooth(p, .1, CLOSED); if (Math.abs(g - lastG) > .01) { lastG = g; heroBox.style.setProperty('--g', g.toFixed(2)); }
}
function updateCaptions(p){
  bands.forEach((b, i) => {
    const f = Math.min(.02, (b.b - b.a) / 3), last = i === bands.length - 1;
    const op = (i ? smooth(p, b.a, b.a + f) : 1) * (last ? 1 : 1 - smooth(p, b.b - f, b.b));
    const k = i ? clamp((p - b.a) / Math.min(.03, (b.b - b.a) * .35), 0, 1) : 1; /* the opening words are there from the start */
    if (Math.abs(op - b.op) > .004 || (op !== b.op && (op === 0 || op === 1))) { b.op = op; b.el.style.opacity = op; b.el.style.visibility = op ? 'visible' : 'hidden'; }
    if (Math.abs(k - b.k) > .008 || (k !== b.k && (k === 0 || k === 1))) { b.k = k; b.el.style.setProperty('--k', k.toFixed(3)); }
  });
  cue.classList.toggle('off', p > .04);
}
function tick(now){
  const dt = Math.min(100, now - (lastTick || now - 16.7)); lastTick = now;
  shown += (target - shown) * (1 - Math.pow(1 - .16, dt / 16.667));
  if (Math.abs(target - shown) < .0005) { shown = target; rafId = null; lastTick = 0; }
  else rafId = requestAnimationFrame(tick);
  drawHero(shown); updateCaptions(shown);
}
function onScroll(){ target = heroProgress(); if (rafId === null && (onScreen || shown !== target)) rafId = requestAnimationFrame(tick); }
new IntersectionObserver(e => { onScreen = e[0].isIntersecting; }).observe(scrub);
store.progress.add(() => {
  ring.style.setProperty('--ld', Math.round(126 * (1 - store.loaded / store.n)));
  if (store.failed || store.loaded >= store.n / 4) cue.classList.add('ready');
  if (store.failed && scrubOn) drawHero(shown);
});
let scrubOn = false;
function enableScrub(){
  if (scrubOn) return; scrubOn = true; store.start();
  addEventListener('scroll', onScroll, {passive: true}); bands.forEach(b => { b.op = -1; b.k = -1; });
  shown = target = heroProgress(); updateCaptions(shown); drawHero(shown);
}
function disableScrub(){
  if (!scrubOn) return; scrubOn = false; removeEventListener('scroll', onScroll);
  if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; lastTick = 0; }
}
const applyHeroMode = () => window.MANGO_MODE.apply() ? disableScrub() : enableScrub();

/* ---------- page ---------- */
let solid = null, lastD = -1;
const curve = $('#curve');
function pageScroll(){
  const s = scrollY > 40; if (s !== solid) { solid = s; nav.classList.toggle('solid', s); }
  const r = curve.getBoundingClientRect();
  if (r.height && r.top < innerHeight && r.bottom > -200) {
    const d = clamp((innerHeight * .95 - r.top) / (innerHeight * .85), 0, 1);
    if (Math.abs(d - lastD) > .004) { lastD = d; curve.style.setProperty('--d', d.toFixed(3)); }
  }
}
addEventListener('scroll', pageScroll, {passive: true}); addEventListener('resize', () => { pageScroll(); if (scrubOn) onScroll(); });

const io = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; io.unobserve(e.target); e.target.classList.add('in');
  setTimeout(() => e.target.classList.add('done'), 1600);
}), {rootMargin: '0px 0px -10% 0px', threshold: .08});
$$('.rv').forEach(e => io.observe(e));
document.addEventListener('visibilitychange', () => document.body.classList.toggle('paused', document.hidden));

/* press and hold: the visitor closes the same glass mango */
const viz = $('#viz'), hold = $('#hold'), svc = $$('.svc'), vizGlass = new Glass($('#vizGlass')), rm = matchMedia('(prefers-reduced-motion: reduce)');
const OPEN = .2; /* the first moment when every piece is fully inside the picture */
let h = 0, holding = false, hRaf = null, hLast = 0, complete = false, vizNear = false;
function drawViz(){
  if (!vizNear) return;
  const e = rm.matches ? 1 : h * h * (3 - 2 * h);
  if (store.failed) vizGlass.show(0, 1 - e, e); else vizGlass.show(OPEN + (1 - OPEN) * e, 0, rm.matches ? 1 : smooth(e, .95, 1));
}
new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); vizNear = true; store.start(); drawViz(); } }, {rootMargin: '900px 0px'}).observe(viz);
store.progress.add(() => { if (store.failed) drawViz(); });
function holdTick(now){
  const dt = Math.min(60, now - (hLast || now - 16.7)); hLast = now;
  h = clamp(h + (holding ? dt / 1700 : -dt / 900), 0, 1);
  viz.style.setProperty('--h', (h * h * (3 - 2 * h)).toFixed(4)); hold.style.setProperty('--h', h.toFixed(4)); drawViz();
  svc.forEach((s, i) => s.classList.toggle('lit', h >= (i + 1) * .24));
  if (h >= 1) { complete = true; holding = false; viz.classList.add('whole'); hold.classList.add('gone'); held.textContent = T.held; held.classList.add('on'); }
  if (complete || (!holding && h <= 0)) { hRaf = null; hLast = 0; } else hRaf = requestAnimationFrame(holdTick);
}
const startHold = () => { if (complete) return; holding = true; if (!hRaf) hRaf = requestAnimationFrame(holdTick); };
const endHold = () => { holding = false; };
hold.addEventListener('pointerdown', e => { if (e.button) return; try { hold.setPointerCapture(e.pointerId); } catch {} startHold(); });
['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(n => hold.addEventListener(n, endHold));
hold.addEventListener('contextmenu', e => e.preventDefault());
let keyHeld = false;
hold.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); keyHeld = true; startHold(); } });
hold.addEventListener('keyup', e => { if (keyHeld) { keyHeld = false; e.preventDefault(); endHold(); } });
hold.addEventListener('click', e => { if (e.detail === 0) startHold(); }); /* screen readers press without holding */
const rmText = () => { if (rm.matches) held.textContent = T.held; else if (!complete) held.textContent = ''; drawViz(); };
rm.addEventListener('change', rmText);

/* ---------- cookies: Meta Pixel loads only after the visitor agrees; the choice is asked again after a year,
   or when CK_VERSION changes. Raise it whenever the banner starts to cover something new ---------- */
const CK_VERSION = '2';
const PIXEL = '1258225453195263', ck = $('#ck'), ckOpen = $('#ck-open');
let consent = null; try { const [v, t, ver] = (localStorage.getItem('mango-consent') || '').split('|'); if (ver === CK_VERSION && Date.now() - t < 31536e6) consent = v; } catch {}
function startPixel(){
  if (window.fbq) return fbq('consent', 'grant');
  const n = window.fbq = window._fbq = function(){ n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
  n.push = n; n.loaded = true; n.version = '2.0'; n.queue = []; n.disablePushState = true; /* switching the language is not a new visit */
  const s = document.createElement('script'); s.async = true; s.src = 'https://connect.facebook.net/en_US/fbevents.js'; document.head.append(s);
  fbq('init', PIXEL); fbq('track', 'PageView');
}
function stopPixel(){
  if (window.fbq) fbq('consent', 'revoke');
  for (const n of ['_fbp', '_fbc']) for (const d of ['', ';domain=' + location.hostname]) document.cookie = n + '=;path=/;max-age=0' + d;
}
const askConsent = () => { ck.hidden = false; ck.focus({preventScroll: true}); };
$$('[data-ck]').forEach(b => b.addEventListener('click', () => {
  consent = b.dataset.ck; ck.hidden = true; try { localStorage.setItem('mango-consent', [consent, Date.now(), CK_VERSION].join('|')); } catch {}
  consent === 'yes' ? startPixel() : stopPixel();
}));
ckOpen.addEventListener('click', askConsent);
if (consent === 'yes') startPixel(); else if (consent !== 'no') ck.hidden = false;
if (location.hash === '#cookies') askConsent(); /* the privacy page links here */

/* ---------- form ---------- */
const form = $('#form'), fName = $('#f-name'), fContact = $('#f-contact');
$$('[data-call]').forEach(a => a.addEventListener('click', () => { $('#f-call').checked = true; }));
const EMAIL = /^[\w!#$%&'*+\/=?^`{|}~-]+(\.[\w!#$%&'*+\/=?^`{|}~-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/i;
const problem = f => {
  const v = f.value.trim();
  if (f === fName) return v ? '' : 'eName';
  if (!v) return 'eContact';
  return EMAIL.test(v) ? '' : 'eContactBad';
};
const check = f => { const k = problem(f), e = $('#' + f.getAttribute('aria-describedby')); e.dataset.key = k; e.textContent = k ? T[k] : ''; f.setAttribute('aria-invalid', !!k); return !k; };
[fName, fContact].forEach(f => { f.addEventListener('blur', () => { if (f.value.trim()) check(f); }); f.addEventListener('input', () => { if (f.getAttribute('aria-invalid') === 'true') check(f); }); });
/* every answer, one column each and always present; the choices are in Serbian whichever language the visitor used */
const answers = () => {
  const d = new FormData(form), sr = WORDS.sr, name = d.get('name').trim(), [first, ...last] = name.split(/\s+/);
  return {
    date: new Date().toLocaleString('sv-SE', {timeZone: 'Europe/Belgrade'}),
    name, contact: d.get('contact').trim(),
    need: $$('input[name=need]:checked', form).map(i => sr[i.nextElementSibling.dataset.i]).join(', '),
    call: d.has('call') ? 'Da' : 'Ne', message: d.get('message').trim(), language: T === sr ? 'sr' : 'en',
    first_name: first, last_name: last.join(' ')
  };
};
/* what Meta's Conversions API needs. Anything that identifies the visitor stays empty unless they accepted the banner,
   so in Make only rows with consent = Da may go on to Meta */
const cookie = n => document.cookie.match('(?:^|; )' + n + '=([^;]*)')?.[1] || '';
async function metaData(id){
  const yes = consent === 'yes', page = new URL(ARRIVED.url), q = page.searchParams, click = yes ? q.get('fbclid') || '' : '';
  const labels = Object.fromEntries(['source', 'medium', 'campaign', 'content', 'term', 'id'].map(k => ['utm_' + k, q.get('utm_' + k) || '']));
  page.hash = ''; if (!yes) page.search = '';
  /* Cloudflare tells the visitor their own IP address and country; the form never waits for it longer than 2 seconds */
  const net = yes ? await Promise.race([fetch('/cdn-cgi/trace').then(r => r.ok ? r.text() : '').catch(() => ''), new Promise(r => setTimeout(r, 2000, ''))]) : '';
  const trace = k => net.match(new RegExp('^' + k + '=(.*)$', 'm'))?.[1] || '';
  return {
    consent: yes ? 'Da' : 'Ne', event_name: 'Lead', event_id: id, event_time: Math.floor(Date.now() / 1000), action_source: 'website', event_source_url: page.href,
    client_ip_address: trace('ip'), client_user_agent: yes ? navigator.userAgent : '', country: trace('loc').toLowerCase(),
    fbp: yes ? cookie('_fbp') : '', fbc: yes ? cookie('_fbc') || (click && `fb.1.${ARRIVED.at}.${click}`) : '', fbclid: click,
    referrer: document.referrer, ...labels
  };
}
form.addEventListener('submit', async e => {
  e.preventDefault();
  const wrong = [fName, fContact].filter(f => !check(f)); if (wrong.length) { reply.hidden = true; replyKey = null; return wrong[0].focus(); }
  if (!FORM_ENDPOINT) replyKey = 'notReady';
  else if (form.elements._gotcha.value) replyKey = 'sent'; /* only robots fill the hidden field, so nothing is sent */
  else {
    const btn = $('button[type=submit]', form); btn.disabled = true; btn.textContent = T.sending;
    const c = new AbortController(), dog = setTimeout(() => c.abort(), 20000);
    /* the pixel and the Conversions API share this id, so Meta counts the two as one lead */
    const id = crypto.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2), body = answers();
    try {
      const r = await fetch(FORM_ENDPOINT, {method: 'POST', body: new URLSearchParams({...body, ...await metaData(id)}), signal: c.signal}); replyKey = r.ok ? 'sent' : 'failed';
      if (r.ok) { form.reset(); if (consent === 'yes') window.fbq?.('track', 'Lead', {}, {eventID: id}); }
    }
    catch { replyKey = 'failed'; }
    clearTimeout(dog); btn.disabled = false; btn.textContent = T.fSend;
  }
  reply.classList.toggle('ok', replyKey === 'sent');
  reply.textContent = T[replyKey]; reply.hidden = false; reply.focus({preventScroll: true}); reply.scrollIntoView({block: 'nearest'});
});

/* ---------- start: Serbian unless the visitor chose English or opened the English address ---------- */
let saved = null; try { saved = localStorage.getItem('mango-lang'); } catch {}
setLang(PAGE === 'en' || saved === 'en' ? 'en' : 'sr');
rmText(); applyHeroMode(); window.MANGO_MODE.still.forEach(q => matchMedia(q).addEventListener('change', applyHeroMode)); pageScroll();
