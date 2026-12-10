  const LW = new Float32Array(N); // label widths at 10.5px, measured once
  // Canvas text snaps to whole pixels up and down, so a name on a slowly turning network would hop a pixel at a time.
  // Each name is drawn once, a few times larger, into a small image; moved as an image it glides by parts of a pixel.
  // The image is then kept as a bitmap: drawn from a canvas, thirty names a frame took most of the frame
  // (196 frames a second on a 240 Hz screen, against 230 from bitmaps).
  const SPR = new Map(), HAS_LS = 'letterSpacing' in ctx;
  let sprBudget = Infinity; // how many new text images this frame may still make
  function dropSprites() { for (const s of SPR.values()) if (s.b) s.b.close(); SPR.clear(); }
  function sprite(text, font, rgb, ls, lazy) {
    const key = font + '|' + rgb + '|' + ls + '|' + text;
    let s = SPR.get(key);
    if (s) return s;
    if (lazy) { if (sprBudget <= 0) return null; sprBudget--; } // the rest wait a frame and fade in then
    if (SPR.size > 3000) dropSprites();
    const S = Math.max(3, Math.ceil(DPR * 2)), px = parseFloat(/([\d.]+)px/.exec(font)[1]);
    ctx.font = font; if (HAS_LS) ctx.letterSpacing = ls + 'px';
    const tw = ctx.measureText(text).width - (HAS_LS ? ls : 0); // the spacing after the last letter is not part of it
    if (HAS_LS) ctx.letterSpacing = '0px';
    const w = Math.ceil(tw) + 8, h = Math.ceil(px * 1.5) + 6, c = document.createElement('canvas');
    c.width = w * S; c.height = h * S;
    const g = c.getContext('2d');
    g.scale(S, S); g.font = font; if (HAS_LS) g.letterSpacing = ls + 'px';
    g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = `rgba(${BG},.92)`; // an edge of the background keeps names clear of the lines
    g.fillStyle = `rgb(${rgb})`; g.strokeText(text, 4, h / 2); g.fillText(text, 4, h / 2);
    s = { c, b: null, w, h, tw }; SPR.set(key, s);
    if (window.createImageBitmap) createImageBitmap(c).then(b => { // until it is ready the canvas is drawn
      if (SPR.get(key) === s) { s.b = b; s.c = null; } else b.close();
    }, () => {});
    return s;
  }
  function say(text, font, rgb, a, x, y, center, ls = 0, lazy = false) { // the name's middle at y; x its left end, or its middle
    if (a < .01) return 0;
    const s = sprite(text, font, rgb, ls, lazy);
    if (!s) return 0;
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(s.b || s.c, (center ? x - s.tw / 2 : x) - 4, y - s.h / 2, s.w, s.h);
    return s.tw;
  }
  const textW = (text, font, ls = 0) => sprite(text, font, MONO, ls).tw;
  const GA = new Float32Array(GN), NA = new Float32Array(N), WANT = new Uint8Array(N); // how strongly each group name and neuron name shows, eased
  let labelsMoving = false;
  const GLB = []; // where each group name sits on screen, for clicking it: [group, x0, y0, x1, y1]
  function drawLabels() {
    const zoom = cam.d / fitD, fade = clamp((zoom - .2) / .45, .3, 1), k8 = 1 - Math.exp(-frameDt * 8);
    const hits = (b, list) => list.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    const ease = (arr, i, to) => { // names come and go over a moment instead of popping
      const d = to - arr[i];
      if (Math.abs(d) < .01 || RM || !frameDt) arr[i] = to; else { arr[i] += d * k8; labelsMoving = true; }
      return arr[i];
    };
    labelsMoving = false; sprBudget = 6;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    // skills in use first, then the names round the selected neuron; a group name under them steps back
    const named = new Set(), tags = [], boxes = [], grpBoxes = [];
    if (sel >= 0) nbr.forEach(j => named.add(j));
    for (const i of runBy.keys()) named.add(i);
    for (const i of keptBy.keys()) named.add(i); // kept in a session's context from earlier: named plainly
    for (const b of births) if (GROW[b.i] > .5 && FRESH[b.i] > .02) named.add(b.i); // a new skill, named while it is born
    const WHO = `500 11px ${FONT}`;
    for (const i of named) {
      if (i === sel || !PS[i] || PV[i] < .3 || PX[i] < -50 || PX[i] > W + 50 || PY[i] < -20 || PY[i] > H + 20) continue;
      const busy = ACT[i] > .5, born = !busy && FRESH[i] > .02, run = busy || born;
      const font = `${run ? 600 : 500} ${run ? 12 : 11}px ${FONT}`;
      const nw = textW(nm(i), font), who = busy && runBy.has(i) ? runBy.get(i).join(', ') : born ? 'new' : '';
      const ww = who ? textW(who, WHO) + 8 : 0;
      tags.push({ i, x: PX[i] + 11, y: PY[i], w: nw + ww, nw, font, run, who, a: born ? FRESH[i] : 1 });
    }
    tags.sort((p, q) => (q.run - p.run) || p.y - q.y); // in use first, then top to bottom
    for (const t of tags) { // a name that would sit on another one moves down below it
      for (let n = 0; n < 4; n++) {
        const o = boxes.find(o => t.x - 2 < o[2] && t.x + t.w + 2 > o[0] && t.y - 8 < o[3] && t.y + 8 > o[1]);
        if (!o) break;
        t.y = o[3] + 9;
      }
      boxes.push([t.x - 2, t.y - 8, t.x + t.w + 2, t.y + 8]);
    }
    GLB.length = 0;
    const G1 = `600 10.5px ${FONT}`, G2 = `500 10px ${FONT}`;
    for (let k = 0; k < GN; k++) { // group names, just above their cluster; a click on one shows just that group
      if (!gSize[k] || !proj(GC[k * 3], GC[k * 3 + 1], GC[k * 3 + 2], P4)) { GA[k] = 0; continue; }
      const lx = P4[0], ly = P4[1] - GR[k] * P4[2] * .9 - 18;
      if (lx < -220 || lx > W + 220 || ly < -40 || ly > H + 40) { GA[k] = 0; continue; }
      const t1 = glabel(k).toUpperCase(), t2 = plural(gSize[k]);
      const w = Math.max(textW(t1, G1, 1.6), textW(t2, G2)), box = [lx - w / 2 - 3, ly - 15, lx + w / 2 + 3, ly + 14];
      const lit = k === hovGroup || k === focusGroup;
      let a = fade * (.55 + .45 * P4[3]);
      if (focusGroup >= 0 && focusGroup !== k) a *= .3;
      if (sel >= 0) a *= .45;
      if (hits(box, boxes)) a *= .35;
      if (lit) a = 1;
      a = ease(GA, k, a);
      if (a > .3) grpBoxes.push(box); // a faint group name does not keep neuron names away
      if (a > .2) GLB.push([k, box[0], box[1], box[2], box[3]]);
      say(t1, G1, lit ? MONO : GROUP_C, lit ? a : .92 * a, lx, ly - 7, true, 1.6);
      say(t2, G2, COUNT_C, .92 * a, lx, ly + 7, true);
    }
    for (const t of tags) {
      say(nm(t.i), t.font, t.run ? TINT[t.i] : NAME_C, (t.run ? 1 : .92) * t.a, t.x, t.y);
      if (t.who) say(t.who, WHO, NAME_C, .95 * t.a, t.x + t.nw + 8, t.y);
    }
    const NF = `500 10.5px ${FONT}`, want = WANT;
    want.fill(0);
    if (zoom < .62) { // flown in: name the nearest busy neurons that have room
      const cand = [];
      for (let i = 0; i < N; i++) {
        if (PS[i] && PF[i] > .4 && PV[i] > .6 && GROW[i] > .9 && !named.has(i) && i !== sel && isOn(i) && PX[i] > 0 && PX[i] < W - 40 && PY[i] > 10 && PY[i] < H - 10) cand.push(i);
      }
      cand.sort((a, b) => (NA[b] > .5) - (NA[a] > .5) || PS[b] * (3 + Math.sqrt(deg[b])) - PS[a] * (3 + Math.sqrt(deg[a]))); // names already up keep their place
      const taken = boxes.concat(grpBoxes);
      let n = 0;
      for (const i of cand) {
        if (n >= 110) break;
        const x = PX[i] + 8, y = PY[i], b = [x - 2, y - 7, x + LW[i] + 2, y + 7];
        if (hits(b, taken)) continue;
        taken.push(b); want[i] = 1; n++;
      }
    }
    for (let i = 0; i < N; i++) {
      if (!want[i] && !NA[i]) continue;
      const a = ease(NA, i, want[i] && PS[i] ? 1 : 0);
      if (a > .01 && PS[i]) say(nm(i), NF, FAR_C, .9 * PF[i] * PV[i] * a, PX[i] + 8, PY[i], false, 0, true);
    }
    ctx.globalAlpha = 1;
  }
