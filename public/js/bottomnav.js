/* ---------- phone bottom navbar ----------
   A copy of the header tabs, shown on phones only (css/bottomnav.css).
   It is a <nav>, so showTab()'s "nav button" handling, the click binding in
   core.js and the [data-perm] gating in render() all apply to it unchanged.
   Hides while scrolling down, comes back on scroll up / near the top / at the end. */
(() => {
  const top = document.querySelector('header nav');
  const bar = document.createElement('nav');
  bar.className = 'bnav';
  bar.id = 'bnav';
  bar.setAttribute('aria-label', 'เมนูหลัก');
  bar.innerHTML = top.innerHTML.replace('id="menuBadge"', 'id="menuBadge2"') + '<span class="bn-ind" aria-hidden="true"></span>';
  document.body.appendChild(bar);

  // the raised gold circle is one element that slides under whichever tab is on (css/bottomnav.css .bn-ind)
  const ind = bar.querySelector('.bn-ind');
  const place = () => {
    const on = bar.querySelector('button.on:not(.hidden)');
    ind.classList.toggle('off', !on);
    if (on) ind.style.transform = `translateX(${on.offsetLeft + on.offsetWidth / 2 - ind.offsetWidth / 2}px)`;
  };
  // no slide on the first paint: it would fly in from the left edge
  requestAnimationFrame(() => { place(); requestAnimationFrame(() => ind.classList.add('ready')); });
  new MutationObserver(place).observe(bar, { attributes: true, attributeFilter: ['class'], subtree: true });
  // a tab's width can change after the switch (a badge count, a tab shown by permission): follow it
  if ('ResizeObserver' in window) { const ro = new ResizeObserver(place); bar.querySelectorAll('button').forEach(b => ro.observe(b)); }
  window.addEventListener('resize', place);
  // what is really visible can be shorter than the layout viewport (zoomed in, a toolbar or keyboard over the
  // page): lift the bar by the hidden part so its bottom row is never cut off
  const vv = window.visualViewport;
  if (vv) {
    const lift = () => bar.style.setProperty('--vv-gap', Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) + 'px');
    vv.addEventListener('resize', lift); vv.addEventListener('scroll', lift); lift();
  }

  // keep the second badge in step with the header one (render() updates #menuBadge)
  const src = document.getElementById('menuBadge'), dst = document.getElementById('menuBadge2');
  new MutationObserver(() => { dst.textContent = src.textContent; dst.className = src.className; })
    .observe(src, { childList: true, characterData: true, subtree: true, attributes: true });

  let lastY = window.scrollY, ticking = false;
  const show = on => bar.classList.toggle('away', !on);
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = window.scrollY, atEnd = window.innerHeight + y >= document.documentElement.scrollHeight - 4;
      if (y < 60 || atEnd || y < lastY - 6) show(true);
      else if (y > lastY + 6) show(false);
      lastY = y; ticking = false;
    });
  }, { passive: true });

  // switching tab: start the new page at the top with the bar visible
  bar.addEventListener('click', e => { if (e.target.closest('button')) { window.scrollTo(0, 0); show(true); } });
})();
