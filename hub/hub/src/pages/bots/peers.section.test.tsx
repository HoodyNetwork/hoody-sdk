// Vitest: the Other Bots section of a Bot's Link and keys tab, over a fake SDK helper (peers.sdk.ts mocked): every row state
// with its words and actions; Pause, Resume, Finish setup and Remove (Remove after its confirmation), each saying only what
// Hoody's servers confirmed; Remove's cleanup with Retry cleanup; messaging on only after the confirmation that says the
// conversation restarts, bound to the Bot it names, with the setting and the restart as two outcomes and a Restart action;
// a Bot kind that cannot use messaging says why; an agent without the capability and a Hoody without the feature are
// explained, never shown as errors (existing permissions keep Pause and Remove); a change whose answer never came says it
// may have gone through, and Check again only reads; and the allow flow refuses a Bot on the same computer, shows both
// fingerprints and the meaning, passes the Bots exactly as shown, and ends in a clear done, half-finished or stopped state.
// eslint-disable-next-line no-restricted-imports -- a router harness for the links the kit draws, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, renderHook, screen, userEvent, waitFor, within } from '@app/testing';
import { CoreQueryProvider } from '@core';
import { installTransport } from '@core/transport';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as CoreModule from '@core';
import type * as DataModule from './data';
import { useBotAction, useKeyRevokeAll, usePanic, useRepoint, type BotRow, type BotView, type Computer } from './data';
import { FEATURE_OFF_MS, allowLock, attemptsOf, botLock, checkPeerAttempt, featureOffNow, linkCarriesPairs, peerLocked, peerRowReadPending, refreshPeers, refreshPeersAfterLinkChange, resetPeerStore, runPeerAttempt, startPeerAttempt, usePeers } from './peers.data';
import type { BotMessagingState, BotPeerSideView, BotPeerView } from './peers.sdk';
import { PeersSection, peerErrorKey } from './parts/Peers';
import { nameProblem } from './logic';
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
    getBotMessaging: vi.fn(),
    getBotPeer: vi.fn(),
    cleanupBotPeerContacts: vi.fn(),
    confirmBotPeerRemoval: vi.fn(),
    api: vi.fn(),
    setBotMessaging: vi.fn(),
    listBotPeers: vi.fn(),
    allowBotPeer: vi.fn(),
    finishBotPeer: vi.fn(),
    resumeBotPeer: vi.fn(),
    pauseBotPeer: vi.fn(),
    removeBotPeer: vi.fn(),
  };
});

vi.mock('./peers.sdk', () => ({
  getBotMessaging: H.getBotMessaging,
  getBotPeer: H.getBotPeer,
  cleanupBotPeerContacts: H.cleanupBotPeerContacts,
  confirmBotPeerRemoval: H.confirmBotPeerRemoval,
  setBotMessaging: H.setBotMessaging,
  listBotPeers: H.listBotPeers,
  allowBotPeer: H.allowBotPeer,
  finishBotPeer: H.finishBotPeer,
  resumeBotPeer: H.resumeBotPeer,
  pauseBotPeer: H.pauseBotPeer,
  readBotPeerAnswererLinkOff: async () => false,
  removeBotPeer: H.removeBotPeer,
  isBotPeerError: (e: unknown) => e instanceof H.BotPeerError,
  BOT_PEER_STEP_NUMBER: {},
  formatBotFingerprint: (fp: string) => fp.slice(7, 39).toUpperCase().match(/.{4}/g)?.join(' ') ?? '',
}));

// The conversation restart is the one request the section makes itself (fenced with the confirmed uid): it goes through
// api(), faked here, to a computer the page can route to.
vi.mock('@core', async (orig) => ({ ...(await orig<typeof CoreModule>()), api: H.api }));
vi.mock('./data', async (orig) => ({ ...(await orig<typeof DataModule>()), computerTarget: (id: string) => ({ project: { id: 'p' }, container: { id, server_name: 's1' } }) }));

const U = {
  chief: '00000000-0000-4000-8000-000000000001',
  sales: '00000000-0000-4000-8000-000000000002',
  ops: '00000000-0000-4000-8000-000000000003',
  twin: '00000000-0000-4000-8000-000000000004',
  dev: '00000000-0000-4000-8000-000000000005',
  gone: '00000000-0000-4000-8000-000000000006',
  far: '00000000-0000-4000-8000-000000000007',
} as const;
const uidOf = (id: string): string => (U as Record<string, string>)[id] ?? '';

const C1 = 'a1a1a1a1a1a1a1a1a1a1a1a1';
const C2 = 'b2b2b2b2b2b2b2b2b2b2b2b2';
const KEY = `${C1}~r1~chief`;
const PID = (n: number) => `bp_${String(n).padStart(24, '0')}`;
const LINK1 = 'bu_' + '44'.repeat(12);
const FP_SELF = `sha256:${'c0ffee00'.repeat(8)}`;
const FP_OTHER = `sha256:${'0badf00d'.repeat(8)}`;
const SHOW = (fp: string) => fp.slice(7, 39).toUpperCase().match(/.{4}/g)?.join(' ') ?? '';

const err = (code: string, status?: number, reason?: string) => new H.BotPeerError(code, { ...(status !== undefined ? { status } : {}), ...(reason ? { reason } : {}) });

const msg = (p: Partial<BotMessagingState> = {}): BotMessagingState => ({ bot: { computerId: C1, botId: 'chief', realm: 'r1' }, enabled: true, active: true, botUid: U.chief, computerId: C1, keys: { kemPublic: 'k', sigPublic: 's', fingerprint: FP_SELF }, peers: 0, unavailable: null, ...p });

function side(role: 'asker' | 'answerer', computerId: string, botId: string, uid: string, name: string | null, contact: BotPeerSideView['contact'] = 'active', unusableCode: BotPeerSideView['unusableCode'] = null): BotPeerSideView {
  const fp = uid === U.chief ? FP_SELF : FP_OTHER;
  return { role, bot: { computerId, botId, realm: 'r1', botUid: uid }, name, fingerprint: fp, fingerprintDisplay: SHOW(fp), fingerprintMatch: true, currentFingerprint: fp, contact, unusableCode };
}
const ME_ASKS = side('asker', C1, 'chief', U.chief, 'Chief');
const ME_ANSWERS = side('answerer', C1, 'chief', U.chief, 'Chief');

function view(n: number, status: BotPeerView['status'], actions: BotPeerView['actions'], o: { state?: BotPeerView['pair']['state']; paused?: string | null; asker?: BotPeerSideView; answerer?: BotPeerSideView } = {}): BotPeerView {
  const asker = o.asker ?? ME_ASKS;
  const answerer = o.answerer ?? side('answerer', C2, 'sales', U.sales, 'Sales');
  return {
    pair: { id: PID(n), state: o.state ?? 'active', paused_reason: o.paused ?? null, peer_key: { id: 'k'.repeat(24), prefix: 'hbk_', published: 'enabled' } } as unknown as BotPeerView['pair'],
    propagation: null,
    hosts: 'unknown',
    status,
    asker,
    answerer,
    actions,
  };
}

const bot = { key: KEY, id: 'chief', uid: U.chief, name: 'Chief', sessionId: 'current' } as unknown as BotView;
const row = (key: string, name: string, computerId: string, extra: Partial<BotRow> = {}) => ({ key, id: key.split('~')[2], uid: uidOf(key.split('~')[2] ?? ''), name, computerId, locked: false, ...extra }) as unknown as BotRow;
const BOTS: BotRow[] = [row(KEY, 'Chief', C1), row(`${C1}~r1~twin`, 'Twin', C1), row(`${C2}~r1~sales`, 'Sales', C2), row(`${C2}~r1~ops`, 'Ops', C2)];
const COMPUTERS = [
  { id: C1, name: 'atlas' },
  { id: C2, name: 'borealis' },
] as unknown as Computer[];

