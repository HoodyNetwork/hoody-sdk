// A change another program made in the folder shown is in the list by itself: once for many changes, never while a person drags
// rows or has one picked, and again when a read for it was lost. The watch program's side is live.test.ts.
// drawn: what the list shows, and when it must not move, only shows on the drawn page
import { computerHandle, fixtureWorld } from '@core';
import { queryClient } from '@core/query';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stopLooking } from './data';
import { addFile, failListingWhile, resetFiles, slowListingOnce, seen as listed } from './fixtures';
import type * as Live from './live';
import page from './page';
import { endRowDrag, startRowDrag } from './rowdrag';

const heard = vi.hoisted(() => ({ by: new Map<string, () => void>(), let: [] as string[] }));
vi.mock('./live', async (real) => ({
  ...(await real<typeof Live>()),
  watchFolder: (_target: unknown, path: string, changed: () => void) => { heard.by.set(path, changed); return () => { heard.by.delete(path); heard.let.push(path); }; },
}));

const HANDLE = computerHandle(fixtureWorld.computers.find((c) => c.name === 'atlas')!);
const AT = '/home/ada';
const NEW = 'elsewhere.txt';
beforeEach(() => { stopLooking(); resetFiles(); heard.by.clear(); heard.let.length = 0; });
afterEach(() => { endRowDrag(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const shown = (name: string) => screen.queryByText(name, { selector: 'span' });
const asked = () => listed.filter((x) => x.endsWith(`:${AT}`)).length;
const rest = (ms: number) => act(async () => { await new Promise((done) => { setTimeout(done, ms); }); });
const change = () => act(async () => { heard.by.get(AT)!(); });
const open = async () => {
  await renderPage(page, { state: 'placesFive', path: `/files?a=${HANDLE}&ap=${encodeURIComponent(AT)}` });
  await screen.findByText('report.pdf', { selector: 'span' }, { timeout: 10_000 });
};

describe('changed elsewhere', () => {
  it('is in the list; changes that come meanwhile are one more read', async () => {
    await open();
    const before = asked();
    addFile(`${AT}/${NEW}`, 3);
    for (let i = 0; i < 5; i++) await change();
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 4_000 });
    await rest(1_500);
    expect(asked() - before).toBeLessThanOrEqual(2);
  }, 30_000);

  it.each([['back', -3_600_000], ['forward', 3_600_000]] as const)('a clock set %s during a read does not put off the next change', async (_, by) => {
    let ahead = 0;
    const now = Date.now.bind(Date);
    vi.spyOn(Date, 'now').mockImplementation(() => now() + ahead);
    await open();
    await rest(1_000);
    slowListingOnce(AT, 600);
    await change();
    await rest(200);
    ahead = by;
    await rest(800);
    ahead = 0;
    const before = asked();
    addFile(`${AT}/${NEW}`, 3);
    await change();
    await waitFor(() => expect(asked()).toBeGreaterThan(before), { timeout: 8_000 });
  }, 30_000);

  it('while the folder is read anyway, for long: not forgotten', async () => {
    await open();
    await rest(500);
    slowListingOnce(AT, 6_000);
    void queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('"folder"') });
    await rest(200);
    addFile(`${AT}/${NEW}`, 3);
    await change();
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 45_000 });
  }, 60_000);

  it('only the folder on screen is watched where the panes show one at a time', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: /width|coarse/.test(q), media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }));
    await renderPage(page, { state: 'placesFive', path: `/files?a=${HANDLE}&ap=${encodeURIComponent(AT)}&panes=two&b=${HANDLE}&bp=%2Fsrv` });
    await screen.findByText('report.pdf', { selector: 'span' }, { timeout: 10_000 });
    await rest(500);
    expect([...heard.by.keys()]).toEqual([AT]);
    await userEvent.click(screen.getByRole('radio', { name: 'To' }));
    await waitFor(() => expect([...heard.by.keys()]).toEqual(['/srv']), { timeout: 4_000 });
    // What changed meanwhile is there when the pane comes back, also where nothing says so (an older watch program).
    addFile(`${AT}/${NEW}`, 3);
    const now = Date.now.bind(Date);
    vi.spyOn(Date, 'now').mockImplementation(() => now() + 6_000);
    await userEvent.click(screen.getByRole('radio', { name: 'From' }));
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 4_000 });
  }, 30_000);

  it('not while a row is dragged', async () => {
    await open();
    startRowDrag({ computer: 'x', folder: AT, items: [] } as never, true, () => true);
    addFile(`${AT}/${NEW}`, 3);
    await change();
    await rest(700);
    expect(shown(NEW)).toBeNull();
    endRowDrag();
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 4_000 });
  }, 30_000);

  it('not while a row is picked; when it is picked no longer, the folder is read', async () => {
    await open();
    const box = within(shown('report.pdf')!.closest<HTMLElement>('tr, [role=row]')!).getByRole('checkbox');
    await userEvent.click(box);
    addFile(`${AT}/${NEW}`, 3);
    await change();
    await rest(1_500);
    expect(shown(NEW)).toBeNull();
    expect(box).toBeChecked();
    await userEvent.click(within(shown('report.pdf')!.closest<HTMLElement>('tr, [role=row]')!).getByRole('checkbox'));
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 4_000 });
  }, 30_000);

  it('a read for it that fails is made again, and the list stays meanwhile', async () => {
    await open();
    const well = failListingWhile(AT);
    addFile(`${AT}/${NEW}`, 3);
    await change();
    await rest(300);
    expect(shown('report.pdf')).toBeInTheDocument();
    well();
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 6_000 });
  }, 30_000);
});
