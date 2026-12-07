/* The Clients table: sort by a column, show only clients with a sign, find by name. All on the rows already in the page. */
(() => {
  const table = document.getElementById('clients');
  if (!table) return;
  const body = table.tBodies[0], rows = [...body.rows], shown = document.getElementById('shown'), q = document.getElementById('cq');
  let sign = '';
  const filter = () => {
    const t = (q.value || '').trim().toLowerCase();
    let n = 0;
    rows.forEach((r) => {
      const signs = r.dataset.signs ? r.dataset.signs.split('|') : [];
      const ok = (!t || r.dataset.name.includes(t)) && (!sign || (sign === 'any' ? signs.length > 0 : signs.includes(sign)));
      r.hidden = !ok; if (ok) n += 1;
    });
    shown.textContent = n === rows.length ? `${rows.length.toLocaleString()} clients.` : `${n.toLocaleString()} of ${rows.length.toLocaleString()} clients shown.`;
  };
  document.querySelectorAll('.chip[data-f]').forEach((b) => b.addEventListener('click', () => {
    sign = b.dataset.f;
    document.querySelectorAll('.chip[data-f]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    filter();
  }));
  q.addEventListener('input', filter);
  table.querySelectorAll('th[data-k]').forEach((th) => th.querySelector('button').addEventListener('click', () => {
    const k = th.dataset.k, text = k === 'name';
    const dir = th.getAttribute('aria-sort') === 'descending' ? 'ascending' : th.getAttribute('aria-sort') === 'ascending' ? 'descending' : (text ? 'ascending' : 'descending');
    table.querySelectorAll('th[aria-sort]').forEach((x) => x.removeAttribute('aria-sort'));
    th.setAttribute('aria-sort', dir);
    const val = (r) => { const v = r.dataset['v' + k[0].toUpperCase() + k.slice(1)]; return text ? v : (v === '' ? null : parseFloat(v)); };
    const sign_ = dir === 'ascending' ? 1 : -1;
    rows.sort((a, b) => {
      const x = val(a), y = val(b);
      if (x === null && y === null) return 0;
      if (x === null) return 1;                             // rows without a value stay at the end either way
      if (y === null) return -1;
      return text ? sign_ * x.localeCompare(y) : sign_ * (x - y);
    });
    rows.forEach((r) => body.appendChild(r));
  }));
  filter();
})();
