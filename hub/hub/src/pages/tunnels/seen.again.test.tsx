// Vitest: a shared place that drops, comes back and drops again hours later: "First seen" tells the time of this drop.
import { afterEach, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, programRoutes, reply, type FixtureRule } from '@core';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const S = 'S-1111aaaa-7b3d-4e21-9a55-0c1d2e3f4a51';
const HOURS_3 = 3 * 3_600_000;
const world = { up: true };
const program = { id: 140, name: 'hoody-tunnel', status: 'running', states_known: true, hoody_kit: true, lazy_load: true, autorestart: 'always', instances: [] };
const session = { sessionId: S, peerAddr: '203.0.113.42:51234', protocol: 'v2', activeStreams: 1, exposeBindings: [{ bindId: 1, computerPort: 3000 }], pullBindings: [] };
const rules: FixtureRule[] = [
  reply(programRoutes.overview, () => answers.ok({ programs: [program], features: [] })),
  reply(routes.health, () => answers.ok({ status: 'ok', service: 'hoody-tunnel', started: '2026-11-24T01:00:00.000Z' })),
  reply(routes.tunnels, () => answers.ok({ sessions: world.up ? [session] : [], orphanedSessions: world.up ? 0 : 1 })),
  reply(routes.sessions, () => answers.ok({ sessions: world.up ? [{ sessionId: S, maxStreams: 64 }] : [] })),
  reply(routes.bindings, () => answers.ok({ bindings: [{ port: 3000, kind: 'http', mode: 'expose', sessionId: S, bindId: 1 }] })),
];
const row = (held: boolean): Element | null => document.querySelector(`[data-row-id="${held ? 'r~' : ''}${S}~1"]`);
const turn = async (up: boolean): Promise<void> => {
  world.up = up;
  await userEvent.click(screen.getByRole('button', { name: strings.refresh }));
  await waitFor(() => expect(row(!up)).not.toBeNull(), { timeout: 15_000 });
};
const seenAt = (): number => Date.parse(row(true)?.querySelector('time')?.getAttribute('datetime') ?? '');

afterEach(() => { vi.restoreAllMocks(); });

it('the second drop is not shown with the time of the first', async () => {
  await renderPage(page, { rules });
  await waitFor(() => expect(row(false)).not.toBeNull(), { timeout: 30_000 });
  await turn(false);
  const first = seenAt();
  expect(Math.abs(Date.now() - first)).toBeLessThan(60_000);
  await turn(true);
  const real = Date.now.bind(Date);
  vi.spyOn(Date, 'now').mockImplementation(() => real() + HOURS_3);
  await turn(false);
  expect(Math.abs(Date.now() - seenAt())).toBeLessThan(60_000);
}, 90_000);
