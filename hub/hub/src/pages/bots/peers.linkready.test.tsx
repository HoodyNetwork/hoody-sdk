// Vitest: a permission between two Bots is "Done" only when the answering Bot's link works. Pairing can give that Bot its
// first link, whose address takes 3 to 5 minutes to work everywhere; a question asked before does not arrive. So after the
// helper's own steps the page reads the link's address state (`propagation.address`) from the Hoody API:
//   - pending, or not readable: "being made ready", in the drawer, in the notice after the drawer is closed and on the row;
//     read again by itself; Done comes with `ready`;
//   - after the time limit: an honest sentence, still read again; `failed`: support;
//   - a link that is ready already (an older one) or turned off adds no wait. Nothing about the permission itself waits: it
//     can be paused or removed meanwhile.
// eslint-disable-next-line no-restricted-imports -- a router harness for the links the kit draws, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, userEvent, waitFor, within } from '@app/testing';
import { CoreQueryProvider } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as CoreModule from '@core';
import type * as DataModule from './data';
import { ROUTES, type BotRow, type BotView, type Computer } from './data';
import { allowLock, attemptsOf, checkPeerAttempt, peerLocked, resetPeerStore, setPeerTimesForTests } from './peers.data';
import type { BotMessagingState, BotPeerSideView, BotPeerView } from './peers.sdk';
import { PeersSection } from './parts/Peers';
import strings from './parts/Peers.strings.en.json';

const H = vi.hoisted(() => ({
  getBotMessaging: vi.fn(),
  getBotPeer: vi.fn(),
  listBotPeers: vi.fn(),
  allowBotPeer: vi.fn(),
  finishBotPeer: vi.fn(),
  removeBotPeer: vi.fn(),
  api: vi.fn(),
}));
vi.mock('./peers.sdk', () => ({
  getBotMessaging: H.getBotMessaging,
  getBotPeer: H.getBotPeer,
  cleanupBotPeerContacts: vi.fn(),
  confirmBotPeerRemoval: vi.fn(),
  setBotMessaging: vi.fn(),
  listBotPeers: H.listBotPeers,
  allowBotPeer: H.allowBotPeer,
  finishBotPeer: H.finishBotPeer,
  resumeBotPeer: vi.fn(),
  pauseBotPeer: vi.fn(),
  readBotPeerAnswererLinkOff: async () => false,
  removeBotPeer: H.removeBotPeer,
  isBotPeerError: () => false,
  BOT_PEER_STEP_NUMBER: {},
  formatBotFingerprint: (fp: string) => fp.slice(7, 39).toUpperCase().match(/.{4}/g)?.join(' ') ?? '',
}));
vi.mock('@core', async (orig) => ({ ...(await orig<typeof CoreModule>()), api: H.api }));
vi.mock('./data', async (orig) => ({ ...(await orig<typeof DataModule>()), computerTarget: (id: string) => ({ project: { id: 'p' }, container: { id, server_name: 's1' } }) }));

const UID = '00000000-0000-4000-8000-000000000001';
const UID_2 = '00000000-0000-4000-8000-000000000002';
const C1 = 'a1a1a1a1a1a1a1a1a1a1a1a1';
const C2 = 'b2b2b2b2b2b2b2b2b2b2b2b2';
const KEY = `${C1}~r1~chief`;
const KEY_2 = `${C2}~r1~sales`;
const PID = 'bp_' + '9'.repeat(24);
const LINK = 'bu_' + '44'.repeat(12);
const FP = (s: string) => `sha256:${s.repeat(8)}`;

