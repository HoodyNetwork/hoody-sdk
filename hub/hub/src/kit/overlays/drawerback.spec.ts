// Playwright: a drawer's head is one grid of fixed slots, [leading | title, subtitle | actions, ×], at every width. For
// every drawer the kit gallery opens by its link and the page drawers below (with and without a way back), at 1440 and
// 1024 (mouse) and 390 (touch, a coarse pointer), measured in the page:
// - at most one back-looking control (an arrow or a chevron pointing back): never a closing arrow and a back control
//   together; a drawer with a way back shows it as the leading control and closes with its ×, a phone too;
// - the leading control's centre is the title line's centre (within 1 px), and so is the × (when drawn);
// - the title and the subtitle start at one edge (within 1 px), the subtitle right under the title's line on every
//   pointer (the 44 px touch controls overhang the title row, they do not stretch it);
// - what the head, the body and the foot hold starts and ends on one line as a person sees it (never padding against padding:
//   the body keeps a scroll bar's room beside its own), and stays there when the body starts to scroll. What is DRAWN first
//   in the head (the leading arrow's stroke, else the title) and the ×'s stroke stand on those lines (within 1 px);
// - every child of the head stays inside the head (the icon boxes may hang into its padding, their strokes never), and
//   no two overlap.
// Values come from the page (no length pinned here).
import { expect, type Page } from '@playwright/test';
import { gotoHub, test } from '@app/e2e';
import gallery from '../gallery/overlays.strings.en.json';
import bots from '../../pages/bots/strings.en.json';
import keys from '../../pages/keys/strings.en.json';
import schedules from '../../pages/schedules/strings.en.json';
import pick from '../pickers/ModelPick.strings.en.json';
import strings from './strings.en.json';

interface Panel {
  name: string;
  path: string;
  /** Opens the panel after the load (none: the path opens it). */
  open?: (page: Page) => Promise<void>;
  /** The way back's name, when the panel has one. */
  back?: string;
}

const GALLERY = ['drawer-sm', 'drawer-md', 'drawer-lg', 'drawer-dirty', 'drawer-pending', 'drawer-busy', 'drawer-sub', 'drawer-setup'];

const newSchedule = (page: Page) => page.getByRole('button', { name: schedules['action.new'] }).first().click(); // the toolbar's; an empty state's shares the name

const PANELS: Panel[] = [
  ...GALLERY.map((open) => ({ name: `gallery ${open}`, path: `/_kit?tab=overlays&open=${open}`, ...(open === 'drawer-sub' ? { back: gallery['drawer.sub.back'] } : {}) })),
  { name: 'New schedule', path: '/schedules', open: newSchedule },
  { name: 'New Bot', path: '/bots?drawer=new&initial=c-atlas' },
  {
    name: 'New Bot model chooser',
    path: '/bots?drawer=new&initial=c-atlas',
    open: (page) => page.getByRole('dialog').getByRole('button', { name: pick['row.more'] }).click(),
    back: bots['newBot.model.back'],
  },
  { name: 'New key', path: '/keys', open: (page) => page.getByRole('button', { name: keys['action.new'], exact: true }).click() },
];

// The kit's two back-pointing glyphs (icons.tsx: arrow-left, chevron-left).
const BACK_GLYPHS = ['M20 12H4M11 5l-7 7 7 7', 'm15 5-7 7 7 7'];

