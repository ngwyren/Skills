  // ---------- the theme: light, or dark with light and ink swapped, remembered for the next visit ----------
  const THEME_KEY = 'skill-net-theme', themeBtn = $('themeBtn');
  function applyTheme(dark) {
    const was = RUNC;
    DARK = dark; document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    palette(); shades(); dropSprites(); paintSky();
    for (let i = 0; i < N; i++) if (TINT[i] === was) TINT[i] = RUNC; // what showed in the old ink takes the new one
    for (const m of impulses) if (m.c === was) m.c = RUNC;
    const v = glassFx(); for (const f of lensFx) f(v);
    themeBtn.setAttribute('aria-pressed', String(dark));
    if (sel >= 0) { setTone(sel); renderRel(sel); renderRun(sel); rim.draw(); staleCard(); }
    for (const r of paneRims) { r.tone = inkTone(); r.draw(); }
    shownKey = ''; renderSessions(true);
    dirty = true; if (ready) draw(performance.now()); // the new colours are in place for the reveal's first frame
    if (ready) warmText(); // the names' images again, in the new colours
    // panes on their way in show a picture of their contents: one in the new colours
    sxPop.retheme(); resPop.refresh(); fcPop.refresh(); tipPop.refresh();
    if (card.classList.contains('revealing')) snapCard().then(s => { if (s && card.classList.contains('revealing')) rim.setPicture(s); });
  }
  themeBtn.setAttribute('aria-pressed', String(DARK));
  themeBtn.addEventListener('click', () => { // the new theme opens out from the button in a circle
    const dark = !DARK;
    try { localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light'); } catch (e) { /* no storage: for this visit only */ }
    if (!document.startViewTransition || RM) { applyTheme(dark); return; }
    const r = themeBtn.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(() => applyTheme(dark)).ready.then(() => {
      document.documentElement.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
        { duration: 560, easing: 'cubic-bezier(.2, .7, .2, 1)', pseudoElement: '::view-transition-new(root)' });
    }, () => {});
  });

