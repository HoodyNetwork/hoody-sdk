// Vitest: messaging with other Bots on a computer whose agent is not signed in to the account. The agent then answers
// `owner_unknown`, which waiting never changes, so the section reads the agent's own sign-in status and says what is true:
//   - not signed in: the switch works, its question says that it also signs the agent in, and the confirm signs in, waits until
//     messaging is ready and only then turns it on; Cancel sends nothing; no sign-in without that question;
//   - signed in by the press, and messaging still not on (refused, or never ready): both are said, and only the second step is
//     offered;
//   - signed in and still looking up its owner: "getting ready", read again by itself, never a second sign-in;
//   - another account, an access key, a sign-in that did not go through: the true sentence, and messaging is not turned on.
// The SDK helper and core's sign-in are fakes here (each has its own tests); every request is counted.
// eslint-disable-next-line no-restricted-imports -- a router harness for the links the kit draws, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, userEvent, waitFor, within } from '@app/testing';
import { CoreQueryProvider, agentSignInRoutes } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as CoreModule from '@core';
import type { SignInResult } from '@core';
import type * as DataModule from './data';
import { ROUTES, type BotRow, type BotView, type Computer } from './data';
import { attemptsOf, resetPeerStore, setPeerTimesForTests } from './peers.data';
import type { BotMessagingState } from './peers.sdk';
import { PeersSection } from './parts/Peers';
import signInStrings from '@app/agentSignIn.strings.en.json';
import strings from './parts/Peers.strings.en.json';

const H = vi.hoisted(() => {
  class BotPeerError extends Error {
    code: string;
    status?: number;
    reason?: string;
    constructor(code: string, extra: { status?: number; reason?: string } = {}) {
      super(code);
      Object.defineProperty(this, 'name', { value: 'BotPeerError' });
      this.code = code;
      if (extra.status !== undefined) this.status = extra.status;
      if (extra.reason !== undefined) this.reason = extra.reason;
    }
  }
  return {
    BotPeerError,
    order: [] as string[],
    shown: '' as string,
    offered: true,
    getBotMessaging: vi.fn(),
    listBotPeers: vi.fn(),
    setBotMessaging: vi.fn(),
    allowBotPeer: vi.fn(),
    api: vi.fn(),
    signInAgent: vi.fn(),
    chooseComputer: vi.fn(),
  };
});

vi.mock('./peers.sdk', () => ({
  getBotMessaging: H.getBotMessaging,
  getBotPeer: vi.fn(),
  cleanupBotPeerContacts: vi.fn(),
  confirmBotPeerRemoval: vi.fn(),
  setBotMessaging: H.setBotMessaging,
  listBotPeers: H.listBotPeers,
  allowBotPeer: H.allowBotPeer,
  finishBotPeer: vi.fn(),
  resumeBotPeer: vi.fn(),
  pauseBotPeer: vi.fn(),
  readBotPeerAnswererLinkOff: async () => false,
  removeBotPeer: vi.fn(),
  isBotPeerError: (e: unknown) => e instanceof H.BotPeerError,
  BOT_PEER_STEP_NUMBER: {},
  formatBotFingerprint: (fp: string) => fp.slice(7, 39).toUpperCase().match(/.{4}/g)?.join(' ') ?? '',
}));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof CoreModule>();
  return {
    ...real,
    api: H.api,
    signInAgent: H.signInAgent,
    signInOffered: () => H.offered,
    chooseComputer: H.chooseComputer,
    // The account is this file's own, not a booted session's.
    alive: () => true,
    capture: () => ({ ...real.capture(), account: 'acc1', target: H.shown === '' ? null : { project: { id: 'p' }, container: { id: H.shown, server_name: 's1' } } }),
  };
});
vi.mock('./data', async (orig) => ({ ...(await orig<typeof DataModule>()), computerTarget: (id: string) => ({ project: { id: 'p' }, container: { id, server_name: 's1' } }) }));

const UID = '00000000-0000-4000-8000-000000000001';
const UID_2 = '00000000-0000-4000-8000-000000000002';
const C1 = 'a1a1a1a1a1a1a1a1a1a1a1a1';
const C2 = 'b2b2b2b2b2b2b2b2b2b2b2b2';
const KEY = `${C1}~r1~chief`;
const FP_SELF = `sha256:${'c0ffee00'.repeat(8)}`;
const FP_OTHER = `sha256:${'0badf00d'.repeat(8)}`;

