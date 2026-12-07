/* A client's page: the zone table shows the 12 biggest zones first; the button shows the rest. */
(() => {
  const b = document.getElementById('morezones');
  if (!b) return;
  b.addEventListener('click', () => {
    document.querySelectorAll('tr.more').forEach((r) => { r.hidden = false; });
    b.parentNode.remove();
  });
})();
