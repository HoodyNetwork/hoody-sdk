// Playwright: the kit buttons as drawn in the look "studio". Every button is one plate with 8 px corners, painted as a
// background, so the plate, its frame and its corners are read off the screen (a screenshot of the button's box), never
// from background-color. Only the accent has a cut, at its bottom end. Measured in the gallery's Buttons panel at 1350
// and 390, light and dark: the heights (md 44, sm 32, xs 24, a toolbar control 44, a three-dot 32 x 32; on a coarse
// pointer at least 44 both ways for a button with words and 44 x 44 for an icon button), the plate and frame colours at
// rest, under the pointer and pressed, the corners, the accent's cut (9 px, 7 px on a small plate; the corner shows the
// surface behind and the frame runs unbroken down the diagonal from the end line to the bottom line), the end glyph
// inside the plate after the label, the focus ring, the disabled look and the label's contrast on every plate. Then the
// places that hold a button in a layout of their own: a dialog footer, the Bots notice and the phone's floating button.
// The numbers are the ones written in kit/themes/studio.css and kit/tokens.css, never read back from the browser.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { gotoHub, storedLook } from '@app/e2e';
import gallery from '../gallery/strings.en.json';
import overlays from '../gallery/overlays.strings.en.json';
import bots from '../../pages/bots/strings.en.json';
import schedules from '../../pages/schedules/strings.en.json';

type Theme = 'light' | 'dark';

test.use(storedLook('studio'));

/** The plus glyph's path (a "New ..." or "Add" button's end glyph). */
const PLUS = 'M4 0H6V4H10V6H6V10H4V6H0V4H4V0Z';

/** The design's colours, as the screen shows them. The tokens must resolve to these, and the plates must paint them. */
const LOOK = {
  light: {
    plate: '#ffffff', hover: '#efefeb', press: '#e3e4df', line: '#878883', lineOn: '#191a1a', acc: '#eeff22', accHover: '#e4f51b', accPress: '#d3e40e', accLine: '#7c860f', focus: '#204dbe',
    more: '#797b76', danger: '#a82716', dangerHover: '#ffeae5', solid: '#be2d17', solidHover: '#9c2210', solidInk: '#ffffff', off: '#efefeb', offLine: '#878883', offInk: '#191a1a',
  },
  dark: {
    plate: '#252628', hover: '#303133', press: '#3b3c3e', line: '#808280', lineOn: '#f6f6f2', acc: '#eeff22', accHover: '#e4f51b', accPress: '#d3e40e', accLine: '#eeff22', focus: '#98bdff',
    more: '#858785', danger: '#ff9e8a', dangerHover: '#411e18', solid: '#c9331c', solidHover: '#961e0d', solidInk: '#faf7f7', off: '#252628', offLine: '#6a6c6d', offInk: '#f6f6f2',
  },
} as const;
/** A ghost button's washes: a colour and how much of it lies over the surface. */
const WASH = {
  light: { hover: ['#e8e8e4', 0.28], press: ['#191a1a', 0.09] },
  dark: { hover: ['#f6f6f2', 0.05], press: ['#f6f6f2', 0.09] },
} as const;
const TOKENS: [keyof (typeof LOOK)['light'], string][] = [
  ['plate', '--hx-btn-plate'],
  ['hover', '--hx-btn-plate-hover'],
  ['press', '--hx-btn-plate-press'],
  ['line', '--hx-btn-line'],
  ['lineOn', '--hx-btn-line-hover'],
  ['acc', '--hx-acc'],
  ['accHover', '--hx-acc-hover'],
  ['accPress', '--hx-acc-press'],
  ['accLine', '--hx-btn-primary-line'],
  ['focus', '--hx-focus'],
  ['more', '--hx-field-line'],
  ['danger', '--hx-danger'],
  ['dangerHover', '--hx-btn-danger-hover'],
  ['solid', '--hx-danger-solid'],
  ['solidHover', '--hx-danger-deep'],
  ['solidInk', '--hx-danger-on'],
  ['off', '--hx-btn-off-plate'],
  ['offLine', '--hx-btn-off-line'],
  ['offInk', '--hx-btn-off-text'],
];

/** `share` of `top` laid over `under`. */
const over = (top: string, share: number, under: string) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(top.slice(i, i + 2), 16) * share + parseInt(under.slice(i, i + 2), 16) * (1 - share)).toString(16).padStart(2, '0')).join('')}`;
/** The furthest two colours lie apart in one channel, 0 to 255: a see-through colour may round by one. */
const apart = (a: string, b: string) => Math.max(...[1, 3, 5].map((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16))));
/** No shadow, or one that is wholly see-through. */
const flat = (shadow: string) => shadow === 'none' || /^rgba\(\d+, \d+, \d+, 0\) 0px 0px 0px 0px$/.test(shadow);

/** The matrix's rows, top to bottom: a row per size, then per state at the medium size. */
const ROWS = ['md', 'sm', 'xs', 'toolbar', 'disabled', 'soft', 'busy'] as const;
type Row = (typeof ROWS)[number];
type Kind = 'primary' | 'secondary' | 'ghost' | 'danger' | 'primaryDanger' | 'row';
/** The icon matrix's rows: the sizes, the toggled state, then the same states. */
const ICON_ROWS = ['md', 'sm', 'xs', 'toolbar', 'pressed', 'disabled', 'soft', 'busy'] as const;
type IconKind = 'refresh' | 'edit' | 'add' | 'delete';

const matrix = (page: Page) => page.locator('[data-gallery="buttons"]');
const marks = (page: Page) => page.locator('[data-gallery="button-marks"]');
const icons = (page: Page) => page.locator('[data-gallery="icon-buttons"]');
/** A matrix specimen: the kind's column in a size's or state's row. */
const specimen = (page: Page, kind: Kind, row: Row) => matrix(page).getByRole('button', { name: gallery[`kind.${kind}`], exact: true }).nth(ROWS.indexOf(row)); // reason: every row repeats the kind's name as its label; the rows come in ROWS order
const iconSpecimen = (page: Page, kind: IconKind, row: (typeof ICON_ROWS)[number]) => icons(page).getByRole('button', { name: gallery[`icon.${kind}`], exact: true }).nth(ICON_ROWS.indexOf(row)); // reason: every row repeats the icon's name; the rows come in ICON_ROWS order
/** The three-dot buttons under the icon matrix: asked for md, for sm and for a toolbar, in that order. */
const threeDot = (page: Page, asked: 'md' | 'sm' | 'toolbar') => icons(page).locator('xpath=..').getByRole('button', { name: gallery['icon.more'], exact: true }).nth(['md', 'sm', 'toolbar'].indexOf(asked)); // reason: three buttons of one name, in the order the panel draws them
const mark = (page: Page, key: keyof typeof gallery) => marks(page).getByRole('button', { name: gallery[key], exact: true });

async function open(page: Page, theme: Theme) {
  await gotoHub(page, '/_kit?tab=actions', { theme });
  await matrix(page).waitFor({ timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

const hex = (rgb: string) => {
  const [r = 0, g = 0, b = 0] = (rgb.match(/[\d.]+/g) ?? []).map(Number);
  return `#${[r, g, b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
};

