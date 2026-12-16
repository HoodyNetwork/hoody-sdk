// Vitest: the Keys tables use the kit's measured columns. A 'fit' column is at least as wide as the words
// its cells show (a translation longer than its old fixed width gets the room instead of being cut), its declared width
// stays its floor, and fill columns share what is left. jsdom has no layout: the table's width is given, and a long
// translation is put into the page's own string table for the test.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, waitFor } from '@app/testing';
import { fitWidth } from '@kit';
import { SHARE_ACTION_WIDTH, SHARE_MADE_FLOOR, SHARE_STATE_WIDTH } from './share-logic';
import page from './page';
import strings from './strings.en.json';

/** The Shared table's pinned columns other than Ends, at their floors: Made, State and the ⋯ menu. The list switch is
 *  these plus Ends' widest date; 1 px below it the list takes over. */
const SWITCH_FLOORS = SHARE_MADE_FLOOR + SHARE_STATE_WIDTH + SHARE_ACTION_WIDTH;

const ROOM = 1600;
let measured = 0;
const atWidth = (width: number) =>
  class {
    constructor(private cb: (e: { contentRect: { width: number } }[]) => void) {}
    observe() {
      measured += 1;
      this.cb([{ contentRect: { width } }]);
    }
    unobserve() {}
    disconnect() {}
  };

const table = strings as Record<string, string>;
const saved: Record<string, string> = {};
const long = (key: string, text: string) => {
  saved[key] ??= table[key]!;
  table[key] = text;
};
afterEach(() => {
  for (const [k, v] of Object.entries(saved)) table[k] = v;
  for (const k of Object.keys(saved)) delete saved[k];
  vi.unstubAllGlobals();
  measured = 0;
});

function columnsOf(head: string) {
  const grid = [...document.querySelectorAll('table')].find((t) => [...t.querySelectorAll('thead th')].some((th) => th.textContent?.trim().startsWith(head)));
  if (!grid) throw new Error(`no table with a ${head} column`);
  const heads = [...grid.querySelectorAll('thead th')].map((th) => th.textContent?.trim() ?? '');
  const widths = [...grid.querySelectorAll('colgroup col')].map((c) => Number.parseFloat((c as HTMLElement).style.width));
  const width = (name: string) => widths[heads.findIndex((h) => h.startsWith(name))] ?? Number.NaN;
  const cells = (name: string) => {
    const at = heads.findIndex((h) => h.startsWith(name));
    return [...grid.querySelectorAll('tbody tr')].map((tr) => tr.children[at]?.textContent?.trim() ?? '').filter(Boolean);
  };
  return { heads, widths, width, cells };
}
const settled = async (head: string) => {
  await waitFor(() => expect(measured).toBeGreaterThan(0));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 30));
  });
  await waitFor(() => expect(columnsOf(head).widths.every((w) => Number.isFinite(w))).toBe(true));
  return columnsOf(head);
};