async function mount(sessionId: BotView['sessionId'] = bot.sessionId) {
  const ui = <PeersSection bot={{ ...bot, sessionId }} botKey={KEY} bots={BOTS} computers={COMPUTERS} />;
  const router = createRouter({ routeTree: createRootRoute({ component: () => ui }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(
      <CoreQueryProvider>
        <RouterProvider router={router} />
      </CoreQueryProvider>,
    );
    await router.load();
  });
}

const section = () => document.getElementById('bot-peers') as HTMLElement;
const tableRows = async () => {
  const table = await within(section()).findByRole('table', { name: strings['peers.list.label'] });
  return within(table).getAllByRole('row').slice(1);
};
const rowOf = async (text: string) => {
  const rows = await tableRows();
  const r = rows.find((x) => x.textContent?.includes(text));
  if (!r) throw new Error(`no row with ${text}`);
  return r;
};
const press = async (r: HTMLElement, label: string) => {
  const direct = within(r).queryByRole('button', { name: label });
  if (direct) return userEvent.click(direct);
  await userEvent.click(within(r).getByRole('button', { name: 'Row actions' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${label}`) }));
};

beforeEach(() => {
  resetPeerStore();
  for (const f of Object.values(H)) if (typeof f === 'function' && 'mockReset' in f) (f as ReturnType<typeof vi.fn>).mockReset();
  H.getBotMessaging.mockResolvedValue(msg());
  H.listBotPeers.mockResolvedValue([]);
  H.api.mockResolvedValue({});
});
afterEach(() => resetPeerStore());

describe('the Other Bots section: what it shows', () => {
  it('keeps the permissions visible and says the messaging read failed', async () => {
    H.getBotMessaging.mockRejectedValue(err('AGENT_UNREACHABLE', 503));
    H.listBotPeers.mockResolvedValue([view(1, 'active', ['pause', 'remove'])]);
    await mount();
    expect(await rowOf('Sales')).toHaveTextContent(strings['peers.state.active']);
    const region = within(section());
    expect(region.getByRole('switch', { name: strings['peers.msg.label'] })).toHaveAccessibleDescription(strings['peers.readFailed']);
    expect(region.queryByText(strings['peers.msg.helpOff'])).toBeNull();
    expect(region.queryByText(strings['peers.fp.none'])).toBeNull();
    expect(region.getByText(strings['peers.readFailed'], { selector: '[data-outcome] *' })).toBeInTheDocument();
  });

  it('uses the temporary renewal sentence on the list and each failed action', async () => {
    const renewal = Object.assign(err('SIGN_IN_AGAIN', 401), { httpAuth: { renewalUnanswered: true } });
    H.listBotPeers.mockRejectedValue(renewal);
    H.pauseBotPeer.mockRejectedValue(renewal);
    H.removeBotPeer.mockRejectedValue(renewal);
    H.finishBotPeer.mockResolvedValue({ outcome: 'stopped', step: 'reissue_key', error: renewal, effect: 'none', next: [] });
    H.allowBotPeer.mockRejectedValue(renewal);
    await mount();
    const region = within(section());
    const sentence = strings['peers.err.renewalUnanswered'];
    expect(await region.findByText(sentence)).toBeInTheDocument();

    const asPeer = (s: BotPeerSideView) => ({
      key: `${s.bot.computerId}~${s.bot.realm}~${s.bot.botId}`,
      computerId: s.bot.computerId, realm: s.bot.realm, botId: s.bot.botId, uid: s.bot.botUid, fingerprint: s.fingerprint,
    });
    const permission = view(2, 'active', ['pause', 'remove']);
    for (const [i, kind] of (['pause', 'remove', 'finish', 'allow'] as const).entries()) {
      await act(async () => {
        await runPeerAttempt({ kind, origin: KEY, pairId: PID(2), asker: asPeer(permission.asker), answerer: asPeer(permission.answerer) });
      });
      expect(region.getAllByText(sentence, { exact: false })).toHaveLength(i + 2);
    }
    expect(region.queryByText(strings['peers.err.signIn'], { exact: false })).toBeNull();
  });

  it("this Bot's fingerprint in groups of four, messaging on, and an empty list that says what to do", async () => {
    await mount();
    expect(await within(section()).findByText(SHOW(FP_SELF))).toBeInTheDocument();
    expect(within(section()).getByRole('switch', { name: strings['peers.msg.label'] })).toBeChecked();
    expect(await within(section()).findByText(strings['peers.empty'])).toBeInTheDocument();
    expect(within(section()).getByRole('button', { name: strings['peers.allowIn'] })).toBeInTheDocument();
    expect(within(section()).getByRole('button', { name: strings['peers.allowOut'] })).toBeInTheDocument();
  });

  it('every state reads in words, both directions named by the other Bot', async () => {
    H.listBotPeers.mockResolvedValue([
      view(1, 'active', ['pause', 'remove']),
      view(2, 'paused', ['resume', 'remove'], { state: 'paused', paused: 'owner', answerer: side('answerer', C2, 'ops', U.ops, 'Ops') }),
      view(3, 'half_finished', ['finish', 'remove'], { state: 'pending', asker: side('asker', C2, 'sales', U.sales, 'Sales'), answerer: ME_ANSWERS }),
      view(4, 'half_finished', ['finish', 'remove'], { answerer: side('answerer', C2, 'dev', U.dev, 'Dev', 'unusable', 'ip_not_allowed') }),
      view(5, 'bot_gone', ['remove'], { asker: side('asker', C2, 'gone', U.gone, 'Gone', 'bot_gone'), answerer: ME_ANSWERS }),
      view(6, 'unknown', ['remove'], { answerer: side('answerer', C2, 'far', U.far, 'Far', 'unreachable') }),
    ]);
    await mount();
    const t = (k: keyof typeof strings, p: Record<string, string> = {}) => Object.entries(p).reduce((s, [a, b]) => s.replaceAll(`{{${a}}}`, b), strings[k]);
    expect((await rowOf(t('peers.dir.out', { name: 'Sales' }))).textContent).toContain(strings['peers.state.active']);
    const paused = await rowOf(t('peers.dir.out', { name: 'Ops' }));
    expect(paused.textContent).toContain(strings['peers.state.paused']);
    expect(paused.textContent).toContain(strings['peers.reason.pausedOwner']);
    const half = await rowOf(t('peers.dir.in', { name: 'Sales' }));
    expect(half.textContent).toContain(strings['peers.state.half_finished']);
    expect(half.textContent).toContain(t('peers.stoppedAt', { step: strings['peers.step.activate_pair'] }));
    const bad = await rowOf(t('peers.dir.out', { name: 'Dev' }));
    expect(bad.textContent).toContain(strings['peers.state.unusable']);
    expect(bad.textContent).toContain(strings['peers.reason.address']);
    const gone = await rowOf(t('peers.dir.in', { name: 'Gone' }));
    expect(gone.textContent).toContain(strings['peers.state.bot_gone']);
    expect(gone.textContent).toContain(t('peers.reason.otherGone', { name: 'Gone' }));
    const far = await rowOf(t('peers.dir.out', { name: 'Far' }));
    expect(far.textContent).toContain(strings['peers.state.unknown']);
    expect(far.textContent).toContain(strings['peers.reason.unreachable']);
    // Asking rows come first.
    const order = (await tableRows()).map((r) => (r.textContent?.includes('may ask this Bot') ? 'in' : 'out'));
    expect(order).toEqual([...order].sort((a, b) => (a === b ? 0 : a === 'out' ? -1 : 1)));
    // No key secret anywhere: the helper never hands one to the page, and nothing that looks like one is drawn.
    expect(document.body.textContent).not.toMatch(/hbk_[A-Za-z0-9]{8,}/);
  });

  it('an agent without the capability is explained, not shown as an error', async () => {
    H.getBotMessaging.mockRejectedValue(err('AGENT_UPDATE_NEEDED'));
    H.listBotPeers.mockRejectedValue(err('AGENT_UPDATE_NEEDED'));
    await mount();
    expect(await within(section()).findByText(strings['peers.capOff'])).toBeInTheDocument();
    expect(within(section()).queryByRole('switch')).toBeNull();
    expect(within(section()).queryByText(strings['peers.err.failed'])).toBeNull();
  });

  it('a Hoody without the feature is explained, not shown as an error', async () => {
    H.listBotPeers.mockRejectedValue(err('FEATURE_OFF', 503));
    await mount();
    expect(await within(section()).findByText(strings['peers.featureOff'])).toBeInTheDocument();
    expect(within(section()).queryByRole('table')).toBeNull();
  });

  it('a Bot the helper cannot name (refused before anything is sent) reads as not available, not as an error', async () => {
    H.getBotMessaging.mockRejectedValue(err('INVALID_INPUT'));
    H.listBotPeers.mockRejectedValue(err('INVALID_INPUT'));
    await mount();
    expect(await within(section()).findByText(strings['peers.msg.unavailable.other'])).toBeInTheDocument();
    expect(within(section()).queryByRole('alert')).toBeNull();
  });

  it.each([
    ['MESSAGING_UNAVAILABLE', 'fusion', 'peers.msg.unavailable.fusion'],
    ['MESSAGING_OFF', undefined, 'peers.thisOff'],
    ['FEATURE_OFF', undefined, 'peers.act.notYet'],
  ] as const)('shows the specific Allow reason for %s, without a row for a fingerprint nobody could read', async (code, reason, text) => {
    H.getBotMessaging.mockRejectedValue(err(code, 409, reason));
    H.listBotPeers.mockResolvedValue([view(1, 'active', ['pause', 'remove'])]);
    await mount();
    await rowOf('Sales');
    const region = within(section());
    for (const label of [strings['peers.allowIn'], strings['peers.allowOut']]) {
      expect(region.getByRole('button', { name: label })).toHaveAccessibleDescription(strings[text]);
    }
    expect(region.queryByText(strings['peers.fp.label'])).toBeNull();
    expect(region.queryByText(strings['peers.readFailed'])).toBeNull();
  });

  it('explains that messaging is off when only the permissions list failed', async () => {
    H.getBotMessaging.mockResolvedValue(msg({ enabled: false }));
    H.listBotPeers.mockRejectedValue(err('REQUEST_FAILED', 503));
    await mount();
    const region = within(section());
    expect(region.getByRole('switch', { name: strings['peers.msg.label'] })).not.toBeChecked();
    expect(region.getByText(strings['peers.msg.helpOff'])).toBeInTheDocument();
    for (const label of [strings['peers.allowIn'], strings['peers.allowOut']]) expect(region.queryByRole('button', { name: label })).toBeNull();
  });

  it('switched off again: the fingerprint it has stays to be read and compared', async () => {
    H.getBotMessaging.mockResolvedValue(msg({ enabled: false }));
    await mount();
    expect(await within(section()).findByText(SHOW(FP_SELF))).toBeInTheDocument();
  });

  it('switched off, never on before: one row, without buttons, fingerprint or empty list', async () => {
    H.getBotMessaging.mockResolvedValue(msg({ enabled: false, keys: null }));
    await mount();
    const region = within(section());
    expect(await region.findByText(strings['peers.msg.helpOff'])).toBeInTheDocument();
    for (const label of [strings['peers.allowIn'], strings['peers.allowOut']]) expect(region.queryByRole('button', { name: label })).toBeNull();
    expect(region.queryByText(strings['peers.fp.label'])).toBeNull();
    expect(region.queryByText(strings['peers.empty'])).toBeNull();
  });

  const madeBefore = (status: BotPeerView['status'], other: BotPeerSideView['contact'] = 'active') => view(1, status, ['remove'], { answerer: side('answerer', C2, 'sales', U.sales, 'Sales', other) });
  it.each([
    ['this Bot is switched off', () => H.getBotMessaging.mockResolvedValue(msg({ enabled: false })), madeBefore('messaging_off')],
    ['its agent is not signed in', () => H.getBotMessaging.mockResolvedValue(msg({ enabled: false, keys: null, unavailable: 'owner_unknown' })), madeBefore('messaging_off')],
    ['its agent is too old', () => H.getBotMessaging.mockRejectedValue(err('AGENT_UPDATE_NEEDED')), madeBefore('unknown', 'agent_update_needed')],
    ['its messaging cannot be read', () => H.getBotMessaging.mockRejectedValue(err('AGENT_UNREACHABLE', 503)), madeBefore('unknown', 'unreachable')],
    ['its kind cannot use messaging', () => H.getBotMessaging.mockRejectedValue(err('MESSAGING_UNAVAILABLE', 409, 'fusion')), madeBefore('messaging_off')],
    ['switched off, and the other Bot is deleted', () => H.getBotMessaging.mockResolvedValue(msg({ enabled: false })), madeBefore('bot_gone', 'bot_gone')],
  ] as const)('a permission made before stays in sight and can be removed: %s', async (_name, given, pair) => {
    given();
    H.listBotPeers.mockResolvedValue([pair]);
    H.removeBotPeer.mockReturnValue(new Promise(() => {}));
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.remove']);
    // The first question of this file loads its window: on a busy computer that takes a while.
    await userEvent.click(within(await screen.findByRole('alertdialog', undefined, { timeout: 10_000 })).getByRole('button', { name: strings['peers.removeGo'] }));
    await waitFor(() => expect(H.removeBotPeer).toHaveBeenCalledWith(expect.anything(), PID(1)));
  }, 30_000);

  it('a Bot kind that cannot use messaging says why, and its switch is off', async () => {
    H.getBotMessaging.mockRejectedValue(err('MESSAGING_UNAVAILABLE', 409, 'fusion'));
    await mount();
    const why = await within(section()).findAllByText(strings['peers.msg.unavailable.fusion']);
    expect(why.length).toBeGreaterThan(0);
    const sw = within(section()).getByRole('switch', { name: strings['peers.msg.label'] });
    expect(sw).not.toBeChecked();
    expect(sw).toBeDisabled();
  });
});

describe('the Other Bots section: messaging on and off', () => {
  it('on asks first, saying the conversation restarts; Cancel sends nothing; the confirm is bound to the Bot shown', async () => {
    H.getBotMessaging.mockResolvedValue(msg({ enabled: false, active: false, keys: null }));
    H.setBotMessaging.mockResolvedValue({ state: msg({ active: false }), applies: 'after_reset', conversationRestarted: false, restartNeeded: true });
    await mount();
    expect(await within(section()).findByText(strings['peers.msg.helpOff'])).toBeInTheDocument();
    await userEvent.click(within(section()).getByRole('switch', { name: strings['peers.msg.label'] }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain(strings['peers.msg.onBody'].replaceAll('{{name}}', 'Chief'));
    await userEvent.click(within(dialog).getByRole('button', { name: /cancel/i }));
    expect(H.setBotMessaging).not.toHaveBeenCalled();
    H.getBotMessaging.mockResolvedValue(msg());
    await userEvent.click(within(section()).getByRole('switch', { name: strings['peers.msg.label'] }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['peers.msg.onGo'] }));
    await waitFor(() => expect(H.setBotMessaging).toHaveBeenCalledTimes(1));
    // The setting is written for exactly the Bot the question was shown for; the restart is its own request, fenced the same.
    expect(H.setBotMessaging.mock.calls[0]?.slice(1)).toEqual([{ computerId: C1, botId: 'chief', realm: 'r1' }, true, { restartConversation: false, confirmedBotUid: U.chief }]);
    await waitFor(() => expect(H.api).toHaveBeenCalledTimes(1));
    expect(H.api.mock.calls[0]?.[1]).toMatchObject({ params: { id: 'chief' }, query: { expect_uid: U.chief } });
    expect(await within(section()).findByText(strings['peers.msg.restarted'].replaceAll('{{name}}', 'Chief'))).toBeInTheDocument();
  });

  it('a restart that did not happen is its own outcome: the setting stays on, and Restart now asks, then restarts that Bot', async () => {
    H.getBotMessaging.mockResolvedValue(msg({ enabled: false, active: false, keys: null }));
    H.setBotMessaging.mockResolvedValue({ state: msg({ active: false }), applies: 'after_reset', conversationRestarted: false, restartNeeded: true });
    H.api.mockRejectedValueOnce({ kind: 'refused', status: 409, code: 'busy' });
    await mount();
    await userEvent.click(await within(section()).findByRole('switch', { name: strings['peers.msg.label'] }));
    H.getBotMessaging.mockResolvedValue(msg({ active: false }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['peers.msg.onGo'] }));
    expect(await within(section()).findByText(strings['peers.msg.restartFailed'].replaceAll('{{name}}', 'Chief'))).toBeInTheDocument();
    expect(within(section()).getByRole('switch', { name: strings['peers.msg.label'] })).toBeChecked();
    await userEvent.click(within(section()).getByRole('button', { name: strings['peers.msg.restartNow'] }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain(strings['peers.msg.restartBody']);
    H.getBotMessaging.mockResolvedValue(msg());
    await userEvent.click(within(dialog).getByRole('button', { name: strings['peers.msg.restartGo'] }));
    await waitFor(() => expect(H.api).toHaveBeenCalledTimes(2));
    expect(H.api.mock.calls[1]?.[1]).toMatchObject({ query: { expect_uid: U.chief } });
    expect(await within(section()).findByText(strings['peers.msg.restarted'].replaceAll('{{name}}', 'Chief'))).toBeInTheDocument();
  });

  it('retires the earlier Restart now after a successful reset while the fresh list is still reading', async () => {
    H.getBotMessaging.mockResolvedValue(msg({ active: false }));
    H.setBotMessaging.mockResolvedValue({ state: msg({ active: false }), applies: 'after_reset', conversationRestarted: false, restartNeeded: true });
    H.api.mockRejectedValueOnce({ kind: 'refused', status: 409, code: 'busy' });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'messagingOn', origin: KEY, expectUid: U.chief }); });
    const region = within(section());
    expect(region.getByRole('button', { name: strings['peers.msg.restartNow'] })).toBeEnabled();

    await userEvent.click(region.getByRole('button', { name: strings['peers.msg.restartNow'] }));
    let completeList!: (rows: BotPeerView[]) => void;
    H.listBotPeers.mockReturnValueOnce(new Promise((resolve) => { completeList = resolve; }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['peers.msg.restartGo'] }));
    expect(H.api).toHaveBeenCalledTimes(2);
    expect(region.queryByText(strings['peers.msg.restartFailed'].replaceAll('{{name}}', 'Chief'))).toBeNull();
    const buttons = region.queryAllByRole('button', { name: strings['peers.msg.restartNow'] });
    expect(buttons.every((button) => button.getAttribute('aria-disabled') === 'true')).toBe(true);
    await act(async () => { completeList([]); });
  });

  it('keeps Restart now and its confirmation enabled during a background poll', async () => {
    H.getBotMessaging.mockResolvedValue(msg({ active: false }));
    await mount();
    const restart = await within(section()).findByRole('button', { name: strings['peers.msg.restartNow'] });
    let release!: (rows: BotPeerView[]) => void;
    H.listBotPeers.mockReturnValueOnce(new Promise((resolve) => { release = resolve; }));
    let poll!: Promise<void>;
    await act(async () => { poll = refreshPeers(KEY); });
    expect(restart).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(restart);
    const confirm = within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['peers.msg.restartGo'] });
    expect(confirm).not.toHaveAttribute('aria-disabled', 'true');
    H.getBotMessaging.mockResolvedValue(msg());
    await userEvent.click(confirm);
    expect(H.api).toHaveBeenCalledTimes(1);
    await act(async () => { release([]); await poll; });
  });

  it('Turn off shows at once: the switch is off and Restart now and Allow are gone before fresh messaging arrives', async () => {
    H.getBotMessaging.mockResolvedValue(msg({ active: false }));
    const off = msg({ enabled: false, active: false });
    H.setBotMessaging.mockResolvedValue({ state: off, applies: 'now', conversationRestarted: false, restartNeeded: false });
    await mount();
    const region = within(section());
    await userEvent.click(region.getByRole('switch', { name: strings['peers.msg.label'] }));
    let releaseMessaging!: (state: BotMessagingState) => void;
    let releaseList!: (rows: BotPeerView[]) => void;
    H.getBotMessaging.mockReturnValueOnce(new Promise((resolve) => { releaseMessaging = resolve; }));
    H.listBotPeers.mockReturnValueOnce(new Promise((resolve) => { releaseList = resolve; }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['peers.msg.offGo'] }));
    expect(H.setBotMessaging).toHaveBeenCalledTimes(1);

    const isOff = () => {
      expect(region.getByRole('switch', { name: strings['peers.msg.label'] })).not.toBeChecked();
      expect(section().textContent).toContain(strings['peers.msg.helpOff']);
      for (const gone of ['peers.msg.restartNow', 'peers.allowIn', 'peers.allowOut'] as const) expect(region.queryByRole('button', { name: strings[gone] })).toBeNull();
    };
    await waitFor(isOff);
    expect(H.api).not.toHaveBeenCalled();

    await act(async () => { releaseMessaging(off); releaseList([]); });
    isOff();
    expect(region.getByRole('switch', { name: strings['peers.msg.label'] })).toBeEnabled();
  });

  it('offers no restart when messaging is on before the first conversation', async () => {
    H.getBotMessaging.mockResolvedValue(msg({ active: false }));
    await mount(null);
    const region = within(section());
    expect(region.getByRole('switch', { name: strings['peers.msg.label'] })).toHaveAccessibleDescription(strings['peers.msg.helpOn']);
    expect(region.queryByRole('button', { name: strings['peers.msg.restartNow'] })).toBeNull();
    expect(region.queryByText(t('peers.msg.onNext', { name: 'Chief' }))).toBeNull();
  });

  it('checks an unanswered messaging change before the first conversation', async () => {
    H.setBotMessaging.mockRejectedValue(Object.assign(err('REQUEST_FAILED', 502), { effectUnknown: true }));
    H.getBotMessaging.mockResolvedValue(msg({ active: false }));
    H.api.mockResolvedValue({ uid: U.chief, session_id: '' });
    await mount(null);
    await act(async () => {
      const attempt = startPeerAttempt({ kind: 'messagingOn', origin: KEY, expectUid: U.chief })!;
      expect(await attempt.done).toMatchObject({ end: 'unknown' });
      await checkPeerAttempt(attempt.id);
    });
    expect(attemptsOf(KEY)[0]).toMatchObject({ end: 'done', messaging: { setting: 'done', restart: 'none' } });
    expect(within(section()).queryByRole('button', { name: strings['peers.msg.restartNow'] })).toBeNull();
  });

  it('on while the conversation has not restarted: the section offers Restart now', async () => {
    H.getBotMessaging.mockResolvedValue(msg({ active: false }));
    await mount();
    expect(await within(section()).findByText(strings['peers.msg.onNext'].replaceAll('{{name}}', 'Chief'))).toBeInTheDocument();
    expect(within(section()).getByRole('button', { name: strings['peers.msg.restartNow'] })).toBeInTheDocument();
  });

  it('off asks first and sends off only on the confirm, for the Bot shown', async () => {
    H.setBotMessaging.mockResolvedValue({ state: msg({ enabled: false }), applies: 'now', conversationRestarted: false, restartNeeded: false });
    await mount();
    await userEvent.click(await within(section()).findByRole('switch', { name: strings['peers.msg.label'] }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain(strings['peers.msg.offBody'].replaceAll('{{name}}', 'Chief'));
    await userEvent.click(within(dialog).getByRole('button', { name: strings['peers.msg.offGo'] }));
    await waitFor(() => expect(H.setBotMessaging).toHaveBeenCalledTimes(1));
    expect(H.setBotMessaging.mock.calls[0]?.slice(2)).toEqual([false, { confirmedBotUid: U.chief }]);
  });
});

const t = (k: keyof typeof strings, p: Record<string, string> = {}) => Object.entries(p).reduce((s, [a, b]) => s.replaceAll(`{{${a}}}`, b), strings[k]);
const PAIR_PAUSED = (n: number) => ({ id: PID(n), state: 'paused' });

describe('the Other Bots section: row actions', () => {
  it('Pause says the asker can no longer ask only once every server has it; until then it is being applied', async () => {
    H.listBotPeers.mockResolvedValue([view(1, 'active', ['pause', 'remove'])]);
    H.pauseBotPeer.mockResolvedValue({ pair: PAIR_PAUSED(1), propagation: { state: 'pending' }, hosts: 'pending' });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.pause']);
    await waitFor(() => expect(H.pauseBotPeer).toHaveBeenCalledWith(expect.anything(), PID(1)));
    expect(await within(section()).findByText(t('peers.end.pauseApplying', { asker: 'Chief', answerer: 'Sales' }))).toBeInTheDocument();
    expect(within(section()).queryByText(t('peers.end.paused', { asker: 'Chief', answerer: 'Sales' }))).toBeNull();
    // Check again reads the pair, fresh; it never pauses again.
    H.getBotPeer.mockResolvedValue({ ...view(1, 'paused', ['resume', 'remove'], { state: 'paused', paused: 'owner' }), hosts: 'applied' });
    await userEvent.click(within(section()).getByRole('button', { name: strings['peers.act.check'] }));
    expect(await within(section()).findByText(t('peers.end.paused', { asker: 'Chief', answerer: 'Sales' }))).toBeInTheDocument();
    expect(H.getBotPeer).toHaveBeenCalledWith(expect.anything(), PID(1));
    expect(H.pauseBotPeer).toHaveBeenCalledTimes(1);
  });

  it('Pause applied everywhere says so; Resume runs the helper on that pair', async () => {
    H.listBotPeers.mockResolvedValue([view(1, 'active', ['pause', 'remove']), view(2, 'paused', ['resume', 'remove'], { state: 'paused', paused: 'owner', answerer: side('answerer', C2, 'ops', U.ops, 'Ops') })]);
    H.pauseBotPeer.mockResolvedValue({ pair: PAIR_PAUSED(1), propagation: { state: 'applied' }, hosts: 'applied' });
    H.resumeBotPeer.mockResolvedValue({ outcome: 'done', pair: { id: PID(2), answerer: { visitors_enabled: true } }, propagation: null, hosts: 'applied', sessions: { asker: true, answerer: true } });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.pause']);
    expect(await within(section()).findByText(t('peers.end.paused', { asker: 'Chief', answerer: 'Sales' }))).toBeInTheDocument();
    await press(await rowOf('Ops'), strings['peers.act.resume']);
    await waitFor(() => expect(H.resumeBotPeer).toHaveBeenCalledWith(expect.anything(), PID(2), expect.objectContaining({ onProgress: expect.any(Function) })));
    expect(await within(section()).findByText(t('peers.end.resumed', { asker: 'Chief', answerer: 'Ops' }), { exact: false })).toBeInTheDocument();
  });

  it("a Resume that ends with the answering Bot's link off shows a neutral completion and how to retry", async () => {
    H.listBotPeers.mockResolvedValue([view(2, 'paused', ['resume', 'remove'], { state: 'paused', paused: 'owner', answerer: side('answerer', C2, 'ops', U.ops, 'Ops') })]);
    H.resumeBotPeer.mockResolvedValue({ outcome: 'done', pair: { id: PID(2), answerer: { visitors_enabled: true } }, answererLinkOff: true, propagation: null, hosts: 'applied' });
    await mount();
    await press(await rowOf('Ops'), strings['peers.act.resume']);
    await waitFor(() => expect(section()).toHaveTextContent(strings['peers.end.resumedNeedsRestart']));
    expect(section()).toHaveTextContent('Questions can be retried once the link is on');
    expect(section()).not.toHaveTextContent(t('peers.end.resumed', { asker: 'Chief', answerer: 'Ops' }));
  });

  it('Finish setup passes both Bots as listed; a second stop says where, why, and what to do next', async () => {
    H.listBotPeers.mockResolvedValue([view(3, 'half_finished', ['finish', 'remove'], { state: 'pending', answerer: side('answerer', C2, 'sales', U.sales, 'Sales', 'missing') })]);
    H.finishBotPeer.mockResolvedValue({ outcome: 'half_finished', step: 'install_asker', stepNumber: 5, error: err('AGENT_UNREACHABLE', 503), pair: { id: PID(3) }, next: ['finish', 'remove'] });
    await mount();
    expect((await rowOf('Sales')).textContent).toContain(strings['peers.step.install_answerer']);
    await press(await rowOf('Sales'), strings['peers.act.finish']);
    await waitFor(() => expect(H.finishBotPeer).toHaveBeenCalledWith(expect.anything(), PID(3), expect.anything()));
    expect(H.finishBotPeer.mock.calls[0]?.[2]).toMatchObject({ confirmed: { asker: { botUid: U.chief, fingerprint: FP_SELF }, answerer: { botUid: U.sales, fingerprint: FP_OTHER } } });
    const band = await within(section()).findByText(t('peers.end.half', { step: strings['peers.step.install_asker'] }), { exact: false });
    expect(band.textContent).toContain(strings['peers.err.unreachable']);
    expect(band.textContent).toContain(strings['peers.end.next.finish']);
  });

  it('a declined two-factor code leaves it half-finished, said plainly, with Finish setup', async () => {
    H.listBotPeers.mockResolvedValue([view(3, 'half_finished', ['finish', 'remove'], { state: 'pending', answerer: side('answerer', C2, 'sales', U.sales, 'Sales', 'missing') })]);
    H.finishBotPeer.mockResolvedValue({ outcome: 'half_finished', step: 'reissue_key', stepNumber: 0, error: err('VERIFICATION_REQUIRED', 403, 'code_missing'), pair: { id: PID(3) }, next: ['finish', 'remove'] });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.finish']);
    expect((await within(section()).findByText(strings['peers.err.verifyMissing'], { exact: false })).textContent).toContain(t('peers.end.half', { step: strings['peers.step.reissue_key'] }));
  });

  it('a Finish refused before anything changed says nothing changed (not "nothing was set up"), and why', async () => {
    H.listBotPeers.mockResolvedValue([view(3, 'half_finished', ['finish', 'remove'], { state: 'pending', answerer: side('answerer', C2, 'sales', U.sales, 'Sales', 'missing') })]);
    H.finishBotPeer.mockResolvedValue({ outcome: 'stopped', step: 'check_messaging', stepNumber: 2, error: err('IDENTITY_CHANGED'), effect: 'none', pair: { id: PID(3) }, next: [] });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.finish']);
    expect(await within(section()).findByText(strings['peers.end.nothingChanged'])).toBeInTheDocument();
    expect(within(section()).getByText(strings['peers.err.identity'], { exact: false })).toBeInTheDocument();
    expect(within(section()).queryByText(strings['peers.end.stopped'])).toBeNull();
  });

  it('Remove asks first naming who can no longer ask; the asking Bot cleared is removed; a Bot left to clean gets Retry cleanup', async () => {
    H.listBotPeers.mockResolvedValue([view(1, 'active', ['pause', 'remove'])]);
    const receipt = { pairId: PID(1), answerer: { computerId: C2, realm: 'r1', botId: 'sales', botUid: U.sales } };
    H.removeBotPeer.mockResolvedValue({ pair: { id: PID(1), state: 'removed', answerer: { bot_url_id: LINK1 } }, propagation: null, hosts: 'unknown', asker: { removed: true }, answerer: { removed: false }, receipt: { ...receipt }, remaining: receipt });
    H.cleanupBotPeerContacts.mockResolvedValue({ answerer: { removed: true }, remaining: null });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.remove']);
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain(t('peers.removeBody', { asker: 'Chief', answerer: 'Sales' }));
    await userEvent.click(within(dialog).getByRole('button', { name: /cancel/i }));
    expect(H.removeBotPeer).not.toHaveBeenCalled();
    await press(await rowOf('Sales'), strings['peers.act.remove']);
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['peers.removeGo'] }));
    await waitFor(() => expect(H.removeBotPeer).toHaveBeenCalledWith(expect.anything(), PID(1)));
    expect(await within(section()).findByText(t('peers.end.removed', { asker: 'Chief', answerer: 'Sales' }))).toBeInTheDocument();
    expect(within(section()).getByText(t('peers.cleanup.left', { name: 'Sales' }))).toBeInTheDocument();
    await userEvent.click(within(section()).getByRole('button', { name: strings['peers.act.retryCleanup'] }));
    await waitFor(() => expect(H.cleanupBotPeerContacts).toHaveBeenCalledWith(expect.anything(), receipt));
    await waitFor(() => expect(within(section()).queryByText(t('peers.cleanup.left', { name: 'Sales' }))).toBeNull());
  });

  it('a remove neither the servers nor the asking Bot confirmed is "being applied", not "can no longer ask"', async () => {
    H.listBotPeers.mockResolvedValue([view(1, 'active', ['pause', 'remove'])]);
    const receipt = { pairId: PID(1), asker: { computerId: C1, realm: 'r1', botId: 'chief', botUid: U.chief } };
    H.removeBotPeer.mockResolvedValue({ pair: { id: PID(1), state: 'removed', answerer: { bot_url_id: LINK1 } }, propagation: null, hosts: 'pending', asker: { removed: false }, answerer: { removed: true }, receipt, remaining: receipt });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.remove']);
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['peers.removeGo'] }));
    expect(await within(section()).findByText(t('peers.end.removeApplying', { asker: 'Chief', answerer: 'Sales' }))).toBeInTheDocument();
    expect(within(section()).queryByText(t('peers.end.removed', { asker: 'Chief', answerer: 'Sales' }))).toBeNull();
    expect(within(section()).getByText(t('peers.cleanup.left', { name: 'Chief' }))).toBeInTheDocument();
  });

  it('a pause whose answer never came may have gone through; Check again only reads, fresh, and settles it', async () => {
    H.listBotPeers.mockResolvedValue([view(1, 'active', ['pause', 'remove'])]);
    H.pauseBotPeer.mockRejectedValue(err('REQUEST_FAILED', 0));
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.pause']);
    expect(await within(section()).findByText(strings['peers.maybe.known'], { exact: false })).toBeInTheDocument();
    // Another press on that pair waits for it.
    await userEvent.click(within(await rowOf('Sales')).getByRole('button', { name: 'Row actions' }));
    expect(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['peers.act.pause']}`) })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.keyboard('{Escape}');
    H.getBotPeer.mockResolvedValue({ ...view(1, 'paused', ['resume', 'remove'], { state: 'paused', paused: 'owner' }), hosts: 'applied' });
    await userEvent.click(within(section()).getByRole('button', { name: /check again/i }));
    expect(await within(section()).findByText(t('peers.end.paused', { asker: 'Chief', answerer: 'Sales' }))).toBeInTheDocument();
    expect(within(section()).queryByText(strings['peers.maybe.known'], { exact: false })).toBeNull();
    expect(H.pauseBotPeer).toHaveBeenCalledTimes(1);
  });

  it('Check again that cannot read the pair keeps the notice: an unknown outcome never turns into done', async () => {
    H.listBotPeers.mockResolvedValue([view(1, 'active', ['pause', 'remove'])]);
    H.pauseBotPeer.mockRejectedValue(err('REQUEST_FAILED', 0));
    H.getBotPeer.mockRejectedValue(err('AGENT_UNREACHABLE', 0));
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.pause']);
    await within(section()).findByText(strings['peers.maybe.known'], { exact: false });
    await userEvent.click(within(section()).getByRole('button', { name: /check again/i }));
    await waitFor(() => expect(H.getBotPeer).toHaveBeenCalled());
    expect(within(section()).getByText(strings['peers.maybe.known'], { exact: false })).toBeInTheDocument();
  });

  it('a refusal says why in plain words', async () => {
    H.listBotPeers.mockResolvedValue([view(1, 'active', ['pause', 'remove'])]);
    H.pauseBotPeer.mockRejectedValue(err('RATE_LIMITED', 429));
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.pause']);
    expect(await within(section()).findByText(strings['peers.err.rateLimited'])).toBeInTheDocument();
  });

  it('Bot-to-Bot not available yet: the permissions stay listed with Pause and Remove; setting up and resuming wait', async () => {
    H.listBotPeers.mockResolvedValue([view(1, 'active', ['pause', 'remove']), view(2, 'paused', ['resume', 'remove'], { state: 'paused', paused: 'owner', answerer: side('answerer', C2, 'ops', U.ops, 'Ops') })]);
    H.resumeBotPeer.mockResolvedValue({ outcome: 'stopped', step: 'activate_pair', stepNumber: 6, error: err('FEATURE_OFF', 503), effect: 'none', pair: { id: PID(2) }, next: ['check', 'resume', 'remove'] });
    await mount();
    await press(await rowOf('Ops'), strings['peers.act.resume']);
    expect(await within(section()).findByText(strings['peers.featureOffList'])).toBeInTheDocument();
    expect(within(section()).getByRole('button', { name: strings['peers.allowIn'] })).toHaveAttribute('aria-disabled', 'true');
    // Resume shows inline on a paused row; Remove is in its menu.
    expect(within(await rowOf('Ops')).getByRole('button', { name: new RegExp(`^${strings['peers.act.resume']}`) })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(within(await rowOf('Ops')).getByRole('button', { name: 'Row actions' }));
    expect(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['peers.act.remove']}`) })).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(within(await rowOf('Sales')).getByRole('button', { name: 'Row actions' }));
    expect(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['peers.act.pause']}`) })).not.toHaveAttribute('aria-disabled', 'true');
  });
});