/** A colour token as the browser resolves it beside the element, as #rrggbb. */
const token = async (scope: Locator, name: string) =>
  hex(
    await scope.evaluate((el, tok) => {
      const probe = document.createElement('span');
      probe.style.color = `var(${tok})`;
      el.parentElement!.appendChild(probe);
      const v = getComputedStyle(probe).color;
      probe.remove();
      return v;
    }, name),
  );

/** WCAG contrast of two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const lum = (h: string) => {
    const [r = 0, g = 0, bl = 0] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Scrolls the button to the middle of the view: clear of the bars fixed to the view's edges (a phone's bottom bar is
 *  drawn over the page), and a second call moves nothing, so a pointer already over the button stays over it. */
const centre = (b: Locator) => b.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));

interface Painted {
  /** The plate as painted, in pixels: the button's box as the browser snaps it to the screen. */
  w: number;
  h: number;
  /** What lies around the button. */
  surface: string;
  /** A pixel counted from the plate's top-left corner. */
  at(x: number, y: number): string;
  /** A pixel counted from the plate's bottom end corner, where the cut is: `i` px in from the end line, `j` px up from
   *  the bottom line. */
  end(i: number, j: number): string;
  /** A pixel counted from the plate's top-left corner that may lie outside it (negative, or past its size). */
  around(x: number, y: number): string;
}

/** What a button paints, read off the screen: ONE screenshot of its box and `margin` px around it, decoded in the page.
 *  The box may sit on a fraction of a pixel; the browser snaps the plate to whole pixels, so the plate's edges are found
 *  in the picture (the first pixels that are not the surface) and every reading is counted from them. `rtl`: the cut is
 *  at the bottom left. `ringed`: a focus ring is drawn around the plate, so the edges are the box's own, rounded as the
 *  browser snaps them. */
async function painted(page: Page, b: Locator, opts: { rtl?: boolean; margin?: number; ringed?: boolean } = {}): Promise<Painted> {
  const margin = opts.margin ?? 3;
  await centre(b);
  const r = (await b.boundingBox())!;
  const x0 = Math.floor(r.x) - margin;
  const y0 = Math.floor(r.y) - margin;
  const width = Math.ceil(r.x + r.width) + margin - x0;
  const height = Math.ceil(r.y + r.height) + margin - y0;
  const b64 = (await page.screenshot({ clip: { x: x0, y: y0, width, height }, animations: 'disabled' })).toString('base64');
  const px = await page.evaluate(
    async ({ src, w, h }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${src}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      // The image may be at the device's pixel ratio: one reading per page pixel.
      const sx = img.naturalWidth / w;
      const sy = img.naturalHeight / h;
      const out: string[] = [];
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = (Math.floor(y * sy) * c.width + Math.floor(x * sx)) * 4;
          out.push(`#${[d[i]!, d[i + 1]!, d[i + 2]!].map((n) => n.toString(16).padStart(2, '0')).join('')}`);
        }
      return out;
    },
    { src: b64, w: width, h: height },
  );
  const get = (x: number, y: number) => px[y * width + x] ?? 'outside';
  const surface = get(0, 0);
  // The four corners of the picture lie outside the plate: one colour, or the readings below would mean nothing.
  expect([get(width - 1, 0), get(0, height - 1), get(width - 1, height - 1)], 'the surface around the button is one colour').toEqual([surface, surface, surface]);
  const midY = height >> 1;
  let left = Math.round(r.x) - x0;
  let right = Math.round(r.x + r.width) - 1 - x0;
  let top = Math.round(r.y) - y0;
  let bottom = Math.round(r.y + r.height) - 1 - y0;
  if (!opts.ringed) {
    left = 0;
    while (left < width && get(left, midY) === surface) left++;
    right = width - 1;
    while (right > left && get(right, midY) === surface) right--;
    // The middle column: clear of the round corners and of the cut.
    const col = (left + right) >> 1;
    top = 0;
    while (top < height && get(col, top) === surface) top++;
    bottom = height - 1;
    while (bottom > top && get(col, bottom) === surface) bottom--;
  }
  return {
    w: right - left + 1,
    h: bottom - top + 1,
    surface,
    at: (x, y) => get(left + x, top + y),
    around: (x, y) => get(left + x, top + y),
    end: (i, j) => get(opts.rtl ? left + i : right - i, bottom - j),
  };
}

type Corner = 'top left' | 'top right' | 'bottom left' | 'bottom right';
const CORNERS: readonly Corner[] = ['top left', 'top right', 'bottom left', 'bottom right'];

/** Round corners as painted, 8 px: the corner's own pixels show the surface, the frame passes 2 px in and 2 px along,
 *  the fill lies inside it, and past the curve both lines are the frame. A smaller curve fills the third reading with
 *  the plate and a larger one with the surface. Returns every reading that is not so. */
function roundFaults(p: Painted, corners: readonly Corner[], frame: string, plate: string): string[] {
  const faults: string[] = [];
  for (const c of corners) {
    const get = (i: number, j: number) => p.at(c.endsWith('left') ? i : p.w - 1 - i, c.startsWith('top') ? j : p.h - 1 - j);
    const want = (i: number, j: number, colour: string, what: string) => {
      if (get(i, j) !== colour) faults.push(`${c}: ${what} at ${i}, ${j}: ${get(i, j)}, want ${colour}`);
    };
    want(0, 0, p.surface, 'surface');
    want(1, 1, p.surface, 'surface');
    if (get(2, 2) === p.surface || get(2, 2) === plate) faults.push(`${c}: no frame on the curve at 2, 2: ${get(2, 2)}`);
    want(4, 4, plate, 'plate');
    want(9, 0, frame, 'frame');
    want(0, 9, frame, 'frame');
  }
  return faults;
}

/** The accent's cut as painted, for a leg of `cut` px: the corner shows the surface and the frame runs down the diagonal
 *  from the end line to the bottom line in two unbroken stairs, then the plate. Returns every reading that is not so. */
