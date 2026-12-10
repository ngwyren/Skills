  // The light inside a glass pane's rim, drawn on the GPU: a few pockets of light travel round the edge at their own
  // speeds, with dim gaps between them; where one passes the rim swells from a hairline into a soft tongue of light
  // reaching a little way in. The card's is in its colour; the sessions panel and the search field have it in ink. It
  // follows the pane's corners, squircles where the browser draws them.
  // While the card comes or goes, its canvas also draws a picture of its contents (snapCard, below) behind a front that
  // crosses the card from the dot's side, as measured frame by frame on the cable cards of gob.uixninja.com: a band of
  // frosted light where the front is, which fades before it gets to the far side, and behind it the contents out of focus,
  // split into their colours and pulled along a little near it, and sharp half a card's width back. Every row of the card
  // plays the same course, out from the dot's side to half a card's width past the far side, fast at first, but the rows
  // near the top and bottom edges play it late, so the front bows like a D. Closing plays the course backwards, and the
  // ends lead. Changing skills, the new contents come in over the old ones the same way, the old going out of focus ahead
  // of the front, so nothing goes back out first.
  // fps: at most so many frames a second, if given; soft: how far its contents blur and are carried as they come (uSoft)
  function makeRim(host, c, { onFail = () => {}, fps = 0, soft = 1 } = {}) {
    const gl = c && c.getContext('webgl2', { premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
    const st = { tone: [17 / 255, 20 / 255, 24 / 255], gain: .55, soft, t0: performance.now(), raf: 0, ok: false, draw: () => {}, last: 0,
      prog: 0, dir: 1, texOn: 0, halo: 0, flash: 0, tex: null, texW: 0, texH: 0, texGen: -1,
      old: null, oldW: 0, oldH: 0, oldOn: 0, oldProg: 1, tw: {}, setPicture: () => false, keepOld: () => {}, dropOld: () => {} };
    // At a ratio of device to CSS pixels that is not whole (page zoom, display scaling), the page's text is drawn a fraction
    // of a pixel apart from any picture of it, however the pane is placed, and the change from the one to the other shows.
    // There the picture's text is left out: the light and the glass come in as ever, and the page's own text is wiped in
    // behind the same front, by a mask on each part of the contents, so nothing changes hands.
    const zoomed = () => Math.abs((devicePixelRatio || 1) - Math.round(devicePixelRatio || 1)) > 1e-3;
    const parts = () => host.classList.contains('card') ? host.querySelectorAll(':scope > :not(.rimgl):not(.card-head), :scope > .card-head > :not(.x)')
      : host.classList.contains('sessions') ? host.querySelectorAll(':scope > .sx-body')
      : host.classList.contains('results') ? host.querySelectorAll(':scope > .hits') : host.querySelectorAll(':scope > :not(.rimgl)');
    let wiped = null;
    const unwipe = () => { if (!wiped) return; for (const e of wiped) e.style.removeProperty('-webkit-mask-image'), e.style.removeProperty('mask-image'); wiped = null; if (host.classList.contains('wiping')) host.classList.remove('wiping'); };
    const wipe = () => {
      if (host.hidden || !host.classList.contains('revealing') || !zoomed()) { unwipe(); return; }
      const w = host.clientWidth, hb = host.getBoundingClientRect(), x0 = hb.left + host.clientLeft;
      const t = clamp(st.prog, 0, 1), front = 1.5 * w * (1 - (1 - t) ** 3); // where the shader's front crosses the middle rows
      wiped = [...parts()];
      for (const e of wiped) {
        const b = e.getBoundingClientRect(), off = st.dir > 0 ? b.left - x0 : x0 + w - b.right; // from the side it comes from
        // the text shows from 24 px behind the front and is gone 2 px ahead of it, as the shader's smoothstep(-2, 24)
        const m = `linear-gradient(to ${st.dir > 0 ? 'right' : 'left'}, #000 ${(front - 24 - off).toFixed(1)}px, transparent ${(front + 2 - off).toFixed(1)}px)`;
        e.style.setProperty('-webkit-mask-image', m); e.style.setProperty('mask-image', m);
      }
      if (!host.classList.contains('wiping')) host.classList.add('wiping');
    };
    // as soon as it starts or stops revealing, before it is painted: left to the next frame, its text was gone for a frame
    new MutationObserver(wipe).observe(host, { attributes: true, attributeFilter: ['class', 'hidden'] });
    // values eased from one to another over a time: the frames move them, and a timer settles them where no frames come
    st.set = (k, v) => { const w = st.tw[k]; delete st.tw[k]; st[k] = v; if (w) w.done(); };
    st.tween = (k, to, dur, ease = u => u, delay = 0) => new Promise(done => {
      st.set(k, st[k]); // one already under way ends where it is
      if (RM || dur <= 0) { st[k] = to; done(); return; }
      const w = st.tw[k] = { from: st[k], to, t0: performance.now() + delay, dur, ease, done };
      st.full = Math.max(st.full || 0, w.t0 + dur + 250); // every frame until a little after it, across gaps between tweens
      setTimeout(() => { if (st.tw[k] === w) st.set(k, to); }, delay + dur + 300);
      st.draw();
    });
    const step = now => {
      for (const k of Object.keys(st.tw)) {
        const w = st.tw[k], u = clamp((now - w.t0) / w.dur, 0, 1);
        st[k] = w.from + (w.to - w.from) * w.ease(u);
        if (u >= 1) st.set(k, w.to);
      }
    };
    if (!gl) { onFail(); return st; }
    const VS = `#version 300 es
in vec2 aPos; void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;
    const FS = `#version 300 es
precision highp float;
uniform vec2 uSize, uPx, uTexSize, uOldSize; uniform float uR, uN, uT, uGain, uFlash, uP, uDir, uTexOn, uHalo, uDpr, uDark, uOldOn, uOldP;
// uSoft, 0 to 1: how far the contents go out of focus and are carried along by the front, and how bright its band is. A
// pane of one small line has 0: blurred by 13 px and carried 15, its 12 px name read bold, then regular as it came into
// focus, and the band lit it as a white bar
uniform float uSoft;
uniform vec3 uTone;
uniform sampler2D uTex, uOld;
out vec4 o;
// how far outside the pane a point is (inside, less than 0); its corners are quarter circles, or with uN 4 squircles,
// |x|^4 + |y|^4 = 1 across the corner, whose distance is their measure over how fast it grows
float rr(vec2 p, vec2 h, float r) {
  r = min(r, min(h.x, h.y)); vec2 q = abs(p) - (h - r);
  if (uN > 2.0 && q.x > 0.0 && q.y > 0.0) {
    vec2 a = q / r; float s = max(pow(pow(a.x, uN) + pow(a.y, uN), 1.0 / uN), 1e-4);
    return (s - 1.0) * r / max(length(pow(a / s, vec2(uN - 1.0))), 1e-4);
  }
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float around(vec2 c, vec2 h, float r) { // the way round the rim, 0 to 2π, in step with its length, so a long pane is even
  r = min(r, min(h.x, h.y));
  float sx = h.x - r, sy = h.y - r, arc = 1.5708 * r, quarter = sy + arc + sx, s;
  vec2 q = abs(c);
  if (q.x > sx && q.y > sy) s = sy + r * atan(q.y - sy, q.x - sx); // round a corner
  else if (h.x - q.x < h.y - q.y) s = min(q.y, sy); // up or down a side
  else s = quarter - min(q.x, sx); // along the top or the bottom
  s = c.x >= 0.0 ? (c.y >= 0.0 ? s : 4.0 * quarter - s) : (c.y >= 0.0 ? 2.0 * quarter - s : 2.0 * quarter + s);
  return 6.28319 * s / (4.0 * quarter);
}
float near(float a, float b) { return atan(sin(a - b), cos(a - b)); } // the shortest way round from b to a
float bell(float x) { return exp(-x * x); }
// how far behind a front a point is, in pixels, across the card (gap) and straight to the front (the return value).
// P is how far along its course the front is, 0 to 1. Each row goes out to half a card's width past the far side, as
// 1 - (1 - t)^3; the rows within a fifth of the height of the top or bottom edge are late on it by up to 0.28 of it
float behind(vec2 p, float P, out float gap) {
  float w = uSize.x, D = 0.22 * uSize.y, along = uDir > 0.0 ? p.x : w - p.x;
  float e = max(0.0, 1.0 - min(p.y, uSize.y - p.y) / D), q = P - 0.283 * e * e, t = clamp(q, 0.0, 1.0), m = 1.0 - t;
  gap = 1.5 * w * (1.0 - m * m * m) - along;
  float slope = q > 0.0 && q < 1.0 ? 1.5 * w * 3.0 * m * m * 0.566 * e / D : 0.0; // how far across it moves a pixel down
  return gap / sqrt(1.0 + slope * slope);
}
float blurAt(float gap) { return pow(max(0.0, 1.0 - gap / (0.5 * uSize.x)), 1.5); } // 1 at a front, 0 half a width behind
float pullAt(float gap) { return 15.0 * bell((gap - 28.0) / 40.0); } // how far the contents are carried along near a front
// a picture of the contents, k out of focus (13 px at 1) and split into its colours with it, moved on by pull
vec4 contents(sampler2D tex, vec2 size, vec2 p, float k, float pull) {
  float bl = 13.0 * k, ab = 0.32 * bl;
  vec2 d = vec2(uDir, 0.0), q = p - d * pull;
  float lod = log2(max(1.0, bl * uDpr * 0.55));
  vec4 s = vec4(0.0); float r = 0.0, b = 0.0;
  for (int i = 0; i < 9; i++) { // a disc of samples, the wider the further out of focus
    float a = float(i) * 2.39996, m = i == 0 ? 0.0 : sqrt(float(i) / 8.0);
    vec2 t = q + vec2(cos(a), sin(a)) * m * bl;
    s += textureLod(tex, t / size, lod); r += textureLod(tex, (t + d * ab) / size, lod).r; b += textureLod(tex, (t - d * ab) / size, lod).b;
  }
  s /= 9.0; r /= 9.0; b /= 9.0;
  return vec4(r, s.g, b, max(s.a, max(r, b)));
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uPx.y - gl_FragCoord.y) * (uSize / uPx), h = uSize * 0.5, c = p - h;
  float sd = rr(c, h, uR), inset = max(-sd, 0.0), inside = 1.0 - smoothstep(-0.75, 0.75, sd);
  if (inside < 0.001) { o = vec4(0.0); return; }
  // what the pane shows lies over the light in its glass, as the page's own copy does once it takes over: with the light
  // over the picture, the picture's text was a shade off the copy's, and the one changing for the other showed
  vec4 txt = vec4(0.0), col = vec4(0.0);
  float ring = 0.0;
  if (uTexOn > 0.001 || uHalo > 0.001 || uOldOn > 0.001) { // the contents behind the front, and the frosted light where it is
    float gap, dist = behind(p, uP, gap);
    if (uTexOn > 0.001 && dist > -4.0)
      // the pull eases out as the front ends: on a narrow pane its tail still carried the far side over by part of a pixel
      txt = contents(uTex, uTexSize, p, blurAt(max(gap, 0.0)) * uSoft, pullAt(gap) * uSoft * (1.0 - smoothstep(0.8, 1.0, uP))) * smoothstep(-2.0, 24.0, dist) * uTexOn;
    if (uOldOn > 0.001 && dist < 4.0) { // the contents before, ahead of it, as far as they had come in, blurring as it nears
      float og, od = behind(p, uOldP, og), ahead = max(-gap, 0.0);
      float k = max(blurAt(max(og, 0.0)), pow(max(0.0, 1.0 - ahead / (0.35 * uSize.x)), 1.5));
      vec4 oc = contents(uOld, uOldSize, p, k * uSoft, pullAt(ahead) * uSoft);
      txt += oc * smoothstep(-2.0, 24.0, od) * (1.0 - smoothstep(-24.0, 2.0, dist)) * uOldOn * (1.0 - txt.a);
    }
    ring = bell((dist - 4.0) / 15.0) + 0.22 * bell((dist - 22.0) / 46.0);
    float ha = min(ring * mix(0.55, 0.72, uDark), 0.85) * uHalo * mix(0.4, 1.0, uSoft);
    col = vec4(mix(uTone, vec3(1.0), mix(0.4, 0.62, uDark)) * ha, ha);
  }
  if (inset < 26.0) {
    float t = uT, a = around(c, h, uR); // the way round the rim
    float w = a + 0.32 * sin(2.0 * a - 0.41 * t + 0.7) + 0.2 * sin(3.0 * a + 0.63 * t + 2.1) + 0.12 * sin(5.0 * a - 0.9 * t + 4.3);
    float d1 = near(w, 0.44 * t) / 0.62, d2 = near(w, -0.29 * t + 2.4) / 0.85, d3 = near(w, 0.19 * t + 4.45) / 0.48;
    float beam = exp(-d1 * d1) + 0.74 * exp(-d2 * d2) + 0.56 * exp(-d3 * d3);
    float swell = smoothstep(0.16, 0.92, 0.5 + 0.23 * sin(3.0 * w - 0.78 * t + 0.5) + 0.18 * sin(5.0 * a + 1.12 * t + 1.9) + 0.09 * sin(8.0 * a - 1.48 * t + 3.4));
    float glint = pow(0.5 + 0.5 * sin(6.0 * w - 1.65 * t + 0.9), 2.6);
    float sg = mix(0.55, 1.15, swell), edge = exp(-(inset / sg) * (inset / sg));
    float iw = mix(1.0, 5.8, pow(swell, 1.25)), inner = exp(-inset / iw) * (1.0 - smoothstep(1.5, 24.0, inset));
    float ww = mix(2.4, 8.0, swell), wash = exp(-inset / ww) * (1.0 - smoothstep(3.0, 26.0, inset)) * mix(0.2, 1.1, swell);
    float b = clamp(beam * mix(0.35, 1.25, swell) * mix(0.85, 1.25, glint) * (1.0 + 1.4 * uFlash) + 1.3 * ring * uHalo, 0.0, 1.8);
    float al = clamp(edge * (0.16 + 0.45 * uFlash + 1.05 * b) + inner * 0.42 * b + wash * 0.16 * b, 0.0, 1.0) * uGain;
    float hot = smoothstep(0.55, 1.2, b * edge);
    vec3 rc = mix(uTone * 0.86, mix(uTone, vec3(1.0), 0.42), hot); // deeper in the tongues, brighter where it peaks
    col = vec4(rc * al, al) + col * (1.0 - al);
  }
  o = (txt + col * (1.0 - txt.a)) * inside;
}`;
    const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); return x; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(pr, 0, 'aPos'); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { onFail(); return st; }
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const U = {};
    for (const n of ['uSize', 'uPx', 'uTexSize', 'uOldSize', 'uR', 'uN', 'uT', 'uGain', 'uFlash', 'uP', 'uDir', 'uTexOn', 'uHalo', 'uDpr', 'uDark',
      'uOldOn', 'uOldP', 'uSoft', 'uTone', 'uTex', 'uOld']) U[n] = gl.getUniformLocation(pr, n);
    const blank = gl.createTexture(); // bound while there is no picture, so the sampler always has a texture
    gl.bindTexture(gl.TEXTURE_2D, blank);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    st.ok = true;
    c.addEventListener('webglcontextlost', () => { // the GPU was reset: fall back to the plain glass from here on
      st.ok = false; st.setPicture = () => false; st.keepOld = st.dropOld = () => {};
      st.draw = st.now = () => {}; // tweens still settle on their timers
      cancelAnimationFrame(st.raf); st.raf = 0; onFail();
    }, { once: true });
    st.setPicture = s => { // a picture of the contents (snapCard) for the GPU, with its smaller copies for the blur
      if (!s) return false;
      try {
        if (!st.tex) st.tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, st.tex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s.cv);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      } catch (e) { return false; }
      st.texW = s.w; st.texH = s.h; st.texGen = s.gen; st.draw();
      return true;
    };
    st.keepOld = () => { // the picture shown now stays, as far as it has come in, for the next one to come in over
      const p = st.prog, on = st.tex ? st.texOn : 0;
      st.dropOld();
      st.old = st.tex; st.oldW = st.texW; st.oldH = st.texH; st.oldProg = p; st.set('oldOn', on);
      st.tex = null; st.texGen = -1; st.set('texOn', 0); st.set('prog', 0);
    };
    st.dropOld = () => { if (st.old) gl.deleteTexture(st.old); st.old = null; st.set('oldOn', 0); };
    const frame = now => {
      st.raf = 0;
      const easing = Object.keys(st.tw).length > 0 || now < (st.full || 0); // read before step: a tween's last frame is drawn too
      step(now);
      wipe();
      if (host.hidden) return;
      const more = () => { if (!RM && !document.hidden) st.raf = requestAnimationFrame(frame); }; // keeps moving while it shows
      // the cap is for the light idling round the rim; live (its pane is moving) or opening, closing or changing (a tween
      // under way), every frame the screen shows, or the front steps at half the rate of the glass fading round it
      if (fps && !st.live && !easing && now - st.last < 1000 / fps - 3) { more(); return; }
      st.last = now;
      const w = host.clientWidth, h = host.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
      if (!w || !h) return;
      const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
      if (c.width !== pw || c.height !== ph) {
        // shown at exactly its own pixels: a pane sized to its text is a fraction of a pixel off whole, and stretched to it
        // the canvas was resampled, which smeared the picture's text so it read bolder than the page's copy after it
        c.width = pw; c.height = ph; c.style.width = pw / dpr + 'px'; c.style.height = ph / dpr + 'px';
      }
      const t = RM ? 8 : (now - st.t0) / 1000;
      gl.viewport(0, 0, pw, ph); gl.useProgram(pr);
      gl.uniform2f(U.uSize, w, h); gl.uniform2f(U.uPx, pw, ph); gl.uniform2f(U.uTexSize, st.texW || w, st.texH || h);
      gl.uniform2f(U.uOldSize, st.oldW || w, st.oldH || h); gl.uniform1f(U.uOldOn, st.old && !zoomed() ? st.oldOn : 0); gl.uniform1f(U.uOldP, st.oldProg);
      if (!st.r || st.live) { // the inside of the rim: the pane's corner less its border, and how it curves, read again when its size changes and while it moves
        const cs = getComputedStyle(host);
        st.r = Math.max(1, (parseFloat(cs.borderTopLeftRadius) || 0) - host.clientLeft);
        // superellipse(k) is |x|^n + |y|^n = 1 with n = 2^k: round 2, squircle 4, and the shapes between as a corner turns
        const sh = cs.getPropertyValue('corner-top-left-shape') || cs.getPropertyValue('corner-shape'), k = /superellipse\(([-\d.]+)\)/.exec(sh);
        st.n = k ? 2 ** clamp(+k[1], 1, 3) : /squircle/.test(sh) ? 4 : 2;
      }
      gl.uniform1f(U.uR, st.r); gl.uniform1f(U.uN, st.n);
      gl.uniform1f(U.uT, t + 3); gl.uniform3f(U.uTone, ...st.tone); gl.uniform1f(U.uGain, st.gain);
      gl.uniform1f(U.uFlash, st.flash); gl.uniform1f(U.uP, st.prog); gl.uniform1f(U.uDir, st.dir);
      gl.uniform1f(U.uTexOn, st.tex && !zoomed() ? st.texOn : 0); gl.uniform1f(U.uHalo, st.halo); gl.uniform1f(U.uDpr, dpr); gl.uniform1f(U.uDark, DARK ? 1 : 0);
      gl.uniform1f(U.uSoft, st.soft);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, st.tex || blank); gl.uniform1i(U.uTex, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, st.old || blank); gl.uniform1i(U.uOld, 1);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      more();
    };
    // drawn now, not at the next frame: at the instant swap the page's copy shows in this very frame, and a picture drawn
    // earlier in it would stay under the copy for a frame, the two together reading bold for that moment
    st.now = () => { if (host.hidden) return; if (st.raf) cancelAnimationFrame(st.raf); st.last = 0; frame(performance.now()); };
    st.draw = restart => {
      if (restart) st.t0 = performance.now();
      if (!st.raf) st.raf = requestAnimationFrame(frame);
    };
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !host.hidden) st.draw(); });
    return st;
  }
