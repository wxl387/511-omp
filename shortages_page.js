/* The Shortages table: find by SKU, by packer or picker, by day, by status. All on the rows already in the page. */
(() => {
  const table = document.getElementById('shortages');
  if (!table) return;
  const rows = [...table.tBodies[0].rows], q = document.getElementById('sq'), who = document.getElementById('sn'), d = document.getElementById('sd'), shown = document.getElementById('sshown');
  const tight = (s) => s.toLowerCase().replace(/[^0-9a-z\u4e00-\u9fff]/g, '');
  const now = document.getElementById('stoday'), today = document.getElementById('shortfind').dataset.today;
  let status = '';
  now.addEventListener('click', () => { d.value = d.value === today ? '' : today; filter(); });
  const filter = () => {
    const raw = q.value.trim().toLowerCase(), t = tight(raw), w = who.value.trim().toLowerCase();
    let n = 0;
    rows.forEach((r) => {
      const ok = (!raw || r.dataset.sku.includes(raw) || (t && tight(r.dataset.sku).includes(t))) && (!w || r.dataset.who.includes(w)) && (!d.value || r.dataset.day === d.value) && (!status || r.dataset.solved === status);
      r.hidden = !ok; if (ok) n += 1;
    });
    table.hidden = !n;
    now.setAttribute('aria-pressed', String(d.value === today));
    shown.textContent = n ? `${n.toLocaleString()} ${n === 1 ? 'report' : 'reports'}${n < rows.length ? ` of ${rows.length.toLocaleString()}` : ''}, newest first.` : 'No report found.';
  };
  q.addEventListener('input', filter); who.addEventListener('input', filter); d.addEventListener('change', filter); d.addEventListener('input', filter);
  document.querySelectorAll('#shortfind [data-s]').forEach((b) => b.addEventListener('click', () => {
    status = b.dataset.s;
    document.querySelectorAll('#shortfind [data-s]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    filter();
  }));
  filter();
})();