function cutFaults(p: Painted, cut: number, frame: string, plate: string): string[] {
  const faults: string[] = [];
  const want = (i: number, j: number, colour: string, what: string) => {
    if (p.end(i, j) !== colour) faults.push(`${what} at ${i} in, ${j} up: ${p.end(i, j)}, want ${colour}`);
  };
  // The corner itself and everything outside the diagonal: the surface behind the button.
  for (let j = 0; j <= cut - 2; j++) for (let i = 0; i + j <= cut - 2; i++) want(i, j, p.surface, 'surface');
  // The diagonal, walked from the end line (k = 0) to the bottom line (k = cut - 1): the frame twice, each step touching
  // the next, then the plate.
  for (let k = 0; k < cut; k++) {
    want(k, cut - 1 - k, frame, 'frame');
    want(k + 1, cut - 1 - k, frame, 'frame (inner stair)');
    want(k + 1, cut - k, plate, 'plate');
  }
  // The lines the diagonal meets: the end line above the cut and the bottom line before it.
  want(0, cut, frame, 'the end line');
  want(cut, 0, frame, 'the bottom line');
  return faults;
}

/** The button's box and what its styles say that the picture cannot. */
const box = (b: Locator) =>
  b.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const c = getComputedStyle(el);
    const label = el.querySelector('[data-btn-label]')?.getBoundingClientRect();
    const glyph = el.querySelector('[data-glyph-mark]')?.getBoundingClientRect();
    const svg = el.querySelector('[data-glyph-mark] > svg')?.getBoundingClientRect();
    const round = (n: number) => Math.round(n * 10) / 10;
    return {
      w: round(r.width),
      h: round(r.height),
      y: round(r.y),
      left: r.left,
      right: r.right,
      top: r.top,
      bottom: r.bottom,
      clip: c.clipPath,
      shadow: c.boxShadow,
      transform: c.transform,
      translate: c.translate,
      radius: [c.borderStartStartRadius, c.borderStartEndRadius, c.borderEndStartRadius, c.borderEndEndRadius],
      bg: c.backgroundColor,
      opacity: c.opacity,
      color: c.color,
      weight: c.fontWeight,
      size: c.fontSize,
      family: c.fontFamily,
      tracking: c.letterSpacing,
      upper: c.textTransform,
      minW: c.minInlineSize,
      label: label ? { left: label.left, right: label.right } : null,
      glyph: glyph ? { left: glyph.left, right: glyph.right, top: glyph.top, bottom: glyph.bottom, w: round(glyph.width), h: round(glyph.height) } : null,
      svg: svg ? { w: round(svg.width), h: round(svg.height) } : null,
    };
  });

/** Keyboard focus on the button: React Aria draws the ring only after a key press. */
async function keyFocus(page: Page, b: Locator) {
  await b.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(b).toBeFocused();
  await expect(b).toHaveAttribute('data-focus-visible', 'true');
}

test('a long label fits a narrow card and returns to one plate height in a wide card', async ({ page }) => {
  await open(page, 'light');
  const { narrow, wide, plateHeight } = await specimen(page, 'secondary', 'md').evaluate((source) => {
    const card = document.createElement('div');
    const button = source.cloneNode(true) as HTMLElement;
    const label = button.querySelector<HTMLElement>('[data-btn-label]')!;
    label.textContent = Array(12).fill('Wider').join(' ');
    card.append(button);
    document.getElementById('hub-main')!.append(card);
    const measure = (width: number) => {
      card.style.width = `${width}px`;
      const box = card.getBoundingClientRect();
      const plate = button.getBoundingClientRect();
      const text = label.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(label);
      const letters = range.getBoundingClientRect();
      return {
        width: plate.width,
        height: plate.height,
        lines: range.getClientRects().length,
        inside: plate.left >= box.left && plate.right <= box.right && text.left >= plate.left && text.right <= plate.right
          && text.top >= plate.top && text.bottom <= plate.bottom,
        // The label's box is trimmed to its capitals, so its scroll height is always a little more: the lines are measured.
        clipped: label.scrollWidth > label.clientWidth || letters.top < text.top || letters.bottom > text.bottom,
      };
    };
    const plateHeight = parseFloat(getComputedStyle(button).getPropertyValue('--btn-h'));
    const sizes = { narrow: measure(240), wide: measure(900), plateHeight };
    card.remove();
    return sizes;
  });
  expect(narrow).toMatchObject({ width: 240, inside: true, clipped: false });
  expect(narrow.lines).toBeGreaterThan(1);
  expect(wide).toMatchObject({ height: plateHeight, lines: 1, inside: true, clipped: false });
  expect(narrow.height).toBeGreaterThan(wide.height);
});

