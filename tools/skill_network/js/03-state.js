  // ---------- state ----------
  let W = 0, H = 0, DPR = 1, CX0 = 0, CY0 = 0, FL = 1, R = 1, fitD = 1;
  const stage = { l: 0, r: 0, t: 0, b: 0 };
  const cam = { yaw: YAW0, pitch: PITCH0, d: 1, tx: 0, ty: 0, tz: 0 }; // orbits the target point (tx, ty, tz) at distance d
  let fly = null, zoomTo = null, drag = null, pinch = null, wy = 0, wp = 0, spinDir = 1, ptr = null;
  let NAV = 'mouse'; // 'mouse' or 'touchpad': which gestures move the network; the page tells them apart as you go
  let PULSE = 0; // 0 to 1 and back: how far out the ring of a running skill is this frame
  let sel = -1, hov = -1, hovGroup = -1, focusGroup = -1, nbr = new Set(), live = !RM;
  let dirty = true, ready = false, cardW = 304, cardH = 180;
  const sky = $('sky'), cv = $('net'), ctx = cv.getContext('2d', { alpha: false }), card = $('card'), tip = $('tip'), lead = $('lead');
  const onGrid = v => { const d = devicePixelRatio || 1; return Math.round(v * d) / d; }; // to the nearest device pixel
  const boxOf = new WeakMap(); // exact border-box sizes, see snapChip

