// Point at a computer, the program picked from what runs there: the first app's port is taken only for a computer the person
// just chose. A point that exists keeps its own port, whatever else runs on its computer, and a change made elsewhere shows as it is.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computerRuntimeRoute, fixtureWorld, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { invalidate } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => { cleanup(); resetFixtureServer(); });

const T = { timeout: 15000 };
const ok = (data: unknown): FixtureAnswer => ({ status: 200, body: { statusCode: 200, message: 'OK', data } });
const atlas = fixtureWorld.computer('atlas').id;
const other = fixtureWorld.computer('borealis').id;
const at = (computer: string, port: number) => ({ computer_id: computer, host: 'www', apex: 'none', status: 'active', port, program: 'http', target_path: null });
const DOMAIN = {
  id: 'd00000000000000000000001', name: 'ada.dev', tld: 'dev', status: 'active', holds: [], registration_mode: 'own_name',
  registrant: { first_name: null, last_name: null, organization: null, email: null, country: 'CA' }, created_at: '2026-01-01T00:00:00.000Z', registered_at: '2026-01-01T00:00:00.000Z',
  expires_at: '2027-06-01T00:00:00.000Z', transfer_lock: true, nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'verified', deadline_at: null, email_masked: 'a**@example.com' },
  renewal: { auto_renew: true, renew_lead_days: 35, renews_at: '2027-04-27T00:00:00.000Z', charge_cents: 1699, will_renew: true, wallet_coverage: 'covers_term' },
  dns: { zone_version: 8, etag: 'zone:v8', publish_status: 'published', published_at: null }, mail: null,
};
/** The page with what each computer runs (one web app on its port). */
async function open(first: ReturnType<typeof at> | null, runs: Record<string, number>, slow?: { id: string; until: Promise<void> }) {
  let point = first;
  const sent: Record<string, unknown>[] = [];
  await renderPage(page, {
    path: '/domains/ada.dev?tab=point', realm: 'all',
    rules: [
      reply(routes.domain, () => ok({ ...DOMAIN, point })),
      reply(routes.records, () => ok({ items: [], zone_version: 8, etag: 'zone:v8' })),
      reply(routes.point, (req: FixtureRequest) => { sent.push(req.body as Record<string, unknown>); return ok({ point, publish_status: 'published', https_only: true }); }),
      reply(routes.unpoint, () => { point = null; return ok({ point: null, publish_status: 'published', was_pointed: true }); }),
      reply(computerRuntimeRoute, async (req: FixtureRequest) => {
        if (slow && req.path.includes(slow.id)) await slow.until;
        const port = Object.entries(runs).find(([id]) => req.path.includes(id))?.[1];
        return { status: 200, body: { data: { runtime_info: { network_services: port ? [{ port, program: 'node', protocol: 'tcp', ip: '0.0.0.0' }] : [], terminals: [], displays: [] } } } };
      }),
    ],
  });
  return { sent, user: userEvent.setup(), elsewhere: async (to: ReturnType<typeof at>) => { point = to; await act(async () => { await invalidate(['domain']); }); } };
}
const port = () => screen.getByRole('textbox', { name: strings['point.port'] }) as HTMLInputElement;
const program = () => screen.getByRole('button', { name: new RegExp(`^${strings['one.point.program']}|${strings['one.point.program']}$`) });
const save = () => screen.getAllByRole('button', { name: strings['point.goAgain'] })[0]!;
const choose = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.click(screen.getByRole('button', { name: new RegExp(strings['point.computer']) }));
  await user.click(await screen.findByRole('option', { name: new RegExp(name) }, T));
};
const settle = () => act(async () => { await new Promise((r) => { setTimeout(r, 300); }); });

describe('the program of a point', () => {
  it('a point on a port no listed app has keeps it, with nothing to save', async () => {
    await open(at(atlas, 9000), { [atlas]: 3000 });
    await waitFor(() => expect(port().value).toBe('9000'), T);
    await settle();
    expect(port().value).toBe('9000');
    expect(isOff(save())).toBe(true);
  }, 60_000);

  it('another computer starts with its first app; the pointed one chosen again has its own port back', async () => {
    const { sent, user } = await open(at(atlas, 9000), { [atlas]: 3000, [other]: 4000 });
    await waitFor(() => expect(port().value).toBe('9000'), T);
    await choose(user, 'borealis');
    await waitFor(() => expect(program().textContent).toContain('4000'), T);
    expect(isOff(save())).toBe(false);
    await choose(user, 'atlas');
    await waitFor(() => expect(port().value).toBe('9000'), T);
    await settle();
    expect(port().value).toBe('9000');
    expect(isOff(save())).toBe(true);
    expect(sent).toEqual([]);
  }, 60_000);

  it('while what runs on the chosen computer is read, nothing can be sent with the port of the one before', async () => {
    let answer = () => {};
    const until = new Promise<void>((r) => { answer = r; });
    const { sent, user } = await open(at(atlas, 9000), { [atlas]: 3000, [other]: 4000 }, { id: other, until });
    await waitFor(() => expect(port().value).toBe('9000'), T);
    await choose(user, 'borealis');
    await settle();
    expect(isOff(save())).toBe(true);
    await user.click(save());
    expect(sent).toEqual([]);
    await act(async () => { answer(); await until; });
    await waitFor(() => expect(program().textContent).toContain('4000'), T);
    expect(isOff(save())).toBe(false);
    await user.click(save());
    await waitFor(() => expect(sent).toHaveLength(1), T);
    expect(sent[0]).toMatchObject({ computer_id: other, port: 4000 });
  }, 60_000);

  it('pointed elsewhere on another device: the form shows that computer with its port, not an app of the old one', async () => {
    const { elsewhere } = await open(at(atlas, 9000), { [atlas]: 3000, [other]: 4000 });
    await waitFor(() => expect(port().value).toBe('9000'), T);
    await elsewhere(at(other, 9100));
    await waitFor(() => expect(port().value).toBe('9100'), T);
    await settle();
    expect(port().value).toBe('9100');
    expect(isOff(save())).toBe(true);
  }, 60_000);

  it('stopped: the form is a new point\'s, and a computer where nothing runs shows port 80', async () => {
    const { user } = await open(at(atlas, 9000), { [atlas]: 3000 });
    await waitFor(() => expect(port().value).toBe('9000'), T);
    await user.click(screen.getAllByRole('button', { name: strings['point.stop'] })[0]!);
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['point.stop'] }));
    await waitFor(() => expect(isOff(program())).toBe(true), T);
    await choose(user, 'borealis');
    await waitFor(() => expect(port().value).toBe('80'), T);
  }, 60_000);

  it('a port the person typed stays when they choose another computer', async () => {
    const { user } = await open(at(atlas, 9000), { [atlas]: 3000, [other]: 4000 });
    await waitFor(() => expect(port().value).toBe('9000'), T);
    await user.type(port(), '{Control>}a{/Control}9191');
    await user.tab();
    await choose(user, 'borealis');
    await settle();
    expect(port().value).toBe('9191');
  }, 60_000);
});