for (const theme of ['light', 'dark'] as const)
  for (const width of [1350, 390] as const) {
    const L = LOOK[theme];

    test.describe(`plates on a fine pointer at ${width}, ${theme}`, () => {
      test.use({ viewport: { width, height: 900 } });

      test('the tokens are the design\'s colours', async ({ page }) => {
        await open(page, theme);
        const got: Record<string, string> = {};
        for (const [key, name] of TOKENS) got[key] = await token(matrix(page), name);
        expect(got).toEqual(L);
      });

      test('heights: md 44, sm 32, xs 24, a toolbar control 44; a three-dot 32 x 32; icon buttons are squares of their size', async ({ page }) => {
        await open(page, theme);
        expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(false);
        const heights: Record<string, number> = {};
        for (const kind of ['primary', 'secondary', 'ghost', 'danger', 'primaryDanger', 'row'] as const)
          for (const row of ['md', 'sm', 'xs', 'toolbar'] as const) heights[`${kind} ${row}`] = (await box(specimen(page, kind, row))).h;
        expect(heights).toEqual(Object.fromEntries(Object.keys(heights).map((k) => [k, { md: 44, sm: 32, xs: 24, toolbar: 44 }[k.split(' ')[1] as 'md' | 'sm' | 'xs' | 'toolbar']])));
        const squares: Record<string, string> = {};
        for (const kind of ['refresh', 'edit', 'add', 'delete'] as const)
          for (const row of ['md', 'sm', 'xs', 'toolbar'] as const) {
            const b = await box(iconSpecimen(page, kind, row));
            squares[`${kind} ${row}`] = `${b.w}x${b.h}`;
          }
        expect(squares).toEqual(Object.fromEntries(Object.keys(squares).map((k) => [k, { md: '44x44', sm: '32x32', xs: '24x24', toolbar: '44x44' }[k.split(' ')[1] as 'md' | 'sm' | 'xs' | 'toolbar']])));
        // A three-dot is the small plate whatever size it was asked for; a toolbar's keeps the toolbar's.
        const dots: string[] = [];
        for (const asked of ['md', 'sm', 'toolbar'] as const) {
          const b = await box(threeDot(page, asked));
          dots.push(`${b.w}x${b.h}`);
        }
        expect(dots).toEqual(['32x32', '32x32', '44x44']);
      });

      test('compact density changes no button height', async ({ page }) => {
        await open(page, theme);
        const inCompact = await matrix(page).evaluate((el) => {
          el.setAttribute('data-density', 'compact');
          const v = (n: string) => getComputedStyle(el).getPropertyValue(n).trim();
          return { row: v('--row-h') === v('--row-h-dense'), btn: v('--btn-h'), sm: v('--btn-h-sm') };
        });
        // Compact really applies there (its rows go dense), and the button heights stay.
        expect(inCompact).toEqual({ row: true, btn: '44px', sm: '32px' });
        const got: number[] = [];
        for (const row of ['md', 'sm', 'toolbar'] as const) for (const kind of ['primary', 'secondary', 'ghost'] as const) got.push((await box(specimen(page, kind, row))).h);
        expect(got).toEqual([44, 44, 44, 32, 32, 32, 44, 44, 44]);
      });

      test('a plate has 8 px corners and lies flat: no clip-path, no shadow to see, no fill of its own; its words as written, 14 px, 13 on a small one', async ({ page }) => {
        await open(page, theme);
        for (const kind of ['primary', 'secondary', 'ghost', 'danger'] as const)
          for (const row of ['md', 'sm'] as const) {
            const b = await box(specimen(page, kind, row));
            const what = `${kind} ${row}`;
            // The accent's bottom end is square: the cut stands there.
            expect(b.radius, `${what}: the corners`).toEqual(['8px', '8px', '8px', kind === 'primary' ? '0px' : '8px']);
            expect([b.clip, flat(b.shadow), b.transform], `${what}: ${b.shadow}`).toEqual(['none', true, 'none']);
            // The plate is a painted background image, so the flat colour under it stays clear.
            expect(b.bg, what).toBe('rgba(0, 0, 0, 0)');
            expect([b.size, b.tracking, b.upper, b.weight], what).toEqual([row === 'sm' ? '13px' : '14px', 'normal', 'none', kind === 'primary' ? '620' : '540']);
            expect(b.family, what).not.toMatch(/^[^,]*mono/i);
          }
      });

      test('the end glyph: inside the plate after the label, 12 x 12, on every primary and secondary at md and sm, on no other', async ({ page }) => {
        await open(page, theme);
        for (const kind of ['primary', 'secondary'] as const)
          for (const row of ['md', 'sm'] as const) {
            const s = specimen(page, kind, row);
            const what = `${kind} ${row}`;
            await expect(s, what).toHaveAttribute('data-glyph', '');
            const b = await box(s);
            expect(b.glyph, what).not.toBeNull();
            expect([b.glyph!.w, b.glyph!.h], `${what}: the glyph's box`).toEqual([12, 12]);
            // The glyph draws at its own size, centred on its box: the arrow 14 x 14, the plus 10 x 10.
            expect([{ w: 14, h: 14 }, { w: 10, h: 10 }], `${what}: the glyph at its own size`).toContainEqual(b.svg);
            expect(b.glyph!.left, `${what}: after the label`).toBeGreaterThanOrEqual(b.label!.right);
            // The label's box reaches 1 px past its words, so that no letter's tail is clipped.
            expect(Math.round((b.glyph!.left - (b.label!.right - 1)) * 10) / 10, `${what}: 8 px after the words`).toBe(8);
            // Inside the plate's frame on every side, the end padding kept: 14 px, 8 on a small plate, and the 1 px frame.
            expect(Math.round((b.right - b.glyph!.right) * 10) / 10, `${what}: the end padding`).toBe(row === 'sm' ? 9 : 15);
            expect(b.glyph!.top, what).toBeGreaterThan(b.top);
            expect(b.glyph!.bottom, what).toBeLessThan(b.bottom);
            expect(Math.abs(b.glyph!.top - b.top - (b.bottom - b.glyph!.bottom)), `${what}: centred in the height`).toBeLessThanOrEqual(1);
          }
        for (const [kind, row] of [['primary', 'xs'], ['secondary', 'xs'], ['primary', 'toolbar'], ['secondary', 'toolbar'], ['ghost', 'md'], ['ghost', 'sm'], ['danger', 'md'], ['primaryDanger', 'md'], ['row', 'md']] as const) {
          const s = specimen(page, kind, row);
          expect(await s.getAttribute('data-glyph'), `${kind} ${row}: no end glyph`).toBeNull();
          await expect(s.locator('[data-glyph-mark]'), `${kind} ${row}`).toHaveCount(0);
        }
        // chip={false} draws none; a "New" primary draws the plus, another the arrow, and neither keeps a start icon.
        await expect(mark(page, 'btn.noChip').locator('[data-glyph-mark]')).toHaveCount(0);
        expect(await mark(page, 'btn.noChip').getAttribute('data-glyph')).toBeNull();
        const glyphOf = (l: Locator) => l.locator('[data-glyph-mark] path').first().getAttribute('d'); // reason: the glyph's first path names its shape
        expect(await glyphOf(mark(page, 'btn.smallPrimary')), 'the plus').toBe(PLUS);
        expect(await glyphOf(mark(page, 'btn.primary')), 'the arrow').not.toBe(PLUS);
        // A button asked for a start icon and drawing the end glyph shows the glyph alone.
        await expect(mark(page, 'strip.new')).toHaveAttribute('data-glyph', '');
        await expect(mark(page, 'strip.new').locator(':scope > svg'), 'no start icon beside the glyph').toHaveCount(0);
        await expect(mark(page, 'btn.primary')).toHaveAccessibleName(gallery['btn.primary']);
      });

      test('the grey plate: its fill and frame at rest, under the pointer and pressed; nothing moves', async ({ page }) => {
        await open(page, theme);
        for (const [kind, row] of [['secondary', 'md'], ['ghost', 'md'], ['secondary', 'sm'], ['secondary', 'toolbar']] as const) { // the gallery's panel is a card, where a ghost is this plate
          const s = specimen(page, kind, row);
          const what = `${kind} ${row}`;
          const ink = hex((await box(s)).color);
          const rest = await painted(page, s);
          const y0 = (await box(s)).y;
          expect([rest.at(3, rest.h >> 1), rest.at(rest.w >> 1, 0), rest.at(0, rest.h >> 1)], `${what} at rest: fill, top line, start line`).toEqual([L.plate, L.line, L.line]);
          expect(contrast(ink, rest.at(3, rest.h >> 1)), `${what}: label on the plate at rest`).toBeGreaterThanOrEqual(4.5);
          expect(contrast(L.line, L.plate), `${what}: the frame against the plate`).toBeGreaterThanOrEqual(3);
          expect(contrast(L.line, rest.surface), `${what}: the frame against the surface`).toBeGreaterThanOrEqual(3);
          await s.hover();
          await expect(s).toHaveAttribute('data-hovered', 'true');
          const held = await painted(page, s);
          expect([held.at(3, held.h >> 1), held.at(held.w >> 1, 0), held.at(0, held.h >> 1)], `${what} under the pointer: the next fill in a full-ink frame`).toEqual([L.hover, L.lineOn, L.lineOn]);
          expect(contrast(hex((await box(s)).color), held.at(3, held.h >> 1)), `${what}: label on the hover plate`).toBeGreaterThanOrEqual(4.5);
          const moved = await box(s);
          expect([moved.transform, moved.translate, flat(moved.shadow), moved.y], `${what}: no lift, no shadow under the pointer`).toEqual(['none', 'none', true, y0]);
          expect([held.w, held.h], `${what}: the same box`).toEqual([rest.w, rest.h]);
          await page.mouse.down();
          await expect(s).toHaveAttribute('data-pressed', 'true');
          const down = await painted(page, s);
          await page.mouse.up();
          expect([down.at(3, down.h >> 1), down.at(down.w >> 1, 0)], `${what} pressed: one step darker, the frame still full ink`).toEqual([L.press, L.lineOn]);
          expect(contrast(ink, down.at(3, down.h >> 1)), `${what}: label on the pressed plate`).toBeGreaterThanOrEqual(4.5);
          await page.mouse.move(0, 0);
        }
      });

      // On a card (data-acts) a ghost button with words is drawn as the grey plate. Anywhere else it is its words alone: no
      // plate and no frame until the pointer is on it. The gallery's panel is a card; without its mark it is a plain place.
      test('the ghost: the grey plate on a card; elsewhere nothing at rest, a wash and no frame under the pointer and pressed; its label reads at 4.5:1', async ({ page }) => {
        await open(page, theme);
        const onCard = await painted(page, specimen(page, 'ghost', 'md'));
        expect([onCard.at(3, onCard.h >> 1), onCard.at(onCard.w >> 1, 0), onCard.at(0, onCard.h >> 1)], 'ghost md on a card: the grey plate in its frame').toEqual([L.plate, L.line, L.line]);
        expect(roundFaults(onCard, CORNERS, L.line, L.plate), 'ghost md on a card: 8 px corners').toEqual([]);
        await matrix(page).evaluate((el) => {
          for (let card = el.closest('[data-acts]'); card; card = el.closest('[data-acts]')) card.removeAttribute('data-acts');
        });
        for (const row of ['md', 'sm'] as const) {
          const s = specimen(page, 'ghost', row);
          const ink = hex((await box(s)).color);
          const read = (p: Painted) => [p.at(3, p.h >> 1), p.at(p.w >> 1, 0), p.at(0, p.h >> 1)];
          // `ringed`: at rest there is no edge to find in the picture, so the box's own edges are taken.
          const rest = await painted(page, s, { ringed: true });
          expect(read(rest), `ghost ${row} at rest: the surface`).toEqual([rest.surface, rest.surface, rest.surface]);
          expect(contrast(ink, rest.surface), `ghost ${row}: label on the surface`).toBeGreaterThanOrEqual(4.5);
          await s.hover();
          await expect(s).toHaveAttribute('data-hovered', 'true');
          const held = await painted(page, s, { ringed: true });
          await page.mouse.down();
          await expect(s).toHaveAttribute('data-pressed', 'true');
          const down = await painted(page, s, { ringed: true });
          await page.mouse.up();
          for (const [what, p, [wash, share]] of [['under the pointer', held, WASH[theme].hover], ['pressed', down, WASH[theme].press]] as const) {
            const want = over(wash, share, p.surface);
            expect(want, `ghost ${row} ${what}: the wash can be seen`).not.toBe(p.surface);
            const [fill, top, start] = read(p);
            expect(apart(fill!, want), `ghost ${row} ${what}: the wash (${fill}, want ${want})`).toBeLessThanOrEqual(1);
            // The wash lies inside the border, and the border stays see-through.
            expect([top, start], `ghost ${row} ${what}: no frame around it`).toEqual([p.surface, p.surface]);
            expect(contrast(ink, p.at(3, p.h >> 1)), `ghost ${row} ${what}: label on the wash`).toBeGreaterThanOrEqual(4.5);
          }
          await page.mouse.move(0, 0);
        }
      });

      // A row's main action is the grey plate and stays it: a pointer on the row changes nothing, one on the button does.
      test('the row plate: grey at rest and while its row is under the pointer; its own steps under its own pointer', async ({ page }) => {
        await open(page, theme);
        const s = specimen(page, 'row', 'md');
        const rest = await painted(page, s);
        expect([rest.at(3, rest.h >> 1), rest.at(rest.w >> 1, 0)], 'at rest: the grey plate').toEqual([L.plate, L.line]);
        expect(contrast(hex((await box(s)).color), L.plate), 'label on the grey plate').toBeGreaterThanOrEqual(4.5);
        // The pointer on a neighbour in the same row.
        const beside = specimen(page, 'ghost', 'md');
        await beside.hover();
        await expect(beside).toHaveAttribute('data-hovered', 'true');
        const beheld = await painted(page, s);
        expect([beheld.at(3, beheld.h >> 1), beheld.at(beheld.w >> 1, 0)], 'its row under the pointer: the same grey plate').toEqual([L.plate, L.line]);
        const ink = hex((await box(s)).color);
        // The pointer on the button itself, then pressed.
        await s.hover();
        await expect(s).toHaveAttribute('data-hovered', 'true');
        const held = await painted(page, s);
        expect([held.at(3, held.h >> 1), held.at(held.w >> 1, 0)], 'under the pointer').toEqual([L.hover, L.lineOn]);
        expect(contrast(ink, L.hover), 'label on the hover plate').toBeGreaterThanOrEqual(4.5);
        await page.mouse.down();
        await expect(s).toHaveAttribute('data-pressed', 'true');
        const down = await painted(page, s);
        await page.mouse.up();
        expect([down.at(3, down.h >> 1), down.at(down.w >> 1, 0)], 'pressed').toEqual([L.press, L.lineOn]);
        expect(contrast(ink, L.press), 'label on the pressed plate').toBeGreaterThanOrEqual(4.5);
        expect([held.w, held.h, (await box(s)).transform], 'the same box, no lift').toEqual([rest.w, rest.h, 'none']);
      });

      test('the accent plate: one fill inside its frame at rest, under the pointer and pressed', async ({ page }) => {
        await open(page, theme);
        for (const row of ['md', 'sm'] as const) {
          const s = specimen(page, 'primary', row);
          const ink = hex((await box(s)).color);
          const rest = await painted(page, s);
          expect([rest.at(3, rest.h >> 1), rest.at(rest.w >> 1, 0), rest.at(0, rest.h >> 1)], `primary ${row} at rest`).toEqual([L.acc, L.accLine, L.accLine]);
          expect(contrast(ink, L.acc), `primary ${row}: label on the plate`).toBeGreaterThanOrEqual(4.5);
          await s.hover();
          await expect(s).toHaveAttribute('data-hovered', 'true');
          const held = await painted(page, s);
          expect([held.at(3, held.h >> 1), held.at(held.w >> 1, 0)], `primary ${row} under the pointer`).toEqual([L.accHover, L.accLine]);
          expect(contrast(ink, held.at(3, held.h >> 1)), `primary ${row}: label on the hover plate`).toBeGreaterThanOrEqual(4.5);
          expect((await box(s)).transform, `primary ${row}: no lift`).toBe('none');
          await page.mouse.down();
          await expect(s).toHaveAttribute('data-pressed', 'true');
          const down = await painted(page, s);
          await page.mouse.up();
          expect([down.at(3, down.h >> 1), down.at(down.w >> 1, 0)], `primary ${row} pressed`).toEqual([L.accPress, L.accLine]);
          expect(contrast(ink, down.at(3, down.h >> 1)), `primary ${row}: label on the pressed plate`).toBeGreaterThanOrEqual(4.5);
          await page.mouse.move(0, 0);
        }
      });

      test('the danger plates: red words and frame on the plain plate; the last confirmation solid red to its edge; both labels read at 4.5:1 at rest and under the pointer', async ({ page }) => {
        await open(page, theme);
        for (const [kind, ink, plate, frame, hover, hoverFrame] of [
          ['danger', L.danger, L.plate, L.danger, L.dangerHover, L.danger],
          ['primaryDanger', L.solidInk, L.solid, L.solid, L.solidHover, L.solidHover],
        ] as const) {
          const s = specimen(page, kind, 'md');
          expect(hex((await box(s)).color), `${kind}: its ink`).toBe(ink);
          const rest = await painted(page, s);
          expect([rest.at(3, rest.h >> 1), rest.at(rest.w >> 1, 0)], `${kind} at rest: plate and frame`).toEqual([plate, frame]);
          expect(contrast(ink, rest.at(3, rest.h >> 1)), `${kind}: label on the plate`).toBeGreaterThanOrEqual(4.5);
          await s.hover();
          await expect(s).toHaveAttribute('data-hovered', 'true');
          const held = await painted(page, s);
          expect([held.at(3, held.h >> 1), held.at(held.w >> 1, 0)], `${kind} under the pointer: plate and frame`).toEqual([hover, hoverFrame]);
          expect(hex((await box(s)).color), `${kind} under the pointer: the same ink`).toBe(ink);
          expect(contrast(ink, held.at(3, held.h >> 1)), `${kind}: label on the hover plate`).toBeGreaterThanOrEqual(4.5);
          await page.mouse.move(0, 0);
        }
      });

      test('the corners: round on every plate; only the accent has a cut, 9 px, 7 on a small plate, the frame unbroken down its diagonal', async ({ page }) => {
        await open(page, theme);
        const cases: [string, Locator, number, string, string][] = [
          ['primary md', specimen(page, 'primary', 'md'), 9, L.accLine, L.acc],
          ['primary sm', specimen(page, 'primary', 'sm'), 7, L.accLine, L.acc],
          ['secondary md', specimen(page, 'secondary', 'md'), 0, L.line, L.plate],
          ['secondary sm', specimen(page, 'secondary', 'sm'), 0, L.line, L.plate],
          ['secondary xs', specimen(page, 'secondary', 'xs'), 0, L.line, L.plate],
          ['secondary toolbar', specimen(page, 'secondary', 'toolbar'), 0, L.line, L.plate],
          ['danger md', specimen(page, 'danger', 'md'), 0, L.danger, L.plate],
          ['row md', specimen(page, 'row', 'md'), 0, L.line, L.plate],
          ['three-dot', threeDot(page, 'md'), 0, L.more, L.plate],
          ['three-dot in a toolbar', threeDot(page, 'toolbar'), 0, L.more, L.plate],
        ];
        for (const [what, s, cut, frame, plate] of cases) {
          const p = await painted(page, s);
          expect(p.surface, `${what}: the surface is not the frame`).not.toBe(frame);
          expect(roundFaults(p, cut ? CORNERS.filter((c) => c !== 'bottom right') : CORNERS, frame, plate), `${what}: 8 px corners`).toEqual([]);
          if (cut) expect(cutFaults(p, cut, frame, plate), `${what}: a ${cut} px cut`).toEqual([]);
        }
        // Under the pointer the curve and the diagonal keep the frame of the lines they join.
        const s = specimen(page, 'secondary', 'md');
        await s.hover();
        await expect(s).toHaveAttribute('data-hovered', 'true');
        expect(roundFaults(await painted(page, s), CORNERS, L.lineOn, L.hover), 'secondary md under the pointer').toEqual([]);
        const accent = specimen(page, 'primary', 'md');
        await accent.hover();
        await expect(accent).toHaveAttribute('data-hovered', 'true');
        expect(cutFaults(await painted(page, accent), 9, L.accLine, L.accHover), 'primary md under the pointer').toEqual([]);
      });

      test('right to left: the accent\'s cut is at the bottom left, the glyph before the label on screen, its arrow mirrored', async ({ page }) => {
        await open(page, theme);
        const s = specimen(page, 'secondary', 'md');
        await s.waitFor();
        await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
        const b = await box(s);
        expect(b.glyph!.right, 'the glyph sits at the inline end: left of the label').toBeLessThanOrEqual(b.label!.left);
        expect(await s.locator('[data-px-mirror]').evaluate((el) => getComputedStyle(el).transform)).toBe('matrix(-1, 0, 0, 1, 0, 0)');
        const p = await painted(page, specimen(page, 'primary', 'md'), { rtl: true });
        expect(cutFaults(p, 9, L.accLine, L.acc), 'the cut, mirrored').toEqual([]);
        expect(roundFaults(p, CORNERS.filter((c) => c !== 'bottom left'), L.accLine, L.acc), 'the other corners are round').toEqual([]);
      });

      test('keyboard focus draws the ring: a 2 px gap and a 2 px line in the focus colour, on every kind', async ({ page }) => {
        await open(page, theme);
        for (const kind of ['primary', 'secondary', 'ghost', 'danger'] as const) {
          const s = specimen(page, kind, 'md');
          await keyFocus(page, s);
          const ring = await s.evaluate((el) => {
            const probe = document.createElement('span');
            probe.style.boxShadow = 'var(--focus-ring)';
            el.parentElement!.appendChild(probe);
            const v = getComputedStyle(probe).boxShadow;
            probe.remove();
            return v;
          });
          await expect.poll(() => s.evaluate((el) => getComputedStyle(el).boxShadow), `${kind}: the kit ring`).toBe(ring);
          const m = /^(rgba?\([^)]+\)) 0px 0px 0px 2px, (rgba?\([^)]+\)) 0px 0px 0px 4px$/.exec(ring);
          expect(m, `${kind}: a 2 px gap, then a line out to 4 px (${ring})`).not.toBeNull();
          expect(hex(m![2]!), `${kind}: the focus colour`).toBe(L.focus);
          expect(await s.evaluate((el) => getComputedStyle(el).outlineStyle), `${kind}: no outline beside it`).toBe('none');
          // As drawn: the gap's colour 1 and 2 px outside the plate, the focus colour 3 and 4 px outside, then the surface.
          const p = await painted(page, s, { margin: 5, ringed: true });
          const midY = p.h >> 1;
          expect([p.around(-1, midY), p.around(-2, midY), p.around(-3, midY), p.around(-4, midY), p.around(-5, midY)], `${kind}: the ring beside the start line`).toEqual([hex(m![1]!), hex(m![1]!), L.focus, L.focus, p.surface]);
          expect([p.around(p.w >> 1, -3), p.around(p.w >> 1, -4)], `${kind}: the ring above the top line`).toEqual([L.focus, L.focus]);
        }
        // A focusable disabled button (aria-disabled: it says why) keeps the ring, under the pointer too.
        const soft = mark(page, 'btn.ariaDisabled');
        await keyFocus(page, soft);
        const have = () => soft.evaluate((el) => getComputedStyle(el).boxShadow);
        await expect.poll(have).toMatch(/0px 0px 0px 4px$/);
        const ring = await have();
        await soft.hover();
        await expect.poll(have).toBe(ring);
      });

      test('disabled: half opacity, no shadow to see; a disabled primary drops the accent for its own quiet plate, frame and ink', async ({ page }) => {
        await open(page, theme);
        for (const row of ['disabled', 'soft'] as const)
          for (const kind of ['primary', 'secondary', 'ghost', 'danger'] as const) {
            const b = await box(specimen(page, kind, row));
            expect([b.opacity, flat(b.shadow)], `${kind} ${row}: ${b.shadow}`).toEqual(['0.5', true]);
          }
        const grey = await painted(page, specimen(page, 'secondary', 'disabled'));
        for (const s of [specimen(page, 'primary', 'disabled'), specimen(page, 'primary', 'soft'), mark(page, 'btn.disabledPrimary'), mark(page, 'btn.ariaDisabled')]) {
          const p = await painted(page, s);
          const [fill, line] = [over(L.off, 0.5, p.surface), over(L.offLine, 0.5, p.surface)];
          expect(apart(p.at(3, p.h >> 1), fill), `half of the quiet plate over the surface (${p.at(3, p.h >> 1)}, want ${fill})`).toBeLessThanOrEqual(1);
          expect(apart(p.at(p.w >> 1, 0), line), `half of its frame (${p.at(p.w >> 1, 0)}, want ${line})`).toBeLessThanOrEqual(1);
          expect(hex((await box(s)).color), 'and its ink').toBe(L.offInk);
        }
        // A disabled secondary: half of its own plate and frame.
        const [fill, line] = [over(L.plate, 0.5, grey.surface), over(L.line, 0.5, grey.surface)];
        expect(apart(grey.at(3, grey.h >> 1), fill), 'the disabled grey plate').toBeLessThanOrEqual(1);
        expect(apart(grey.at(grey.w >> 1, 0), line), 'the disabled grey frame').toBeLessThanOrEqual(1);
      });

      test('busy: the spinner takes the glyph\'s place; the label and the width stay', async ({ page }) => {
        await open(page, theme);
        const busy = specimen(page, 'secondary', 'busy');
        await expect(busy.locator('[data-glyph-mark] [data-spinner]')).toHaveCount(1);
        await expect(busy.locator('[data-btn-label]')).toHaveText(gallery['kind.secondary']);
        expect((await box(busy)).w, 'as wide as the same button at rest').toBe((await box(specimen(page, 'secondary', 'md'))).w);
        const b = mark(page, 'btn.busy');
        await expect(b.locator('[data-glyph-mark] [data-spinner]')).toHaveCount(1);
        await expect(b.locator('[data-btn-label]')).toContainText(gallery['btn.busy']);
      });
    });

    test.describe(`plates on a coarse pointer at ${width}, ${theme}`, () => {
      test.use({ viewport: { width, height: 900 }, hasTouch: true, isMobile: true });

      test('a button with words is at least 44 both ways by itself; an icon button and a three-dot are 44 x 44; xs draws 24', async ({ page }) => {
        await open(page, theme);
        expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
        const small: string[] = [];
        for (const kind of ['primary', 'secondary', 'ghost', 'danger', 'primaryDanger', 'row'] as const)
          for (const row of ['md', 'sm', 'toolbar'] as const) {
            const b = await box(specimen(page, kind, row));
            if (b.h < 44 || b.w < 44) small.push(`${kind} ${row} ${b.w}x${b.h}`);
            // The label supplies the touch width, so the box has no minimum: "auto", which reads 0px outside a flex row.
            expect(['auto', '0px'], `${kind} ${row}`).toContain(b.minW);
          }
        expect(small, 'buttons with words under 44').toEqual([]);
        // md and toolbar are exactly the touch height; nothing grows past it.
        expect([(await box(specimen(page, 'secondary', 'md'))).h, (await box(specimen(page, 'primary', 'md'))).h, (await box(specimen(page, 'secondary', 'toolbar'))).h]).toEqual([44, 44, 44]);
        const squares: Record<string, string> = {};
        for (const kind of ['refresh', 'edit', 'add', 'delete'] as const)
          for (const row of ['md', 'sm', 'toolbar'] as const) {
            const b = await box(iconSpecimen(page, kind, row));
            squares[`${kind} ${row}`] = `${b.w}x${b.h}`;
          }
        expect(squares).toEqual(Object.fromEntries(Object.keys(squares).map((k) => [k, '44x44'])));
        const dots: string[] = [];
        for (const asked of ['md', 'sm', 'toolbar'] as const) {
          const b = await box(threeDot(page, asked));
          dots.push(`${b.w}x${b.h}`);
        }
        expect(dots).toEqual(['44x44', '44x44', '44x44']);
        expect([(await box(specimen(page, 'secondary', 'xs'))).h, (await box(iconSpecimen(page, 'edit', 'xs'))).h], 'xs draws at its own height; its press reaches out').toEqual([24, 24]);
        // The glyph stays 12 x 12 inside the taller plate.
        const g = await box(specimen(page, 'primary', 'sm'));
        expect([g.glyph!.w, g.glyph!.h]).toEqual([12, 12]);
      });
    });
  }

