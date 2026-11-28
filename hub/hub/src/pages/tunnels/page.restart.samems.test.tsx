// A restart whose health answer is stamped in the same millisecond its sibling row reads went out: the rows of
// that refresh were served by the old run, and the same timestamp proves nothing about when they were answered. They
// never show as the new run's, neither through the refresh's own commit nor through the render's first snapshot; the new
// run's rows show from the next read.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
// What each read answers: health names the run that answered it; the row reads `session`'s rows.
const world: { session: string; started: string } = { session: OLD, started: START_1 };
const program = { id: 140, name: 'hoody-tunnel', status: 'running', states_known: true, hoody_kit: true, lazy_load: true, autorestart: 'always', instances: [] };
const rules: FixtureRule[] = [
  reply(programRoutes.overview, () => answers.ok({ programs: [program], features: [] })),
  reply(routes.health, () => answers.ok({ status: 'ok', service: 'hoody-tunnel', started: world.started })),
  reply(routes.tunnels, () => answers.ok({ sessions: [{ sessionId: world.session, peerAddr: '203.0.113.42:51234', protocol: 'v2', activeStreams: 1, exposeBindings: [{ bindId: 1, computerPort: 3000 }], pullBindings: [] }], orphanedSessions: 0 })),
  reply(routes.sessions, () => answers.ok({ sessions: [{ sessionId: world.session, maxStreams: 64 }] })),
  reply(routes.bindings, () => answers.ok({ bindings: [{ port: 3000, kind: 'http', mode: 'expose', sessionId: world.session, bindId: 1 }] })),
];
const shows = (id: string) => screen.queryAllByText(new RegExp(`Session ${id.slice(2, 8)}`)).length > 0;

beforeEach(() => {
  // eslint-disable-next-line no-restricted-globals -- each test starts with no held change kept by an earlier one
  localStorage.removeItem('hub.v3.changes');
  resetChanges();
  resetDisconnectForTests();
  Object.assign(world, { session: OLD, started: START_1 });
});
afterEach(() => vi.restoreAllMocks());

describe('tunnels: a restart stamped in the millisecond its row reads went out', () => {
  it("keeps that refresh's old-run rows off the new run; the next read shows the new run's", async () => {
    await renderPage(page, { rules });
    await waitFor(() => expect(shows(OLD)).toBe(true), { timeout: 10000 });
    // The new run answers health; the row reads of this refresh were still served by the old one. One clock tick for
    // the whole refresh: the reads go out, and every answer is stamped, at the same millisecond.
    world.started = START_2;
    const tick = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(tick);
    await userEvent.click(screen.getByRole('button', { name: strings.refresh }));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
    });
    // Seen as a restart (the old run's snapshot is gone), and its rows are not taken for the new run's.
    expect(shows(OLD)).toBe(false);
    clock.mockRestore();
    // The next refresh goes out after the restart was seen (the clock moved on).
    await act(async () => {
      await new Promise((r) => setTimeout(r, 5));
    });
    world.session = NEW;
    await userEvent.click(screen.getByRole('button', { name: strings.refresh }));
    await waitFor(() => expect(shows(NEW)).toBe(true), { timeout: 5000 });
    expect(shows(OLD)).toBe(false);
  });
});
