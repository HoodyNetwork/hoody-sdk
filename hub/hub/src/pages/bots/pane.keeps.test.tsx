// Vitest: the Bot's page over reads the test changes. A Bot that only rests (its computer's sign-in changed) is not called gone, and
// what is typed stays; a deleted one is. A dialog never shows another action's unknown answer as its own. Older messages stand only in
// the conversation they were loaded in, on the page and in the tile.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import overlay from '@kit/overlays/strings.en.json';
import type * as Data from './data';
import type { BotRow, BotView, Computer, LogPage, LogRow } from './data';
import page from './page';
import S from './strings.en.json';
import BotTile from './tile';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const at = (more = '') => `/bots?sel=${encodeURIComponent(CHIEF)}${more}`;

const W = vi.hoisted(() => ({
  /** What a read answers with, over the sample's own. */
  patch: {} as Record<string, ((base: never) => unknown) | undefined>,
  older: null as unknown,
  /** Another action of this Bot may have gone through. */
  pending: false,
}));
vi.mock('@app/fixtures', async (orig) => {
  const fx = await orig<typeof Fixtures>();
  const { useQuery } = await import('@tanstack/react-query');
  const mine = new Set(['view', 'log', 'bots', 'computers']);
  return {
    ...fx,
    fixtureSource: (pageId: string) => {
      const real = fx.fixtureSource(pageId);
      return {
        ...real,
        useQuery: <T,>(key: string) => {
          const base = real.useQuery<T>(key);
          const on = pageId === 'bots' && mine.has(key);
          const q = useQuery({ queryKey: ['t', pageId, key], enabled: on && base.data !== undefined, staleTime: Infinity, retry: false, queryFn: async () => { const f = W.patch[key]; return f ? f(base.data as never) : base.data; } });
          return (on ? q : base) as typeof base;
        },
      };
    },
  };
});
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  type Hook = (...a: unknown[]) => Record<string, unknown>;
  const action = real.useBotAction as unknown as Hook;
  return {
    ...real,
    useLoadOlder: () => ({ running: false, outcome: 'idle', run: async () => ({ outcome: 'done', data: W.older }) }),
    useBotAction: ((...a) => {
      const c = action(...a);
      if (!W.pending || !(a[0] as { botKey?: unknown } | undefined)?.botKey || (a[0] as { linkId?: unknown }).linkId !== undefined) return c;
      return { ...c, outcome: 'pending', running: false, held: () => [{ identity: { botKey: 'x' }, hold: 'inc1#n1~o1' }], dismissShown: async () => true, readBack: async () => false };
    }) as Hook,
  };
});

beforeAll(async () => { await import('./view'); await import('./parts/SettingsDrawer'); }, 180_000);
beforeEach(() => { W.patch = {}; W.older = null; W.pending = false; });
afterEach(() => cleanup());

type Page = Awaited<ReturnType<typeof renderPage>>;
const again = (r: Page, ...keys: string[]) => act(async () => {
  for (const key of keys) await r.queryClient.refetchQueries({ queryKey: ['t', 'bots', key] });
});
const SLOW = { timeout: 15_000 };
const chiefGone = (o: { resting: number }) => {
  W.patch.bots = (b: BotRow[]) => b.filter((x) => x.key !== CHIEF);
  W.patch.computers = (b: Computer[]) => b.map((c) => (c.id === 'c-atlas' ? { ...c, suspended: o.resting } : c));
};