/** A button in a place of its own (a footer, a notice, the floating button): its box, its label and its glyph. */
const parts = (b: Locator) =>
  b.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const label = el.querySelector<HTMLElement>('[data-btn-label]');
    const glyph = el.querySelector('[data-glyph-mark]')?.getBoundingClientRect();
    const l = label?.getBoundingClientRect();
    const round = (n: number) => Math.round(n * 10) / 10;
    return {
      w: round(r.width),
      h: round(r.height),
      right: r.right,
      labelW: l ? round(l.width) : -1,
      labelWhole: !!label && label.scrollWidth <= label.clientWidth && label.clientWidth > 0,
      glyph: glyph ? `${round(glyph.width)}x${round(glyph.height)}` : 'none',
      glyphInside: !!glyph && glyph.left >= r.left && glyph.right <= r.right && glyph.top >= r.top && glyph.bottom <= r.bottom,
      glyphCentred: !!glyph && Math.abs(glyph.left - r.left - (r.right - glyph.right)) <= 1,
    };
  });

// A dialog asks its buttons for no height: the footer's buttons are the kit's own md plates, 44 with a mouse at any
// width, a narrow window included, and 44 on a coarse pointer.
for (const [width, touch] of [[390, true], [390, false], [599, true], [600, false], [1350, false]] as const) {
  test.describe(`a dialog footer at ${width}${touch ? ' touch' : ' fine'}`, () => {
    test.use({ viewport: { width, height: 844 }, hasTouch: touch, isMobile: touch });

    test(`the primary carries the end glyph, Cancel does not, both the kit height, no label cut (${width})`, async ({ page }) => {
      await gotoHub(page, '/_kit?tab=overlays&open=confirm');
      const dialog = page.getByRole('alertdialog');
      const primary = dialog.getByRole('button', { name: overlays['confirm.action'], exact: true });
      const cancel = dialog.locator('[data-dialog-cancel]');
      const want = 44;
      await expect.poll(async () => (await parts(primary)).h).toBe(want); // after the dialog's opening scale settles
      const p = await parts(primary);
      const c = await parts(cancel);
      await expect(primary).toHaveAttribute('data-glyph', '');
      expect(await cancel.getAttribute('data-glyph')).toBeNull();
      expect([p.h, c.h], 'the primary and Cancel are one height').toEqual([want, want]);
      expect([p.glyph, p.glyphInside]).toEqual(['12x12', true]);
      expect([p.labelWhole, c.labelWhole], 'both labels whole').toEqual([true, true]);
    });
  });
}