const msg = (p: Partial<BotMessagingState> = {}): BotMessagingState => ({ bot: { computerId: C1, botId: 'chief', realm: 'r1' }, enabled: true, active: true, botUid: UID, computerId: C1, keys: { kemPublic: 'k', sigPublic: 's', fingerprint: FP_SELF }, peers: 0, unavailable: null, ...p });
/** What an agent answers that does not know its owner: messaging reads as off, with the reason. */
const NO_OWNER = msg({ enabled: false, active: false, computerId: null, keys: null, unavailable: 'owner_unknown' });
const READY_OFF = msg({ enabled: false, active: false, keys: null });
const OUT = { auth_active: false };
const IN = { auth_active: true, account_id: 'acc1', owner_fingerprint: 'fp1', restriction: 'none' };
const OTHER_ACCOUNT = { ...IN, account_id: 'acc2' };

/** What GET /hoody/auth/status answers now, by computer; undefined: no answer. */
let status: Record<string, unknown> = {};
const sentTo = (route: unknown): unknown[] => H.api.mock.calls.filter((c) => c[0] === route);

const bot = { key: KEY, id: 'chief', uid: UID, name: 'Chief', sessionId: 'current' } as unknown as BotView;
const row = (key: string, name: string, computerId: string, uid: string) => ({ key, id: key.split('~')[2], uid, name, computerId, locked: false }) as unknown as BotRow;
const BOTS: BotRow[] = [row(KEY, 'Chief', C1, UID), row(`${C2}~r1~sales`, 'Sales', C2, UID_2)];
const COMPUTERS = [{ id: C1, name: 'atlas' }, { id: C2, name: 'borealis' }] as unknown as Computer[];

