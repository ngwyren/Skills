  const BANDS = 16, SB = 12; // depth steps for the lines and the dots: fine enough that turning never shows a step
  // no new objects per frame: each link gets a slot (a depth step, near or across groups), then each slot is one stroke
  const SLOT = new Int16Array(L), LQX = new Float32Array(L), LQY = new Float32Array(L), DIM = 2 * BANDS, HOT = DIM + 1;
  const BAND_W = [], BAND_C = [[], []];
  let DIM_C = '', DOT_C = [];
  function shades() { // the greys of the lines and the dots at each depth, in the theme's grey
    BAND_W.length = BAND_C[0].length = BAND_C[1].length = 0;
    for (let f = 0; f < BANDS; f++) {
      const t = (f + .5) / BANDS; BAND_W.push(.55 + .7 * t);
      for (const fo of [0, 1]) { const al = (.16 + .4 * t * t) * (fo ? .85 : 1); BAND_C[fo].push(`rgba(${GREY},${al.toFixed(3)})`, `rgba(${GREY},${(al * .75).toFixed(3)})`); }
    }
    DIM_C = `rgba(${GREY},.12)`;
    DOT_C = Array.from({ length: SB }, (_, f) => `rgba(${GREY},${(.42 + .58 * (f + .5) / SB).toFixed(3)})`);
  }
  shades();
  function strokeSlot(slot) {
    ctx.beginPath();
    let any = false;
    for (let k = 0; k < L; k++) {
      if (SLOT[k] !== slot) continue;
      const a = links[k][0], b = links[k][1];
      ctx.moveTo(PX[a], PY[a]); ctx.quadraticCurveTo(LQX[k], LQY[k], PX[b], PY[b]); any = true;
    }
    if (any) ctx.stroke();
  }
  function drawLinks() { // the wiring between related skills, in grey; drawFlows() lights the lines of a skill in use
    const focus = focusOn(), used = new Uint8Array(HOT + 1);
    for (let k = 0; k < L; k++) {
      SLOT[k] = -1;
      if (LGROW[k] < 1) continue; // still being drawn out from a new skill: drawBirths() has it
      const a = links[k][0], b = links[k][1];
      if (!PS[a] || !PS[b] || !proj(QX[k], QY[k], QZ[k], P4)) continue;
      const x0 = PX[a], y0 = PY[a], x1 = PX[b], y1 = PY[b], qx = P4[0], qy = P4[1];
      if (Math.max(x0, x1, qx) < 0 || Math.min(x0, x1, qx) > W || Math.max(y0, y1, qy) < 0 || Math.min(y0, y1, qy) > H) continue;
      let slot;
      if (sel >= 0 && (a === sel || b === sel)) slot = HOT;
      else if (PV[a] < .4 || PV[b] < .4) continue; // brushing past the camera
      else if (focus && !(isOn(a) && isOn(b))) slot = DIM;
      else slot = Math.min(BANDS - 1, (((PF[a] + PF[b]) / 2) * BANDS) | 0) + (CROSS[k] ? BANDS : 0);
      SLOT[k] = slot; LQX[k] = qx; LQY[k] = qy; used[slot] = 1;
    }
    ctx.lineCap = 'round';
    if (used[DIM]) { ctx.lineWidth = .7; ctx.strokeStyle = DIM_C; strokeSlot(DIM); }
    const cols = BAND_C[focus ? 1 : 0];
    for (let f = 0; f < BANDS; f++) { // far links thin and pale, near ones a little stronger
      ctx.lineWidth = BAND_W[f];
      if (used[f]) { ctx.strokeStyle = cols[2 * f]; strokeSlot(f); }
      if (used[f + BANDS]) { ctx.strokeStyle = cols[2 * f + 1]; strokeSlot(f + BANDS); }
    }
    if (used[HOT]) { ctx.lineWidth = 1.2; ctx.strokeStyle = HOT_C; strokeSlot(HOT); }
  }
  const TQ = new Float64Array(3);
  function threadCtl(a, b, o) { // the bend of the arc from skill a to skill b: away from the middle of the network
    const mx = (X[a] + X[b]) / 2, my = (Y[a] + Y[b]) / 2, mz = (Z[a] + Z[b]) / 2;
    const d = Math.hypot(X[b] - X[a], Y[b] - Y[a], Z[b] - Z[a]), m = Math.hypot(mx, my, mz), k = (d * .3 + 12) / (m || 1);
    if (m < 1) { o[0] = mx; o[1] = my + d * .3 + 12; o[2] = mz; } else { o[0] = mx * (1 + k); o[1] = my * (1 + k); o[2] = mz * (1 + k); }
  }
  function threadPt(a, b, t, o) { // the point at t along that arc
    threadCtl(a, b, TQ);
    const u = 1 - t, p = u * u, q = 2 * u * t, r = t * t;
    o[0] = p * X[a] + q * TQ[0] + r * X[b]; o[1] = p * Y[a] + q * TQ[1] + r * Y[b]; o[2] = p * Z[a] + q * TQ[2] + r * Z[b];
  }
  function drawThreads() { // each working session's skills, in the order it took them up, joined in its colour
    ctx.lineCap = 'round'; ctx.lineWidth = 1.8;
    for (const th of threads.values()) {
      // fainter between skills only kept from earlier
      const a = th.a, b = th.b, al = Math.min(ACT[a], ACT[b]) * Math.min(PV[a], PV[b]) * (.45 + .55 * Math.max(nowOf(a), nowOf(b)));
      if (al < .02 || !PS[a] || !PS[b]) continue;
      threadCtl(a, b, TQ);
      if (!proj(TQ[0], TQ[1], TQ[2], P4)) continue;
      ctx.strokeStyle = `rgba(${th.c},${(.85 * al).toFixed(3)})`;
      ctx.beginPath(); ctx.moveTo(PX[a], PY[a]); ctx.quadraticCurveTo(P4[0], P4[1], PX[b], PY[b]); ctx.stroke();
    }
  }
  // Light running along what a working session uses, as it runs along the cables on gob.uixninja.com (rebuilt from
  // watching them, not from their code). Every line from a skill in use to a skill close to it, and every arc of the
  // session's path, is lit faintly in the session's colour. Every so often a packet of light runs out along it from the
  // skill in use: a bright head with a tail that fades behind it. Each line keeps its own pace and its own pause between
  // packets, so they never march in step, and a longer line takes longer. Nothing idle carries any.
  const frac = x => x - Math.floor(x);
  const lineRand = (k, s) => frac(Math.sin(k * 12.9898 + s * 78.233) * 43758.5453); // a line's own numbers, the same every frame
  const QP = new Float64Array(2), HEADS = new Map(); // a colour -> its packets' heads: white-hot on the dark, deeper on white
  const headOf = c => { let v = HEADS.get(c); if (!v) HEADS.set(c, v = [mix(c, '255,255,255', .62), mix(c, '0,0,0', .28)]); return v; };
  function qpt(x0, y0, qx, qy, x1, y1, t, o) { // the point at t on the curve a line is drawn as
    const u = 1 - t; o[0] = u * u * x0 + 2 * u * t * qx + t * t * x1; o[1] = u * u * y0 + 2 * u * t * qy + t * t * y1;
  }
  function packet(x0, y0, qx, qy, x1, y1, head, tail, c, al, strong) { // one packet; its head goes from 0 to 1, then sinks in
    const h = Math.min(head, 1), e = Math.max(0, head - tail);
    if (h <= e || al < .02) return;
    qpt(x0, y0, qx, qy, x1, y1, h, QP); const hx = QP[0], hy = QP[1];
    qpt(x0, y0, qx, qy, x1, y1, e, QP);
    const g = ctx.createLinearGradient(hx, hy, QP[0], QP[1]), a = al * (strong ? 1 : .8);
    g.addColorStop(0, `rgba(${c},${a.toFixed(3)})`); g.addColorStop(.3, `rgba(${c},${(a * .42).toFixed(3)})`);
    g.addColorStop(.65, `rgba(${c},${(a * .12).toFixed(3)})`); g.addColorStop(1, `rgba(${c},0)`);
    ctx.beginPath(); ctx.moveTo(hx, hy);
    for (let q = 1; q <= 6; q++) { qpt(x0, y0, qx, qy, x1, y1, h + (e - h) * q / 6, QP); ctx.lineTo(QP[0], QP[1]); }
    ctx.strokeStyle = g; ctx.lineWidth = strong ? 1.7 : 1.35; ctx.stroke();
    if (head > 1) return;
    const env = al * clamp(head / .08, 0, 1) * clamp((1 - head) / .1, 0, 1); // the head comes out of one dot and into the other
    if (env < .02) return;
    const hc = headOf(c);
    if (DARK) { // a soft glow round it, added to the dark
      ctx.fillStyle = `rgba(${c},${(.28 * env).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(hx, hy, strong ? 4.4 : 3.4, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = `rgba(${DARK ? hc[0] : hc[1]},${env.toFixed(3)})`;
    ctx.beginPath(); ctx.arc(hx, hy, strong ? 2.1 : 1.6, 0, TAU); ctx.fill();
  }
  function arrive(j, c, amt) { // light coming down a line lights skill j up in its colour for a moment
    if (!RUN[j] && ACT[j] < .02 && FRESH[j] < .01) TINT[j] = c; // a skill being born stays in ink
    SPK[j] = Math.min(1, SPK[j] + amt);
  }
  const ARRIVED = new Map(); // each line's count of packets that have reached its far end
  function flow(id, len, x0, y0, qx, qy, x1, y1, c, al, now, to) { // the packets on one line, out from (x0, y0) to skill `to`
    const r1 = lineRand(id, 1), r2 = lineRand(id, 2), r3 = lineRand(id, 3);
    const run = clamp(len * 12, 750, 2400) * (.8 + .45 * r1), cycle = run * (1.55 + 1.35 * r2), tail = .26 + .12 * r1;
    const t = now + r3 * cycle, head = (t % cycle) / run;
    if (head < 1 + tail) packet(x0, y0, qx, qy, x1, y1, head, tail, c, al, false);
    // as a packet's head reaches the skill at the far end, the skill flashes in the packet's colour (a line just lit, or
    // frames that come late, don't set off a flash for a packet that arrived a while ago)
    const n = Math.floor((t - run) / cycle), was = ARRIVED.get(id), since = t - run - n * cycle;
    ARRIVED.set(id, n);
    if (was !== undefined && n > was && since < 250) arrive(to, c, .8 * Math.min(1, al));
  }
  function drawFlows(now) {
    let any = false;
    for (let i = 0; i < N && !any; i++) any = ACT[i] > .02;
    if (!any) return;
    const moving = live && !RM; // with the turn stopped (or no motion wanted) the lines stay lit, and still
    ctx.lineCap = 'round'; if (DARK) ctx.globalCompositeOperation = 'lighter'; // light adds to the dark
    for (let i = 0; i < N; i++) {
      const on = ACT[i];
      if (on < .02 || !PS[i]) continue;
      const c = TINT[i], go = moving ? nowOf(i) : 0; // light runs out only from a skill in use now
      for (const [j, k] of adj[i]) {
        if (SLOT[k] < 0 || !PS[j]) continue; // the line is not drawn this frame
        const al = on * Math.min(PV[i], PV[j]) * (isOn(i) || isOn(j) ? 1 : .3);
        if (al < .03) continue;
        const x0 = PX[i], y0 = PY[i], x1 = PX[j], y1 = PY[j], qx = LQX[k], qy = LQY[k];
        ctx.strokeStyle = `rgba(${c},${((DARK ? .3 : .38) * al).toFixed(3)})`; ctx.lineWidth = 1.05;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(qx, qy, x1, y1); ctx.stroke();
        if (go > .02) flow(2 * k + (links[k][0] === i ? 0 : 1), LEN[k], x0, y0, qx, qy, x1, y1, c, al * go, now, j);
      }
    }
    if (moving) for (const th of threads.values()) { // and along the session's path, from each skill to the next it took up, into one in use now
      const a = th.a, b = th.b, al = Math.min(ACT[a], ACT[b]) * Math.min(PV[a], PV[b]) * nowOf(b);
      if (al < .03 || !PS[a] || !PS[b]) continue;
      threadCtl(a, b, TQ);
      if (!proj(TQ[0], TQ[1], TQ[2], P4)) continue;
      flow(1e5 + a * 997 + b, Math.hypot(X[b] - X[a], Y[b] - Y[a], Z[b] - Z[a]), PX[a], PY[a], P4[0], P4[1], PX[b], PY[b], th.c, al, now, b);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  function drawSomas() { // crisp dots: grey where nothing runs, its session's colour while one uses the skill, ink when picked and no session uses it
    const focus = focusOn(), core = [new Path2D(), new Path2D(), new Path2D()];
    for (let f = core.length; f < SB; f++) core.push(new Path2D());
    const dimCore = new Path2D(), solo = [], hot = [];
    for (let i = 0; i < N; i++) {
      SZ[i] = 0;
      const sc = PS[i];
      if (!sc) continue;
      const x = PX[i], y = PY[i];
      if (x < -60 || x > W + 60 || y < -60 || y > H + 60) continue;
      const v = PV[i];
      if (v < .02) continue;
      const on = isOn(i);
      SZ[i] = clamp((10 + Math.sqrt(deg[i]) * 3.4) * sc, 3, 90) * (i === sel ? 1.6 : focus && on ? 1.15 : 1); // its reach, for picking
      if (i === sel || ACT[i] > .01 || SPK[i] > .02 || FRESH[i] > .01) { hot.push(i); continue; }
      if (v < .98) { solo.push(i); continue; } // passing by the camera: it fades out on its own
      const r = coreR(i, sc), p = on ? core[Math.min(SB - 1, (PF[i] * SB) | 0)] : dimCore;
      p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU);
    }
    ctx.globalAlpha = 1;
    // many fine steps of depth, so a dot turning away fades instead of dropping a shade at a time
    for (let f = 0; f < SB; f++) { ctx.fillStyle = DOT_C[f]; ctx.fill(core[f]); }
    ctx.fillStyle = `rgba(${GREY},.3)`; ctx.fill(dimCore);
    for (const i of solo) {
      ctx.globalAlpha = PV[i] * (isOn(i) ? 1 : .3); ctx.fillStyle = `rgb(${GREY})`;
      ctx.beginPath(); ctx.arc(PX[i], PY[i], coreR(i, PS[i]), 0, TAU); ctx.fill();
    }
    hot.sort((p, q) => (p === sel) - (q === sel) || PS[p] - PS[q]); // the far ones first, the one picked on top
    for (const i of hot) { // in use: its session's colour, a size up, with a fine ring round it that grows and shrinks while it runs;
      // an impulse arriving tints it for a moment. The one picked is the same (in ink if nothing uses it) and keeps its ring.
      // A new skill grows from nothing (in ink: no session has tinted it yet), with no ring, and goes grey once it is wired in.
      const me = i === sel, a = ACT[i], s = me ? 1 : Math.max(a, .7 * SPK[i], FRESH[i]);
      const r = (coreR(i, PS[i]) * (1 + .5 * s) + .8 * s) * GROW[i];
      if (r < .05) continue;
      ctx.globalAlpha = PV[i] * (isOn(i) ? 1 : .3); ctx.fillStyle = `rgb(${me ? toneOf(i) : mix(GREY, TINT[i], s)})`;
      ctx.beginPath(); ctx.arc(PX[i], PY[i], r, 0, TAU); ctx.fill();
      const w = nowOf(i); // kept in a session's context from earlier: a dimmer colour, and no ring
      if (!me && w < .02) continue;
      const al = me ? .95 - .35 * PULSE * w : (.9 - .35 * PULSE) * w;
      ctx.strokeStyle = `rgba(${me ? toneOf(i) : TINT[i]},${al.toFixed(3)})`; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(PX[i], PY[i], r + 3 + 4.5 * PULSE * w, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  const IP = new Float64Array(3), IMP_TAIL = .3;
  function drawImpulses(now) { // each step's impulse: a brighter packet of the same light, from a skill in use to one close to it
    if (!impulses.length) return;
    ctx.lineCap = 'round'; if (DARK) ctx.globalCompositeOperation = 'lighter';
    for (const m of impulses) {
      const u = (now - m.t0) / m.dur, k = m.k;
      if (u <= 0 || u >= 1 + IMP_TAIL || SLOT[k] < 0 || !PS[m.from] || !PS[m.to]) continue;
      const al = Math.min(PV[m.from], PV[m.to]) * (isOn(m.from) || isOn(m.to) ? 1 : .3) * m.w;
      if (al < .05) continue;
      packet(PX[m.from], PY[m.from], LQX[k], LQY[k], PX[m.to], PY[m.to], u, IMP_TAIL, m.c, al, true);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  function drawSignals(now) { // a session moving on to its next skill: a dot runs the arc from the one before
    ctx.strokeStyle = `rgb(${BG})`; ctx.lineWidth = 1.5;
    for (const s of signals) {
      const u = (now - s.t0) / s.dur;
      if (u < 0 || u >= 1) continue;
      threadPt(s.a, s.b, ease(u), Q3);
      if (!proj(Q3[0], Q3[1], Q3[2], P4)) continue;
      ctx.fillStyle = `rgb(${s.c})`;
      ctx.beginPath(); ctx.arc(P4[0], P4[1], 3.8, 0, TAU); ctx.fill(); ctx.stroke();
    }
  }
  function drawBirths() { // a new skill's links, drawn out from it in ink one after another, a dot leading each one
    if (!births.length) return;
    ctx.lineCap = 'round'; ctx.lineWidth = 1.4;
    for (const b of births) {
      const i = b.i, fr = FRESH[i];
      for (const k of b.ks) {
        const p = LGROW[k];
        if (p <= 0) continue;
        const fromA = links[k][0] === i, j = fromA ? links[k][1] : links[k][0];
        const al = fr * Math.min(PV[i], PV[j]) * (isOn(i) || isOn(j) ? 1 : .3);
        if (al < .03 || !PS[i] || !PS[j]) continue;
        const m = Math.max(2, Math.ceil(16 * p));
        let ok = true;
        ctx.beginPath();
        for (let q = 0; q <= m; q++) {
          linkPt(k, fromA ? p * q / m : 1 - p * q / m, IP);
          if (!proj(IP[0], IP[1], IP[2], P4)) { ok = false; break; }
          if (q) ctx.lineTo(P4[0], P4[1]); else ctx.moveTo(P4[0], P4[1]);
        }
        if (!ok) continue;
        ctx.strokeStyle = `rgba(${RUNC},${(.8 * al).toFixed(3)})`; ctx.stroke();
        if (p < 1) {
          ctx.globalAlpha = al; ctx.fillStyle = `rgb(${RUNC})`;
          ctx.beginPath(); ctx.arc(P4[0], P4[1], 2.2, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
        }
      }
    }
  }
