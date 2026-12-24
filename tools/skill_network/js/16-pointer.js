  // ---------- picking & pointer ----------
  function pick(mx, my) { // nearest neuron under the pointer; when two overlap, the one in front
    let best = -1, bs = Infinity;
    for (let i = 0; i < N; i++) {
      if (!PS[i] || PV[i] < .3 || GROW[i] < .3) continue; // not born yet: nothing to point at
      const r = Math.max(10, SZ[i] * .42), dx = PX[i] - mx, dy = PY[i] - my, d2 = dx * dx + dy * dy;
      if (d2 > r * r) continue;
      const score = d2 / (r * r) - PF[i] * .5;
      if (score < bs) { bs = score; best = i; }
    }
    return best;
  }
  function touched() { dirty = true; }
  function pickGroup(mx, my) { // a group name drawn over the network, with a little room round it
    for (let n = GLB.length - 1; n >= 0; n--) {
      const b = GLB[n];
      if (mx >= b[1] - 6 && mx <= b[3] + 6 && my >= b[2] - 6 && my <= b[4] + 6) return b[0];
    }
    return -1;
  }
  function under(i, mx, my, k = 1) { // whether neuron i is under the pointer, within k times its reach
    if (i < 0 || !PS[i] || PV[i] < .3 || GROW[i] < .3) return false;
    const r = Math.max(10, SZ[i] * .42) * k, dx = PX[i] - mx, dy = PY[i] - my;
    return dx * dx + dy * dy <= r * r;
  }
  // Under the pointer: a group name, which lights up, or a neuron, whose name shows in a tip. The dot the tip names, or
  // waits to name, holds on: each frame, as the network turns under the pointer, while the dot stays within half as far
  // again as its reach; on a move of the pointer, until it is more than 60% of its reach away. Picking the nearest afresh
  // each frame let a neighbour drifting in under a still pointer take the tip over every few seconds, and each takeover
  // swapped the name in, which looked like a glitch.
  function hover(mx, my, still = false) {
    const keep = hov >= 0 ? hov : tipNext;
    const stay = keep >= 0 && keep !== sel && under(keep, mx, my, still ? 1.5 : .6);
    const g = stay ? -1 : pickGroup(mx, my), i = stay ? keep : g >= 0 ? -1 : pick(mx, my);
    if (g !== hovGroup) { hovGroup = g; dirty = true; }
    ptrOn = i;
    if (i >= 0) { clearTimeout(tipLeave); tipLeave = 0; }
    if (i === sel && hov >= 0) hideTip();
    else if (i < 0 && hov >= 0 && !tipLeave) { // off the dot: the tip waits a moment, so crossing a gap to the next dot keeps it
      tipLeave = setTimeout(() => { tipLeave = 0; if (ptrOn < 0 && hov >= 0) hideTip(); }, TIP_REST);
    }
    cv.classList.toggle('hot', g >= 0 || i >= 0);
    if (i >= 0 && i !== sel && i !== hov) {
      const fresh = tip.hidden || tipGoing; // popping up, or bumping on to the next dot
      if (!tipPop.ok) { nameTip(i); tip.hidden = false; bumpTip(fresh); }
      else if (!tip.hidden && !tipPop.closing) tipPop.swap(() => nameTip(i)); // showing: the next name comes in at once
      else if (i !== tipNext) { // coming: only once the pointer rests on the dot, so a quick sweep across the network shows none
        clearTimeout(tipWait); tipNext = i;
        tipWait = setTimeout(() => {
          tipNext = -1;
          if (ptrOn !== i || i === sel || drag) return;
          nameTip(i); tipPop.open();
        }, TIP_REST);
      }
    }
  }
  const TIP_REST = 140; // ms the pointer rests on a dot before its tip comes
  let ptrOn = -1, tipNext = -1, tipWait = 0, tipLeave = 0; // the dot under the pointer, and the one whose tip waits to come
  function nameTip(i) { hov = tipAt = i; $('tipName').textContent = nm(i); $('tipGroup').textContent = glabel(gp(i)) + runWord(i); dirty = true; }
  const ptrs = new Map();
  let tap = { t: -1e9, x: 0, y: 0 };
  let rEnd = -1e9; // when the right button was last let go: a drag may end over a panel, and no menu should open there either
  addEventListener('contextmenu', e => { if (e.target === cv || (drag && drag.right) || performance.now() - rEnd < 200) e.preventDefault(); });
  cv.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); }); // no auto-scroll on the middle button
  let rtap = { t: 0, x: 0, y: 0 }, mtap = { t: 0, x: 0, y: 0 };
  const slides = e => NAV === 'touchpad' && e.pointerType === 'mouse' && e.button === 0; // a touchpad's press and drag
  cv.addEventListener('pointerdown', e => {
    if (!ready) return;
    cv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.size === 2) { // two fingers: pinch to zoom, move together to slide
      const [p, q] = [...ptrs.values()];
      pinch = { d: Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, cd: cam.d, mx: (p[0] + q[0]) / 2, my: (p[1] + q[1]) / 2 };
      drag = null; cv.classList.remove('drag');
      fly = null; zoomTo = null; wy = wp = 0;
      return;
    }
    const right = e.pointerType === 'mouse' && e.button === 2;
    // a press alone stops nothing: the turn and any flight go on until the pointer actually moves
    drag = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), moved: false, right, pan: right || (!e.ctrlKey && (e.shiftKey !== slides(e))), zoom: !right && e.ctrlKey, shift: e.shiftKey,
      still: NAV === 'mouse' && e.pointerType === 'mouse' && e.button === 0, mid: e.pointerType === 'mouse' && e.button === 1 };
    // with a mouse, as in Blender: the middle button turns, with Shift it slides, with Ctrl it zooms; the left button only clicks.
    // The right button held and dragged slides it too, with a mouse or a touchpad.
    // With a touchpad a press and drag slides it (with Shift it turns): on a Mac set to drag with three fingers, a
    // three-finger drag arrives as just such a press and drag, so three fingers move the network and two turn it.
    touched();
  });
  cv.addEventListener('pointermove', e => {
    if (!ready) return;
    if (e.pointerType !== 'touch') ptr = [e.clientX, e.clientY];
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch) {
      if (ptrs.size < 2) return;
      const [p, q] = [...ptrs.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      cam.d = clamp(pinch.cd * pinch.d / d, minD(), maxD());
      setView(); panBy(mx - pinch.mx, my - pinch.my); pinch.mx = mx; pinch.my = my;
      touched();
      return;
    }
    if (!drag) { hover(e.clientX, e.clientY); return; }
    if (drag.still) return; // a left-button press is a click, however the mouse moves
    const dx = e.clientX - drag.lx, dy = e.clientY - drag.ly;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4) { // the hand takes over
      drag.moved = true; cv.classList.add('drag'); hideTip();
      if (drag.mid && NAV !== 'mouse') setNav('mouse'); // a middle button held and dragged: a mouse
      if (drag.pan || drag.zoom) { fly = null; zoomTo = null; } else freePitch(); // a flight keeps closing in while you turn
      wy = wp = 0;
    }
    if (!drag.moved) return;
    const now = performance.now(), dtm = Math.max(8, now - drag.t) / 1000;
    if (drag.pan) { setView(); panBy(dx, dy); }
    else if (drag.zoom) zoomCenter(Math.exp(-dy * .008)); // up closes in, down pulls back
    else {
      cam.yaw += dx * ROT; cam.pitch = clamp(cam.pitch + dy * ROT, -PMAX, PMAX);
      wy = dx * ROT / dtm; wp = dy * ROT / dtm;
    }
    drag.t = now; drag.lx = e.clientX; drag.ly = e.clientY;
    touched();
  });
  const endPtr = e => {
    ptrs.delete(e.pointerId);
    if (pinch) { if (ptrs.size < 2) pinch = null; drag = null; return; }
    if (!drag) return;
    const d = drag; drag = null; cv.classList.remove('drag');
    if (d.right) rEnd = performance.now();
    if (!d.moved) {
      if (d.right) { // a right click alone does nothing; twice, and the view goes back to the start
        const now = performance.now(), again = now - rtap.t < 450 && Math.hypot(e.clientX - rtap.x, e.clientY - rtap.y) < 14;
        rtap = again ? { t: 0, x: 0, y: 0 } : { t: now, x: e.clientX, y: e.clientY };
        if (again) { resetView(); touched(); }
        return;
      }
      if (d.mid) { // a middle click is what a three-finger tap arrives as, where the system sends one: twice, and the view goes back
        const now = performance.now(), again = now - mtap.t < 500 && Math.hypot(e.clientX - mtap.x, e.clientY - mtap.y) < 24;
        mtap = again ? { t: 0, x: 0, y: 0 } : { t: now, x: e.clientX, y: e.clientY };
        if (again) { resetView(); touched(); }
        return;
      }
      if (d.zoom || (d.pan && d.shift)) return; // a press held with Shift or Ctrl and let go unmoved does nothing; a bare tap is a click
      const now = performance.now(), again = now - tap.t < 450 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 14;
      tap = again ? { t: 0, x: 0, y: 0 } : { t: now, x: e.clientX, y: e.clientY };
      if (again) { resetView(); return; } // a double click or double tap, anywhere: back to the starting view
      const g = pickGroup(e.clientX, e.clientY), i = g >= 0 ? -1 : pick(e.clientX, e.clientY);
      if (g >= 0) setFocusGroup(focusGroup === g ? -1 : g, focusGroup !== g); // a group name: that group alone, or all again
      else if (i >= 0) { setFocusGroup(-1, false); select(i, true); } // a click flies in to the neuron
      else if (sel >= 0) select(-1); else setFocusGroup(-1, false);
    } else if (d.pan || d.zoom || performance.now() - d.t > 90) wy = wp = 0; // let go after a pause: no glide
    touched();
  };
  cv.addEventListener('pointerup', endPtr);
  cv.addEventListener('pointercancel', endPtr);
  cv.addEventListener('pointerleave', () => {
    ptr = null;
    if (hovGroup >= 0) { hovGroup = -1; dirty = true; }
    if (!drag) hideTip();
  });
  let ctrlHeld = false; // the real Ctrl key: a touchpad pinch also arrives as a wheel "with Ctrl", in much smaller steps
  addEventListener('keydown', e => { if (e.key === 'Control') ctrlHeld = true; }, true);
  addEventListener('keyup', e => { if (e.key === 'Control') ctrlHeld = false; }, true);
  addEventListener('blur', () => { ctrlHeld = false; });
  // A mouse wheel or a touchpad, told apart by how the wheel events arrive. Sure signs switch at once; the weaker ones
  // (how a movement starts, how fast its steps follow) must agree twice running.
  let lastWheel = 0, hunch = '', hunchN = 0;
  function sense(e, now) {
    const v = Math.abs(e.deltaY), gap = now - lastWheel;
    lastWheel = now;
    let g = '', sure = true;
    if (e.deltaMode !== 0) g = 'mouse'; // lines or pages, not pixels: a wheel
    else if (e.ctrlKey && !ctrlHeld) g = 'touchpad'; // a pinch
    else if (e.deltaX && !e.shiftKey) g = 'touchpad'; // sideways too: two fingers
    else if (v && v % 4.000244140625 === 0) g = 'mouse'; // Chrome on a Mac: whole notches of a wheel
    else {
      sure = false;
      if (gap > 150) g = v >= 50 ? 'mouse' : v && v < 4 ? 'touchpad' : ''; // it starts with a notch, or with a finger setting off
      else if (gap < 50 && v && v < 50) g = 'touchpad'; // a quick run of small steps
    }
    if (!g) return;
    if (!sure && g !== hunch) { hunch = g; hunchN = 1; return; }
    if (!sure && ++hunchN < 2) return;
    hunch = ''; hunchN = 0;
    if (g !== NAV) setNav(g);
  }
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    sense(e, performance.now());
    if (!ready) return;
    const u = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1, dx = e.deltaX * u, dy = e.deltaY * u;
    if (e.ctrlKey && !ctrlHeld) { zoomAt(e.clientX, e.clientY, Math.exp(-dy * .012)); return; } // a pinch
    if (NAV !== 'touchpad' || e.ctrlKey || e.metaKey) { zoomAt(e.clientX, e.clientY, Math.exp(-dy * .0015)); return; } // a wheel, or Ctrl/Cmd + two fingers
    hideTip();
    if (e.shiftKey) { fly = null; zoomTo = null; setView(); panBy(-dx, -dy); } // Shift + two fingers slide it
    else { // two fingers turn it, the way a drag does
      freePitch(); wy = wp = 0;
      cam.yaw -= dx * ROT * .8; cam.pitch = clamp(cam.pitch - dy * ROT * .8, -PMAX, PMAX);
    }
    touched();
  }, { passive: false });

