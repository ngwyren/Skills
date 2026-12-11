  // ---------- glass panes that come and go as a skill card does ----------
  // The search's list, a dot's tip and the chip of a group shown on its own come and go as the card does (see wave), at
  // its pace. Coming, the glass fades in while a front of light crosses it from one side, fast at first, and the contents
  // come into focus behind it, drawn on the GPU from a picture of them, until the page's own copy takes over. Going, the
  // light gathers in the rim, the front goes back the way it came with the contents going out of focus ahead of it, and
  // the glass fades as it gets there. New contents while one shows come in over the old ones (hold, then open).
  // host: what is shown or hidden; pane: its glass, with the rim prim; sel: the pane's selector in the style sheet; wrap:
  // the class of what it sits in, where its style needs that; fit: more style for the picture; shown: once the copy is in.
  // Without the GPU, or with less motion wanted, ok is false and each keeps a plainer way.
  // carry: opened again as it goes, what it showed stays for the new contents to come in over (not so for the tip, which
  // moves to the next dot: the last name, carried over to it, showed there in a pane of the wrong size)
  function makePop({ host, pane = host, prim, dir = 1, sel, wrap = '', fit = () => '', shown = () => {}, carry = true }) {
    const PACE = 1.4, ms = t => t * PACE, rv = t => ms(t) * 1.5; // the skill card's times
    const outCubic = u => 1 - (1 - u) ** 3, smooth = u => u * u * (3 - 2 * u);
    const wait = t => new Promise(r => setTimeout(r, t));
    const ok = () => prim.ok && !RM;
    let token = 0, closing = false, glass = null, picKey = '';
    // what it shows: the theme, how its list is scrolled (fit), its size and its contents, less the rim's canvas,
    // whose size changes as it draws
    const keyNow = () => (DARK ? 'd' : 'l') + fit() + pane.clientWidth + 'x' + pane.clientHeight + [...pane.children].map(c => c.classList.contains('rimgl') ? '' : c.outerHTML).join('');
    const fresh = () => !!prim.tex && picKey === keyNow(); // the picture on the GPU shows just what the pane shows now
    const put = s => { if (!prim.setPicture(s)) return false; picKey = s.key; return true; };
    function snap() { // a picture of its contents at its size now, laid out by the page's style sheet, less the glass
      const w = pane.clientWidth, h = pane.clientHeight, ow = pane.offsetWidth, oh = pane.offsetHeight;
      if (!w || !h) return Promise.resolve(null);
      const key = keyNow(), cl = pane.cloneNode(true);
      cl.querySelector('.rimgl')?.remove();
      cl.removeAttribute('hidden'); cl.classList.remove('revealing', 'handoff');
      let top = cl;
      if (wrap) { top = document.createElement('div'); top.className = wrap; top.append(cl); }
      const fix = `${sel}{position:absolute!important;left:0!important;top:0!important;margin:0!important;transform:none!important;` +
        `translate:none!important;scale:none!important;opacity:1!important;width:${ow}px!important;height:${oh}px!important;` +
        'background:none!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}' +
        `${sel}::before,${sel}::after{display:none!important}${sel},${sel} *{transition:none!important;animation:none!important}` +
        (wrap ? `.${wrap}{position:absolute!important;left:0!important;top:0!important;transform:none!important}` : '') + fit();
      return paintPane(top, fix, pane).then(cv => ({ cv, w, h, gen: -1, key }), () => null);
    }
    function fade(to, dur, delay, easing, keep) { // the glass, on the compositor, from wherever it is now
      const from = glass || !to ? +getComputedStyle(pane).opacity : 0;
      if (glass) { glass.cancel(); glass = null; }
      glass = pane.animate([{ opacity: from }, { opacity: to }], { duration: dur, delay, easing, fill: keep ? 'both' : 'backwards' });
    }
    function handoff(me) { // the page's own copy takes over from the picture
      if (me !== token) return;
      const atOnce = PIC_SWAP(prim); // see PIC_SWAP
      if (!atOnce) pane.classList.add('handoff');
      pane.classList.remove('revealing');
      prim.tween('halo', 0, ms(120)); prim.tween('flash', 0, ms(450)); prim.dropOld(); // the rim's glow settles
      if (atOnce) { prim.set('texOn', 0); prim.now(); } else prim.tween('texOn', 0, 100);
      setTimeout(() => { if (me === token) pane.classList.remove('handoff'); }, 150);
      shown();
    }
    // before its contents change: the picture of what it shows now stands in for them, going too, as the light gathers
    function hold() {
      if (!ok() || host.hidden || pane.classList.contains('revealing') || !fresh()) return;
      pane.classList.remove('handoff'); pane.classList.add('revealing');
      prim.set('prog', 1); prim.set('texOn', 1); prim.set('halo', 1);
    }
    async function open() { // it comes, comes back as it went, or, showing, takes new contents in over the old ones
      if (!ok()) return;
      host.style.pointerEvents = '';
      // still veiled from an opening a moment ago that had no picture yet: this is still the opening
      const coming = host.hidden || (!!glass && +getComputedStyle(pane).opacity === 0);
      const me = ++token, was = closing;
      closing = false; host.hidden = false;
      const held = carry && pane.classList.contains('revealing') && prim.texOn > .5; // what it showed a moment ago, as a picture
      pane.classList.remove('handoff'); pane.classList.add('revealing');
      const pic = snap(); // the new contents, laid out while the old ones go
      if (coming) { // nothing shows until the picture is ready
        if (glass) glass.cancel();
        glass = pane.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'forwards' });
      } else if (was) fade(1, ms(120), 0, 'cubic-bezier(.2, .7, .2, 1)'); // opened again as it went: the glass comes back
      prim.tween('flash', 0, ms(120));
      if (held) prim.keepOld(); else prim.dropOld(); // what it showed stays, as far as it had come in, for the new to come in over
      prim.dir = dir; prim.set('prog', 0); prim.set('texOn', 0); prim.set('halo', 1);
      const s = await Promise.race([pic, wait(120)]);
      if (me !== token) return;
      if (coming) fade(1, rv(80), 0, 'cubic-bezier(.45, 0, .55, 1)');
      if (s) { put(s); prim.set('texOn', 1); }
      else if (s === undefined) pic.then(v => { if (me === token && v && pane.classList.contains('revealing') && put(v)) prim.tween('texOn', 1, rv(80)); });
      else { handoff(me); return; } // no picture: the page's copy fades in instead
      prim.tween('flash', .5, rv(200), outCubic, rv(60)); // the rim flares where the front passes
      prim.tween('prog', 1, rv(300));
      prim.tween('halo', 0, rv(50), smooth, rv(35)); // the light dims from halfway across and is gone before the far side
      await wait(rv(330));
      handoff(me);
    }
    async function close() {
      if (!ok() || host.hidden || closing) return;
      const me = ++token; closing = true;
      host.style.pointerEvents = 'none'; // going: clicks reach what is under it
      const done = () => {
        if (me !== token) return;
        closing = false; host.hidden = true; host.style.pointerEvents = '';
        pane.classList.remove('revealing', 'handoff'); if (glass) { glass.cancel(); glass = null; }
        prim.set('texOn', 0); prim.set('halo', 0); prim.set('flash', 0); prim.set('prog', 0); prim.dropOld();
      };
      prim.dir = dir;
      prim.tween('flash', 1, ms(130), outCubic); // the light gathers in the rim
      if (prim.old) prim.tween('oldOn', 0, ms(130)); // going as it changed: what it showed before goes
      let have = pane.classList.contains('revealing') || fresh(); // a picture of what it shows, unless the GPU has one
      const pic = have ? null : snap(); // which the gathering gives the time for
      await wait(ms(have ? 60 : 130)); // with a picture already, the front sets off sooner: a long gather read as a stall
      if (me !== token) return;
      if (!have) {
        const s = await Promise.race([pic, wait(60)]);
        if (me !== token) return;
        have = !!s && put(s);
      }
      if (have) {
        if (!pane.classList.contains('revealing')) {
          pane.classList.remove('handoff'); pane.classList.add('revealing'); prim.set('prog', 1); prim.set('texOn', 1);
        }
        prim.tween('halo', 1, ms(60), smooth); // the band of light comes up, not on at once
        // The front stands at 1.5 widths times 1 - (1 - prog)^3, and its ends lag by 0.283: run from 1 to 0 it spent
        // two thirds of the time past the far side, the pane standing still, then crossed it in a tenth of a second.
        // Here it sets off with its ends just past the far side and crosses at an eased, even pace the whole time.
        const P0 = Math.min(prim.prog, .59), x0 = 1 - (1 - P0) ** 3;
        const across = u => { const x = x0 * (1 - smooth(u)); return P0 ? 1 - (1 - Math.cbrt(1 - x)) / P0 : 1; };
        prim.set('prog', P0);
        fade(0, ms(110), ms(120), 'cubic-bezier(.45, 0, .55, 1)', true); // ends with the front: eased both ways, not dropped
        await prim.tween('prog', 0, ms(230), across);
      } else {
        fade(0, ms(200), 0, 'cubic-bezier(.4, 0, 1, 1)', true);
        await wait(ms(220));
      }
      done();
    }
    // new contents while it shows, at once: they come into focus over 140 ms where they are, with no front; while it is
    // still coming in, its picture is taken again under the front
    function swap(fn) {
      fn();
      if (!ok() || host.hidden || closing) return;
      if (pane.classList.contains('revealing')) { refresh(); return; }
      for (const c of pane.children) {
        // a quick fade, without the blur it had: blurred, the small text read bold, then regular as it came into focus
        if (!c.classList.contains('rimgl')) c.animate([{ opacity: .25 }, { opacity: 1 }], { duration: 120, easing: 'cubic-bezier(.2, .7, .2, 1)' });
      }
    }
    function refresh() { // its contents changed as they came in: a new picture of them, under the front as it goes
      if (!ok() || host.hidden || closing || !pane.classList.contains('revealing')) return;
      const me = token;
      snap().then(v => { if (v && me === token && !closing && pane.classList.contains('revealing')) put(v); });
    }
    return { open, close, hold, swap, refresh, get ok() { return ok(); }, get closing() { return closing; } };
  }
  let tipAt = -1; // the dot the tip names, which it stays by as it goes
  function placeTip() {
    if (tip.hidden) return;
    if (hov >= 0 && (drag || !PS[hov])) { hideTip(); return; }
    const i = hov >= 0 ? hov : tipAt;
    if (i < 0 || !PS[i]) return;
    const [w, h] = boxOf.get(tip) || [tip.offsetWidth, tip.offsetHeight];
    tip.style.transform = `translate(${onGrid(PX[i] - w / 2)}px, ${onGrid(PY[i] - h - 12)}px)`;
  }
  // A glass pane must sit on whole device pixels. Its picture is a WebGL canvas, which the screen resamples when it sits
  // between pixels and so smears every letter, while the page's own text is drawn sharp wherever it lands: the picture
  // would read bolder than the text that takes over from it. So the tip, the card and the group chip are snapped to the
  // device-pixel grid, and their exact sizes (offsetWidth rounds) come from a ResizeObserver.
  function snapChip() {
    const fc = $('focusChip'), b = boxOf.get(fc);
    if (!b) return;
    const left = document.documentElement.clientWidth / 2 - b[0] / 2;
    fc.style.setProperty('--snap', `${(onGrid(left) - left).toFixed(4)}px`);
  }
  const boxRO = new ResizeObserver(es => {
    for (const e of es) { const b = e.borderBoxSize?.[0]; if (b?.inlineSize) boxOf.set(e.target, [b.inlineSize, b.blockSize]); } // hidden, it measures 0: keep its last size
    placeTip(); snapChip();
  });
  boxRO.observe(tip); boxRO.observe($('focusChip'));
  addEventListener('resize', snapChip);
  // The tip comes and goes as a skill card does, once the pointer rests on a dot, and moving straight on to the next dot,
  // the next name comes into focus in its place at once. Without the GPU it pops out of its dot like a bubble instead: it grows from its foot with a slight
  // overshoot and settles, gives a small bump moving on to the next dot, and goes quicker and quieter than it came.
  const tipIn = $('tipIn');
  const SPRING = 'linear(0, .018 2%, .067 4%, .139 6%, .225 8%, .319 10%, .465 13%, .606 16%, .771 20%, .9 24%, .99 28%, 1.056 33%, 1.082 38%, 1.078 44%, 1.057 50%, 1.026 58%, 1.001 68%, .993 80%, 1)';
  let tipAnim = null, tipGoing = false;
  const tipPop = makePop({ host: tip, pane: tipIn, prim: paneRims[3], sel: '.tip-in', wrap: 'tip', carry: false });
  const fcPop = makePop({ host: $('focusChip'), prim: paneRims[4], sel: '.focus' });
  function bumpTip(fresh) {
    tipGoing = false;
    if (RM) return;
    if (tipAnim) tipAnim.cancel();
    tipAnim = tipIn.animate(fresh
      ? [{ opacity: 0, scale: '.55', translate: '0 6px' }, { opacity: 1, offset: .2 }, { opacity: 1, scale: '1', translate: '0 0' }]
      : [{ scale: '.93' }, { scale: '1' }], { duration: fresh ? 440 : 360, easing: SPRING });
  }
  function hideTip() {
    hov = ptrOn = tipNext = -1; clearTimeout(tipWait); clearTimeout(tipLeave); tipLeave = 0; cv.classList.remove('hot');
    if (tipPop.ok) { tipPop.close(); return; }
    if (tip.hidden || tipGoing) return;
    if (RM) { tip.hidden = true; return; }
    tipGoing = true;
    if (tipAnim) tipAnim.cancel();
    const a = tipAnim = tipIn.animate([{ opacity: 1, scale: '1' }, { opacity: 0, scale: '.9', translate: '0 3px' }],
      { duration: 120, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' });
    a.onfinish = () => { if (tipAnim === a) { tip.hidden = true; tipGoing = false; tipAnim = null; a.cancel(); } };
  }

