// Playwright helper for room in a line (pages and the kit): a text may not break into more lines, or be cut, while its
// neighbour in the same line keeps more free room than the text needs.
import type { Page } from '@playwright/test';

/** One text that breaks or is cut although the room it needs stands free beside it. All sizes in CSS pixels. */
export interface CrampedText {
  /** The text itself, at most 60 characters. */
  text: string;
  /** How many lines it takes now. A cut text takes one. */
  lines: number;
  /** What it lacks to stand whole on one line. */
  need: number;
  /** What stands free beside it in the same line. */
  free: number;
  /** Which line it is in: the tag and class of the box that holds both. */
  line: string;
}

/** One number that stands on another line than its unit. */
export type PartedUnit = string;

/**
 * Finds every cramped text under a box of the page. It runs inside the page, so it uses nothing from outside itself.
 *
 * A text is read at its nearest box that is not inline. From there the walk goes up through each box that lays its
 * children side by side (flex or grid) and asks what the neighbours leave free. It ends at a frame of its own (a card, a
 * button, a panel): two cards side by side share a size, not a line. In a grid of several rows a neighbour can only give
 * what its whole column leaves free. The walk ends at a table's cell too: the kit measures those columns itself.
 */
export function crampedTexts(rootSelector: string): CrampedText[] {
  const root = document.querySelector<HTMLElement>(rootSelector);
  if (!root) throw new Error(`no ${rootSelector} on this page`);
  const num = (v: string): number => Number.parseFloat(v) || 0;
  const seen = (e: Element): boolean => {
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    return r.width > 1 && r.height > 1 && cs.visibility === 'visible' && cs.opacity !== '0';
  };
  const clear = (colour: string): boolean => colour === 'transparent' || /,\s*0\)$/.test(colour);
  /** A box with an edge or a ground of its own, all round. */
  const framed = (e: Element): boolean => {
    const cs = getComputedStyle(e);
    const sides = [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth];
    return sides.every((w) => num(w) > 0) || !clear(cs.backgroundColor) || cs.backgroundImage !== 'none' || cs.boxShadow !== 'none' || e.hasAttribute('data-card-cut');
  };
  const inner = (e: Element): { left: number; right: number; width: number } => {
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    const left = r.left + num(cs.borderLeftWidth) + num(cs.paddingLeft);
    const right = r.right - num(cs.borderRightWidth) - num(cs.paddingRight);
    return { left, right, width: right - left };
  };
  const textRects = (e: Element): DOMRect[] => {
    const out: DOMRect[] = [];
    const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.textContent?.trim() || !n.parentElement || !seen(n.parentElement)) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      out.push(...[...range.getClientRects()].filter((r) => r.width > 0.5));
    }
    return out;
  };
  // Parts that fill the room they get (a field, a bar, a picture, a framed box) use all of it, and a control counts with
  // its whole box: the room round its icon is the place a finger presses.
  const FILLS = 'canvas, video, input, textarea, select, meter, progress, hr, [role=meter], [role=progressbar], [role=slider]';
  const CONTROL = 'svg, img, button, label, [role=button], [role=checkbox], [role=switch]';
  /** What a box could give: its width less what its content asks for on one line. The browser says it: the box is
   *  sized to its content for a moment and put back before anything is drawn. */
  const spare = (e: Element): number => {
    if (!(e instanceof HTMLElement) || framed(e) || e.matches(`${FILLS}, ${CONTROL}`)) return 0;
    const now = inner(e).width;
    // A box that answers width questions (container-type, contain) hides what its content needs: it counts as full.
    const mute = (c: Element): boolean => { const cs = getComputedStyle(c); return /size/.test(cs.containerType) || /size|strict/.test(cs.contain); };
    if (mute(e) || [...e.querySelectorAll('*')].some((c) => !c.closest('svg') && c.getBoundingClientRect().width > now / 2 && (c.matches(FILLS) || framed(c) || mute(c)) && seen(c))) return 0;
    const style = e.getAttribute('style');
    for (const [name, value] of [['inline-size', 'max-content'], ['min-inline-size', '0'], ['max-inline-size', 'none'], ['flex', 'none'], ['justify-self', 'start'], ['transition', 'none']] as const) e.style.setProperty(name, value, 'important');
    const asked = inner(e).width;
    if (style === null) e.removeAttribute('style');
    else e.setAttribute('style', style);
    return Math.max(0, now - asked);
  };
  const nameOf = (e: Element): string => {
    const classes = [...e.classList].map((c) => c.replace(/^_+|_[\w-]{4,8}(_\d+)?$/g, '')).slice(0, 2);
    return [e.tagName.toLowerCase(), ...classes].join('.');
  };
  const sideBySide = (e: Element): boolean => {
    const cs = getComputedStyle(e);
    return cs.display.endsWith('grid') || (cs.display.endsWith('flex') && cs.flexDirection.startsWith('row'));
  };

  const blocks = new Set<HTMLElement>();
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.textContent?.trim()) continue;
    let e = n.parentElement;
    while (e && e !== root && ['inline', 'contents'].includes(getComputedStyle(e).display)) e = e.parentElement;
    if (e && e !== root && seen(e) && !e.closest('svg, pre, code, textarea, [aria-hidden=true]')) blocks.add(e);
  }

  const out: CrampedText[] = [];
  for (const block of blocks) {
    const cs = getComputedStyle(block);
    if (cs.whiteSpace.startsWith('pre') || block.querySelector('br') || cs.writingMode !== 'horizontal-tb') continue;
    const rows: { top: number; bottom: number; left: number; right: number }[] = [];
    for (const r of textRects(block).sort((a, b) => a.top - b.top)) {
      const row = rows.find((x) => Math.min(x.bottom, r.bottom) - Math.max(x.top, r.top) > Math.min(x.bottom - x.top, r.height) / 2);
      if (row) Object.assign(row, { left: Math.min(row.left, r.left), right: Math.max(row.right, r.right) });
      else rows.push({ top: r.top, bottom: r.bottom, left: r.left, right: r.right });
    }
    if (!rows.length) continue;
    const cut = cs.overflowX !== 'visible' && block.scrollWidth > block.clientWidth + 1;
    if (rows.length < 2 && !cut) continue;
    const need = rows.length > 1
      ? Math.ceil(rows.reduce((sum, r) => sum + (r.right - r.left), 0) + (rows.length - 1) * num(cs.fontSize) * 0.28 - Math.max(inner(block).width, ...rows.map((r) => r.right - r.left)))
      : block.scrollWidth - block.clientWidth;
    if (need < 1) continue;
    for (let item: Element = block, line = block.parentElement; line && line !== root; item = line, line = line.parentElement) {
      if (framed(item) || item.matches('td, th, [role=gridcell], [role=cell], [role=rowheader], [role=columnheader]')) break;
      if (!sideBySide(line)) continue;
      const at = item.getBoundingClientRect();
      const peers = [...line.children].filter((e) => e !== item && seen(e) && !['absolute', 'fixed'].includes(getComputedStyle(e).position));
      const beside = peers.filter((e) => {
        const r = e.getBoundingClientRect();
        return Math.min(r.bottom, at.bottom) - Math.max(r.top, at.top) > Math.min(r.height, at.height) / 2 && (r.left >= at.right - 1 || r.right <= at.left + 1);
      });
      const grid = getComputedStyle(line).display.endsWith('grid');
      // Rows on one shared set of columns (subgrid) are one grid: every row's cells stand in the same columns.
      const shared = (e: Element): boolean => getComputedStyle(e).gridTemplateColumns.startsWith('subgrid');
      let table: Element = line;
      while (shared(table) && table.parentElement) table = table.parentElement;
      const cells = table === line ? peers : [...table.querySelectorAll('*')].filter((e) => e !== item && e.parentElement !== null && shared(e.parentElement) && !shared(e) && seen(e));
      const room = (e: Element): number => {
        if (!grid) return spare(e);
        // Every cell that stands in the neighbour's columns has a say, but not one that spans the text's column as well.
        const over = (x: Element, y: DOMRect): boolean => { const r = x.getBoundingClientRect(); return Math.min(r.right, y.right) - Math.max(r.left, y.left) > 2; };
        const column = cells.filter((x) => over(x, e.getBoundingClientRect()) && !over(x, at));
        return Math.min(...column.map(spare));
      };
      // What no item of the line takes at all counts too: a width set on the text alone leaves it.
      const box = inner(line);
      const row = [item, ...beside].map((e) => e.getBoundingClientRect());
      const gaps = num(getComputedStyle(line).columnGap) * beside.length;
      // A separator drawn by the style sheet takes room too.
      const drawn = ['::before', '::after'].reduce((sum, part) => { const p = getComputedStyle(line, part); return sum + (p.content === 'none' || p.content === 'normal' || p.position === 'absolute' ? 0 : num(p.width) + num(p.marginLeft) + num(p.marginRight) + num(p.paddingLeft) + num(p.paddingRight)); }, 0);
      const unclaimed = grid ? 0 : Math.max(0, box.width - row.reduce((sum, r) => sum + r.width, 0) - gaps - drawn);
      const free = Math.floor(Math.max(unclaimed, ...beside.map(room)));
      if (beside.length + (unclaimed > 0 ? 1 : 0) > 0 && free > need) {
        out.push({ text: (block.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60), lines: rows.length, need, free, line: nameOf(line) });
        break;
      }
    }
  }
  return out;
}

/** Finds every number under a box of the page whose unit stands on the next line. It runs inside the page. */
export function partedUnits(rootSelector: string): PartedUnit[] {
  const root = document.querySelector<HTMLElement>(rootSelector);
  if (!root) throw new Error(`no ${rootSelector} on this page`);
  const out: string[] = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    for (const m of (n.textContent ?? '').matchAll(/\d[\s\u00a0](?:[KMGTP]i?B|B|vCPU)(?![\p{L}])/gu)) {
      const range = document.createRange();
      range.setStart(n, m.index);
      range.setEnd(n, m.index + m[0].length);
      const tops = [...range.getClientRects()].filter((r) => r.width > 0.5).map((r) => Math.round(r.top));
      if (new Set(tops).size > 1) out.push((n.textContent ?? '').trim().slice(0, 60));
    }
  }
  return out;
}

/** Every cramped text and every number parted from its unit under a box of the page. */
export async function roomProblems(page: Page, rootSelector: string): Promise<{ cramped: CrampedText[]; parted: PartedUnit[] }> {
  return { cramped: await page.evaluate(crampedTexts, rootSelector), parted: await page.evaluate(partedUnits, rootSelector) };
}
