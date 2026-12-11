  // How the card comes and goes, measured frame by frame on the cable cards of gob.uixninja.com, whose times are given
  // here; the page plays each of them PACE times as long, a little slower. Opening, the glass fades
  // in over 80 ms while the front crosses the card from the dot's side in 300 ms, fast at first: its middle reaches the
  // far side in about 90 ms and its ends in about 170, the contents sharpen behind it, the rim flares where it passes and
  // glows a little after, and at 330 ms the page's own copy takes over. Closing, the close button fades and the light
  // gathers in the rim for 130 ms; then the front comes back from past the far side, slowly at first, with the contents
  // going out of focus ahead of it, and is at the dot's side by 395 ms, as the glass fades in the last 65 ms. The page's
  // band of light fades before it reaches the far side, so it only ever comes in. Opening another skill brings the new
  // contents in over the old ones, which go out of focus ahead of the front.
  // Nothing moves or resizes the card meanwhile: the browser only composites, and the drawing is on the GPU.
  const wave = (() => {
    let closing = false, token = 0, glass = null;
    const outCubic = u => 1 - (1 - u) ** 3, smooth = u => u * u * (3 - 2 * u);
    const PACE = 1.4, ms = t => t * PACE; // gob's times, played a little slower (the CSS for the leader and the close button too)
    const REVEAL = 1.5, rv = t => ms(t) * REVEAL; // contents coming in, opening or another skill's, slower again, so the eye can follow
    const wait = ms => new Promise(r => setTimeout(r, ms));
    function fade(to, dur, delay, easing, keep) { // the glass, on the compositor, from wherever it is now
      const from = glass || !to ? +getComputedStyle(card).opacity : 0;
      if (glass) { glass.cancel(); glass = null; }
      if (to && card.style.opacity === '0') return; // its dot is off screen: it fades in as the dot comes into view
      glass = card.animate([{ opacity: from }, { opacity: to }], { duration: dur, delay, easing, fill: keep ? 'both' : 'backwards' });
    }
    // the picture on the GPU shows just what the card shows now
    const fresh = () => !!rim.tex && rim.texGen === cardGen() && rim.texW === card.clientWidth && rim.texH === card.clientHeight;
    function handoff(me) { // the page's own copy takes over from the picture
      if (me !== token) return;
      const atOnce = PIC_SWAP(rim); // see PIC_SWAP
      if (!atOnce) card.classList.add('handoff');
      card.classList.remove('revealing', 'entering');
      rim.tween('halo', 0, ms(120)); rim.tween('flash', 0, ms(450)); rim.dropOld(); // the rim's glow settles
      if (atOnce) { rim.set('texOn', 0); rim.now(); } else rim.tween('texOn', 0, 100);
      setTimeout(() => { if (me === token) card.classList.remove('handoff'); }, 150);
      keepFresh(); // in case the contents changed while it came in
    }
    function hold() { // before the contents change: the picture of what the card shows now stands in for it
      if (RM || !rim.ok || card.hidden || card.classList.contains('revealing') || !fresh()) return;
      card.classList.remove('handoff'); card.classList.add('revealing');
      rim.set('prog', 1); rim.set('texOn', 1); rim.set('halo', 1);
    }
    async function open(kind) {
      // picked again before the first picture was ready: the card is still veiled, so this is still an opening
      if (kind !== 'open' && glass && +getComputedStyle(card).opacity === 0) kind = 'open';
      const me = ++token, was = closing; closing = false;
      card.classList.remove('closing');
      if (RM || !rim.ok) {
        card.classList.remove('revealing', 'handoff', 'entering');
        if (glass) { glass.cancel(); glass = null; }
        if (!RM && (kind === 'open' || was)) fade(1, rv(160), 0, 'cubic-bezier(.2, .7, .2, 1)');
        return;
      }
      if (was) fade(1, ms(120), 0, 'cubic-bezier(.2, .7, .2, 1)'); // opened again as it went: the glass comes back
      const dir = card.classList.contains('from-right') ? -1 : 1;
      // what the card showed a moment ago, where it still shows as a picture: the skill before, or the card half closed
      const held = card.classList.contains('revealing') && rim.texOn > .5;
      card.classList.remove('handoff'); card.classList.add('revealing');
      if (kind === 'open') card.classList.add('entering');
      const pic = snapCard(); // the new contents, laid out while the old ones go
      if (kind === 'open' && !held && !was) { // nothing shows until the picture is ready (a card reopened as it went is still in view)
        if (glass) glass.cancel();
        glass = card.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'forwards' });
      }
      rim.tween('flash', 0, ms(120));
      if (held) rim.keepOld(); // what it showed stays, as far as it had come in, and the new contents come in over it
      else rim.dropOld();
      rim.dir = dir; rim.set('prog', 0); rim.set('texOn', 0); rim.set('halo', 1);
      const s = await Promise.race([pic, wait(120)]);
      if (me !== token) return;
      if (kind === 'open') fade(1, rv(80), 0, 'cubic-bezier(.45, 0, .55, 1)');
      if (s) { rim.setPicture(s); rim.set('texOn', 1); }
      else if (s === undefined) pic.then(v => { if (me === token && v && card.classList.contains('revealing') && rim.setPicture(v)) rim.tween('texOn', 1, rv(80)); });
      else { handoff(me); return; } // no picture: the page's copy fades in instead
      rim.tween('flash', .5, rv(200), outCubic, rv(60));
      rim.tween('prog', 1, rv(300));
      rim.tween('halo', 0, rv(50), u => u * u * (3 - 2 * u), rv(35)); // the light dims from halfway across and is gone before the far side
      await wait(rv(330));
      handoff(me);
    }
    async function close() {
      if (card.hidden || closing) return;
      const me = ++token; closing = true;
      card.classList.add('closing'); card.classList.remove('entering');
      lead.classList.remove('draw'); lead.classList.add('back');
      const done = () => {
        if (me !== token) return;
        closing = false; card.hidden = true; lead.setAttribute('hidden', ''); lead.classList.remove('back');
        card.classList.remove('revealing', 'handoff', 'closing'); if (glass) { glass.cancel(); glass = null; }
        rim.set('texOn', 0); rim.set('halo', 0); rim.set('flash', 0); rim.set('prog', 0); rim.dropOld();
      };
      if (RM) { done(); return; }
      if (!rim.ok) { fade(0, ms(200), ms(100), 'cubic-bezier(.4, 0, 1, 1)', true); await wait(ms(300)); done(); return; }
      rim.dir = card.classList.contains('from-right') ? -1 : 1;
      rim.tween('flash', 1, ms(130), outCubic); // the light gathers in the rim
      if (rim.old) rim.tween('oldOn', 0, ms(130)); // closed as it changed: what it showed before goes
      // a picture of what it shows, unless the GPU has one: the gathering gives it the time
      let ok = card.classList.contains('revealing') || fresh();
      const pic = ok ? null : snapCard();
      await wait(ms(ok ? 60 : 130)); // with a picture already, the front sets off sooner: a long gather read as a stall
      if (me !== token) return;
      if (!ok) {
        const s = await Promise.race([pic, wait(60)]);
        if (me !== token) return;
        ok = !!s && rim.setPicture(s);
      }
      if (ok) {
        if (!card.classList.contains('revealing')) {
          card.classList.remove('handoff'); card.classList.add('revealing'); rim.set('prog', 1); rim.set('texOn', 1);
        }
        rim.tween('halo', 1, ms(60), smooth);
        fade(0, ms(65), ms(200), 'cubic-bezier(.33, 1, .68, 1)', true);
        // the front goes back across at an even pace, from no further than where it shows the whole card (as makePop's)
        const P0 = Math.min(rim.prog, .59), x0 = 1 - (1 - P0) ** 3;
        const across = u => { const x = x0 * (1 - smooth(u)); return P0 ? 1 - (1 - Math.cbrt(1 - x)) / P0 : 1; };
        rim.set('prog', P0);
        await rim.tween('prog', 0, ms(265), across);
      } else {
        fade(0, ms(200), 0, 'cubic-bezier(.4, 0, 1, 1)', true);
        await wait(ms(220));
      }
      done();
    }
    return { open, close, hold, get closing() { return closing; } };
  })();
