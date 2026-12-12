  // ---------- the opened skill ----------
  let showVi = true, returnTo = null;
  function related(i) { // the closest skills first
    return adj[i].slice().sort((p, q) => links[q[1]][2] - links[p[1]][2] || nm(p[0]).localeCompare(nm(q[0]))).map(a => a[0]);
  }
  function renderDesc(i) { // in Vietnamese when there is a translation; the English original is a click away
    const en = nodes[i][2] || '', vi = nodes[i][3] || '', d = $('cDesc'), useVi = showVi && !!vi;
    d.textContent = (useVi ? vi : en) || 'This SKILL.md has no description.';
    d.lang = useVi ? 'vi' : 'en';
    d.classList.remove('open');
    $('cMore').textContent = 'More';
    $('cLang').hidden = !vi; $('cLang').textContent = useVi ? 'Show original' : 'Show Vietnamese';
    $('cNoVi').hidden = !!vi;
  }
  function fitDesc() { // "More" only when the text is cut off
    const d = $('cDesc');
    $('cMore').hidden = !d.classList.contains('open') && d.scrollHeight <= d.clientHeight + 1;
  }
  function renderRel(i) { // its closest skills as chips, in its session's colour while one of them runs
    const list = $('cRelList'), rel = related(i), had = list.contains(document.activeElement);
    const chips = rel.slice(0, 8).map(j => skillChip(j, RUN[j] >= 1, glabel(gp(j)) + runWord(j), undefined, RUN[j] > 0 && RUN[j] < 1));
    if (chips.map(b => b.outerHTML).join('') !== list.innerHTML) { // the live feed asks every second: only a change is drawn
      list.replaceChildren(...chips);
      if (had) card.focus({ preventScroll: true });
    }
    setText($('cRelTitle'), rel.length > 8 ? `Related · 8 of ${rel.length}` : 'Related');
    if ($('cRel').hidden !== !rel.length) $('cRel').hidden = !rel.length;
  }
  function select(i, go, from) {
    const inside = card.contains(document.activeElement);
    if (i >= 0 && i === sel && !card.hidden && !wave.closing) { // the open skill again: its card stays as it is
      hideTip();
      if (from) returnTo = from;
      if (from || inside) card.focus({ preventScroll: true });
      if (go) flyToNeuron(i);
      return;
    }
    sel = i; nbr = new Set(i >= 0 ? adj[i].map(a => a[0]) : []); dirty = true;
    hideTip();
    if (i < 0) {
      wave.close();
      if (inside) (returnTo && returnTo.isConnected ? returnTo : cv).focus({ preventScroll: true });
      returnTo = null;
      return;
    }
    if (!card.hidden) wave.hold(); // the contents about to change stay in view as a picture, and go from there
    const g = gp(i);
    $('cName').textContent = nm(i);
    $('cSub').textContent = `${glabel(g)} · ${groups[g].source}`;
    renderDesc(i); renderRel(i); renderRun(i);
    $('cNote').href = noteUri(i); $('cFile').href = fileUri(i);
    $('cNote').hidden = !!D.site; // on the web, a visitor has no Obsidian vault of these notes
    setTone(i);
    const opening = card.hidden || wave.closing;
    if (opening) { cardSide = 0; cross = null; } // a card that opens picks its side afresh
    if (card.hidden) { card.hidden = false; rim.draw(true); }
    else rim.draw();
    lead.classList.remove('draw', 'back'); void lead.getBoundingClientRect(); lead.classList.add('draw'); // the leader draws out again
    fitDesc(); measureCard(); placeCard();
    wave.open(opening ? 'open' : 'morph');
    if (from) returnTo = from;
    if (from || inside) card.focus({ preventScroll: true });
    if (go) flyToNeuron(i);
  }
  function setFocusGroup(k, go = true) { // one group on its own: the others step back
    const was = focusGroup, fc = $('focusChip');
    focusGroup = k; dirty = true;
    if (k < 0) { if (fcPop.ok) fcPop.close(); else fc.hidden = true; return; }
    // its chip comes as a skill card does, and another group's name comes in over the one before
    const swap = k !== was && !fc.hidden;
    if (fcPop.ok && swap) fcPop.hold();
    $('fcName').textContent = glabel(k); $('fcCount').textContent = plural(gSize[k]);
    if (!fcPop.ok) fc.hidden = false; else if (swap || fc.hidden || fcPop.closing) fcPop.open();
    select(-1);
    if (go) flyToBall(GC[k * 3], GC[k * 3 + 1], GC[k * 3 + 2], GR[k], .22, 1);
  }
  function resetView() {
    select(-1); setFocusGroup(-1, false);
    flyTo(0, 0, 0, fitD, PITCH0); touched();
  }
  function setLive(on) {
    live = on; // Space stops and starts the slow turn, and the impulses with it
    if (!on) impulses.length = 0;
    dirty = true;
  }

