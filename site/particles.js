/* Portrait disintegration.
   The photo stays a sharp image at rest. Scrolling past the hero crumbles it
   into dust from the right, carried off up and to the right; scrolling back
   brings the dust home. A cursor or finger crumbles the spot it touches; that
   dust drifts off and the hole fills back in a couple of seconds later.

   Two canvases sit over the photo while anything is crumbling:
   - crumb: the photo itself with soft holes punched where pieces have left
   - dust:  the loose pieces, drawn into a pixel buffer */

(() => {
  const fig = document.querySelector('[data-lens]');
  const img = fig && fig.querySelector('[data-portrait]');
  if (!fig || !img) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return; // the photo simply stays put

  const mk = (cls) => {
    const c = document.createElement('canvas');
    c.className = cls; c.setAttribute('aria-hidden', 'true');
    fig.appendChild(c);
    return c;
  };
  const crumb = mk('portrait__crumb');
  const dust = mk('portrait__dust');
  const sparks = mk('portrait__sparks');
  const sctx = sparks.getContext('2d');
  const cctx = crumb.getContext('2d');
  const dctx = dust.getContext('2d');
  const holes = document.createElement('canvas');
  const hctx = holes.getContext('2d');
  if (!cctx || !dctx || !hctx) return;
  fig.style.touchAction = 'pan-y';

  const little = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
  const pack = (r, g, b, a) => (little ? ((a << 24) | (b << 16) | (g << 8) | r) : ((r << 24) | (g << 16) | (b << 8) | a)) >>> 0;

  // geometry
  let cw = 0, ch = 0, dpr = 1, W = 0, H = 0;
  let DW = 0, DH = 0, ddpr = 1, OX = 0, OY = 0; // the dust layer is bigger than the photo
  let cols = 0, rows = 0, step = 4; // grid in CSS px
  // pieces
  let n = 0, cell, hx, hy, col, rgb, thr, vx, vy, spin, touchT, ember, edges = [];
  let hole, holeData, dustImg, dustBuf;
  let built = false, raf = 0, scrollP = 0;
  // entry: the photo assembles from its own embers and ash (the scroll crumble, reversed)
  let intro = scrollY < 40 ? 1 : 0, introStart = 0;
  const INTRO_MS = 2600;
  if (intro) fig.classList.add('is-crumbling');
  const pointer = { on: false };
  const R = () => Math.max(20, Math.min(36, cw * 0.055)); // touch radius, CSS px

  function build() {
    const r = fig.getBoundingClientRect();
    cw = r.width; ch = r.height;
    if (!cw || !ch || !img.naturalWidth) return false;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.round(cw * dpr); H = Math.round(ch * dpr);
    crumb.width = W; crumb.height = H; crumb.style.width = cw + 'px'; crumb.style.height = ch + 'px';
    // dust streams past the photo's edges: room to the right and above
    ddpr = Math.min(1.25, dpr);
    OX = cw * 0.15; OY = ch * 0.35;
    const dcw = cw * 1.85, dch = ch * 1.35;
    DW = Math.round(dcw * ddpr); DH = Math.round(dch * ddpr);
    dust.width = DW; dust.height = DH;
    Object.assign(dust.style, { width: dcw + 'px', height: dch + 'px', left: -OX + 'px', top: -OY + 'px', right: 'auto', bottom: 'auto' });
    sparks.width = DW; sparks.height = DH;
    Object.assign(sparks.style, { width: dcw + 'px', height: dch + 'px', left: -OX + 'px', top: -OY + 'px', right: 'auto', bottom: 'auto' });

    step = cw < 520 ? 2.6 : 2.5; // fine grain
    cols = Math.ceil(cw / step); rows = Math.ceil(ch / step);
    holes.width = cols; holes.height = rows;
    hole = hctx.createImageData(cols, rows);
    holeData = new Uint32Array(hole.data.buffer);
    dustImg = dctx.createImageData(DW, DH);
    dustBuf = new Uint32Array(dustImg.data.buffer);

    // sample the photo once per cell
    const off = document.createElement('canvas');
    off.width = cols; off.height = rows;
    const o = off.getContext('2d', { willReadFrequently: true });
    o.drawImage(img, 0, 0, cols, rows);
    const data = o.getImageData(0, 0, cols, rows).data;
    const keep = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = (j * cols + i) * 4;
      if (data[k + 3] > 110) keep.push(j * cols + i);
    }
    n = keep.length;
    // outline pieces (next to transparency): where the idle sparks lift off
    const solid = (i, j) => i >= 0 && j >= 0 && i < cols && j < rows && data[(j * cols + i) * 4 + 3] > 110;
    edges = [];
    cell = new Uint32Array(n); hx = new Float32Array(n); hy = new Float32Array(n);
    col = new Uint32Array(n); rgb = new Uint8Array(n * 3);
    thr = new Float32Array(n); vx = new Float32Array(n); vy = new Float32Array(n); spin = new Float32Array(n);
    ember = new Uint8Array(n);
    touchT = new Float64Array(n).fill(-1e9);
    for (let q = 0; q < n; q++) {
      const c = keep[q], i = c % cols, j = (c / cols) | 0, k = c * 4;
      cell[q] = c; hx[q] = (i + 0.5) * step; hy[q] = (j + 0.5) * step;
      if (!solid(i - 2, j) || !solid(i + 2, j) || !solid(i, j - 2)) edges.push(q);
      const ash = (v, a) => Math.min(255, Math.round(v * 0.42 + a * 0.58));
      rgb[q * 3] = ash(data[k], 74); rgb[q * 3 + 1] = ash(data[k + 1], 64); rgb[q * 3 + 2] = ash(data[k + 2], 60);
      ember[q] = Math.random() < 0.17 ? 1 + ((Math.random() * 3) | 0) : 0;
      col[q] = pack(rgb[q * 3], rgb[q * 3 + 1], rgb[q * 3 + 2], 255);
      // scroll: the right side goes first, with a ragged, dusty front
      thr[q] = 0.62 * (1 - hx[q] / cw) + 0.38 * Math.random();
      // each piece's way out: mostly up and to the right, a little scatter
      const a = -0.32 + (Math.random() - 0.5) * 0.8;
      const s = 0.6 + Math.random() * 1.1;
      vx[q] = Math.cos(a) * s; vy[q] = Math.sin(a) * s;
      spin[q] = Math.random() * Math.PI * 2;
    }
    return true;
  }

  const ease = (t) => t * t * (3 - 2 * t);
  const EMBER = [[255, 92, 26], [255, 150, 48], [255, 58, 28]];

  function frame(now) {
    const t = now / 1000;
    if (introStart) {
      const k = Math.min(1, (now - introStart) / INTRO_MS);
      intro = Math.pow(1 - k, 2.4); // quick gather, slow settle
      if (k >= 1) { intro = 0; introStart = 0; }
    }
    holeData.fill(0);
    dustBuf.fill(0);
    let active = false;
    const sp = Math.max(scrollP, intro) * 1.32; // so every piece has left before the hero is gone
    const SPAN = 0.28;         // how much scroll one piece takes to blow away
    const TOUCH_FLY = 1.9, TOUCH_BACK = 1.35, TOUCH_FILL = 0.5;
    const ds = Math.max(1, Math.round(ddpr * 1.1)); // fine grain, device px
    const W = DW, H = DH; // dust coordinates from here on
    let fresh = false;

    for (let q = 0; q < n; q++) {
      let hA = 0, dx = 0, dy = 0, dA = 0;
      // scroll crumble (reversible: a pure function of scroll)
      const u = (sp - thr[q]) / SPAN;
      fresh = false;
      if (u > 0) {
        fresh = u < 0.1;
        hA = 1;
        if (u < 1) {
          const k = ease(u);
          const dist = k * k * cw * 0.95;
          dx = vx[q] * dist + Math.sin(spin[q] + k * 6) * k * 10;
          dy = vy[q] * dist - k * 26;
          dA = 1 - k;
        }
      }
      // touch crumble (time based: fly, wait, fill back)
      const age = t - touchT[q];
      if (age < TOUCH_BACK + TOUCH_FILL) {
        active = true;
        const th = age < TOUCH_BACK ? 1 : 1 - (age - TOUCH_BACK) / TOUCH_FILL;
        if (th > hA) hA = th;
        if (u <= 0 && age < TOUCH_FLY) {
          fresh = age < 0.22;
          const k = age / TOUCH_FLY;
          const dist = (k * 0.35 + k * k * 1.1) * 110;
          dx = vx[q] * dist + 18 * k + Math.sin(spin[q] + age * 5) * 6 * k;
          dy = vy[q] * dist - k * k * 55;
          dA = Math.min(1, (1 - k) * 1.4);
        }
      }
      if (hA > 0) {
        holeData[cell[q]] = pack(0, 0, 0, Math.round(hA * 255));
        if (dA > 0.02) {
          const px = Math.round((hx[q] + dx + OX) * ddpr), py = Math.round((hy[q] + dy + OY) * ddpr);
          if (px >= 1 && py >= 1 && px < W - ds - 1 && py < H - ds - 1) {
            const e = ember[q] || (fresh ? 1 : 0);
            if (e) {
              // a glowing ember: hot core, orange halo
              const [r, g, b] = EMBER[e - 1];
              const a = Math.round(Math.min(1, dA * 1.25) * 255);
              const halo = pack(r, g, b, a >> 2);
              let row = py * W + px;
              for (let yy = -1; yy <= ds; yy++) for (let xx = -1; xx <= ds; xx++) {
                const i = row + yy * W + xx;
                if (yy < 0 || xx < 0 || yy >= ds || xx >= ds) { if (!dustBuf[i]) dustBuf[i] = halo; }
                else dustBuf[i] = pack(255, Math.min(255, g + 90), Math.min(255, b + 80), a);
              }
            } else {
              const c = pack(rgb[q * 3], rgb[q * 3 + 1], rgb[q * 3 + 2], Math.round(dA * 230));
              let row = py * W + px;
              for (let yy = 0; yy < ds; yy++, row += W) for (let xx = 0; xx < ds; xx++) dustBuf[row + xx] = c;
            }
          }
        }
      }
    }

    // the photo with its holes
    cctx.globalCompositeOperation = 'source-over';
    const CW = crumb.width, CH = crumb.height;
    cctx.clearRect(0, 0, CW, CH);
    cctx.drawImage(img, 0, 0, CW, CH);
    hctx.putImageData(hole, 0, 0);
    cctx.globalCompositeOperation = 'destination-out';
    cctx.imageSmoothingEnabled = true;
    cctx.drawImage(holes, 0, 0, CW, CH);
    dctx.putImageData(dustImg, 0, 0);

    const crumbling = scrollP > 0.001 || active || intro > 0;
    fig.classList.toggle('is-crumbling', crumbling);
    raf = crumbling || pointer.on ? requestAnimationFrame(frame) : 0;
  }
  const wake = () => { if (built && !raf) raf = requestAnimationFrame(frame); };

  // pieces are sorted by cell index, so a brush only walks its own rows
  const lowerBound = (v) => { let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; if (cell[m] < v) a = m + 1; else b = m; } return a; };
  const hit = (e) => {
    if (!built) return;
    const r = fig.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const rr = R(), r2 = rr * rr, t = performance.now() / 1000;
    const i0 = Math.max(0, Math.floor((x - rr) / step)), i1 = Math.min(cols - 1, Math.ceil((x + rr) / step));
    const j0 = Math.max(0, Math.floor((y - rr) / step)), j1 = Math.min(rows - 1, Math.ceil((y + rr) / step));
    if (i0 > i1 || j0 > j1) return;
    const last = j1 * cols + cols - 1;
    for (let q = lowerBound(j0 * cols); q < n && cell[q] <= last; q++) {
      const i = cell[q] % cols; if (i < i0 || i > i1) continue;
      const ddx = hx[q] - x, ddy = hy[q] - y, d2 = ddx * ddx + ddy * ddy;
      if (d2 > r2) continue;
      if (d2 > r2 * 0.45 && Math.random() < 0.5) continue; // ragged rim
      if (t - touchT[q] > 0.35) touchT[q] = t - Math.random() * 0.12;
    }
    wake();
  };
  fig.addEventListener('pointermove', (e) => { pointer.on = true; hit(e); });
  fig.addEventListener('pointerdown', (e) => { pointer.on = true; hit(e); });
  fig.addEventListener('pointerleave', () => { pointer.on = false; });
  fig.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') pointer.on = false; });
  fig.addEventListener('pointercancel', () => { pointer.on = false; });

  // scroll crumbles the whole portrait away
  let st = false;
  const readScroll = () => {
    st = false;
    if (!built) return;
    const r = fig.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, -r.top / (r.height * 0.8)));
    if (Math.abs(p - scrollP) > 0.0015) { scrollP = p; wake(); }
  };
  addEventListener('scroll', () => { if (!st) { st = true; requestAnimationFrame(readScroll); } }, { passive: true });

  const start = () => {
    built = build(); readScroll();
    if (!intro) return;
    if (!built) { intro = 0; fig.classList.remove('is-crumbling'); return; }
    // begin once the opening screen has cleared
    const go = () => {
      if (document.documentElement.classList.contains('is-ready')) { introStart = performance.now() + 150; wake(); }
      else requestAnimationFrame(go);
    };
    go();
  };
  const ready = () => (img.complete && img.naturalWidth ? start() : img.addEventListener('load', start, { once: true }));
  if (document.readyState === 'complete') ready(); else addEventListener('load', ready, { once: true });

  /* ---------- idle fire: sparks rising off the photo ---------- */
  const glow = (() => { // one soft ember sprite, tinted per spark with globalAlpha
    const g = document.createElement('canvas'); g.width = g.height = 32;
    const x = g.getContext('2d'), r = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, 'rgba(255,236,190,1)'); r.addColorStop(0.18, 'rgba(255,170,70,.95)');
    r.addColorStop(0.45, 'rgba(255,80,20,.35)'); r.addColorStop(1, 'rgba(255,40,10,0)');
    x.fillStyle = r; x.fillRect(0, 0, 32, 32); return g;
  })();
  const MAX = innerWidth < 700 ? 120 : 220, RATE = innerWidth < 700 ? 40 : 70; // sparks alive, per second
  const sp = []; let fireRaf = 0, lastT = 0, carry = 0, heroOn = true;
  const spawn = () => {
    for (let tries = 0; tries < 8; tries++) {
      // mostly from the outline (hair, shoulders), some from anywhere in the upper body
      const q = edges.length && Math.random() < 0.78 ? edges[(Math.random() * edges.length) | 0] : (Math.random() * n) | 0;
      if (Math.max(scrollP, intro) * 1.32 > thr[q]) continue;   // that piece is still dust
      if (hy[q] > ch * (0.45 + Math.random() * 0.6)) continue;
      sp.push({ x: hx[q], y: hy[q], vx: (Math.random() - 0.3) * 22, vy: -(40 + Math.random() * 80),
        life: 0, max: 1.6 + Math.random() * 2.4, size: 3.5 + Math.random() * 6, ph: Math.random() * 6.28 });
      return;
    }
  };
  function fire(now) {
    const t = now / 1000, dt = Math.min(0.05, lastT ? t - lastT : 0.016); lastT = t;
    if (built && sp.length < MAX && scrollP < 0.98) { carry += RATE * dt; while (carry >= 1) { carry--; spawn(); } }
    sctx.clearRect(0, 0, DW, DH);
    sctx.globalCompositeOperation = 'lighter';
    for (let i = sp.length - 1; i >= 0; i--) {
      const s = sp[i];
      s.life += dt;
      if (s.life >= s.max) { sp.splice(i, 1); continue; }
      const k = s.life / s.max;
      s.vx += (Math.sin(t * 1.7 + s.ph) * 10 + 4) * dt;  // a lazy breeze to the right
      s.vy -= 6 * dt;                                       // heat keeps lifting it
      s.x += s.vx * dt; s.y += s.vy * dt;
      const flick = 0.65 + 0.35 * Math.sin(t * 18 + s.ph * 3);
      sctx.globalAlpha = Math.max(0, (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85)) * flick;
      const z = s.size * (1 - k * 0.55) * ddpr;
      sctx.drawImage(glow, (s.x + OX) * ddpr - z, (s.y + OY) * ddpr - z, z * 2, z * 2);
    }
    sctx.globalAlpha = 1; sctx.globalCompositeOperation = 'source-over';
    fireRaf = heroOn && !document.hidden ? requestAnimationFrame(fire) : 0;
  }
  const lightFire = () => { if (!fireRaf && heroOn && !document.hidden) { lastT = 0; fireRaf = requestAnimationFrame(fire); } };
  new IntersectionObserver(([en]) => { heroOn = en.isIntersecting; if (heroOn) lightFire(); }).observe(fig);
  document.addEventListener('visibilitychange', lightFire);
  lightFire();

  let rt = 0, lastW = 0;
  addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      const w = fig.getBoundingClientRect().width;
      if (Math.abs(w - lastW) < 2) return;
      lastW = w;
      cancelAnimationFrame(raf); raf = 0;
      built = build();
      readScroll(); wake();
    }, 200);
  });
})();