const msg = (id: string): BotMessagingState => ({ bot: { computerId: id === 'chief' ? C1 : C2, botId: id, realm: 'r1' }, enabled: true, active: true, botUid: id === 'chief' ? UID : UID_2, computerId: id === 'chief' ? C1 : C2, keys: { kemPublic: 'k', sigPublic: 's', fingerprint: FP(id === 'chief' ? 'c0ffee00' : '0badf00d') }, peers: 0, unavailable: null });
const side = (role: 'asker' | 'answerer', computerId: string, botId: string, botUid: string, name: string): BotPeerSideView => ({ role, bot: { computerId, botId, realm: 'r1', botUid }, name, fingerprint: FP('c0ffee00'), fingerprintDisplay: 'C0FF', fingerprintMatch: true, currentFingerprint: FP('c0ffee00'), contact: 'active', unusableCode: null });
const PAIR = { id: PID, state: 'active', paused_reason: null, peer_key: { id: 'k'.repeat(24), prefix: 'hbk_', published: 'enabled' }, answerer: { bot_url_id: LINK, visitors_enabled: true } };
const VIEW = { pair: PAIR, propagation: null, hosts: 'applied', status: 'active', asker: side('asker', C1, 'chief', UID, 'Chief'), answerer: side('answerer', C2, 'sales', UID_2, 'Sales'), actions: ['pause', 'remove'] } as unknown as BotPeerView;
const DONE = { outcome: 'done', pair: PAIR, propagation: null, hosts: 'applied', sessions: { asker: true, answerer: true } };

/** What GET /bot-urls/:id says about the address now; 'lost': no answer. */
let address: 'pending' | 'ready' | 'failed' | 'unknown' | 'lost' = 'pending';
const linkReads = () => H.api.mock.calls.filter((c) => c[0] === ROUTES.urlGet);

const bot = { key: KEY, id: 'chief', uid: UID, name: 'Chief', sessionId: 'current' } as unknown as BotView;
const row = (key: string, name: string, computerId: string, uid: string) => ({ key, id: key.split('~')[2], uid, name, computerId, locked: false }) as unknown as BotRow;
const BOTS: BotRow[] = [row(KEY, 'Chief', C1, UID), row(KEY_2, 'Sales', C2, UID_2)];
const COMPUTERS = [{ id: C1, name: 'atlas' }, { id: C2, name: 'borealis' }] as unknown as Computer[];

