// What the Stock page, the map's slot panel and a client's "show on the map" ask the server for on the Mac, worked out
// here from the published stock instead (app/office/publish.py, stock_part):
//   stock.products  [[sku, product name, size text, kg], ...]            in the order of views.stock_products
//   stock.lines     [[slot code, product index, units, defective 0/1, client index], ...]   ordered by slot, SKU, age
//   stock.clients   [[client code, client name], ...]                    only when the pages are made for a role that sees clients
//   stock.slots     the map's rows (slot code first)   ·   stock.other_slots  slot codes the floor plan does not draw
// Each function mirrors one view in app/office/views.py; app/office/tests_publish.py runs both on the same stock and
// compares the answers. Letters fold as in the database (SQLite's LIKE): only A to Z.
(function (root) {
  'use strict';
  const low = (s) => String(s).replace(/[A-Z]+/g, (c) => c.toLowerCase());
  const round = (x) => { const r = Math.round(x); return Math.abs(x % 1) === 0.5 && r % 2 ? r - 1 : r; };   // as the server rounds: a half goes to the even number
  const SHOWN = 300;

  function owner(stock, ln) {
    const c = stock.clients && stock.clients[ln[4]];
    return c ? { client: c[1] || c[0], client_code: c[0] } : {};
  }

  // views.stock: lines whose SKU or product name holds the text, or whose slot code starts with it; the first 300, the
  // totals of all of them, and for a text that matches nothing but is a slot's code: that the slot is free.
  function search(stock, q) {
    q = String(q || '').trim().slice(0, 80);
    const out = { q, rows: [], more: 0, summary: null, free: null };
    if (q.length < 2) return out;
    const t = low(q), P = stock.products, slots = new Set(), prods = new Set();
    let n = 0, units = 0;
    for (const ln of stock.lines) {
      const p = P[ln[1]];
      if (!(low(p[0]).includes(t) || low(p[1]).includes(t) || low(ln[0]).startsWith(t))) continue;
      n += 1; units += ln[2]; slots.add(ln[0]); prods.add(ln[1]);
      if (out.rows.length < SHOWN) out.rows.push(Object.assign({ code: ln[0], sku: p[0], name: p[1], units: ln[2], defective: !!ln[3] }, owner(stock, ln)));
    }
    out.more = Math.max(0, n - out.rows.length);
    if (n) out.summary = { units, slots: slots.size, skus: prods.size };
    else {
      const same = (c) => low(c) === t;
      const row = stock.slots.find((s) => same(s[0]));
      out.free = row ? row[0] : (stock.other_slots || []).find(same) || null;
    }
    return out;
  }

  // views.map_slot: what one slot holds, biggest line first.
  function slotLines(stock, code) {
    if (!stock._by) {
      stock._by = new Map();
      stock.lines.forEach((ln) => { if (!stock._by.has(ln[0])) stock._by.set(ln[0], []); stock._by.get(ln[0]).push(ln); });
    }
    const lines = (stock._by.get(code) || []).slice();
    lines.sort((a, b) => b[2] - a[2]);                    // equal amounts stay in SKU order: the lines come that way, and the sort keeps it
    return lines.map((ln) => {
      const p = stock.products[ln[1]];
      return Object.assign({ sku: p[0], name: p[1], units: round(ln[2]), defective: !!ln[3], size: p[2], kg: p[3] }, owner(stock, ln));
    });
  }

  // views.map_client: the slots that hold a client's stock; null for a client without stock here.
  function clientCodes(stock, code) {
    const ci = (stock.clients || []).findIndex((c) => c[0] === code);
    if (ci < 0) return null;
    const set = new Set();
    stock.lines.forEach((ln) => { if (ln[4] === ci) set.add(ln[0]); });
    return { client: stock.clients[ci][1] || stock.clients[ci][0], codes: [...set] };       // in order already: the lines come ordered by slot
  }

  // views.product_names: one name per SKU text, the first in the products' order.
  function names(stock) {
    const N = Object.create(null);
    stock.products.forEach((p) => { if (p[1] && !(p[0] in N)) N[p[0]] = p[1]; });
    return N;
  }

  const api = { search, slotLines, clientCodes, names };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.omp511Stock = api;
})(typeof window !== 'undefined' ? window : globalThis);
