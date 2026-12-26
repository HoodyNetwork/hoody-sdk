// Apps on a computer that is too old: an app that could not open, and From GitHub, each offer the restart of that computer.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import { routes as agentRoutes } from '@ask/io';
import { answers, computerLifecycleRoute, fixtureWorld, reply, resetRestarts, useCurrentComputer, type FixtureAnswer } from '@core';
import type { PageManifest, ShellData } from '@kit';
import restart from '@kit/states/RestartComputer.strings.en.json';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GitHubPane } from './github/GitHubPane';
import { harness } from './launch/harness';
import { useApps } from './launch/useApps';
import type { OpenApp } from './logic';
import strings from './strings.en.json';

// One launch this computer refused as too old, beside the fixture state's own.
const T = vi.hoisted(() => ({ refused: null as unknown }));
vi.mock('@app/fixtures', async (orig) => {
  const real = await orig<typeof Fixtures>();
  return {
    ...real,
    fixtureSource: (id: string) => {
      const src = real.fixtureSource(id);
      return { ...src, useQuery: <R,>(key: string) => { const q = src.useQuery<R>(key); return key === 'opened' && q.data !== undefined ? { ...q, data: [T.refused] as R } : q; } };
    },
  };
});

const atlas = fixtureWorld.current;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] };
const slow = { timeout: 20_000 };
const says = (key: keyof typeof restart): string => restart[key].replaceAll('{{name}}', 'atlas');
const own = strings['fail.outdated'];

let sent: string[];
let answer: FixtureAnswer;
const lifecycle = () => reply(computerLifecycleRoute, (r) => { sent.push(r.path); return answer; });
const restarts = (): (string | null)[] => screen.queryAllByRole('button', { name: /^Restart atlas/ }).map((b) => b.textContent);
const ask = async (): Promise<HTMLElement> => {
  await userEvent.click(screen.getByRole('button', { name: 'Restart atlas' }));
  return screen.findByRole('alertdialog', { name: 'Restart atlas?' });
};
const press = async (box: HTMLElement, name: string): Promise<void> => { await userEvent.click(within(box).getByRole('button', { name })); };
const openApp = async (): Promise<void> => {
  await renderPage(harness, { path: '/apps?appsel=f00d01', shell, rules: [lifecycle()] });
  expect(await screen.findByText(`${own} ${says('brings')}`, undefined, slow)).toBeVisible();
};

beforeEach(() => {
  sent = [];
  answer = answers.ok({ status: 'success', data: {} });
  T.refused = { key: 'f00d01', name: 'htop', catalogId: 'htop', app: 'htop', opensIn: 'terminal', state: 'not_started', code: 'needs_update', terminal: null, handle: 'f00d01', source: 'Installed', command: '', settings: [], urls: {}, startedAt: Date.now() - 60_000, computer: atlas.id } satisfies OpenApp;
});
afterEach(() => resetRestarts());

it('an app that could not open: the band asks first, then restarts atlas once', async () => {
  await openApp();
  expect(restarts()).toEqual(['Restart atlas']);
  await press(await ask(), 'Not now');
  expect(sent).toEqual([]);
  await press(await ask(), 'Restart');
  expect(await screen.findByText(says('now.thenAgain'))).toBeVisible();
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatch(new RegExp(`/${atlas.id}/restart$`));
}, 60_000);

it('the restart refused: who can restart it, or that nothing changed; "Check again" each time and no success', async () => {
  await openApp();
  for (const [refusal, words] of [[answers.refused(403, 'FORBIDDEN'), says('noRight')], [answers.refused(400, 'BAD_REQUEST'), says('refused')]] as const) {
    answer = refusal;
    await screen.findByText(`${own} ${says('brings')}`);
    await press(await ask(), 'Restart');
    const line = await screen.findByText(`${own} ${words}`);
    expect(screen.queryByText(/Restarting|has restarted/)).toBeNull();
    expect(restarts()).toEqual([]);
    await press(line.parentElement!, says('again'));
  }
  expect(sent).toHaveLength(2);
}, 60_000);

function Pane() {
  const target = useCurrentComputer();
  return <GitHubPane a={useApps({ target, nav: { select: () => undefined } })} target={target} />;
}
const github: PageManifest = { ...harness, load: () => Promise.resolve({ default: Pane }) };

it('From GitHub, Start on an agent that is too old: "Restart atlas" once, and asks first', async () => {
  await renderPage(github, { path: '/apps', shell, rules: [
    lifecycle(),
    reply(agentRoutes.health, answers.ok({ status: 'ok' })),
    reply(agentRoutes.version, answers.ok({ api_version: '1.0.0', capabilities: [] })),
    reply(agentRoutes.authStatus, answers.ok({ auth_active: true, account_id: fixtureWorld.account.id, owner_fingerprint: 'fp', restriction: 'none' })),
  ] });
  await userEvent.type(await screen.findByRole('textbox', { name: strings['gh.address'] }, slow), 'https://github.com/octo/demo{Enter}');
  await userEvent.click(await screen.findByRole('button', { name: strings['gh.start'] }));
  const why = strings['gh.blockNotSent'].replace('{{reason}}', strings['gh.block.unsupported'].replace('{{computer}}', 'atlas'));
  expect(await screen.findByText(`${why} ${says('brings')}`, undefined, slow)).toBeVisible();
  expect(restarts()).toEqual(['Restart atlas']);
  await press(await ask(), 'Not now');
  expect(sent).toEqual([]);
}, 60_000);