async function mount() {
  const ui = <PeersSection bot={bot} botKey={KEY} bots={BOTS} computers={COMPUTERS} />;
  const router = createRouter({ routeTree: createRootRoute({ component: () => ui }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  let view: ReturnType<typeof render> | undefined;
  await act(async () => {
    view = render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  return view!;
}
const section = () => document.getElementById('bot-peers') as HTMLElement;
const S = (key: keyof typeof strings): string => strings[key].replaceAll('{{asker}}', 'Chief').replaceAll('{{answerer}}', 'Sales');
/** The person allows Chief to ask Sales; resolves with the drawer once the helper has finished. */
async function allow(): Promise<HTMLElement> {
  await userEvent.click(await within(section()).findByRole('button', { name: strings['peers.allowOut'] }));
  const drawer = await screen.findByRole('dialog');
  await userEvent.click(within(drawer).getByRole('button', { name: new RegExp(strings['peers.pick.label']) }));
  await userEvent.click(await screen.findByRole('option', { name: /Sales/ }));
  await waitFor(() => expect(within(drawer).getByRole('button', { name: strings['peers.allowGo'] })).toBeEnabled());
  H.listBotPeers.mockResolvedValue([VIEW]);
  await userEvent.click(within(drawer).getByRole('button', { name: strings['peers.allowGo'] }));
  return drawer;
}
/** The footer's Close (the header's mark has the same name). */
const close = (drawer: HTMLElement) => userEvent.click(within(drawer).getAllByRole('button', { name: strings['peers.close'] }).at(-1)!);
const attempt = () => attemptsOf(KEY).at(-1);
const rowText = async () => (await within(section()).findByRole('table', { name: strings['peers.list.label'] })).textContent ?? '';

beforeEach(() => {
  resetPeerStore();
  setPeerTimesForTests({ checkMs: 20, linkSlowMs: 20 });
  address = 'pending';
  for (const f of Object.values(H)) f.mockReset();
  H.getBotMessaging.mockImplementation(async (_t: unknown, b: { botId: string }) => msg(b.botId));
  H.listBotPeers.mockResolvedValue([]);
  H.allowBotPeer.mockResolvedValue(DONE);
  H.api.mockImplementation(async (route: unknown) => {
    if (route !== ROUTES.urlGet) return {};
    if (address === 'lost') throw { kind: 'network', status: 0 };
    return { data: { id: LINK }, propagation: { state: 'applied', address: { state: address, ready_at: address === 'ready' ? '2026-12-24T11:47:04.000Z' : null } } };
  });
});
afterEach(() => {
  resetPeerStore();
  setPeerTimesForTests();
});

describe('a new permission whose answering link is still being made ready', () => {
  it('does not say Done before the Hoody API says the address is ready', async () => {
    await mount();
    const drawer = await allow();
    await waitFor(() => expect(drawer.textContent).toContain(S('peers.end.linkWaiting')));
    expect(drawer.textContent).toContain(strings['peers.end.linkWaitingClose']);
    expect(drawer.textContent).not.toContain(S('peers.end.done'));
    // The step is shown under way, after the helper's own.
    expect(within(drawer).getByText(strings['peers.working'].replace('{{step}}', strings['peers.step.wait_address']))).toBeInTheDocument();
    expect(linkReads()[0]?.[1]).toMatchObject({ params: { id: LINK } });
    address = 'ready';
    await waitFor(() => expect(drawer.textContent).toContain(S('peers.end.done')));
    expect(drawer.textContent).not.toContain(S('peers.end.linkWaiting'));
    expect(within(drawer).getByText(strings['peers.step.wait_address'])).toBeInTheDocument();
  });

  it('closing the window loses nothing: the page says the same, the row is not "Active" yet, and both end by themselves', async () => {
    await mount();
    const drawer = await allow();
    await waitFor(() => expect(drawer.textContent).toContain(S('peers.end.linkWaiting')));
    await close(drawer);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(within(section()).getByText(S('peers.end.linkWaiting'))).toBeInTheDocument();
    await waitFor(async () => expect(await rowText()).toContain(strings['peers.state.waiting_hosts']));
    expect(await rowText()).toContain(S('peers.waitingLink'));
    expect(await rowText()).not.toContain(strings['peers.waitingHosts']);
    address = 'ready';
    expect(await within(section()).findByText(S('peers.end.done'))).toBeInTheDocument();
    await waitFor(async () => expect(await rowText()).toContain(strings['peers.state.active']));
    expect(H.allowBotPeer).toHaveBeenCalledTimes(1);
  });

  it('leaving the page and coming back goes on where it was', async () => {
    const page = await mount();
    const drawer = await allow();
    await waitFor(() => expect(drawer.textContent).toContain(S('peers.end.linkWaiting')));
    await act(async () => page.unmount());
    address = 'ready';
    await mount();
    expect(await within(section()).findByText(S('peers.end.done'))).toBeInTheDocument();
  });

  it('holds nothing: the permission can be paused or removed while the link is made ready', async () => {
    await mount();
    const drawer = await allow();
    await waitFor(() => expect(attempt()?.end).toBe('linking'));
    expect(attempt()?.running).toBe(false);
    expect(peerLocked(allowLock(KEY, KEY_2))).toBe(false);
    await close(drawer);
    H.removeBotPeer.mockImplementation(async () => {
      H.listBotPeers.mockResolvedValue([]);
      return { pair: PAIR, receipt: { pairId: PID }, remaining: null, hosts: 'applied', propagation: { generation: 4 }, asker: { removed: true }, answerer: { removed: true } };
    });
    await userEvent.click(await within(section()).findByRole('button', { name: 'Row actions' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['peers.act.remove']}`) }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['peers.removeGo'] }));
    expect(await within(section()).findByText(S('peers.end.removed'))).toBeInTheDocument();
    // The wait ends with the permission it was for.
    await waitFor(() => expect(section().textContent).not.toContain(S('peers.end.linkWaiting')));
    address = 'ready';
    await act(async () => { await new Promise((r) => setTimeout(r, 60)); });
    expect(section().textContent).not.toContain(S('peers.end.done'));
  });

  it('after the time limit it says what is true, goes on reading, and Done still comes', async () => {
    setPeerTimesForTests({ checkMs: 20, linkSlowMs: 20, linkWaitMs: 30 });
    await mount();
    const drawer = await allow();
    await waitFor(() => expect(drawer.textContent).toContain(S('peers.end.linkLate')));
    expect(drawer.textContent).not.toContain(S('peers.end.linkWaiting'));
    expect(drawer.textContent).not.toContain(S('peers.end.done'));
    address = 'ready';
    await waitFor(() => expect(drawer.textContent).toContain(S('peers.end.done')));
  });

  it.each(['unknown', 'lost'] as const)('an address state the API cannot give (%s) is never Done', async (state) => {
    address = state;
    await mount();
    const drawer = await allow();
    await waitFor(() => expect(drawer.textContent).toContain(S('peers.end.linkWaiting')));
    // Its own reads, not one inside act(async): that waits for a pause between updates, and on a busy computer this pace leaves none.
    const before = linkReads().length;
    await waitFor(() => expect(linkReads().length).toBeGreaterThan(before + 1));
    expect(attempt()?.end).toBe('linking');
    expect(drawer.textContent).not.toContain(S('peers.end.done'));
    address = 'ready';
    await waitFor(() => expect(drawer.textContent).toContain(S('peers.end.done')));
  });

  it('an address Hoody could not set up points to support', async () => {
    address = 'failed';
    await mount();
    const drawer = await allow();
    await waitFor(() => expect(drawer.textContent).toContain(S('peers.end.linkFailed')));
    expect(drawer.textContent).not.toContain(S('peers.end.done'));
  });
});

describe('where there is nothing to wait for', () => {
  it('a link that is ready already ends Done with one read', async () => {
    address = 'ready';
    await mount();
    const drawer = await allow();
    await waitFor(() => expect(drawer.textContent).toContain(S('peers.end.done')));
    expect(linkReads()).toHaveLength(1);
  });

  it("the answering Bot's link turned off keeps its own words", async () => {
    H.allowBotPeer.mockResolvedValue({ ...DONE, answererLinkOff: true });
    await mount();
    const drawer = await allow();
    await waitFor(() => expect(drawer.textContent).toContain(strings['peers.end.linkOffDone']));
    expect(linkReads()).toHaveLength(0);
  });
});

describe('the other ways a permission is finished', () => {
  it('Finish setup waits for the link too', async () => {
    H.listBotPeers.mockResolvedValue([{ ...VIEW, status: 'half_finished', actions: ['finish', 'remove'], pair: { ...PAIR, state: 'pending' } }]);
    H.finishBotPeer.mockImplementation(async () => {
      H.listBotPeers.mockResolvedValue([VIEW]);
      return DONE;
    });
    await mount();
    await userEvent.click(await within(section()).findByRole('button', { name: strings['peers.act.finish'] }));
    expect(await within(section()).findByText(S('peers.end.linkWaiting'))).toBeInTheDocument();
    address = 'ready';
    expect(await within(section()).findByText(S('peers.end.done'))).toBeInTheDocument();
  });

  it('an unanswered allow that a read finds switched on waits for the link before Done', async () => {
    H.allowBotPeer.mockRejectedValue(Object.assign(new Error('lost'), { status: 0 }));
    H.getBotPeer.mockResolvedValue(VIEW);
    await mount();
    await allow();
    await waitFor(() => expect(attempt()?.end).toBe('unknown'));
    H.listBotPeers.mockResolvedValue([VIEW]);
    act(() => { void checkPeerAttempt(attempt()!.id); });
    await waitFor(() => expect(attempt()?.end).toBe('linking'));
    address = 'ready';
    await waitFor(() => expect(attempt()?.end).toBe('done'));
  });
});