describe('the Bot is not in the list any more', () => {
  const LONG = 'A long text the person has just written.';
  const typed = async () => {
    const r = await renderPage(page, { path: at('&settings=behaviour') });
    const box = await screen.findByRole('textbox', { name: S['behaviour.instructions'] }, SLOW);
    fireEvent.change(box, { target: { value: LONG } });
    return r;
  };

  it('because its computer\'s sign-in changed: it rests, says so, and what is typed in Settings stays', async () => {
    const r = await typed();
    chiefGone({ resting: 1 });
    await again(r, 'bots', 'computers');
    expect((await screen.findAllByText(S['paused.why'], undefined, SLOW)).length).toBeGreaterThan(0);
    expect(screen.getByText(S['bot.backToList'])).toBeInTheDocument();
    expect(screen.queryByText(S['bot.gone'])).toBeNull();
    expect(screen.getByRole('textbox', { name: S['behaviour.instructions'] })).toHaveValue(LONG);
    // Resumed: the row is back, and the notice goes.
    W.patch = {};
    await again(r, 'bots', 'computers');
    await waitFor(() => expect(screen.queryByText(S['paused.why'])).toBeNull());
    expect(screen.getByRole('textbox', { name: S['behaviour.instructions'] })).toHaveValue(LONG);
  }, 60_000);

  it('because it was deleted: it is gone, also while others rest on that computer', async () => {
    W.patch.computers = (b: Computer[]) => b.map((c) => (c.id === 'c-atlas' ? { ...c, suspended: 2 } : c));
    const r = await renderPage(page, { path: at() });
    // Its name goes on where something waits ("Messages, needs you").
    const tab = { name: new RegExp(`^${S['tab.activity']}`) };
    await screen.findByRole('tab', tab, SLOW);
    chiefGone({ resting: 2 });
    await again(r, 'bots', 'computers');
    expect(await screen.findByText(S['bot.gone'], undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole('tab', tab)).toBeNull();
  }, 60_000);

  it('because it began to rest while another one woke, so the count is the same as before: what is typed in Settings stays, through a stop too', async () => {
    const resting = (n: number) => { W.patch.computers = (b: Computer[]) => b.map((c) => (c.id === 'c-atlas' ? { ...c, suspended: n } : c)); };
    resting(1);
    const r = await typed();
    const kept = () => expect(screen.getByRole('textbox', { name: S['behaviour.instructions'] })).toHaveValue(LONG);
    chiefGone({ resting: 1 });
    await again(r, 'bots', 'computers');
    kept();
    // Its computer stops and is read again, still without it; then the Bot wakes.
    W.patch.computers = (b: Computer[]) => b.map((c) => (c.id === 'c-atlas' ? { ...c, state: 'stopped' } : c));
    await again(r, 'computers');
    kept();
    resting(0);
    await again(r, 'computers');
    kept();
    W.patch = {};
    await again(r, 'bots', 'computers');
    kept();
  }, 60_000);

  it.each([
    ['a message to one of its tasks', '&tab=work&msg=sess-a1', S['task.msgLabel']],
    ['the name of a new key', '&tab=link&drawer=key', S['keyForm.name']],
  ])('because it began to rest while another one woke: %s stays as it is typed', async (_n, extra, name) => {
    W.patch.computers = (b: Computer[]) => b.map((c) => (c.id === 'c-atlas' ? { ...c, suspended: 1 } : c));
    const r = await renderPage(page, { path: at(extra) });
    fireEvent.change(await screen.findByRole('textbox', { name }, SLOW), { target: { value: LONG } });
    chiefGone({ resting: 1 });
    await again(r, 'bots', 'computers');
    expect(screen.queryByText(S['bot.gone'])).toBeNull();
    expect(screen.getByRole('textbox', { name })).toHaveValue(LONG);
    W.patch = {};
    await again(r, 'bots', 'computers');
    expect(screen.getByRole('textbox', { name })).toHaveValue(LONG);
  }, 60_000);

  it('because it was deleted while Settings is open: the page says so once Settings is closed', async () => {
    const r = await typed();
    chiefGone({ resting: 0 });
    await again(r, 'bots', 'computers');
    expect(screen.queryByText(S['bot.gone'])).toBeNull();
    await userEvent.type(screen.getByRole('textbox', { name: S['behaviour.instructions'] }), ' More.');
    await userEvent.keyboard('{Escape}');
    // The kit's close guard asks about the unsaved text first.
    await screen.findByText(overlay.discardAsk, undefined, SLOW);
    await userEvent.click(screen.getByRole('button', { name: overlay.discard }));
    expect(await screen.findByText(S['bot.gone'], undefined, SLOW)).toBeInTheDocument();
  }, 60_000);

  /** The list without the Bot, and its computer as `over` says. */
  const unlisted = (over: Partial<Computer>) => {
    chiefGone({ resting: 0 });
    W.patch.computers = (b: Computer[]) => b.map((c) => (c.id === 'c-atlas' ? { ...c, ...over } : c));
  };

  it('because its computer stops and starts again, and the list is not read at first: what is typed stays all the way', async () => {
    const r = await typed();
    const kept = () => expect(screen.getByRole('textbox', { name: S['behaviour.instructions'] })).toHaveValue(LONG);
    for (const over of [{ state: 'stopped' }, { state: 'starting' }, { listState: 'failed' }, { reading: true }] as Partial<Computer>[]) {
      unlisted(over);
      await again(r, 'bots', 'computers');
      expect(screen.queryByText(S['bot.gone'])).toBeNull();
      kept();
    }
    W.patch = {};
    await again(r, 'bots', 'computers');
    kept();
  }, 60_000);

  it.each([
    ['it rests', { suspended: 1 }, 'paused.why'],
    ['its computer is stopped', { state: 'stopped' }, 'bot.stale'],
  ] as [string, Partial<Computer>, 'paused.why' | 'bot.stale'][])('%s: the page says so, and Delete Bot is off with the reason, for its link would go and the Bot would stay', async (_n, over, why) => {
    const r = await renderPage(page, { path: at('&do=delete') });
    const dialog = () => screen.findByRole('alertdialog', undefined, SLOW);
    expect(within(await dialog()).queryByText(S[why])).toBeNull();
    unlisted(over);
    await again(r, 'bots', 'computers');
    expect(await within(await dialog()).findByText(S[why], undefined, SLOW)).toBeInTheDocument();
    const button = within(await dialog()).getAllByRole('button').find((b) => b.textContent?.trim() === S['danger.deleteGo']) as HTMLButtonElement;
    expect(button.getAttribute('aria-disabled') === 'true' || button.disabled).toBe(true);
    // On the page itself too, beside the dialog.
    expect(screen.getAllByText(S[why]).length).toBeGreaterThan(1);
  }, 60_000);
});

describe('another action of this Bot may have gone through', () => {
  it.each([['reset', 'conv.reset'], ['forget', 'conv.forget'], ['purge', 'conv.purge'], ['delete', 'danger.deleteGo']] as const)('the dialog of %s does not say it of itself: it waits and says what to check first', async (action, go) => {
    W.pending = true;
    await renderPage(page, { path: at(`&do=${action}`) });
    const d = within(await screen.findByRole('alertdialog', undefined, SLOW));
    const button = d.getAllByRole('button').find((b) => b.textContent?.trim() === S[go]) as HTMLElement;
    expect(button.getAttribute('aria-disabled') === 'true' || (button as HTMLButtonElement).disabled).toBe(true);
    expect(d.getByText(S['conv.checkFirst'])).toBeInTheDocument();
    expect(d.queryByText(/may have gone through/)).toBeNull();
  }, 60_000);

  it('with nothing unknown the dialog can be confirmed', async () => {
    await renderPage(page, { path: at('&do=reset') });
    const d = within(await screen.findByRole('alertdialog', undefined, SLOW));
    expect(d.getByRole('button', { name: S['conv.reset'] })).toBeEnabled();
    expect(d.queryByText(S['conv.checkFirst'])).toBeNull();
  }, 60_000);
});

describe('older messages and a new conversation', () => {
  const row = (seq: number): LogRow => ({ seq, kind: 'bot', text: `Message number ${seq}`, at: '2026-12-25T10:00:00Z', raw: null, delegateTitle: null, sender: null });
  const pageOf = (hasOlder: boolean, ...seqs: number[]): LogPage => ({ rows: seqs.map(row), live: 'up_to_date', hasOlder, archiveRows: 0 });
  const now = (sessionId: string, log: LogPage) => {
    W.patch.view = (b: Record<string, BotView>) => ({ ...b, [CHIEF]: { ...b[CHIEF], gate: null, sessionId } });
    W.patch.log = (b: Record<string, LogPage>) => ({ ...b, [CHIEF]: log });
  };
  it.each([
    ['on its page', () => renderPage(page, { path: at() })],
    ['in its tile', () => renderPage({ ...page, load: async () => ({ default: () => <BotTile target={CHIEF} /> }) }, { path: '/bots?host=board' })],
  ])('%s: after Restart none of the loaded older messages stands in the new conversation', async (_n, open) => {
    now('s-one', pageOf(true, 51, 52));
    W.older = { rows: [row(1), row(2)], hasOlder: false };
    const r = await open();
    await screen.findByText('Message number 52', undefined, SLOW);
    await userEvent.click(screen.getByRole('button', { name: S['activity.older'] }));
    expect(await screen.findByText('Message number 1', undefined, SLOW)).toBeInTheDocument();
    // The next rows of the same conversation keep them.
    now('s-one', pageOf(true, 51, 52, 53));
    await again(r, 'view', 'log');
    await screen.findByText('Message number 53', undefined, SLOW);
    expect(screen.getByText('Message number 1')).toBeInTheDocument();
    now('s-two', pageOf(false, 60));
    await again(r, 'view', 'log');
    await screen.findByText('Message number 60', undefined, SLOW);
    expect(screen.queryByText('Message number 1')).toBeNull();
  }, 60_000);
});
