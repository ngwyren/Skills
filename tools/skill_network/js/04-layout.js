  // ---------- layout: a force layout in 3D; every group is pulled into its own cluster ----------
  const X = new Float64Array(N), Y = new Float64Array(N), Z = new Float64Array(N);
  function layout() {
    const rand = rng(7), gi = Int32Array.from(nodes, n => n[1]);
    const rg = gSize.map(n => 34 * Math.cbrt(Math.max(1, n)));
    const cx = new Float64Array(GN), cy = new Float64Array(GN), cz = new Float64Array(GN), others = bySize.slice(1), m = others.length;
    others.forEach((k, j) => { // the biggest group starts in the middle, the others spread around it
      const yy = m === 1 ? 0 : (1 - 2 * (j + .5) / m) * .8, rr = Math.sqrt(1 - yy * yy), th = j * 2.39996, d = rg[bySize[0]] + rg[k] + 60;
      cx[k] = Math.cos(th) * rr * d; cy[k] = yy * d; cz[k] = Math.sin(th) * rr * d;
    });
    for (let i = 0; i < N; i++) {
      const g = gi[i], r = rg[g] * Math.cbrt(rand()) * .8, u = rand() * 2 - 1, t = rand() * TAU, s = Math.sqrt(1 - u * u);
      X[i] = cx[g] + r * s * Math.cos(t); Y[i] = cy[g] + r * u; Z[i] = cz[g] + r * s * Math.sin(t);
    }
    const vx = new Float64Array(N), vy = new Float64Array(N), vz = new Float64Array(N);
    const fx = new Float64Array(N), fy = new Float64Array(N), fz = new Float64Array(N), gc = new Float64Array(GN * 3);
    const ITER = 300, KR = 900, KS = .08, KX = .008, KC = .05, KG = .008;
    for (let it = 0; it < ITER; it++) {
      fx.fill(0); fy.fill(0); fz.fill(0);
      for (let i = 0; i < N; i++) { // every pair pushes apart, a little harder across groups
        const xi = X[i], yi = Y[i], zi = Z[i], g = gi[i];
        let ax = 0, ay = 0, az = 0;
        for (let j = i + 1; j < N; j++) {
          let dx = xi - X[j], dy = yi - Y[j], dz = zi - Z[j], d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < 1) { dx = rand() - .5; dy = rand() - .5; dz = rand() - .5; d2 = 1; }
          const f = (g === gi[j] ? KR : KR * 1.5) / (d2 * Math.sqrt(d2));
          ax += dx * f; ay += dy * f; az += dz * f; fx[j] -= dx * f; fy[j] -= dy * f; fz[j] -= dz * f;
        }
        fx[i] += ax; fy[i] += ay; fz[i] += az;
      }
      for (let k = 0; k < L; k++) { // related skills pull together: close inside a group, loosely across groups
        const a = links[k][0], b = links[k][1], same = gi[a] === gi[b];
        const dx = X[b] - X[a], dy = Y[b] - Y[a], dz = Z[b] - Z[a], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
        const f = (same ? KS : KX) * (d - (same ? 22 + (100 - links[k][2]) * .12 : 70)) / d;
        fx[a] += dx * f; fy[a] += dy * f; fz[a] += dz * f; fx[b] -= dx * f; fy[b] -= dy * f; fz[b] -= dz * f;
      }
      gc.fill(0);
      for (let i = 0; i < N; i++) { const g = gi[i] * 3; gc[g] += X[i]; gc[g + 1] += Y[i]; gc[g + 2] += Z[i]; }
      for (let k = 0; k < GN * 3; k++) gc[k] /= Math.max(1, gSize[(k / 3) | 0]);
      for (let i = 0; i < N; i++) { // each skill is drawn to its group's centre, and each group gently to the middle
        const g = gi[i] * 3;
        fx[i] += (gc[g] - X[i]) * KC - gc[g] * KG; fy[i] += (gc[g + 1] - Y[i]) * KC - gc[g + 1] * KG; fz[i] += (gc[g + 2] - Z[i]) * KC - gc[g + 2] * KG;
      }
      const cap = 20 * (1 - it / ITER) + .5;
      let mx = 0, my = 0, mz = 0;
      for (let i = 0; i < N; i++) {
        vx[i] = (vx[i] + fx[i]) * .55; vy[i] = (vy[i] + fy[i]) * .55; vz[i] = (vz[i] + fz[i]) * .55;
        const sp = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i] + vz[i] * vz[i]);
        if (sp > cap) { const q = cap / sp; vx[i] *= q; vy[i] *= q; vz[i] *= q; }
        X[i] += vx[i]; Y[i] += vy[i]; Z[i] += vz[i]; mx += X[i]; my += Y[i]; mz += Z[i];
      }
      mx /= N; my /= N; mz /= N;
      for (let i = 0; i < N; i++) { X[i] -= mx; Y[i] -= my; Z[i] -= mz; }
    }
  }
  function layoutKey() {
    let h = 5381;
    const s = LAYOUT_V + nodes.map(n => n[0] + ':' + n[1]).join('|') + '#' + links.map(l => l[0] + '-' + l[1] + '-' + l[2]).join(',');
    for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) + s.charCodeAt(i)) | 0;
    return 'skill-net3d-layout:' + (h >>> 0).toString(36);
  }
  function loadLayout() {
    try {
      const v = JSON.parse(localStorage.getItem(layoutKey()) || 'null');
      if (Array.isArray(v) && v.length === N * 3) {
        for (let i = 0; i < N; i++) { X[i] = v[3 * i]; Y[i] = v[3 * i + 1]; Z[i] = v[3 * i + 2]; }
        return true;
      }
    } catch (e) { /* no storage: lay out again */ }
    return false;
  }
  function saveLayout() {
    try {
      const v = [];
      for (let i = 0; i < N; i++) v.push(+X[i].toFixed(1), +Y[i].toFixed(1), +Z[i].toFixed(1));
      const keep = layoutKey(); // the layouts of networks before this one are of no more use: they would fill the storage
      for (let k = localStorage.length - 1; k >= 0; k--) {
        const n = localStorage.key(k);
        if (n && n.startsWith('skill-net3d-layout:') && n !== keep) localStorage.removeItem(n);
      }
      localStorage.setItem(keep, JSON.stringify(v));
    } catch (e) { console.warn('skill-net: could not keep the layout for the next visit', e); }
  }
  // A rebuilt network keeps its shape: each skill's place is kept by name, so a skill learned since the page was last open
  // is laid in beside the skills it is closest to, and the rest stay where they were instead of being laid out anew.
  // Each place keeps its skill's group too: a skill moved to another group is laid in again beside its new group.
  // (v2: places kept before groups were stored are dropped once, so the network is laid out anew that one time.)
  const PLACES_KEY = 'skill-net3d-places2';
  function savePlaces() {
    try {
      const v = {};
      for (let i = 0; i < N; i++) v[nm(i)] = [+X[i].toFixed(1), +Y[i].toFixed(1), +Z[i].toFixed(1), groups[gp(i)].name];
      try { localStorage.removeItem('skill-net3d-places'); } catch (e) { /* ignore */ }
      localStorage.setItem(PLACES_KEY, JSON.stringify(v));
    } catch (e) { /* ignore */ }
  }
  function placeNew() { // the places from last time, and the skills new since then laid in among them; null if too much changed
    let v = null;
    try { v = JSON.parse(localStorage.getItem(PLACES_KEY) || 'null'); } catch (e) { /* none */ }
    if (!v || typeof v !== 'object') return null;
    const old = new Uint8Array(N), fresh = [];
    for (let i = 0; i < N; i++) {
      const p = v[nm(i)];
      if (Array.isArray(p) && p.length === 4 && p.slice(0, 3).every(Number.isFinite) && p[3] === groups[gp(i)].name) {
        X[i] = p[0]; Y[i] = p[1]; Z[i] = p[2]; old[i] = 1;
      }
      else fresh.push(i);
    }
    if (N - fresh.length < N * .6) return null; // another network: lay it all out again
    const rand = rng(13);
    let far = 0;
    for (let i = 0; i < N; i++) if (old[i]) far = Math.max(far, Math.hypot(X[i], Y[i], Z[i]));
    for (const i of fresh) { // by the skills it links to, else in its group, else out at the edge
      let x = 0, y = 0, z = 0, n = 0;
      for (const [j] of adj[i]) if (old[j]) { x += X[j]; y += Y[j]; z += Z[j]; n++; }
      if (!n) for (let j = 0; j < N; j++) if (old[j] && gp(j) === gp(i)) { x += X[j]; y += Y[j]; z += Z[j]; n++; }
      if (n) { x /= n; y /= n; z /= n; }
      const u = rand() * 2 - 1, t = rand() * TAU, s = Math.sqrt(1 - u * u), r = n ? 18 : far * .9;
      X[i] = x + r * s * Math.cos(t); Y[i] = y + r * u; Z[i] = z + r * s * Math.sin(t);
    }
    if (fresh.length) settle(fresh, rand);
    return fresh;
  }
  function settle(ids, rand) { // the forces of layout(), on the new skills only: they find their place, the old ones stay put
    const gi = Int32Array.from(nodes, n => n[1]), gc = new Float64Array(GN * 3), v = ids.map(() => [0, 0, 0]);
    const ITER = 160, KR = 900, KS = .08, KX = .008, KC = .05, KG = .008;
    for (let i = 0; i < N; i++) { const g = gi[i] * 3; gc[g] += X[i]; gc[g + 1] += Y[i]; gc[g + 2] += Z[i]; }
    for (let k = 0; k < GN * 3; k++) gc[k] /= Math.max(1, gSize[(k / 3) | 0]);
    for (let it = 0; it < ITER; it++) {
      ids.forEach((i, q) => {
        let fx = 0, fy = 0, fz = 0;
        for (let j = 0; j < N; j++) {
          if (j === i) continue;
          let dx = X[i] - X[j], dy = Y[i] - Y[j], dz = Z[i] - Z[j], d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < 1) { dx = rand() - .5; dy = rand() - .5; dz = rand() - .5; d2 = 1; }
          const f = (gi[i] === gi[j] ? KR : KR * 1.5) / (d2 * Math.sqrt(d2));
          fx += dx * f; fy += dy * f; fz += dz * f;
        }
        for (const [j, k] of adj[i]) {
          const same = gi[i] === gi[j], dx = X[j] - X[i], dy = Y[j] - Y[i], dz = Z[j] - Z[i], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
          const f = (same ? KS : KX) * (d - (same ? 22 + (100 - links[k][2]) * .12 : 70)) / d;
          fx += dx * f; fy += dy * f; fz += dz * f;
        }
        const g = gi[i] * 3, w = v[q], cap = 12 * (1 - it / ITER) + .5;
        fx += (gc[g] - X[i]) * KC - gc[g] * KG; fy += (gc[g + 1] - Y[i]) * KC - gc[g + 1] * KG; fz += (gc[g + 2] - Z[i]) * KC - gc[g + 2] * KG;
        w[0] = (w[0] + fx) * .55; w[1] = (w[1] + fy) * .55; w[2] = (w[2] + fz) * .55;
        const sp = Math.hypot(w[0], w[1], w[2]);
        if (sp > cap) { w[0] *= cap / sp; w[1] *= cap / sp; w[2] *= cap / sp; }
        X[i] += w[0]; Y[i] += w[1]; Z[i] += w[2];
      });
    }
  }