describe('the allow flow', () => {
  it('a Bot on the same computer cannot be picked, with the reason; a Bot on another computer shows both fingerprints and the meaning', async () => {
    H.getBotMessaging.mockImplementation(async (_t: unknown, b: { botId: string }) => (b.botId === 'chief' ? msg() : msg({ bot: { computerId: C2, botId: b.botId, realm: 'r1' }, botUid: uidOf(b.botId), computerId: C2, keys: { kemPublic: 'k', sigPublic: 's', fingerprint: FP_OTHER } })));
    await mount();
    await userEvent.click(await within(section()).findByRole('button', { name: strings['peers.allowIn'] }));
    const drawer = await screen.findByRole('dialog');
    await userEvent.click(within(drawer).getByRole('button', { name: new RegExp(strings['peers.pick.label']) }));
    const twin = await screen.findByRole('option', { name: /Twin/ });
    expect(twin).toHaveAttribute('aria-disabled', 'true');
    expect(twin.textContent).toContain(strings['peers.pick.why.sameComputer']);
    await userEvent.click(screen.getByRole('option', { name: /Sales/ }));
    expect(await within(drawer).findByText(SHOW(FP_OTHER))).toBeInTheDocument();
    expect(within(drawer).getByText(SHOW(FP_SELF))).toBeInTheDocument();
    expect(drawer.textContent).toContain(strings['peers.meaning'].replaceAll('{{asker}}', 'Sales').replaceAll('{{answerer}}', 'Chief'));
  });

  it('Allow shows each step as it goes and ends done', async () => {
    H.getBotMessaging.mockImplementation(async (_t: unknown, b: { botId: string }) => (b.botId === 'chief' ? msg() : msg({ botUid: uidOf(b.botId), computerId: C2, keys: { kemPublic: 'k', sigPublic: 's', fingerprint: FP_OTHER } })));
    let finish: (v: unknown) => void = () => undefined;
    H.allowBotPeer.mockImplementation((_t: unknown, _p: unknown, o: { onProgress: (p: unknown) => void }) => {
      o.onProgress({ step: 'check_agents', stepNumber: 1, phase: 'start' });
      o.onProgress({ step: 'check_agents', stepNumber: 1, phase: 'done' });
      o.onProgress({ step: 'check_messaging', stepNumber: 2, phase: 'start' });
      return new Promise((r) => (finish = r));
    });
    await mount();
    await userEvent.click(await within(section()).findByRole('button', { name: strings['peers.allowOut'] }));
    const drawer = await screen.findByRole('dialog');
    await userEvent.click(within(drawer).getByRole('button', { name: new RegExp(strings['peers.pick.label']) }));
    await userEvent.click(await screen.findByRole('option', { name: /Sales/ }));
    await within(drawer).findByText(SHOW(FP_OTHER));
    await userEvent.click(within(drawer).getByRole('button', { name: strings['peers.allowGo'] }));
    await waitFor(() => expect(H.allowBotPeer).toHaveBeenCalledTimes(1));
    expect(H.allowBotPeer.mock.calls[0]?.[1]).toEqual({ asker: { computerId: C1, botId: 'chief', realm: 'r1' }, answerer: { computerId: C2, botId: 'sales', realm: 'r1' } });
    // Both Bots exactly as the drawer showed them: the helper stops, nothing written, if either changed since.
    expect(H.allowBotPeer.mock.calls[0]?.[2]).toMatchObject({ confirmed: { asker: { botUid: U.chief, fingerprint: FP_SELF }, answerer: { botUid: U.sales, fingerprint: FP_OTHER } } });
    expect(await within(drawer).findByText(strings['peers.working'].replace('{{step}}', strings['peers.step.check_messaging']))).toBeInTheDocument();
    await act(async () => finish({ outcome: 'done', pair: { id: PID(9), answerer: { visitors_enabled: true } }, propagation: null, hosts: 'applied' }));
    expect(await within(drawer).findByText(strings['peers.end.done'].replace('{{asker}}', 'Chief').replace('{{answerer}}', 'Sales'))).toBeInTheDocument();
    expect(within(drawer).queryByText(strings['peers.end.answererPrivate'].replace('{{answerer}}', 'Sales'))).toBeNull();
  });

  it('a pairing whose answering Bot is private says so under the done line', async () => {
    H.getBotMessaging.mockImplementation(async (_t: unknown, b: { botId: string }) => (b.botId === 'chief' ? msg() : msg({ botUid: uidOf(b.botId), computerId: C2, keys: { kemPublic: 'k', sigPublic: 's', fingerprint: FP_OTHER } })));
    let finish: (v: unknown) => void = () => undefined;
    H.allowBotPeer.mockImplementation((_t: unknown, _p: unknown, o: { onProgress: (p: unknown) => void }) => {
      o.onProgress({ step: 'check_agents', stepNumber: 1, phase: 'start' });
      o.onProgress({ step: 'check_agents', stepNumber: 1, phase: 'done' });
      o.onProgress({ step: 'check_messaging', stepNumber: 2, phase: 'start' });
      return new Promise((r) => (finish = r));
    });
    await mount();
    await userEvent.click(await within(section()).findByRole('button', { name: strings['peers.allowOut'] }));
    const drawer = await screen.findByRole('dialog');
    await userEvent.click(within(drawer).getByRole('button', { name: new RegExp(strings['peers.pick.label']) }));
    await userEvent.click(await screen.findByRole('option', { name: /Sales/ }));
    await within(drawer).findByText(SHOW(FP_OTHER));
    await userEvent.click(within(drawer).getByRole('button', { name: strings['peers.allowGo'] }));
    await waitFor(() => expect(H.allowBotPeer).toHaveBeenCalledTimes(1));
    await act(async () => finish({ outcome: 'done', pair: { id: PID(9), answerer: { visitors_enabled: false } }, propagation: null, hosts: 'applied' }));
    expect(await within(drawer).findByText(strings['peers.end.done'].replace('{{asker}}', 'Chief').replace('{{answerer}}', 'Sales'))).toBeInTheDocument();
    expect(within(drawer).getByText(strings['peers.end.answererPrivate'].replace('{{answerer}}', 'Sales'))).toBeInTheDocument();
  });

  it("a pairing that ends with the answering Bot's link off says questions can be retried once it is on", async () => {
    H.getBotMessaging.mockImplementation(async (_t: unknown, b: { botId: string }) => (b.botId === 'chief' ? msg() : msg({ botUid: uidOf(b.botId), computerId: C2, keys: { kemPublic: 'k', sigPublic: 's', fingerprint: FP_OTHER } })));
    let finish: (v: unknown) => void = () => undefined;
    H.allowBotPeer.mockImplementation((_t: unknown, _p: unknown, o: { onProgress: (p: unknown) => void }) => {
      o.onProgress({ step: 'check_agents', stepNumber: 1, phase: 'start' });
      o.onProgress({ step: 'check_agents', stepNumber: 1, phase: 'done' });
      o.onProgress({ step: 'check_messaging', stepNumber: 2, phase: 'start' });
      return new Promise((r) => (finish = r));
    });
    await mount();
    await userEvent.click(await within(section()).findByRole('button', { name: strings['peers.allowOut'] }));
    const drawer = await screen.findByRole('dialog');
    await userEvent.click(within(drawer).getByRole('button', { name: new RegExp(strings['peers.pick.label']) }));
    await userEvent.click(await screen.findByRole('option', { name: /Sales/ }));
    await within(drawer).findByText(SHOW(FP_OTHER));
    await userEvent.click(within(drawer).getByRole('button', { name: strings['peers.allowGo'] }));
    await waitFor(() => expect(H.allowBotPeer).toHaveBeenCalledTimes(1));
    await act(async () => finish({ outcome: 'done', pair: { id: PID(9), answerer: { visitors_enabled: true } }, answererLinkOff: true, propagation: null, hosts: 'applied', sessions: { asker: true, answerer: false } }));
    expect(await within(drawer).findByText('Pairing complete.')).toBeInTheDocument();
    expect(drawer).toHaveTextContent('Questions can be retried once the link is on');
    expect(drawer).toHaveTextContent("Restart Sales's conversation to start messaging");
    expect(drawer).not.toHaveTextContent(strings['peers.end.done'].replace('{{asker}}', 'Chief').replace('{{answerer}}', 'Sales'));
    expect(drawer).not.toHaveTextContent(strings['peers.end.answererPrivate'].replace('{{answerer}}', 'Sales'));
  });

  it('Allow that stops half way says where, and that Finish setup and Remove are in the list', async () => {
    H.getBotMessaging.mockImplementation(async (_t: unknown, b: { botId: string }) => (b.botId === 'chief' ? msg() : msg({ botUid: uidOf(b.botId), computerId: C2, keys: { kemPublic: 'k', sigPublic: 's', fingerprint: FP_OTHER } })));
    H.allowBotPeer.mockResolvedValue({ outcome: 'half_finished', step: 'install_answerer', stepNumber: 4, side: 'answerer', error: err('AGENT_UNREACHABLE', 503), pair: { id: PID(9) }, next: ['finish', 'remove'] });
    await mount();
    await userEvent.click(await within(section()).findByRole('button', { name: strings['peers.allowOut'] }));
    const drawer = await screen.findByRole('dialog');
    await userEvent.click(within(drawer).getByRole('button', { name: new RegExp(strings['peers.pick.label']) }));
    await userEvent.click(await screen.findByRole('option', { name: /Sales/ }));
    await within(drawer).findByText(SHOW(FP_OTHER));
    await userEvent.click(within(drawer).getByRole('button', { name: strings['peers.allowGo'] }));
    const end = await within(drawer).findByText(strings['peers.end.half'].replace('{{step}}', strings['peers.step.install_answerer']), { exact: false });
    expect(end.textContent).toContain(strings['peers.end.next.finish']);
  });

  it('an allow whose answer was lost after the pair was made is not done: Check again reads it and says it is half set up', async () => {
    H.getBotMessaging.mockImplementation(async (_t: unknown, b: { botId: string }) => (b.botId === 'chief' ? msg() : msg({ botUid: uidOf(b.botId), computerId: C2, keys: { kemPublic: 'k', sigPublic: 's', fingerprint: FP_OTHER } })));
    H.allowBotPeer.mockResolvedValue({ outcome: 'stopped', step: 'create_pair', stepNumber: 3, error: Object.assign(err('REQUEST_FAILED', 0), { effectUnknown: true }), effect: 'unknown', next: ['check'] });
    H.listBotPeers.mockResolvedValue([]);
    await mount();
    await userEvent.click(await within(section()).findByRole('button', { name: strings['peers.allowOut'] }));
    const drawer = await screen.findByRole('dialog');
    await userEvent.click(within(drawer).getByRole('button', { name: new RegExp(strings['peers.pick.label']) }));
    await userEvent.click(await screen.findByRole('option', { name: /Sales/ }));
    await within(drawer).findByText(SHOW(FP_OTHER));
    await userEvent.click(within(drawer).getByRole('button', { name: strings['peers.allowGo'] }));
    expect(await within(drawer).findByText(t('peers.maybe.knownAt', { step: strings['peers.step.create_pair'] }))).toBeInTheDocument();
    expect(within(drawer).queryByText(strings['peers.end.stopped'])).toBeNull();
    // The fresh read finds a pending pair between exactly these two Bots: half set up, never done.
    H.listBotPeers.mockResolvedValue([view(9, 'half_finished', ['finish', 'remove'], { state: 'pending', answerer: side('answerer', C2, 'sales', U.sales, 'Sales', 'missing') })]);
    await userEvent.click(within(drawer).getByRole('button', { name: /check again/i }));
    expect(await within(drawer).findByText(t('peers.end.half', { step: strings['peers.step.install_answerer'] }), { exact: false })).toBeInTheDocument();
    expect(within(drawer).queryByText(t('peers.end.done', { asker: 'Chief', answerer: 'Sales' }))).toBeNull();
  });

  it('a refusal before anything was made says nothing was set up, and why', async () => {
    H.getBotMessaging.mockImplementation(async (_t: unknown, b: { botId: string }) => (b.botId === 'chief' ? msg() : msg({ botUid: uidOf(b.botId), computerId: C2, keys: { kemPublic: 'k', sigPublic: 's', fingerprint: FP_OTHER } })));
    H.allowBotPeer.mockResolvedValue({ outcome: 'stopped', step: 'create_pair', stepNumber: 3, error: err('SAME_COMPUTER', 422), effect: 'none', next: [] });
    await mount();
    await userEvent.click(await within(section()).findByRole('button', { name: strings['peers.allowOut'] }));
    const drawer = await screen.findByRole('dialog');
    await userEvent.click(within(drawer).getByRole('button', { name: new RegExp(strings['peers.pick.label']) }));
    await userEvent.click(await screen.findByRole('option', { name: /Sales/ }));
    await within(drawer).findByText(SHOW(FP_OTHER));
    await userEvent.click(within(drawer).getByRole('button', { name: strings['peers.allowGo'] }));
    expect(await within(drawer).findByText(strings['peers.err.sameComputer'], { exact: false })).toBeInTheDocument();
    expect(within(drawer).getByText(strings['peers.end.stopped'])).toBeInTheDocument();
  });

  it('the other Bot with messaging off: Allow stays off and says what to do', async () => {
    H.getBotMessaging.mockImplementation(async (_t: unknown, b: { botId: string }) => (b.botId === 'chief' ? msg() : msg({ enabled: false, keys: null, botUid: uidOf(b.botId), computerId: C2 })));
    await mount();
    await userEvent.click(await within(section()).findByRole('button', { name: strings['peers.allowOut'] }));
    const drawer = await screen.findByRole('dialog');
    await userEvent.click(within(drawer).getByRole('button', { name: new RegExp(strings['peers.pick.label']) }));
    await userEvent.click(await screen.findByRole('option', { name: /Sales/ }));
    expect(await within(drawer).findByText(strings['peers.otherOff'].replace('{{name}}', 'Sales'))).toBeInTheDocument();
    expect(within(drawer).getByRole('button', { name: strings['peers.allowGo'] })).toBeDisabled();
    // The way to do it stands right there.
    expect(within(drawer).getByRole('link', { name: 'Open Sales' })).toHaveAttribute('href', `/bots?sel=${encodeURIComponent(`${C2}~r1~sales`)}&tab=link`);
    expect(H.allowBotPeer).not.toHaveBeenCalled();
  });
});

