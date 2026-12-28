// Playwright: room in a line. A text may not break into more lines, or be cut, while its neighbour in the same line keeps
// more free room than the text needs (two equal halves around a short and a long text do that), and a number never
// stands on another line than its unit. The rule is app/e2e-room.ts; it is proven on small made-up lines first, then it
// reads real pages at four widths in English, German (long words) and Arabic (right to left).
import { expect, test, type Page } from '@playwright/test';
import { crampedTexts, gotoHub, hubUrl, partedUnits, roomProblems } from '@app/e2e';

const LONG = 'Plus · Detroit · 3 vCPU · 6 GB';
const line = (style: string, ...items: string[]): string => `<div class="line" style="width:300px;column-gap:8px;${style}">${items.map((x) => (x.startsWith('<') ? x : `<div>${x}</div>`)).join('')}</div>`;
const HALVES = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));';
const CARD = '<div style="border:1px solid #888;padding:4px">';

/** Small lines with the answer the rule must give: how many cramped texts it finds in each. */
const LINES: readonly { what: string; html: string; found: number }[] = [
  { what: 'two equal halves, a short text beside a long one', html: line(HALVES, 'Lab', LONG), found: 1 },
  // Two letters: Arabic comes from whatever font the computer has, so a longer word can be too wide for the case.
  { what: 'the same, right to left', html: `<div dir="rtl">${line(HALVES, 'أب', LONG)}</div>`, found: 1 },
  { what: 'two equal halves that cut the long text', html: line(HALVES, 'Lab', `<div style="overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${LONG}</div>`), found: 1 },
  { what: 'a text held to a third of an empty line', html: line('display:flex;', `<div style="max-width:33%">${LONG}</div>`), found: 1 },
  { what: 'each side takes what it needs', html: line('display:flex;justify-content:space-between;', 'Lab', LONG), found: 0 },
  { what: 'both texts are too long for the line', html: line(HALVES, `${LONG} · ${LONG}`, `${LONG} · ${LONG}`), found: 0 },
  { what: 'two cards side by side: they share a size, not a line', html: line(HALVES, `${CARD}Lab</div>`, `${CARD}${LONG}</div>`), found: 0 },
  { what: 'a column whose second row needs the room', html: line(HALVES, 'Lab', LONG, 'Acme client north', 'Lab'), found: 0 },
  { what: 'a wide field with room, over two columns that have none', html: line('display:grid;grid-template-columns:repeat(3,minmax(0,1fr));', 'Acme client north', 'Acme client', 'Acme client', `<div style="grid-column:2/4">Lab</div>`), found: 0 },
  {
    what: 'rows on shared columns, one of them needs the room',
    html: `<div style="width:300px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr))">${['Lab', 'Acme client north'].map((x) => `<div style="display:grid;grid-column:1/-1;grid-template-columns:subgrid"><div>${x}</div><div>${LONG}</div></div>`).join('')}</div>`,
    found: 0,
  },
];

test('the rule finds a line that wastes its room, and no other', async ({ page }) => {
  for (const { what, html, found } of LINES) {
    // Letters of one width: the made-up lines measure the same with every computer's own fonts.
    await page.setContent(`<!doctype html><html><head><style>body{margin:8px;font:14px/20px monospace}</style></head><body><main id="root">${html}</main></body></html>`);
    const got = await page.evaluate(crampedTexts, '#root');
    expect(got, `${what}: ${JSON.stringify(got)}`).toHaveLength(found);
  }
});

test('a number and its unit on two lines are found, and a no-break space keeps them together', async ({ page }) => {
  const box = (text: string): string => `<!doctype html><html><body style="font:14px/20px monospace"><main id="root"><div style="width:8ch">${text}</div></main></body></html>`;
  await page.setContent(box('Memory 6 GB'));
  expect(await page.evaluate(partedUnits, '#root')).toEqual(['Memory 6 GB']);
  await page.setContent(box('Memory 6\u00a0GB'));
  expect(await page.evaluate(partedUnits, '#root')).toEqual([]);
});

