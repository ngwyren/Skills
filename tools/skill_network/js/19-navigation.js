  // ---------- navigation: a mouse or a touchpad ----------
  // With a touchpad: two fingers turn the network (with Shift they slide it), a pinch or Cmd/Ctrl + two fingers zooms, a
  // press and drag (or a three-finger drag, on a Mac set so) slides it, with Shift it turns, and 0, a double tap or a double tap with two fingers goes back to the start. A page never sees three
  // fingers on a touchpad: where the system turns a three-finger tap into a middle click (Linux, Windows when set so, a
  // Mac with a helper app), two of them reset the view as well. A Mac alone sends nothing for it.
  const NAVSEEN_KEY = 'skill-net-nav-seen';
  const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
  function setNav(mode, quiet) { // the page noticed a mouse or a touchpad: the network answers to its gestures from now on
    NAV = mode === 'mouse' ? 'mouse' : 'touchpad';
    if (!quiet) { try { localStorage.setItem(NAVSEEN_KEY, NAV); } catch (e) { /* no storage: it guesses again next time */ } }
  }
  { // until the first movement tells: what it was last time, else a touchpad on a Mac, which rarely has a middle button
    let seen = null;
    try { seen = localStorage.getItem(NAVSEEN_KEY); } catch (e) { /* no storage */ }
    setNav(seen === 'mouse' || seen === 'touchpad' ? seen : MAC ? 'touchpad' : 'mouse', true);
  }

  // Liquid glass bends light at its edges like a lens: near the rim, what lies behind is pulled in towards the middle and
  // seen magnified, while the middle stays clear. The bend grows from nothing at the very rim and dies away again before
  // the middle, and it never folds over, so whatever slides in under the glass is never hidden, doubled or made to jump:
  // it stretches as it comes in and settles. A map for each panel says how far each point is pushed (red sideways,
  // green up and down); it is drawn again whenever the panel changes size. Only Chromium can bend what lies behind an
  // element; elsewhere the panels keep the plain blur.
  const LENS_K = 4; // how strong the bend is: the edge magnifies up to about 4 times; past 5.2 it would fold
  const LENS_OK = !!window.chrome && CSS.supports('backdrop-filter', 'url(#a) blur(1px)');
  // A map is worked out only along the edges (the middle moves nothing), once for each size, and turned into an image
  // off the main thread: made all at once as a panel opened, it held up the opening's first frames.
  const LENS_MAPS = new Map(), LE = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
  function lensMap(w, h, rad, band) {
    const key = `${w}x${h}x${rad}x${band}`;
    let p = LENS_MAPS.get(key);
    if (p) return p;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data, hw = w / 2, hh = h / 2, r = Math.min(rad, hw, hh);
    new Uint32Array(d.buffer).fill(LE ? 0xff808080 : 0x808080ff); // mid-grey: nothing moves
    const e = Math.ceil(Math.max(band, r)) + 1, skip = w - e > e;
    for (let y = 0; y < h; y++) {
      const mid = skip && y >= e && y < h - e;
      for (let x = 0; x < w; x++) {
        if (mid && x === e) { x = w - e - 1; continue; } // past the middle of the row
        const px = x + .5 - hw, py = y + .5 - hh, qx = Math.abs(px) - (hw - r), qy = Math.abs(py) - (hh - r);
        let nx, ny, dist; // the way out through the nearest edge, and how far inside it the point lies
        if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy) || 1; nx = qx / l; ny = qy / l; dist = r - l; }
        else if (qx > qy) { nx = 1; ny = 0; dist = r - qx; } else { nx = 0; ny = 1; dist = r - qy; }
        nx *= Math.sign(px) || 1; ny *= Math.sign(py) || 1;
        // how far in a point is, 0 at the rim and 1 at the band's inner end, and the push there, largest halfway: it is
        // taken from that much nearer the rim, LENS_K * band * u^2 (1 - u)^2 pixels, which is 0 and flat at both ends
        const u = clamp(dist / band, 0, 1), a = 16 * u * u * (1 - u) * (1 - u), o = (y * w + x) * 4;
        d[o] = 128 + nx * a * 127; d[o + 1] = 128 + ny * a * 127; d[o + 2] = 128; d[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    p = new Promise(res => {
      const now = () => res(c.toDataURL());
      c.toBlob(b => { if (!b) return now(); const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = now; fr.readAsDataURL(b); });
    });
    if (LENS_MAPS.size >= 48) LENS_MAPS.delete(LENS_MAPS.keys().next().value);
    LENS_MAPS.set(key, p);
    return p;
  }
  const lensFx = []; // each lens panel's filter, set again when the theme changes what glass does to what is behind it
  const lensOf = new WeakMap(); // each lens panel's hold and release, for while it opens or folds
  const glassFx = () => getComputedStyle(document.documentElement).getPropertyValue('--glass-fx').trim() || 'saturate(190%) brightness(1.06)';
  if (LENS_OK) {
    const NS = 'http://www.w3.org/2000/svg', defs = document.createElementNS(NS, 'svg');
    defs.setAttribute('width', '0'); defs.setAttribute('height', '0'); defs.setAttribute('aria-hidden', 'true');
    defs.style.position = 'absolute'; document.body.append(defs);
    document.querySelectorAll('.glass').forEach((el, n) => {
      const id = 'lens' + n, f = document.createElementNS(NS, 'filter'), im = document.createElementNS(NS, 'feImage');
      const dm = document.createElementNS(NS, 'feDisplacementMap'), fl = document.createElementNS(NS, 'feFlood');
      const mg = document.createElementNS(NS, 'feMerge'), mA = document.createElementNS(NS, 'feMergeNode'), mB = document.createElementNS(NS, 'feMergeNode');
      f.id = id; f.setAttribute('color-interpolation-filters', 'sRGB'); f.setAttribute('filterUnits', 'userSpaceOnUse');
      f.setAttribute('x', '0'); f.setAttribute('y', '0');
      fl.setAttribute('flood-color', 'rgb(128, 128, 128)'); fl.setAttribute('result', 'still'); // mid-grey: where the map doesn't reach, nothing moves
      im.setAttribute('x', '0'); im.setAttribute('y', '0'); im.setAttribute('result', 'bend'); im.setAttribute('preserveAspectRatio', 'none');
      mA.setAttribute('in', 'still'); mB.setAttribute('in', 'bend'); mg.setAttribute('result', 'map'); mg.append(mA, mB);
      dm.setAttribute('in', 'SourceGraphic'); dm.setAttribute('in2', 'map');
      dm.setAttribute('xChannelSelector', 'R'); dm.setAttribute('yChannelSelector', 'G');
      f.append(fl, im, mg, dm); defs.append(f);
      let last = '', on = false, held = false, settle = false, tw = 0;
      const bl = getComputedStyle(el).getPropertyValue('--glass-blur').trim() || '2.5px';
      const fx = v => { el.style.backdropFilter = `url(#${id}) blur(${bl}) ${v}`; };
      const bendTo = (to, ms) => { // the bend's strength, eased
        cancelAnimationFrame(tw);
        const from = parseFloat(dm.getAttribute('scale')) || 0, t0 = performance.now();
        if (RM || ms <= 0 || from === to) { dm.setAttribute('scale', to.toFixed(2)); return; }
        const tick = now => {
          const u = clamp((now - t0) / ms, 0, 1);
          dm.setAttribute('scale', (from + (to - from) * (1 - (1 - u) ** 3)).toFixed(2));
          if (u < 1) tw = requestAnimationFrame(tick);
        };
        tw = requestAnimationFrame(tick);
      };
      const draw = () => {
        if (held) return; // a pane on the move keeps its filter until it rests
        const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight), key = w + 'x' + h;
        if (!w || !h || key === last) return;
        last = key;
        const rad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, band = Math.min(22, h / 2);
        const bend = band * LENS_K / 8; // positive: take from nearer the rim, so the edge magnifies
        // the filter takes the new size at once, with the old map stretched to it until the new one comes a moment later;
        // coming to rest, the bend stays out until the map for the new size is in, then eases back
        f.setAttribute('width', w); f.setAttribute('height', h); im.setAttribute('width', w); im.setAttribute('height', h);
        bendTo(settle ? 0 : bend, 0);
        setTimeout(() => { // after this frame
          if (last !== key || held) return;
          lensMap(w, h, rad, band).then(url => {
            if (last !== key || held) return; // its size changed again, or it moves again, meanwhile
            im.setAttribute('href', url);
            if (settle) { settle = false; bendTo(bend, 260); }
            if (!on) { on = true; lensFx.push(fx); fx(glassFx()); }
          });
        });
      };
      // While a pane opens or folds, its bend eases out in a moment and the filter covers all the room the pane will take;
      // once it rests, the bend for its new size eases back in. A map made afresh for every frame of the move came a frame
      // or two late and stretched meanwhile, so what showed through the edges shook as the pane moved.
      lensOf.set(el, {
        hold: (w, h) => {
          held = true;
          f.setAttribute('width', Math.max(w, +f.getAttribute('width') || 0)); f.setAttribute('height', Math.max(h, +f.getAttribute('height') || 0));
          bendTo(0, 110);
        },
        release: () => { if (!held) return; held = false; settle = true; last = ''; draw(); },
      });
      new ResizeObserver(draw).observe(el); draw();
    });
  }

