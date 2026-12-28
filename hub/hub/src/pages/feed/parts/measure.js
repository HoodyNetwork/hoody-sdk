// Looks a sheet of paper over: a page 794 x 1123 that a model wrote. It runs in a frame of its own (parts/DraftFrame.tsx), is the only
// script there, and says once what it found, as numbers and text. It is served as it stands here, so it has no import and no export.
//
//   isBare   the styles written in the page count for nothing here, because the page around the frame allows none
//   faults   what is wrong with the sheet, one sentence each; null: not measured
//   gap      how far down the middle of the one <mark>?</mark> is, from 0 to 1; null: there is none, or not measured
//   wide     with high: how large a page is that is no sheet (data-wide); only then are they there
//   sizes    for each of the words asked about (data-words), how large they stand in that gap, 1 as large as its question mark
(() => {
  const W = 794, H = 1123, SLACK = 2;
  /** A frame can load before anything in it is laid out. After so long it was not measured. */
  const WAITS_MS = 2000;
  /** Words in the gap are at least so large, against the words beside them. */
  const LEAST = 0.6;
  /** So many letters fit where the one sign stood. */
  const FITS = 4.2;
  const STEP = 0.05;
  const asked = document.currentScript.dataset.words;
  /** A page that is no sheet: laid out so wide, and only its size is asked. */
  const pageWide = Number(document.currentScript.dataset.wide ?? 0);

  /** Every text of the sheet, with the boxes its letters really fill: the line box is taller than they are. */
  const textsOf = () => {
    const texts = [];
    const ink = document.createElement('canvas').getContext('2d');
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const n = walk.currentNode, el = n.parentElement;
      const words = n.textContent.replace(/\s+/g, ' ').trim();
      if (!words || el.closest('style,script,title')) continue;
      const g = document.createRange();
      g.selectNodeContents(n);
      const s = getComputedStyle(el);
      ink.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      const m = ink.measureText(s.textTransform === 'uppercase' ? words.toUpperCase() : words);
      const rects = [...g.getClientRects()].filter((x) => x.width > 1).map((x) => {
        // `zoom` makes a line smaller, and its style does not say so.
        const high = x.height / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent), base = x.top + m.fontBoundingBoxAscent * high, scale = Math.abs(high - 1) > 0.05 ? high : 1;
        return { left: x.left, right: x.right, top: base - m.actualBoundingBoxAscent * scale, bottom: base + m.actualBoundingBoxDescent * scale };
      });
      if (rects.length) texts.push({ words: words.slice(0, 60), el, rects });
    }
    return texts;
  };

  const over = (box, x, name, words) => {
    const d = { right: x.right - box.right, bottom: x.bottom - box.bottom, left: box.left - x.left, top: box.top - x.top };
    const [side, by] = Object.entries(d).sort((a, z) => z[1] - a[1])[0];
    return by > SLACK ? `"${words}" runs ${Math.round(by)} px over the ${side} edge of ${name}.` : '';
  };
  const meet = (a, z) => Math.min(a.right, z.right) - Math.max(a.left, z.left) > 3 && Math.min(a.bottom, z.bottom) - Math.max(a.top, z.top) > 3;

  /** Words that run over an edge, and words that lie on each other. The gap's own box is as low as its line: the foot of a "y" stands out
   *  of it at every size, so there only the sides count. */
  const crowded = (texts, gap) => {
    const out = [];
    for (const t of texts) {
      const all = t.rects.reduce((a, x) => ({ left: Math.min(a.left, x.left), right: Math.max(a.right, x.right), top: Math.min(a.top, x.top), bottom: Math.max(a.bottom, x.bottom) }));
      let said = over({ left: 0, top: 0, right: W, bottom: H }, all, 'the sheet', t.words);
      for (let e = t.el; !said && e && e !== document.body; e = e.parentElement) {
        if (e.namespaceURI !== 'http://www.w3.org/1999/xhtml') continue;
        const s = getComputedStyle(e);
        const isBox = s.overflow !== 'visible' || (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.display !== 'inline') || s.backgroundImage !== 'none';
        const { left, right, top, bottom } = e.getBoundingClientRect();
        if (isBox) said = over(e === gap ? { left, right, top: -Infinity, bottom: Infinity } : { left, right, top, bottom }, all, 'its own coloured box', t.words);
      }
      if (said) out.push(said);
    }
    for (let i = 0; i < texts.length; i++) for (let k = i + 1; k < texts.length; k++) {
      if (texts[i].rects.some((a) => texts[k].rects.some((z) => meet(a, z)))) out.push(`"${texts[i].words}" and "${texts[k].words}" lie on each other.`);
    }
    return out;
  };

  const faultsOf = () => {
    const texts = textsOf(), out = crowded(texts);
    // A drawing on words: every point of the letters' lines is asked for the shapes that lie there.
    for (const t of texts) {
      if (t.el.closest('svg')) continue;
      let hit = false;
      for (const x of t.rects) for (let px = x.left + 2; px < x.right && !hit; px += 6) for (let py = x.top + 2; py < x.bottom && !hit; py += 4) {
        hit = document.elementsFromPoint(px, py).some((e) => e instanceof SVGGeometryElement && !e.closest('svg').contains(t.el) && getComputedStyle(e).pointerEvents !== 'none'
          && (e.getBoundingClientRect().width < 700 || e.getBoundingClientRect().height < 200) && e.tagName !== 'rect');
      }
      if (hit) out.push(`The drawing lies on the words "${t.words}".`);
    }
    const lowest = Math.max(0, ...texts.flatMap((t) => t.rects.map((x) => x.bottom)));
    if (lowest > H + SLACK) out.unshift(`Everything together is ${Math.round(lowest - H) + 30} px too high for the sheet.`);
    // Empty at the bottom: the last thing on the sheet ends far above its lower edge.
    const last = Math.max(0, ...[...document.body.querySelectorAll('*')].filter((e) => !e.closest('style,script')).map((e) => e.getBoundingClientRect().bottom).filter((y) => y <= H + SLACK));
    if (last < H - 160) out.push(`The lower ${Math.round(H - last)} px of the sheet are empty.`);
    return [...new Set(out)];
  };

  /** How large the words beside the gap are: those right before it, else those right after it. */
  const besideOf = (gap) => {
    const texts = textsOf().filter((t) => t.el !== gap);
    const isBefore = (t) => (gap.compareDocumentPosition(t.el) & Node.DOCUMENT_POSITION_PRECEDING) !== 0;
    for (let e = gap.parentElement; e; e = e.parentElement) {
      const near = texts.filter((t) => e.contains(t.el)), one = near.findLast(isBefore) ?? near[0];
      if (one) return parseFloat(getComputedStyle(one.el).fontSize);
    }
    return parseFloat(getComputedStyle(gap).fontSize);
  };
  const sizesOf = (gap, words) => {
    /** With the sign alone something may be crowded already: the words are not to blame for that. */
    const crowd = () => {
      const texts = textsOf(), box = gap.getBoundingClientRect();
      return crowded(texts, gap).length +texts.filter((t) => t.el !== gap && !t.el.contains(gap) && t.rects.some((x) => meet(x, box))).length;
    };
    const least = Math.min(1, (LEAST * besideOf(gap)) / parseFloat(getComputedStyle(gap).fontSize)), before = crowd();
    gap.style.whiteSpace = 'nowrap';
    return words.map((one) => {
      gap.textContent = one;
      let size = Math.max(least, Math.min(1, FITS / [...one].length));
      for (;;) {
        gap.style.zoom = String(size);
        if (size <= least || crowd() <= before) return size;
        size = Math.max(least, size - STEP);
      }
    });
  };

  /** Where the styles of the text count for nothing they are set from here, for this sheet and in this frame alone. */
  const dress = () => {
    document.adoptedStyleSheets = [...document.querySelectorAll('style')].map((x) => {
      const sheet = new CSSStyleSheet({ media: x.media });
      sheet.replaceSync(x.textContent);
      return sheet;
    });
    // Firefox empties a style attribute that may not count: its text stands in a second one too (parts/paper.ts toLookOver).
    for (const el of document.querySelectorAll('[data-own-style]')) el.style.cssText = el.getAttribute('data-own-style');
  };

  const sizeOfPage = () => {
    const root = document.documentElement;
    const high = root.scrollHeight > root.clientHeight ? root.scrollHeight : root.getBoundingClientRect().height;
    return { faults: null, gap: null, sizes: null, wide: Math.max(pageWide, root.scrollWidth), high };
  };

  const look = () => {
    if (pageWide) return sizeOfPage();
    if (asked === undefined) return { faults: faultsOf(), gap: null, sizes: null };
    const all = [...document.querySelectorAll('mark')].filter((x) => x.textContent.trim() === '?');
    if (all.length !== 1) return { faults: null, gap: null, sizes: null };
    const box = all[0].getBoundingClientRect(), gap = (box.top + box.bottom) / 2 / H;
    return { faults: null, gap, sizes: sizesOf(all[0], JSON.parse(asked)) };
  };

  addEventListener('load', () => {
    const from = performance.now(), box = document.createElement('i');
    box.id = 'our-box';
    document.documentElement.append(box);
    let isBare = false;
    const wait = () => {
      // Its style is written in the text, as those of the sheet are: when it does not count, theirs do not either.
      if (!isBare && getComputedStyle(box).position === 'static') {
        isBare = true;
        dress();
      }
      const { width, height } = box.getBoundingClientRect();
      const isLaidOut = width === (pageWide || W) && height === 7;
      if (!isLaidOut && performance.now() - from < WAITS_MS) {
        setTimeout(wait, 10);
        return;
      }
      box.remove();
      let found = { faults: null, gap: null, sizes: null };
      if (isLaidOut) {
        try {
          found = look();
        } catch {
          // Not measured, and that is never a fault.
        }
      }
      parent.postMessage({ isBare, ...found }, '*');
    };
    wait();
  });
})();
