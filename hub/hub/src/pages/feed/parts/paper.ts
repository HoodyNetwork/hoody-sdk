// A sheet: a page that is made for paper says so with `data-sheet` on its html element, and is as large as one, 794 x 1123. Here is
// how it lies in a frame, and what the page itself writes on it: the frame around its gap, the answer in it, and pale lines where
// nothing is written yet. Pure: a text goes in and a text comes out. No script of a sheet runs here, for a parsed document has none
// running, and none runs where it is shown (DraftFrame.tsx).
//
// How the table and the gap look stands in paper.json: it is the look of a document of its own, which knows no colour of the Hub.
import type { Box } from '../room';
import { oneLine } from '../words';
import look from './paper.json';

export const PAPER = { w: 794, h: 1123 } as const;
/** In a frame narrower than this one the gap could not be read. */
export const NARROW = 480;
/** An answer longer than this would be too small to read. */
const GAP_MOST = 14;
/** So many letters fit where the one sign stood. */
const GAP_FITS = 4.2;
/** How wide the pale lines are, in percent. */
const LINES = [88, 72, 80, 46] as const;
/** How much of the frame's width a sheet takes that has come closer. */
const CLOSER = 0.87;

const read = (html: string): Document => new DOMParser().parseFromString(html, 'text/html');
export const isSheet = (html: string): boolean => html.includes('data-sheet') && read(html).documentElement.hasAttribute('data-sheet');

/** The gap is the only place of the sheet that is marked with one question mark. */
function gapOf(sheet: Document): HTMLElement | null {
  const all = [...sheet.querySelectorAll<HTMLElement>('mark')].filter((x) => x.textContent.trim() === '?');
  return all.length === 1 ? all[0]! : null;
}
const styled = (el: Element, style: string): void => el.setAttribute('style', [el.getAttribute('style'), style].filter(Boolean).join(';'));

/** The answer as it stands in the gap: on one line. '': it does not fit there. */
export function wordsInGap(answer: string): string {
  const words = oneLine(answer);
  return [...words].length <= GAP_MOST ? words : '';
}

export interface Written {
  /** What stands in the gap; '' leaves its question mark. */
  answer?: string | undefined;
  /** It is still being written. */
  isGrowing?: boolean | undefined;
  /** Nothing on it moves. */
  isStill?: boolean | undefined;
  /** How large the answer stands in the gap, as that was measured; 1: as large as the question mark. */
  size?: number | undefined;
}
/** Read back as a text. A browser from before 2024 cannot do that: ''. */
function textOf(sheet: Document): string {
  const all = sheet.createElement('div');
  all.append(sheet.documentElement);
  return typeof all.getHTML === 'function' ? all.getHTML() : '';
}
/** The sheet with what the page writes on it. */
export function written(html: string, { answer = '', isGrowing = false, isStill = false, size }: Written): string {
  const sheet = read(html);
  const gap = gapOf(sheet);
  const words = wordsInGap(answer);
  if (gap && words !== '') {
    // As text: whatever somebody answers is never a part of the page.
    gap.textContent = words;
    styled(gap, `${look.filled};zoom:${size ?? Math.min(1, GAP_FITS / [...words].length)}`);
  } else if (gap) styled(gap, look.gap);
  if (isGrowing) {
    const lines = sheet.createElement('div');
    lines.setAttribute('aria-hidden', 'true');
    styled(lines, look.lines);
    LINES.forEach((width, i) => {
      const line = sheet.createElement('i');
      line.setAttribute('data-line', '');
      styled(line, `${look.line};width:${width}%;animation-delay:${i * -0.8}s`);
      lines.append(line);
    });
    sheet.body.append(lines);
    if (!isStill) sheet.head.append(Object.assign(sheet.createElement('style'), { textContent: look.moves }));
  }
  // Where it cannot be read back the sheet is shown as the Bot wrote it.
  return textOf(sheet) || html;
}
export const hasGap = (html: string): boolean => html.includes('<mark') && gapOf(read(html)) !== null;

/** The sheet for the frame that looks it over (DraftFrame.tsx MeasureFrame). A script runs there, ours, and with that right a page could
 *  also lead its own frame away: what does so is taken out. '': it cannot be read back here. */
export function toLookOver(html: string): string {
  const sheet = read(html);
  for (const el of sheet.querySelectorAll('meta[http-equiv], base, link, script, iframe, object, embed')) el.remove();
  // Once more for measure.js, which needs it where the attribute itself counts for nothing.
  for (const el of sheet.querySelectorAll('[style]')) el.setAttribute('data-own-style', el.getAttribute('style') ?? '');
  return textOf(sheet);
}

/** A name an attribute may have in a drawing. A page may hold others ("@click", ":class"), and they say nothing about its look. */
const ATTRIBUTE = /^[A-Za-z_][\w.-]*$/;

