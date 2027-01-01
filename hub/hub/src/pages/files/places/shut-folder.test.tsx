// A folder that is closed to this person all at once: its names go from the columns and from the folder panel, as they do from the list.
// A computer that only gave no answer this time keeps what was read there.
// drawn: which names still stand beside the list after a later answer is only known to the drawn page
import { answers, computerHandle, fixtureWorld, localSetting, reply } from '@core';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFiles } from '../fixtures';
import page from '../page';
import { folderRoute, rootRoute } from '../routes';
import columnWords from './columns.strings.en.json';
import treeWords from './folderTree.strings.en.json';
import frameWords from './frame.strings.en.json';
import { TREE_KEY } from './treeRows';

const HANDLE = computerHandle(fixtureWorld.computers.find((c) => c.name === 'atlas')!);
const FIRST = { timeout: 60_000 } as const;
const SHUT = answers.refused(403, 'FORBIDDEN'), GONE = answers.refused(404, 'NOT_FOUND'), SILENT = answers.pending5xx(502);

beforeAll(async () => { await import('./PlacesPage'); }, 600_000);
beforeEach(() => {
  resetFiles();
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1100);
  vi.stubGlobal('ResizeObserver', class {
    constructor(readonly hear: (x: { target: Element; contentRect: { width: number; height: number } }[]) => void) {}
    observe(target: Element) { this.hear([{ target, contentRect: { width: 1100, height: 600 } }]); }
    unobserve() {}
    disconnect() {}
  });
});
afterEach(() => { localSetting(TREE_KEY).set(null); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

/** Files open in a folder; `turn`: from now on every folder is answered this way, and each one shown is asked again. */
async function open() {
  let now: typeof SHUT | null = null, given = 0;
  const rules = [rootRoute, folderRoute].map((route) => reply(route, () => { given += 1; return now!; }, { when: () => now !== null }));
  const r = await renderPage(page, { path: `/files?a=${HANDLE}&ap=${encodeURIComponent('/home/ada')}`, rules });
  return async (to: typeof SHUT) => {
    now = to;
    await act(async () => { await r.queryClient.refetchQueries({ type: 'active', predicate: (q) => q.queryKey.some((k) => k === 'folder' || k === 'folder0') }); });
    expect(given).toBeGreaterThan(0);
  };
}
const panel = () => document.querySelector('[data-folder-tree]')?.textContent ?? '';
const columns = () => document.querySelector('[data-columns]')?.textContent ?? '';

describe('the folder panel', () => {
  const shown = async () => {
    const turn = await open();
    act(() => { localSetting(TREE_KEY).set('shown'); });
    await screen.findByRole('tree', { name: treeWords.title }, FIRST);
    await waitFor(() => expect(panel()).toContain('projects'), FIRST);
    return turn;
  };

  it.each([['refused', SHUT], ['gone', GONE]])('%s: no name of it is left, and it says so', async (_what, answer) => {
    const turn = await shown();
    await turn(answer);
    await waitFor(() => expect(panel()).not.toContain('projects'));
    expect(panel()).toContain(treeWords.failed);
  }, 90_000);

  it('no answer this time: what was read stays', async () => {
    const turn = await shown();
    await turn(SILENT);
    expect(panel()).toContain('projects');
  }, 90_000);
});

describe('the columns', () => {
  const shown = async () => {
    const turn = await open();
    await userEvent.click(await screen.findByRole('radio', { name: frameWords['show.columns'] }, FIRST));
    await waitFor(() => expect(columns()).toContain('ada'), FIRST);
    return turn;
  };

  it.each([['refused', SHUT], ['gone', GONE]])('%s: no name of it is left, and it says so', async (_what, answer) => {
    const turn = await shown();
    await turn(answer);
    await waitFor(() => expect(document.querySelectorAll('[data-way-column] li a')).toHaveLength(0));
    expect(columns()).toContain(columnWords.failed);
  }, 90_000);

  it('no answer this time: what was read stays', async () => {
    const turn = await shown();
    await turn(SILENT);
    expect(document.querySelectorAll('[data-way-column] li a').length).toBeGreaterThan(0);
  }, 90_000);
});
