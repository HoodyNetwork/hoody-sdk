// Vitest: the inspector of a shared place whose device drops and comes back. The row's id changes both times; the place
// is the same, so the inspector stays on it and says what it is doing now, and its row stays the marked one.
import { expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, programRoutes, reply, type FixtureRule } from '@core';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const S = 'S-1111aaaa-7b3d-4e21-9a55-0c1d2e3f4a51';
const OTHER = 'S-2222bbbb-7b3d-4e21-9a55-0c1d2e3f4a52';
const HOME = '203.0.113.42:51234';
const world = { up: true, listed: true, peer: HOME };
const program = { id: 140, name: 'hoody-tunnel', status: 'running', states_known: true, hoody_kit: true, lazy_load: true, autorestart: 'always', instances: [] };
const session = (sessionId: string, computerPort: number) => ({ sessionId, peerAddr: sessionId === S ? world.peer : HOME, protocol: 'v2', activeStreams: 1, exposeBindings: [{ bindId: 1, computerPort }], pullBindings: [] });
const listener = (sessionId: string, port: number) => ({ port, kind: 'http', mode: 'expose', sessionId, bindId: 1 });
// A second device stays connected throughout, so the list never becomes the empty page.
const rules: FixtureRule[] = [
  reply(programRoutes.overview, () => answers.ok({ programs: [program], features: [] })),
  reply(routes.health, () => answers.ok({ status: 'ok', service: 'hoody-tunnel', started: '2026-11-24T01:00:00.000Z' })),
  reply(routes.tunnels, () => answers.ok({ sessions: [...(world.up ? [session(S, 3000)] : []), session(OTHER, 4000)], orphanedSessions: world.up ? 0 : 1 })),
  reply(routes.sessions, () => answers.ok({ sessions: [...(world.up ? [{ sessionId: S, maxStreams: 64 }] : []), { sessionId: OTHER, maxStreams: 64 }] })),
  reply(routes.bindings, () => answers.ok({ bindings: [...(world.listed ? [listener(S, 3000)] : []), listener(OTHER, 4000)] })),
];
const row = (held: boolean): Element | null => document.querySelector(`[data-row-id="${held ? 'r~' : ''}${S}~1"]`);
const refresh = (): Promise<void> => userEvent.click(screen.getByRole('button', { name: strings.refresh }));
const pane = (): HTMLElement => screen.getByRole('region', { name: 'Details' });

it('stays open on the same place while its device drops and comes back, and says so only when the place is gone', async () => {
  Object.assign(world, { up: true, listed: true });
  await renderPage(page, { rules, path: `/tunnels?sel=${encodeURIComponent(`${S}~1`)}` });
  await waitFor(() => expect(row(false)).toHaveAttribute('aria-selected', 'true'), { timeout: 15_000 });
  expect(await within(pane()).findByText(strings['status.connected'])).toBeInTheDocument();

  world.up = false;
  await refresh();
  await waitFor(() => expect(row(true)).toHaveAttribute('aria-selected', 'true'), { timeout: 15_000 });
  expect(within(pane()).getByText(strings['status.reconnecting'])).toBeInTheDocument();
  expect(screen.queryByText(strings['detail.notFound'])).toBeNull();

  world.up = true;
  await refresh();
  await waitFor(() => expect(row(false)).toHaveAttribute('aria-selected', 'true'), { timeout: 15_000 });
  expect(within(pane()).getByText(strings['status.connected'])).toBeInTheDocument();

  Object.assign(world, { up: false, listed: false });
  await refresh();
  expect(await screen.findByText(strings['detail.notFound'], {}, { timeout: 15_000 })).toBeInTheDocument();
}, 90_000);

it('Show is for the address it was pressed for: a device back from another network is masked again', async () => {
  Object.assign(world, { up: true, listed: true, peer: HOME });
  await renderPage(page, { rules, path: `/tunnels?sel=${encodeURIComponent(`${S}~1`)}` });
  await waitFor(() => expect(row(false)).toHaveAttribute('aria-selected', 'true'), { timeout: 15_000 });
  await userEvent.click(await within(pane()).findByRole('button', { name: strings['from.showLabel'] }));
  expect(pane().textContent).toContain('203.0.113.42');

  world.up = false;
  await refresh();
  await waitFor(() => expect(row(true)).toHaveAttribute('aria-selected', 'true'), { timeout: 15_000 });
  Object.assign(world, { up: true, peer: '198.51.100.7:40000' });
  await refresh();
  await waitFor(() => expect(row(false)).toHaveAttribute('aria-selected', 'true'), { timeout: 15_000 });
  expect(await within(pane()).findByRole('button', { name: strings['from.showLabel'] })).toBeInTheDocument();
  expect(pane().textContent).not.toContain('198.51.100.7');
  world.peer = HOME;
}, 90_000);

it('an address kept from while the device was away opens the place once it is back', async () => {
  Object.assign(world, { up: true, listed: true });
  await renderPage(page, { rules, path: `/tunnels?sel=${encodeURIComponent(`r~${S}~1`)}` });
  await waitFor(() => expect(row(false)).toHaveAttribute('aria-selected', 'true'), { timeout: 15_000 });
  expect(within(pane()).getByText(strings['status.connected'])).toBeInTheDocument();
}, 60_000);
