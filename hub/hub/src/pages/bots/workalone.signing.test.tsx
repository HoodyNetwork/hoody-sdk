// Vitest: what the person reads from the press "Sign the agent in" to its end. While it runs the line says so (it took six
// seconds without a word on a real computer), and once the page's own read shows the agent signed in, the line is gone and a
// toast says that it worked: on the Bot's page and in New Bot (the notice above the list: agentout.test.tsx). A press that did
// not sign it in, or one the page cannot confirm, never says it. Also what the words before the press promise about the end of the key.
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import signIn from '@app/agentSignIn.strings.en.json';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { closeToast, toastQueue } from '@kit/states/Toast.store';
import type * as Core from '@core';
import type * as Data from './data';
import page from './page';
import peers from './parts/Peers.strings.en.json';
import words from './parts/WorkAlone.strings.en.json';

const w = vi.hoisted(() => ({
  answer: 'signedIn' as 'signedIn' | 'refused',
  /** The sign-in under way: it answers when the test lets it. */
  release: null as null | (() => void),
  /** What the page's own read says after the press, and whether the account is still the page's by then. */
  readsReady: true, leaves: false, left: false,
  signed: false, listeners: new Set<() => void>(),
}));
vi.mock('@core', async (original) => {
  const real = await original<typeof Core>();
  return {
    ...real,
    alive: (ctx: Core.Ctx | null | undefined) => !w.left && real.alive(ctx),
    signInAgent: () => new Promise((done) => {
      w.release = () => { done(w.answer === 'refused' ? { kind: 'refused', reason: 'refused' } : { kind: 'signedIn' }); };
    }),
    checkAgentLogin: () => Promise.resolve('ready'),
  };
});
vi.mock('./data', async (original) => {
  const real = await original<typeof Data>();
  const { useSyncExternalStore } = await import('react');
  const watch = (fn: () => void) => { w.listeners.add(fn); return () => { w.listeners.delete(fn); }; };
  return {
    ...real,
    useAgentLogin: (...args: Parameters<typeof Data.useAgentLogin>) => {
      const { out } = real.useAgentLogin(...args);
      const signed = useSyncExternalStore(watch, () => w.signed);
      return {
        out: out && !signed,
        reread: () => {
          w.left = w.leaves;
          if (w.readsReady) { w.signed = true; for (const fn of w.listeners) fn(); }
          return Promise.resolve(w.readsReady);
        },
      };
    },
  };
});

beforeAll(async () => {
  await Promise.all([import('./view'), import('./parts/newbot2/NewBotWindow')]);
}, 60_000);
beforeEach(() => {
  Object.assign(w, { answer: 'signedIn', release: null, readsReady: true, leaves: false, left: false, signed: false });
  for (const x of [...toastQueue().visibleToasts]) closeToast(x.key);
});

const OUT = 'agentSignInEnded';
const CHIEF = `/bots?sel=${encodeURIComponent('c-atlas~a1b2c3d4e5f60718293a4b5c~chief')}`;
const NEW = '/bots?drawer=new&initial=c-atlas';
const DONE = 'The agent on atlas is signed in to your account.';
const told = () => toastQueue().visibleToasts.map((x) => ({ title: x.content.title, tone: x.content.tone }));
const press = async (path = CHIEF) => {
  // New Bot opens over the list, whose own notice has a button with the same words.
  const place = path === NEW ? within(await screen.findByRole('dialog')) : screen;
  await userEvent.click(await place.findByRole('button', { name: words['alone.press'] }));
  await waitFor(() => expect(w.release).not.toBeNull());
};
const answers = () => act(async () => { w.release!(); await Promise.resolve(); });

for (const [where, path] of [['the Bot\'s page', CHIEF], ['New Bot', NEW]] as const) {
  it(`${where}: says that the sign-in runs, then that the agent is signed in`, async () => {
    await renderPage(page, { state: OUT, path });
    await press(path);
    expect(await screen.findByText(signIn['signin.busy'])).toBeInTheDocument();
    expect(told()).toEqual([]);
    await answers();
    await waitFor(() => expect(told()).toEqual([{ title: DONE, tone: 'ok' }]));
    expect(screen.queryByText(signIn['signin.busy'])).toBeNull();
    expect(screen.queryByRole('button', { name: words['alone.press'] })).toBeNull();
  });
}

it.each([['signed in', 'signedIn', [{ title: DONE, tone: 'ok' }]], ['refused', 'refused', []]] as const)('New Bot closed while the sign-in runs, then %s: the toast says only that it worked', async (_what, answer, said) => {
  w.answer = answer;
  await renderPage(page, { state: OUT, path: NEW });
  await press(NEW);
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(told()).toEqual([]);
  await answers();
  await act(async () => { await new Promise((r) => { setTimeout(r, 50); }); });
  expect(told()).toEqual([...said]);
});

it('a press that did not sign it in: no word of a sign-in is left, and no toast says that it worked', async () => {
  w.answer = 'refused';
  await renderPage(page, { state: OUT, path: CHIEF });
  await press();
  await answers();
  expect(await screen.findByText((text) => text.includes(signIn['signin.why.refused']))).toBeInTheDocument();
  expect(screen.queryByText(signIn['signin.busy'])).toBeNull();
  expect(told()).toEqual([]);
});

it('signed in as the agent says, while the page cannot show it yet: only the check that shows it says so', async () => {
  w.readsReady = false;
  await renderPage(page, { state: OUT, path: CHIEF });
  await press();
  await answers();
  const again = await screen.findByRole('button', { name: signIn['signin.check'] });
  expect(told()).toEqual([]);
  w.readsReady = true;
  await userEvent.click(again);
  await waitFor(() => expect(told()).toEqual([{ title: DONE, tone: 'ok' }]));
});

it('the account left while the page read again: the next one is told nothing about it', async () => {
  w.leaves = true;
  await renderPage(page, { state: OUT, path: CHIEF });
  await press();
  await answers();
  await waitFor(() => expect(screen.queryByText(signIn['signin.busy'])).toBeNull());
  expect(told()).toEqual([]);
});

it('before the press: what the key opens and what ends it; never that timers stop', () => {
  // Without the key there is no work on a timer: that is the sentence before it ('alone.need'), so it is not said twice.
  expect(words['alone.need']).toContain('can\'t work on a timer');
  expect(words['alone.key']).toBe('Signing in gives everything it runs a key to your whole account. The key ends when you sign out of the Hub in this browser or delete it under Keys and tokens.');
  // The key also ends by itself. Its date stands on the Keys page: no number of days here, a person can choose another, and a
  // sign-in may reuse a key that is some weeks old (hub-boot-token.js liveEnough).
  for (const text of [signIn['signin.hint'], signIn['signin.hint.own'], peers['peers.msg.signInBody']]) {
    expect(text).toContain('until you sign out of the Hub in this browser or its key expires (Keys page).');
  }
  // A timer that is set goes on waking its Bot without the key.
  for (const text of [words['alone.key'], signIn['signin.hint.own']]) expect(text).not.toMatch(/timers? stops?/);
});
