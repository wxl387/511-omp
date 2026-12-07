/* The 3D view of warehouse 511. One file for the OMP's Map page and for the offline page (manage.py export_map).
   initMap3D(root, M, S, opts): root = the element that holds the canvas and the panels (see templates/office/map_parts.html),
   M = the building's outline, S = one row per slot (core/layout511.py), opts.find = what to show first,
   opts.names = {sku: product name} for the search and the panel, opts.detail(code) = a promise of that slot's lines with
   size, weight and (for supervisors) client, opts.clientLink(code) = the address of a client's page.
   Needs THREE (r147) and THREE.OrbitControls. The offline page sends nothing anywhere; the OMP's page asks its own server
   for a slot's details when one is clicked. */
function initMap3D(root, M, S, opts) {
  opts = opts || {};
  const N = opts.names || {};
  const $ = (name) => root.querySelector('[data-m="' + name + '"]'), canvas = $('canvas');
  let gl;
  try { gl = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); } catch (e) { $('msg').style.display = 'grid'; return null; }
  gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xeef1f3);
  const cam = new THREE.PerspectiveCamera(42, 1, 0.5, 4000);
  const ctl = new THREE.OrbitControls(cam, canvas); ctl.enableDamping = true; ctl.dampingFactor = 0.12; ctl.maxPolarAngle = Math.PI * 0.497; ctl.minDistance = 3; ctl.maxDistance = 1100;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa6b1, 0.6));
  const sun = new THREE.DirectionalLight(0xffffff, 0.48); sun.position.set(-260, 420, 380); scene.add(sun);
  const mat = (c, o) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, o || {}));
  const unit = new THREE.BoxGeometry(1, 1, 1); unit.translate(0, 0.5, 0);
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  const boxes = (list, material) => {                      // list of [x, y, z, w, h, d] as one instanced mesh
    const im = new THREE.InstancedMesh(unit, material, list.length);
    list.forEach((b, i) => im.setMatrixAt(i, m4.compose(v3.set(b[0], b[1], b[2]), q4, s3.set(b[3], b[4], b[5]))));
    im.instanceMatrix.needsUpdate = true; scene.add(im); return im;
  };
  const x1 = M.x0 + M.w, zEnd = M.zw + 12, xl = M.doors[0][1] - 4, xr = -xl;

  // ---- building: floor, walls, aisle floors, dock doors, entrance
  boxes([[0, -0.3, (zEnd - 10) / 2, xr - xl, 0.28, zEnd + 14]], mat(0xdfe3e6));
  boxes(Array.from({ length: 11 }, (_, a) => [0, 0, a * M.pitch + M.depth + M.aisle / 2, M.w + 8, 0.06, M.aisle]), mat(0xeceff1));
  boxes([[0, 0, -11, xr - xl, 7, 0.8], [xl, 0, zEnd / 2 - 5, 0.8, 7, zEnd + 12], [xr, 0, zEnd / 2 - 5, 0.8, 7, zEnd + 12],
         [xl / 2 - 16, 0, zEnd, -xl - 32, 7, 0.8], [xr / 2 + 34, 0, zEnd, xr - 68, 7, 0.8]], mat(0xc6cdd3));
  boxes(M.doors.map(([d, x, z]) => [x + (x < 0 ? -2.9 : 2.9), 0, z, 0.8, 6.2, 8.4]), mat(0x6f8ea9));
  boxes([[18, 0.02, zEnd - 2, 30, 0.08, 4]], mat(0x2f7d5b));

  // ---- rack frames and shelf plates
  const posts = [], beams = [];
  for (const [num, side, zc] of M.racks) {
    for (let i = 0; i <= 33; i++) for (const dz of [-2, 2]) posts.push([M.x0 + i * M.bay, 0, zc + dz, 0.35, 5 * M.level + 0.6, 0.35]);
    for (let i = 0; i < 33; i++) {
      const bay = 2 * i + (side === 'even' ? 2 : 1), from = M.walk.includes(bay) ? 3 : 0;
      for (let l = from; l < 5; l++) for (const dz of [-2, 2]) if (l) beams.push([M.x0 + (i + 0.5) * M.bay, l * M.level - 0.45, zc + dz, M.bay, 0.4, 0.22]);
    }
  }
  boxes(posts, mat(0x6b7f93)); boxes(beams, mat(0xd98a3d));
  for (const z of Object.values(M.p)) boxes(Array.from({ length: 14 }, (_, l) => [0, 4.05 + l * 1.6, z, M.w, 0.08, 2.8]), mat(0xb9c2ca));
  for (const [, z] of M.planned) {                          // shelves that are planned and not built
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(M.w, 22, 3)), new THREE.LineBasicMaterial({ color: 0x9aa8b5 }));
    e.position.set(0, 11, z); scene.add(e);
  }

  // ---- stock
  const occ = [], free = [], at = new Map();
  S.forEach((s, i) => { (s[8] === null ? free : occ).push(i); at.set(s[0], i); });
  const tall = (s) => s[5] * (s[8] === null ? 0.12 : s[8] < 0 ? 0.55 : Math.max(0.14, Math.min(1, s[8] / 100)));
  const occM = boxes(occ.map((i) => { const s = S[i]; return [s[1], s[2], s[3], s[4], tall(s), s[6]]; }), mat(0xffffff));
  const freeM = boxes(free.map((i) => { const s = S[i]; return [s[1], s[2], s[3], s[4], tall(s), s[6]]; }), mat(0xffffff, { transparent: true, opacity: 0.55 }));
  const col = new THREE.Color();
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // The 2D map's two colourings, with its bands and colours (user, 2026-12-08: a slot deep red in the 2D map was green here).
  // Volume first (user, 2026-12-10: "I think we should use the color to represent the occupied volume"): 60-100% red (full),
  // over 100% purple "check size" (mostly item sizes entered per case), as the 2D map's cubeColor (office/map2d.py).
  // "positions in use per bay", second in the menu: the share of a rack bay's positions that hold stock (as its bayOcc: every level of the
  // bay x 2 positions, walkway bays only D and E), one colour for every slot with stock in that bay; other zones show as occupied.
  // "volume fill %" (the 2D's cube fill): how much of the slot its stock fills by volume (as its cubeColor). s[8] carries one decimal, so a slot
  // at 59.6% falls in the same band in both maps.
  const HEAT = [[98, '#b3261e', '98% or more'], [90, '#d9663d', '90–98%'], [75, '#e0a13a', '75–90%'], [50, '#9a8b3a', '50–75%'], [-1, '#3f7d4f', 'under 50%']];
  const CUBE = [[100, '#7c5cd6', 'over 100%: check size'], [60, '#b3261e', '60–100% (full)'], [40, '#e0a13a', '40–60%'], [20, '#9a8b3a', '20–40%'], [-1, '#3f7d4f', 'under 20%']];
  const OTHER = '#33506e', band = (B, v) => B.find((b) => v >= b[0]), pct = (v) => Math.round(v * 10) / 10 + '%';
  const RACK = /^(\d{3})-(\d{2})([A-E])-\d{3}$/, bayKey = (c) => { const m = RACK.exec(c); return m ? [m[1] + '-' + m[2], +m[2]] : null; };
  const bayUse = new Map();
  S.forEach((s) => { const b = bayKey(s[0]); if (b && s[8] !== null) bayUse.set(b[0], (bayUse.get(b[0]) || 0) + 1); });
  const bayOcc = (c) => { const b = bayKey(c); return b ? [bayUse.get(b[0]) || 0, (M.walk.includes(b[1]) ? 2 : 5) * 2] : null; };
  const SK = [[1, '#8fbce8', '1 SKU'], [2, '#3f7fc4', '2 SKUs'], [3, '#1d4b86', '3 or more']];
  let mode = 'fill', hits = null, fhits = null, hitName = 'found';
  // The 2D map's two highlights: slots under X % full (candidates to merge) and slots under N units (low stock).
  const TH = { lowfill: 30, lowqty: 10 }, LOW = { lowfill: 'cube fill under {n}%', lowqty: 'under {n} units' };
  const isLow = (s) => (mode === 'lowfill' ? s[8] >= 0 && s[8] < TH.lowfill : s[9] < TH.lowqty);
  const lowText = () => LOW[mode].replace('{n}', TH[mode]);
  const paint = () => {
    occ.forEach((i, k) => {
      const s = S[i]; let h;
      if (hits || fhits) h = hits && hits.has(i) ? '#1f6feb' : '#dfe4e8';
      else if (LOW[mode]) h = isLow(s) ? '#bf3328' : '#dfe4e8';
      else if (mode === 'free') h = '#d3d9de';
      else if (mode === 'skus') h = SK[Math.min(s[11], 3) - 1][1];
      else if (mode === 'heat') { const o = bayOcc(s[0]); h = o ? band(HEAT, 100 * o[0] / o[1])[1] : OTHER; }
      else h = s[8] < 0 ? '#9aa7b4' : band(CUBE, s[8])[1];
      occM.setColorAt(k, col.set(h));
    });
    if (occM.instanceColor) occM.instanceColor.needsUpdate = true; occM.material.needsUpdate = true;
    const showFree = mode === 'free' && !hits && !fhits;
    free.forEach((i, k) => freeM.setColorAt(k, col.set(fhits && fhits.has(i) ? '#1f6feb' : showFree ? '#1f9d63' : '#8fb8a3')));
    if (freeM.instanceColor) freeM.instanceColor.needsUpdate = true; freeM.material.needsUpdate = true;
    freeM.material.opacity = showFree || fhits ? 0.95 : 0.5;
    $('leg').innerHTML = (hits || fhits ? [['#1f6feb', hitName], ['#dfe4e8', 'other stock']]
      : LOW[mode] ? [['#bf3328', lowText()], ['#dfe4e8', 'other stock'], ['#8fb8a3', 'free']]
      : mode === 'free' ? [['#1f9d63', 'free slot'], ['#d3d9de', 'occupied']]
      : mode === 'skus' ? SK.map((x) => [x[1], x[2]])
      : mode === 'heat' ? [['', 'positions in use per bay (not volume):']].concat(HEAT.slice().reverse().map((b) => [b[1], b[2]]), [[OTHER, 'other zones: occupied'], ['#8fb8a3', 'free']])
      : [['', 'volume fill (goods ÷ space):']].concat(CUBE.slice().reverse().map((b) => [b[1], b[2]]), [['#9aa7b4', 'size not known'], ['#8fb8a3', 'free']]))
      .map(([c, t]) => (c ? `<span><i style="background:${c}"></i>${esc(t)}</span>` : `<span class="muted">${esc(t)}</span>`)).join('');
    draw();
  };

  // ---- labels (a label right in front of the camera would cover the view, so the ones nearer than 55 ft are not drawn)
  const labels = [];
  const label = (text, x, y, z, size, color) => {
    const k = document.createElement('canvas'), g = k.getContext('2d'), f = '650 60px -apple-system,Segoe UI,sans-serif';
    g.font = f; k.width = Math.ceil(g.measureText(text).width) + 40; k.height = 96;
    g.font = f; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 12; g.strokeStyle = '#eef1f3'; g.strokeText(text, k.width / 2, 50); g.fillStyle = color || '#16202b'; g.fillText(text, k.width / 2, 50);
    const t = new THREE.CanvasTexture(k), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
    sp.scale.set(size * k.width / 96, size, 1); sp.position.set(x, y, z); scene.add(sp); labels.push(sp); return sp;
  };
  for (let a = 0; a < 11; a++) label(String(906 + a), M.x0 - 12, 14, a * M.pitch + M.depth + M.aisle / 2, 11);
  for (const [z, zc] of Object.entries(M.p)) label(z, M.x0 - 12, 14, zc, 11, '#1d4b86');
  label('P2–P5 planned', x1 + 30, 12, M.planned[1][1] + 8, 8, '#8593a0');
  M.doors.forEach(([d, x, z], i) => { if (i % 3 === 0) label('D' + d, x + (x < 0 ? -10 : 10), 8, z, 6, '#55616e'); });
  label('L lanes', M.x0 + 110, 10, M.zf + 26, 9, '#55616e'); label('S', M.x0 + 8, 10, M.zf + 16, 9, '#55616e');
  label('ENTRANCE', 18, 10, zEnd + 8, 10, '#2f7d5b');

  // ---- view
  let dirty = true, fly = null;
  const draw = () => { dirty = true; };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const go = (p, t) => {
    if (calm) { cam.position.set(...p); ctl.target.set(...t); ctl.update(); return draw(); }
    fly = { a: cam.position.clone(), b: new THREE.Vector3(...p), c: ctl.target.clone(), d: new THREE.Vector3(...t), t0: performance.now() };
  };
  const V = {
    over: () => go([-250, 215, zEnd + 165], [-2, -14, zEnd * 0.5]),
    top: () => go([0, 620, zEnd / 2 + 1], [0, 0, zEnd / 2]),
    aisle: (n) => { const z = (n - 906) * M.pitch + M.depth + M.aisle / 2; go([M.x0 - 12, 6.2, z], [M.x0 + 70, 9, z]); },
    at: (s) => go([s[1] - 26, s[2] + 22, s[3] + 34], [s[1], s[2] + 2, s[3]]),
  };
  const size = () => { const w = Math.max(1, root.clientWidth), h = Math.max(1, root.clientHeight); gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); draw(); };
  addEventListener('resize', size);
  if (window.ResizeObserver) new ResizeObserver(size).observe(root);
  size();
  cam.position.set(-250, 215, zEnd + 165); ctl.target.set(-2, -14, zEnd * 0.5);
  (function loop() {
    requestAnimationFrame(loop);
    if (fly) {
      const k = Math.min(1, (performance.now() - fly.t0) / 900), e = k * k * (3 - 2 * k);
      cam.position.lerpVectors(fly.a, fly.b, e); ctl.target.lerpVectors(fly.c, fly.d, e); if (k === 1) fly = null; dirty = true;
    }
    if (ctl.update() || dirty) { labels.forEach((sp) => { sp.visible = cam.position.distanceToSquared(sp.position) > 3025; }); gl.render(scene, cam); dirty = false; }
  })();

  // ---- click a slot: what it holds, line by line, and the rest of its bay
  const mark = new THREE.LineSegments(new THREE.EdgesGeometry(unit), new THREE.LineBasicMaterial({ color: 0x111111 })); mark.visible = false; scene.add(mark);
  const info = $('info');
  let relist = null, shown = -1, seq = 0, all = false, last = null;
  const intro = () => { relist = null; info.className = 'm3-info idle'; info.innerHTML = `<h2>${M.occupied.toLocaleString()} slots in use</h2><div class="muted">${free.length.toLocaleString()} free · ${M.skus.toLocaleString()} SKUs<br>Drag to turn, scroll or pinch to zoom. Click a slot to see its stock.<br>Distances are approximate.</div>`; };
  const fillText = (s) => { const o = s[8] === null ? null : bayOcc(s[0]);
    return (s[8] === null ? 'free' : s[8] < 0 ? 'size not known' : 'cube fill ' + pct(s[8])) + (o ? ` · bay: ${o[0]} of ${o[1]} positions in use` : ''); };
  const lineRow = (sku, units, d) => {                      // d: the server's line for this stock (name, size, weight, client), when it has come
    const name = (d && d.name) || N[sku] || '', bits = [];
    if (d) {
      if (d.client) bits.push(opts.clientLink && d.client_code ? `<a href="${esc(opts.clientLink(d.client_code))}">${esc(d.client)}</a>` : esc(d.client));
      if (d.size) bits.push(esc(d.size));
      if (d.kg) bits.push((+d.kg).toLocaleString(undefined, { maximumFractionDigits: 2 }) + ' kg');
      if (d.defective) bits.push('<b>defective</b>');
    }
    return `<tr><td><b>${esc(sku)}</b>${name ? `<div class="muted">${esc(name)}</div>` : ''}${bits.length ? `<div class="muted">${bits.join(' · ')}</div>` : ''}</td><td>${Math.round(units).toLocaleString()}</td></tr>`;
  };
  // A rack bay is five levels (A at the floor) of two positions; codes read 912-07C-001. Slots the plan does not draw
  // (above a walkway, in a pillar column) show as a dash.
  const bayOf = (code) => { const m = /^(\d{3}-\d{2})([A-E])-(\d{3})$/.exec(code); return m && { bay: m[1], lev: m[2], pos: m[3] }; };
  const bayHTML = (i) => {
    const b = bayOf(S[i][0]); if (!b) return '';
    const cell = (lev, pos) => {
      const j = at.get(`${b.bay}${lev}-${pos}`);
      if (j === undefined) return '<td class="muted">–</td>';
      const s = S[j], t = s[8] === null ? 'free' : (s[8] < 0 ? '?' : pct(s[8])) + ' · ' + s[9].toLocaleString();
      return `<td${j === i ? ' class="on"' : ''}><a href="#" data-i="${j}">${t}</a></td>`;
    };
    return `<div class="m3-bay"><b>Bay ${esc(b.bay)}</b> <span class="muted">cube fill · units; tap a slot</span><table><tr><th></th><th>001</th><th>002</th></tr>` +
      [...'EDCBA'].map((lev) => `<tr><th>${lev}</th>${cell(lev, '001')}${cell(lev, '002')}</tr>`).join('') +
      '</table><div class="m3-more"><a href="#" data-bay="1">List everything in this bay</a></div></div>';
  };
  const bayAll = (i) => {
    const b = bayOf(S[i][0]); let h = `<div class="m3-more"><a href="#" data-i="${i}">← Back to ${esc(S[i][0])}</a></div><h2>Bay ${esc(b.bay)}</h2>`;
    for (const lev of 'EDCBA') for (const pos of ['001', '002']) {
      const j = at.get(`${b.bay}${lev}-${pos}`); if (j === undefined) continue;
      const s = S[j];
      h += `<div class="m3-sub"><a href="#" data-i="${j}">${esc(s[0])}</a> <span class="muted">${fillText(s)}${s[8] === null ? '' : ' · ' + s[9].toLocaleString() + ' units'}</span></div>` +
        (s[10] && s[10].length ? `<table>${s[10].map(([k, n]) => lineRow(k, n)).join('')}</table>` : '');
    }
    return h;
  };
  const show = (i, lines) => {
    info.className = 'm3-info';
    const s = S[i]; if (shown !== i) all = false;
    shown = i;
    if (!lines && last && last.i === i) lines = last.lines;
    mark.visible = true; mark.position.set(s[1], s[2], s[3]); mark.scale.set(s[4] + 0.3, Math.max(tall(s), 0.6) + 0.2, s[6] + 0.3); draw();
    const rows = lines ? lines.map((d) => lineRow(d.sku, d.units, d)) : s[10].map(([k, n]) => lineRow(k, n)), cut = all ? rows.length : 8;
    info.innerHTML = (relist ? '<div class="m3-more"><a href="#" data-back="1">← Back to the list</a></div>' : '') + `<h2>${esc(s[0])}</h2>` +
      (s[8] === null ? '<div class="muted">Free slot</div>'
        : `<div class="muted">${fillText(s)} · ${s[9].toLocaleString()} units · ${s[11]} SKU${s[11] === 1 ? '' : 's'}</div><table>${rows.slice(0, cut).join('')}</table>` +
          (rows.length > cut ? `<div class="m3-more"><a href="#" data-all="1">Show all ${rows.length} lines</a></div>` : '')) +
      bayHTML(i) + (opts.slotLink && s[8] !== null ? `<div class="m3-more"><a href="${esc(opts.slotLink(s[0]))}">Open on the Stock page</a></div>` : '');
    if (!lines && opts.detail && s[8] !== null) {            // the names are here already; size, weight and client come from the server
      const my = ++seq;
      Promise.resolve(opts.detail(s[0])).then((d) => { if (d && d.lines && d.lines.length) { last = { i, lines: d.lines }; if (my === seq && shown === i && info.querySelector('h2') && info.querySelector('h2').textContent === s[0]) show(i, d.lines); } }).catch(() => {});
    }
  };
  info.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-i], a[data-all], a[data-back], a[data-bay]');
    if (!a) return;
    e.preventDefault();
    if (a.dataset.back) { mark.visible = false; if (relist) relist(); else intro(); draw(); }
    else if (a.dataset.all) { all = true; show(shown); }
    else if (a.dataset.bay) { info.innerHTML = bayAll(shown); info.scrollTop = 0; }
    else { const i = +a.dataset.i; V.at(S[i]); show(i); info.scrollTop = 0; }
  });
  const ray = new THREE.Raycaster(); let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }, cam);
    const h = ray.intersectObjects([occM, freeM], false)[0];
    if (h) show((h.object === occM ? occ : free)[h.instanceId]); else { mark.visible = false; if (relist) relist(); else intro(); draw(); }
  });

  // ---- lists in the panel: search results, a client's stock, the two highlights. Every row opens its slot.
  const list = (set, title, sub, rows, val) => {            // title and sub are plain text; rows = the order to show (default: the set's)
    rows = rows || [...set];
    relist = () => list(set, title, sub, rows, val);
    info.className = 'm3-info';
    info.innerHTML = `<h2>${esc(title)}</h2><div class="muted">${esc(sub)}</div><table>` +
      rows.slice(0, 40).map((i) => `<tr><td><a href="#" data-i="${i}">${esc(S[i][0])}</a></td><td>${S[i][8] === null ? 'free' : val ? val(S[i]) : S[i][9].toLocaleString()}</td></tr>`).join('') +
      '</table>' + (rows.length > 40 ? `<div class="muted">and ${(rows.length - 40).toLocaleString()} more slots</div>` : '');
  };
  const plural = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
  const lowList = () => {
    const by = mode === 'lowfill' ? 8 : 9;
    const rows = occ.filter((i) => isLow(S[i])).sort((a, b) => S[a][by] - S[b][by] || (S[a][0] < S[b][0] ? -1 : 1));
    list(new Set(rows), `${plural(rows.length, 'slot')} ${lowText()}`, `of ${occ.length.toLocaleString()} with stock, lowest first` + (mode === 'lowfill' ? '; slots without a known size are left out' : ''),
      rows, mode === 'lowfill' ? (s) => pct(s[8]) : null);
  };

  // ---- search: the start of a location, or part of a SKU or of a product name. A free slot is found by its location.
  const hay = S.map((s) => (s[10] && s[10].length ? s[10].map(([k]) => (k + '\n' + (N[k] || '')).toLowerCase()) : null));
  let timer, timer2;
  const find = (t) => {
    t = t.trim().toLowerCase(); hits = null; fhits = null; hitName = 'found';
    if (t.length > 1) {
      const set = new Set(), fset = new Set(); let units = 0;
      S.forEach((s, i) => {
        const byCode = s[0].toLowerCase().startsWith(t);
        if (s[8] === null) { if (byCode) fset.add(i); return; }
        let any = byCode;
        if (hay[i]) hay[i].forEach((h, k) => { if (h.includes(t)) { any = true; units += s[10][k][1]; } });
        if (any) set.add(i);
      });
      if (set.size) {
        hits = set; fhits = fset.size ? fset : null; const one = [...set][0];
        if (set.size <= 60) V.at(S[one]);
        list(set, plural(set.size, 'slot'), `match “${t}”${units ? ' · ' + units.toLocaleString() + ' units of it' : ''}${fset.size ? ' · and ' + plural(fset.size, 'free slot') : ''}`);
        if (set.size === 1 && !fset.size) show(one);
      } else if (fset.size) {
        fhits = fset; const one = [...fset][0];
        if (fset.size <= 60) V.at(S[one]);
        list(fset, plural(fset.size, 'free slot'), `match “${t}”`);
        if (fset.size === 1) show(one);
      } else { relist = null; info.className = 'm3-info'; info.innerHTML = `<h2>Nothing found</h2><div class="muted">No location, SKU or product name matches “${esc(t)}”.</div>`; }
    } else if (LOW[mode]) lowList(); else intro();
    paint();
  };
  const markCodes = (codes, name, sub) => {                 // show these slot codes in blue; returns how many are on the plan
    const set = new Set(); codes.forEach((c) => { const i = at.get(c); if (i !== undefined && S[i][8] !== null) set.add(i); });
    hits = set.size ? set : null; fhits = null; hitName = name || 'marked';
    if (set.size) { list(set, plural(set.size, 'slot'), sub || hitName); if (set.size <= 60) V.at(S[[...set][0]]); }
    paint(); return set.size;
  };

  // ---- the controls. The two highlights and their number box are added here, so the page's own HTML stays as it was.
  const q = $('q'), modeSel = $('mode');
  q.placeholder = 'Location, SKU or product name'; q.setAttribute('aria-label', 'Find a location, a SKU or a product name');
  const lowOpt = {};
  Object.keys(LOW).forEach((m) => { lowOpt[m] = document.createElement('option'); lowOpt[m].value = m; modeSel.appendChild(lowOpt[m]); });
  const lowLabels = () => Object.keys(LOW).forEach((m) => { lowOpt[m].textContent = LOW[m].replace('{n}', TH[m]); });
  lowLabels();
  const th = document.createElement('input');
  th.type = 'number'; th.min = '1'; th.step = '1'; th.inputMode = 'numeric'; th.className = 'm3-th'; th.hidden = true; th.setAttribute('data-m', 'th');
  th.setAttribute('aria-label', 'Change the number of this highlight');
  modeSel.insertAdjacentElement('afterend', th);
  const setMode = (m) => {
    mode = m; modeSel.value = m; hits = null; fhits = null; q.value = ''; mark.visible = false;
    th.hidden = !LOW[m];
    if (LOW[m]) { th.value = TH[m]; lowList(); } else intro();
    paint();
  };
  const setThreshold = (v) => { v = Math.round(+v); if (!LOW[mode] || !(v > 0)) return; TH[mode] = v; lowLabels(); if (!hits && !fhits) lowList(); paint(); };
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => find(q.value), 250); });
  modeSel.addEventListener('change', () => setMode(modeSel.value));
  th.addEventListener('input', () => { clearTimeout(timer2); timer2 = setTimeout(() => setThreshold(th.value), 300); });
  root.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => V[b.dataset.v]()));
  const sel = $('aisle'); sel.innerHTML = '<option value="">Aisle…</option>' + Array.from({ length: 11 }, (_, a) => `<option>${906 + a}</option>`).join('');
  sel.addEventListener('change', () => { if (sel.value) V.aisle(+sel.value); });
  $('asof').textContent = 'stock of ' + M.asof;
  intro(); paint();
  if (opts.find) { q.value = opts.find; find(opts.find); }
  const api = { V, S, find, show, markCodes, set: setMode, setThreshold, draw, free: free.length, occ: occ.length, settled: () => !fly };
  window.map3d = api;
  return api;
}
