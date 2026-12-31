// Playwright: how the pages look when they are drawn, counted. Every page's most used views are opened in the sample
// world and measured (scripts/lint/page-look.measure.js: edges of rows and bars, gaps, heights, cut and broken text, what
// floats, empty panes); each count is held to scripts/lint/page-look.baseline.json, which may only get shorter. The views
// stand in page-look.views.json (an empty list: the address only leads to another page, or the page isn't shown yet); a
// page that isn't in it, a new one, is measured in its first state, with nothing allowed.
// A red names the view, the rule, the part that draws it (file and class) and what was measured. Repair the shared part, or
// the page; when a count fell, lower the list: run this file with PAGE_LOOK_OUT=DIR, then
// node scripts/lint/page-look.cjs DIR --lower.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { LOADING, actShot } from '../../../scripts/shots-act';
import { loadShots } from '../../../scripts/shots-lib';

const HUB = path.resolve(__dirname, '..', '..', '..');
const LINT = path.join(HUB, 'scripts', 'lint');
interface Measured { size: [number, number]; facts: { rows: { names: string[] }[] }; faults: { kind: string; cause: string; px: number; note: string; text: string; region: string; n: number }[] }
type Rows = Record<string, Record<string, number>>;
interface PageLook {
  count: (list: { place: string; measured: Measured }[]) => Rows;
  found: (m: Measured) => [rule: string, part: string, n: number, words: string][];
  /** The menu and the top bar, counted once, from Home. */
  framePart: (place: string, m: Measured) => { place: string; measured: Measured }[];
  /** What the rows of each view are called: other names, another sample. */
  samples: (list: { place: string; measured: Measured }[]) => Record<string, string>;
  judge: (now: Rows, baseline: Rows, places: string[], drawn: Record<string, string>) => { errors: string[]; lower: Rows };
  readBaseline: () => Rows;
}
const look = createRequire(__filename)(path.join(LINT, 'page-look.cjs')) as PageLook;
const MEASURE = fs.readFileSync(path.join(LINT, 'page-look.measure.js'), 'utf8');
const VIEWS = JSON.parse(fs.readFileSync(path.join(LINT, 'page-look.views.json'), 'utf8')) as Record<string, string[]>;
const baseline = look.readBaseline();
/** A folder for what is measured: scripts/lint/page-look.cjs reads it (--report, --lower). */
const OUT = process.env.PAGE_LOOK_OUT;

const PAGES = fs
  .readdirSync(path.join(HUB, 'src', 'pages'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && !/^[_.]|^demo$/.test(d.name) && fs.existsSync(path.join(HUB, 'src', 'pages', d.name, 'shots.ts')))
  .map((d) => d.name);

/** The moment every sample state is drawn at, so "2 hours ago" is as long in every run. */
const NOW = new Date('2026-12-28T18:45:00Z');
const SIZES = [
  { id: '1440', use: { viewport: { width: 1440, height: 900 } } },
  { id: '390', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
] as const;

/** The page once it stands still: nothing loads, and four readings in a row, over more than a second, say the same (the
 *  faults, the sizes and where each button stands). One reading alone can fall into the moment before a list's own loading
 *  rows appear, when a page is only its heading; a chat's line "Catching up" stands for 0.7 s and moves the chat. A view
 *  with a clock that ticks by the second would never stand still: it can't be listed in page-look.views.json. */
const standing = async (page: Page, place: string): Promise<Measured> => {
  let measured!: Measured, last = '', same = 0;
  await expect
    .poll(
      async () => {
        measured = (await page.evaluate(MEASURE)) as Measured;
        const now = JSON.stringify(measured);
        same = now === last && (await page.locator(LOADING).filter({ visible: true }).count()) === 0 ? same + 1 : 0;
        last = now;
        return same;
      },
      { message: `${place} stands still`, intervals: [350], timeout: 45_000 },
    )
    .toBeGreaterThanOrEqual(3);
  return measured;
};

for (const size of SIZES) {
  test.describe(`at ${size.id}`, () => {
    test.use({ ...size.use, timezoneId: 'UTC', reducedMotion: 'reduce' } as Parameters<typeof test.use>[0]);
    for (const name of PAGES) {
      const { path: at, shots } = loadShots(name);
      const names = VIEWS[name] ?? shots.slice(0, 1).map((s) => s.name);
      // One test for each view: on a busy computer a slow view costs its own time, not that of the page's other views.
      for (const view of names)
        test(`${name}/${view} keeps its edges, gaps and rows`, async ({ page }) => {
          test.setTimeout(120_000);
          await page.addInitScript(() => localStorage.setItem('hub.v3.ask', JSON.stringify({ open: false })));
          await page.routeWebSocket(/[?&]token=/, () => undefined);
          const shot = shots.find((s) => s.name === view)!;
          expect(shot, `${name}/${view} is no state of ${name}/shots.ts any more: take it out of scripts/lint/page-look.views.json and its lines out of the baseline`).toBeDefined();
          const q = new URLSearchParams({ fxbar: '0', fxl: 'instant', theme: 'light' });
          if (shot.state) q.set('fx', shot.state);
          if (shot.lang) q.set('lang', shot.lang);
          if (shot.realm) q.set('fxrealm', shot.realm);
          if (shot.computer === false) q.set('fxcomputer', 'none');
          await page.clock.setSystemTime(NOW); // it runs on from there: with a clock that stands, a chat's "Catching up" never leaves
          await page.goto(`${process.env.HUB_BASE_URL ?? 'http://127.0.0.1:5173'}/?${q.toString()}#${at}${shot.path ?? ''}`);
          await page.locator('#hub-main').waitFor();
          await page.waitForLoadState('networkidle'); // a side panel's own code is loaded when it opens
          if (shot.waitForText) await expect(page.getByText(shot.waitForText).first()).toBeVisible({ timeout: 45_000 }); // any match will do: this only waits until the view's sample data is drawn
          await actShot(page, shot);
          await page.evaluate(() => document.fonts.ready);
          const place = `${name}/${view}@${size.id}`;
          const measured = await standing(page, place);
          if (OUT) {
            fs.mkdirSync(path.join(OUT, name), { recursive: true });
            fs.writeFileSync(path.join(OUT, name, `${view}--${size.id}-light.json`), JSON.stringify(measured));
          }
          const seen = [{ place, measured }, ...look.framePart(place, measured)];
          const now = look.count(seen);
          // The counts stand in the report too: a run on another computer can be compared, also where it counts fewer.
          test.info().annotations.push({ type: 'page-look', description: JSON.stringify(now) });
          const { errors } = look.judge(now, baseline, seen.map((s) => s.place), look.samples(seen));
          const words = errors.map((e) => {
            const [where = '', part = ''] = [e.slice(0, e.indexOf(' ')), e.slice(e.indexOf(' ') + 1, e.indexOf(': '))];
            const rule = /: (look\.\w+)/.exec(e)?.[1];
            const hit = look.found(seen.find((s) => s.place === where)!.measured).find(([r, p]) => r === rule && p === part);
            return `${e}\n    measured: ${hit?.[3] ?? ''}`;
          });
          expect(words, words.join('\n')).toEqual([]);
        });
    }
  });
}
