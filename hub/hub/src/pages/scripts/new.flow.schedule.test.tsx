// Vitest (New script): the schedule the person types in Where, padded and with doubled spaces, reaches the build prompt and
// the code's header in the one form the wizard sends and writes (trimmed, one space between fields), through the wizard
// itself: the build's ask and the bytes the Check validates are read where they leave the page.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Answer = { outcome: string; data?: { reply: string }; code?: string };
const io = vi.hoisted(() => ({
  asks: [] as string[],
  validated: [] as string[],
  ends: new Map<number, (a: Answer) => void>(),
}));

vi.mock('./data', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const fx = await import('./new/flowfix');
  return {
    ...real,
    useAskStore: () => 0,
    useOverview: fx.overviewOf([fx.comp(fx.ATLAS, 'atlas', 'a.00a1', 'n1')]),
    useScriptsTarget: () => fx.targetOf(fx.shown.id),
    useResolve: () => ({ mutateAsync: async () => ({ outcome: 'done', data: { matched: false } }) }),
    useBuildApi: () => ({
      start: (_b: unknown, _d: string, n: number, text: string) => { io.asks.push(text); return new Promise((res) => io.ends.set(n, res)); },
      check: async () => null,
      cancel: async () => true,
      discard: async () => 'ok',
    }),
    useBoundSends: () => ({ shown: true, validate: async (code: string) => { io.validated.push(code); return { outcome: 'done', data: { publishable: true, results: { dependencies: {} } } }; } }),
  };
});

import page from './page';
import { clearDrafts } from './new/draft';
import { mintDraft } from './new/Flow';
import { clearScriptStore } from './new/flowfix';
import strings from './strings.en.json';

const SLOW = { timeout: 14000 };
const loc = (r: { router: { state: { location: { pathname: string; searchStr: string } } } }) => r.router.state.location.pathname + r.router.state.location.searchStr;
const btn = (key: keyof typeof strings) => screen.getByRole('button', { name: strings[key] });
const REPLY = 'Summary: Counts sign-ups.\n```ts\nexport default () => new Response("42");\n```\n';
const TYPED = '  0  8 *  * 1';
const SENT = '0 8 * * 1';

beforeEach(async () => {
  clearDrafts(); mintDraft('aaaaaaaaaa');
  await clearScriptStore();
  io.asks.length = 0;
  io.validated.length = 0;
  io.ends.clear();
});

describe('New script flow: a typed schedule', () => {
  it('a padded expression in Where reaches the build ask and the validated header normalised', async () => {
    const user = userEvent.setup();
    const r = await renderPage(page, { state: 'many', path: '/scripts/new/aaaaaaaaaa' });
    await user.type(await screen.findByRole('textbox', { name: strings['flow.what.describe'] }, SLOW), 'Count sign-ups');
    await user.click(btn('flow.continue'));
    await waitFor(() => expect(loc(r)).toMatch(/step=where/));
    const address = screen.getByRole('textbox', { name: strings['new.address'] });
    await user.clear(address);
    await user.type(address, '/signups');
    await user.click(screen.getByRole('radio', { name: new RegExp(`^${strings['flow.where.alsoSchedule']}`) }));
    await user.click(screen.getByRole('button', { name: new RegExp(strings['flow.where.schedule']) }));
    await user.click(within(await screen.findByRole('listbox')).getByText(strings['sched.custom']));
    const cron = screen.getByRole('textbox', { name: strings['flow.where.cron'] });
    await user.clear(cron);
    await user.type(cron, TYPED);
    // The field keeps what was typed.
    expect((cron as HTMLInputElement).value).toBe(TYPED);
    await user.click(btn('flow.where.build'));
    await waitFor(() => expect(io.asks).toHaveLength(1));
    expect(io.asks[0]).toContain(SENT);
    expect(io.asks[0]).not.toContain('0  8');
    await act(async () => { io.ends.get(1)?.({ outcome: 'done', data: { reply: REPLY } }); });
    await screen.findByText(strings['flow.built.ready'], undefined, SLOW);
    await user.click(btn('flow.built.checkIt'));
    await waitFor(() => expect(io.validated.length).toBeGreaterThan(0), SLOW);
    const header = io.validated.at(-1)!.split('\n').filter((l) => l.startsWith('// @schedule'));
    expect(header).toEqual([`// @schedule ${SENT}`]);
  });
});
