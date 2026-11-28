// A restart seen by /health while a row read sent before it is still in flight: that read
// answers after the health answer with the old run's sessions. When it arrived proves nothing, so its rows never show as
// the new run's; the page reads the new run's rows at once instead of waiting for the next poll.
import { beforeEach, describe, expect, it } from 'vitest';
import { answers, programRoutes, reply, type FixtureRule } from '@core';
import { resetChanges } from '@core/changes';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { resetDisconnectForTests } from './disconnect';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const OLD = 'S-1111aaaa-7b3d-4e21-9a55-0c1d2e3f4a51';
const NEW = 'S-2222bbbb-41c6-4f8a-b2d3-5e6f7a8b9c02';
const START_1 = '2026-11-24T01:00:00.000Z';
const START_2 = '2026-11-24T01:05:00.000Z';
const world: { session: string; started: string; hold: Promise<void> | null } = { session: OLD, started: START_1, hold: null };
const program = { id: 140, name: 'hoody-tunnel', status: 'running', states_known: true, hoody_kit: true, lazy_load: true, autorestart: 'always', instances: [] };
const tunnelsOf = (id: string) => ({ sessions: [{ sessionId: id, peerAddr: '203.0.113.42:51234', protocol: 'v2', activeStreams: 1, exposeBindings: [{ bindId: 1, computerPort: 3000 }], pullBindings: [] }], orphanedSessions: 0 });
const rules: FixtureRule[] = [
  reply(programRoutes.overview, () => answers.ok({ programs: [program], features: [] })),
  reply(routes.health, () => answers.ok({ status: 'ok', service: 'hoody-tunnel', started: world.started })),
  // A held read was sent while the old run still served it: it answers with the old run's session, late.
  reply(routes.tunnels, async () => {
    const h = world.hold;
    if (!h) return answers.ok(tunnelsOf(world.session));
    world.hold = null;
    await h;
    return answers.ok(tunnelsOf(OLD));
  }),
  reply(routes.sessions, () => answers.ok({ sessions: [{ sessionId: world.session, maxStreams: 64 }] })),
  reply(routes.bindings, () => answers.ok({ bindings: [{ port: 3000, kind: 'http', mode: 'expose', sessionId: world.session, bindId: 1 }] })),
];
const shows = (id: string) => screen.queryAllByText(new RegExp(`Session ${id.slice(2, 8)}`)).length > 0;

beforeEach(() => {
  // eslint-disable-next-line no-restricted-globals -- each test starts with no held change kept by an earlier one
  localStorage.removeItem('hub.v3.changes');
  resetChanges();
  resetDisconnectForTests();
  Object.assign(world, { session: OLD, started: START_1, hold: null });
});

describe('tunnels: an old-run answer that arrives after the restart was seen', () => {
  it('is dropped, and the new run\'s rows are read at once', async () => {
    await renderPage(page, { rules });
    await waitFor(() => expect(shows(OLD)).toBe(true), { timeout: 10000 });
    let release = () => {};
    world.hold = new Promise<void>((r) => {
      release = r;
    });
    Object.assign(world, { started: START_2, session: NEW });
    await userEvent.click(screen.getByRole('button', { name: strings.refresh }));
    // The health answer (the new start) is in before the held row read answers.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 300));
      release();
    });
    await waitFor(() => expect(shows(NEW)).toBe(true), { timeout: 5000 });
    expect(shows(OLD)).toBe(false);
  });
});