async function mount() {
  const ui = <PeersSection bot={bot} botKey={KEY} bots={BOTS} computers={COMPUTERS} />;
  const router = createRouter({ routeTree: createRootRoute({ component: () => ui }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
}
const section = () => document.getElementById('bot-peers') as HTMLElement;
const theSwitch = () => within(section()).findByRole('switch', { name: strings['peers.msg.label'] });
const fill = (words: string, v: Record<string, string> = {}): string => Object.entries({ computer: 'atlas', name: 'Chief', ...v }).reduce((s, [k, x]) => s.replaceAll(`{{${k}}}`, x), words);
const S = (key: keyof typeof strings, v?: Record<string, string>) => fill(strings[key], v);
const A = (key: keyof typeof signInStrings, v?: Record<string, string>) => fill(signInStrings[key], v);
/** Turn it on: the switch, then the question's own button. */
async function turnOn(go: keyof typeof strings = 'peers.msg.signInGo'): Promise<HTMLElement> {
  await userEvent.click(await theSwitch());
  const dialog = await screen.findByRole('alertdialog');
  await userEvent.click(within(dialog).getByRole('button', { name: strings[go] }));
  return dialog;
}
/** After a sign-in that worked and messaging that is not on: the notice's button asks about messaging only, and turns it on. */
async function onlySecondStep(): Promise<void> {
  H.getBotMessaging.mockResolvedValue(READY_OFF);
  const sets = H.setBotMessaging.mock.calls.length;
  const again = await within(section()).findByRole('button', { name: strings['peers.msg.onlyOn'] });
  await waitFor(() => expect(again).toBeEnabled());
  await userEvent.click(again);
  const dialog = await screen.findByRole('alertdialog');
  expect(dialog.textContent).toContain(S('peers.msg.onBody'));
  expect(dialog.textContent).not.toContain(S('peers.msg.signInBody'));
  await userEvent.click(within(dialog).getByRole('button', { name: strings['peers.msg.onGo'] }));
  expect(await within(section()).findByText(S('peers.msg.restarted'))).toBeInTheDocument();
  expect(H.setBotMessaging).toHaveBeenCalledTimes(sets + 1);
  expect(H.signInAgent).toHaveBeenCalledTimes(1);
}

beforeEach(() => {
  resetPeerStore();
  setPeerTimesForTests({ readyPollMs: 5, readyWaitMs: 2000 });
  H.order.length = 0;
  H.shown = C1;
  H.offered = true;
  status = { [C1]: OUT };
  for (const f of [H.getBotMessaging, H.listBotPeers, H.setBotMessaging, H.allowBotPeer, H.api, H.signInAgent, H.chooseComputer]) f.mockReset();
  H.getBotMessaging.mockResolvedValue(NO_OWNER);
  H.listBotPeers.mockResolvedValue([]);
  H.setBotMessaging.mockImplementation(async () => {
    H.order.push('set');
    return { state: msg({ active: false }), applies: 'after_reset', conversationRestarted: false, restartNeeded: true };
  });
  H.api.mockImplementation(async (route: unknown, input: { target?: { container: { id: string } } }) => {
    if (route !== agentSignInRoutes.status) return {};
    const s = status[input.target?.container.id ?? ''];
    if (s === undefined) throw { kind: 'network', status: 0 };
    return s;
  });
  H.chooseComputer.mockImplementation((c: { id: string }) => {
    H.order.push(`choose ${c.id}`);
    H.shown = c.id;
    return true;
  });
  H.signInAgent.mockImplementation(async (_ctx: unknown, t: { container: { id: string } }): Promise<SignInResult> => {
    H.order.push(`sign in ${t.container.id}`);
    status[t.container.id] = IN;
    return { kind: 'signedIn' };
  });
});
afterEach(() => {
  resetPeerStore();
  setPeerTimesForTests();
});

describe('messaging on a computer whose agent is not signed in', () => {
  it('says the agent is not signed in, never "try again in a minute", and the switch can be used', async () => {
    await mount();
    expect(await within(section()).findByText(S('peers.msg.signedOut'))).toBeInTheDocument();
    expect(section().textContent).not.toContain(strings['peers.msg.unavailable.ownerUnknown']);
    expect(await theSwitch()).toBeEnabled();
    expect(H.signInAgent).not.toHaveBeenCalled();
  });

  it('asks before it signs in; Cancel sends nothing', async () => {
    await mount();
    await userEvent.click(await theSwitch());
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain(S('peers.msg.onBody'));
    expect(dialog.textContent).toContain(S('peers.msg.signInBody'));
    expect(dialog.textContent).not.toContain(S('peers.msg.signInShows'));
    await userEvent.click(within(dialog).getByRole('button', { name: /cancel/i }));
    expect(H.signInAgent).not.toHaveBeenCalled();
    expect(H.setBotMessaging).not.toHaveBeenCalled();
    expect(H.chooseComputer).not.toHaveBeenCalled();
  });

  it('signs in on the confirm, waits until messaging is ready, then turns it on for the Bot shown', async () => {
    await mount();
    await turnOn();
    // Signed in, and the agent is still looking up its owner: said, and nothing is turned on yet.
    expect(await within(section()).findByText(S('peers.msg.readying'))).toBeInTheDocument();
    expect(H.order).toEqual([`sign in ${C1}`]);
    expect(await theSwitch()).toBeDisabled();
    await act(async () => { H.getBotMessaging.mockResolvedValue(READY_OFF); });
    expect(await within(section()).findByText(S('peers.msg.restarted'))).toBeInTheDocument();
    expect(H.order).toEqual([`sign in ${C1}`, 'set']);
    expect(H.setBotMessaging.mock.calls[0]?.slice(1)).toEqual([{ computerId: C1, botId: 'chief', realm: 'r1' }, true, { restartConversation: false, confirmedBotUid: UID }]);
    expect(sentTo(ROUTES.reset)).toHaveLength(1);
    expect(H.chooseComputer).not.toHaveBeenCalled();
  });

  it('once it is on, the page never falls back to "not signed in" or "off" while the list is read again', async () => {
    await mount();
    await turnOn();
    let answer: (v: unknown) => void = () => undefined;
    H.setBotMessaging.mockImplementation(async () => {
      // Every read from here on takes its time.
      H.getBotMessaging.mockImplementation(() => new Promise((r) => (answer = r)));
      return { state: msg(), applies: 'now', conversationRestarted: false, restartNeeded: false };
    });
    await act(async () => { H.getBotMessaging.mockResolvedValue(READY_OFF); });
    await waitFor(() => expect(attemptsOf(KEY)[0]?.end).toBe('done'));
    await waitFor(async () => expect(await theSwitch()).toBeChecked());
    expect(section().textContent).not.toContain(S('peers.msg.signedOut'));
    expect(section().textContent).not.toContain(S('peers.msg.helpOff'));
    expect(within(section()).getAllByText(S('peers.msg.helpOn')).length).toBeGreaterThan(0);
    await act(async () => answer(msg()));
    expect(await within(section()).findByRole('button', { name: strings['peers.allowIn'] })).toBeEnabled();
    expect(await theSwitch()).toBeChecked();
  });

  it('signed in, while messaging is turned on and the conversation restarts: never "not signed in", and on once the setting took', async () => {
    let set: () => void = () => undefined;
    let restarted: () => void = () => undefined;
    H.setBotMessaging.mockImplementation(() => new Promise((r) => (set = () => r({ state: msg({ active: false }), applies: 'after_reset', conversationRestarted: false, restartNeeded: true }))));
    const answer = H.api.getMockImplementation()!;
    H.api.mockImplementation((route: unknown, input: unknown) => (route === ROUTES.reset ? new Promise((r) => (restarted = () => r({}))) : answer(route, input)));
    await mount();
    await turnOn();
    await act(async () => { H.getBotMessaging.mockResolvedValue(READY_OFF); });
    // The setting is on its way.
    await waitFor(() => expect(H.setBotMessaging).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(attemptsOf(KEY)[0]?.signIn).toBeNull());
    expect(await theSwitch()).not.toBeChecked();
    expect(section().textContent).not.toContain(S('peers.msg.signedOut'));
    // It took, and the conversation restarts.
    await act(async () => set());
    await waitFor(() => expect(sentTo(ROUTES.reset)).toHaveLength(1));
    expect(attemptsOf(KEY)[0]?.running).toBe(true);
    expect(await theSwitch()).toBeChecked();
    expect(section().textContent).toContain(S('peers.msg.helpRestart'));
    expect(section().textContent).not.toContain(S('peers.msg.signedOut'));
    H.getBotMessaging.mockResolvedValue(msg());
    await act(async () => restarted());
    expect(await within(section()).findByText(S('peers.msg.restarted'))).toBeInTheDocument();
    expect(await theSwitch()).toBeChecked();
  });

  it('shows that it is signing in while it does', async () => {
    let end: (r: SignInResult) => void = () => undefined;
    H.signInAgent.mockImplementation(() => new Promise<SignInResult>((r) => (end = r)));
    await mount();
    await turnOn();
    expect(await within(section()).findByText(S('peers.msg.signingIn'))).toBeInTheDocument();
    await act(async () => end({ kind: 'refused', reason: 'cancelled' }));
    expect(await within(section()).findByText(strings['peers.msg.notOn'])).toBeInTheDocument();
    expect(section().textContent).toContain(signInStrings['signin.cancelled']);
  });

  it('messaging that was on before the sign-out is not set or restarted again', async () => {
    H.signInAgent.mockImplementation(async () => {
      H.getBotMessaging.mockResolvedValue(msg());
      return { kind: 'signedIn' };
    });
    await mount();
    await turnOn();
    expect((await within(section()).findAllByText(strings['peers.msg.helpOn'])).length).toBeGreaterThan(0);
    expect(H.setBotMessaging).not.toHaveBeenCalled();
    expect(sentTo(ROUTES.reset)).toHaveLength(0);
  });

  it('a Bot on a computer the Hub does not show: the question says the Hub switches to it, and it does so first', async () => {
    H.shown = C2;
    H.signInAgent.mockImplementation(async () => {
      H.order.push('sign in');
      H.getBotMessaging.mockResolvedValue(READY_OFF);
      return { kind: 'signedIn' };
    });
    await mount();
    await userEvent.click(await theSwitch());
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain(S('peers.msg.signInShows'));
    expect(H.chooseComputer).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: strings['peers.msg.signInGo'] }));
    await waitFor(() => expect(H.setBotMessaging).toHaveBeenCalledTimes(1));
    expect(H.order.slice(0, 3)).toEqual([`choose ${C1}`, 'sign in', 'set']);
    expect(H.chooseComputer.mock.calls[0]?.[0]).toEqual({ id: C1, project_id: 'p', server_name: 's1' });
  });

  it.each<[string, SignInResult, string]>([
    ['a refused key', { kind: 'refused', reason: 'key' }, signInStrings['signin.why.key']],
    ['a cancelled code', { kind: 'refused', reason: 'cancelled' }, signInStrings['signin.cancelled']],
    ['a sign-in under way elsewhere', { kind: 'refused', reason: 'busy' }, signInStrings['signin.stillFinishing']],
    ['an agent that takes no sign-in from the Hub', { kind: 'refused', reason: 'disabled' }, signInStrings['signin.why.disabled']],
    ['another account', { kind: 'notAllowed', reason: 'otherAccount' }, A('signin.otherAccount')],
    ["someone else's computer", { kind: 'notAllowed', reason: 'notOwner' }, A('signin.notOwner.signIn')],
    ['an outcome nobody confirmed', { kind: 'unknown' }, signInStrings['signin.unknown.own']],
    ['the Hub moved to another computer', { kind: 'stale' }, strings['peers.msg.moved']],
  ])('%s: says so, and messaging is not turned on', async (_name, result, words) => {
    H.signInAgent.mockResolvedValue(result);
    await mount();
    await turnOn();
    expect(await within(section()).findByText(strings['peers.msg.notOn'])).toBeInTheDocument();
    expect(section().textContent).toContain(words);
    expect(H.signInAgent).toHaveBeenCalledTimes(1);
    expect(H.setBotMessaging).not.toHaveBeenCalled();
    // The switch can be pressed again: nothing is held.
    await waitFor(async () => expect(await theSwitch()).toBeEnabled());
  });

  it('never ready within the time limit: says that the agent is signed in and messaging is not on, and what to do', async () => {
    setPeerTimesForTests({ readyPollMs: 5, readyWaitMs: 40 });
    await mount();
    await turnOn();
    expect(await within(section()).findByText(strings['peers.msg.signedInNotOn'])).toBeInTheDocument();
    expect(section().textContent).toContain(S('peers.msg.readyLate'));
    expect(section().textContent).not.toContain(strings['peers.msg.notOn']);
    expect(H.setBotMessaging).not.toHaveBeenCalled();
    // Only what is left is offered: the question no longer speaks of a sign-in, and the press makes none.
    await onlySecondStep();
  });

  it('signed in, then turning messaging on is refused: both are said, and only the second step is offered', async () => {
    H.signInAgent.mockImplementation(async (_ctx: unknown, target: { container: { id: string } }) => {
      status[target.container.id] = IN;
      H.getBotMessaging.mockResolvedValue(READY_OFF);
      return { kind: 'signedIn' };
    });
    H.setBotMessaging.mockRejectedValueOnce(new H.BotPeerError('BOT_NOT_FOUND', { status: 404 }));
    await mount();
    await turnOn();
    expect(await within(section()).findByText(strings['peers.msg.signedInNotOn'])).toBeInTheDocument();
    expect(section().textContent).not.toContain(strings['peers.msg.notOn']);
    expect(H.setBotMessaging).toHaveBeenCalledTimes(1);
    await onlySecondStep();
  });

  it('an access key cannot sign an agent in: said, and the switch stays off', async () => {
    H.offered = false;
    await mount();
    expect((await within(section()).findAllByText(new RegExp(signInStrings['signin.shared'].slice(0, 40)))).length).toBeGreaterThan(0);
    expect(await theSwitch()).toBeDisabled();
  });

  it("another account's agent: said, and the switch stays off", async () => {
    status[C1] = OTHER_ACCOUNT;
    await mount();
    expect((await within(section()).findAllByText(A('signin.otherAccount'))).length).toBeGreaterThan(0);
    expect(await theSwitch()).toBeDisabled();
  });

  it('a status that cannot be read claims nothing: the old words, and the switch stays off', async () => {
    status = {};
    await mount();
    expect((await within(section()).findAllByText(strings['peers.msg.unavailable.ownerUnknown'])).length).toBeGreaterThan(0);
    expect(await theSwitch()).toBeDisabled();
  });
});