const WIDTHS = [390, 1024, 1440, 1800] as const;
/** The first page of a row is opened by itself, so it reads its own sample data: Computers with all its cards, the market
 *  with all its servers. */
const PAGES = [
  ['/computers', '/computers/servers', '/computers/projects', '/home'],
  ['/market', '/domains', '/referrals', '/billing'],
  ['/keys', '/scripts', '/schedules', '/support', '/guide'],
  ['/ai', '/ai/models', '/bots', '/feed'],
] as const;

/** Kept on purpose: the values of a settings group stand in one column of a fixed width, so they start on one edge down
 *  the page (kit/forms/SettingGroup.module.css). A long sentence there may break beside a short name. */
const FIXED_COLUMN = 'SettingGroup-module__row';

/** Opens the Hub in a language: `?lang=` holds for this load. A cold server can miss the translation once, so it tries again. */
async function openIn(page: Page, path: string, lang: string): Promise<void> {
  if (lang === 'en') return gotoHub(page, path);
  for (let load = 0; load < 3; load++) {
    if (load === 0) await page.goto(hubUrl(path).replace('/?', `/?lang=${lang}&`));
    else await page.reload();
    await page.locator('#hub-main').waitFor();
    if ((await page.evaluate(() => document.documentElement.lang)) === lang) return;
  }
  throw new Error(`the Hub did not come up in ${lang}`);
}

/** The page that shows a path, where its name is not the path's first part. */
const SHOWN_BY: Readonly<Record<string, string>> = { '/market': 'billing' };

/** Waits until the page of `path` stands: it is the shown one, nothing in it is loading, it is more than a bare header, and
 *  three looks in a row find the same number of elements. A page still loading has no text to judge, so it would pass.
 *  A figure in the header (the wallet's) may still be reading: it stands on its own plate, outside the lines judged here. */
async function stands(page: Page, path: string): Promise<void> {
  let last = 0;
  let same = 0;
  await expect
    .poll(async () => {
      const now = await page.evaluate((id) => {
        const slot = document.querySelector('#hub-main > [data-hub-page]:not([data-hub-page-hidden])');
        if (!slot || slot.getAttribute('data-hub-page') !== id || slot.querySelector('[data-page-loading], [aria-busy="true"]:not([data-header-readout])')) return 0;
        return slot.querySelectorAll('*').length;
      }, SHOWN_BY[path] ?? path.split('/')[1]);
      same = now > 30 && now === last ? same + 1 : 0;
      last = now;
      return same >= 2;
    }, { message: `${path} is drawn`, timeout: 60_000, intervals: [500] })
    .toBe(true);
}

for (const lang of ['en', 'de', 'ar'] as const)
  for (const paths of PAGES)
    test(`no text breaks or is cut beside free room: ${paths.join(', ')} (${lang})`, async ({ page }) => {
      test.setTimeout(300_000);
      for (const [i, path] of paths.entries()) {
        if (i === 0) await openIn(page, path, lang);
        else await page.evaluate((p) => { location.hash = `#${p}`; }, path);
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 });
          await stands(page, path);
          // Asked again for a moment: a width just set may still move a line.
          await expect
            .poll(async () => {
              const { cramped, parted } = await roomProblems(page, '#hub-main');
              return { cramped: cramped.filter((x) => !x.line.includes(FIXED_COLUMN)), parted };
            }, { message: `${path} at ${width} (${lang})`, timeout: 20_000 })
            .toEqual({ cramped: [], parted: [] });
        }
      }
    });

for (const lang of ['en', 'de', 'ar'] as const)
  test(`the phone's More menu gives a long name the room beside it (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await openIn(page, '/keys', lang);
    await page.locator('[data-hub-tabbar] button[aria-expanded]').click();
    await page.locator('nav[class*="Sidebar-module__drawer"]').waitFor();
    await expect.poll(() => roomProblems(page, 'body')).toEqual({ cramped: [], parted: [] });
  });