/** The page as a drawing. A picture runs nothing, loads nothing and has styles of its own, which reach nothing around it. */
function drawingOf(page: Document, { w, h }: Box): string {
  for (const el of page.querySelectorAll('meta, base, link, script, iframe, object, embed, template')) el.remove();
  const notes = page.createNodeIterator(page.documentElement, NodeFilter.SHOW_COMMENT);
  for (let note = notes.nextNode(); note; note = notes.nextNode()) (note as Comment).remove();
  for (const el of page.querySelectorAll('*')) for (const a of [...el.attributes]) if (a.namespaceURI === null && !ATTRIBUTE.test(a.name)) el.removeAttributeNode(a);
  // In the picture the outermost element is the drawing around the page.
  for (const el of page.querySelectorAll('style')) el.textContent = el.textContent.replace(/:root\b/g, 'html');
  // Signs that may stand in a page, and in no drawing.
  // eslint-disable-next-line no-control-regex -- exactly those are taken out
  const text = new XMLSerializer().serializeToString(page.documentElement).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const size = `width="${w}" height="${h}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" ${size}><foreignObject ${size}>${text}</foreignObject></svg>`;
}
const addressOf = (drawing: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(drawing)}`;

/** The sheet as a picture, the address of one: for a Hub in whose frames the styles of a page count for nothing. */
export const pictureOfSheet = (html: string): string => addressOf(drawingOf(read(html), PAPER));

/** Whether this page can be drawn at all: a drawing is read more strictly than a page. */
export const canDraw = (html: string): boolean => new DOMParser().parseFromString(drawingOf(read(html), PAPER), 'image/svg+xml').querySelector('parsererror') === null;

/** Whether the page says itself how it looks in the dark. */
export const hasDarkForm = (html: string): boolean => /color-scheme\s*:[^;}>]*\bdark\b/i.test(html);
const [ALWAYS, NEVER] = ['(min-width:0px)', '(max-width:0px)'];
/** A drawing knows only the device's own choice of light and dark, and the Hub's may be another: so the page's question about it is
 *  answered here. */
const inTheme = (css: string, isDark: boolean): string => css
  .replace(/\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)/gi, (_, asks: string) => ((asks.toLowerCase() === 'dark') === isDark ? ALWAYS! : NEVER!))
  .replace(/(?<![-\w])color-scheme\s*:\s*(?:light\s+dark|dark\s+light)/gi, `color-scheme:${isDark ? 'dark' : 'light'}`);

/** What lies behind the whole page. In a window the ground of `body` does, in a drawing it would end where `body` does. */
function groundOf(page: Document): string {
  let ground = '';
  const take = (style: CSSStyleDeclaration): void => { ground = style.background || style.backgroundColor || ground; };
  const look = (rules: CSSRuleList): void => {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule) { if (rule.selectorText.split(',').some((x) => x.trim() === 'body')) take(rule.style); }
      // Of the parts under a condition only what inTheme has answered is sure.
      else if (rule instanceof CSSMediaRule && rule.media.mediaText.replace(/\s/g, '') === ALWAYS) look(rule.cssRules);
    }
  };
  for (const el of page.querySelectorAll('style')) {
    try {
      // Read and never put to use: no style of a page reaches the Hub.
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(el.textContent);
      look(sheet.cssRules);
    } catch { /* This browser cannot read them so: the ground ends with `body`. */ }
  }
  take(page.body.style);
  return ground;
}

/** How a page is drawn: laid out as wide as `wide` in a window `window` high, on a picture of its own size. `isDark`: in its dark form,
 *  where it has one. */
export interface Drawn extends Box { wide: number; window: number; isDark: boolean }
/** Any page as a picture, for no style of a page counts in the frames of a served Hub. */
export function pictureOfPage(html: string, { w, h, wide, window, isDark }: Drawn): string {
  const page = read(html);
  for (const el of page.querySelectorAll('style')) el.textContent = inTheme(el.textContent, isDark);
  // The picture of a long page is higher than the window, and its parts are to be as high as they are in one.
  const inWindow = (css: string): string => (h === window ? css : css.replace(/(?<![\w.#-])(\d*\.?\d+)[dsl]?vh\b/gi, (_, n: string) => `${(Number(n) * window) / 100}px`));
  const ground = groundOf(page);
  for (const el of page.querySelectorAll('style')) el.textContent = inWindow(el.textContent);
  for (const el of page.querySelectorAll('[style]')) el.setAttribute('style', inWindow(el.getAttribute('style') ?? ''));
  page.head.prepend(Object.assign(page.createElement('style'), { textContent: `:where(html){box-sizing:border-box;width:${wide}px;min-height:${h}px${ground && `;background:${ground}`}}` }));
  return addressOf(drawingOf(page, { w, h }));
}

/** Where a sheet lies: its upper corner in the frame, and how much smaller it is. */
export interface Lies { x: number; y: number; scale: number }

/** Whole, in the middle of the frame. */
export function whole({ w, h }: Box): Lies {
  const edge = w < NARROW ? 5 : h < 500 ? 8 : h / 30;
  const scale = Math.max(0, Math.min((h - 2 * edge) / PAPER.h, (w - 2 * edge) / PAPER.w));
  return { x: (w - PAPER.w * scale) / 2, y: (h - PAPER.h * scale) / 2, scale };
}
/** Nearly as wide as the frame, with its gap in the middle: as far as that goes without a table above or below the sheet. */
export function closer({ w, h }: Box, gap: number): Lies {
  const scale = (CLOSER * w) / PAPER.w;
  const high = PAPER.h * scale;
  return { x: (w - PAPER.w * scale) / 2, y: high <= h ? (h - high) / 2 : Math.max(h - high, Math.min(0, h / 2 - gap * high)), scale };
}
/** Where the frame cuts the paper: `above`, `below`, both or neither. */
export const cutOf = ({ h }: Box, { y, scale }: Lies): string => [y < -0.5 ? 'above' : '', y + PAPER.h * scale > h + 0.5 ? 'below' : ''].filter(Boolean).join(' ');
/** As wide as its place, from the top. */
export const filling = ({ w }: Box): Lies => ({ x: 0, y: 0, scale: w / PAPER.w });
