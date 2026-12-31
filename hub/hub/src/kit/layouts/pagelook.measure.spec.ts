// Playwright: the measuring script of pagelook.spec.ts finds each fault on a small drawn page, and nothing on the same page
// built right. The faults: a list of Bots (state in the middle of its row, rows that end 10 px after the bar, signs 36 px
// apart, a head over the only group, the same state nine times, a rounded last row above an empty pane, a name cut beside
// free room) and a Bot's keys (a value broken over lines, 58 px before the edge).
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const LINT = path.resolve('hub/scripts/lint/page-look.cjs');
interface Measured { faults: { kind: string }[]; facts: { rows: { cause: string; names: string[] }[] } }
const look = createRequire(LINT)(LINT) as { MEASURE: string; RULES: Record<string, [string, string[]]>; found: (m: Measured) => [rule: string, part: string, n: number, words: string][] };
const MEASURE = fs.readFileSync(look.MEASURE, 'utf8');

const c = (file: string, name: string) => `class="${file}-module__${name}_abcde"`;
const sign = (label: string) => `<button aria-label="${label}" ${c('Button', 'icon')}><svg width="16" height="16"><rect width="16" height="16"/></svg></button>`;
const NAMES = ['vivid-cyan-fox', 'warm-rose-wombat', 'Website Builder', 'fast-mint-shrew', 'quick-khaki-puffin', 'proud-beige-stork', 'Chief', 'Relay', 'sunny-teal-whale'];

/** One list pane and one card, drawn right or with the faults. */
function drawn(faulty: boolean): string {
  const row = (name: string, i: number) => `
    <li ${c('List', 'row')}>
      <svg width="24" height="24" ${c('List', 'mark')}><rect width="24" height="24"/></svg>
      <span ${c('List', 'name')}>${name}</span>
      ${faulty || i === 0 ? `<span ${c('List', 'state')}>${i === 0 && !faulty ? 'Working' : 'Idle'}</span>` : ''}
      ${sign(`More actions for ${name}`)}
    </li>`;
  return `<!doctype html><html lang="en"><body><style>
    * { box-sizing: border-box; margin: 0; padding: 0; font: 14px/20px Arial, sans-serif; }
    body { display: flex; background: #fff; height: 900px; width: 1440px; }
    button { border: 0; background: none; }
    #hub-main { display: flex; gap: 24px; width: 1440px; height: 900px; padding: 24px; }
    .List-module__pane_abcde { width: 340px; height: 852px; overflow-y: auto; border: 1px solid #ccc; }
    .List-module__toolbar_abcde { display: flex; align-items: center; gap: 8px; padding: 12px; }
    .List-module__toolbar_abcde input { flex: 1; min-width: 0; height: 32px; border: 1px solid #888; }
    .List-module__signs_abcde { display: flex; gap: ${faulty ? 36 : 12}px; }
    .List-module__toolbar_abcde button, .List-module__row_abcde button { width: 16px; height: 16px; flex: none; }
    .List-module__groupRow_abcde { height: 32px; padding: 6px 12px; }
    ul { list-style: none; }
    .List-module__row_abcde { display: flex; align-items: center; gap: 8px; height: 56px; border-bottom: 1px solid #ddd; padding: 0 ${faulty ? 2 : 12}px 0 12px; }
    ${faulty ? '.List-module__row_abcde:last-child { border-radius: 0 0 13px 13px; }' : ''}
    .List-module__name_abcde { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; ${faulty ? 'width: 110px; flex: none;' : 'flex: 1; min-width: 0;'} }
    .List-module__state_abcde { flex: none; ${faulty ? 'margin-right: auto; margin-left: 40px;' : ''} }
    .List-module__fill_abcde { padding: 12px; }
    .Card-module__card_abcde { flex: 1; border: 1px solid #ccc; padding: 24px; align-self: flex-start; }
    .Card-module__line_abcde { display: flex; justify-content: space-between; align-items: center; gap: 24px; height: 80px; }
    .Card-module__line_abcde button { width: 120px; height: 32px; border: 1px solid #333; }
    .Card-module__value_abcde { text-align: end; ${faulty ? 'width: 90px; margin-right: 58px;' : ''} }
  </style><main id="hub-main">
    <div ${c('List', 'pane')}>
      <div ${c('List', 'toolbar')}><input type="search" aria-label="Search"><div ${c('List', 'signs')}>${['Filter', 'View', 'Refresh'].map(sign).join('')}</div></div>
      <div ${c('List', 'groups')}>
        ${faulty ? `<div ${c('List', 'groupRow')}>Other Bots</div>` : ''}
        <ul>${NAMES.map(row).join('')}</ul>
        ${faulty ? '' : `<div ${c('List', 'fill')}>${Array.from({ length: 10 }, () => `<p ${c('List', 'words')}>More below</p>`).join('')}</div>`}
      </div>
    </div>
    <section ${c('Card', 'card')}>
      <div ${c('Card', 'line')}><span>Link</span><button>Copy address</button></div>
      <div ${c('Card', 'line')}><span>Key</span><button>New key</button></div>
      <div ${c('Card', 'line')}><span>Fingerprint</span><span ${c('Card', 'value')}>Shown once messaging is on.</span></div>
    </section>
  </main></body></html>`;
}

async function rulesOn(page: Page, faulty: boolean) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.setContent(drawn(faulty));
  return look.found((await page.evaluate(MEASURE)) as Measured);
}

test('the page with the faults: every one of them is found, by its own rule', async ({ page }) => {
  const rules = new Set((await rulesOn(page, true)).map(([rule]) => rule));
  for (const rule of ['look.endOffBar', 'look.signs', 'look.floats', 'look.cut', 'look.wrapped', 'look.endOffEdge', 'look.roundEnd', 'look.oneGroup', 'look.sameState']) expect(rules, rule).toContain(rule);
});

test('the same page built right: nothing is found', async ({ page }) => {
  expect(await rulesOn(page, false)).toEqual([]);
});

test('a row is known by its name, so a later run can tell whether it sees the same samples', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.setContent(drawn(false));
  const { facts } = (await page.evaluate(MEASURE)) as Measured;
  expect(facts.rows.find((r) => r.cause === 'List .row')?.names).toEqual(NAMES);
});

// What the check passes over must not take a real fault of the same part with it: lines of text under each other, each so
// many px further in than the column.
const column = (...by: number[]) => by.map((px) => `<p ${c('Page', px ? 'odd' : 'line')} style="padding-inline-start:${px}px">Words of one line</p>`).join('');
const REAL = [['look.nearEdge', 'Page .odd', 1]];
for (const [name, body, want] of [
  ["a frame's own line of 1 px comes first", `<main id="hub-main">${column(0, 0, 1, 5)}</main>`, REAL],
  ['the menu has the same step and comes first', `<nav>${column(0, 0, 5)}</nav><main id="hub-main">${column(0, 0, 5)}</main>`, REAL],
  ['the step stands in a list of sections inside the page', `<main id="hub-main"><nav>${column(0, 0, 5)}</nav></main>`, REAL],
  ['the step stands in the menu alone', `<nav>${column(0, 0, 5)}</nav><main id="hub-main">${column(0, 0)}</main>`, []],
] as const) {
  test(`a step of 5 px is counted for the page only, and once: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.setContent(`<!doctype html><html lang="en"><body>${body}</body></html>`);
    const found = look.found((await page.evaluate(MEASURE)) as Measured).filter(([rule]) => rule === 'look.nearEdge');
    expect(found.map(([rule, part, n]) => [rule, part, n])).toEqual(want);
  });
}
