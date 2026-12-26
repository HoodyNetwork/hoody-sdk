// Playwright: a StatusPill is a state as a dot (or an icon) and a word on one line, in the text font as written, never
// capitals, with no plate of its own; its word and its dot take the tone's ink and dot (ok, warn, bad, neutral). A Tag is
// metadata on a small tinted plate, in the same font: it may hold a name a person typed. Sizes and colours are read off the
// look's own tokens, so a new shade needs no change here. In both themes the words are 4.5:1 or more on what is under them,
// and wherever a page draws one (a Logs row, a computer's card, a TODO's state column) its words are whole and inside
// their place. (The file keeps its old name: the pill was once a tag in mono capitals.)
import { expect, test, type Locator, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import gallery from '../gallery/strings.en.json';
import pieces from '../gallery/kit3.strings.en.json';
import logs from '../../pages/logs/strings.en.json';
import todos from '../../pages/ai/auto/todos/List.strings.en.json';
import { links as aiLinks } from '../../pages/ai/links';
import { choosePresentation } from '@app/e2e-toolbar';

/** The tones a pill may take, as their tokens are named (--hx-tag-<role>-ink, -dot, -bg, -edge). */
const ROLES = ['ok', 'warn', 'bad', 'neutral'] as const;
type Role = (typeof ROLES)[number];

/** What the look's tokens say, resolved as the browser reports them. */
interface Look {
  height: number;
  family: string;
  size: string;
  weight: string;
  corner: string;
  tones: Record<Role, { ink: string; dot: string; bg: string; edge: string }>;
}

const lookOfPage = (page: Page): Promise<Look> =>
  page.evaluate((roles) => {
    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;block-size:var(--tag-h);font-family:var(--font-text);font-size:var(--fs-sm);font-weight:var(--fw-medium);border-radius:var(--r-1)';
    document.body.append(probe);
    const cs = getComputedStyle(probe);
    const color = (token: string) => {
      probe.style.color = `var(${token})`;
      return getComputedStyle(probe).color;
    };
    const out = {
      height: probe.getBoundingClientRect().height,
      family: cs.fontFamily,
      size: cs.fontSize,
      weight: cs.fontWeight,
      corner: cs.borderTopLeftRadius,
      tones: Object.fromEntries(roles.map((r) => [r, { ink: color(`--hx-tag-${r}-ink`), dot: color(`--hx-tag-${r}-dot`), bg: color(`--hx-tag-${r}-bg`), edge: color(`--hx-tag-${r}-edge`) }])),
    };
    probe.remove();
    return out as Look;
  }, ROLES);

interface Read {
  text: string;
  height: number;
  corner: string;
  family: string;
  size: string;
  transform: string;
  weight: string;
  tracking: string;
  padStart: string;
  padEnd: string;
  borderWidth: string;
  fill: string;
  edge: string;
  ink: string;
  /** Contrast of the words against what is painted under them: the tag's own fill, laid over the page. */
  contrast: number;
  /** The words fit: nothing is clipped inside the tag. */
  fits: boolean;
  /** No ancestor that hides its overflow (a table cell, a list column) cuts the tag. */
  uncut: boolean;
  /** The dot (null when the tag has none): its size and colour. */
  dot: { w: number; h: number; fill: string } | null;
  /** An icon is drawn beside the words. */
  icon: boolean;
}

/** The tags whose words are `texts`, looked for inside `scope` (a selector; the page's main area by default). */
async function readTags(page: Page, texts: string[], scope = '#hub-main'): Promise<Read[]> {
  return page.evaluate(([want, within]) => {
    const probe = document.createElement('span');
    document.body.append(probe);
    const rgba = (c: string): [number, number, number, number] => {
      probe.style.color = '';
      probe.style.color = c;
      const m = /rgba?\(([^)]+)\)/.exec(getComputedStyle(probe).color);
      const p = (m?.[1] ?? '0,0,0').split(/[ ,/]+/).filter(Boolean).map(Number);
      return [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0, p[3] ?? 1];
    };
    const over = (top: number[], under: number[]) => [0, 1, 2].map((i) => top[i]! * top[3]! + under[i]! * (1 - top[3]!)).concat(1);
    const lum = (c: number[]) => {
      const f = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(c[0]!) + 0.7152 * f(c[1]!) + 0.0722 * f(c[2]!);
    };
    const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
    /** What is painted under an element: its ancestors' backgrounds, bottom up. */
    const ground = (el: Element) => {
      const stack: string[] = [];
      for (let e: Element | null = el.parentElement; e; e = e.parentElement) stack.push(getComputedStyle(e).backgroundColor);
      let c = [255, 255, 255, 1];
      for (const b of stack.reverse()) c = over(rgba(b), c);
      return c;
    };
    const out: Read[] = [];
    const all = [...document.querySelectorAll<HTMLElement>(`${within} span`)];
    for (const text of want) {
      // The tag: the innermost drawn flex span whose words are `text` (a page's own wrapper around it may match too).
      const hits = all.filter((e) => (e.textContent ?? '').trim() === text && e.getBoundingClientRect().height > 0 && getComputedStyle(e).display.includes('flex'));
      const el = hits.find((e) => !hits.some((o) => o !== e && e.contains(o)));
      if (!el) { out.push({ text, height: 0, dot: null } as Read); continue; }
      const cs = getComputedStyle(el);
      const fill = over(rgba(cs.backgroundColor), ground(el));
      const dotEl = [...el.children].find((c) => c.getAttribute('aria-hidden') === 'true' && c.tagName === 'SPAN') as HTMLElement | undefined;
      const r = dotEl?.getBoundingClientRect();
      out.push({
        text,
        height: el.getBoundingClientRect().height,
        corner: cs.borderTopLeftRadius,
        family: cs.fontFamily,
        size: cs.fontSize,
        transform: cs.textTransform,
        weight: cs.fontWeight,
        tracking: cs.letterSpacing,
        padStart: cs.paddingInlineStart,
        padEnd: cs.paddingInlineEnd,
        borderWidth: cs.borderTopWidth,
        fill: cs.backgroundColor,
        edge: cs.borderTopColor,
        ink: cs.color,
        contrast: ratio(over(rgba(cs.color), fill), fill),
        fits: el.scrollWidth <= el.clientWidth + 0.5,
        uncut: (() => {
          const box = el.getBoundingClientRect();
          for (let e: Element | null = el.parentElement; e; e = e.parentElement) {
            const o = getComputedStyle(e);
            if (!/hidden|clip/.test(o.overflowX)) continue;
            const c = e.getBoundingClientRect();
            if (box.left < c.left - 0.5 || box.right > c.right + 0.5) return false;
          }
          return true;
        })(),
        dot: dotEl && r ? { w: r.width, h: r.height, fill: getComputedStyle(dotEl).backgroundColor } : null,
        icon: (el.querySelector(':scope > svg')?.getBoundingClientRect().width ?? 0) > 0,
      });
    }
    probe.remove();
    return out;
  }, [texts, scope] as const);
}