describe('messaging while a signed-in agent still looks up its owner', () => {
  beforeEach(() => { status[C1] = IN; });

  it('says it is getting ready and reads again by itself', async () => {
    setPeerTimesForTests({ readyPollMs: 5, readyWaitMs: 2000, quickReadMs: 20 });
    await mount();
    expect(await within(section()).findByText(S('peers.msg.gettingReady'))).toBeInTheDocument();
    await act(async () => { H.getBotMessaging.mockResolvedValue(READY_OFF); });
    expect(await within(section()).findByText(strings['peers.msg.helpOff'])).toBeInTheDocument();
    expect(H.signInAgent).not.toHaveBeenCalled();
  });

  it('turned on meanwhile: it waits and turns on, without a sign-in and without asking for one', async () => {
    await mount();
    await userEvent.click(await theSwitch());
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).not.toContain(S('peers.msg.signInBody'));
    await userEvent.click(within(dialog).getByRole('button', { name: strings['peers.msg.onGo'] }));
    expect(await within(section()).findByText(S('peers.msg.readying'))).toBeInTheDocument();
    await act(async () => { H.getBotMessaging.mockResolvedValue(READY_OFF); });
    await waitFor(() => expect(H.setBotMessaging).toHaveBeenCalledTimes(1));
    expect(H.signInAgent).not.toHaveBeenCalled();
  });

  it('signed out between the question and the press: no sign-in the person was not asked about', async () => {
    await mount();
    await userEvent.click(await theSwitch());
    const dialog = await screen.findByRole('alertdialog');
    status[C1] = OUT;
    await userEvent.click(within(dialog).getByRole('button', { name: strings['peers.msg.onGo'] }));
    expect(await within(section()).findByText(strings['peers.msg.notOn'])).toBeInTheDocument();
    expect(section().textContent).toContain(A('signin.need.own'));
    expect(H.signInAgent).not.toHaveBeenCalled();
    expect(H.setBotMessaging).not.toHaveBeenCalled();
  });
});

