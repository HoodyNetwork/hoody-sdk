// A Bot was working when its computer went down. The proxy answers for the computer: stopped, and after Start: starting. Nothing
// runs there then, so the line at the message box never says that work may go on.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, waitFor } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import { registerTargets, type BotView } from './data';
import page from './page';
import S from './strings.en.json';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const W = vi.hoisted(() => ({ code: null as string | null, runs: true }));

vi.mock('@app/fixtures', async (orig) => {
  const fx = await orig<typeof Fixtures>();
  const { useQuery } = await import('@tanstack/react-query');
  const key0 = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
  return {
    ...fx,
    fixtureSource: (pageId: string) => {
      const real = fx.fixtureSource(pageId);
      return {
        ...real,
        useQuery: <T,>(key: string) => {
          const base = real.useQuery<T>(key);
          const on = pageId === 'bots' && key === 'view';
          const q = useQuery({
            queryKey: ['t', pageId, key],
            enabled: on && base.data !== undefined,
            staleTime: Infinity,
            retry: false,
            queryFn: () => {
              if (W.code !== null) throw Object.assign(new fx.FixtureError('server'), { status: 503, code: W.code, computer: 'a1b2c3d4e5f60718293a4b5c' });
              const all = base.data as unknown as Record<string, BotView>;
              return { ...all, [key0]: { ...all[key0], sessionId: 's1', turnRunning: W.runs, turnId: W.runs ? 'turn-1' : null, queued: 0, tasksOpen: 0, tasksBusy: 0 } };
            },
          });
          return (on ? q : base) as typeof base;
        },
      };
    },
  };
});

type Page = Awaited<ReturnType<typeof renderPage>>;
const poll = (r: Page) => act(async () => { await r.queryClient.refetchQueries({ queryKey: ['t', 'bots', 'view'] }); });
const said = () => document.querySelector('[data-activity-line] [role="status"]')?.textContent ?? null;

beforeAll(async () => { await import('./view'); }, 180_000);
beforeEach(() => {
  W.code = null;
  W.runs = true;
  registerTargets([{ id: 'c-atlas', project_id: 'p1', server_name: 'sg-1' }]);
});
afterEach(() => { cleanup(); registerTargets([]); });

const open = async () => {
  const r = await renderPage(page, { state: 'workingNoTasks', path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
  await screen.findByRole('tab', { name: S['tab.activity'] });
  await waitFor(() => expect(said()).toBe(S['line.working']));
  return r;
};

describe('a Bot that worked when its computer went down', () => {
  it('control: a read that got no answer says that work may go on', async () => {
    const r = await open();
    W.code = 'BACKEND_TIMEOUT';
    await poll(r);
    await waitFor(() => expect(said()).toBe(S['line.unreachableWork']));
  });

  it('control: stopped is said as stopped', async () => {
    const r = await open();
    W.code = 'COMPUTER_STOPPED';
    await poll(r);
    await waitFor(() => expect(said()).toBe(S['line.stopped']));
  });

  it.each(['COMPUTER_STARTING', 'COMPUTER_PROVISIONING'])('started again (%s): the line does not say that work may go on', async (code) => {
    const r = await open();
    W.code = 'COMPUTER_STOPPED';
    await poll(r);
    await waitFor(() => expect(said()).not.toBe(S['line.working']));
    W.code = code;
    await poll(r);
    await act(async () => { await new Promise((ok) => setTimeout(ok, 900)); });
    expect(said()).not.toBe(S['line.unreachableWork']);
  });
});