/** The words of a pill or a tag: one line of the text font as written, readable, whole, and not cut by its place. */
function expectWords(r: Read, look: Look, at: string): void {
  expect.soft(r.height, `${at}: drawn, one line tall`).toBe(look.height);
  expect.soft(r.family, `${at}: the text font`).toBe(look.family);
  expect.soft([r.size, r.weight], `${at}: the small text size, medium`).toEqual([look.size, look.weight]);
  expect.soft([r.transform, r.tracking], `${at}: as written`).toEqual(['none', 'normal']);
  expect.soft(r.contrast, `${at}: words on what is under them`).toBeGreaterThanOrEqual(4.5);
  expect.soft(r.fits, `${at}: the words fit`).toBe(true);
  expect.soft(r.uncut, `${at}: not cut by its cell or column`).toBe(true);
}

/** A pill: words with no plate, in the tone's ink, and the tone's dot (6 px), or an icon in its place. */
function expectPill(r: Read, look: Look, role: Role | 'accent', dot: boolean, at: string): void {
  expectWords(r, look, at);
  expect.soft([r.fill, r.borderWidth, r.padStart, r.padEnd], `${at}: no plate of its own`).toEqual(['rgba(0, 0, 0, 0)', '0px', '0px', '0px']);
  expect.soft([r.dot !== null, r.icon], `${at}: ${dot ? 'a dot, no icon' : 'an icon, no dot'}`).toEqual([dot, !dot]);
  if (r.dot) expect.soft([r.dot.w, r.dot.h], `${at}: a 6 px dot`).toEqual([6, 6]);
  if (role === 'accent') return;
  expect.soft(r.ink, `${at}: the ${role} ink`).toBe(look.tones[role].ink);
  if (r.dot) expect.soft(r.dot.fill, `${at}: the ${role} dot`).toBe(look.tones[role].dot);
}

/** The gallery's samples: words, tone, and whether a dot stands before them (Degraded carries an icon instead). */
const PILLS: [string, Role | 'accent', boolean][] = [
  [gallery['pill.neutral'], 'neutral', true],
  [gallery['pill.ok'], 'ok', true],
  [gallery['pill.danger'], 'bad', true],
  [gallery['pill.info'], 'neutral', true],
  [gallery['pill.accent'], 'accent', true],
  [gallery['pill.warn'], 'warn', false],
];

