/* Hero: fit the name to the full width, sit it just behind the portrait's
   head, ease it upward on scroll, and keep the bar light over the stone. */
(() => {
  const hero = document.querySelector('[data-vg]');
  if (!hero) return;
  const word = hero.querySelector('[data-fit]');
  const name = hero.querySelector('.vg-name');
  const fig = hero.querySelector('.vg-portrait');
  const nav = document.querySelector('[data-nav]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const fit = () => {
    const gutter = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gutter')) || 24;
    const avail = hero.clientWidth - (innerWidth <= 900 ? Math.max(14, gutter * 0.7) : Math.min(gutter * 1.2, 72)) * 2;
    word.style.setProperty('--fit', '100px');
    const w = word.getBoundingClientRect().width;
    const size = Math.max(40, (100 * avail) / w);
    word.style.setProperty('--fit', size.toFixed(2) + 'px');
    const capH = size * 0.72;
    // phones: size the portrait from the screen height so the name always has room above it
    if (innerWidth <= 900) {
      const vh = innerHeight, footH = 150, navH = 84;
      const nameTopWanted = navH + 12 + Math.max(0, (vh - 700) * 0.18);
      let figH = vh - footH - (nameTopWanted + capH * 0.55);
      let figW = figH * (1024 / 1180);
      const maxW = Math.min(innerWidth * 1.14, 540);
      if (figW > maxW) { figW = maxW; figH = figW * (1180 / 1024); }
      fig.style.width = figW.toFixed(1) + 'px';
      fig.style.height = figH.toFixed(1) + 'px';
    } else {
      fig.style.width = ''; fig.style.height = '';
    }
    // the head should overlap the lower part of the letters
    const figTop = fig.getBoundingClientRect().top - hero.getBoundingClientRect().top;
    const headTop = figTop + fig.getBoundingClientRect().height * 0.02;
    const top = Math.max(innerWidth <= 900 ? 92 : 96, headTop - capH * 0.6);
    hero.style.setProperty('--name-top', top.toFixed(1) + 'px');
  };
  const run = () => requestAnimationFrame(fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(run);
  run();
  addEventListener('resize', run);
  const img = fig.querySelector('img');
  if (img && !img.complete) img.addEventListener('load', run, { once: true });

  // the name drifts up a little slower than the page
  if (!reduce) {
    let t = false;
    addEventListener('scroll', () => {
      if (t) return; t = true;
      requestAnimationFrame(() => {
        t = false;
        const y = Math.min(scrollY, innerHeight);
        hero.style.setProperty('--name-y', (y * -0.18).toFixed(1) + 'px');
      });
    }, { passive: true });
  }

  // light, see-through bar only near the top of the stone; once content starts
  // passing under it, it goes back to the dark pill
  if (nav) {
    let q = false;
    const set = () => { q = false; nav.classList.toggle('nav--light', scrollY < hero.offsetHeight * 0.3); };
    addEventListener('scroll', () => { if (!q) { q = true; requestAnimationFrame(set); } }, { passive: true });
    addEventListener('resize', set);
    set();
  }
})();
