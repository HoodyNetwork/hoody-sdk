// Vitest: a Resume whose pair waits for Hoody's servers is checked again on its own every 10 s. A check that finds it as it
// was reads only the rows; the pages (link, view, log) are read again only when a check moved it (its end, step, hosts,
// failure, pair or Bot), so the 10 s check does not refetch the whole Bot page each time.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as DataModule from './data';
import { attemptsOf, checkPeerAttempt, refreshPeers, resetPeerStore, startPeerAttempt } from './peers.data';
import type { BotPeerSideView, BotPeerView } from './peers.sdk';
import { reads } from './peers.store';

const H = vi.hoisted(() => {
  class BotPeerError extends Error {
    code: string;
    status?: number;
    effectUnknown?: boolean;
    constructor(code: string, status?: number) {
      super(code);
      this.code = code;
      if (status !== undefined) this.status = status;
    }
  }
  return { BotPeerError, getBotPeer: vi.fn(), resumeBotPeer: vi.fn(), listBotPeers: vi.fn(), reread: vi.fn() };
});

vi.mock('./peers.sdk', () => ({
  getBotMessaging: vi.fn(),
  getBotPeer: H.getBotPeer,
  cleanupBotPeerContacts: vi.fn(),
  confirmBotPeerRemoval: vi.fn(),
  setBotMessaging: vi.fn(),
  listBotPeers: H.listBotPeers,
  allowBotPeer: vi.fn(),
  finishBotPeer: vi.fn(),
  resumeBotPeer: H.resumeBotPeer,
  pauseBotPeer: vi.fn(),
  readBotPeerAnswererLinkOff: async () => false,
  removeBotPeer: vi.fn(),
  isBotPeerError: (e: unknown) => e instanceof H.BotPeerError,
  BOT_PEER_STEP_NUMBER: {},
  formatBotFingerprint: () => '',
}));
vi.mock('./data', async (orig) => ({
  ...(await orig<typeof DataModule>()),
  computerTarget: (id: string) => ({ project: { id: 'p' }, container: { id, server_name: 's1' } }),
  rereadAfterPeerChange: H.reread,
}));

const C1 = 'a1a1a1a1a1a1a1a1a1a1a1a1';
const C2 = 'b2b2b2b2b2b2b2b2b2b2b2b2';
const KEY = `${C1}~r1~chief`;
const PID = `bp_${'2'.padStart(24, '0')}`;
const FP = `sha256:${'c0ffee00'.repeat(8)}`;
const side = (role: 'asker' | 'answerer', computerId: string, botId: string, uid: string, name: string): BotPeerSideView =>
  ({ role, bot: { computerId, botId, realm: 'r1', botUid: uid }, name, fingerprint: FP, fingerprintDisplay: '', fingerprintMatch: true, currentFingerprint: FP, contact: 'active', unusableCode: null });
const pair = (hosts: BotPeerView['hosts']): BotPeerView => ({
  pair: { id: PID, state: 'active', paused_reason: null, peer_key: { id: 'k'.repeat(24), prefix: 'hbk_', published: 'enabled' } } as unknown as BotPeerView['pair'],
  propagation: null,
  hosts,
  status: 'active',
  asker: side('asker', C1, 'chief', '00000000-0000-4000-8000-000000000001', 'Chief'),
  answerer: side('answerer', C2, 'sales', '00000000-0000-4000-8000-000000000002', 'Sales'),
  actions: ['pause', 'remove'],
});

beforeEach(() => {
  resetPeerStore();
  for (const f of [H.getBotPeer, H.resumeBotPeer, H.listBotPeers, H.reread]) f.mockReset();
  H.listBotPeers.mockResolvedValue([]);
  H.resumeBotPeer.mockResolvedValue({
    outcome: 'half_finished', step: 'activate_contacts', pair: { id: PID }, effect: 'unknown',
    error: Object.assign(new H.BotPeerError('REQUEST_FAILED', 0), { effectUnknown: true }), next: ['check'],
  });
});
afterEach(() => resetPeerStore());

describe('a Resume waiting for Hoody servers, checked again', () => {
  it('reads the pages again only when a check moved it', async () => {
    const attempt = startPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID })!;
    expect(await attempt.done).toMatchObject({ end: 'unknown' });
    H.getBotPeer.mockResolvedValue(pair('pending'));
    H.reread.mockClear();
    // The first check proves it is waiting: that moved it.
    await checkPeerAttempt(attempt.id, KEY, 'automatic');
    expect(attemptsOf(KEY)[0]).toMatchObject({ end: 'waiting', step: 'wait_hosts' });
    expect(H.reread).toHaveBeenCalledTimes(1);
    // Two more automatic checks find it as it was: no page read again.
    await checkPeerAttempt(attempt.id, KEY, 'automatic');
    await checkPeerAttempt(attempt.id, KEY, 'automatic');
    expect(attemptsOf(KEY)[0]).toMatchObject({ end: 'waiting' });
    expect(H.reread).toHaveBeenCalledTimes(1);
    // The servers have it now: the check that finds that reads the pages again.
    H.getBotPeer.mockResolvedValue(pair('applied'));
    await checkPeerAttempt(attempt.id, KEY, 'automatic');
    expect(attemptsOf(KEY)[0]?.end).not.toBe('waiting');
    expect(H.reread).toHaveBeenCalledTimes(2);
  });

  it('a slow list started before an unchanged check never lands over the list that check read', async () => {
    const attempt = startPeerAttempt({ kind: 'resume', origin: KEY, pairId: PID })!;
    await attempt.done;
    const missing = (v: BotPeerView): BotPeerView => ({ ...v, answerer: { ...v.answerer, contact: 'missing' } });
    H.getBotPeer.mockResolvedValue(missing(pair('pending')));
    await checkPeerAttempt(attempt.id, KEY, 'automatic');
    expect(attemptsOf(KEY)[0]).toMatchObject({ end: 'waiting' });
    // The page's list read, answered once, so the Bot's rows are read.
    H.listBotPeers.mockResolvedValue([missing(pair('pending'))]);
    await refreshPeers(KEY);
    // An older poll is on its way, slow, with the contact still shown active.
    let old!: (v: BotPeerView[]) => void;
    H.listBotPeers.mockReturnValueOnce(new Promise<BotPeerView[]>((r) => { old = r; }));
    const slow = refreshPeers(KEY);
    // The automatic check finds the Resume as it was; its own fresh list says the contact is missing.
    H.listBotPeers.mockResolvedValue([missing(pair('pending'))]);
    await checkPeerAttempt(attempt.id, KEY, 'automatic');
    await vi.waitFor(() => expect(reads.get(KEY)?.views?.[0]?.answerer.contact).toBe('missing'));
    old([pair('pending')]);
    await slow;
    expect(reads.get(KEY)?.views?.[0]?.answerer.contact).toBe('missing');
  });
});
