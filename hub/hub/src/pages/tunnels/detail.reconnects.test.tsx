// Vitest: the inspector of a shared place whose device drops and comes back. The row's id changes both times; the place
// is the same, so the inspector stays on it and says what it is doing now.
import { expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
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
type Client = Awaited<ReturnType<typeof renderPage>>['queryClient'];
/** The opened port stands in the list's place, without the list's Refresh: the page's next read is asked for here. */
const refresh = (qc: Client): Promise<void> => act(async () => { await qc.refetchQueries(); });
/** The opened port, saying this of its device. */
const says = (word: string): Promise<void> => waitFor(() => {
  expect(screen.getByRole('heading', { name: 'Port 3000' })).toBeInTheDocument();
  expect(screen.getAllByText(word).length).toBeGreaterThan(0);
}, { timeout: 15_000 });

it('stays open on the same place while its device drops and comes back, and says so only when the place is gone', async () => {
  Object.assign(world, { up: true, listed: true });
  const { queryClient } = await renderPage(page, { rules, path: `/tunnels?sel=${encodeURIComponent(`${S}~1`)}` });
  await says(strings['status.connected']);

  world.up = false;
  await refresh(queryClient);
  await says(strings['status.reconnecting']);
  expect(screen.queryByText(strings['detail.notFound'])).toBeNull();

  world.up = true;
  await refresh(queryClient);
  await says(strings['status.connected']);

  Object.assign(world, { up: false, listed: false });
  await refresh(queryClient);
  expect(await screen.findByText(strings['detail.notFound'], {}, { timeout: 15_000 })).toBeInTheDocument();
}, 90_000);

it('Show is for the address it was pressed for: a device back from another network is masked again', async () => {
  Object.assign(world, { up: true, listed: true, peer: HOME });
  const { queryClient } = await renderPage(page, { rules, path: `/tunnels?sel=${encodeURIComponent(`${S}~1`)}` });
  await says(strings['status.connected']);
  await userEvent.click(await screen.findByRole('button', { name: strings['from.showLabel'] }));
  expect(document.body.textContent).toContain('203.0.113.42');

  world.up = false;
  await refresh(queryClient);
  await says(strings['status.reconnecting']);
  Object.assign(world, { up: true, peer: '198.51.100.7:40000' });
  await refresh(queryClient);
  await says(strings['status.connected']);
  expect(await screen.findByRole('button', { name: strings['from.showLabel'] })).toBeInTheDocument();
  expect(document.body.textContent).not.toContain('198.51.100.7');
  world.peer = HOME;
}, 90_000);

it('an address kept from while the device was away opens the place once it is back', async () => {
  Object.assign(world, { up: true, listed: true });
  await renderPage(page, { rules, path: `/tunnels?sel=${encodeURIComponent(`r~${S}~1`)}` });
  await says(strings['status.connected']);
}, 60_000);
