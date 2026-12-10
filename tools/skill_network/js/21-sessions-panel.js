  const FOLD_KEY = 'skill-net-sessions-folded';
  // The sessions panel comes out of its title bar and goes back into it as a skill card comes and goes (see wave), at the
  // card's pace. Opening, its glass grows out of the bar in a moment while a front of light crosses it from the button's
  // side, and the list comes into focus behind the front, drawn on the GPU from a picture of it, until the page's own copy
  // takes over. Folding, the light gathers in the rim, the front goes back the way it came with the list going out of
  // focus ahead of it, and the glass draws up into the bar. Nothing in the list moves meanwhile.
  const sxPop = (() => {
    const p = $('sessions'), body = $('sxBody'), rim = paneRims[0];
    const outCubic = u => 1 - (1 - u) ** 3, smooth = u => u * u * (3 - 2 * u);
    const PACE = 1.4, ms = t => t * PACE, rv = t => ms(t) * 1.5; // the skill card's times
    const GROW = 'cubic-bezier(.16, 1, .3, 1)', SHUT = 'cubic-bezier(.5, 0, .2, 1)';
    const wait = t => new Promise(r => setTimeout(r, t));
    let token = 0;
    function snap() { // a picture of its list at the size the panel has now, without the title bar, which stays as it is
      const w = p.clientWidth, h = p.clientHeight, ul = $('sxList'), top = Math.round(ul.scrollTop);
      if (!w || !h) return Promise.resolve(null);
      const cl = p.cloneNode(true);
      cl.querySelector('.rimgl')?.remove();
      cl.classList.remove('folded', 'revealing', 'handoff', 'instant');
      const fix = '.sessions{position:absolute!important;left:0!important;top:0!important;margin:0!important;transform:none!important;' +
        `opacity:1!important;width:${p.offsetWidth}px!important;height:${p.offsetHeight}px!important;max-height:none!important;` +
        'background:none!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}' +
        '.sessions::before,.sessions::after{display:none!important}.sessions .sx-head{visibility:hidden!important}' +
        '.sessions,.sessions *{transition:none!important;animation:none!important}' +
        `.sessions .sx-list{max-height:none!important;height:${ul.clientHeight}px!important;overflow:hidden!important}` +
        (top ? `.sessions .sx-list::before{content:"";display:block;margin-top:-${top}px}` : '');
      return paintPane(cl, fix, p).then(cv => ({ cv, w, h, gen: -1 }), () => null);
    }
    function settle(me) { // the page's own copy takes over from the picture
      if (me !== token) return;
      const atOnce = PIC_SWAP(rim); // see PIC_SWAP
      if (!atOnce) p.classList.add('handoff');
      p.classList.remove('revealing');
      rim.tween('halo', 0, ms(120)); rim.tween('flash', 0, ms(450));
      if (atOnce) { rim.set('texOn', 0); rim.now(); } else rim.tween('texOn', 0, 100);
      setTimeout(() => { if (me === token) { p.classList.remove('handoff'); rim.live = false; rim.r = 0; rim.draw(); } }, 200);
    }
    function folded(me) { // the bar is all that shows, with its rim as before
      if (me !== token) return;
      p.classList.remove('revealing', 'handoff');
      rim.set('texOn', 0); rim.set('halo', 0); rim.set('flash', 0); rim.set('prog', 0);
      rim.live = false; rim.r = 0; rim.draw();
    }
    async function open() {
      const me = ++token, on = p.classList.contains('revealing') && rim.texOn > .5; // opened again as it went: on from there
      rim.live = true; rim.dir = -1; // its rim draws every frame meanwhile; the front comes from the button, at the right
      p.classList.remove('handoff'); p.classList.add('revealing');
      let pic = null;
      if (!on) { const was = body.hidden; body.hidden = false; pic = snap(); body.hidden = was; } // laid out open for the picture
      unroll(body, true, { height: '0px' }, 240, null, p, GROW); // the glass grows out of the bar
      if (on) rim.set('halo', 1);
      else {
        rim.set('prog', 0); rim.set('texOn', 0); rim.set('halo', 1); rim.tween('flash', 0, ms(120));
        const s = await Promise.race([pic, wait(120)]);
        if (me !== token) return;
        if (s) { rim.setPicture(s); rim.set('texOn', 1); }
        else if (s === undefined) pic.then(v => { if (me === token && v && p.classList.contains('revealing') && rim.setPicture(v)) rim.tween('texOn', 1, rv(80)); });
        else { settle(me); return; } // no picture: the page's copy fades in instead
      }
      const left = 1 - rim.prog;
      rim.tween('flash', .5, rv(200), outCubic, rv(60) * left); // the rim flares where the front passes
      rim.tween('prog', 1, rv(300) * left);
      rim.tween('halo', 0, rv(50), smooth, rv(35) * left); // the light dims from halfway across and is gone before the far side
      await wait(rv(330) * left);
      settle(me);
    }
    async function close() {
      const me = ++token, held = p.classList.contains('revealing') && rim.texOn > .5; // still coming in: its picture is drawn
      rim.live = true; rim.dir = -1;
      rim.tween('flash', 1, ms(130), outCubic); // the light gathers in the rim
      const pic = held ? null : snap(); // a picture of the list as it is, which the gathering gives the time for
      await wait(ms(130));
      if (me !== token) return;
      let ok = held;
      if (!ok) {
        const s = await Promise.race([pic, wait(60)]);
        if (me !== token) return;
        ok = !!s && rim.setPicture(s);
      }
      if (!ok) { // no picture: the list fades as it rolls up
        rim.tween('flash', 0, ms(200));
        unroll(body, false, { height: '0px', opacity: 0 }, 300, () => folded(me), p, SHUT);
        return;
      }
      if (!held) { p.classList.remove('handoff'); p.classList.add('revealing'); rim.set('prog', 1); rim.set('texOn', 1); }
      const back = ms(265) * rim.prog; // the front goes back, slowly at first, and the gathered light with it
      rim.set('halo', 1);
      rim.tween('prog', 0, back);
      rim.tween('flash', 0, back, smooth);
      rim.tween('halo', 0, back * .45, u => u, back * .35); // gone as the glass gets into the bar
      // and the glass draws up into the bar as the front gets back to the button
      setTimeout(() => { if (me === token) unroll(body, false, { height: '0px' }, 220, () => folded(me), p, SHUT); }, Math.max(0, back - 220));
    }
    // the theme changed while it comes or goes: its picture shows the old colours, so the page's own copy takes over
    // now as it opens, and folding, the glass draws up empty
    function retheme() {
      if (!p.classList.contains('revealing')) return;
      if (p.classList.contains('folded')) { rim.set('texOn', 0); rim.now(); } else settle(token);
    }
    return { open, close, retheme };
  })();
  // The panel down to its title bar, and the next visit opens it the same way; on opening the page it is put in place,
  // unmoving. Without the GPU, or with less motion wanted, its list rolls up into the bar and out again.
  function foldSessions(fold, now) {
    const p = $('sessions'), body = $('sxBody'), b = $('sxFold'), say = fold ? 'Show the sessions' : 'Hide the sessions';
    if (now) p.classList.add('instant');
    p.classList.toggle('folded', fold); // its corners round into a pill's ends and the arrow turns
    b.setAttribute('aria-expanded', String(!fold)); b.setAttribute('aria-label', say); b.title = say;
    if (now) { body.hidden = fold; void p.offsetWidth; p.classList.remove('instant'); }
    else if (!RM && paneRims[0].ok) { if (fold) sxPop.close(); else sxPop.open(); }
    else unroll(body, !fold, { height: '0px', opacity: 0 }, fold ? 380 : 520, null, p);
    try { localStorage.setItem(FOLD_KEY, fold ? '1' : '0'); } catch (e) { /* no storage: it opens next time */ }
  }
  $('sxFold').addEventListener('click', () => foldSessions(!$('sessions').classList.contains('folded')));
  // a click on these leaves the focus where it was, so no ring stays round the button afterwards and the next key
  // (Space runs or pauses the network) doesn't press it again; from the keyboard, with Tab, they still take the focus
  for (const b of [$('sxFold'), themeBtn, $('fcClear')]) b.addEventListener('pointerdown', e => e.preventDefault());
  try { if (localStorage.getItem(FOLD_KEY) === '1') foldSessions(true, true); } catch (e) { /* no storage */ }

