  // ---------- drawing ----------
  const focusOn = () => sel >= 0 || focusGroup >= 0;
  const isOn = i => !focusOn() || i === sel || nbr.has(i) || (focusGroup >= 0 && gp(i) === focusGroup);
  const coreR = (i, sc) => clamp((1.6 + Math.sqrt(deg[i]) * .5) * sc, .9, 12); // the dot a neuron is drawn as

  // ---------- a skill learned since the page was last open: it is born, then wires itself to the skills closest to it ----------
  const GROW = new Float32Array(N).fill(1); // how far each dot has grown: 0 not born yet … 1
  const FRESH = new Float32Array(N); // 1 while a new skill is being born and named, easing back to grey after
  const LGROW = new Float32Array(L).fill(1); // how much of each link has been drawn out from its new end
  const births = []; // {i, t0, ks}: ks its links, closest first, each drawn out from it in turn
  const B_DOT = 700, B_LINK0 = 500, B_STEP = 170, B_LINK = 750, B_HOLD = 3000, B_FADE = 1500; // ms
  function welcome(ids) { // fly to the new skills, far enough out to see their links reach the skills they join; then the births
    if (!RM) {
      let x = 0, y = 0, z = 0, r = 0;
      for (const i of ids) { x += X[i]; y += Y[i]; z += Z[i]; }
      x /= ids.length; y /= ids.length; z /= ids.length;
      if (ids.length === 1) { // half way to where its links go, so the new skill sits a little off the middle and its links fan out
        const i = ids[0], js = adj[i].map(a => a[0]);
        if (js.length) {
          let mx = 0, my = 0, mz = 0;
          for (const j of js) { mx += X[j]; my += Y[j]; mz += Z[j]; }
          x = (x + mx / js.length) / 2; y = (y + my / js.length) / 2; z = (z + mz / js.length) / 2;
          const ds = js.map(j => Math.hypot(X[j] - x, Y[j] - y, Z[j] - z)).sort((p, q) => p - q);
          r = ds[Math.floor((ds.length - 1) * .8)];
        }
      }
      for (const i of ids) r = Math.max(r, Math.hypot(X[i] - x, Y[i] - y, Z[i] - z));
      flyToBall(x, y, z, r + 10, .14, 1);
    }
    const start = performance.now() + (fly ? fly.dur * 1000 : 0) + 250, gap = Math.min(400, 4000 / ids.length), taken = new Set();
    ids.forEach((i, n) => {
      const ks = strong[i].map(a => a[1]).filter(k => !taken.has(k)); // a link between two new skills grows from the first
      ks.forEach(k => taken.add(k));
      births.push({ i, t0: start + n * gap, ks });
      GROW[i] = 0; FRESH[i] = 1;
      for (const k of ks) LGROW[k] = 0;
    });
    dirty = true;
  }
  function stepBirths(now) { // true while a birth still moves
    if (!births.length) return false;
    for (let q = births.length - 1; q >= 0; q--) {
      const b = births[q], i = b.i, t = now - b.t0;
      if (RM) { // no motion: it is just there, named for a while
        GROW[i] = 1; for (const k of b.ks) LGROW[k] = 1;
        FRESH[i] = t < 6000 ? 1 : 0;
        if (t >= 6000) births.splice(q, 1);
        continue;
      }
      GROW[i] = t <= 0 ? 0 : t >= B_DOT ? 1 : 1 - Math.pow(1 - t / B_DOT, 3);
      b.ks.forEach((k, n) => {
        const u = clamp((t - B_LINK0 - n * B_STEP) / B_LINK, 0, 1), was = LGROW[k];
        LGROW[k] = ease(u);
        if (u >= 1 && was < 1) { // the skill at the far end feels it arrive, as it does an impulse
          const j = links[k][0] === i ? links[k][1] : links[k][0];
          if (!RUN[j] && ACT[j] < .02) TINT[j] = RUNC; // in ink: a birth is no session's
          SPK[j] = Math.min(1, SPK[j] + .85);
        }
      });
      const f = (t - B_LINK0 - Math.max(0, b.ks.length - 1) * B_STEP - B_LINK - B_HOLD) / B_FADE;
      FRESH[i] = f <= 0 ? 1 : f >= 1 ? 0 : 1 - ease(f);
      if (f >= 1) births.splice(q, 1);
    }
    return true;
  }
  function draw(now) {
    setView();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = `rgb(${BG})`; ctx.fillRect(0, 0, cv.width, cv.height); // an opaque canvas: nothing under it to blend
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    for (let i = 0; i < N; i++) {
      if (proj(X[i], Y[i], Z[i], P4)) { PX[i] = P4[0]; PY[i] = P4[1]; PS[i] = P4[2]; PF[i] = P4[3]; PV[i] = nearFade(FL / P4[2]); }
      else PS[i] = 0;
    }
    drawLinks();
    drawThreads();
    drawFlows(now);
    drawImpulses(now); // under the dots, so the light comes out of one and sinks into the other
    drawBirths();
    drawSomas();
    drawSignals(now);
    drawLabels();
    if (ptr && !drag && !pinch) hover(ptr[0], ptr[1], true); // the network turns under a still pointer
    placeCard(); placeTip();
  }
