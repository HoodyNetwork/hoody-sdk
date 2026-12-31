// The Overview's desktop: which one a press shows, that nothing later puts another in its place, and that a restart leaves no
// picture of the run before.
// drawn: it proves that the very same frame element stays on the page while later answers of the computer come in.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, computerLifecycleRoute, computerStatsRoute, reply, resetRestarts, versionRoute } from '@core';
import { interpolate } from '@kit';
import page from './page';
import own from './parts/inside/overview/strings.en.json';
import { routes } from './routes';
import strings from './strings.en.json';

const ATLAS = { name: 'atlas' };
const DESKTOP = { name: interpolate(own['desk.of'], ATLAS) };
const OVERVIEW = '/computers?sel=atlas.00a1';
const SLOW = { timeout: 8000 };

const runs = (...desktops: number[]) => answers.ok({ data: { runtime_info: {
  network_services: [], terminals: [], displays: desktops.map((n) => ({ display: 1600 + n, state: 'live', connected_clients: 0, windows: [] })),
} } });
/** The computer's answer about what is open on it, as the test sets it. */
const runtime = (answer: () => unknown) => reply(routes.runtime, answer as () => ReturnType<typeof runs>, { when: (r) => r.query.runtime !== undefined });
const figure = () => screen.findByRole('figure', DESKTOP, SLOW);
const show = async (desktop: HTMLElement) => userEvent.click(await within(desktop).findByRole('button', { name: 'Show desktop' }, SLOW));

const proto = HTMLImageElement.prototype as unknown as { decode?: () => Promise<void> };
const had = proto.decode;
beforeEach(() => {
  proto.decode = () => Promise.resolve();
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:one', revokeObjectURL: () => undefined }));
});
afterEach(() => {
  if (had) proto.decode = had; else delete proto.decode;
  vi.unstubAllGlobals();
});

it('the desktop that is shown stays, whatever the computer says later, until it is paused', async () => {
  let answer: () => unknown = () => runs(2);
  const { queryClient } = await renderPage(page, { path: OVERVIEW, rules: [runtime(() => answer())] });
  const again = (next: () => unknown) => act(async () => { answer = next; await queryClient.refetchQueries(); });
  const desktop = await figure();
  await again(() => runs(2));
  await show(desktop);
  await waitFor(() => expect(desktop.querySelector('iframe')).not.toBeNull(), SLOW);
  const frame = desktop.querySelector('iframe')!;
  expect(frame.getAttribute('src')).toMatch(/-desktop-2\./);
  for (const next of [() => answers.refused(500, 'SERVER_ERROR'), () => runs(1, 2), () => runs()]) {
    await again(next);
    expect(desktop.querySelector('iframe')).toBe(frame);
  }
  await userEvent.click(within(desktop).getByRole('button', { name: 'Pause' }));
  expect(await within(desktop).findByText(own['desk.none'], {}, SLOW)).toBeVisible();
}, 60000);

it.each([['another desktop than the first runs', [2]], ['none runs', []]] as const)('a press before the first answer waits for it: %s', async (_name, desktops) => {
  let tell: () => void = () => undefined;
  const told = new Promise<void>((done) => { tell = done; });
  await renderPage(page, { path: OVERVIEW, rules: [runtime(async () => { await told; return runs(...desktops); })] });
  const desktop = await figure();
  await show(desktop);
  expect(desktop).toHaveAttribute('data-live', 'on');
  expect(desktop.querySelector('iframe')).toBeNull();
  await act(async () => { tell(); await told; });
  if (desktops.length) {
    await waitFor(() => expect(desktop.querySelector('iframe')?.getAttribute('src')).toMatch(/-desktop-2\./), SLOW);
  } else {
    expect(await within(desktop).findByText(own['desk.none'], {}, SLOW)).toBeVisible();
    expect(desktop.querySelector('iframe')).toBeNull();
  }
}, 60000);

it('a restart from here while the list goes on saying "running": the desktop stands calm after it, without the picture of before', async () => {
  let restarted = false;
  let asked = 0;
  try {
    await renderPage(page, { path: OVERVIEW, rules: [
      reply(computerLifecycleRoute, () => { restarted = true; return answers.ok({ data: {} }); }),
      reply(versionRoute, () => (asked++ < 2 ? answers.pending5xx() : answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [] })), { when: () => restarted }),
      // Its start time never tells: it is long before the picture. The version alone proves the restart.
      reply(computerStatsRoute, () => answers.ok({ data: {
        hoody_programs: { running_version: restarted ? '20261228-124500' : '20261224-101112', available_version: '20261228-124500', update_ready: !restarted },
        started_at: '2024-12-24T22:20:00Z', started_at_exact: true,
      } })),
    ] });
    const desktop = await figure();
    await show(desktop);
    await waitFor(() => expect(desktop.querySelector('iframe')).not.toBeNull(), SLOW);
    fireEvent.load(desktop.querySelector('iframe')!);
    await userEvent.click(within(desktop).getByRole('button', { name: 'Pause' }));
    // The frame itself draws a small sign, never an <img>: the only one is the last picture.
    await waitFor(() => expect(desktop.querySelector('img')).not.toBeNull(), SLOW);
    await show(desktop);
    const head = within(screen.getByRole('heading', { level: 1, name: 'atlas' }).closest('header') as HTMLElement);
    await userEvent.click(head.getByRole('button', { name: interpolate(strings['menu.actions'], ATLAS) }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.restart'] }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Restart' }));
    await waitFor(() => expect(desktop).toHaveAttribute('data-live', 'off'), SLOW);
    await waitFor(() => expect(desktop).toHaveAttribute('data-live', 'rest'), { timeout: 40_000 });
    expect(desktop.querySelector('iframe')).toBeNull();
    expect(desktop.querySelector('img')).toBeNull();
  } finally { act(() => resetRestarts()); }
}, 60000);

it('a paused computer says so once, on its screen, and never that it is stopped', async () => {
  await renderPage(page, { path: '/computers?sel=fjord.00f6' });
  const desktop = await screen.findByRole('figure', { name: interpolate(own['desk.of'], { name: 'fjord' }) }, SLOW);
  expect(within(desktop).getByText('fjord is paused')).toBeInTheDocument();
  expect(within(desktop).queryByText('Paused')).toBeNull();
  expect(within(desktop).queryByText('Stopped')).toBeNull();
  // Behind the words stands the desktop's wallpaper, nearly out, and before it the computer itself: alone it would look as if it ran.
  expect(desktop.querySelector('[data-tone="off"]')).not.toBeNull();
  expect(desktop.querySelector('[data-illus="computerpaused"]')).not.toBeNull();
});
