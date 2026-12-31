// Run a program, on a computer's Programs & addresses, goes to the page Programs, which shows the current computer: so this
// computer is made current first when it is not. With nothing of the person's running, the empty place carries that one
// action and the head does not repeat it. With the page Programs hidden there is nowhere to go: no action.
import * as coreModule from '@core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as kitModule from '@kit';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { links as appsLinks } from '../apps/links';
import type * as dataModule from './data';
import page from './page';
import { PLACE, placeRow, SLOW, unfoldedRow, words } from './place.testing';

const hidden = new Set<string>();
vi.mock('@kit', async (importOriginal) => {
  const orig = await importOriginal<typeof kitModule>();
  return { ...orig, usePageVisible: (id: string) => !hidden.has(id) };
});
const chosen: string[] = [];
vi.mock('@core', async (importOriginal) => {
  const orig = await importOriginal<typeof coreModule>();
  return { ...orig, chooseComputer: (c: Parameters<typeof orig.chooseComputer>[0]) => { chosen.push(c.id); return orig.chooseComputer(c); } };
});
// Nothing of the person's: no program, no port and no address of theirs.
const nothing = vi.hoisted(() => ({ on: false }));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof dataModule>();
  return {
    ...real,
    usePrograms: (...a: Parameters<typeof real.usePrograms>) => { const q = real.usePrograms(...a); return nothing.on && q.data ? { ...q, data: q.data.filter((p) => p.system) } : q; },
    useRuntime: (...a: Parameters<typeof real.useRuntime>) => { const q = real.useRuntime(...a); return nothing.on && q.data ? { ...q, data: { ...q.data, yours: [] } } : q; },
    useAliases: (...a: Parameters<typeof real.useAliases>) => { const q = real.useAliases(...a); return nothing.on && q.data ? { ...q, data: [] } : q; },
  } as typeof dataModule;
});
afterEach(() => {
  hidden.clear();
  chosen.length = 0;
  nothing.on = false;
});
vi.setConfig({ testTimeout: 60_000 });

const atlas = coreModule.fixtureWorld.current;
const run = () => screen.findAllByRole('button', { name: words.run }, SLOW);
/** The page Programs with the window that runs something, asked for by the Apps page's own link. */
const wanted = Object.fromEntries(new URLSearchParams(appsLinks.launch.split('?')[1]));
const landed = (r: Awaited<ReturnType<typeof renderPage>>) => waitFor(() => {
  expect(r.router.state.location.pathname).toBe('/programs');
  expect(Object.fromEntries(Object.entries(r.router.state.location.search).map(([k, v]) => [k, String(v)]))).toMatchObject(wanted);
}, SLOW);

describe('computers: Run a program', () => {
  it('opens the window on the page Programs, without choosing the current computer again', async () => {
    const r = await renderPage(page, { path: PLACE });
    await placeRow('web');
    chosen.length = 0;
    await userEvent.click((await run())[0]!);
    await landed(r);
    expect(chosen).toEqual([]);
  });

  it('makes this computer current first when it is not', async () => {
    const r = await renderPage(page, { path: PLACE, computer: false });
    await placeRow('web');
    await userEvent.click((await run())[0]!);
    await landed(r);
    expect(chosen).toEqual([atlas.id]);
    expect(coreModule.rememberedComputerId()).toBe(atlas.id);
  });

  it('with nothing of the person\'s, the empty place carries it, once', async () => {
    nothing.on = true;
    const r = await renderPage(page, { path: PLACE });
    expect(await screen.findByText(words.empty, undefined, SLOW)).toBeInTheDocument();
    expect(await run()).toHaveLength(1);
    await userEvent.click((await run())[0]!);
    await landed(r);
  });

  it('is not offered while the page Programs is hidden, nor is the way to a program\'s settings', async () => {
    hidden.add('programs');
    await renderPage(page, { path: PLACE });
    await unfoldedRow('web');
    expect(screen.queryByRole('button', { name: words.run })).toBeNull();
    expect(screen.queryByRole('button', { name: words['detail.page'] })).toBeNull();
  });
});