describe('peerErrorKey: every refusal and reason has its own words', () => {
  const f = (code: string, reason?: string) => peerErrorKey({ code: code as never, status: 409, reason, remoteCode: undefined, effectUnknown: false, renewalUnanswered: false });
  it('codes and reasons the helper gives map to existing, distinct sentences', () => {
    const cases: Array<[string, string | undefined, string]> = [
      ['PEER_CONFLICT', 'other_pair', 'peers.err.conflictOther'],
      ['PEER_CONFLICT', 'pair_mismatch', 'peers.err.conflictMismatch'],
      ['PEER_CONFLICT', 'full', 'peers.err.conflictFull'],
      ['PEER_CONFLICT', undefined, 'peers.err.changed'],
      ['NOT_ALLOWED', 'bot_urls', 'peers.err.needLinkPermission'],
      ['NOT_ALLOWED', 'bot_peers', 'peers.err.needPairPermission'],
      ['NOT_ALLOWED', 'pair_or_link', 'peers.err.needPairPermission'],
      ['NOT_ALLOWED', 'agent', 'peers.err.agentRefused'],
      ['NOT_ALLOWED', undefined, 'peers.err.notAllowed'],
      ['BOT_URL_UNUSABLE', 'asker', 'peers.err.askerLinkUnusable'],
      ['BOT_URL_UNUSABLE', undefined, 'peers.err.linkUnusable'],
      ['COMPUTER_UNUSABLE', 'server_on_hold', 'peers.err.serverOnHold'],
      ['COMPUTER_UNUSABLE', 'asker', 'peers.err.computerUnusable'],
      ['LINK_LIMIT', 'hourly', 'peers.err.linkHourly'],
      ['LINK_LIMIT', 'server_full', 'peers.err.linkFull'],
      ['RATE_LIMITED', 'two_factor', 'peers.err.twoFactorLimited'],
      ['RATE_LIMITED', undefined, 'peers.err.rateLimited'],
      ['BOT_FROZEN', undefined, 'peers.err.botFrozen'],
      ['COMPUTER_NOT_FOUND', undefined, 'peers.err.computerNotFound'],
      ['BEING_DELETED', undefined, 'peers.err.beingDeleted'],
      ['REALM_INVALID', undefined, 'peers.err.realmInvalid'],
      ['PAIR_THROTTLED', undefined, 'peers.err.pairThrottled'],
      ['ACCOUNT_RESTRICTED', undefined, 'peers.err.accountRestricted'],
      ['EMAIL_NOT_VERIFIED', undefined, 'peers.err.emailNotVerified'],
      ['BOT_BUSY', undefined, 'peers.err.botBusy'],
    ];
    for (const [code, reason, key] of cases) {
      expect(f(code, reason), `${code}/${reason}`).toBe(key);
      expect((strings as Record<string, string>)[key], key).toMatch(/\S/);
    }
  });
});

describe('peerErrorKey: the held key, a changed key, which Bot, and what to press after a two-factor stop', () => {
  const f = (code: string, reason?: string, remoteCode?: string) => ({ code: code as never, status: 409, reason, remoteCode, effectUnknown: false, renewalUnanswered: false });
  const words = (key: string) => (strings as Record<string, string>)[key];
  it('each new case has its own existing words', () => {
    const cases: Array<[ReturnType<typeof f>, string]> = [
      [f('REQUEST_FAILED', 'key_held'), 'peers.err.keyHeld'],
      [f('REQUEST_FAILED'), 'peers.err.failed'],
      [f('KEY_CHANGED'), 'peers.err.keyChanged'],
      [f('AGENT_UNREACHABLE', 'restriction_unknown', 'restriction_unknown'), 'peers.err.restrictionUnknown'],
      [f('AGENT_UNREACHABLE'), 'peers.err.unreachable'],
      [f('INVALID_INPUT', 'asker_link', 'BOT_FIELD_INVALID'), 'peers.err.askerLink'],
      [f('INVALID_INPUT', undefined, 'BOT_FIELD_INVALID'), 'peers.err.checkBots'],
      [f('INVALID_INPUT'), 'peers.err.failed'],
      [f('BOT_URL_UNUSABLE', 'answerer'), 'peers.err.answererLinkUnusable'],
      [f('BOT_URL_UNUSABLE', 'asker'), 'peers.err.askerLinkUnusable'],
      [f('BOT_URL_UNUSABLE'), 'peers.err.linkUnusable'],
      [f('MESSAGING_UNAVAILABLE', 'fusion'), 'peers.err.unavailableFusion'],
      [f('MESSAGING_UNAVAILABLE', 'no_computer_id'), 'peers.err.unavailableNoComputer'],
      [f('MESSAGING_UNAVAILABLE', 'owner_unknown'), 'peers.err.unavailableOwnerUnknown'],
      [f('MESSAGING_UNAVAILABLE', 'unsupported_build'), 'peers.err.unavailableUnsupportedBuild'],
      [f('MESSAGING_UNAVAILABLE', 'computer_mismatch'), 'peers.err.unavailableComputerMismatch'],
      [f('MESSAGING_UNAVAILABLE'), 'peers.err.unavailable'],
    ];
    for (const [failure, key] of cases) {
      expect(peerErrorKey(failure), `${failure.code}/${failure.reason}`).toBe(key);
      expect(words(key), key).toMatch(/\S/);
    }
  });
  it('the side-neutral words never name a side; the answering Bot\'s link keeps its own words', () => {
    for (const k of ['peers.err.linkUnusable', 'peers.err.unavailableFusion', 'peers.err.unavailableNoComputer', 'peers.err.unavailableOwnerUnknown', 'peers.err.unavailableUnsupportedBuild', 'peers.err.unavailableComputerMismatch', 'peers.err.checkBots', 'peers.err.restrictionUnknown']) {
      expect(words(k), k).not.toMatch(/answering|asking|this Bot\b/i);
    }
    expect(words('peers.err.answererLinkUnusable')).toMatch(/answering Bot/);
  });
  it('a two-factor stop says what to press: Try again (nothing made), Resume (after Resume), Finish setup (half set up)', () => {
    const missing = f('VERIFICATION_REQUIRED');
    const rejected = f('VERIFICATION_REQUIRED', 'code_rejected');
    expect([peerErrorKey(missing, { kind: 'allow', end: 'stopped' }), peerErrorKey(rejected, { kind: 'allow', end: 'failed' })]).toEqual(['peers.err.verifyMissingRetry', 'peers.err.verifyRejectedRetry']);
    expect([peerErrorKey(missing, { kind: 'resume', end: 'failed' }), peerErrorKey(rejected, { kind: 'resume', end: 'failed' })]).toEqual(['peers.err.verifyMissingResume', 'peers.err.verifyRejectedResume']);
    expect([peerErrorKey(missing, { kind: 'allow', end: 'half' }), peerErrorKey(rejected, { kind: 'finish', end: 'half' }), peerErrorKey(missing)]).toEqual(['peers.err.verifyMissing', 'peers.err.verifyRejected', 'peers.err.verifyMissing']);
    expect(words('peers.err.verifyMissingRetry')).not.toMatch(/Finish setup|Resume/);
    expect(words('peers.err.verifyRejectedResume')).toMatch(/Resume/);
  });
  it('a paused or removed permission says the servers take a few seconds; the unsafe words ask for a reload, not "the Hub"', () => {
    for (const k of ['peers.end.paused', 'peers.end.removed']) expect(words(k), k).toMatch(/every server has the change \(a few seconds\)/);
    expect(words('peers.err.unsafe')).toMatch(/reload the page/);
    expect(words('peers.err.unsafe')).not.toMatch(/in the Hub/);
  });
});

