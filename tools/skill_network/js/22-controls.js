  $('cClose').addEventListener('click', () => select(-1));
  $('cMore').addEventListener('click', () => {
    const open = $('cDesc').classList.toggle('open');
    $('cMore').textContent = open ? 'Less' : 'More'; fitDesc(); measureCard();
  });
  $('cLang').addEventListener('click', () => { showVi = !showVi; if (sel >= 0) { renderDesc(sel); fitDesc(); measureCard(); } });
  $('fcClear').addEventListener('click', () => { setFocusGroup(-1, false); touched(); });
  addEventListener('keydown', e => {
    if (!ready) return;
    const typing = e.target instanceof HTMLInputElement;
    if (e.key === 'Escape') {
      if (typing) cv.focus({ preventScroll: true }); else if (sel >= 0) select(-1); else if (focusGroup >= 0) setFocusGroup(-1, false);
      return;
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '/') { e.preventDefault(); q.focus(); }
    else if (e.key === '+' || e.key === '=') zoomCenter(1.35);
    else if (e.key === '-') zoomCenter(1 / 1.35);
    else if (e.key === '0') resetView();
    else if (e.key === ' ' && document.activeElement === cv) { e.preventDefault(); setLive(!live); }
    else if (document.activeElement === cv && e.key.startsWith('Arrow')) { // arrows turn the network
      e.preventDefault(); freePitch();
      if (e.key === 'ArrowLeft') cam.yaw -= .14; else if (e.key === 'ArrowRight') cam.yaw += .14;
      else if (e.key === 'ArrowUp') cam.pitch = clamp(cam.pitch - .12, -PMAX, PMAX); else cam.pitch = clamp(cam.pitch + .12, -PMAX, PMAX);
      touched();
    }
  });