describe('allowing two Bots when an agent is not signed in', () => {
  const pickSales = async (): Promise<HTMLElement> => {
    await userEvent.click(await within(section()).findByRole('button', { name: strings['peers.allowOut'] }));
    const drawer = await screen.findByRole('dialog');
    await userEvent.click(within(drawer).getByRole('button', { name: new RegExp(strings['peers.pick.label']) }));
    await userEvent.click(await screen.findByRole('option', { name: /Sales/ }));
    return drawer;
  };
  beforeEach(() => {
    status = { [C1]: IN, [C2]: OUT };
    H.getBotMessaging.mockImplementation(async (_t: unknown, b: { botId: string }) => (b.botId === 'chief' ? msg() : { ...NO_OWNER, bot: { computerId: C2, botId: 'sales', realm: 'r1' }, botUid: UID_2 }));
  });

  it('the other Bot: names its computer and where to sign it in, and goes on once it is ready', async () => {
    setPeerTimesForTests({ readyPollMs: 5, readyWaitMs: 2000, quickReadMs: 20 });
    await mount();
    const drawer = await pickSales();
    expect(await within(drawer).findByText(S('peers.otherSignedOut', { name: 'Sales', computer: 'borealis' }))).toBeInTheDocument();
    expect(within(drawer).getByRole('button', { name: strings['peers.allowGo'] })).toBeDisabled();
    expect(within(drawer).getByRole('link', { name: S('peers.openOther', { name: 'Sales' }) })).toHaveAttribute('href', expect.stringContaining('tab=link'));
    await act(async () => {
      H.getBotMessaging.mockImplementation(async (_t: unknown, b: { botId: string }) => (b.botId === 'chief' ? msg() : msg({ botUid: UID_2, computerId: C2, keys: { kemPublic: 'k', sigPublic: 's', fingerprint: FP_OTHER } })));
    });
    await waitFor(() => expect(within(drawer).getByRole('button', { name: strings['peers.allowGo'] })).toBeEnabled());
    expect(within(drawer).queryByRole('link', { name: S('peers.openOther', { name: 'Sales' }) })).toBeNull();
    expect(H.signInAgent).not.toHaveBeenCalled();
  });

  it('a pairing refused for it says which step to take, not to wait', async () => {
    H.getBotMessaging.mockImplementation(async (_t: unknown, b: { botId: string }) => (b.botId === 'chief' ? msg() : msg({ botUid: UID_2, computerId: C2, keys: { kemPublic: 'k', sigPublic: 's', fingerprint: FP_OTHER } })));
    H.allowBotPeer.mockResolvedValue({ outcome: 'stopped', step: 'check_messaging', side: 'answerer', pair: null, effect: 'none', next: [], error: new H.BotPeerError('MESSAGING_UNAVAILABLE', { status: 409, reason: 'owner_unknown' }) });
    await mount();
    const drawer = await pickSales();
    await waitFor(() => expect(within(drawer).getByRole('button', { name: strings['peers.allowGo'] })).toBeEnabled());
    await userEvent.click(within(drawer).getByRole('button', { name: strings['peers.allowGo'] }));
    await waitFor(() => expect(drawer.textContent).toContain(strings['peers.err.unavailableSignedOut']));
    expect(drawer.textContent).not.toContain(strings['peers.err.unavailableOwnerUnknown']);
    expect(attemptsOf(KEY)[0]?.end).toBe('stopped');
  });
});
