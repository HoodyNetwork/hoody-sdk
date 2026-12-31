// The last lines of a program in its unfolded row, as the program manager really answers: a log that is not there is a 400, never an
// empty 200, and a program with a range of ports has one log for each port.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answers, reply, type FixtureRequest } from '@core';
import { interpolate } from '@kit';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { findOpenedPlace } from './opened.testing';
import page from './page';
import { programLogRoute } from './parts/inside/programs/reads';
import own from './parts/inside/programs/strings.en.json';
import { routes } from './routes';

vi.setConfig({ testTimeout: 60_000 });
afterEach(cleanup);
const SLOW = { timeout: 20_000 };

const base = { states_known: true, boot: true, autorestart: 'always', hoody_kit: false, enabled: true };
const list = reply(routes.programsOverview, () => answers.ok({ programs: [
  { ...base, id: 3, name: 'worker', status: 'fatal', instances: [] },
  { ...base, id: 4, name: 'half', status: 'running', port_range: { start: 9000, end: 9001 }, instances: [{ port: 9000, status: 'running' }, { port: 9001, status: 'fatal' }] },
  { ...base, id: 2, name: 'pool', status: 'running', port_range: { start: 8000, end: 8001 }, instances: [{ port: 8000, status: 'running' }, { port: 8001, status: 'running' }] },
] }));

async function unfold(name: string, log: (r: FixtureRequest) => ReturnType<typeof answers.ok>) {
  await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=programs', rules: [list, reply(programLogRoute, log)] });
  const place = await findOpenedPlace({ timeout: 30_000 });
  const button = await within(place).findByRole('button', { name, expanded: false }, SLOW);
  await userEvent.click(button);
  return place;
}

describe('the last lines of a program', () => {
  it('that failed and has no error log are those of its normal output', async () => {
    const place = await unfold('worker', (r) => (r.query?.type === 'stderr' ? answers.refused(400, 'BAD_REQUEST') : answers.ok({ logs: 'gave up after 5 tries' })));
    expect(await within(place).findByText('gave up after 5 tries', undefined, SLOW)).toBeInTheDocument();
  });

  it('that has no log at all are said to be missing, not unreadable', async () => {
    const place = await unfold('worker', () => answers.refused(400, 'BAD_REQUEST'));
    expect(await within(place).findByText(own['log.no'], undefined, SLOW)).toBeInTheDocument();
    expect(within(place).queryByText(own['log.failed'])).toBeNull();
  });

  it('with a range of ports of which one broke are the errors of that one', async () => {
    const asked: string[] = [];
    await unfold('half', (r) => { asked.push(`${r.query?.port} ${r.query?.type}`); return answers.ok({ logs: 'address in use' }); });
    expect(await screen.findByText('address in use', undefined, SLOW)).toBeInTheDocument();
    expect(asked).toEqual(['9001 stderr']);
    expect(screen.getByRole('heading', { name: interpolate(own['log.lastPort'], { port: 9001 }) })).toBeInTheDocument();
  });

  it('with a range of ports are asked for one port, which is named', async () => {
    const asked: unknown[] = [];
    await unfold('pool', (r) => { asked.push(r.query?.port); return r.query?.port ? answers.ok({ logs: 'ready' }) : answers.refused(400, 'BAD_REQUEST'); });
    expect(await screen.findByText('ready', undefined, SLOW)).toBeInTheDocument();
    await waitFor(() => expect(asked.map(String)).toEqual(['8000']));
    expect(screen.getByRole('heading', { name: interpolate(own['log.lastPort'], { port: 8000 }) })).toBeInTheDocument();
  });
});
