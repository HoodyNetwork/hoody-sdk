// Bare metal's three default limits (snapshots, Bot URLs, custom URLs) stand in ONE place, BARE_LIMITS in
// plans-compare-logic.ts, and Compare plans says them from there: with other numbers in it the page says those, in the table
// and in less room. The terminal draws the same table from the same file: no twin replaces the two files that hold and word
// them (its drawn frame: plans-compare-all.term.test.tsx). No test here repeats a number, so a changed setting is one line.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { askHref } from './getserver/offers.pure';
import page from './page';
import { BARE_LIMITS } from './plans-compare-logic';
import strings from './strings.en.json';
import type * as Kit from '@kit';

const fx = vi.hoisted(() => ({ narrow: false }));
vi.mock('@kit', async (importOriginal) => {
  const kit = await importOriginal<typeof Kit>();
  return { ...kit, useContainerNarrow: (px: number, ref?: Parameters<typeof kit.useContainerNarrow>[1]) => (fx.narrow ? true : kit.useContainerNarrow(px, ref)) };
});

type Limit = keyof typeof BARE_LIMITS;
const real = { ...BARE_LIMITS };
/** Other numbers in the one place, as a later change makes them. */
const change = (to: Record<Limit, number>) => void Object.assign(BARE_LIMITS as Record<Limit, number>, to);
afterEach(() => {
  change(real);
  fx.narrow = false;
});

/** Each limit's row and the words its number stands in. */
const ROWS: Record<Limit, { label: string; words: string }> = {
  snapshots: { label: strings['buy.resSnapshots'], words: strings['plans.cmp.upTo'] },
  boturls: { label: strings['buy.resBotUrls'], words: strings['plans.cmp.upToServer'] },
  aliases: { label: strings['buy.resAliases'], words: strings['plans.cmp.upToServer'] },
};
const LIMITS = Object.keys(ROWS) as Limit[];
/** As the page writes it: a number keeps the word after it on its line (kit keepUnits). */
const said = (id: Limit, n: number) => ROWS[id].words.replace('{{n}}', n.toLocaleString('en-US')).replace(/(\d) (?=\p{L})/gu, '$1\u00a0');
const TABLE = askHref({ need: 'servers', from: null, sub: null, step: 'details', pick: null, city: null, months: null, days: null });
const table = async () => within(await screen.findByRole('dialog', {}, { timeout: 15_000 })).findByRole('table', {}, { timeout: 15_000 });
const rowOf = (tb: HTMLElement, id: Limit) => tb.querySelector<HTMLElement>(`tr[data-row-id="${id}"]`)!;

/** Every limit's row says the number the one place holds now, and never that it is unknown or not included. */
async function expectLimits(): Promise<HTMLElement> {
  await renderPage(page, { path: TABLE });
  const tb = await table();
  for (const id of LIMITS) {
    const row = rowOf(tb, id);
    expect(row.textContent, id).toContain(ROWS[id].label);
    // Bare metal is the last column, and the last value as a list.
    const last = [...row.querySelectorAll('td')].at(-1)!;
    expect(last.textContent?.endsWith(said(id, BARE_LIMITS[id])), `${id}: "${last.textContent}"`).toBe(true);
    expect(row.textContent, id).not.toContain(strings['plans.notListed']);
    expect(within(row).queryByRole('img', { name: strings['plans.notIncluded'] }), id).toBeNull();
  }
  return tb;
}

describe('Bare metal\'s default limits on the page', () => {
  it('are the numbers of BARE_LIMITS, each a whole number above 0, with the tip that one server can have its own', async () => {
    expect(Object.keys(BARE_LIMITS).sort()).toEqual([...LIMITS].sort());
    for (const id of LIMITS) expect(Number.isSafeInteger(BARE_LIMITS[id]) && BARE_LIMITS[id] > 0, id).toBe(true);
    const tb = await expectLimits();
    for (const id of LIMITS) {
      const tip = within(rowOf(tb, id)).getByRole('button', { name: said(id, BARE_LIMITS[id]) });
      await userEvent.click(tip);
      expect(await screen.findByText(strings['plans.cmp.bareLimitTip'])).toBeInTheDocument();
      await userEvent.keyboard('{Escape}');
    }
  });

  for (const narrow of [false, true]) {
    it(`other numbers there are what the page says${narrow ? ', in less room too' : ''}`, async () => {
      fx.narrow = narrow;
      change({ snapshots: 1234, boturls: 67_891, aliases: 23 });
      const tb = await expectLimits();
      expect(rowOf(tb, 'snapshots').textContent).toContain('1,234');
      expect(rowOf(tb, 'boturls').textContent).toContain('67,891');
      expect(rowOf(tb, 'aliases').textContent).toContain('23');
    });
  }
});

describe('one place for the numbers', () => {
  const HERE = import.meta.dirname;
  const files = (readdirSync(HERE, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !/\.(test|spec)\.tsx?$/.test(f));

  it('the terminal reads the same: no twin replaces the file that holds them or the one that draws them', () => {
    expect(files).toEqual(expect.arrayContaining(['plans-compare-logic.ts', join('parts', 'PlansCompare.tsx')]));
    expect(files.filter((f) => /(plans-compare-logic|PlansCompare)\.term\.tsx?$/.test(f))).toEqual([]);
    // The twin of the parts around it words the price alone.
    expect(readFileSync(join(HERE, 'parts', 'CompareParts.term.tsx'), 'utf8')).not.toMatch(/upTo|limit/i);
  });

  it('each number stands on one line of one file, which says what it counts and names no setting', () => {
    const COUNTS: Record<Limit, string> = {
      snapshots: 'snapshots of one computer',
      boturls: 'Bot URLs of one server',
      aliases: 'custom URLs of one server',
    };
    const lines = files.flatMap((f) => readFileSync(join(HERE, f), 'utf8').split('\n').map((line) => ({ f, line })));
    for (const id of LIMITS) {
      const own = lines.filter((l) => new RegExp(`^  ${id}: [\\d_]+,`).test(l.line));
      expect(own.map((l) => l.f), id).toEqual(['plans-compare-logic.ts']);
      // These files are published: a comment says what is counted, never the name of a setting behind it.
      expect(own[0]!.line).toMatch(new RegExp(`^  ${id}: [\\d_]+, // ${COUNTS[id]}$`));
    }
  });

  it('no language writes a number into the words', () => {
    const tables = readdirSync(HERE).filter((f) => /^strings\..+\.json$/.test(f));
    expect(tables).toHaveLength(12);
    for (const f of tables) {
      const t = JSON.parse(readFileSync(join(HERE, f), 'utf8')) as Record<string, string>;
      for (const k of ['plans.cmp.upTo', 'plans.cmp.upToServer']) expect(t[k]?.replace('{{n}}', '#'), `${f} ${k}`).toMatch(/^\D*#\D*$/);
      expect(t['plans.cmp.bareLimitTip'], f).toMatch(/^\D+$/);
    }
  });
});