describe('the Other Bots section: paused and removed pairs, old copies, the picker and the link', () => {
  const pending = () => view(3, 'half_finished', ['finish', 'remove'], { state: 'pending', answerer: side('answerer', C2, 'sales', U.sales, 'Sales', 'missing') });
  const SALES_KEY = `${C2}~r1~sales`;
  const PAIR = { asker: 'Chief', answerer: 'Sales' };

  it('keeps a queued conversation restart unknown until the new conversation is active', async () => {
    H.getBotMessaging.mockResolvedValue(msg({ active: false }));
    H.api.mockRejectedValue({ status: 0, outcome: 'unknown' });
    await mount();
    const attempt = startPeerAttempt({ kind: 'restart', origin: KEY, expectUid: U.chief })!;
    await act(async () => { await attempt.done; });
    expect(attemptsOf(KEY)[0]?.end).toBe('unknown');
    await act(async () => { await checkPeerAttempt(attempt.id); });
    expect(attemptsOf(KEY)[0]?.end).toBe('unknown');
    expect(peerLocked(botLock(KEY))).toBe(true);
    expect(within(section()).queryByRole('button', { name: strings['peers.msg.restartNow'] })).toBeNull();
    H.getBotMessaging.mockResolvedValue(msg());
    await act(async () => { await checkPeerAttempt(attempt.id); });
    expect(attemptsOf(KEY)[0]?.end).toBe('done');
  });

  it('offers the first restart when the unanswered messaging setting was applied', async () => {
    H.setBotMessaging.mockRejectedValue(Object.assign(err('REQUEST_FAILED', 0), { effectUnknown: true }));
    H.getBotMessaging.mockResolvedValue(msg({ active: false }));
    H.api.mockResolvedValue({ uid: U.chief, session_id: 'current' });
    const a = startPeerAttempt({ kind: 'messagingOn', origin: KEY, expectUid: U.chief })!;
    expect(await a.done).toMatchObject({ end: 'unknown', messaging: { setting: 'unknown' } });
    await checkPeerAttempt(a.id);
    expect(attemptsOf(KEY)[0]?.messaging?.restart).toBe('needed');
    expect(H.api).toHaveBeenCalledTimes(1);
    expect(H.api.mock.calls[0]?.[0]).toMatchObject({ method: 'GET', path: '/bots/:id' });
  });

  it('disables Restart now and both Allow actions if the messaging read names a different Bot', async () => {
    H.getBotMessaging.mockResolvedValue(msg({ active: false, botUid: U.twin }));
    await mount();
    const region = within(section());
    for (const label of [strings['peers.msg.restartNow'], strings['peers.allowIn'], strings['peers.allowOut']]) {
      const button = await region.findByRole('button', { name: new RegExp(`^${label}`) });
      expect(button).toHaveAttribute('aria-disabled', 'true');
      expect(button).toHaveAccessibleDescription(strings['peers.msg.botChanged']);
      await userEvent.click(button);
    }
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(H.api).not.toHaveBeenCalled();
  });

  it.each([
    ['answers', (yes: () => void) => yes()],
    ['fails', (_yes: () => void, no: () => void) => no()],
  ] as const)('after Finish the row says "Setting up", with nothing to press twice, until the list %s', async (how, settle) => {
    H.listBotPeers.mockResolvedValue([pending()]);
    H.finishBotPeer.mockResolvedValue({ outcome: 'done', pair: { id: PID(3), answerer: { visitors_enabled: true } }, propagation: null, hosts: 'applied' });
    await mount();
    const row = await rowOf('Sales');
    let answer!: (rows: BotPeerView[]) => void;
    let refuse!: (e: unknown) => void;
    const fresh = new Promise<BotPeerView[]>((resolve, reject) => { answer = resolve; refuse = reject; });
    H.listBotPeers.mockReturnValue(fresh);
    await press(row, strings['peers.act.finish']);
    await within(section()).findByText(t('peers.end.done', PAIR));
    const now = await rowOf('Sales');
    expect(now.textContent).toContain(strings['peers.state.working']);
    expect(within(now).queryByRole('button', { name: new RegExp(`^${strings['peers.act.finish']}`) })).toBeNull();
    expect(H.finishBotPeer).toHaveBeenCalledTimes(1);
    await act(async () => { settle(() => answer([view(3, 'active', ['pause', 'remove'])]), () => refuse(err('REQUEST_FAILED', 503))); });
    // Either way it ends: with what the list says, or with a sentence that the list couldn't be read.
    await waitFor(() => expect(section().textContent).not.toContain(strings['peers.state.working']));
    if (how === 'answers') expect(within(await rowOf('Sales')).queryByRole('button', { name: strings['peers.act.finish'] })).toBeNull();
    else expect(await within(section()).findByText(strings['peers.readFailed'], { selector: '[data-outcome] *' })).toBeVisible();
  });

  it('discards a post-Pause list that returns after a check finds the permission gone', async () => {
    H.listBotPeers.mockResolvedValue([view(1, 'active', ['pause', 'remove'])]);
    H.pauseBotPeer.mockResolvedValue({ hosts: 'pending' });
    await mount();
    const initial = await rowOf('Sales');
    let answer!: (rows: BotPeerView[]) => void;
    const late = new Promise<BotPeerView[]>((resolve) => { answer = resolve; });
    H.listBotPeers.mockReturnValueOnce(late).mockResolvedValue([]);
    await press(initial, strings['peers.act.pause']);
    const check = await within(section()).findByRole('button', { name: strings['peers.act.check'] });
    const before = H.listBotPeers.mock.calls.length;
    const staleRead = refreshPeers(KEY);
    H.getBotPeer.mockRejectedValue(err('PAIR_NOT_FOUND', 404));
    await userEvent.click(check);
    await act(async () => {
      answer([view(1, 'paused', ['resume', 'remove'], { state: 'paused' })]);
      await staleRead;
    });
    expect(H.listBotPeers).toHaveBeenCalledTimes(before + 1);
    expect(within(section()).queryByText(t('peers.dir.out', { name: 'Sales' }))).toBeNull();
    expect(within(section()).queryByRole('button', { name: strings['peers.act.resume'] })).toBeNull();
    expect(attemptsOf(KEY)).toEqual([]);
  });

  it('repeated propagation checks let the slow post-change list release the row actions', async () => {
    await refreshPeers(KEY);
    const pairId = PID(3);
    const paused = { ...view(3, 'paused', ['resume', 'remove'], { state: 'paused' }), hosts: 'pending' as const };
    let answer!: (rows: BotPeerView[]) => void;
    H.listBotPeers.mockReturnValueOnce(new Promise<BotPeerView[]>((resolve) => { answer = resolve; }));
    H.listBotPeers.mockReturnValue(new Promise<BotPeerView[]>(() => {}));
    H.pauseBotPeer.mockResolvedValue({ hosts: 'pending' });
    H.getBotPeer.mockResolvedValue(paused);
    const attempt = startPeerAttempt({ kind: 'pause', origin: KEY, pairId })!;
    expect(await attempt.done).toMatchObject({ end: 'applying', hosts: 'pending' });
    expect(peerRowReadPending(KEY, pairId)).toBe(true);
    const slowRead = refreshPeers(KEY);
    await checkPeerAttempt(attempt.id);
    await checkPeerAttempt(attempt.id);
    answer([paused]);
    await slowRead;
    expect(peerRowReadPending(KEY, pairId)).toBe(false);
    expect(H.listBotPeers).toHaveBeenCalledTimes(2);
  });

  it.each(['panic', 'revoke all', 'delete', 're-point'] as const)('%s refreshes both ends of a removed permission immediately', async (action) => {
    installTransport({ hoody: async () => ({ data: {} }), fetch: async () => new Response('{}') });
    const incoming = view(3, 'active', ['pause', 'remove'], { asker: side('asker', C2, 'sales', U.sales, 'Sales'), answerer: ME_ANSWERS });
    incoming.pair.answerer = { bot_url_id: LINK1 } as BotPeerView['pair']['answerer'];
    H.listBotPeers.mockResolvedValue([incoming]);
    await mount();
    await rowOf('Sales');
    await refreshPeers(SALES_KEY);
    const hook = renderHook(() => ({
      panic: usePanic(LINK1, KEY),
      revoke: useKeyRevokeAll(LINK1, C1, KEY),
      remove: useBotAction({ botKey: KEY, uid: U.chief, linkId: LINK1 }),
      repoint: useRepoint({ botKey: KEY, uid: U.chief, linkId: LINK1 }),
    }), { wrapper: CoreQueryProvider });
    H.api.mockResolvedValue({ data: { id: LINK1, state: 'removed', revoked_count: 1 } });
    let answer!: (rows: BotPeerView[]) => void;
    const late = new Promise<BotPeerView[]>((resolve) => { answer = resolve; });
    H.listBotPeers.mockReturnValueOnce(late).mockResolvedValue([]);
    const stale = refreshPeers(KEY, true);
    const before = H.listBotPeers.mock.calls.length;
    await act(async () => {
      const { panic, revoke, remove, repoint } = hook.result.current;
      const result = action === 'panic' ? await panic.run()
        : action === 'revoke all' ? await revoke.run()
        : action === 'delete' ? await remove.run({ action: 'deleteLink' })
        : await repoint.run({ computerId: C2 });
      expect(result.outcome).toBe('done');
    });
    expect(H.listBotPeers.mock.calls.length - before).toBe(2);
    expect(await within(section()).findByText(strings['peers.empty'])).toBeInTheDocument();
    await act(async () => { answer([incoming]); await stale; });
    expect(within(section()).queryByText(t('peers.dir.in', { name: 'Sales' }))).toBeNull();
  });

  it('a link change invalidates both initial lists before either shows the affected pair', async () => {
    installTransport({ hoody: async () => ({ data: {} }), fetch: async () => new Response('{}') });
    const incoming = view(3, 'active', ['pause', 'remove'], { asker: side('asker', C2, 'sales', U.sales, 'Sales'), answerer: ME_ANSWERS });
    incoming.pair.answerer = { ...incoming.pair.answerer, bot_url_id: LINK1 };
    let answerOld!: (rows: BotPeerView[]) => void;
    let answerFresh!: (rows: BotPeerView[]) => void;
    const firstLists = new Promise<BotPeerView[]>((resolve) => { answerOld = resolve; });
    const freshLists = new Promise<BotPeerView[]>((resolve) => { answerFresh = resolve; });
    H.listBotPeers.mockReturnValueOnce(firstLists).mockReturnValueOnce(firstLists).mockReturnValue(freshLists);
    const firstReads = [refreshPeers(SALES_KEY), refreshPeers(KEY)];
    const panic = renderHook(() => usePanic(LINK1, KEY), { wrapper: CoreQueryProvider });
    H.api.mockResolvedValue({ data: { id: LINK1, state: 'removed', revoked_count: 1 } });
    await act(async () => { expect(await panic.result.current.run()).toMatchObject({ outcome: 'done' }); });
    expect(H.listBotPeers.mock.calls.slice(2).map(([, { bot }]) => bot.botId).sort()).toEqual(['chief', 'sales']);
    await act(async () => { answerOld([incoming]); await Promise.all(firstReads); });

    const lists = renderHook(() => [usePeers(SALES_KEY), usePeers(KEY)]);
    expect(lists.result.current.map((read) => read.views)).toEqual([null, null]);
    await act(async () => { answerFresh([]); });
    expect(lists.result.current.map((read) => read.views)).toEqual([[], []]);
  });

  it('stops checking an applying Pause once the pair is gone', async () => {
    const id = PID(3);
    H.pauseBotPeer.mockResolvedValue({ hosts: 'pending' });
    const paused = startPeerAttempt({ kind: 'pause', origin: KEY, pairId: id })!;
    expect(await paused.done).toMatchObject({ end: 'applying' });
    H.removeBotPeer.mockResolvedValue({ pair: { id, answerer: { bot_url_id: LINK1 } }, hosts: 'applied', receipt: { pairId: id }, remaining: null, asker: { removed: true }, answerer: { removed: true } });
    expect(await runPeerAttempt({ kind: 'remove', origin: KEY, pairId: id })).toMatchObject({ end: 'done' });
    H.getBotPeer.mockRejectedValue(err('PAIR_NOT_FOUND', 404));
    for (let i = 0; i < 3; i++) await checkPeerAttempt(paused.id);
    expect(H.getBotPeer.mock.calls.length).toBeLessThanOrEqual(1);
    expect(attemptsOf(KEY).some((a) => a.id === paused.id && a.end === 'applying')).toBe(false);
  });

  it('Resume reports a conversation restart when the helper confirms it', async () => {
    H.listBotPeers.mockResolvedValue([view(2, 'paused', ['resume', 'remove'], { state: 'paused', paused: 'owner' })]);
    const active = { ...view(2, 'active', ['pause', 'remove']), hosts: 'applied' as const, sessions: { asker: true, answerer: false } };
    active.pair.answerer = { visitors_enabled: true } as BotPeerView['pair']['answerer'];
    H.resumeBotPeer.mockResolvedValue({ outcome: 'done', ...active });
    await mount();
    await rowOf('Sales');
    H.listBotPeers.mockResolvedValue([active]);
    await press(await rowOf('Sales'), strings['peers.act.resume']);
    expect(await within(section()).findByText(strings['peers.end.resumedNeedsRestart'], { exact: false })).toBeInTheDocument();
    expect(await rowOf('Sales')).toHaveTextContent(t('peers.end.linkOffRestart', { name: 'Sales' }));
    expect(within(section()).queryByText(t('peers.end.resumed', PAIR))).toBeNull();
  });

  it('Resume with unreadable conversation readiness confirms only the permission', async () => {
    H.listBotPeers.mockResolvedValue([view(2, 'paused', ['resume', 'remove'], { state: 'paused' })]);
    const active = view(2, 'active', ['pause', 'remove']);
    active.pair.answerer = { ...active.pair.answerer, visitors_enabled: true };
    H.resumeBotPeer.mockResolvedValue({ ...active, outcome: 'done', hosts: 'applied' });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.resume']);
    expect(await within(section()).findByText(strings['peers.end.resumedNeedsRestart'], { exact: false })).toBeInTheDocument();
    expect(section()).not.toHaveTextContent(t('peers.end.resumed', PAIR));
  });

  it.each(['activate_contacts', 'activate_pair', 'wait_hosts'] as const)('a read after Resume stopped at %s offers an explicit retry', async (step) => {
    const pairId = PID(2);
    const waiting = step === 'wait_hosts';
    const active = { ...view(2, 'active', ['pause', 'remove']), hosts: 'applied' as const, sessions: { asker: true, answerer: true } };
    active.pair.answerer = { ...active.pair.answerer, visitors_enabled: true };
    H.listBotPeers.mockResolvedValue([active]);
    H.getBotPeer.mockResolvedValue(active);
    H.resumeBotPeer.mockResolvedValueOnce({
      outcome: step === 'activate_pair' ? 'stopped' : 'half_finished',
      step, pair: { id: pairId }, effect: 'unknown',
      error: waiting ? err('REQUEST_FAILED') : Object.assign(err('REQUEST_FAILED', 0), { effectUnknown: true }),
      next: waiting ? ['wait', 'resume', 'remove'] : ['check', 'resume', 'remove'],
    }).mockResolvedValue({ ...active, outcome: 'done' });
    await mount();
    const region = within(section());
    if (waiting) vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      await act(async () => {
        const attempt = await runPeerAttempt({ kind: 'resume', origin: KEY, pairId, askerName: 'Chief', answererName: 'Sales' });
        expect(attempt).toMatchObject({ end: waiting ? 'waiting' : 'unknown', step });
      });
      if (waiting) {
        await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
      } else {
        await userEvent.click(region.getByRole('button', { name: strings['peers.act.check'] }));
      }
      expect(H.getBotPeer).toHaveBeenCalledWith(expect.anything(), pairId);
      expect(attemptsOf(KEY)[0]).toMatchObject({ end: 'half', step: 'activate_contacts', next: ['check', 'resume', 'remove'] });
      expect(region.queryByText(t('peers.end.resumed', PAIR))).toBeNull();
      expect(region.queryByRole('button', { name: /stop tracking/i })).toBeNull();
      expect(H.resumeBotPeer).toHaveBeenCalledTimes(1);
      await userEvent.click(region.getAllByRole('button', { name: strings['peers.act.resume'] })[0]!);
      expect(H.resumeBotPeer).toHaveBeenCalledTimes(2);
      expect(await region.findByText(t('peers.end.resumed', PAIR), { exact: false })).toBeInTheDocument();
    } finally {
      if (waiting) vi.useRealTimers();
    }
  });

  it.each(['paused', 'half_finished', 'removed'] as const)('a check after unanswered Resume activations settles when the pair is %s', async (status) => {
    const pairId = PID(2);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'half_finished', step: 'activate_contacts', pair: { id: pairId },
      error: Object.assign(err('REQUEST_FAILED', 0), { effectUnknown: true }),
      next: ['check'],
    });
    if (status === 'removed') {
      H.getBotPeer.mockRejectedValue(err('PAIR_NOT_FOUND', 404));
    } else {
      const found = view(2, status, [], {
        state: status === 'paused' ? 'paused' : 'active',
        asker: { ...ME_ASKS, contact: 'pending' },
      });
      H.getBotPeer.mockResolvedValue({ ...found, hosts: 'applied' });
    }
    const attempt = startPeerAttempt({ kind: 'resume', origin: KEY, pairId })!;
    expect(await attempt.done).toMatchObject({ end: 'unknown' });
    await checkPeerAttempt(attempt.id);
    const end = status === 'removed' ? 'failed' : 'half';
    expect(attemptsOf(KEY)[0]).toMatchObject({ end });
    if (status === 'paused') expect(attemptsOf(KEY)[0]?.failure?.reason).toBe('paused');
    expect(H.resumeBotPeer).toHaveBeenCalledTimes(1);
  });

  const unresolvedResume = (n: number, step: 'activate_pair' | 'activate_contacts' = 'activate_contacts') => ({
    outcome: step === 'activate_pair' ? 'stopped' : 'half_finished', step, pair: { id: PID(n) }, effect: 'unknown',
    error: Object.assign(err('REQUEST_FAILED', 0), { effectUnknown: true }), next: step === 'activate_pair' ? ['check'] : ['check', 'resume', 'remove'],
  });
  const resumeLabel = strings['peers.act.resume'];
  const outwardNotice = (name: string) => `Permission to ask ${name}.`;
  const noticeButton = (name: string) => within(section()).getByRole('button', {
    name: resumeLabel, description: outwardNotice(name),
  });

  it.each(['pause', 'remove'] as const)('retires an earlier Resume after %s, including while the new row is being read', async (change) => {
    const paused = view(2, 'paused', ['resume', 'remove'], { state: 'paused' });
    const active = { ...view(2, 'active', ['pause', 'remove']), hosts: 'applied' as const };
    H.listBotPeers.mockResolvedValue([paused]);
    H.resumeBotPeer.mockResolvedValue(unresolvedResume(2));
    H.getBotPeer.mockResolvedValue(active);
    await mount();
    await press(await rowOf('Sales'), resumeLabel);
    H.listBotPeers.mockResolvedValue([active]);
    await userEvent.click(within(section()).getByRole('button', { name: strings['peers.act.check'] }));
    const retry = within(section()).getAllByRole('button', { name: resumeLabel })[0]!;
    expect(retry).not.toHaveAttribute('aria-disabled', 'true');

    let resolveRead!: (v: BotPeerView[]) => void;
    H.listBotPeers.mockReturnValue(new Promise<BotPeerView[]>((resolve) => { resolveRead = resolve; }));
    H.pauseBotPeer.mockResolvedValue({ hosts: 'applied' });
    H.removeBotPeer.mockResolvedValue({
      pair: { id: PID(2), answerer: {} }, hosts: 'applied', receipt: { pairId: PID(2) },
      asker: { removed: true }, answerer: { removed: true },
    });
    await press(await rowOf('Sales'), strings[`peers.act.${change}`]);
    if (change === 'remove') await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['peers.removeGo'] }));
    expect(peerRowReadPending(KEY, PID(2))).toBe(true);
    expect(retry).not.toBeInTheDocument();
    await userEvent.click(retry);
    expect(H.resumeBotPeer).toHaveBeenCalledTimes(1);
    await act(async () => { resolveRead(change === 'pause' ? [paused] : []); });
  });

  it.each([['VERIFICATION_REQUIRED', 400], ['RATE_LIMITED', 429]] as const)('keeps Resume on the active row after a retry is refused with %s', async (code, status) => {
    const active = { ...view(2, 'active', ['pause', 'remove']), hosts: 'applied' as const };
    H.listBotPeers.mockResolvedValue([active]);
    H.getBotPeer.mockResolvedValue(active);
    H.resumeBotPeer.mockResolvedValueOnce(unresolvedResume(2)).mockResolvedValueOnce({
      outcome: 'stopped', step: 'activate_pair', pair: { id: PID(2) }, effect: 'none', error: err(code, status), next: ['check', 'resume', 'remove'],
    }).mockResolvedValue({ ...active, outcome: 'done', sessions: { asker: true, answerer: true } });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    const region = within(section());
    await userEvent.click(region.getByRole('button', { name: strings['peers.act.check'] }));
    await userEvent.click(region.getAllByRole('button', { name: resumeLabel })[0]!);
    expect(within(await rowOf('Sales')).getByRole('button', { name: resumeLabel })).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(noticeButton('Sales'));
    expect(H.resumeBotPeer).toHaveBeenCalledTimes(3);
  });

  it('Resume recovery gives reciprocal notices distinct directional noun labels and button descriptions', async () => {
    const outgoing = view(2, 'active', ['pause', 'remove']);
    const incoming = view(3, 'active', ['pause', 'remove'], { asker: side('asker', C2, 'sales', U.sales, 'Sales'), answerer: ME_ANSWERS });
    H.listBotPeers.mockResolvedValue([outgoing, incoming]);
    H.resumeBotPeer.mockImplementation(async (_t, id: string) => ({
      outcome: 'half_finished', step: 'activate_contacts', error: err('RATE_LIMITED', 429), pair: { id }, next: ['check', 'resume', 'remove'],
    }));
    await mount();
    const asPeer = (v: BotPeerSideView) => ({ key: `${v.bot.computerId}~${v.bot.realm}~${v.bot.botId}`, computerId: v.bot.computerId, realm: v.bot.realm, botId: v.bot.botId, uid: v.bot.botUid, fingerprint: v.fingerprint });
    await act(async () => {
      for (const v of [outgoing, incoming]) {
        await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: v.pair.id, asker: asPeer(v.asker), answerer: asPeer(v.answerer), askerName: v.asker.name!, answererName: v.answerer.name! });
      }
    });
    const region = within(section());
    for (const description of [outwardNotice('Sales'), "Sales's permission to ask this Bot."]) {
      expect(region.getByRole('button', { name: resumeLabel, description })).toBeInTheDocument();
      expect(region.getAllByText(description, { exact: false }).some((node) => node.textContent?.includes(strings['peers.err.rateLimited']))).toBe(true);
    }
  });

  it('a half-finished Resume explains what the Resume button retries', async () => {
    const active = { ...view(2, 'active', ['pause', 'remove']), hosts: 'applied' as const };
    H.getBotPeer.mockResolvedValue(active);
    H.listBotPeers.mockResolvedValue([active]);
    H.resumeBotPeer.mockResolvedValue(unresolvedResume(2));
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    const region = within(section());
    await userEvent.click(region.getByRole('button', { name: strings['peers.act.check'] }));
    expect(region.getByText('Choose Resume to try turning both Bots back on.', { exact: false })).toBeInTheDocument();
  });

  it('an activation refusal that recommends Resume still offers it in the notice and on the active row', async () => {
    H.listBotPeers.mockResolvedValue([view(2, 'active', ['pause', 'remove'])]);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'half_finished', step: 'activate_contacts', pair: { id: PID(2) }, error: err('RATE_LIMITED', 429), next: ['check', 'resume', 'remove'],
    });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    expect(within(section()).getAllByRole('button', { name: resumeLabel })).toHaveLength(2);
    expect(within(await rowOf('Sales')).getByRole('button', { name: resumeLabel })).toBeInTheDocument();
    const banner = within(section()).getByRole('alert');
    await userEvent.click(within(banner).getByRole('button', { name: 'Close' }));
    expect(within(section()).getAllByRole('button', { name: resumeLabel })).toHaveLength(1);
    expect(within(await rowOf('Sales')).getByRole('button', { name: resumeLabel })).toBeInTheDocument();
  });

  it.each(['CONTACT_NOT_FOUND', 'KEY_CHANGED'] as const)('Resume recovery offers only Finish setup after %s', async (code) => {
    const active = view(2, 'half_finished', ['finish', 'pause', 'remove'], {
      asker: { ...ME_ASKS, contact: code === 'CONTACT_NOT_FOUND' ? 'missing' : 'stale_key' },
    });
    H.listBotPeers.mockResolvedValue([active]);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'half_finished', step: 'activate_contacts', pair: { id: PID(2) },
      error: err(code, code === 'CONTACT_NOT_FOUND' ? 404 : 409), next: ['finish'],
    });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    const region = within(section());
    const finish = strings['peers.act.finish'];
    expect(region.getByRole('button', { name: finish, description: outwardNotice('Sales') })).toBeEnabled();
    expect(within(await rowOf('Sales')).getByRole('button', { name: finish })).toBeEnabled();
    expect(region.queryByRole('button', { name: resumeLabel })).toBeNull();
    expect(region.queryByRole('button', { name: strings['peers.act.check'] })).toBeNull();
    expect(section()).not.toHaveTextContent(strings['peers.end.next.resume']);
  });

  it.each([['PAIR_STATE', 409], ['NOT_ALLOWED', 403], ['IDENTITY_CHANGED', 412]] as const)(
    'Resume recovery drops the retry when Resume cannot get past %s', async (code, status) => {
      const active = { ...view(2, 'active', ['pause', 'remove']), hosts: 'applied' as const };
      H.listBotPeers.mockResolvedValue([active]);
      H.getBotPeer.mockResolvedValue(active);
      H.resumeBotPeer.mockResolvedValueOnce(unresolvedResume(2)).mockResolvedValueOnce({
        outcome: 'stopped', step: 'activate_pair', pair: { id: PID(2) }, effect: 'none', error: err(code, status), next: [],
      });
      await mount();
      await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
      const region = within(section());
      await userEvent.click(region.getByRole('button', { name: strings['peers.act.check'] }));
      const changed = code === 'PAIR_STATE'
        ? view(2, 'half_finished', ['finish', 'remove'], { state: 'pending' })
        : code === 'NOT_ALLOWED' ? view(2, 'paused', ['remove'], { state: 'paused', paused: 'realm_removed' }) : active;
      H.listBotPeers.mockResolvedValue([changed]);
      await userEvent.click(region.getAllByRole('button', { name: resumeLabel })[0]!);
      expect(H.resumeBotPeer).toHaveBeenCalledTimes(2);
      expect(region.queryByRole('button', { name: resumeLabel })).toBeNull();
      expect(attemptsOf(KEY).at(-1)?.next).not.toContain('resume');
    },
  );

  it.each(['visible', 'dismissed', 'waiting', 'proved by Check again'] as const)(
    'Resume recovery retires an older %s attempt after Finish succeeds', async (old) => {
      const active = { ...view(2, 'active', ['pause', 'remove']), hosts: 'applied' as const };
      active.pair.answerer = { ...active.pair.answerer, visitors_enabled: true };
      H.listBotPeers.mockResolvedValue([active]);
      const waiting = old === 'waiting';
      H.resumeBotPeer.mockResolvedValue({
        outcome: 'half_finished', step: waiting ? 'wait_hosts' : 'activate_contacts', pair: { id: PID(2) },
        error: waiting ? err('REQUEST_FAILED', undefined, 'key_held') : err('RATE_LIMITED', 429),
        next: ['check', 'resume', 'remove'],
      });
      await mount();
      let resumeId = 0;
      await act(async () => {
        const resume = startPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' })!;
        resumeId = resume.id;
        await resume.done;
      });
      const region = within(section());
      if (old === 'dismissed') await userEvent.click(region.getByRole('button', { name: 'Close' }));

      const finish = old === 'proved by Check again'
        ? { outcome: 'half_finished', error: Object.assign(err('REQUEST_FAILED', 0), { effectUnknown: true }), pair: active.pair, step: 'activate_contacts', next: ['check'] }
        : { ...active, outcome: 'done' };
      H.finishBotPeer.mockResolvedValue(finish);
      await act(async () => {
        const next = await runPeerAttempt({ kind: 'finish', origin: KEY, pairId: PID(2) });
        if (old === 'proved by Check again') {
          H.getBotPeer.mockResolvedValue(active);
          await checkPeerAttempt(next!.id);
        }
      });
      expect(attemptsOf(KEY).some((a) => a.id === resumeId)).toBe(false);
      expect(within(await rowOf('Sales')).queryByRole('button', { name: resumeLabel })).toBeNull();
    },
  );

  it('Resume recovery disables a notice after a link change removes the pair and an older list arrives late', async () => {
    const active = view(2, 'active', ['pause', 'remove']);
    active.pair.answerer = { ...active.pair.answerer, bot_url_id: LINK1 };
    H.listBotPeers.mockResolvedValue([active]);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'half_finished', pair: { id: PID(2) }, step: 'activate_contacts', error: err('RATE_LIMITED', 429), next: ['check', 'resume', 'remove'],
    });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    const region = within(section());
    const resume = region.getAllByRole('button', { name: resumeLabel }).find((button) => !button.closest('tr'))!;
    let resolveOld!: (value: BotPeerView[]) => void;
    H.listBotPeers.mockReturnValueOnce(new Promise((resolve) => { resolveOld = resolve; })).mockResolvedValue([]);
    await act(async () => {
      const older = refreshPeers(KEY, true);
      refreshPeersAfterLinkChange(LINK1, KEY);
      resolveOld([active]);
      await older;
    });
    expect(region.queryByText('This Bot may ask Sales')).toBeNull();
    expect(resume).toHaveAccessibleDescription(strings['peers.err.permissionGone']);
    expect(resume).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(resume);
    expect(H.resumeBotPeer).toHaveBeenCalledTimes(1);
  });

  it('Resume recovery keeps checking a held key when the waiting notice closes during a read', async () => {
    const active = { ...view(2, 'active', ['pause', 'remove']), hosts: 'applied' as const };
    const held = { ...active, pair: { ...active.pair, peer_key: { ...active.pair.peer_key!, published: 'disabled' as const } } };
    H.listBotPeers.mockResolvedValue([held]);
    H.resumeBotPeer.mockResolvedValueOnce({
      outcome: 'half_finished', pair: { id: PID(2) }, step: 'wait_hosts', error: err('REQUEST_FAILED', undefined, 'key_held'), next: ['check', 'resume', 'remove'],
    }).mockResolvedValue(unresolvedResume(2));
    await mount();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
      let resolveHeld!: (value: BotPeerView) => void;
      H.getBotPeer.mockReturnValueOnce(new Promise((resolve) => { resolveHeld = resolve; }));
      await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
      await userEvent.click(within(section()).getByRole('button', { name: 'Close' }));
      await act(async () => { resolveHeld(held); });
      expect(attemptsOf(KEY)[0]).toMatchObject({ end: 'waiting', noticeHidden: true, checking: false });

      H.listBotPeers.mockResolvedValue([active]);
      H.getBotPeer.mockResolvedValue(active);
      await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
      expect(attemptsOf(KEY)[0]).toMatchObject({ end: 'half', noticeHidden: true, next: ['check', 'resume', 'remove'] });
      await press(await rowOf('Sales'), resumeLabel);
      expect(H.resumeBotPeer).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('lets a slow list finish between automatic Resume checks and restores the row controls', async () => {
    const active = { ...view(2, 'active', ['pause', 'remove']), hosts: 'applied' as const };
    const held = { ...active, pair: { ...active.pair, peer_key: { ...active.pair.peer_key!, published: 'disabled' as const } } };
    H.listBotPeers.mockResolvedValue([held]);
    H.getBotPeer.mockResolvedValue(held);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'half_finished', pair: held.pair, step: 'wait_hosts', error: err('REQUEST_FAILED', undefined, 'key_held'),
      next: ['check', 'resume', 'remove'],
    });
    await mount();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
      await userEvent.click(within(section()).getByRole('button', { name: 'Close' }));

      let releasePoll!: (rows: BotPeerView[]) => void;
      H.listBotPeers.mockReturnValueOnce(new Promise((resolve) => { releasePoll = resolve; }));
      let poll!: Promise<void>;
      await act(async () => { poll = refreshPeers(KEY); });

      let releaseList!: (rows: BotPeerView[]) => void;
      H.listBotPeers.mockReturnValueOnce(new Promise((resolve) => { releaseList = resolve; }))
        .mockReturnValue(new Promise(() => {}));
      await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
      expect(H.getBotPeer).toHaveBeenCalledTimes(1);
      expect(peerRowReadPending(KEY, PID(2))).toBe(true);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(15_000);
        releaseList([held]);
        releasePoll([held]);
        await poll;
      });
      expect.soft(H.getBotPeer).toHaveBeenCalledTimes(1);
      await userEvent.click(within(await rowOf('Sales')).getByRole('button', { name: 'Row actions' }));
      for (const action of ['peers.act.pause', 'peers.act.remove'] as const) {
        expect.soft(screen.getByRole('menuitem', { name: new RegExp(`^${strings[action]}`) })).not.toHaveAttribute('aria-disabled', 'true');
      }
      await userEvent.keyboard('{Escape}');

      H.listBotPeers.mockResolvedValue([held]);
      await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
      expect(H.getBotPeer).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('Resume recovery drops a hidden waiting notice when a check finds an inaccessible pause', async () => {
    const active = { ...view(2, 'active', ['pause', 'remove']), hosts: 'applied' as const };
    const held = { ...active, pair: { ...active.pair, peer_key: { ...active.pair.peer_key!, published: 'disabled' as const } } };
    const paused = view(2, 'paused', ['remove'], { state: 'paused', paused: 'computer_archived' });
    H.listBotPeers.mockResolvedValue([held]);
    H.resumeBotPeer.mockResolvedValueOnce({
      outcome: 'half_finished', pair: held.pair, step: 'wait_hosts', error: err('REQUEST_FAILED', undefined, 'key_held'),
      next: ['check', 'resume', 'remove'],
    });
    await mount();
    const region = within(section());
    let id = 0;
    await act(async () => {
      const attempt = await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' });
      id = attempt!.id;
    });
    await userEvent.click(region.getByRole('button', { name: 'Close' }));
    H.getBotPeer.mockResolvedValue(paused);
    H.listBotPeers.mockResolvedValue([paused]);
    await act(async () => { await checkPeerAttempt(id); });
    H.listBotPeers.mockResolvedValue([{ ...paused, actions: ['resume', 'remove'] }]);
    await act(async () => { await refreshPeers(KEY, true); });
    expect(attemptsOf(KEY).some((attempt) => attempt.id === id)).toBe(false);
    expect(within(await rowOf('Sales')).getByRole('button', { name: resumeLabel })).toBeEnabled();
  });

  it('Resume recovery disables the row while Check again is pending', async () => {
    const active = { ...view(2, 'active', ['pause', 'remove']), hosts: 'applied' as const };
    H.listBotPeers.mockResolvedValue([active]);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'half_finished', step: 'activate_contacts', pair: active.pair, error: err('RATE_LIMITED', 429),
      next: ['check', 'resume', 'remove'],
    });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    let resolveCheck!: (view: BotPeerView) => void;
    H.getBotPeer.mockReturnValueOnce(new Promise<BotPeerView>((resolve) => { resolveCheck = resolve; }));
    await userEvent.click(within(section()).getByRole('button', { name: strings['peers.act.check'] }));
    const rowResume = within(await rowOf('Sales')).getByRole('button', { name: resumeLabel });
    expect(rowResume).toHaveAttribute('aria-disabled', 'true');
    expect(rowResume).toHaveAccessibleDescription(strings['peers.act.reading']);
    await userEvent.click(rowResume);
    expect(H.resumeBotPeer).toHaveBeenCalledTimes(1);
    await act(async () => { resolveCheck(active); });
    expect(within(await rowOf('Sales')).getByRole('button', { name: resumeLabel })).not.toHaveAttribute('aria-disabled', 'true');
  });

  it.each(['held key', 'list failed'] as const)('Resume recovery names the blocked state when the %s', async (blocked) => {
    const active = view(2, 'active', ['pause', 'remove']);
    H.listBotPeers.mockResolvedValue([active]);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'half_finished', step: 'activate_contacts', pair: active.pair, error: err('RATE_LIMITED', 429),
      next: ['check', 'resume', 'remove'],
    });
    await mount();
    if (blocked === 'list failed') H.listBotPeers.mockRejectedValue(err('REQUEST_FAILED', 502));
    else H.listBotPeers.mockResolvedValue([{ ...active, pair: { ...active.pair, peer_key: { ...active.pair.peer_key!, published: 'disabled' } } }]);
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    const noticeResume = within(section()).getByRole('button', { name: resumeLabel });
    expect(noticeResume).toHaveAttribute('aria-disabled', 'true');
    expect(noticeResume).toHaveAccessibleDescription(strings[blocked === 'held key' ? 'peers.err.keyHeld' : 'peers.readFailed']);
  });

  it.each([
    ['realm_removed', 'pausedRealm'],
    ['account_banned', 'pausedAccount'],
    ['computer_archived', 'pausedSystem'],
  ] as const)('Resume outcome actions explain an inaccessible %s pause in the notice and row', async (reason, words) => {
    const active = view(2, 'active', ['pause', 'remove']);
    H.listBotPeers.mockResolvedValue([active]);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'half_finished', step: 'activate_contacts', pair: active.pair, error: err('RATE_LIMITED', 429), next: ['check', 'resume', 'remove'],
    });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    H.listBotPeers.mockResolvedValue([view(2, 'paused', ['remove'], { state: 'paused', paused: reason })]);
    await act(async () => { await refreshPeers(KEY, true); });
    expect(within(section()).getByRole('button', { name: resumeLabel })).toHaveAccessibleDescription(strings[`peers.reason.${words}`]);
    expect(await rowOf('Sales')).toHaveTextContent(strings[`peers.reason.${words}`]);
    expect(within(await rowOf('Sales')).queryByRole('button', { name: resumeLabel })).toBeNull();
  });

  it.each(['asker', 'answerer'] as const)('Resume outcome actions explain that the %s Bot is gone', async (gone) => {
    const active = view(2, 'active', ['pause', 'remove']);
    H.listBotPeers.mockResolvedValue([active]);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'half_finished', step: 'activate_contacts', pair: active.pair, error: err('RATE_LIMITED', 429), next: ['check', 'resume', 'remove'],
    });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    H.listBotPeers.mockResolvedValue([view(2, 'bot_gone', ['remove'], { [gone]: { ...active[gone], contact: 'bot_gone' } })]);
    await act(async () => { await refreshPeers(KEY, true); });
    expect(within(section()).getByRole('button', { name: resumeLabel })).toHaveAccessibleDescription(
      gone === 'asker' ? strings['peers.reason.thisGone'] : t('peers.reason.otherGone', { name: 'Sales' }),
    );
  });

  it.each([
    ['missing', 'peers.err.contactMissing'],
    ['stale_key', 'peers.err.keyChanged'],
    ['pending', 'peers.end.next.finish'],
  ] as const)('Resume outcome actions direct a %s permission to Finish setup', async (contact, words) => {
    const active = view(2, 'active', ['pause', 'remove']);
    H.listBotPeers.mockResolvedValue([active]);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'half_finished', step: 'activate_contacts', pair: active.pair, error: err('RATE_LIMITED', 429), next: ['check', 'resume', 'remove'],
    });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    H.listBotPeers.mockResolvedValue([view(2, 'half_finished', ['finish', 'remove'], {
      state: contact === 'pending' ? 'pending' : 'active', answerer: { ...active.answerer, contact },
    })]);
    await act(async () => { await refreshPeers(KEY, true); });
    expect(within(section()).getByRole('button', { name: resumeLabel })).toHaveAccessibleDescription(strings[words]);
    expect(within(await rowOf('Sales')).getByRole('button', { name: strings['peers.act.finish'] })).toBeEnabled();
  });

  it('Resume outcome actions switch from Finish setup to row Resume when the pair pauses', async () => {
    const missing = view(2, 'half_finished', ['finish', 'remove'], { asker: { ...ME_ASKS, contact: 'missing' } });
    H.listBotPeers.mockImplementation(async () => [missing]);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'half_finished', step: 'activate_contacts', pair: missing.pair, error: err('CONTACT_NOT_FOUND', 404), next: ['finish'],
    });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    H.listBotPeers.mockResolvedValue([view(2, 'paused', ['resume', 'remove'], { state: 'paused', paused: 'owner' })]);
    await act(async () => { await refreshPeers(KEY, true); });
    expect(within(section()).getByRole('button', { name: strings['peers.act.finish'] })).toHaveAccessibleDescription(
      `${strings['peers.reason.pausedOwner']} ${strings['peers.end.next.resume']}`,
    );
    expect(within(await rowOf('Sales')).getByRole('button', { name: resumeLabel })).toBeEnabled();
  });

  it.each([
    ['unreachable', 'peers.err.unreachable'],
    ['agent_update_needed', 'peers.err.agentUpdate'],
  ] as const)('Resume outcome actions explain %s and offer Check again before Finish setup', async (contact, words) => {
    const missing = view(2, 'half_finished', ['finish', 'remove'], { asker: { ...ME_ASKS, contact: 'missing' } });
    H.listBotPeers.mockImplementation(async () => [missing]);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'half_finished', step: 'activate_contacts', pair: missing.pair, error: err('CONTACT_NOT_FOUND', 404), next: ['finish'],
    });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    H.listBotPeers.mockResolvedValue([view(2, 'unknown', ['pause', 'remove'], { answerer: { ...missing.answerer, contact } })]);
    await act(async () => { await refreshPeers(KEY, true); });
    const region = within(section());
    const finish = region.getByRole('button', { name: strings['peers.act.finish'] });
    expect(finish).toHaveAccessibleDescription(strings[words]);
    expect(finish).toHaveAttribute('aria-disabled', 'true');

    H.getBotPeer.mockResolvedValue({ ...missing, hosts: 'applied' });
    H.listBotPeers.mockImplementation(async () => [missing]);
    await userEvent.click(region.getByRole('button', { name: strings['peers.act.check'] }));
    expect(H.getBotPeer).toHaveBeenCalledWith(expect.anything(), PID(2));
    expect(region.getByRole('button', { name: strings['peers.act.finish'], description: outwardNotice('Sales') })).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('Resume outcome actions hide Finish recovery when the list shows an active view', async () => {
    const active = view(2, 'active', ['pause', 'remove'], { asker: { ...ME_ASKS, contact: 'not_read' } });
    H.listBotPeers.mockResolvedValue([active]);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'half_finished', step: 'activate_contacts', pair: active.pair, error: err('KEY_CHANGED', 409), next: ['finish'],
    });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    expect(within(section()).queryByRole('button', { name: strings['peers.act.finish'] })).toBeNull();
    expect(await rowOf('Sales')).toHaveTextContent(strings['peers.state.active']);
  });

  it('keeps a new Finish notice while the previous list still shows active contacts', async () => {
    const active = { ...view(2, 'active', ['pause', 'remove']), hosts: 'applied' as const };
    const missing = { ...view(2, 'half_finished', ['finish', 'remove'], { asker: { ...ME_ASKS, contact: 'missing' } }), hosts: 'applied' as const };
    H.listBotPeers.mockResolvedValue([active]);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'half_finished', step: 'activate_contacts', pair: active.pair, error: err('RATE_LIMITED', 429), next: ['check', 'resume', 'remove'],
    });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });

    let releaseList!: (rows: BotPeerView[]) => void;
    H.listBotPeers.mockReturnValueOnce(new Promise((resolve) => { releaseList = resolve; }));
    H.getBotPeer.mockResolvedValue(missing);
    const region = within(section());
    await userEvent.click(region.getByRole('button', { name: strings['peers.act.check'] }));
    expect(region.getByText(strings['peers.err.contactMissing'], { exact: false })).toBeInTheDocument();
    const finish = region.getByRole('button', { name: strings['peers.act.finish'] });
    expect(finish).toHaveAccessibleDescription(strings['peers.act.reading']);
    expect(finish).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(finish);
    expect(H.finishBotPeer).not.toHaveBeenCalled();

    await act(async () => { releaseList([missing]); });
    expect(region.getByRole('button', { name: strings['peers.act.finish'], description: outwardNotice('Sales') })).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps the busy Check again and Close when a poll finds that Finish is done', async () => {
    const missing = view(2, 'half_finished', ['finish', 'remove'], { asker: { ...ME_ASKS, contact: 'missing' } });
    const active = { ...view(2, 'active', ['pause', 'remove']), hosts: 'applied' as const };
    H.listBotPeers.mockResolvedValue([view(2, 'unknown', ['pause', 'remove'], { answerer: { ...missing.answerer, contact: 'unreachable' } })]);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'half_finished', step: 'activate_contacts', pair: missing.pair, error: err('CONTACT_NOT_FOUND', 404), next: ['finish'],
    });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });

    let releaseCheck!: (result: BotPeerView) => void;
    H.getBotPeer.mockReturnValueOnce(new Promise((resolve) => { releaseCheck = resolve; }));
    const region = within(section());
    await userEvent.click(region.getByRole('button', { name: strings['peers.act.check'] }));
    H.listBotPeers.mockResolvedValue([active]);
    await act(async () => { await refreshPeers(KEY); });

    expect(region.getByText(strings['peers.err.contactMissing'], { exact: false })).toBeInTheDocument();
    expect(region.queryByRole('button', { name: strings['peers.act.finish'] })).toBeNull();
    expect(region.getByRole('button', { name: strings['peers.act.check'] })).toHaveAttribute('data-pending');
    expect(region.getByRole('button', { name: 'Close' })).toBeInTheDocument();
    await act(async () => { releaseCheck(active); });
    expect(region.getByRole('button', { name: strings['peers.act.check'] })).not.toHaveAttribute('data-pending');
  });

  it('Resume outcome actions retire Finish setup when a fresh list confirms repair elsewhere', async () => {
    const missing = view(2, 'half_finished', ['finish', 'remove'], { asker: { ...ME_ASKS, contact: 'missing' } });
    H.listBotPeers.mockImplementation(async () => [missing]);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'half_finished', step: 'activate_contacts', pair: missing.pair, error: err('CONTACT_NOT_FOUND', 404), next: ['finish'],
    });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    expect(within(await rowOf('Sales')).getByRole('button', { name: strings['peers.act.finish'] })).toBeEnabled();
    const repaired = view(2, 'active', ['pause', 'remove']);
    repaired.pair.peer_key = { ...repaired.pair.peer_key!, id: 'b'.repeat(24) };
    H.listBotPeers.mockResolvedValue([repaired]);
    await act(async () => { await refreshPeers(KEY, true); });
    expect(within(section()).queryByRole('button', { name: strings['peers.act.finish'] })).toBeNull();
    expect(attemptsOf(KEY)).toEqual([]);
    expect(H.finishBotPeer).not.toHaveBeenCalled();
  });

  it.each(['changes', 'repeats'] as const)('Resume outcome actions fence an older list when Check again %s the messaging-off result', async (result) => {
    const active = { ...view(2, 'active', ['pause', 'remove']), hosts: 'applied' as const };
    const off = { ...view(2, 'messaging_off', ['pause', 'remove'], { answerer: { ...active.answerer, contact: 'messaging_off' } }), hosts: 'applied' as const };
    H.listBotPeers.mockResolvedValue([active]);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'half_finished', step: 'activate_contacts', pair: active.pair, error: err('RATE_LIMITED', 429), next: ['check', 'resume', 'remove'],
    });
    H.getBotPeer.mockResolvedValue(result === 'repeats' ? off : active);
    await mount();
    await act(async () => {
      const attempt = await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' });
      if (result === 'repeats') H.listBotPeers.mockResolvedValue([off]);
      await checkPeerAttempt(attempt!.id);
    });
    let old!: (views: BotPeerView[]) => void;
    let fresh!: (views: BotPeerView[]) => void;
    H.listBotPeers.mockReturnValueOnce(new Promise((resolve) => { old = resolve; }))
      .mockReturnValueOnce(new Promise((resolve) => { fresh = resolve; }));
    H.getBotPeer.mockResolvedValue(off);
    await act(async () => {
      const stale = refreshPeers(KEY, true);
      await checkPeerAttempt(attemptsOf(KEY)[0]!.id);
      old([active]);
      await stale;
    });
    const notice = () => within(section()).getAllByRole('button', { name: resumeLabel }).find((button) => !button.closest('tr'));
    expect(notice()).toHaveAccessibleDescription(strings['peers.act.reading']);
    const rowResume = within(await rowOf('Sales')).queryByRole('button', { name: resumeLabel });
    if (result === 'repeats') expect(rowResume).toBeNull();
    else expect(rowResume).toHaveAttribute('aria-disabled', 'true');
    await act(async () => { fresh([off]); });
    expect(notice()).toHaveAccessibleDescription(strings['peers.err.messagingOff']);
    expect(within(await rowOf('Sales')).queryByRole('button', { name: resumeLabel })).toBeNull();
  });

  it.each([
    ['resumable pause', 'paused', ['resume', 'remove'], ['check', 'resume', 'remove'], 'resume'],
    ['inaccessible pause', 'paused', ['remove'], ['remove'], null],
    ['messaging off', 'messaging_off', ['pause', 'remove'], ['check', 'resume', 'remove'], null],
    ['Bot gone', 'bot_gone', ['remove'], ['remove'], null],
    ['pending pair', 'half_finished', ['finish', 'remove'], ['finish'], 'finish'],
    ['verified contacts', 'active', ['pause', 'remove'], ['check', 'resume', 'remove'], 'resume'],
    ['missing contact', 'half_finished', ['finish', 'pause', 'remove'], ['finish'], 'finish'],
    ['changed contact key', 'half_finished', ['finish', 'pause', 'remove'], ['finish'], 'finish'],
    ['unread contacts', 'unknown', ['pause', 'remove'], ['check', 'resume', 'remove'], null],
    ['removed pair', 'removed', [], [], null],
  ] as const)('Resume outcome actions after Check again finds %s', async (label, status, actions, next, action) => {
    const active = { ...view(2, 'active', ['pause', 'remove']), hosts: 'applied' as const };
    const contact = label === 'missing contact' ? 'missing' : label === 'changed contact key' ? 'stale_key'
      : status === 'messaging_off' || status === 'bot_gone' ? status : 'active';
    const found = { ...view(2, status, [...actions], {
      state: status === 'paused' || status === 'removed' ? status : label === 'pending pair' ? 'pending' : 'active',
      paused: label === 'inaccessible pause' ? 'computer_archived' : null,
      answerer: { ...active.answerer, contact },
    }), hosts: 'applied' as const };
    H.listBotPeers.mockResolvedValue([active]);
    H.resumeBotPeer.mockResolvedValue(unresolvedResume(2));
    H.getBotPeer.mockResolvedValue(found);
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    H.listBotPeers.mockResolvedValue([found]);
    const region = within(section());
    await userEvent.click(region.getByRole('button', { name: strings['peers.act.check'] }));
    expect(attemptsOf(KEY)[0]?.next).toEqual(next);
    expect(Boolean(region.queryByRole('button', { name: strings['peers.act.check'] }))).toBe(next.some((item: string) => item === 'check'));
    if (action) {
      const label = strings[`peers.act.${action}`];
      expect(region.getByRole('button', { name: label, description: outwardNotice('Sales') })).not.toHaveAttribute('aria-disabled', 'true');
      expect(within(await rowOf('Sales')).getByRole('button', { name: label })).toBeInTheDocument();
    } else if (status !== 'removed') {
      expect(within(await rowOf('Sales')).queryByRole('button', { name: resumeLabel })).toBeNull();
    }
    if (status === 'messaging_off') {
      expect(region.getByRole('button', { name: resumeLabel })).toHaveAccessibleDescription(strings['peers.err.messagingOff']);
      expect(section()).toHaveTextContent(t('peers.otherOff', { name: 'Sales' }));
      H.listBotPeers.mockResolvedValue([active]);
      H.getBotPeer.mockResolvedValue(active);
      await userEvent.click(region.getByRole('button', { name: strings['peers.act.check'] }));
      expect(within(await rowOf('Sales')).getByRole('button', { name: resumeLabel })).toBeEnabled();
    }
  });

  it.each([
    ['nothing else needed', { asker: true, answerer: true }, false, 'peers.end.resumed'],
    ['a Bot with no running conversation', { asker: true, answerer: true }, false, 'peers.end.resumed'],
    ['conversation readiness unreadable', null, false, 'peers.end.resumedNeedsRestart'],
    ['one conversation to restart', { asker: false, answerer: true }, false, 'peers.end.resumedNeedsRestart'],
    ['two conversations to restart', { asker: false, answerer: false }, false, 'peers.end.resumedNeedsRestart'],
    ['answering link off', { asker: true, answerer: true }, true, 'peers.end.linkOffDone'],
    ['link off and a conversation to restart', { asker: true, answerer: false }, true, 'peers.end.linkOffDone'],
  ] as const)('Resume outcome actions after success with %s', async (_label, sessions, answererLinkOff, words) => {
    const active = view(2, 'active', ['pause', 'remove']);
    active.pair.answerer = { ...active.pair.answerer, visitors_enabled: true };
    H.listBotPeers.mockResolvedValue([active]);
    H.resumeBotPeer.mockResolvedValue({ ...active, outcome: 'done', sessions: sessions ?? undefined, answererLinkOff });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    const region = within(section());
    expect(section()).toHaveTextContent(t(words, { asker: 'Chief', answerer: 'Sales' }));
    if (answererLinkOff) expect(section()).toHaveTextContent(t('peers.end.answererLinkOff', { answerer: 'Sales' }));
    if (sessions?.asker === false || sessions?.answerer === false) {
      expect(section()).toHaveTextContent(sessions.asker === sessions.answerer ? strings['peers.end.linkOffRestartBoth']
        : t('peers.end.linkOffRestart', { name: sessions.asker ? 'Sales' : 'Chief' }));
    }
    expect(region.queryByRole('button', { name: resumeLabel })).toBeNull();
    expect(region.queryByRole('button', { name: strings['peers.act.check'] })).toBeNull();
  });

  it.each([
    ['NOT_ALLOWED', 'agent', 'peers.err.agentRefused'],
    ['SIGN_IN_AGAIN', undefined, 'peers.err.signIn'],
    ['AGENT_UPDATE_NEEDED', undefined, 'peers.err.agentUpdate'],
    ['UNSAFE_CLIENT', undefined, 'peers.err.unsafe'],
    ['PEER_CONFLICT', 'full', 'peers.err.conflictFull'],
    ['PEER_CONFLICT', 'pair_mismatch', 'peers.err.conflictMismatch'],
    ['PEER_CONFLICT', 'other_pair', 'peers.err.conflictOther'],
  ] as const)('Resume outcome actions after a refusal of %s %s', async (code, reason, words) => {
    const active = view(2, 'active', ['pause', 'remove']);
    H.listBotPeers.mockResolvedValue([active]);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'half_finished', step: 'activate_contacts', pair: active.pair, error: err(code, 409, reason),
      next: code === 'PEER_CONFLICT' || code === 'NOT_ALLOWED' ? ['remove'] : [],
    });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    const region = within(section());
    expect(section()).toHaveTextContent(strings[words]);
    expect(region.queryByRole('button', { name: resumeLabel })).toBeNull();
    expect(region.queryByRole('button', { name: strings['peers.act.check'] })).toBeNull();
    await press(await rowOf('Sales'), strings['peers.act.remove']);
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
  });

  it.each(['code_missing', 'code_rejected'] as const)('Resume outcome actions retry with a fresh code for %s', async (reason) => {
    const paused = view(2, 'paused', ['resume', 'remove'], { state: 'paused' });
    H.listBotPeers.mockResolvedValue([paused]);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'stopped', effect: 'none', step: 'activate_pair', pair: paused.pair, error: err('VERIFICATION_REQUIRED', 401, reason),
      next: ['resume'],
    });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    expect(section()).toHaveTextContent(strings[reason === 'code_missing' ? 'peers.err.verifyMissingResume' : 'peers.err.verifyRejectedResume']);
    expect(noticeButton('Sales')).toBeEnabled();
    expect(within(await rowOf('Sales')).getByRole('button', { name: resumeLabel })).toBeEnabled();
    expect(within(section()).queryByRole('button', { name: strings['peers.act.check'] })).toBeNull();
  });

  it.each([
    ['RATE_LIMITED', undefined, 'peers.err.rateLimited'],
    ['BOT_BUSY', undefined, 'peers.err.botBusy'],
    ['BOT_URL_UNUSABLE', 'bot_url_off', 'peers.err.answererLinkOff'],
    ['COMPUTER_UNUSABLE', 'server_on_hold', 'peers.err.serverOnHold'],
    ['EMAIL_NOT_VERIFIED', undefined, 'peers.err.emailNotVerified'],
    ['ACCOUNT_RESTRICTED', undefined, 'peers.err.accountRestricted'],
    ['BOT_URL_UNUSABLE', 'asker', 'peers.err.askerLinkUnusable'],
    ['COMPUTER_UNUSABLE', undefined, 'peers.err.computerUnusable'],
    ['RATE_LIMITED', 'two_factor', 'peers.err.twoFactorLimited'],
    ['AGENT_UNREACHABLE', 'restriction_unknown', 'peers.err.restrictionUnknown'],
    ['BOT_FROZEN', undefined, 'peers.err.botFrozen'],
    ['PAIR_THROTTLED', undefined, 'peers.err.pairThrottled'],
    ['LINK_LIMIT', 'hourly', 'peers.err.linkHourly'],
    ['MESSAGING_UNAVAILABLE', 'owner_unknown', 'peers.err.unavailableOwnerUnknown'],
    ['MESSAGING_UNAVAILABLE', 'computer_mismatch', 'peers.err.unavailableComputerMismatch'],
    ['SIGN_IN_AGAIN', undefined, 'peers.err.renewalUnanswered'],
  ] as const)('Resume outcome actions keep a path through %s %s', async (code, reason, words) => {
    const paused = view(2, 'paused', ['resume', 'remove'], { state: 'paused' });
    H.listBotPeers.mockResolvedValue([paused]);
    const failure = code === 'SIGN_IN_AGAIN'
      ? Object.assign(err(code, 401), { httpAuth: { renewalUnanswered: true } })
      : err(code, 409, reason);
    H.resumeBotPeer.mockResolvedValue({
      outcome: 'stopped', effect: 'none', step: 'activate_pair', pair: paused.pair, error: failure,
      next: ['check', 'resume', 'remove'],
    });
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    const region = within(section());
    expect(region.getByRole('button', { name: strings['peers.act.check'] })).toBeInTheDocument();
    expect(noticeButton('Sales')).toBeEnabled();
    expect(within(await rowOf('Sales')).getByRole('button', { name: resumeLabel })).toBeEnabled();
    expect(section()).toHaveTextContent(strings[words]);
  });

  it.each(['paused', 'bot_gone'] as const)('Resume recovery checks %s ahead of messaging off', async (status) => {
    const active = view(2, 'active', ['pause', 'remove']);
    const found = view(2, status, status === 'paused' ? ['resume', 'remove'] : ['remove'], {
      state: status === 'paused' ? 'paused' : 'active',
      asker: { ...active.asker, contact: 'messaging_off' },
      answerer: { ...active.answerer, contact: status === 'bot_gone' ? 'bot_gone' : 'messaging_off' },
    });
    H.resumeBotPeer.mockResolvedValue(unresolvedResume(2));
    H.getBotPeer.mockResolvedValue(found);
    const attempt = startPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2) })!;
    await attempt.done;
    await checkPeerAttempt(attempt.id);
    expect(attemptsOf(KEY)[0]).toMatchObject(status === 'paused'
      ? { end: 'half', failure: { code: 'PAIR_STATE', reason: 'paused' }, next: ['check', 'resume', 'remove'] }
      : { end: 'half', side: 'answerer', failure: { code: 'BOT_NOT_FOUND' }, next: ['remove'] });
  });

  it('holds the Resume notice action until the same pending read as the row finishes', async () => {
    const active = { ...view(2, 'active', ['pause', 'remove']), hosts: 'applied' as const };
    H.listBotPeers.mockResolvedValue([active]);
    H.getBotPeer.mockResolvedValue(active);
    H.resumeBotPeer.mockResolvedValueOnce(unresolvedResume(2)).mockResolvedValue({ ...active, outcome: 'done' });
    await mount();
    await rowOf('Sales');
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    let resolveRead!: (v: BotPeerView[]) => void;
    H.listBotPeers.mockReturnValue(new Promise<BotPeerView[]>((resolve) => { resolveRead = resolve; }));
    const region = within(section());
    await userEvent.click(region.getByRole('button', { name: strings['peers.act.check'] }));
    const retry = region.getAllByRole('button', { name: resumeLabel })[0]!;
    expect(retry).toHaveAccessibleDescription(strings['peers.act.reading']);
    await userEvent.click(retry);
    expect(H.resumeBotPeer).toHaveBeenCalledTimes(1);
    await act(async () => { resolveRead([active]); });
    await userEvent.click(noticeButton('Sales'));
    expect(H.resumeBotPeer).toHaveBeenCalledTimes(2);
  });

  it.each(['bot_gone', 'messaging_off', 'unknown'] as const)('checks an unanswered Resume when the other Bot is %s', async (status) => {
    const active = view(2, 'active', ['pause', 'remove']);
    const found = { ...view(2, status, ['remove'], {
      answerer: { ...active.answerer, contact: status === 'unknown' ? 'unreachable' : status },
    }), hosts: 'applied' as const };
    H.listBotPeers.mockResolvedValue([active]);
    H.getBotPeer.mockResolvedValue(found);
    H.resumeBotPeer.mockResolvedValue(unresolvedResume(2));
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    H.listBotPeers.mockResolvedValue([found]);
    const region = within(section());
    await userEvent.click(region.getByRole('button', { name: strings['peers.act.check'] }));
    if (status === 'unknown') {
      expect(attemptsOf(KEY)[0]?.end).toBe('unknown');
      expect(peerLocked(PID(2))).toBe(true);
    } else {
      const reason = t(status === 'bot_gone' ? 'peers.reason.otherGone' : 'peers.otherOff', { name: 'Sales' });
      expect(region.getAllByText(reason, { exact: false }).some((el) => el.textContent?.includes('Not finished yet'))).toBe(true);
      expect(peerLocked(PID(2))).toBe(false);
      await press(await rowOf('Sales'), strings['peers.act.remove']);
      expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    }
  });

  it.each(['activate_pair', 'activate_contacts'] as const)('a paused read after Resume at %s uses the confirmed progress', async (step) => {
    const paused = view(2, 'paused', ['resume', 'remove'], { state: 'paused' });
    H.getBotPeer.mockResolvedValue(paused);
    H.resumeBotPeer.mockResolvedValue(unresolvedResume(2, step));
    await mount();
    await act(async () => { await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2), askerName: 'Chief', answererName: 'Sales' }); });
    const region = within(section());
    await userEvent.click(region.getByRole('button', { name: strings['peers.act.check'] }));
    const words = step === 'activate_pair' ? strings['peers.end.nothingChanged'] : strings['peers.err.paused'];
    expect(region.getByText(words, { exact: false })).toBeInTheDocument();
  });

  it.each([
    ['finish', 'bot_gone', 'half', 'BOT_NOT_FOUND', ['remove']],
    ['allow', 'messaging_off', 'half', 'MESSAGING_OFF', ['finish', 'remove']],
    ['finish', 'removed', 'failed', 'PAIR_NOT_FOUND', []],
    ['allow', 'removed', 'stopped', null, []],
    ['finish', 'unknown', 'unknown', 'REQUEST_FAILED', []],
  ] as const)('checks %s after reading a pair that is %s', async (kind, status, end, code, next) => {
    const found = view(3, status, status === 'removed' ? [] : ['remove'], {
      state: status === 'removed' ? 'removed' : 'active',
      answerer: side('answerer', C2, 'sales', U.sales, 'Sales', status === 'removed' ? 'active' : status === 'unknown' ? 'unreachable' : status),
    });
    const initial = pending();
    H.listBotPeers.mockResolvedValue([initial]);
    H.finishBotPeer.mockResolvedValue({ outcome: 'stopped', step: 'reissue_key', error: err('REQUEST_FAILED', 502), effect: 'unknown', next: [] });
    H.allowBotPeer.mockResolvedValue({ outcome: 'half_finished', step: 'wait_hosts', pair: initial.pair, error: err('REQUEST_FAILED', 503), next: ['wait', 'finish', 'remove'] });
    await mount();
    await act(async () => {
      await runPeerAttempt({
        kind, origin: KEY, pairId: PID(3),
        asker: { key: KEY, computerId: C1, realm: 'r1', botId: 'chief', uid: U.chief, fingerprint: FP_SELF },
        answerer: { key: SALES_KEY, computerId: C2, realm: 'r1', botId: 'sales', uid: U.sales, fingerprint: FP_OTHER },
      });
    });
    H.getBotPeer.mockResolvedValue(found);
    H.listBotPeers.mockResolvedValue([found]);
    await userEvent.click(within(section()).getByRole('button', { name: strings['peers.act.check'] }));
    const attempt = attemptsOf(KEY)[0];
    expect(attempt).toMatchObject({ end, next });
    expect(attempt?.failure?.code ?? null).toBe(code);
    expect(peerLocked(kind === 'allow' ? allowLock(KEY, SALES_KEY) : PID(3))).toBe(end === 'unknown');
    if (end === 'half') {
      expect(attempt?.side).toBe('answerer');
      expect(within(section()).queryByRole('button', { name: strings['peers.act.check'] })).toBeNull();
      const row = await rowOf('Sales');
      if (status === 'messaging_off') expect(within(row).getByRole('button', { name: strings['peers.act.finish'] })).toBeEnabled();
      await press(row, strings['peers.act.remove']);
      expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    }
  });

  it('a check advancing past the host wait clears the old error details', async () => {
    const pair = pending();
    H.listBotPeers.mockResolvedValue([pair]);
    H.finishBotPeer.mockResolvedValue({ outcome: 'half_finished', step: 'wait_hosts', pair: pair.pair, error: err('REQUEST_FAILED', 503), next: ['wait', 'finish', 'remove'] });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.finish']);
    const advanced = { ...pair, pair: { ...pair.pair, state: 'active' as const }, hosts: 'applied' as const, asker: { ...pair.asker, contact: 'pending' as const }, answerer: { ...pair.answerer, contact: 'pending' as const } };
    H.getBotPeer.mockResolvedValue(advanced);
    H.listBotPeers.mockResolvedValue([advanced]);
    const region = within(section());
    await userEvent.click(region.getByRole('button', { name: strings['peers.act.check'] }));
    expect(attemptsOf(KEY)[0]).toMatchObject({ end: 'half', step: 'activate_contacts', failure: null, side: null, hosts: 'applied' });
    expect(region.queryByRole('button', { name: 'Details' })).toBeNull();
  });

  it.each(['check', 'list'] as const)('a completed pair seen by the %s clears the previous host wait from its row', async (source) => {
    const missing = { ...pending(), hosts: 'applied' as const };
    const active = { ...view(3, 'active', ['pause', 'remove']), hosts: 'applied' as const };
    H.listBotPeers.mockImplementation(async () => [missing]);
    H.finishBotPeer.mockResolvedValue({ outcome: 'half_finished', step: 'wait_hosts', pair: missing.pair, error: err('REQUEST_FAILED', 503), next: ['wait', 'finish', 'remove'] });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.finish']);
    await waitFor(async () => expect(await rowOf('Sales')).toHaveTextContent(strings['peers.state.waiting_hosts']));
    if (source === 'check') {
      H.getBotPeer.mockResolvedValue({ ...active, pair: { ...active.pair, answerer: { visitors_enabled: true } } });
      await userEvent.click(within(section()).getByRole('button', { name: strings['peers.act.check'] }));
      expect(attemptsOf(KEY)[0]?.end).toBe('done');
      await userEvent.click(within(section()).getByRole('button', { name: 'Close' }));
    } else {
      H.listBotPeers.mockResolvedValue([active]);
      await act(async () => { await refreshPeers(KEY, true); });
    }
    H.listBotPeers.mockImplementation(async () => [missing]);
    await act(async () => { await refreshPeers(KEY, true); });
    expect(await rowOf('Sales')).toHaveTextContent(strings['peers.state.half_finished']);
    expect(await rowOf('Sales')).not.toHaveTextContent(strings['peers.state.waiting_hosts']);
  });

  it.each(['pending', 'failed'] as const)('Check again keeps waiting for %s propagation with a published key and pending contacts', async (hosts) => {
    H.listBotPeers.mockResolvedValue([pending()]);
    H.finishBotPeer.mockResolvedValue({ outcome: 'half_finished', step: 'wait_hosts', pair: { id: PID(3) }, next: ['wait', 'finish', 'remove'] });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.finish']);
    const pendingContacts = view(3, 'half_finished', ['finish', 'remove'], {
      asker: { ...ME_ASKS, contact: 'pending' }, answerer: side('answerer', C2, 'sales', U.sales, 'Sales', 'pending'),
    });
    H.getBotPeer.mockResolvedValue({ ...pendingContacts, hosts });
    await userEvent.click(await within(section()).findByRole('button', { name: strings['peers.act.check'] }));
    expect(attemptsOf(KEY)[0]).toMatchObject({ end: 'waiting', step: 'wait_hosts' });
    H.getBotPeer.mockResolvedValue({ ...pendingContacts, hosts: 'applied' });
    await userEvent.click(within(section()).getByRole('button', { name: strings['peers.act.check'] }));
    expect(attemptsOf(KEY)[0]).toMatchObject({ end: 'half', step: 'activate_contacts' });
  });

  it.each(['pending', 'failed'] as const)('Check again stops the host wait for %s propagation when one Bot has messaging off', async (hosts) => {
    const pair = pending();
    H.listBotPeers.mockResolvedValue([pair]);
    H.finishBotPeer.mockResolvedValue({ outcome: 'half_finished', step: 'wait_hosts', pair: pair.pair, next: ['wait', 'finish', 'remove'] });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.finish']);
    const found = {
      ...view(3, 'half_finished', ['finish', 'remove'], {
        asker: { ...ME_ASKS, contact: 'pending' },
        answerer: side('answerer', C2, 'sales', U.sales, 'Sales', 'messaging_off'),
      }),
      hosts,
    };
    H.getBotPeer.mockResolvedValue(found);
    H.listBotPeers.mockResolvedValue([found]);
    const region = within(section());
    await userEvent.click(await region.findByRole('button', { name: strings['peers.act.check'] }));
    expect(attemptsOf(KEY)[0]).toMatchObject({ end: 'half', side: 'answerer', failure: { code: 'MESSAGING_OFF' }, next: ['finish', 'remove'] });
    expect(peerLocked(PID(3))).toBe(false);
    expect(region.queryByRole('button', { name: strings['peers.act.check'] })).toBeNull();
    const row = await rowOf('Sales');
    expect(row).not.toHaveTextContent(strings['peers.state.waiting_hosts']);
    expect(within(row).getByRole('button', { name: strings['peers.act.finish'] })).toBeEnabled();
    await press(row, strings['peers.act.remove']);
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
  });

  it('a dismissed host wait leaves the row to show the newly read contact step', async () => {
    const pair = view(3, 'half_finished', ['finish', 'remove'], {
      asker: { ...ME_ASKS, contact: 'pending' }, answerer: side('answerer', C2, 'sales', U.sales, 'Sales', 'pending'),
    });
    H.listBotPeers.mockImplementation(async () => [pair]);
    H.allowBotPeer.mockResolvedValue({ outcome: 'half_finished', step: 'wait_hosts', pair: pair.pair, error: err('REQUEST_FAILED', 503), next: ['wait', 'finish', 'remove'] });
    await mount();
    await act(async () => {
      await runPeerAttempt({
        kind: 'allow', origin: KEY,
        asker: { key: KEY, computerId: C1, realm: 'r1', botId: 'chief', uid: U.chief, fingerprint: FP_SELF },
        answerer: { key: SALES_KEY, computerId: C2, realm: 'r1', botId: 'sales', uid: U.sales, fingerprint: FP_OTHER },
      });
    });
    expect(await rowOf('Sales')).toHaveTextContent(strings['peers.state.waiting_hosts']);
    await userEvent.click(within(section()).getByRole('button', { name: 'Close' }));
    await act(async () => { await refreshPeers(KEY, true); });
    expect(await rowOf('Sales')).toHaveTextContent(t('peers.stoppedAt', { step: strings['peers.step.activate_contacts'] }));
  });

  it('a held key found by Check again clears the waiting step from the row', async () => {
    H.listBotPeers.mockResolvedValue([pending()]);
    H.finishBotPeer.mockResolvedValue({ outcome: 'half_finished', step: 'wait_hosts', pair: { id: PID(3) }, error: err('REQUEST_FAILED', 0), next: ['wait', 'finish', 'remove'] });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.finish']);
    const check = await within(section()).findByRole('button', { name: strings['peers.act.check'] });
    const held = view(3, 'half_finished', ['finish', 'remove'], {
      asker: { ...ME_ASKS, contact: 'pending' }, answerer: side('answerer', C2, 'sales', U.sales, 'Sales', 'pending'),
    });
    held.hosts = 'applied';
    held.pair.peer_key = { ...held.pair.peer_key!, published: 'disabled' };
    H.getBotPeer.mockResolvedValue(held);
    H.listBotPeers.mockResolvedValue([held]);
    await userEvent.click(check);
    expect(await within(section()).findByText(strings['peers.err.keyHeld'], { exact: false })).toBeInTheDocument();
    expect(await rowOf('Sales')).toHaveTextContent(t('peers.stoppedAt', { step: strings['peers.step.activate_contacts'] }));
    expect(await rowOf('Sales')).not.toHaveTextContent(strings['peers.state.waiting_hosts']);
  });

  it('a pairing that found the pair paused meanwhile says so and points to Resume, never "almost ready" or Finish', async () => {
    H.listBotPeers.mockResolvedValue([pending()]);
    H.finishBotPeer.mockResolvedValue({ outcome: 'half_finished', step: 'wait_hosts', stepNumber: 7, error: err('PAIR_STATE', 409, 'paused'), pair: { id: PID(3) }, next: ['resume', 'remove'] });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.finish']);
    const band = await within(section()).findByText(strings['peers.err.paused'], { exact: false });
    expect(band.textContent).not.toContain(strings['peers.end.next.finish']);
    expect(within(section()).queryByText(strings['peers.end.waitHosts'], { exact: false })).toBeNull();
  });

  it('only the host wait running out of time is "almost ready"', async () => {
    H.listBotPeers.mockResolvedValue([pending()]);
    H.finishBotPeer.mockResolvedValue({ outcome: 'half_finished', step: 'wait_hosts', stepNumber: 7, error: err('RATE_LIMITED', 429), pair: { id: PID(3) }, next: ['finish', 'remove'] });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.finish']);
    expect(await within(section()).findByText(strings['peers.err.rateLimited'], { exact: false })).toBeInTheDocument();
    expect(within(section()).queryByText(strings['peers.end.waitHosts'], { exact: false })).toBeNull();
  });

  it('Check again of a Finish that finds the pair paused settles on the pause, with Resume', async () => {
    H.listBotPeers.mockResolvedValue([pending()]);
    H.finishBotPeer.mockResolvedValue({ outcome: 'half_finished', step: 'activate_contacts', stepNumber: 8, error: Object.assign(err('REQUEST_FAILED', 0), { effectUnknown: true }), pair: { id: PID(3) }, next: ['check', 'finish', 'remove'] });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.finish']);
    await within(section()).findByText(t('peers.maybe.knownAt', { step: strings['peers.step.activate_contacts'] }));
    H.getBotPeer.mockResolvedValue(view(3, 'paused', ['resume', 'remove'], { state: 'paused', paused: 'owner', answerer: side('answerer', C2, 'sales', U.sales, 'Sales') }));
    await userEvent.click(within(section()).getByRole('button', { name: /check again/i }));
    expect(await within(section()).findByText(strings['peers.err.paused'], { exact: false })).toBeInTheDocument();
  });

  it('Check again of a Resume keeps waiting while the key is reaching servers', async () => {
    H.listBotPeers.mockResolvedValue([view(2, 'paused', ['resume', 'remove'], { state: 'paused', paused: 'owner' })]);
    H.resumeBotPeer.mockRejectedValue(Object.assign(err('REQUEST_FAILED', 0), { effectUnknown: true }));
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.resume']);
    await within(section()).findByText(strings['peers.maybe.known'], { exact: false });
    H.getBotPeer.mockResolvedValue({ ...view(2, 'active', ['pause', 'remove']), hosts: 'pending' });
    await userEvent.click(within(section()).getByRole('button', { name: /check again/i }));
    expect(await within(section()).findByText(strings['peers.end.waitHosts'], { exact: false })).toBeInTheDocument();
    expect(within(section()).queryByText(t('peers.end.resumed', PAIR))).toBeNull();
  });

  it('a key Hoody holds off is not "Resumed" either', async () => {
    H.listBotPeers.mockResolvedValue([view(2, 'paused', ['resume', 'remove'], { state: 'paused', paused: 'owner' })]);
    H.resumeBotPeer.mockRejectedValue(Object.assign(err('REQUEST_FAILED', 0), { effectUnknown: true }));
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.resume']);
    await within(section()).findByText(strings['peers.maybe.known'], { exact: false });
    const v = view(2, 'active', ['pause', 'remove']);
    H.getBotPeer.mockResolvedValue({ ...v, hosts: 'applied', pair: { ...v.pair, peer_key: { id: 'k'.repeat(24), prefix: 'hbk_', published: 'disabled' } } });
    await userEvent.click(within(section()).getByRole('button', { name: /check again/i }));
    expect(await within(section()).findByText(strings['peers.err.keyHeld'], { exact: false })).toBeInTheDocument();
    expect(within(section()).queryByText(t('peers.end.resumed', PAIR))).toBeNull();
    expect(section()).not.toHaveTextContent(strings['peers.end.next.finish']);
    expect(within(section()).queryByRole('button', { name: strings['peers.act.finish'] })).toBeNull();
    H.getBotPeer.mockResolvedValue({ ...v, hosts: 'applied' });
    H.listBotPeers.mockResolvedValue([v]);
    await userEvent.click(within(section()).getByRole('button', { name: strings['peers.act.check'] }));
    await userEvent.click(noticeButton('Sales'));
    expect(H.resumeBotPeer).toHaveBeenCalledTimes(2);
  });

  it('Check again of a remove reads the answering link and sees every server has it; the notice can be closed', async () => {
    H.listBotPeers.mockResolvedValue([view(1, 'active', ['pause', 'remove'])]);
    const receipt = { pairId: PID(1), asker: { computerId: C1, realm: 'r1', botId: 'chief', botUid: U.chief } };
    H.removeBotPeer.mockResolvedValue({ pair: { id: PID(1), state: 'removed', answerer: { bot_url_id: LINK1 } }, propagation: { state: 'pending', generation: 7 }, hosts: 'pending', asker: { removed: false }, answerer: { removed: true }, receipt, remaining: receipt });
    H.cleanupBotPeerContacts.mockResolvedValue({ asker: { removed: false }, remaining: receipt });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.remove']);
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['peers.removeGo'] }));
    await within(section()).findByText(t('peers.end.removeApplying', PAIR));
    H.api.mockResolvedValue({ data: { id: LINK1 }, propagation: { state: 'applied', generation: 7 } });
    await userEvent.click(within(section()).getAllByRole('button', { name: strings['peers.act.check'] })[0]!);
    expect(await within(section()).findByText(t('peers.end.removed', PAIR))).toBeInTheDocument();
    expect(H.api.mock.calls.at(-1)?.[1]).toMatchObject({ params: { id: LINK1 } });
    // The asking Bot's copy is still left: Retry cleanup stays offered.
    expect(within(section()).getByText(t('peers.cleanup.left', { name: 'Chief' }))).toBeInTheDocument();
  });

  it('an older generation on the link is not "removed everywhere"', async () => {
    H.listBotPeers.mockResolvedValue([view(1, 'active', ['pause', 'remove'])]);
    const receipt = { pairId: PID(1), asker: { computerId: C1, realm: 'r1', botId: 'chief', botUid: U.chief } };
    H.removeBotPeer.mockResolvedValue({ pair: { id: PID(1), state: 'removed', answerer: { bot_url_id: LINK1 } }, propagation: { state: 'pending', generation: 7 }, hosts: 'pending', asker: { removed: false }, answerer: { removed: true }, receipt, remaining: receipt });
    H.cleanupBotPeerContacts.mockResolvedValue({ asker: { removed: false }, remaining: receipt });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.remove']);
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['peers.removeGo'] }));
    await within(section()).findByText(t('peers.end.removeApplying', PAIR));
    H.api.mockResolvedValue({ data: { id: LINK1 }, propagation: { state: 'applied', generation: 6 } });
    await userEvent.click(within(section()).getAllByRole('button', { name: strings['peers.act.check'] })[0]!);
    await waitFor(() => expect(H.api).toHaveBeenCalled());
    expect(within(section()).getByText(t('peers.end.removeApplying', PAIR))).toBeInTheDocument();
    expect(within(section()).queryByText(t('peers.end.removed', PAIR))).toBeNull();
  });

  it('an unknown remove says its Check again clears the Bots\' copies', async () => {
    H.listBotPeers.mockResolvedValue([view(1, 'active', ['pause', 'remove'])]);
    H.removeBotPeer.mockRejectedValue(Object.assign(err('REQUEST_FAILED', 0), { effectUnknown: true }));
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.remove']);
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['peers.removeGo'] }));
    expect(await within(section()).findByText(strings['peers.maybe.checkRemove'])).toBeInTheDocument();
    expect(within(section()).queryByText(strings['peers.maybe.check'])).toBeNull();
  });

  it('"not available yet" holds for a minute, then the next press asks again', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      H.resumeBotPeer.mockResolvedValue({ outcome: 'stopped', step: 'activate_pair', stepNumber: 6, error: err('FEATURE_OFF', 503), effect: 'none', pair: { id: PID(2) }, next: ['check', 'resume', 'remove'] });
      await runPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID(2) });
      expect(featureOffNow()).toBe(true);
      vi.advanceTimersByTime(FEATURE_OFF_MS - 1);
      expect(featureOffNow()).toBe(true);
      vi.advanceTimersByTime(2);
      expect(featureOffNow()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a restart the agent answered is done; no second Restart now is offered', async () => {
    H.getBotMessaging.mockResolvedValue(msg({ enabled: false, active: false, keys: null }));
    H.setBotMessaging.mockResolvedValue({ state: msg({ active: false }), applies: 'after_reset', conversationRestarted: false, restartNeeded: true });
    H.api.mockResolvedValue({});
    await mount();
    await userEvent.click(await within(section()).findByRole('switch', { name: strings['peers.msg.label'] }));
    // The read right after the reset still says "not yet".
    H.getBotMessaging.mockResolvedValue(msg({ active: false }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['peers.msg.onGo'] }));
    expect(await within(section()).findByText(strings['peers.msg.restarted'].replaceAll('{{name}}', 'Chief'))).toBeInTheDocument();
    expect(within(section()).queryByRole('button', { name: strings['peers.msg.restartNow'] })).toBeNull();
    expect(H.api).toHaveBeenCalledTimes(1);
  });

  it('while an Allow of the same two Bots is under way the row says so, with nothing to finish, until the list is read again', async () => {
    H.listBotPeers.mockResolvedValue([pending()]);
    let finish: (v: unknown) => void = () => undefined;
    H.allowBotPeer.mockImplementation((_t: unknown, _p: unknown, o: { onProgress: (p: unknown) => void }) => {
      o.onProgress({ step: 'install_asker', stepNumber: 5, phase: 'start' });
      return new Promise((r) => (finish = r));
    });
    await mount();
    await rowOf('Sales');
    const me = { key: KEY, computerId: C1, realm: 'r1', botId: 'chief', uid: U.chief, fingerprint: FP_SELF };
    const them = { key: SALES_KEY, computerId: C2, realm: 'r1', botId: 'sales', uid: U.sales, fingerprint: FP_OTHER };
    void runPeerAttempt({ kind: 'allow', origin: KEY, asker: me, answerer: them, askerName: 'Chief', answererName: 'Sales' });
    await waitFor(async () => expect((await rowOf('Sales')).textContent).toContain(strings['peers.state.working']));
    expect((await rowOf('Sales')).textContent).toContain(strings['peers.working'].replace('{{step}}', strings['peers.step.install_asker']));
    const calm = async () => {
      expect((await rowOf('Sales')).textContent).not.toContain(strings['peers.state.half_finished']);
      expect(within(await rowOf('Sales')).queryByRole('button', { name: new RegExp(`^${strings['peers.act.finish']}`) })).toBeNull();
    };
    await calm();
    // It went through, and the list from before is still on screen.
    let list: (v: unknown) => void = () => undefined;
    H.listBotPeers.mockImplementation(() => new Promise((r) => (list = r)));
    await act(async () => finish({ outcome: 'done', pair: { id: PID(3), answerer: { visitors_enabled: true } }, propagation: null, hosts: 'applied' }));
    await calm();
    await act(async () => list([view(3, 'active', ['pause', 'remove'])]));
    await waitFor(async () => expect((await rowOf('Sales')).textContent).toContain(strings['peers.state.active']));
  });

  it.each([
    ['a step fails', async () => ({ outcome: 'half_finished', step: 'install_answerer', stepNumber: 4, side: 'answerer', error: err('AGENT_UNREACHABLE', 503), pair: { id: PID(3) }, next: ['finish', 'remove'] })],
    ['no answer comes', async () => { throw { kind: 'network', status: 0 }; }],
  ] as const)('"Setting up" ends when %s: the row says where it stands, with Finish setup and Remove', async (_name, ends) => {
    H.listBotPeers.mockResolvedValue([pending()]);
    let go: () => void = () => undefined;
    H.allowBotPeer.mockImplementation(async () => { await new Promise<void>((r) => (go = r)); return ends(); });
    await mount();
    await rowOf('Sales');
    const me = { key: KEY, computerId: C1, realm: 'r1', botId: 'chief', uid: U.chief, fingerprint: FP_SELF };
    const them = { key: SALES_KEY, computerId: C2, realm: 'r1', botId: 'sales', uid: U.sales, fingerprint: FP_OTHER };
    void runPeerAttempt({ kind: 'allow', origin: KEY, asker: me, answerer: them, askerName: 'Chief', answererName: 'Sales' });
    await waitFor(async () => expect((await rowOf('Sales')).textContent).toContain(strings['peers.state.working']));
    await act(async () => go());
    await waitFor(async () => expect((await rowOf('Sales')).textContent).not.toContain(strings['peers.state.working']));
    expect((await rowOf('Sales')).textContent).toContain(strings['peers.stoppedAt'].replace('{{step}}', strings['peers.step.install_answerer']));
    // And the section says it in a sentence, with the way on.
    const [a] = attemptsOf(KEY);
    expect(section().textContent).toContain(a?.end === 'unknown' ? strings['peers.maybe.check'] : strings['peers.end.next.finish']);
    if (a?.end !== 'unknown') {
      expect(within(await rowOf('Sales')).getByRole('button', { name: new RegExp(`^${strings['peers.act.finish']}`) })).toBeEnabled();
      await userEvent.click(within(await rowOf('Sales')).getByRole('button', { name: 'Row actions' }));
      expect(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['peers.act.remove']}`) })).not.toHaveAttribute('aria-disabled', 'true');
    }
  });

  it('the switch waits while the messaging read names another Bot than the page', async () => {
    H.getBotMessaging.mockResolvedValue(msg({ botUid: U.twin }));
    await mount();
    expect(await within(section()).findByRole('switch', { name: strings['peers.msg.label'] })).toBeDisabled();
  });

  it('a finished pairing whose asking Bot has no messaging in its running conversation names the restart', async () => {
    H.listBotPeers.mockResolvedValue([pending()]);
    H.finishBotPeer.mockResolvedValue({ outcome: 'done', pair: { id: PID(3), answerer: { visitors_enabled: true } }, propagation: null, hosts: 'applied', sessions: { asker: false, answerer: true } });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.finish']);
    expect(await within(section()).findByText(t('peers.end.doneRestart', { ...PAIR, name: 'Chief' }))).toBeInTheDocument();
    expect(within(section()).queryByText(t('peers.end.done', PAIR))).toBeNull();
  });

  it('an old copy of an earlier pair stops it with Remove the old copy; after it, Finish setup', async () => {
    H.listBotPeers.mockResolvedValue([pending()]);
    const cleanup = { pairId: PID(8), answerer: { computerId: C2, realm: 'r1', botId: 'sales', botUid: U.sales }, asker: { computerId: C1, realm: 'r1', botId: 'chief', botUid: U.chief } };
    H.finishBotPeer.mockResolvedValue({ outcome: 'half_finished', step: 'install_answerer', stepNumber: 4, side: 'answerer', error: err('PEER_CONFLICT', 409, 'other_pair'), pair: { id: PID(3) }, next: ['cleanup', 'finish', 'remove'], cleanup });
    H.cleanupBotPeerContacts.mockResolvedValue({ asker: { removed: true }, answerer: { removed: true }, remaining: null });
    await mount();
    await press(await rowOf('Sales'), strings['peers.act.finish']);
    expect(await within(section()).findByText(strings['peers.err.conflictOld'], { exact: false })).toBeInTheDocument();
    await userEvent.click(within(section()).getByRole('button', { name: strings['peers.act.removeOldCopy'] }));
    await waitFor(() => expect(H.cleanupBotPeerContacts).toHaveBeenCalledWith(expect.anything(), cleanup));
    const band = await within(section()).findByText(strings['peers.end.oldCopyGone'], { exact: false });
    expect(band.textContent).toContain(strings['peers.end.next.finish']);
    expect(within(section()).queryByRole('button', { name: strings['peers.act.removeOldCopy'] })).toBeNull();
  });

  it('with every Bot already allowed or on this computer the picker says none can be picked, not "make a Bot first"', async () => {
    H.listBotPeers.mockResolvedValue([view(1, 'active', ['pause', 'remove']), view(2, 'active', ['pause', 'remove'], { answerer: side('answerer', C2, 'ops', U.ops, 'Ops') })]);
    await mount();
    await rowOf('Ops');
    await userEvent.click(within(section()).getByRole('button', { name: strings['peers.allowOut'] }));
    const drawer = await screen.findByRole('dialog');
    expect(await within(drawer).findByText(strings['peers.pick.noneUsable'])).toBeInTheDocument();
    expect(within(drawer).queryByText(strings['peers.pick.none'])).toBeNull();
  });

  it('a picked Bot that cannot use messaging says why, and Allow stays off', async () => {
    H.getBotMessaging.mockImplementation(async (_t: unknown, b: { botId: string }) => (b.botId === 'chief' ? msg() : msg({ botUid: uidOf(b.botId), computerId: C2, unavailable: 'fusion', keys: { kemPublic: 'k', sigPublic: 's', fingerprint: FP_OTHER } })));
    await mount();
    await userEvent.click(await within(section()).findByRole('button', { name: strings['peers.allowOut'] }));
    const drawer = await screen.findByRole('dialog');
    await userEvent.click(within(drawer).getByRole('button', { name: new RegExp(strings['peers.pick.label']) }));
    await userEvent.click(await screen.findByRole('option', { name: /Sales/ }));
    expect(await within(drawer).findByText(strings['peers.err.unavailableFusion'])).toBeInTheDocument();
    expect(within(drawer).getByRole('button', { name: strings['peers.allowGo'] })).toBeDisabled();
  });

  it('a link turned off is named, and the link tab can tell which links carry permissions that are on', async () => {
    expect(peerErrorKey({ code: 'BOT_URL_UNUSABLE', status: 409, reason: 'bot_url_off', remoteCode: undefined, effectUnknown: false, renewalUnanswered: false })).toBe('peers.err.answererLinkOff');
    const v = view(1, 'active', ['pause', 'remove'], { answerer: side('answerer', C1, 'chief', U.chief, 'Chief'), asker: side('asker', C2, 'sales', U.sales, 'Sales') });
    H.listBotPeers.mockResolvedValue([{ ...v, pair: { ...v.pair, answerer: { bot_url_id: LINK1 } } }]);
    await mount();
    await rowOf('Sales');
    expect(linkCarriesPairs(KEY, LINK1)).toBe(true);
    expect(linkCarriesPairs(KEY, 'bu_' + '55'.repeat(12))).toBe(false);
  });

  it('the paused-when-asked reason points to Resume; messaging and peers are reserved Bot ids', () => {
    expect(strings['peers.reason.keyOff']).toContain(strings['peers.act.resume']);
    expect(nameProblem('messaging', [])).toBe('reserved');
    expect(nameProblem('peers', [])).toBe('reserved');
  });
});