/** Every outcome word drawn in the Logs rows: the row's level, and whether the word is whole and inside its row. */
const rowOutcomes = (page: Page, words: string[]) =>
  page.evaluate((want) => {
    const out: { key: string; text: string; level: string; fits: boolean; inside: boolean }[] = [];
    for (const row of document.querySelectorAll<HTMLElement>('#hub-main button[data-key]')) {
      const box = row.getBoundingClientRect();
      const pill = [...row.querySelectorAll('span')].find((e) => want.includes((e.textContent ?? '').trim()) && getComputedStyle(e).display.includes('flex'));
      const r = pill?.getBoundingClientRect();
      out.push({
        key: row.dataset.key ?? '',
        text: (pill?.textContent ?? '').trim(),
        level: row.dataset.level ?? '',
        fits: !pill || pill.scrollWidth <= pill.clientWidth + 0.5,
        inside: !r || (r.left >= box.left - 0.5 && r.right <= box.right + 0.5 && r.top >= box.top - 0.5 && r.bottom <= box.bottom + 0.5),
      });
    }
    return out;
  }, words);

/** rowOutcomes() of every loaded row. The list draws only the rows in view and a few around them, so it is read from the
 *  top to the end, most of a screen at a time; a row met twice counts once. */
async function allRowOutcomes(page: Page, words: string[]) {
  const list = page.getByRole('region', { name: logs.list, exact: true });
  await expect(list.locator('button[data-key]').first()).toBeVisible(); // reason: the first drawn row means the list is up
  const seen = new Map<string, Awaited<ReturnType<typeof rowOutcomes>>[number]>();
  for (let more = true; more; ) {
    for (const row of await rowOutcomes(page, words)) seen.set(row.key, row);
    more = await list.evaluate(async (el) => {
      const from = el.scrollTop;
      el.scrollTop = from + el.clientHeight * 0.8;
      for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r));
      return el.scrollTop > from + 1;
    });
  }
  expect(seen.size, 'every loaded row was read').toBe(Number(await list.getAttribute('data-rows')));
  return [...seen.values()];
}

