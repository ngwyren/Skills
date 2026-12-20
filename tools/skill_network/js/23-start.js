  addEventListener('resize', resize);

  function restoreView() { // after reloading into a rebuilt page: the view from before
    let v = null;
    try { v = JSON.parse(sessionStorage.getItem(VIEW_KEY) || 'null'); sessionStorage.removeItem(VIEW_KEY); } catch (e) { /* none */ }
    if (!v) return;
    cam.yaw = Number.isFinite(v.yaw) ? v.yaw : YAW0;
    cam.pitch = clamp(Number.isFinite(v.pitch) ? v.pitch : PITCH0, -PMAX, PMAX);
    cam.d = clamp((Number.isFinite(v.d) ? v.d : 1) * fitD, minD(), maxD());
    if ([v.tx, v.ty, v.tz].every(Number.isFinite)) { cam.tx = v.tx; cam.ty = v.ty; cam.tz = v.tz; }
    if (v.live === false) setLive(false);
    const k = groups.findIndex(g => g.name === v.group);
    if (k >= 0) setFocusGroup(k, false);
    const i = v.sel ? byName.get(String(v.sel).toLowerCase()) : undefined;
    if (i !== undefined) select(i, true);
  }
  // Draw every name's text image while the page is idle, in the colours drawLabels() asks for, so flying in never
  // waits on one. A theme change drops the images and starts this again; the run before it stops.
  let warmGen = 0;
  function warmText() {
    const gen = ++warmGen, jobs = [];
    for (let k = 0; k < GN; k++) if (gSize[k]) jobs.push([glabel(k).toUpperCase(), `600 10.5px ${FONT}`, GROUP_C, 1.6], [plural(gSize[k]), `500 10px ${FONT}`, COUNT_C, 0]);
    for (let i = 0; i < N; i++) jobs.push([nm(i), `500 10.5px ${FONT}`, FAR_C, 0]);
    let at = 0;
    const idle = window.requestIdleCallback || (f => setTimeout(() => f({ timeRemaining: () => 8 }), 50));
    const step = dl => {
      if (gen !== warmGen) return;
      while (at < jobs.length && dl.timeRemaining() > 2) { const j = jobs[at++]; sprite(j[0], j[1], j[2], j[3]); }
      if (at < jobs.length) idle(step);
    };
    idle(step);
  }
  function init() {
    try {
      let fresh = null;
      if (!loadLayout()) { fresh = placeNew(); if (!fresh) layout(); saveLayout(); }
      savePlaces();
      measure(); buildLinks();
      cam.d = fitD; cam.yaw = bestYaw(); fly = null; zoomTo = null; // a wheel or a key before the start was sized for no network
      ctx.font = `500 10.5px ${FONT}`;
      for (let i = 0; i < N; i++) LW[i] = ctx.measureText(nm(i)).width;
      setLive(live);
      restoreView(); // nothing made up on the way in: what moves is what the sessions do
      if (fresh && fresh.length) { // and what was learned since last time, once the page is in view: its clock starts then
        if (!document.hidden) welcome(fresh);
        else document.addEventListener('visibilitychange', function shown() {
          if (document.hidden) return;
          document.removeEventListener('visibilitychange', shown); welcome(fresh);
        });
      }
      ready = true;
      $('status').hidden = true; // kept, to say so if something fails later
      connect();
      setInterval(() => { if (!$('sessions').contains(document.activeElement)) renderSessions(); }, 15000); // "3 min" moves on
      if (/^https?:$/.test(location.protocol) && !D.site) {
        setInterval(watchFeed, 10000);
        document.addEventListener('visibilitychange', () => { if (!document.hidden && feed !== 'on') { tries = 1; connect(); } });
      }
      requestAnimationFrame(t => { last = t; frame(t); });
      warmText();
    } catch (err) {
      console.error('skill-net: could not build the network', err);
      showStatus('Could not build the network. Reload the page; the details are in the browser console.');
    }
  }
  resize();
  setTimeout(init, 30);
