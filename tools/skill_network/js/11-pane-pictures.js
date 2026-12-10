  // The page's own copy takes over from the picture of it at once where the picture shows in full: it is the copy to the
  // pixel, over the glass's light as the copy is, so the change cannot be seen. Cross-faded over 100 ms, the two let the
  // glass through halfway (a quarter of the ink): the text went thin for a moment after the picture, which read as bold,
  // then regular. With no picture in full, the copy fades in over 100 ms instead.
  const PIC_SWAP = r => !!r.tex && r.texOn > .99;
  const rim = makeRim(card, $('rimgl'), { onFail: () => card.classList.add('nogl') });
  // the sessions panel, the search field and its list, a dot's tip, a group's chip and the theme switch: the same light
  // in ink, at most 60 frames a second, while they show
  const inkTone = () => getComputedStyle(document.documentElement).getPropertyValue('--ink-rgb').split(',').map(v => parseFloat(v) / 255);
  const PANE_HOSTS = [$('sessions'), $('q').closest('.field'), $('resPane'), $('tipIn'), $('focusChip'), $('themeBtn')];
  const SHARP = [$('tipIn'), $('focusChip')]; // a line of small text: its contents come in sharp (uSoft 0)
  const paneRims = PANE_HOSTS.map(host => {
    const r = makeRim(host, host.querySelector('.rimgl'), { onFail: () => host.classList.add('nogl'), fps: 60, soft: SHARP.includes(host) ? 0 : 1 });
    r.tone = inkTone();
    if (r.ok && window.ResizeObserver) new ResizeObserver(() => { r.r = 0; r.draw(); }).observe(host); // shown again, or a new size or shape
    r.draw();
    return r;
  });
  // A picture of the card's contents for the GPU to draw while the card comes or goes: the card's own markup with the
  // page's style sheet in an SVG image, which the browser lays out and paints just as the page does, without the glass.
  // Every change to the contents counts one up, and the GPU's picture carries the count it was taken at, so a picture
  // that no longer matches is never shown in place of the contents.
  const PAGE_CSS = (document.querySelector('style') || {}).textContent || '';
  let PAGE_CSS_URI = ''; // the same in every picture, so escaped for it once
  let snapGen = 0, snapFor = -1, freshT = 0;
  const changed = ms => ms.some(m => m.target !== card); // the card's own place and classes are not its contents
  const snapWatch = new MutationObserver(ms => { if (changed(ms)) { snapGen++; keepFresh(); } });
  snapWatch.observe(card, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
  function cardGen() { // the count now, with changes not yet reported counted in
    if (changed(snapWatch.takeRecords())) { snapGen++; keepFresh(); }
    return snapGen;
  }
  function staleCard() { snapGen++; keepFresh(); } // something outside the card changed its look: the theme
  { // a scrolled description: what the card shows changed, with nothing in it changed
    let t = 0;
    $('cDesc').addEventListener('scroll', () => { snapGen++; clearTimeout(t); t = setTimeout(keepFresh, 150); }, { passive: true });
  }
  // while the card is open its picture is kept up to date, a moment after the contents change, when the page is idle
  function keepFresh() {
    if (freshT || card.hidden) return;
    freshT = setTimeout(() => {
      const go = () => {
        freshT = 0;
        if (card.hidden || card.classList.contains('revealing') || snapFor === cardGen()) return;
        snapCard().then(s => { if (s && !card.hidden && !card.classList.contains('revealing')) rim.setPicture(s); });
      };
      if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 700 }); else go();
    }, 220);
  }
  function snapCard() {
    const w = card.clientWidth, h = card.clientHeight, ow = card.offsetWidth, oh = card.offsetHeight;
    if (!w || !h) return Promise.resolve(null);
    const gen = snapFor = cardGen();
    const cl = card.cloneNode(true);
    cl.querySelector('.rimgl')?.remove();
    cl.removeAttribute('hidden'); cl.classList.remove('revealing', 'handoff', 'entering', 'closing');
    // the picture is laid out by the same style sheet, less the glass and anything moving, at the card's size now; a long
    // description keeps its height, and where it has been scrolled its text starts as far up
    const desc = $('cDesc'), top = desc.classList.contains('open') ? Math.round(desc.scrollTop) : 0;
    const fix = '.card{position:absolute!important;left:0!important;top:0!important;margin:0!important;' +
      `transform:none!important;translate:none!important;scale:none!important;opacity:1!important;width:${ow}px!important;` +
      `height:${oh}px!important;background:none!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;` +
      'backdrop-filter:none!important}.card::before,.card::after{display:none!important}.card .x{visibility:hidden!important}' +
      `.card,.card *{transition:none!important;animation:none!important}.card .desc.open{max-height:${desc.clientHeight}px!important}` +
      (top ? `.card .desc.open{overflow:hidden!important}.card .desc.open::before{content:"";display:block;margin-top:-${top}px}` : '');
    return paintPane(cl, fix, card).then(cv => ({ cv, w, h, gen }), () => { if (snapFor === gen) snapFor = -1; return null; });
  }
  // cl, a copy of a pane, laid out by the page's style sheet and fix at the pane's size now and painted on a canvas: a
  // picture of the inside of the pane, less its border
  function paintPane(cl, fix, pane) {
    const w = pane.clientWidth, h = pane.clientHeight, ow = pane.offsetWidth, oh = pane.offsetHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2), pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    if (!PAGE_CSS_URI) PAGE_CSS_URI = encodeURIComponent(esc(PAGE_CSS));
    const head = `<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}" viewBox="0 0 ${w} ${h}" data-theme="${DARK ? 'dark' : 'light'}">` +
      `<foreignObject x="${-pane.clientLeft}" y="${-pane.clientTop}" width="${ow}" height="${oh}">` +
      `<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${ow}px;height:${oh}px;font:13px/1.45 var(--font);color:var(--ink);` +
      // the page sets its text smoothing on html and body, which a picture has neither of: without it here, macOS draws the
      // picture's text heavier, and it read bold, then regular, as the page's copy took over
      '-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale">' +
      '<style>';
    const tail = `${esc(fix)}</style>${new XMLSerializer().serializeToString(cl)}</div></foreignObject></svg>`;
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(head) + PAGE_CSS_URI + encodeURIComponent(tail);
    return img.decode().then(() => {
      const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph;
      cv.getContext('2d').drawImage(img, 0, 0, pw, ph);
      return cv;
    });
  }
