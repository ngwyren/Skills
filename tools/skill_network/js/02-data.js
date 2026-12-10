  // ---------- data ----------
  const groups = D.groups, GN = groups.length, nodes = D.nodes, N = nodes.length, links = D.links, L = links.length;
  const nm = i => nodes[i][0], gp = i => nodes[i][1];
  const byName = new Map(nodes.map((n, i) => [n[0].toLowerCase(), i]));
  const adj = Array.from({ length: N }, () => []);
  links.forEach((l, k) => { adj[l[0]].push([l[1], k]); adj[l[1]].push([l[0], k]); });
  const deg = adj.map(a => a.length);
  const gSize = new Array(GN).fill(0);
  for (let i = 0; i < N; i++) gSize[gp(i)]++;
  const bySize = [...gSize.keys()].sort((a, b) => gSize[b] - gSize[a]);
  const glabel = k => groups[k].label || groups[k].name; // the page's English name; the Obsidian notes keep their own
  const plural = n => `${fmt(n)} ${n === 1 ? 'skill' : 'skills'}`;
  // The colours that change with the theme. The dark theme swaps light and ink; each session keeps its colour.
  let DARK = document.documentElement.dataset.theme === 'dark';
  let MONO, RUNC, GREY, BG, NAME_C, GROUP_C, COUNT_C, FAR_C, HOT_C;
  function palette() {
    MONO = DARK ? '236,238,241' : '17,20,24'; // the ink, for what the pointer lights up
    RUNC = MONO; // what runs, where no session's colour is known
    GREY = DARK ? '116,124,135' : '150,157,167'; // everything that is not running
    BG = DARK ? '14,16,19' : '255,255,255';
    NAME_C = DARK ? '163,170,180' : '96,103,114'; GROUP_C = DARK ? '186,192,201' : '74,82,94'; // names, group names
    COUNT_C = DARK ? '130,138,149' : '120,127,138'; FAR_C = DARK ? '146,154,165' : '110,117,128'; // counts, names flown in
    HOT_C = `rgba(${NAME_C},.75)`; // the links of the skill picked
  }
  palette();
  const lum = c => c.split(',').reduce((s, v, k) => { v /= 255; return s + [.2126, .7152, .0722][k] * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); }, 0);
  function setRun(el, c) { // a colour something runs in, with the text that reads on it
    el.style.setProperty('--run', `rgb(${c})`); el.style.setProperty('--run-ink', lum(c) > .4 ? '#111418' : '#fff');
  }
  const mix =(a, b, t) => a.split(',').map((v, k) => Math.round(+v + (+b.split(',')[k] - v) * t)).join(',');
  const noteUri = i => 'obsidian://open?vault=' + encodeURIComponent(D.vault) + '&file=' +
    encodeURIComponent('Skills/' + groups[gp(i)].name + '/' + nm(i));
  const fileUri = i => D.repo + '/' + encodeURIComponent(nm(i)) + '/SKILL.md';
  const findSkill = v => {
    v = v.trim().toLowerCase();
    if (!v) return -1;
    const i = byName.get(v);
    return i !== undefined ? i : nodes.findIndex(n => n[0].toLowerCase().includes(v));
  };
  function rng(a) {
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

