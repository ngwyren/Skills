  // ---------- what the Claude sessions on this machine are doing, from tools/skill_live.py ----------
  // Nothing here is made up: with no feed the network stays grey and still, apart from its slow turn.
  const ACT = new Float32Array(N); // 0 grey … 1 ink, easing towards whether the skill runs now
  // 1 while a working session uses the skill in the turn it is on; KEPT while one only keeps it in its context from earlier
  const RUN = new Float32Array(N);
  // kept from earlier, a skill shows dimmer: no ring round it and no steady light running out of it, though each step of
  // its session still sends a fainter impulse out of it (see fire)
  const KEPT = Math.fround(.38);
  const nowOf = i => clamp((ACT[i] - KEPT) / (1 - KEPT), 0, 1); // how far it is in use this moment, eased as ACT is
  const runWord = i => (RUN[i] >= 1 ? ' · running' : RUN[i] ? ' · in context' : '');
  const runBy = new Map(); // a skill in use now -> the names of the sessions using it
  const keptBy = new Map(); // a skill only kept in context -> the names of the sessions keeping it
  const threads = new Map(); // 'a>b' -> {a, b, live, c}: a session's skills in the order it took them up, in its colour
  // Each time a session starts working it draws a new colour at random, and keeps it until that run ends; two sessions
  // at work together never share one while there are colours left, and a new run never repeats the colour of the one
  // before.
  const HUES = ['242,113,28', '214,48,49', '37,99,235', '22,150,72', '139,62,224', '214,51,132', '12,140,140', '176,124,8', '14,150,200', '140,84,48'];
  const hueOf = new Map(); // session id -> {k: its place in HUES, off: when its run ended, 0 while it works}
  const hue = s => { const h = s && hueOf.get(s.id); return h && s.busy ? HUES[h.k] : RUNC; };
  function assignHues() {
    const now = Date.now(), all = HUES.map((_, k) => k), working = new Set();
    for (const s of sessions) {
      if (!s.busy) continue;
      working.add(s.id);
      const h = hueOf.get(s.id);
      if (h && (!h.off || now - h.off < 4000)) { h.off = 0; continue; } // the same run: a short pause is not an end
      // held: by a session at work, or by one in a short pause that may yet take its colour up again
      const held = x => { const hx = hueOf.get(x.id); return hx && (x.busy || !hx.off || now - hx.off < 4000); };
      const taken = new Set(sessions.filter(x => x !== s && held(x)).map(x => hueOf.get(x.id).k));
      let pool = all.filter(k => !taken.has(k) && (!h || k !== h.k));
      if (!pool.length) pool = all.filter(k => !h || k !== h.k);
      hueOf.set(s.id, { k: pool[Math.floor(Math.random() * pool.length)], off: 0 });
    }
    for (const [id, h] of hueOf) {
      if (!working.has(id) && !h.off) h.off = now; // its run ended: the next one draws again
      else if (h.off && now - h.off > 60000 && !sessions.some(x => x.id === id)) hueOf.delete(id); // gone from the list
    }
  }
  const TINT = new Array(N).fill(RUNC); // the colour a skill shows while it runs or as an impulse reaches it: its session's
  const signals = [];
  // Like neurons: each step a working session takes (a tool call) fires the skills it has taken up, and impulses run
  // out along their links to the skills closest to them, which light up for a moment as one arrives. The skills it uses
  // in this turn fire first and brightest; those it keeps in context from earlier fire too, fainter. No step, no impulse.
  const SPK = new Float32Array(N); // a moment's charge where an impulse arrived, fading by itself
  const impulses = []; // {k, from, to, t0, dur}: one runs along link k
  const strong = adj.map(a => a.slice().sort((p, q) => links[q[1]][2] - links[p[1]][2])); // a skill's links, closest first
  const activeOf = s => { // the skills a session has taken up, the latest first
    const seen = new Set(), out = [];
    const all = [...(s.loaded || []), ...(s.skills || [])].sort((p, q) => (q.t || 0) - (p.t || 0));
    for (const k of all) { const i = skillIndex(k.name); if (i >= 0 && !seen.has(i)) { seen.add(i); out.push(i); } }
    return out;
  };
  const usedNow = s => new Set((s.skills || []).map(k => skillIndex(k.name)).filter(i => i >= 0)); // the ones it takes up in this turn
  const IMP_KEPT = .6; // how bright an impulse from a skill only kept in context is, against one in use now
  function fire(own, c, now) { // own: the session's skills, the latest first; now: those it uses in this turn
    if (RM || !live || document.hidden || !own.length) return; // paused, or hidden, no frames would play it: it would all land at once later
    const t = performance.now(), order = [...own.filter(i => now.has(i)), ...own.filter(i => !now.has(i))];
    let budget = 10;
    order.slice(0, 6).forEach((i, n) => {
      const w = now.has(i) ? 1 : IMP_KEPT;
      for (const [j, k] of strong[i].slice(0, n ? (w < 1 ? 2 : 1) : 4)) {
        if (budget-- <= 0) return;
        impulses.push({ k, from: i, to: j, t0: t + n * 90 + 60, dur: clamp(LEN[k] * 7, 450, 1400), c, w });
      }
    });
    dirty = true;
  }
  const LIVE = D.live || { port: 8742 };
  let sessions = [], feed = 'off', jumping = false;
  const skillIndex = name => { // a 'plugin:skill' name counts as the skill when the network has it
    const v = String(name || '').toLowerCase();
    let i = byName.get(v);
    if (i === undefined && v.includes(':')) i = byName.get(v.slice(v.lastIndexOf(':') + 1));
    return i === undefined ? -1 : i;
  };
  function stepLive(dt, now) {
    let busy = false, running = false;
    const k = 1 - Math.exp(-dt * 6);
    for (let i = 0; i < N; i++) {
      const d = RUN[i] - ACT[i];
      if (d) { busy = true; ACT[i] = RM || Math.abs(d) < .01 ? RUN[i] : ACT[i] + d * k; }
      if (ACT[i] > KEPT + .02) running = true;
    }
    if (running && live && !RM) busy = true; // a skill in use now keeps its ring breathing, even with the turn stopped
    for (const [key, th] of threads) if (!th.live && Math.min(ACT[th.a], ACT[th.b]) < .02) threads.delete(key);
    for (let q = signals.length - 1; q >= 0; q--) if (now - signals[q].t0 >= signals[q].dur) signals.splice(q, 1);
    for (let q = impulses.length - 1; q >= 0; q--) {
      const m = impulses[q], u = (now - m.t0) / m.dur;
      if (u >= 1 && !m.hit) { m.hit = true; arrive(m.to, m.c, .85 * m.w); } // it reaches the skill at the far end
      if (u >= 1 + IMP_TAIL) impulses.splice(q, 1); // once its tail has sunk in too
    }
    const fade = Math.exp(-dt / .7);
    for (let i = 0; i < N; i++) if (SPK[i]) { busy = true; SPK[i] = SPK[i] < .01 ? 0 : SPK[i] * fade; }
    return busy || signals.length > 0 || impulses.length > 0;
  }
  function applyState(st) {
    if (st.built && D.built && st.built !== D.built) reloadSoon(st.built); // the page was rebuilt: go over to the new one
    sessions = Array.isArray(st.sessions) ? st.sessions : [];
    assignHues();
    RUN.fill(0); runBy.clear(); keptBy.clear();
    for (const th of threads.values()) th.live = false;
    for (const s of sessions) {
      const chain = []; // in the order the session took them up
      for (const k of [...(s.loaded || []), ...(s.skills || [])]) { k.i = skillIndex(k.name); if (k.i >= 0 && !chain.includes(k.i)) chain.push(k.i); }
      if (!s.busy) continue;
      const c = hue(s), now = usedNow(s);
      for (const i of chain) { // a skill two sessions share takes the colour of the one using it most, the first of equals
        const lv = now.has(i) ? 1 : KEPT, by = lv === 1 ? runBy : keptBy;
        if (lv > RUN[i]) { TINT[i] = c; RUN[i] = lv; }
        if (!by.has(i)) by.set(i, []); by.get(i).push(s.name);
      }
      for (let q = 1; q < chain.length; q++) threads.set(chain[q - 1] + '>' + chain[q], { a: chain[q - 1], b: chain[q], live: true, c });
    }
    for (const i of runBy.keys()) keptBy.delete(i); // one session uses it now: it shows as in use
    renderSessions();
    if (sel >= 0) { renderRun(sel); renderRel(sel); measureCard(); }
    dirty = true;
  }
  function onAct(a) { // the moment something happens; the state that follows says what runs
    const s = sessions.find(x => x.id === a.sid), own = s ? activeOf(s) : [], c = hue(s);
    if (a.type === 'skill') {
      const i = skillIndex(a.skill);
      if (i < 0) return;
      const before = a.again ? [] : own.filter(j => j !== i);
      // moving on from the skill before: a signal runs across to the new one
      if (before.length && !RM && !document.hidden) signals.push({ a: before[0], b: i, t0: performance.now(), dur: 1100, c });
    } else if (a.type === 'tool' && s && s.busy && !a.skill) fire(own, c, usedNow(s)); // a step of work: its skills fire
    dirty = true;
  }
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const ago = t => {
    const s = Math.max(0, (Date.now() - t) / 1000);
    return s < 45 ? 'just now' : s < 3600 ? `${Math.max(1, Math.round(s / 60))} min` : s < 86400 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} d`;
  };
  const STATUS = { busy: 'Working', idle: 'Idle' };
  const VIA = { Skill: 'called with the Skill tool', '/': 'called with a slash command', file: 'a file in it was read or edited' };
  const FEED = { on: 'Live', wait: 'Connecting…', lost: 'Reconnecting…', off: 'Offline', site: 'Not live here' };
  // a skill as a chip that flies to it; in use now, filled in the session's colour, and kept from earlier, outlined in it
  function skillChip(i, on, title, c, kept) {
    const b = el('button', 'chip' + (on ? ' on' : kept ? ' kept' : ''), nm(i));
    b.type = 'button'; b.title = nm(i) + (title ? ' — ' + title : '');
    if (on || kept) setRun(b, c || TINT[i]);
    b.addEventListener('click', () => { setFocusGroup(-1, false); select(i, true); touched(); });
    return b;
  }
  function pickText(node) { const r = document.createRange(), s = getSelection(); r.selectNodeContents(node); s.removeAllRanges(); s.addRange(r); }
  function cmdBox(cmd) { // the command that starts the server, and a button that copies it
    const box = el('div', 'cmd'), code = el('code', '', cmd), b = el('button', 'copy', 'Copy');
    b.type = 'button';
    b.addEventListener('click', () => {
      const say = (t, ms) => { clearTimeout(b._t); b.textContent = t; b._t = setTimeout(() => { b.textContent = 'Copy'; }, ms); };
      const manual = () => { pickText(code); say('Press ⌘C', 2400); }; // the clipboard refused: the command is selected instead
      if (navigator.clipboard) navigator.clipboard.writeText(cmd).then(() => say('Copied', 1600), manual); else manual();
    });
    box.append(code, b);
    return box;
  }
  let shownKey = '', sxWait = false;
  // force: rebuild now (the theme changed), keeping the keyboard focus on the same control
  function renderSessions(force = false) {
    const key = JSON.stringify([feed, jumping, sessions.map(s => [s.id, s.name, s.busy, s.cloud, s.steps, s.status, ago(s.cloud ? s.last : s.since || s.last),
      s.tool && s.tool.name, s.tool && s.tool.detail, (s.loaded || []).map(k => k.name), (s.skills || []).map(k => k.name)])]);
    if (key === shownKey) return; // nothing new to show: leave the panel alone
    const ul = $('sxList'), busyHere = () => ul.contains(document.activeElement) || ul.matches(':hover');
    if (!force && busyHere()) { // rebuilt now, the control under the pointer or the focus would go: wait for them to leave
      if (!sxWait) {
        sxWait = true;
        const go = e => {
          if (e.type === 'focusout' && ul.contains(e.relatedTarget)) return;
          if (e.type === 'pointerleave' && ul.contains(document.activeElement)) return;
          ul.removeEventListener('focusout', go); ul.removeEventListener('pointerleave', go);
          sxWait = false; renderSessions();
        };
        ul.addEventListener('focusout', go); ul.addEventListener('pointerleave', go);
      }
      return;
    }
    const box = $('sessions'), ctl = () => [...box.querySelectorAll('button, a')], at = ctl().indexOf(document.activeElement);
    shownKey = key;
    if (at >= 0) queueMicrotask(() => { const b = ctl()[at]; if (b) b.focus({ preventScroll: true }); }); // once rebuilt
    const note = $('sxNote'), n = sessions.length, working = sessions.filter(s => s.busy).length;
    ul.replaceChildren(); note.replaceChildren();
    $('feed').classList.toggle('on', feed === 'on');
    $('feedText').textContent = jumping ? 'Server found' : FEED[feed];
    const c = $('sxCount');
    c.hidden = feed !== 'on' || !n; c.textContent = n;
    c.title = `${n} ${n === 1 ? 'session' : 'sessions'}, ${working} working`; c.setAttribute('aria-label', c.title);
    for (const s of sessions) {
      const li = el('li', 'sx' + (s.busy ? ' busy' : '')), dot = el('span', 'dot');
      dot.setAttribute('aria-hidden', 'true');
      if (s.busy) setRun(li, hue(s));
      const st = el('span', 'st num', s.cloud ? `Cloud · ${ago(s.last)}` : `${STATUS[s.status] || (s.busy ? 'Working' : 'Idle')} · ${ago(s.since || s.last)}`);
      if (s.cloud) st.title = `Its latest message came in ${ago(s.last) === 'just now' ? 'just now' : ago(s.last) + ' ago'}`;
      li.append(dot, el('span', 'nm', s.name), st);
      if (s.busy) { // what it is doing this moment
        const d = el('span', 'doing');
        if (s.cloud && !s.steps) { // short in the row; the reason on hover
          const w = el('span', 'what', 'Runs in the cloud');
          d.title = 'Its steps show here while the Claude app on this machine has it open';
          d.append(w);
        }
        else if (s.tool) {
          d.append(el('span', 'tool', s.tool.name));
          if (s.tool.detail) d.append(el('span', 'what', s.tool.detail));
          d.title = s.tool.name + (s.tool.detail ? ' · ' + s.tool.detail : '');
        } else d.append(el('span', 'what', 'Thinking…'));
        li.append(d);
      }
      const used = [], seenK = new Set(); // every skill it has taken up: in use in this turn, or kept in its context from earlier
      for (const k of [...(s.loaded || []), ...(s.skills || [])]) {
        const key = String(k.name).toLowerCase();
        if (!seenK.has(key)) { seenK.add(key); used.push(k); }
      }
      if (used.length) {
        const chips = el('span', 'chips'), now = usedNow(s);
        const isNow = k => k.i >= 0 && now.has(k.i), first = used.filter(isNow), rest = used.filter(k => !isNow(k));
        const both = s.busy && first.length && rest.length; // the two kinds told apart in words, where both show
        used.length = 0; used.push(...first, ...rest);
        for (const k of used) {
          if (both && k === first[0]) chips.append(el('span', 'lbl', 'Now'));
          if (both && k === rest[0]) chips.append(el('span', 'lbl', 'Earlier'));
          const how = VIA[k.via] || '';
          if (k.i >= 0) chips.append(now.has(k.i) ? skillChip(k.i, s.busy, 'In use now: ' + how, hue(s))
            : skillChip(k.i, false, `In its context from earlier (${how}), not used in this turn`, hue(s), s.busy));
          else { const b = el('button', 'chip', k.name); b.type = 'button'; b.disabled = true; b.title = 'Not in the network'; chips.append(b); }
        }
        li.append(chips);
      }
      ul.append(li);
    }
    if (feed === 'on' && !n) note.textContent = 'No session is working right now.';
    else if (feed === 'site') note.textContent = 'The Claude sessions light up this network live on its owner\'s Mac, while the live server runs there.';
    else if (feed === 'lost' || feed === 'off') {
      const url = `http://127.0.0.1:${LIVE.port}/`, a = el('a', '', url);
      a.href = url;
      if (jumping) note.append('The live server is running. Opening ', a, '…');
      else {
        note.append(feed === 'lost' ? 'The live server stopped answering; this page reconnects by itself once it runs again. '
          : location.protocol === 'file:' ? 'Opened from the file, so the sessions do not show here. '
          : 'The live server is not running. ', feed === 'lost' ? 'To start it:' : 'Start it and this page follows them:');
        if (LIVE.cmd) note.append(cmdBox(LIVE.cmd));
      }
    }
  }
  function setText(node, t) { if (node.textContent !== t) node.textContent = t; } // unchanged text is left alone
  function renderRun(i) { // the card says whether the skill runs now, and in which session, or only stays in one's context
    const r = $('cRun'), who = runBy.get(i), kept = !who && keptBy.get(i);
    if (r.hidden !== (feed !== 'on')) r.hidden = feed !== 'on';
    r.classList.toggle('on', !!who); r.classList.toggle('kept', !!kept);
    if (who || kept) setRun(r, TINT[i]); else { r.style.removeProperty('--run'); r.style.removeProperty('--run-ink'); }
    if (i === sel) setTone(i);
    setText($('cRunText'), who ? `In use in ${who.join(', ')}` : kept ? `In the context of ${kept.join(', ')}, from earlier` : 'Not in use');
  }
  function setFeed(f) {
    feed = f;
    if (f !== 'on') { sessions = []; RUN.fill(0); runBy.clear(); keptBy.clear(); impulses.length = 0; for (const th of threads.values()) th.live = false; }
    renderSessions();
    if (sel >= 0) { renderRun(sel); renderRel(sel); measureCard(); }
    dirty = true;
  }
  let es = null, tries = 0, retryTimer = 0, heard = 0;
  function connect() { // follow the server's feed; when it drops, keep trying, a little slower each time
    // the copy on the web reaches across to the server on this machine, which lets that one page in; elsewhere it only waits
    if (!D.site && !/^https?:$/.test(location.protocol)) { setFeed('off'); probe(); return; }
    clearTimeout(retryTimer);
    if (es) es.close();
    setFeed(D.site && !heard ? 'site' : tries ? 'lost' : 'wait');
    const src = es = new EventSource(D.site ? `http://127.0.0.1:${LIVE.port}/live` : 'live');
    const hear = () => { heard = Date.now(); tries = 0; };
    src.addEventListener('state', e => { hear(); feed = 'on'; applyState(JSON.parse(e.data)); });
    src.addEventListener('act', e => { hear(); onAct(JSON.parse(e.data)); });
    src.addEventListener('ping', hear);
    src.addEventListener('error', () => {
      if (src !== es || src.readyState === 1) return;
      const f = D.site && !heard ? 'site' : 'lost'; // on the web, a server never reached is not one that was lost
      if (feed !== f) setFeed(f);
      if (src.readyState === 2) { tries++; retryTimer = setTimeout(connect, Math.min(15000, 1000 * 2 ** Math.min(4, tries))); }
    });
  }
  function watchFeed() { // a feed gone quiet (the server pings every 15 s), say after the computer slept: open it again
    if (es && feed === 'on' && Date.now() - heard > 45000) { tries = 1; connect(); }
  }
  function probe() { // opened as a file: once the server runs, go over to its copy of the page, which follows the sessions
    fetch(`http://127.0.0.1:${LIVE.port}/health`, { mode: 'no-cors', cache: 'no-store' }).then(() => {
      jumping = true; renderSessions();
      location.replace(`http://127.0.0.1:${LIVE.port}/`);
    }, () => setTimeout(probe, 4000));
  }
  const VIEW_KEY = 'skill-net-view', RELOAD_KEY = 'skill-net-reloaded-for';
  let reloadWait = 0;
  function reloadSoon(built) { // reload into the rebuilt page, keeping the view; never while typing, never twice for one build
    if (reloadWait) return;
    if (document.activeElement instanceof HTMLInputElement) {
      reloadWait = setTimeout(() => { reloadWait = 0; reloadSoon(built); }, 3000);
      return;
    }
    try {
      if (sessionStorage.getItem(RELOAD_KEY) === built) return;
      sessionStorage.setItem(RELOAD_KEY, built);
      sessionStorage.setItem(VIEW_KEY, JSON.stringify({ yaw: cam.yaw, pitch: cam.pitch, d: cam.d / fitD, tx: cam.tx, ty: cam.ty, tz: cam.tz, live,
        sel: sel >= 0 ? nm(sel) : '', group: focusGroup >= 0 ? groups[focusGroup].name : '' }));
    } catch (e) { return; } // no storage: stay on this copy rather than risk reloading over and over
    reloadWait = -1;
    location.reload();
  }