interface Box {
  name: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface Read {
  backLooking: string[];
  lead: Box | null;
  close: Box | null;
  title: Box;
  subtitle: Box | null;
  kids: Box[];
  leadGlyph: Box | null;
  closeGlyph: Box | null;
  head: { top: number; bottom: number };
  content: { left: number; right: number; top: number; bottom: number };
  /** The body holds sections (PanelSections). */
  sections: boolean;
  bodyContentLeft: number;
  bodyContentRight: number;
}

async function read(page: Page): Promise<Read> {
  // The drawer's own head: the first header in it (a section in the body may have its own).
  const head = page.getByRole('dialog').last().locator('header').first(); // the top dialog; its own head comes before any header in its body
  await expect(head).toBeVisible();
  await expect(page.locator('[data-entering]'), 'the drawer has finished sliding in').toHaveCount(0);
  return head.evaluate(
    (head, { glyphs, closeName }) => {
      const box = (e: Element, name = ''): Box => {
        const r = e.getBoundingClientRect();
        return { name: name || (e.getAttribute('aria-label') ?? e.textContent ?? e.tagName).slice(0, 40), left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      };
      const px = (v: string) => parseFloat(v) || 0;
      const cs = getComputedStyle(head);
      const heading = head.querySelector('h1, h2, h3, h4')!;
      const buttons = [...head.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 0);
      const backLooking = buttons
        .filter((b) => [...b.querySelectorAll('svg path')].some((p) => glyphs.includes(p.getAttribute('d') ?? '')) || /^\s*[‹←]/.test(b.textContent ?? ''))
        .map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '');
      // The leading control: a button before the title in the head's order.
      const lead = buttons.find((b) => b.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING) ?? null;
      const close = buttons.find((b) => b.getAttribute('aria-label') === closeName && (heading.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)) ?? null;
      const sub = heading.nextElementSibling?.tagName === 'P' ? heading.nextElementSibling : null;
      const r = head.getBoundingClientRect();
      const body = head.parentElement!.querySelector('[data-drawer-body]')!;
      const bcs = getComputedStyle(body);
      const glyph = (b: Element | null) => {
        const path = b?.querySelector('svg path');
        return path ? box(path, 'glyph') : null;
      };
      return {
        backLooking,
        leadGlyph: glyph(lead),
        closeGlyph: glyph(close),
        head: { top: r.top, bottom: r.bottom },
        lead: lead ? box(lead) : null,
        close: close ? box(close) : null,
        title: box(heading),
        subtitle: sub ? box(sub) : null,
        kids: [...head.children].filter((k) => k.getBoundingClientRect().width > 0).map((k) => box(k)),
        content: { left: r.left + px(cs.paddingLeft), right: r.right - px(cs.paddingRight), top: r.top + px(cs.paddingTop), bottom: r.bottom - px(cs.paddingBottom) },
        // A body of sections has no edge of its own (its content column has it), so there is nothing to compare.
        sections: body.querySelector(':scope > [data-panel-sections]') !== null,
        bodyContentLeft: body.getBoundingClientRect().left + body.clientLeft + px(bcs.paddingLeft),
        bodyContentRight: body.getBoundingClientRect().left + body.clientLeft + body.clientWidth - px(bcs.paddingRight),
      };
    },
    { glyphs: BACK_GLYPHS, closeName: strings.close },
  );
}

const mid = (b: Box) => (b.top + b.bottom) / 2;

function check(r: Read, p: Panel): void {
  expect(r.backLooking.length, `at most one back-looking control (${r.backLooking.join(' | ')})`).toBeLessThanOrEqual(1);
  if (p.back) {
    expect(r.backLooking, 'the way back is the one back-looking control').toEqual([p.back]);
    expect(r.lead?.name, 'the way back is the leading control').toBe(p.back);
    expect(r.close, 'a drawer with a way back closes with its ×').not.toBeNull();
  }
  if (r.lead) expect(Math.abs(mid(r.lead) - mid(r.title)), 'the leading control is centred on the title line').toBeLessThanOrEqual(1);
  if (r.close) expect(Math.abs(mid(r.close) - mid(r.title)), 'the × is centred on the title line').toBeLessThanOrEqual(1);
  if (r.subtitle) {
    expect(Math.abs(r.subtitle.left - r.title.left), 'the subtitle starts where the title starts').toBeLessThanOrEqual(1);
    expect(Math.abs(r.subtitle.top - r.title.bottom), "the subtitle sits right under the title's line").toBeLessThanOrEqual(1);
  }
  if (!r.sections) {
    expect(Math.abs(r.content.left - r.bodyContentLeft), 'the head and the body start on one line').toBeLessThanOrEqual(1);
    expect(Math.abs(r.content.right - r.bodyContentRight), 'the head and the body end on one line').toBeLessThanOrEqual(1);
    const firstDrawn = r.leadGlyph ? r.leadGlyph.left : r.title.left;
    expect(Math.abs(firstDrawn - r.bodyContentLeft), "the head's first drawn edge is the body's").toBeLessThanOrEqual(1);
    if (r.closeGlyph) expect(Math.abs(r.closeGlyph.right - r.bodyContentRight), "the ×'s stroke ends where the body does").toBeLessThanOrEqual(1);
  }
  const hangs = new Set([r.lead?.name, r.close?.name].filter(Boolean));
  for (const k of r.kids) {
    expect(k.top, `${k.name} stays inside the head`).toBeGreaterThanOrEqual(r.head.top - 0.5);
    expect(k.bottom, `${k.name} stays inside the head`).toBeLessThanOrEqual(r.head.bottom + 0.5);
    if (hangs.has(k.name) || (r.close && k.right >= r.close.right - 0.5)) continue; // an icon box hangs into the padding by its glyph's inset
    expect(k.left, `${k.name} stays inside the head's padding`).toBeGreaterThanOrEqual(r.content.left - 0.5);
    expect(k.right, `${k.name} stays inside the head's padding`).toBeLessThanOrEqual(r.content.right + 0.5);
  }
  for (const g of [r.leadGlyph, r.closeGlyph]) {
    if (!g) continue;
    expect(g.left, 'a stroke stays inside the padding').toBeGreaterThanOrEqual(r.content.left - 1);
    expect(g.right, 'a stroke stays inside the padding').toBeLessThanOrEqual(r.content.right + 1);
  }
  for (const [i, a] of r.kids.entries())
    for (const b of r.kids.slice(i + 1)) {
      const apart = a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5;
      expect(apart, `${a.name} and ${b.name} do not overlap`).toBe(true);
    }
}

for (const p of PANELS) {
  for (const width of [1440, 1024])
    test(`${p.name}, ${width}: the head's slots line up`, async ({ hubPage: page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoHub(page, p.path);
      await p.open?.(page);
      check(await read(page), p);
    });

  test(`${p.name}, 390 touch: the head's slots line up`, async ({ hubPageCoarse: page }) => {
    await gotoHub(page, p.path);
    await p.open?.(page);
    check(await read(page), p);
  });
}

// The same drawer in a tall window (nothing to scroll) and in a low one (the body scrolls): the edges measured from the
// drawer's own end, as drawn: the ×'s stroke, the widest thing in the body, the last button of the foot.
async function edges(page: Page) {
  const head = page.getByRole('dialog').last().locator('header').first(); // as in read(): the top dialog's own head
  await expect(head).toBeVisible();
  await expect(page.locator('[data-entering]'), 'the drawer has finished sliding in').toHaveCount(0);
  return head.evaluate((h, closeName) => {
    const card = h.parentElement!;
    const body = card.querySelector('[data-drawer-body]')!;
    const foot = card.querySelector('footer')!;
    const end = card.getBoundingClientRect().right;
    const from = (x: number) => Math.round((end - x) * 100) / 100;
    const close = [...h.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === closeName)!;
    const drawn = [...body.querySelectorAll('*')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 1 && r.height > 1);
    const buttons = [...foot.querySelectorAll('button')].map((b) => b.getBoundingClientRect()).filter((r) => r.width > 0);
    // On a phone the whole drawer scrolls, not its body.
    const scrollers = [body, card, ...(card.parentElement ? [card.parentElement] : [])];
    return {
      scrolls: scrollers.some((e) => e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)),
      head: from(close.querySelector('svg path')!.getBoundingClientRect().right),
      body: from(Math.max(...drawn.map((r) => r.right))),
      foot: from(Math.max(...buttons.map((r) => r.right))),
    };
  }, strings.close);
}
for (const width of [1440, 390])
  test(`head, body and foot end on one line at ${width}, with a scroll bar and without one`, async ({ hubPage: page }) => {
    const seen: Awaited<ReturnType<typeof edges>>[] = [];
    for (const height of [1000, width === 390 ? 300 : 420]) {
      await page.setViewportSize({ width, height });
      await gotoHub(page, '/_kit?tab=overlays&open=drawer-md');
      seen.push(await edges(page));
    }
    test.info().annotations.push({ type: `edges at ${width}, px from the drawer's end`, description: JSON.stringify(seen) });
    expect(seen.map((x) => x.scrolls), 'nothing to scroll in the tall window, something in the low one').toEqual([false, true]);
    // A phone has the way out at the start of the head, so there the body and the foot make the line.
    const places = width === 390 ? (['body', 'foot'] as const) : (['head', 'body', 'foot'] as const);
    const line = seen[0]![places[0]];
    for (const x of seen) for (const place of places) expect(Math.abs(x[place] - line), `${place}, scrolls: ${x.scrolls}`).toBeLessThanOrEqual(1);
  });
