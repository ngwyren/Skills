  function placeCard() {
    if (sel < 0 || card.hidden) return;
    const x0 = PX[sel], y0 = PY[sel], vis = PS[sel] > 0 && x0 > -10 && x0 < W + 10 && y0 > -10 && y0 < H + 10;
    // on the way to its dot the card stays on screen, at the edge nearest the dot, rather than going out and coming back
    const show = vis || (!!fly && fly.node === sel && PS[sel] > 0);
    card.style.opacity = show ? '1' : '0'; card.style.pointerEvents = show ? '' : 'none';
    // beside the dot, its top a little above it, with room for the leader between them. Opening, it goes towards the
    // wider part of the screen; then it keeps to that side while it fits there, so it does not swap as the network turns,
    // and when it no longer fits but would on the other side, it crosses over. Fitting means clear of the screen's edges
    // and of the sessions panel, so the side follows the window's size and zoom.
    const y = clamp(y0 - 80, 72, Math.max(72, H - cardH - 16));
    const offOf = s => (s > 0 ? 48 : -48 - cardW); // the card's left edge from the dot, on the right (1) or the left (-1)
    const fits = s => {
      const l = x0 + offOf(s), r = l + cardW, p = panelBox;
      return l >= 16 && r <= W - 16 && !(p && l < p.right + 12 && r > p.left - 12 && y < p.bottom + 12 && y + cardH > p.top - 12);
    };
    let side = cardSide || (x0 <= W / 2 ? 1 : -1);
    if (!fits(side) && fits(-side)) side = -side;
    if (cardSide && side !== cardSide && !RM) cross = { from: cardOff, t0: performance.now() }; // it slides over, never jumps
    cardSide = side;
    let off = offOf(side);
    if (cross) {
      const u = Math.min(1, (performance.now() - cross.t0) / 450);
      off = cross.from + (off - cross.from) * crossEase(u);
      if (u >= 1) cross = null;
    }
    const x = clamp(x0 + off, 16, Math.max(16, W - cardW - 16));
    cardOff = x - x0;
    card.style.transform = `translate(${onGrid(x)}px, ${onGrid(y)}px)`; // device pixels: whole CSS px would step behind the dot
    // a leader runs from the dot to the card: out at an angle, then level into the card's near side
    const right = x + cardW / 2 >= x0, ex = right ? x + 1 : x + cardW - 1;
    const ey = clamp(y0 - 24, y + 28, y + cardH - 28), kx = ex + (right ? -24 : 24);
    const showLead = vis && !(x0 > x - 2 && x0 < x + cardW + 2);
    lead.toggleAttribute('hidden', !showLead); // an <svg> has no hidden property, only the attribute
    if (showLead) $('leadPath').setAttribute('d', `M${x0.toFixed(1)} ${y0.toFixed(1)}L${kx.toFixed(1)} ${ey.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`);
    if (right !== cardRight) { // light comes in from the dot's side
      cardRight = right;
      card.classList.toggle('from-right', !right);
      card.style.setProperty('--side', right ? '0%' : '100%'); card.style.setProperty('--sx', right ? '-1' : '1');
    }
  }
  let cardRight = null;
  let cardSide = 0, cardOff = 48, cross = null, panelBox = null; // the card's side of its dot, and its crossing to the other
  const crossEase = u => (u < .5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
  if (window.ResizeObserver) new ResizeObserver(() => { // where the sessions panel is, read when its size changes, not each frame
    const r = $('sessions').getBoundingClientRect();
    panelBox = r.width && r.height ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom } : null;
    dirty = true; // the card may have to move out of its way
  }).observe($('sessions'));
  const toneOf = i => (RUN[i] ? TINT[i] : MONO); // a skill in use shows its session's colour; one no session uses, ink
  function setTone(i) {
    const t = toneOf(i).split(',').join(', ');
    card.style.setProperty('--tone', t); lead.style.setProperty('--tone', t);
    rim.tone = toneOf(i).split(',').map(v => v / 255); rim.gain = RUN[i] >= 1 ? 1 : .55; // ink light, or kept from earlier, softer
  }
