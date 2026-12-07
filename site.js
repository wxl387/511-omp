// The 511 office system on github.io (made on the warehouse Mac by app/office/publish.py).
// github.io only hands out files. The pages arrive sealed (AES-256-GCM; the key comes from the passcode through
// PBKDF2-SHA256) and are opened here, in the browser: the server only ever holds ciphertext. The key is the 511 board's, kept
// in the board's own place in this browser, so a device that has opened the board opens these pages without asking, and
// Lock on either closes both. "Remember on this device" keeps the derived key, not the passcode.
//   office.enc   Today, Tomorrow, Stock, Data and the menu; fetched at every visit and every 5 minutes
//   stock.bin    the stock of every slot (Map, Stock search); fetched when first needed, and again when the Mac loaded new stock
//   clients.bin  the Clients page and every client's page; the same
//   map2d.bin    the 2D map's data (the Map page since 2026-12-07): opened here and handed to map2d.html in its frame
// Nothing here can reach the Mac: there is no sign-in and no button that changes anything. The pages are as old as
// "Updated" says. The pages' own addresses (/stock/?q=...) live behind the # of this one address.
'use strict';
(function () {
  const STORE = 'board511.v1';         // the 511 board's entry (TikTok/portal/board_site/app.js)
  const REFRESH_MS = 5 * 60 * 1000;    // look for newer pages every 5 minutes
  const STALE_MIN = 75;                // only for pages without next_ts
  const FORMAT = 1;                    // the office.enc this file understands
  const V = document.body.dataset.v || '';
  const S = window.omp511Stock;
  const $ = (id) => document.getElementById(id);
  const te = new TextEncoder(), td = new TextDecoder();
  const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const toB64 = (buf) => { let s = ''; new Uint8Array(buf).forEach((b) => { s += String.fromCharCode(b); }); return btoa(s); };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (p) => p.toUpperCase().replace(/[^A-Z0-9]/g, '');     // dashes, spaces and case do not matter
  const whole = (n) => Math.round(n).toLocaleString('en-US');
  let key = null, salt = '', office = null, seq = 0, mapReady = null, noteUntil = 0, map2d = null;
  const parts = {}, kept = {};

  // ---- fetching and opening
  async function fetchOffice() {
    const r = await fetch('office.enc?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('The pages did not load (HTTP ' + r.status + '). Try again in a minute.');
    return r.json();
  }
  async function derive(pass, enc) {
    const base = await crypto.subtle.importKey('raw', te.encode(norm(pass)), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: fromB64(enc.salt), iterations: enc.iter, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, true, ['decrypt']);
  }
  const unseal = (name, iv, ct, k) => crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: te.encode(name) }, k, ct);     // a file opens only under its own name (the name is sealed in)
  const openOffice = async (enc, k) => JSON.parse(td.decode(await unseal('office.enc', fromB64(enc.iv), fromB64(enc.ct), k)));
  const unzip = (buf) => new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  function part(name) {                                // a big part: once per version, however many pages ask for it
    const want = office.parts && office.parts[name];
    if (!want) return Promise.reject(new Error('This part is not published yet.'));
    if (parts[name] && parts[name].v === want.v) return parts[name].data;
    if (!window.DecompressionStream) return Promise.reject(new Error('This browser is too old for the map, the search and the client pages. Use a current Safari or Chrome.'));
    const k = key;
    const data = (async () => {
      const r = await fetch(want.file + '?v=' + want.v);
      if (!r.ok) throw new Error('A part of the pages did not load (HTTP ' + r.status + '). Try again in a minute.');
      const buf = await r.arrayBuffer();
      try { return JSON.parse(await unzip(await unseal(want.file, buf.slice(0, 12), buf.slice(12), k))); } catch (e) {
        throw new Error('A part of the pages did not open. Press Refresh, or try again in a few minutes.');      // a half-arrived push, or a file that is not the Mac's
      }
    })();
    parts[name] = { v: want.v, data };
    data.catch(() => { if (parts[name] && parts[name].data === data) delete parts[name]; });      // a failed download is tried again
    return data;
  }
  const have = (name) => !!(parts[name] && office.parts[name] && parts[name].v === office.parts[name].v);
  const sizeText = (p) => (p && p.size ? ' (' + (p.size / 1e6).toFixed(1) + ' MB)' : '');
  function script(name, keep) {        // keep: a library, loaded once. Otherwise a page's own small script: it runs again for each page shown
    if (keep && kept[name]) return kept[name];
    const p = new Promise((ok, bad) => {
      const s = document.createElement('script');
      s.src = name + '?v=' + V;
      s.onload = () => { if (!keep) s.remove(); ok(); };
      s.onerror = () => { s.remove(); if (keep) delete kept[name]; bad(new Error('A part of this page did not load (' + name + '). Try again in a minute.')); };
      document.body.appendChild(s);
    });
    if (keep) kept[name] = p;
    return p;
  }

  // ---- the key on this device
  async function remember(k, s) {
    try { localStorage.setItem(STORE, JSON.stringify({ salt: s, k: toB64(await crypto.subtle.exportKey('raw', k)) })); } catch (e) { /* private mode */ }
  }
  function forget() { try { localStorage.removeItem(STORE); } catch (e) { /* storage blocked */ } }
  async function recall(s) {
    let v = null;
    try { v = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { return null; }
    if (!v || !v.k || v.salt !== s) return null;
    try { return await crypto.subtle.importKey('raw', fromB64(v.k), { name: 'AES-GCM' }, true, ['decrypt']); } catch (e) { return null; }
  }

  // ---- the frame: menu, how old the pages are
  function fmtAge(min) {
    if (min < 60) return min + ' min';
    if (min < 48 * 60) return Math.floor(min / 60) + ' h ' + (min % 60) + ' min';
    return Math.floor(min / 1440) + ' days';
  }
  function note(text) {                // a short message in place of the "Updated" line (the Refresh button)
    $('upd').textContent = text;
    noteUntil = Date.now() + 8000;
    setTimeout(stamp, 8100);
  }
  function nextText() {
    if (!office || !office.next_ts) return 'The Mac sends new pages every 15 minutes in the day and hourly at night.';
    const t = new Date(office.next_ts * 1000);
    return 'Next update about ' + String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0') + '.';
  }
  function stamp() {
    if (!office || Date.now() < noteUntil) return;
    const nowS = Date.now() / 1000, min = Math.max(0, Math.round((nowS - office.built_ts) / 60));
    $('upd').innerHTML = '<span class="w">Updated </span>' + esc(office.built) + (min >= 2 ? '<span class="ago"> (' + fmtAge(min) + ' ago)</span>' : '');
    const st = $('stale');
    // late = 15 minutes past the push that was due (next_ts: every 15 minutes in the day, hourly at night)
    st.hidden = office.next_ts ? nowS < office.next_ts + 15 * 60 : min <= STALE_MIN;
    if (!st.hidden) st.textContent = 'These pages have not been brought up to date for ' + fmtAge(min) + '. The Mac at the warehouse may be asleep or offline. What you see is from ' + office.built + '.';
  }
  function frame() {
    $('wh').textContent = office.warehouse || '';
    $('stockat').textContent = office.stock_at ? 'Stock of ' + office.stock_at : '';
    stamp();
  }
  function menu(path) {
    $('nav').innerHTML = office.menu.map((m) => {
      const on = !m.out && (m.path === path || (m.path !== '/' && path.startsWith(m.path)));
      return '<a href="' + esc(m.out || '#' + m.path) + '"' + (on ? ' aria-current="page"' : '') + '>' + esc(m.label) + '</a>';
    }).join('');
  }
  function links(root) {               // the pages link to each other by their addresses on the Mac: /clients/..., /map/?find=...
    root.querySelectorAll('a[href^="/"]').forEach((a) => {
      const href = a.getAttribute('href'), out = office.menu.find((m) => m.out && m.path === href);
      a.setAttribute('href', out ? out.out : '#' + href);
    });
  }

  // ---- pages
  function where() {                   // "#/stock/?q=abc" is the page /stock/ asked with q=abc
    let h = location.hash.slice(1) || '/';
    if (h[0] !== '/') h = '/';
    const i = h.indexOf('?');
    return { path: i < 0 ? h : h.slice(0, i), query: new URLSearchParams(i < 0 ? '' : h.slice(i + 1)) };
  }
  function say(title, text) {
    $('page').innerHTML = '<div class="head"><h1></h1></div><div class="card"><p style="margin:0"></p></div>';
    $('page').querySelector('h1').textContent = title;
    $('page').querySelector('p').textContent = text;
    document.title = title + ' · 511 OMP';
  }
  async function show(pg, keep, my) {
    const y = window.scrollY;
    $('page').innerHTML = pg.html;
    links($('page'));
    document.title = pg.title;
    for (const name of pg.js || []) { await script(name, false); if (my !== seq) return false; }
    window.scrollTo(0, keep ? y : 0);
    return true;
  }
  function stockHTML(r, owners) {      // the answer part of templates/office/stock.html
    const m = '#/map/?find=', q = esc(r.q);
    if (r.summary) {
      const s = r.summary;
      return '<p style="margin:16px 0 10px"><b class="num">' + whole(s.units) + '</b> units of <b class="num">' + whole(s.skus) + '</b> SKU' + (s.skus === 1 ? '' : 's') +
        ' in <b class="num">' + whole(s.slots) + '</b> slot' + (s.slots === 1 ? '' : 's') + ' match “' + q + '”. <a href="' + m + encodeURIComponent(r.q) + '">Show on the map</a></p>' +
        '<div class="tablewrap"><table class="t"><thead><tr><th>Slot</th><th>SKU</th><th>Product</th>' + (owners ? '<th>Client</th>' : '') + '<th class="r">Units</th></tr></thead><tbody>' +
        r.rows.map((l) => '<tr><td class="num"><a href="' + m + encodeURIComponent(l.code) + '" title="Show this slot on the map">' + esc(l.code) + '</a></td><td>' + esc(l.sku) + '</td><td>' + esc(l.name) +
          (l.defective ? ' <span class="tag">defective</span>' : '') + '</td>' + (owners ? '<td><a href="#/clients/' + encodeURIComponent(l.client_code) + '/">' + esc(l.client) + '</a></td>' : '') +
          '<td class="r">' + whole(l.units) + '</td></tr>').join('') + '</tbody></table></div>' +
        (r.more ? '<p class="muted small" style="margin-top:8px">' + whole(r.more) + ' more lines are not shown. Type more of the SKU or the location.</p>' : '');
    }
    if (r.free) return '<div class="card" style="margin-top:16px"><h2>' + esc(r.free) + '</h2><p>This slot is free. <a href="' + m + encodeURIComponent(r.free) + '">Show it on the map</a></p></div>';
    return '<div class="card" style="margin-top:16px"><p>Nothing matches “' + q + '”' + (r.q.length < 2 ? '; type two characters or more' : '') + '.</p></div>';
  }
  async function showStock(query, keep, my) {
    if (!(await show(office.pages['/stock/'], keep, my))) return;
    const form = $('page').querySelector('form.search');
    if (!form) return;                 // no stock is loaded: the page says so
    const input = form.querySelector('input[name="q"]');
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const to = '#/stock/?q=' + encodeURIComponent(input.value.trim());
      input.blur();
      if (location.hash === to) route(); else location.hash = to;
    });
    const q = (query.get('q') || '').trim().slice(0, 80);
    if (!q) return;
    input.value = q;
    const answer = (html) => { while (form.nextSibling) form.nextSibling.remove(); form.insertAdjacentHTML('afterend', html); };     // what follows the form, as on the Mac
    if (!have('stock')) answer('<p class="muted" style="margin-top:14px">Loading the stock of every slot' + sizeText(office.parts.stock) + '…</p>');
    const stock = await part('stock');
    if (my !== seq) return;
    answer(stockHTML(S.search(stock, q), !!stock.clients));
  }

  // The map is built once and then only hidden: a 3D view cannot be thrown away and made again on every visit.
  const fit = (root) => { root.style.height = Math.max(420, innerHeight - (root.getBoundingClientRect().top + scrollY)) + 'px'; };
  function buildMap() {
    $('mapbox').innerHTML = (office.parts.map2d ? '<div class="mapbar"><span class="muted small">The 3D view. The lists, print and CSV are on the 2D map.</span> '
      + '<a class="btn" href="#/map/">2D map</a></div>' : '') + '<div class="mapwrap" id="mapview">' + office.map + '</div>';
    const root = $('mapview'), info = root.querySelector('[data-m="info"]'), v = office.parts.stock.v;
    const tell = (title, text) => { info.className = 'm3-info'; info.innerHTML = '<h2></h2><div class="muted"></div>'; info.firstChild.textContent = title; info.lastChild.textContent = text; };
    fit(root);
    tell('Loading the map…', 'Reading the stock of every slot' + sizeText(office.parts.stock) + '.');
    const libs = script('three.min.js', true).then(() => script('OrbitControls.js', true)).then(() => script('map3d.js', true));
    return Promise.all([part('stock'), libs]).then(([stock]) => {
      const api = window.initMap3D(root, stock.meta, stock.slots, {
        names: S.names(stock), slotLink: (code) => '#/stock/?q=' + encodeURIComponent(code),
        detail: (code) => Promise.resolve({ code, lines: S.slotLines(stock, code) }),
        clientLink: stock.clients ? (code) => '#/clients/' + encodeURIComponent(code) + '/' : null,
      });                              // null: this browser cannot draw 3D, and the map's own message says so
      return { api, stock, root, tell, v };
    }).catch((e) => { mapReady = null; tell('The map could not be shown', (e && e.message) || 'Try again in a minute.'); return null; });
  }
  async function showMap(query, my) {
    document.title = 'Map · 511 OMP';
    window.scrollTo(0, 0);
    if (!office.map || !office.parts.stock) { $('mapbox').innerHTML = '<div class="head"><h1>Map</h1></div><div class="card"><p style="margin:0">No stock is loaded yet.</p></div>'; return; }
    if (!mapReady) mapReady = buildMap();
    const m = await mapReady;
    if (!m || my !== seq) return;
    if (m.v !== office.parts.stock.v) { location.reload(); return; }      // the Mac loaded new stock: start again with it
    fit(m.root);
    if (!m.api) return;
    const find = (query.get('find') || '').slice(0, 80), client = query.get('client') || '';
    if (find) { m.root.querySelector('[data-m="q"]').value = find; m.api.find(find); }
    else if (client) {
      const c = S.clientCodes(m.stock, client);
      if (!c || !m.api.markCodes(c.codes, 'stock of ' + c.client, 'hold stock of ' + c.client)) m.tell(c ? c.client : 'This client', 'No stock of this client is on the map.');
    }                                  // without a question the map stays as it was left
  }
  // The 2D map (user 2026-12-07: "use the 2D map instead of 3D"): its own page (map2d.html, map2d.js) in a frame of this site.
  // Its data is opened here like every part and handed in; the page then runs its own script. The 3D view is at #/map/3d/.
  const fit2d = (f) => { f.style.height = Math.max(420, innerHeight - (f.getBoundingClientRect().top + scrollY) - 8) + 'px'; };
  async function show2d(query, my) {
    document.title = 'Map · 511 OMP';
    window.scrollTo(0, 0);
    const want = office.parts.map2d, q = new URLSearchParams();
    for (const k of ['find', 'client', 'name']) if (query.get(k)) q.set(k, query.get(k).slice(0, 80));
    const qs = q.toString();
    if (map2d && map2d.v === want.v && map2d.q === qs && $('map2d')) { fit2d($('map2d')); return; }    // as it was left
    map2d = { v: want.v, q: qs };
    $('map2dbox').innerHTML = '<div class="mapbar"><span class="muted small">Stock of ' + esc(office.stock_at || '')
      + '<span class="wide"> · lists, print and CSV are in the map\'s toolbar</span></span> <a class="btn" href="#/map/3d/' + (qs ? '?' + qs : '') + '">3D view</a></div>'
      + '<div class="card" id="map2dmsg" style="margin:0 0 10px">Loading the map' + esc(sizeText(want)) + '…</div>'
      + '<iframe class="map2d" id="map2d" title="Map of the warehouse: every location, its stock, and the 2D map\'s lists"></iframe>';
    const f = $('map2d'), msg = $('map2dmsg');
    fit2d(f);
    let data;
    try { data = await part('map2d'); } catch (e) { msg.textContent = (e && e.message) || 'The map could not be opened.'; map2d = null; return; }
    if (my !== seq || $('map2d') !== f) return;
    f.addEventListener('load', () => {
      const doc = f.contentDocument, slot = doc && doc.getElementById('data');
      if (!slot) { msg.textContent = 'The map could not be shown. Press Refresh.'; map2d = null; return; }
      slot.textContent = JSON.stringify(data);
      const s = doc.createElement('script');
      s.src = 'map2d.js?v=' + V;
      s.onload = () => { msg.remove(); fit2d(f); };
      s.onerror = () => { msg.textContent = 'A part of the map did not load. Try again in a minute.'; map2d = null; };
      doc.body.appendChild(s);
    }, { once: true });
    f.src = 'map2d.html?v=' + V + (qs ? '&' + qs : '');
  }
  async function route(keep) {
    const my = ++seq, w = where(), is2d = w.path === '/map/' && !!(office.parts && office.parts.map2d);
    const isMap = w.path === '/map/3d/' || (w.path === '/map/' && !is2d);
    menu(w.path);
    $('mapbox').hidden = !isMap; $('map2dbox').hidden = !is2d; $('page').hidden = isMap || is2d;
    try {
      if (is2d) return await show2d(w.query, my);
      if (isMap) return await showMap(w.query, my);
      if (w.path === '/stock/' && office.pages[w.path]) return await showStock(w.query, keep, my);
      if (office.pages[w.path]) return void await show(office.pages[w.path], keep, my);
      if (w.path.startsWith('/clients/') && office.parts.clients) {
        if (!have('clients')) say('Clients', 'Loading the clients' + sizeText(office.parts.clients) + '…');
        const c = await part('clients');
        if (my !== seq) return;
        if (c.pages[w.path]) return void await show(c.pages[w.path], keep, my);
      }
      say('Not on this address', 'This page is only on the Mac at the warehouse.');
    } catch (e) {
      if (my === seq) say('This page could not be shown', (e && e.message) || 'Try again in a minute.');
    }
  }

  // ---- lock and open
  function showLock(msg) {
    $('app').hidden = true; $('lock').hidden = false;
    $('err').textContent = msg || ''; $('err').hidden = !msg;
    $('pc').value = ''; $('pc').focus();
  }
  function outdated() {                // the Mac has sent newer page files than the ones this browser runs: load them, once
    if (!office.assets || office.assets === V) return false;
    try {
      if (sessionStorage.getItem('omp511.files') === office.assets) return false;      // github.io can hand out the old files for some minutes more
      sessionStorage.setItem('omp511.files', office.assets);
    } catch (e) { return false; }
    location.reload();
    return true;
  }
  function showApp() {
    if (office.v !== FORMAT) { showLock('These pages were changed on the Mac a moment ago. Reload this page in a few minutes.'); return; }
    if (outdated()) return;
    $('lock').hidden = true; $('app').hidden = false;
    frame();
    route();
  }
  function lockNow(msg) {              // forget the key, and start the page again so that nothing opened stays in memory
    forget();
    try { if (msg) sessionStorage.setItem('omp511.msg', msg); } catch (e) { /* the form shows without the reason */ }
    location.reload();
  }
  async function start() {
    let msg = '';
    try { msg = sessionStorage.getItem('omp511.msg') || ''; sessionStorage.removeItem('omp511.msg'); } catch (e) { /* storage blocked */ }
    let enc;
    try { enc = await fetchOffice(); } catch (e) { showLock(e.message); return; }
    salt = enc.salt;
    const k = await recall(salt);
    if (k) {                           // a key that does not open these pages is left alone: it may still open the board
      try { office = await openOffice(enc, k); key = k; showApp(); return; } catch (e) { office = null; }
    }
    showLock(msg);
  }
  async function refresh(force) {       // 'new' | 'same' | 'error' | 'locked' | 'skip'
    if (!key || !office || (!force && document.visibilityState === 'hidden')) return 'skip';
    try {
      const enc = await fetchOffice();
      if (enc.salt !== salt) { lockNow('The passcode has changed. Enter the new one.'); return 'locked'; }
      const b = await openOffice(enc, key);
      if (b.built_ts === office.built_ts) { stamp(); return 'same'; }
      const was = office;
      office = b; noteUntil = 0;
      if (b.v !== FORMAT || outdated()) { if (b.v !== FORMAT) location.reload(); return 'new'; }
      frame();
      const w = where(), a = was.pages[w.path], n = b.pages[w.path];
      // a page that is the same as before is left alone (a half-typed search, an open table); so are the search answers and the map
      const map2dNew = w.path === '/map/' && map2d && b.parts.map2d && map2d.v !== b.parts.map2d.v;     // new stock while the 2D map is open
      if ((n && !(a && a.html === n.html) && !(w.path === '/stock/' && w.query.get('q'))) || map2dNew) await route(true); else menu(w.path);
      return 'new';
    } catch (e) { stamp(); return 'error'; }
  }

  $('lockf').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = $('unlock');
    btn.disabled = true; $('err').hidden = false; $('err').textContent = 'Opening…';
    try {
      const enc = await fetchOffice();
      const k = await derive($('pc').value, enc);
      office = await openOffice(enc, k);        // throws OperationError when the passcode is wrong
      key = k; salt = enc.salt;
      if ($('rem').checked) await remember(k, salt); else forget();
      $('err').textContent = ''; $('err').hidden = true;
      showApp();
    } catch (e) {
      office = null;
      $('err').textContent = e && e.name === 'OperationError' ? 'That passcode did not work. If it was changed in the last few minutes, try again shortly.' : ((e && e.message) || 'Could not open the pages.');
    } finally { btn.disabled = false; }
  });
  $('lockb').addEventListener('click', () => lockNow(''));
  // Refresh: look for newer pages now instead of at the next 5-minute check. New numbers themselves come from the Mac's
  // schedule; this button cannot reach the Mac.
  $('refb').addEventListener('click', async () => {
    const btn = $('refb');
    btn.disabled = true;
    note('Checking…');
    const r = await refresh(true);
    btn.disabled = false;
    if (r === 'same') note('These are the newest pages. ' + nextText());
    else if (r === 'error') note('Could not load the pages. ' + nextText());
    else if (r === 'new') { noteUntil = 0; stamp(); }
  });
  window.addEventListener('hashchange', () => { if (office && key) route(); });
  window.addEventListener('resize', () => {
    const root = $('mapview'), f = $('map2d');
    if (root && !$('mapbox').hidden) fit(root);
    if (f && !$('map2dbox').hidden) fit2d(f);
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
  setInterval(refresh, REFRESH_MS);
  setInterval(stamp, 60000);

  if (window.top !== window.self) { document.body.textContent = ''; return; }      // never inside another site's frame
  if (!window.crypto || !crypto.subtle) { showLock('This browser cannot open these pages. Use a current Safari or Chrome.'); $('lockf').hidden = true; return; }
  start();
})();