for (const theme of ['light', 'dark'] as const) {
  // The default look, and the base look every other one is built on.
  for (const style of ['studio', 'hoody'] as const) {
    test(`a StatusPill is a dot or an icon and its word in the tone's ink (${style}, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width: 1350, height: 900 });
      await gotoHub(page, '/_kit?tab=data', { theme, look: style });
      await expect(page.getByText(gallery['pill.ok'], { exact: true }).first()).toBeVisible(); // reason: Healthy is also a Facts value on this tab; either drawn means the tab is up
      const look = await lookOfPage(page);
      const rows = await readTags(page, PILLS.map(([t]) => t));
      for (const [i, [text, role, dot]] of PILLS.entries()) expectPill(rows[i]!, look, role, dot, `${style} ${theme} ${text}`);
      // The tones say different things, so no two of them may look the same.
      expect(new Set(ROLES.map((r) => look.tones[r].ink)).size, `${style} ${theme}: each tone has its own ink`).toBe(ROLES.length);
    });

    test(`a Tag is a small tinted plate in the text font, never capitals (${style}, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width: 1350, height: 900 });
      await gotoHub(page, '/_kit?tab=pieces', { theme, look: style });
      await expect(page.getByText(pieces['tag.plain'], { exact: true }).first()).toBeVisible(); // reason: Included is on several plan cards; one drawn means the tab is up
      const look = await lookOfPage(page);
      const [plain, accent] = await readTags(page, [pieces['tag.plain'], pieces['plan.next']]);
      for (const r of [plain!, accent!]) {
        const at = `${style} ${theme} ${r.text}`;
        expectWords(r, look, at);
        expect.soft([r.corner, r.borderWidth], `${at}: a framed plate`).toEqual([look.corner, '1px']);
        expect.soft(r.padStart, `${at}: the same room on both sides`).toBe(r.padEnd);
        expect.soft(parseFloat(r.padStart), `${at}: the words stand clear of the frame`).toBeGreaterThanOrEqual(4);
      }
      const { bg, edge, ink } = look.tones.neutral;
      expect([plain!.fill, plain!.edge, plain!.ink], `${style} ${theme}: the neutral plate, frame and ink`).toEqual([bg, edge, ink]);
    });
  }

  for (const width of [1350, 2400, 390]) {
    test(`a failed Logs row says Failed, whole and inside its row, at ${width} (${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoHub(page, '/logs?src=everything&sev=failed', { theme });
      await expect(page.locator('#hub-main button[data-key]').getByText(logs['out.failed'], { exact: true }).first()).toBeVisible(); // reason: every failed row carries it; the first drawn means the list is up
      const [r] = await readTags(page, [logs['out.failed']], '#hub-main button[data-key]');
      expectPill(r!, await lookOfPage(page), 'bad', true, `${theme} ${width} Failed`);
      const rows = await rowOutcomes(page, [logs['out.failed']]);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.filter((x) => x.text !== logs['out.failed'] || x.level !== 'danger'), `${theme} ${width}: a row of the Failed list that does not say so`).toEqual([]);
      expect(rows.filter((x) => !x.fits || !x.inside), `${theme} ${width}: a word cut or past its row`).toEqual([]);
    });

    // The Failed list holds one outcome only, so this list (every severity) proves each outcome the default fixture serves
    // is drawn, the widest ("Too many requests") among them, and then checks each one's geometry. Problem (another 4xx)
    // and Turned away (a script's) are not in the default fixture. A row that went well says nothing: its word would stand
    // on nearly every line.
    test(`every Logs problem the fixture serves is said whole inside its row, a good row says nothing, at ${width} (${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoHub(page, '/logs?src=everything', { theme });
      const want = [logs['out.notFound'], logs['out.tooMany'], logs['out.failed'], logs['out.refused']];
      const rows = await allRowOutcomes(page, [...want, logs['out.ok'], logs['out.problem'], logs['out.turned']]);
      expect([...new Set(rows.map((x) => x.text).filter(Boolean))].sort(), `${theme} ${width}: the words in the list`).toEqual([...want].sort());
      const good = rows.filter((x) => x.level === 'ok' || x.level === 'neutral');
      expect(good.length, `${theme} ${width}: the list holds rows that went well`).toBeGreaterThan(0);
      expect(good.filter((x) => x.text), `${theme} ${width}: a good row that carries a word`).toEqual([]);
      expect(rows.filter((x) => (x.level === 'danger' || x.level === 'warn') && !x.text), `${theme} ${width}: a problem row that says nothing`).toEqual([]);
      expect(rows.filter((x) => !x.fits || !x.inside), `${theme} ${width}: a word cut or past its row`).toEqual([]);
    });
  }

  test(`the Computers cards' state is the StatusPill: ok for running, bad for failed (${theme})`, async ({ page }) => {
    await page.setViewportSize({ width: 1350, height: 1000 });
    await gotoHub(page, '/computers', { theme });
    await choosePresentation(page.locator('#hub-main'), 'cards');
    const look = await lookOfPage(page);
    const state = (name: string, tone: string): Locator => page.getByRole('article', { name, exact: true }).locator(`[data-tone="${tone}"]`);
    for (const [name, tone, role] of [['atlas', 'run', 'ok'], ['ember', 'fail', 'bad']] as const) {
      const at = state(name, tone);
      await expect(at).toBeVisible({ timeout: 15_000 });
      await at.evaluate((e, n) => e.setAttribute('data-d12-card', n), name);
      const [r] = await readTags(page, [(await at.textContent())!.trim()], `[data-d12-card="${name}"]`);
      expectPill(r!, look, role, true, `${theme} ${name} card`);
    }
  });

  for (const width of [1350, 390]) {
    test(`a TODO's Waiting state keeps its whole words in its column, one proposed run or several, at ${width} (${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoHub(page, `${aiLinks.todos}?tab=waiting`, { theme });
      const two = todos['waiting.proposals_other'].replace('{{count}}', '2');
      await expect(page.getByText(two, { exact: true })).toBeVisible({ timeout: 20_000 });
      const look = await lookOfPage(page);
      for (const r of await readTags(page, [two, todos['tab.waiting']])) expectPill(r, look, 'warn', true, `${theme} ${width} ${r.text}`);
      // The other supported words, one run and the longest count, set in the same tag in its cell: whole and uncut too.
      const one = todos['waiting.proposals_one'];
      const many = todos['waiting.proposals_other'].replace('{{count}}', '99');
      for (const words of [one, many]) {
        await page.getByText(two, { exact: true }).evaluate((e, w) => { e.setAttribute('data-d12-words', ''); (e.lastChild as Text).data = w; }, words);
        const [r] = await readTags(page, [words]);
        expectPill(r!, look, 'warn', true, `${theme} ${width} ${words}`);
        await page.locator('[data-d12-words]').evaluate((e, w) => { (e.lastChild as Text).data = w; }, two);
      }
    });
  }
}