describe('Keys: measured columns', () => {
  it('Ends and Works in take long translations whole, and the name takes what is left', async () => {
    vi.stubGlobal('ResizeObserver', atWidth(ROOM));
    long('never', 'No end date: it works until you stop it');
    long('allRealms', 'Every realm you have, now and later');
    await renderPage(page, { path: '/keys' });
    await screen.findAllByText('No end date: it works until you stop it', undefined, { timeout: 10000 });
    const t = await settled(strings['col.ends']);
    expect(t.width(strings['col.ends'])).toBeGreaterThanOrEqual(fitWidth(['No end date: it works until you stop it']));
    if (screen.queryAllByText('Every realm you have, now and later').length > 0) {
      expect(t.width(strings['col.works'])).toBeGreaterThanOrEqual(fitWidth(['Every realm you have, now and later']));
    }
    // The name takes what the others leave: more than its pinned floor (220), and nothing runs past the table.
    expect(t.width(strings['col.name'])).toBeGreaterThan(220);
    expect(t.widths.reduce((a, w) => a + w, 0)).toBeLessThanOrEqual(ROOM);
  }, 30000);

  it('Shared access across all realms: Ends fits its formatted dates, Status shows Paused, and fill columns share the rest', async () => {
    vi.stubGlobal('ResizeObserver', atWidth(ROOM));
    await renderPage(page, { state: 'sharedManaged', realm: 'all', path: '/keys/shared' });
    await screen.findAllByRole('button', { name: /^More for the / }, { timeout: 10000 });
    const t = await settled(strings['share.colMade']);
    expect(screen.getAllByText(strings['state.paused']).length).toBeGreaterThan(0);
    const dates = t.cells(strings['share.colEnds']);
    expect(dates.length).toBeGreaterThan(0);
    expect(t.width(strings['share.colEnds'])).toBeGreaterThanOrEqual(fitWidth(dates));
    expect(t.width(strings['share.colAction'])).toBe(80);
    expect(t.width(strings['share.colMade'])).toBeGreaterThan(120);
    expect(t.width(strings['share.colRealm'])).toBeGreaterThan(120);
    expect(t.widths.reduce((a, w) => a + w, 0)).toBeLessThanOrEqual(ROOM);
  }, 30000);

  // When a share ends is never dropped before the table switches to the two-line list.
  const shared = async (room: number, state: string, realm?: 'all') => {
    vi.stubGlobal('ResizeObserver', atWidth(room));
    await renderPage(page, { state, ...(realm ? { realm } : {}), path: '/keys/shared' });
    await screen.findAllByRole('button', { name: /^More for the / }, { timeout: 10000 });
    await waitFor(() => expect(measured).toBeGreaterThan(0));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    if (document.querySelector('.listLines')) return undefined;
    return settled(strings['share.colAction']);
  };
  const has = (t: { heads: string[] }, head: string) => t.heads.some((h) => h.startsWith(head));

  it('Shared across all realms with 720 px: Ends stays whole beside Shared with and Actions', async () => {
    const t = await shared(720, 'sharedManaged', 'all');
    expect(t, 'a table at 720 px').toBeDefined();
    expect(has(t!, strings['share.colEnds']), 'Ends is shown').toBe(true);
    expect(t!.width(strings['share.colEnds'])).toBeGreaterThanOrEqual(fitWidth(t!.cells(strings['share.colEnds'])));
    expect(has(t!, strings['share.colMade']) && has(t!, strings['share.colAction'])).toBe(true);
  }, 30000);

  it('Shared across all realms with 960 px: Shared with, Realm, Ends, Status and Actions all show with Ends whole', async () => {
    const t = await shared(960, 'sharedManaged', 'all');
    expect(t, 'a table at 960 px').toBeDefined();
    for (const h of ['share.colMade', 'share.colRealm', 'share.colEnds', 'share.colState', 'share.colAction'])
      expect(has(t!, table[h]!), `${h} is shown`).toBe(true);
    expect(t!.width(strings['share.colEnds'])).toBeGreaterThanOrEqual(fitWidth(t!.cells(strings['share.colEnds'])));
  }, 30000);

  it('Shared across all realms at and 1 px below the list switch: Ends stays until the list takes over', async () => {
    const wide = await shared(ROOM, 'sharedManaged', 'all');
    const endsNeed = fitWidth(wide!.cells(strings['share.colEnds']));
    const edge = SWITCH_FLOORS + endsNeed;
    measured = 0;
    const atEdge = await shared(edge, 'sharedManaged', 'all');
    expect(atEdge, `a table at ${edge} px`).toBeDefined();
    // State is pinned: a paused, held or unconfirmed share says so in every table, down to the switch.
    for (const h of ['share.colMade', 'share.colEnds', 'share.colState', 'share.colAction']) {
      expect(has(atEdge!, table[h]!), `${h} is shown at the switch`).toBe(true);
    }
    expect(atEdge!.width(strings['share.colEnds'])).toBeGreaterThanOrEqual(endsNeed);

    measured = 0;
    expect(await shared(edge - 1, 'sharedManaged', 'all'), `the two-line list at ${edge - 1} px`).toBeUndefined();
    const endsItems = [...document.querySelectorAll('.listMeta > .listItem')].filter(
      (i) => i.querySelector('.listLabel')?.textContent === strings['share.colEnds'],
    );
    expect(endsItems.length).toBeGreaterThan(0);
    for (const i of endsItems) expect(i.querySelector('time')?.getAttribute('datetime')).toBeTruthy();
    expect(screen.getAllByText(strings['state.paused']).length).toBeGreaterThan(0);
  }, 45000);
});