test.describe('the Bots notice at 390', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  // The notice's Resume (a small glyph button) keeps its whole label; it wraps under the words.
  test('Resume shows its whole label beside its glyph', async ({ page }) => {
    await gotoHub(page, '/bots', { state: 'suspendedNotice' });
    // The button shows its short word; its name says which computer's Bots it resumes.
    const resume = page.getByRole('button', { name: bots['paused.resumeOn'].replace('{{name}}', 'atlas'), exact: true });
    await expect(resume.locator('[data-btn-label]')).toHaveText(bots['notice.resume']); // the whole visible label
    const p = await parts(resume);
    expect(p.labelW).toBeGreaterThan(40);
    expect(p.labelWhole).toBe(true);
    expect([p.glyph, p.glyphInside]).toEqual(['12x12', true]);
    expect(p.h, 'the touch minimum, the button\'s own').toBeGreaterThanOrEqual(44);
    expect(p.right).toBeLessThanOrEqual(390);
  });
});

test.describe('the phone\'s floating button', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('expanded: the primary plate 48 tall with its glyph; collapsed: 48 x 48, the glyph alone, same name, focus kept', async ({ page }) => {
    // A page whose floating button is its one accent (on Bots a waiting request takes the accent, and the button is grey).
    await gotoHub(page, '/schedules');
    const fab = page.locator('[data-hub-fab]').getByRole('button', { name: schedules['action.new'], exact: true });
    await expect.poll(async () => (await parts(fab)).h).toBe(48);
    const open = await parts(fab);
    await expect(fab).toHaveAttribute('data-variant', 'primary');
    expect([open.glyph, open.glyphInside, open.labelWhole]).toEqual(['12x12', true, true]);
    expect(await fab.evaluate((el) => getComputedStyle(el).clipPath), 'the plate is painted, never clipped').toBe('none');
    await fab.focus();
    // Scroll the content down so the floating button collapses.
    await page.evaluate(() => {
      const main = document.getElementById('hub-main')!;
      main.style.minBlockSize = '0';
      const pad = document.createElement('div');
      pad.style.blockSize = '3000px';
      main.appendChild(pad);
      main.scrollTop = 200;
      main.dispatchEvent(new Event('scroll'));
    });
    // The collapse is a transition: the button can reach 48 while its label and its padding are still closing, so wait for
    // the whole collapsed shape (48 wide, the label 0, the glyph in the middle), then read it once.
    await expect.poll(async () => { const c = await parts(fab); return [c.w, c.labelW, c.glyphCentred]; }).toEqual([48, 0, true]);
    const shut = await parts(fab);
    expect([shut.w, shut.h]).toEqual([48, 48]);
    expect([shut.glyph, shut.glyphInside, shut.glyphCentred], 'the glyph alone, in the middle').toEqual(['12x12', true, true]);
    expect(await fab.evaluate((el) => el.scrollWidth === el.clientWidth)).toBe(true);
    await expect(fab).toHaveAccessibleName(schedules['action.new']);
    expect(await fab.evaluate((el) => document.activeElement === el)).toBe(true);
  });
});
