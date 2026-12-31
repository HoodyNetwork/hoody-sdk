// measure.js: runs on the page itself (one expression, no imports). It reads boxes, changes nothing.
// -> { faults: [{ kind, cause, px, note, text, at:[x,y,w,h], region }], facts: {...} }
// Kinds: gap-off-scale, gap-uneven, icons-uneven, heights-in-row, centre-off, near-left, near-right, floats, in-no-column,
//        cut-though-room, cut-hard, wrapped-though-room, end-off-edge, list-start-off-bar, list-end-off-bar, panel-empty, round-end-midway, state-says-nothing, one-group-only
(() => {
  const vw = innerWidth, vh = innerHeight;
  const SCALE = [0, 1, 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64];
  const faults = [];
  const css = new Map();
  const cs = (e) => { let c = css.get(e); if (!c) { c = getComputedStyle(e); css.set(e, c); } return c; };
  const box = (e) => e.getBoundingClientRect();
  const round = (n) => Math.round(n * 10) / 10;
  const rtl = document.documentElement.dir === 'rtl';
  // 'src-kit-controls-Button-module__root_ab12c' -> 'kit-controls-Button .root'
  const own = (e) => { const c = typeof e.className === 'string' ? e.className : e.className?.baseVal ?? ''; const m = /(?:^|\s)(?:src-)?([\w-]+?)-module__([\w-]+)_[\w-]{5}(?=\s|$)/.exec(c); return m ? `${m[1]} .${m[2]}` : ''; };
  const cause = (e) => { for (let n = e; n && n !== document.body; n = n.parentElement) { const o = own(n); if (o) return n === e ? o : `${o} > ${e.tagName.toLowerCase()}`; } return e.tagName.toLowerCase(); };
  const seen = (e) => {
    const r = box(e); if (r.width < 1 || r.height < 1 || r.right <= 0 || r.bottom <= 0 || r.left >= vw || r.top >= vh) return false;
    for (let n = e; n && n !== document.body; n = n.parentElement) { const c = cs(n); if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) < 0.05) return false; if (c.clipPath !== 'none' && box(n).width <= 2) return false; if (n.getAttribute('aria-hidden') === 'true' && box(n).width <= 2) return false; }
    return true;
  };
  // What lies on top counts: with an open dialog the page behind it is not measured.
  const dialogs = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')].filter((d) => seen(d) && box(d).width > 120);
  const modal = dialogs.filter((d) => /dialog/.test(d.getAttribute('role')));
  const top = modal[modal.length - 1] ?? null;
  const scrolls = (e) => { const c = cs(e); return /(auto|scroll)/.test(c.overflowY) && e.clientHeight > 160 && e.clientWidth > 160; };
  const main = document.querySelector('#hub-main');
  const names = new Map();
  const regionOf = (e) => {
    for (let n = e; n && n !== document.body; n = n.parentElement) {
      if (n === top || n === main || n.matches('nav, [role="navigation"], [role="banner"], [role="dialog"], [role="menu"]') || (scrolls(n) && n !== document.body) || n.matches('section[aria-label="Details"]')) return n;
    }
    return document.body;
  };
  // 'menu' and 'top bar' are the frame's, outside the page: a list of sections or a second pane inside the page is the page's own.
  const regionName = (n) => { if (names.has(n)) return names.get(n); const s = n === top || (top && top.contains(n)) || n.matches?.('[role="dialog"]') ? 'panel' : n === main ? 'page' : n.matches?.('[role="menu"]') ? 'small menu' : main?.contains(n) ? 'pane' : n.closest?.('header, [role="banner"]') ? 'top bar' : n.closest?.('nav, [role="navigation"], aside') ? 'menu' : 'frame'; names.set(n, s); return s; };
  const counts = (e) => (top ? top.contains(e) : true);
  const say = (e) => (e.getAttribute?.('aria-label') ?? e.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const at = (r) => [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
  const add = (kind, e, px, note, r = box(e), text = say(e)) => { faults.push({ kind, cause: cause(e), px: round(px), note, text, at: at(r), region: regionName(regionOf(e)) }); };

  const all = [...document.body.querySelectorAll('*')].filter((e) => !(e instanceof SVGElement && e.tagName !== 'svg') && !e.closest('script,style,noscript,template') && counts(e) && seen(e));
  const isCtl = (e) => e.matches('button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="combobox"], [role="switch"], [role="tab"], [role="radio"], [role="checkbox"], [role="menuitem"]');
  const sees = (c) => c && c !== 'transparent' && !/rgba?\([^)]*[,/]\s*0\)$/.test(c);
  // The kit's buttons are painted as one background of two gradients (kit/controls/Button.module.css): any colour in it that is not clear is a plate.
  const plated = (c) => /gradient/.test(c.backgroundImage) && (c.backgroundImage.match(/(?:rgba?|color|oklch|oklab|hsla?)\([^()]*\)/g) ?? []).some(sees);
  const boxed = (e) => { const c = cs(e); return (e.matches('button, a') && plated(c)) || (parseFloat(c.borderTopWidth) > 0 && sees(c.borderTopColor) && parseFloat(c.borderLeftWidth) > 0) || (sees(c.backgroundColor) && c.backgroundColor !== cs(e.parentElement ?? e).backgroundColor) || /inset/.test(c.boxShadow); };
  // The ink of an element: the text and signs drawn in it, not its box.
  const inkCache = new Map();
  const ink = (e) => {
    if (inkCache.has(e)) return inkCache.get(e);
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    const take = (q) => { if (q.width < 0.5 || q.height < 0.5) return; l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom); };
    const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { if (!n.textContent.trim() || !n.parentElement || box(n.parentElement).width <= 2) continue; const g = document.createRange(); g.selectNodeContents(n); for (const q of g.getClientRects()) take(q); }
    for (const s of e.querySelectorAll('svg, img, canvas, input, textarea, video')) if (!s.parentElement?.closest('svg') && box(s).width > 2) take(box(s));
    if (e.matches('svg, img, canvas, input, textarea, iframe, video')) take(box(e));
    const v = l === Infinity ? null : { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t };
    inkCache.set(e, v); return v;
  };
  const texts0 = (e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const onScale = (g) => SCALE.some((s) => Math.abs(s - g) <= 0.6);

  // 1 + 2: gaps in rows and stacks against the scale, and uneven gaps inside one of them
  for (const e of all) {
    const c = cs(e); if (!/flex|grid/.test(c.display) || e.closest('svg')) continue;
    const kids = [...e.children].filter((k) => { const kc = cs(k); return !/absolute|fixed/.test(kc.position) && kc.display !== 'none' && kc.display !== 'contents' && box(k).width > 2 && box(k).height > 2 && kc.visibility !== 'hidden'; });
    if (kids.length < 2 || kids.length > 60) continue;
    const row = c.display.includes('grid') ? Math.abs(box(kids[0]).top - box(kids[1]).top) < 4 : c.flexDirection.startsWith('row');
    const spread = /space-|end|center/.test(c.justifyContent) && /space-/.test(c.justifyContent);
    const gaps = [];
    for (let i = 0; i + 1 < kids.length; i++) {
      let a = box(kids[i]), b = box(kids[i + 1]);
      if (row && a.left > b.left) [a, b] = [b, a];
      if (row && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) <= 0) continue; // the next line of a wrapping row
      const g = row ? b.left - a.right : b.top - a.bottom;
      if (g < -0.6) continue;
      const want = parseFloat(row ? c.columnGap : c.rowGap) || 0;
      const ka = cs(kids[i]), kb = cs(kids[i + 1]);
      const m = row ? (parseFloat(ka.marginInlineEnd) || 0) + (parseFloat(kb.marginInlineStart) || 0) : (parseFloat(ka.marginBottom) || 0) + (parseFloat(kb.marginTop) || 0);
      gaps.push({ g, want, m, k: kids[i + 1], prev: kids[i] });
    }
    const real = gaps.filter((x) => !(spread && x.g > x.want + 1) && !(row && x.m > 13 && !onScale(x.m)) && !(x.m > 40 && !onScale(x.m)) && !(row && x.m > 64)); // room pushed apart on purpose (margin auto)
    for (const x of real) if (!onScale(x.g) && x.g < 96 && !(Math.abs(x.m) <= 1 && onScale(x.want))) { add('gap-off-scale', e, x.g, `${row ? 'beside' : 'below'} each other ${round(x.g)} px (gap ${round(x.want)} + margin ${round(x.m)}) before ${cause(x.k)}`, box(x.k), say(x.k)); break; }
    if (real.length >= 2 && row) { const v = real.map((x) => x.g); const lo = Math.min(...v), hi = Math.max(...v); if (hi - lo > 2 && hi < 64) add('gap-uneven', e, hi - lo, `gaps ${v.map(round).join(' / ')}`); }
  }
  // 3: small signs in one row: distance from sign to sign as the eye sees it
  const signs = all.filter((e) => isCtl(e) && !boxed(e) && (() => { const i = ink(e); return i && i.width <= 24 && i.height <= 24 && box(e).width <= 56; })());
  const rowsOf = (list, get) => { const out = []; for (const e of list) { const r = get(e); const q = out.find((o) => o.host === (e.parentElement?.closest('header, [role="toolbar"], [class*="bar" i], [class*="head" i], [class*="row" i]') ?? e.parentElement) && Math.abs(o.y - (r.top + r.height / 2)) < 6); if (q) q.items.push(e); else out.push({ host: e.parentElement?.closest('header, [role="toolbar"], [class*="bar" i], [class*="head" i], [class*="row" i]') ?? e.parentElement, y: r.top + r.height / 2, items: [e] }); } return out; };
  for (const q of rowsOf(signs, box)) {
    if (q.items.length < 2) continue;
    const i = q.items.map(ink).sort((a, b) => a.left - b.left); const g = i.slice(1).map((x, k) => x.left - i[k].right);
    if (Math.max(...g) > 28 && Math.max(...g) < 80) add('icons-uneven', q.host, Math.max(...g), `signs ${g.map(round).join(' / ')} px apart as drawn`);
    else if (Math.max(...g) - Math.min(...g) > 3 && Math.max(...g) < 80) add('icons-uneven', q.host, Math.max(...g) - Math.min(...g), `signs ${g.map(round).join(' / ')} px apart as drawn`);
  }
  // 4 + 5: controls that stand in one row: heights and middles
  const ctls = all.filter((e) => isCtl(e) && !e.parentElement?.closest('button, a[href], [role="tab"], [role="radio"]'));
  const shell = (e) => { let n = e; for (let k = 0; k < 3 && n.parentElement; k++) { const p = n.parentElement; const a = box(p), b = box(e); if (boxed(p) && a.height - b.height < 14 && a.height >= b.height && (e.matches('input, textarea, select, [role="combobox"]') || p.childElementCount <= 4)) return p; n = p; } return e; };
  const pieces = [...new Set(ctls.map((e) => (boxed(e) ? e : shell(e))).filter((e) => boxed(e) && box(e).height < 72 && box(e).height > 12))].filter((e, _, l) => !l.some((o) => o !== e && o.contains(e)));
  const bars = [];
  for (const e of pieces) { const r = box(e); const reg = regionOf(e); const q = bars.find((o) => o.reg === reg && Math.min(o.b, r.bottom) - Math.max(o.t, r.top) > Math.min(o.b - o.t, r.height) * 0.6); if (q) { q.items.push(e); q.t = Math.min(q.t, r.top); q.b = Math.max(q.b, r.bottom); } else bars.push({ reg, t: r.top, b: r.bottom, items: [e] }); }
  for (const q of bars) {
    const s = q.items.sort((a, b) => box(a).left - box(b).left);
    for (let i = 0; i + 1 < s.length; i++) {
      const a = box(s[i]), b = box(s[i + 1]); if (b.left - a.right > 64) continue;
      const d = Math.abs(a.height - b.height), m = Math.abs(a.top + a.height / 2 - b.top - b.height / 2);
      if (d > 1 && Math.min(a.height, b.height) >= 20) add('heights-in-row', s[i + 1], d, `${round(b.height)} px beside ${round(a.height)} px (${cause(s[i])}: ${say(s[i]).slice(0, 24)})`);
      if (m > 1 && m < 8) add('centre-off', s[i + 1], m, `middle ${round(m)} px off its neighbour ${cause(s[i])}`);
    }
  }
  // 6: text cut although there is room beside it; text cut without a sign
  const free = (e) => { // room in the nearest row that holds it: unused room plus neighbours wider than what they show
    let n = e;
    for (let k = 0; k < 5 && n.parentElement; k++) {
      const p = n.parentElement, c = cs(p);
      if (/flex|grid/.test(c.display) && p.children.length > 1) {
        const kids = [...p.children].filter((x) => box(x).width > 0 && !/absolute|fixed/.test(cs(x).position));
        if (kids.some((x) => x !== n && Math.min(box(x).bottom, box(n).bottom) > Math.max(box(x).top, box(n).top))) {
          const inner = p.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight);
          const line = kids.filter((x) => Math.min(box(x).bottom, box(n).bottom) > Math.max(box(x).top, box(n).top));
          const used = line.reduce((s, x) => s + box(x).width, 0) + (line.length - 1) * (parseFloat(c.columnGap) || 0);
          const slack = line.filter((x) => x !== n && !boxed(x) && !x.matches('img, svg')).reduce((s, x) => { const i = ink(x); return s + (i ? Math.max(0, box(x).width - i.width) : box(x).width); }, 0);
          const own2 = box(n).width - box(e).width;
          return { px: Math.max(0, inner - used) + slack + (own2 > 0 && n !== e ? 0 : 0), host: p };
        }
      }
      n = p;
      if (p === main || p === top) break;
    }
    const p = e.parentElement; const w = p ? p.clientWidth - parseFloat(cs(p).paddingLeft) - parseFloat(cs(p).paddingRight) - box(e).width : 0;
    return { px: Math.max(0, w), host: p };
  };
  for (const e of all) {
    if (!e.textContent.trim() || e.matches('input, textarea, select, [aria-hidden="true"]') || e.closest('pre, code, [class*="xterm" i]')) continue;
    const c = cs(e); if (!/hidden|clip/.test(c.overflowX) || box(e).width < 12) continue;
    const across = e.scrollWidth > e.clientWidth + 1 && c.whiteSpace !== 'normal';
    const clamp = c.webkitLineClamp !== 'none' && e.scrollHeight > e.clientHeight + 2;
    if (!across && !clamp) continue;
    if (across && [...e.children].some((k) => cs(k).textOverflow === 'ellipsis' && k.scrollWidth > k.clientWidth + 1)) continue; // named by the inner one
    const f = free(e);
    const lost = across ? e.scrollWidth - e.clientWidth : 0;
    if (f.px >= 24) add('cut-though-room', e, f.px, `${across ? `${lost} px of text missing` : 'cut to its lines'}, ${round(f.px)} px free in ${cause(f.host)}`);
    else if (across && c.textOverflow !== 'ellipsis' && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) add('cut-hard', e, lost, `cut without "…", ${lost} px missing`);
  }
  // 6b: a short text (a name, a label, a value, a button) broken over lines although the lines around it have room for all of it
  const plateOf = (e) => { for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) if (n === main || n === top || scrolls(n) || (boxed(n) && box(n).width > 280)) return n; return document.body; };
  for (const e of all) {
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || e.closest('pre, code, svg, textarea, [class*="xterm" i]')) continue;
    if (e.parentElement && [...e.parentElement.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue; // a word inside a sentence
    const lines = []; const tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); const rects = []; for (let n = tw.nextNode(); n; n = tw.nextNode()) { if (!n.textContent.trim() || !n.parentElement || box(n.parentElement).width <= 2 || cs(n.parentElement).position === 'absolute' && n.parentElement !== e) continue; const g = document.createRange(); g.selectNodeContents(n); rects.push(...g.getClientRects()); }
    for (const q of rects) { if (q.width < 1) continue; const l = lines.find((x) => Math.abs(x.t - q.top) < q.height * 0.6); if (l) { l.l = Math.min(l.l, q.left); l.r = Math.max(l.r, q.right); } else lines.push({ t: q.top, l: q.left, r: q.right }); }
    if (lines.length < 2 || lines.length > 6 || e.querySelector('br')) continue;
    const full = lines.reduce((s, l) => s + l.r - l.l, 0) + (lines.length - 1) * 4; if (full > 300) continue; // a sentence may have its measure
    const wide = Math.max(...lines.map((l) => l.r - l.l)); const need = full - Math.max(wide, e.clientWidth || wide); const plate = plateOf(e);
    if (cs(e).maxWidth !== 'none' && full > 240) continue;
    let room = 0, host = null;
    for (let n = e; n.parentElement && n !== plate; n = n.parentElement) {
      const p = n.parentElement, c = cs(p), b = box(n); const inner = { l: box(p).left + (parseFloat(c.paddingLeft) || 0), r: box(p).right - (parseFloat(c.paddingRight) || 0) };
      const beside = [...p.children].filter((x) => x !== n && box(x).width > 2 && !/absolute|fixed/.test(cs(x).position) && Math.min(box(x).bottom, b.bottom) - Math.max(box(x).top, b.top) > 2);
      const L = Math.max(inner.l, ...beside.filter((x) => box(x).right <= b.left + 1).map((x) => (boxed(x) ? box(x).right : (ink(x) ?? box(x)).right)));
      const R = Math.min(inner.r, ...beside.filter((x) => box(x).left >= b.right - 1).map((x) => (boxed(x) ? box(x).left : (ink(x) ?? box(x)).left)));
      room += Math.max(0, b.left - L - 12) + Math.max(0, R - b.right - 12); // what is free on both sides here comes on top of what the inner boxes leave
      if (room >= need) { host = p; break; }
    }
    if (host) add('wrapped-though-room', e, lines.length, `on ${lines.length} lines, ${Math.round(full)} px long, ${Math.round(room)} px free in ${cause(host)}`);
  }
  // 6c: in one card: what is pushed to the end of its row must end where the other rows end
  const ends = new Map();
  // The real field of a switch is clear; what a person sees is its track: the drawn box of that size beside it.
  const trackOf = (e) => { for (let n = e, k = 0; n && k < 5; n = n.parentElement, k++) { const t = [n, ...n.querySelectorAll('*')].find((x) => box(x).width >= 24 && box(x).width <= 64 && box(x).height >= 12 && box(x).height <= 34 && boxed(x) && seen(x)); if (t) return t; } return null; };
  const switches = [...document.querySelectorAll('[role="switch"]')].filter((e) => counts(e) && trackOf(e));
  for (const e of [...all.filter((x) => !x.matches('[role="switch"]')), ...switches]) { if (rtl || e.closest('table, [role="grid"], [role="table"], button *, svg')) continue; const value = texts0(e) && /right|end/.test(cs(e).textAlign); if (!value && !(isCtl(e) && !e.parentElement?.closest('button, a[href]') && (boxed(e) || e.matches('[role="switch"]')))) continue; const p = plateOf(e); if (p === document.body || p === main) continue; if (!ends.has(p)) ends.set(p, []); const v = e.matches('[role="switch"]') ? trackOf(e) : e; ends.get(p).push({ e, value, r: value ? ink(e) : box(v) }); }
  for (const [p, l] of ends) { const last = l.filter((x) => x.r && !l.some((y) => y !== x && y.r && y.r.left > x.r.right - 1 && Math.min(y.r.bottom, x.r.bottom) - Math.max(y.r.top, x.r.top) > 2) && x.r.left + x.r.width / 2 > box(p).left + box(p).width / 2); if (last.length < 3) continue; const n = {}; for (const x of last) { const k = Math.round(x.r.right); n[k] = (n[k] ?? 0) + 1; } const [R, c] = Object.entries(n).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]; if (c < 2) continue; for (const x of last) { const d = Number(R) - x.r.right; if (all.some((t) => p.contains(t) && !t.contains(x.e) && texts0(t) && ink(t) && ink(t).left >= x.r.right - 1 && Math.min(ink(t).bottom, x.r.bottom) - Math.max(ink(t).top, x.r.top) > 2)) continue; /* its word stands behind it */ if (d > 9 && d < 120 && (x.value || x.e.matches('[role="switch"]'))) add('end-off-edge', x.e, d, `ends ${round(d)} px before the edge the other rows of its card end on (${R}, ${c} of them)`, x.r); } }
  // 7: edges per column. Lines of text only against lines of text, boxes only against boxes, inside one region and near each other.
  const texts = all.filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && !e.closest('button, [role="tab"], svg, pre, code') && box(e).width > 6);
  const near = (list, get, side, kind, most) => {
    const by = new Map();
    for (const e of list) { const r = get(e); if (!r) continue; const reg = regionOf(e); const x = Math.round(r[side] * 2) / 2; if (!by.has(reg)) by.set(reg, new Map()); const m = by.get(reg); if (!m.has(x)) m.set(x, []); m.get(x).push([e, r]); }
    for (const [, m] of by) {
      const xs = [...m.keys()].sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i++) {
        for (let k = i + 1; k < xs.length && xs[k] - xs[i] <= most; k++) {
          const d = xs[k] - xs[i]; if (d < 1) continue;
          const A = m.get(xs[i]), B = m.get(xs[k]); const [few, many] = A.length <= B.length ? [A, B] : [B, A];
          if (many.length < 2) continue;
          // the odd one must have a neighbour of the other edge above or below it, within 120 px and starting in the same column
          const pair = few.map(([e, r]) => [e, r, many.find(([, q]) => (q.top >= r.bottom - 1 ? q.top - r.bottom : r.top - q.bottom) >= -1 && (q.top >= r.bottom - 1 ? q.top - r.bottom : r.top - q.bottom) < 120)]).find((x) => x[2]);
          // a box inside a box that has the other edge itself: its inset, not a missed line
          const inset = pair && get === box && (() => { for (let n = pair[0].parentElement; n && n !== document.body; n = n.parentElement) if (boxed(n) && Math.abs(box(n)[side] - xs[A === few ? k : i]) <= 1.6) return true; return false; })();
          if (pair && !inset) add(kind, pair[0], d, `${side} edge ${xs[A === few ? i : k]} beside ${xs[A === few ? k : i]} (${many.length} on that one, e.g. ${cause(pair[2][0])}: ${say(pair[2][0]).slice(0, 24)})`, pair[1]);
        }
      }
    }
  };
  const start = rtl ? 'right' : 'left', end = rtl ? 'left' : 'right';
  near(texts.filter((e) => /start|left|right|normal/.test(cs(e).textAlign)), (e) => { const i = ink(e); return i && i.width > 4 ? i : null; }, start, 'near-left', 7);
  const plates = all.filter((e) => boxed(e) && box(e).width > 40 && box(e).height > 16 && !e.closest('button *'));
  near(plates, box, start, 'near-left', 7);
  near(plates, box, end, 'near-right', 9);
  // 8: rows of a list: the same thing in every row on one line, nothing floating between, quiet states
  const lists = new Map();
  for (const e of all) { const p = e.parentElement; const o = own(e) || e.getAttribute('role') || ''; if (!p || !o) continue; const k = o; if (!lists.has(p)) lists.set(p, new Map()); const m = lists.get(p); if (!m.has(k)) m.set(k, []); m.get(k).push(e); }
  const rowFacts = [];
  // what a row begins with: its name, so that a later run can tell whether it looks at the same samples
  const nameOfRow = (r) => { const e = [r, ...r.querySelectorAll('*')].find((q) => texts0(q) && q.closest('svg') === null && ink(q)); return e ? say(e).slice(0, 40) : ''; };
  for (const [p, m] of lists) for (const [k, rows] of m) {
    if (rows.length < 3) continue;
    const r0 = box(rows[0]); if (r0.width < 160 || r0.height < 20 || r0.height > 160) continue;
    if (!rows.every((r, i) => !i || box(r).top >= box(rows[i - 1]).bottom - 2)) continue; // stacked, not side by side
    const hs = rows.map((r) => Math.round(box(r).height));
    const aligned = new Set(); rowFacts.push({ cause: cause(rows[0]), n: rows.length, heights: [...new Set(hs)], width: Math.round(r0.width), region: regionName(regionOf(p)), names: rows.slice(0, 12).map(nameOfRow) });
    // leaves of a row by their class path
    const parts = new Map();
    for (const [i, r] of rows.entries()) for (const e of r.querySelectorAll('*')) { if (!own(e) || !ink(e) || !seen(e) || [...e.querySelectorAll('*')].some((q) => own(q) && ink(q))) continue; const cell = [...r.querySelectorAll('td, th, [role="cell"], [role="gridcell"]')].findIndex((q) => q.contains(e)); let up = e.parentElement; while (up && up !== r && (!own(up) || /kit-icons|Display/.test(own(up)))) up = up.parentElement; const slot = e.closest('[data-slot]'); const id = slot && r.contains(slot) ? `slot ${slot.dataset.slot}|${own(e)}` : `${up ? own(up) : ''}|${own(e)}|${cell}`; if (!parts.has(id)) parts.set(id, new Map()); if (!parts.get(id).has(i)) parts.get(id).set(i, e); }
    for (const [, by] of parts) {
      if (by.size < 3) continue; const es = [...by.values()]; const L = es.map((e) => ink(e).left), Rr = es.map((e) => ink(e).right), C = es.map((e) => ink(e).left + ink(e).width / 2);
      const sp = (v) => Math.max(...v) - Math.min(...v); if (es.length >= 3 && Math.min(sp(L), sp(Rr)) <= 1.5) for (const e of es) aligned.add(e);
      // what simply follows the text before it (a count after a name) is no column
      const idx = [...by.keys()]; const lead = es.map((e, q) => { const r = rows[idx[q]]; const i = ink(e); const v = [...r.querySelectorAll('*')].filter((o) => o !== e && !o.contains(e) && !e.contains(o) && own(o) && ink(o) && Math.min(ink(o).bottom, i.bottom) - Math.max(ink(o).top, i.top) > 2 && ink(o).right <= i.left + 1).map((o) => i.left - ink(o).right); return v.length ? Math.min(...v) : -1; });
      if (lead.every((x) => x >= 0) && sp(lead) <= 3) continue;
      if (Math.min(sp(L), sp(Rr), sp(C)) > 3) add('in-no-column', es[0], Math.min(sp(L), sp(Rr)), `in ${es.length} rows neither its left (${round(sp(L))} px apart), right (${round(sp(Rr))}) nor middle is on one line`, ink(es[0]));
    }
    for (const r of rows.slice(0, 3)) {
      const b = box(r); if (r.querySelectorAll('td, [role="cell"], [role="gridcell"]').length > 3) continue;
      // a control counts with its own box, not with the word in it; a real column of a wide list does not float
      const leaves = [...new Set([...r.querySelectorAll('*')].filter((e) => own(e) && ink(e) && seen(e) && ![...e.querySelectorAll('*')].some((q) => own(q) && ink(q))).map((e) => { const k = e.closest('button, a[href], [role="tab"], [role="radio"], input'); return k && k !== r && r.contains(k) && boxed(k) ? k : e; }))];
      const edges = (e) => (boxed(e) ? box(e) : ink(e));
      for (const e of leaves) {
        const i = edges(e); if (b.width > 460 && aligned.has(e)) continue; const same = leaves.filter((o) => o !== e && !o.contains(e) && !e.contains(o) && Math.min(edges(o).bottom, i.bottom) - Math.max(edges(o).top, i.top) > 2);
        const before = same.filter((o) => edges(o).right <= i.left + 1).map((o) => i.left - edges(o).right), after = same.filter((o) => edges(o).left >= i.right - 1).map((o) => edges(o).left - i.right);
        const l = before.length ? Math.min(...before) : Infinity, q = after.length ? Math.min(...after) : b.right - i.right;
        if (l > 32 && l !== Infinity && q > 32 && b.width < 700) { add('floats', e, Math.min(l, q), `${round(l)} px from what stands before it, ${round(q)} px to what comes after it`, i); }
      }
    }
    const st = rows.map((r) => [...r.querySelectorAll('[data-slot="state"], [class*="tatus" i], [class*="state" i], [class*="pill" i]')].find((e) => seen(e) && say(e))).filter(Boolean).map(say);
    if (st.length >= 4) { const n = {}; for (const s of st) n[s] = (n[s] ?? 0) + 1; const [w, c] = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; if (c >= 4 && c / st.length >= 0.6) add('state-says-nothing', rows[0], c, `"${w}" ${c} times in ${st.length} rows`); }
  }
  // The ends of a list against the bar above it: the last sign of the rows and the last sign of the bar, the first of both
  for (const [p, m] of lists) for (const [, rows] of m) {
    if (rows.length < 3) continue; const r0 = box(rows[0]); if (r0.width < 200 || r0.height < 20 || r0.height > 160 || !rows.every((r, i) => !i || box(r).top >= box(rows[i - 1]).bottom - 2)) continue;
    let host = p; let bar = null; for (let k = 0; k < 8 && host && host !== document.body; k++) { bar = [...host.querySelectorAll('[data-part="list-bar"], [class*="toolbar" i], [role="toolbar"], [role="search"]')].find((b) => seen(b) && !rows.some((r) => r.contains(b)) && box(b).bottom <= r0.top + 2 && box(b).width > r0.width * 0.6); if (bar) break; host = host.parentElement; }
    if (!bar) continue;
    const edge = (els, side) => { const n = {}; for (const e of els) { const i = ink(e); if (!i) continue; const marks = [...e.querySelectorAll('*')].filter((q) => box(q).width >= 12 && box(q).width < 200 && boxed(q) && seen(q)).map(box); const x = Math.round(side === 'l' ? Math.min(i.left, ...marks.map((q) => q.left)) : Math.max(i.right, ...marks.map((q) => q.right))); n[x] = (n[x] ?? 0) + 1; } const v = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; return v ? Number(v[0]) : null; };
    const plain = (e) => { const c = [...e.querySelectorAll('input, button, a[href], [role="combobox"]')].filter(seen).map((x) => (boxed(shell(x)) ? box(shell(x)) : ink(x) ?? box(x))); return c.length ? { l: Math.min(...c.map((x) => x.left)), r: Math.max(...c.map((x) => x.right)) } : null; };
    const b = plain(bar); if (!b) continue; const L2 = edge(rows, 'l'), R2 = edge(rows, 'r');
    const dl = Math.abs(b.l - L2), dr = Math.abs(b.r - R2);
    if (dl > 1.5 && dl < 40) add('list-start-off-bar', rows[0], dl, `rows start at ${L2}, the bar above at ${round(b.l)} (${cause(bar)})`);
    if (dr > 1.5 && dr < 40) add('list-end-off-bar', rows[0], dr, `rows end at ${R2}, the bar above at ${round(b.r)} (${cause(bar)})`);
  }
  // 9: a rounded end in the middle of a pane; a pane that is mostly empty; one group only
  const panes = [...new Set(all.filter((e) => scrolls(e) || e === top || e === main))];
  const paneFacts = [];
  const cutIn = (n) => faults.filter((f) => /^cut/.test(f.kind) && f.at[0] >= box(n).left - 1 && f.at[0] < box(n).right).length;
  for (const p of panes) {
    const b = box(p); const L = Math.max(0, b.left), Rr = Math.min(vw, b.right), T = Math.max(0, b.top), B = Math.min(vh, b.bottom);
    const drawn = all.filter((e) => p.contains(e) && e !== p && (texts.includes(e) || e.matches('svg, img, input, textarea, canvas, video, iframe'))).map(ink).filter(Boolean).filter((i) => i.bottom > T && i.top < B);
    if (!drawn.length) continue;
    const last = Math.min(B, Math.max(...drawn.map((i) => i.bottom))), first = Math.max(T, Math.min(...drawn.map((i) => i.top)));
    const wide = Math.max(...drawn.map((i) => i.right)) - Math.min(...drawn.map((i) => i.left));
    let area = 0; for (const i of drawn) area += (Math.min(i.right, Rr) - Math.max(i.left, L)) * (Math.min(i.bottom, B) - Math.max(i.top, T));
    const f = { cause: cause(p), region: regionName(p), box: [L, T, Rr - L, B - T].map(Math.round), emptyBelow: round((B - last) / (B - T) * 100), firstAt: Math.round(first - T), usedWidth: round(wide / (Rr - L) * 100), ink: Math.min(100, round(area / ((Rr - L) * (B - T)) * 100)), cut: cutIn(p) };
    paneFacts.push(f);
    if (f.emptyBelow > 50 && B - T > 400) add('panel-empty', p, f.emptyBelow, `${f.emptyBelow} % of its height is empty below the last line`, { left: L, top: last, width: Rr - L, height: B - last });
  }
  for (const e of all) {
    const c = cs(e), b = box(e); if (b.width < 200 || b.height < 24 || e.childElementCount < 1 || (b.height < 60 && !e.closest('tr, li, [role="row"], [role="listitem"]'))) continue;
    const rad = parseFloat(c.borderBottomLeftRadius) || 0; const line = parseFloat(c.borderBottomWidth) > 0 && sees(c.borderBottomColor); if (rad < 4 || (!boxed(e) && !line)) continue;
    const reg = regionOf(e.parentElement ?? e); const q = box(reg); const B = Math.min(vh, q.bottom);
    if (reg !== document.body && b.width > q.width * 0.985 && B - b.bottom > 120 && e.querySelectorAll('*').length > (line && !boxed(e) ? 4 : 12)) { const under = all.some((o) => !e.contains(o) && !o.contains(e) && reg.contains(o) && box(o).top >= b.bottom - 1 && ink(o)); if (!under) add('round-end-midway', e, B - b.bottom, `rounded end ${Math.round(B - b.bottom)} px above the end of its pane`); }
  }
  const groupSay = (e) => e.dataset.part === 'group-head' && e.querySelector('[data-slot="line"], [data-slot="state"], [data-slot="need"], [data-slot="menu"]'); // more than a name and a count: it may stand alone
  for (const e of all) if ((e.dataset?.part === 'group-head' || /\.(groupRow|groupHead(er|ing)?|groupTitle)$/i.test(own(e))) && !groupSay(e) && !e.parentElement?.closest('nav')) { const host = e.closest('table, ul, [role="list"], [role="grid"], [role="listbox"]') ?? e.parentElement?.parentElement; if (!host) continue; const n = [...host.querySelectorAll('*')].filter((o) => own(o) === own(e)).length; if (n === 1 && (e.dataset?.part === 'group-head' || /group/i.test(own(e))) && box(e).height < 60) add('one-group-only', e, 1, 'the only group head of its list'); }

  // Facts for the comparison between pages: same thing, same place, same size
  const facts = {}; const first = (l) => l.find((e) => seen(e) && counts(e));
  const pos = (e, host) => { const b = box(e), i = ink(e) ?? b, h = box(host ?? main ?? document.body); const c = cs(e); return { left: round(i.left - h.left), right: round(h.right - i.right), top: round(i.top - h.top), height: round(b.height), font: `${c.fontWeight} ${c.fontSize}`, cause: cause(e) }; };
  if (main && !top) {
    const h1 = first([...main.querySelectorAll('h1')]); if (h1) facts.title = pos(h1);
    const s = first([...main.querySelectorAll('input[type="search"], [role="searchbox"], input[type="text"]')]); if (s) { const p = shell(s); const b = box(p), h = box(main); facts.search = { left: round(b.left - h.left), top: round(b.top - h.top), width: round(b.width), height: round(b.height), cause: cause(p) }; }
    const tb = first([...main.querySelectorAll('[role="tablist"]')]); if (tb) facts.tabs = pos(tb);
    const start2 = plates.filter((e) => main.contains(e) && box(e).width > 300); if (start2.length) { const b = box(start2[0]), h = box(main); facts.firstPlate = { left: round(b.left - h.left), right: round(h.right - b.right), top: round(b.top - h.top), cause: cause(start2[0]) }; }
  }
  if (top) {
    const b = box(top); const h = first([...top.querySelectorAll('h1, h2, h3')]); const foot = [...top.querySelectorAll('footer, [class*="footer" i]')].filter(seen).pop(); const close = first([...top.querySelectorAll('button')].filter((x) => /close|schließen|إغلاق/i.test(say(x))));
    facts.panel = { cause: cause(top), left: round(b.left), width: round(b.width), height: round(b.height), title: h ? pos(h, top) : null, close: close ? { right: round(b.right - (ink(close) ?? box(close)).right), top: round((ink(close) ?? box(close)).top - b.top), size: round(box(close).height) } : null, foot: foot ? { height: round(box(foot).height), left: round((ink(foot) ?? box(foot)).left - b.left), right: round(b.right - (ink(foot) ?? box(foot)).right), cause: cause(foot) } : null };
    const body = texts.filter((e) => (!h || (box(e).top > box(h).bottom)) && (!foot || !foot.contains(e))).map((e) => round((rtl ? b.right - ink(e)?.right : ink(e)?.left - b.left))).filter((x) => x >= 0); const n = {}; for (const x of body) n[x] = (n[x] ?? 0) + 1; facts.panel.bodyLefts = Object.entries(n).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([x, c]) => `${x}×${c}`);
  }
  const inMain = (e) => (top ? true : main?.contains(e));
  const lum = (s) => { const m = (s.match(/[\d.]+/g) ?? []).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(m[0] ?? 0) + 0.7152 * f(m[1] ?? 0) + 0.0722 * f(m[2] ?? 0); };
  const ground = (e) => { for (let n = e; n; n = n.parentElement) if (sees(cs(n).backgroundColor)) return cs(n).backgroundColor; return 'rgb(255,255,255)'; };
  const lined = all.filter((e) => inMain(e) && parseFloat(cs(e).borderTopWidth) > 0 && parseFloat(cs(e).borderLeftWidth) > 0 && parseFloat(cs(e).borderBottomWidth) > 0 && sees(cs(e).borderTopColor) && box(e).width > 14 && box(e).height > 14);
  const strong = lined.filter((e) => { const a = lum(cs(e).borderTopColor), b = lum(ground(e.parentElement)); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) > 2.6; });
  const inRow = (e) => rowFacts.length && e.closest('li, tr, [role="row"], [role="listitem"], [role="option"]');
  const words = texts.filter((e) => inMain(e) && !inRow(e)).map((e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ')).join(' ').split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
  const btnWords = ctls.filter((e) => inMain(e) && !inRow(e)).map((e) => e.innerText ?? '').join(' ').split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
  const depth = (e) => { let d = 0; for (let n = e; n && n !== main && n !== top; n = n.parentElement) if (lined.includes(n)) d++; return d; };
  facts.firstSight = { off: ctls.filter((e) => inMain(e) && !inRow(e) && (e.disabled || e.getAttribute('aria-disabled') === 'true')).length, press: ctls.filter((e) => inMain(e) && !inRow(e)).length, pressInRows: ctls.filter((e) => inMain(e) && inRow(e)).length, words: words + btnWords, outlined: lined.length, darkOutlined: strong.length, boxInBox: lined.length ? Math.max(...lined.map(depth)) : 0, controlHeights: [...new Set(pieces.filter(inMain).map((e) => Math.round(box(e).height)))].sort((a, b) => a - b), fontSizes: [...new Set(texts.filter(inMain).map((e) => cs(e).fontSize))].sort((a, b) => parseFloat(a) - parseFloat(b)) };
  facts.rows = rowFacts.slice(0, 8); facts.panes = paneFacts;
  // One line per kind, part and place is enough on one picture; the count stays. What page-look.cjs passes over (the menu, a
  // frame's own line of 1 px, a margin that pushes to the end) keeps a line of its own, so it never takes a real fault with it.
  const passed = (f) => (f.kind === 'gap-off-scale' ? `${f.px}|${Number(/margin ([\d.]+)\)/.exec(f.note)?.[1] ?? 0) > 40}` : f.px <= 1.5);
  const key = (f) => `${f.kind}|${f.cause}|${f.region}|${passed(f)}`; const kept = new Map();
  for (const f of faults) { const k = key(f); if (kept.has(k)) kept.get(k).n++; else kept.set(k, { ...f, n: 1 }); }
  const PRESS = 'button, a[href], input, textarea, select, summary, [contenteditable="true"], [role="button"], [role="link"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="tab"], [role="option"], [role="switch"], [role="radio"], [role="checkbox"], [role="combobox"], [role="slider"], [role="separator"][tabindex]';
  const shown = (e) => { const r = box(e), c = cs(e); return r.width > 1 && r.height > 1 && c.visibility !== 'hidden'; };
  const byId = (e, a) => (e.getAttribute(a) ?? '').split(' ').filter(Boolean).map((i) => document.getElementById(i)?.textContent ?? '').join(' ').trim();
  const nameOf = (e) => (byId(e, 'aria-labelledby') || e.getAttribute('aria-label') || e.labels?.[0]?.textContent || e.innerText || e.getAttribute('placeholder') || e.title || '').replace(/\s+/g, ' ').trim().slice(0, 90);
  const unseen = (e) => { for (let n = e; n && n !== document.body; n = n.parentElement) if (Number(cs(n).opacity) < 0.05) return true; return false; };
  const press = [...document.querySelectorAll(PRESS)].filter(shown).map((e) => {
    const r = box(e), d = e.closest('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]');
    return { n: nameOf(e), k: e.getAttribute('role') ?? e.localName, in: d ? d.getAttribute('role') : e.closest('#hub-main') ? 'main' : 'frame', x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), ...(e.disabled || e.getAttribute('aria-disabled') === 'true' ? { off: 1 } : {}), ...(unseen(e) ? { hid: 1 } : {}) };
  });
  const emptyPlaces = [...document.querySelectorAll('[data-empty-place], [data-empty-sm], [data-empty-compact], [data-part="empty"]')].filter(seen).map((e) => ({ place: e.getAttribute('data-empty-place') ?? '', kind: e.hasAttribute('data-empty-sm') ? 'sm' : e.hasAttribute('data-empty-compact') ? 'compact' : '', text: say(e), at: at(box(e)) }));
  return { size: [vw, vh], over: !!top, faults: [...kept.values()], facts, press, empty: emptyPlaces };
})()
