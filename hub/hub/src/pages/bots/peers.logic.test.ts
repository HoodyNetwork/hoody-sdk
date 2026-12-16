// Vitest: the Bots page's Bot-to-Bot rules over what the SDK helper reads: one row per permission (both directions), its
// state, reason, stopped step and actions; the Bots that can be picked for a new permission (the same computer refused);
// a helper error read field by field; and a log row's peer mark (absent: no mark; malformed: a Bot exchange, never a person).
import { describe, expect, it } from 'vitest';
import { ALLOW_STEPS, FINISH_STEPS, RESUME_STEPS, mayHaveGoneThrough, peerChoices, peerFailureOf, peerMarkOf, peerRowLabel, peerRows, stoppedStep, unavailableReason, unusableReason, type PeerRow } from './peers.logic';
import type { BotPeerSideView, BotPeerView } from './peers.sdk';
import strings from './parts/Peers.strings.en.json';

const C1 = 'a1a1a1a1a1a1a1a1a1a1a1a1';
const C2 = 'b2b2b2b2b2b2b2b2b2b2b2b2';
const PID = (n: number) => `bp_${String(n).padStart(24, '0')}`;

function side(role: 'asker' | 'answerer', computerId: string, botId: string, uid: string, name: string | null, contact: BotPeerSideView['contact'] = 'active', unusableCode: BotPeerSideView['unusableCode'] = null): BotPeerSideView {
  return { role, bot: { computerId, botId, realm: 'r1', botUid: uid }, name, fingerprint: `sha256:${'ab'.repeat(32)}`, fingerprintDisplay: 'ABAB ABAB ABAB ABAB ABAB ABAB ABAB ABAB', fingerprintMatch: true, contact, unusableCode } as BotPeerSideView;
}

function view(p: Partial<BotPeerView> & { n: number; state?: BotPeerView['pair']['state']; pausedReason?: string | null; published?: 'no' | 'enabled' | 'disabled' }): BotPeerView {
  const asker = p.asker ?? side('asker', C1, 'chief', 'u-chief', 'Chief');
  const answerer = p.answerer ?? side('answerer', C2, 'sales', 'u-sales', 'Sales');
  return {
    pair: {
      id: PID(p.n),
      state: p.state ?? 'active',
      paused_reason: p.pausedReason ?? null,
      asker: { computer_id: asker.bot.computerId, realm: 'r1', bot_id: asker.bot.botId, bot_uid: asker.bot.botUid, fingerprint: asker.fingerprint },
      answerer: { computer_id: answerer.bot.computerId, realm: 'r1', bot_id: answerer.bot.botId, bot_uid: answerer.bot.botUid, fingerprint: answerer.fingerprint, bot_url_id: 'e'.repeat(24), label: 'x', url: 'https://x' },
      peer_key: { id: 'k'.repeat(24), prefix: 'hbk_', published: p.published ?? 'enabled' },
      confirmed_at: null,
      activated_at: null,
      removed_at: null,
      remove_reason: null,
      created_at: '2026-12-09T00:00:00Z',
      updated_at: '2026-12-09T00:00:00Z',
    } as BotPeerView['pair'],
    propagation: null,
    hosts: p.hosts ?? 'unknown',
    status: p.status ?? 'active',
    asker,
    answerer,
    actions: p.actions ?? ['pause', 'remove'],
  };
}

describe('peerRows', () => {
  it('one row per pair this Bot is in, asking first, named by the other Bot', () => {
    const rows = peerRows(
      [
        view({ n: 1, asker: side('asker', C2, 'sales', 'u-sales', 'Sales'), answerer: side('answerer', C1, 'chief', 'u-chief', 'Chief') }),
        view({ n: 2 }),
        view({ n: 3, asker: side('asker', C2, 'x', 'u-x', 'X'), answerer: side('answerer', C2, 'y', 'u-y', 'Y') }),
      ],
      'u-chief',
    );
    expect(rows.map((r) => [r.id, r.direction, r.otherName])).toEqual([
      [PID(2), 'out', 'Sales'],
      [PID(1), 'in', 'Sales'],
    ]);
    expect(rows[0]).toMatchObject({ otherComputerId: C2, otherBotId: 'sales', state: 'active', reason: null, step: null, actions: ['pause', 'remove'] });
  });

  it('a name the agent did not give comes from the page list, else the Bot id', () => {
    const v = view({ n: 1, answerer: side('answerer', C2, 'sales', 'u-sales', null) });
    expect(peerRows([v], 'u-chief', new Map([['u-sales', 'Sales from list']]))[0]?.otherName).toBe('Sales from list');
    expect(peerRows([v], 'u-chief')[0]?.otherName).toBe('sales');
  });

  it('paused: by the owner, or by the system', () => {
    expect(peerRows([view({ n: 1, status: 'paused', state: 'paused', pausedReason: 'owner', actions: ['resume', 'remove'] })], 'u-chief')[0]).toMatchObject({ state: 'paused', reason: 'pausedOwner', actions: ['resume', 'remove'] });
    expect(peerRows([view({ n: 1, status: 'paused', state: 'paused', pausedReason: 'computer_left' })], 'u-chief')[0]).toMatchObject({ state: 'paused', reason: 'pausedSystem' });
    expect(peerRows([view({ n: 1, status: 'paused', state: 'paused', pausedReason: 'realm_removed' })], 'u-chief')[0]).toMatchObject({ state: 'paused', reason: 'pausedRealm' });
    expect(peerRows([view({ n: 1, status: 'paused', state: 'paused', pausedReason: 'account_banned' })], 'u-chief')[0]).toMatchObject({ state: 'paused', reason: 'pausedAccount' });
    // Switched on, its key held off by Hoody for now: still active, with a word that it comes back by itself.
    expect(peerRows([view({ n: 1, status: 'active', state: 'active', published: 'disabled' })], 'u-chief')[0]).toMatchObject({ state: 'active', reason: 'onHold' });
    expect(peerRows([view({ n: 1, status: 'active', state: 'active', published: 'enabled' })], 'u-chief')[0]).toMatchObject({ state: 'active', reason: null });
  });

  it('half-finished: the step it stopped at, read from the pair and both contacts', () => {
    const half = (o: Parameters<typeof view>[0]) => peerRows([view({ status: 'half_finished', actions: ['finish', 'remove'], ...o })], 'u-chief')[0] as PeerRow;
    expect(half({ n: 1, state: 'pending', answerer: side('answerer', C2, 'sales', 'u-sales', 'Sales', 'missing') }).step).toBe('install_answerer');
    expect(half({ n: 1, state: 'pending', asker: side('asker', C1, 'chief', 'u-chief', 'Chief', 'missing') }).step).toBe('install_asker');
    expect(half({ n: 1, state: 'pending', asker: side('asker', C1, 'chief', 'u-chief', 'Chief', 'pending') })).toMatchObject({ state: 'half_finished', step: 'activate_pair', actions: ['finish', 'remove'] });
    expect(half({ n: 1, asker: side('asker', C1, 'chief', 'u-chief', 'Chief', 'pending') }).step).toBe('activate_contacts');
  });

  it('the key not published yet on an active pair: waiting for Hoody, not half-finished', () => {
    const r = peerRows([view({ n: 1, status: 'half_finished', published: 'no', asker: side('asker', C1, 'chief', 'u-chief', 'Chief', 'pending') })], 'u-chief')[0];
    expect(r).toMatchObject({ state: 'waiting_hosts', step: 'wait_hosts' });
    expect(stoppedStep(view({ n: 1, published: 'no' }))).toBe('wait_hosts');
  });

  it('failed host propagation with a published key still waits for the hosts', () => {
    const v = view({ n: 1, status: 'half_finished', hosts: 'failed', published: 'enabled', asker: side('asker', C1, 'chief', 'u-chief', 'Chief', 'pending') });
    expect(stoppedStep(v)).toBe('wait_hosts');
  });

  it('the last half-finished attempt names the step over the read', () => {
    const v = view({ n: 1, state: 'pending', status: 'half_finished', answerer: side('answerer', C2, 'sales', 'u-sales', 'Sales', 'missing') });
    const last = new Map([[PID(1), { step: 'install_asker' as const }]]);
    expect(peerRows([v], 'u-chief', new Map(), last)[0]?.step).toBe('install_asker');
  });

  it('unusable on an active pair, with the reason a person can act on', () => {
    const r = peerRows([view({ n: 1, status: 'half_finished', answerer: side('answerer', C2, 'sales', 'u-sales', 'Sales', 'unusable', 'key_disabled') })], 'u-chief')[0];
    expect(r).toMatchObject({ state: 'unusable', reason: 'keyOff' });
    expect([unusableReason('ip_not_allowed'), unusableReason('key_invalid'), unusableReason('bot_not_found'), unusableReason('zzz'), unusableReason(null)]).toEqual(['address', 'keyGone', 'keyGone', 'refused', 'refused']);
  });

  it('Bot gone: the other Bot, or this one', () => {
    expect(peerRows([view({ n: 1, status: 'bot_gone', answerer: side('answerer', C2, 'sales', 'u-sales', 'Sales', 'bot_gone'), actions: ['remove'] })], 'u-chief')[0]).toMatchObject({ state: 'bot_gone', reason: 'otherGone', actions: ['remove'] });
    expect(peerRows([view({ n: 1, status: 'bot_gone', asker: side('asker', C1, 'chief', 'u-chief', 'Chief', 'bot_gone') })], 'u-chief')[0]).toMatchObject({ state: 'bot_gone', reason: 'thisGone' });
  });

  it("can't tell: an agent that needs an update, or one that did not answer", () => {
    expect(peerRows([view({ n: 1, status: 'unknown', answerer: side('answerer', C2, 'sales', 'u-sales', 'Sales', 'agent_update_needed') })], 'u-chief')[0]).toMatchObject({ state: 'unknown', reason: 'agentUpdate' });
    expect(peerRows([view({ n: 1, status: 'unknown', answerer: side('answerer', C2, 'sales', 'u-sales', 'Sales', 'unreachable') })], 'u-chief')[0]).toMatchObject({ state: 'unknown', reason: 'unreachable' });
  });

  it('messaging off on either Bot: the permission rests, said for the Bot that is off', () => {
    expect(peerRows([view({ n: 1, status: 'messaging_off', asker: side('asker', C1, 'chief', 'u-chief', 'Chief', 'messaging_off') })], 'u-chief')[0]).toMatchObject({ state: 'messaging_off', reason: 'thisOff' });
    expect(peerRows([view({ n: 1, status: 'messaging_off', answerer: side('answerer', C2, 'sales', 'u-sales', 'Sales', 'messaging_off') })], 'u-chief')[0]).toMatchObject({ state: 'messaging_off', reason: 'otherOff' });
  });

  it.each([
    ['pending', 'activate_contacts'],
    ['missing', 'install_answerer'],
    ['stale_key', 'install_answerer'],
  ] as const)('a list with a %s contact shows the stopped step when propagation is unknown', (contact, step) => {
    const listed = view({ n: 1, status: 'half_finished', answerer: side('answerer', C2, 'sales', 'u-sales', 'Sales', contact) });
    expect(peerRows([listed], 'u-chief')[0]).toMatchObject({ state: 'half_finished', step });
  });

  it('a contact holding an older key counts as not set up yet', () => {
    expect(stoppedStep(view({ n: 1, state: 'pending', answerer: side('answerer', C2, 'sales', 'u-sales', 'Sales', 'stale_key') }))).toBe('install_answerer');
    expect(stoppedStep(view({ n: 1, asker: side('asker', C1, 'chief', 'u-chief', 'Chief', 'stale_key') }))).toBe('install_asker');
  });

  it('a status the page does not know reads "Can\'t tell", never Active', () => {
    expect(peerRows([view({ n: 1, status: 'brand_new' as never })], 'u-chief')[0]?.state).toBe('unknown');
  });

  it('each row carries both Bots (uid and full fingerprint) and the current key id, for the actions', () => {
    const r = peerRows([view({ n: 1 })], 'u-chief')[0] as PeerRow;
    expect(r.asker).toMatchObject({ key: `${C1}~r1~chief`, uid: 'u-chief', fingerprint: `sha256:${'ab'.repeat(32)}` });
    expect(r.answerer).toMatchObject({ key: `${C2}~r1~sales`, uid: 'u-sales' });
    expect(r).toMatchObject({ otherRealm: 'r1', otherUid: 'u-sales', keyId: 'k'.repeat(24) });
  });

  it('a removed pair is not listed; actions keep one order', () => {
    expect(peerRows([view({ n: 1, state: 'removed', status: 'removed' })], 'u-chief')).toEqual([]);
    expect(peerRows([view({ n: 1, actions: ['remove', 'pause', 'resume', 'finish'] })], 'u-chief')[0]?.actions).toEqual(['finish', 'resume', 'pause', 'remove']);
  });
});

describe('peerChoices', () => {
  const self = { key: `${C1}~r1~chief`, computerId: C1, uid: 'u-chief' };
  const bots = [
    { key: `${C1}~r1~chief`, uid: 'u-chief', name: 'Chief', computerId: C1, locked: false },
    { key: `${C1}~r1~twin`, uid: 'u-twin', name: 'Twin', computerId: C1, locked: false },
    { key: `${C2}~r1~sales`, uid: 'u-sales', name: 'Sales', computerId: C2, locked: false },
    { key: `${C2}~r1~ops`, uid: 'u-ops', name: 'Ops', computerId: C2, locked: true },
  ];
  it('an allow under way for the same two Bots is refused as busy', () => {
    expect(peerChoices(self, bots, [], 'out', (k) => k === `${C2}~r1~sales`).find((c) => c.name === 'Sales')?.why).toBe('busy');
  });
  it('an existing permission is matched by uid, so a Bot with the same id in another realm is still offered', () => {
    const other = [{ key: `${C2}~r2~sales`, uid: 'u-sales-2', name: 'Sales 2', computerId: C2, locked: false }];
    expect(peerChoices(self, other, peerRows([view({ n: 1 })], 'u-chief'), 'out')[0]?.why).toBeNull();
  });
  it('this Bot is not offered; the same computer, a locked Bot and an existing permission are refused with a reason', () => {
    const rows = peerRows([view({ n: 1 })], 'u-chief');
    expect(peerChoices(self, bots, rows, 'out').map((c) => [c.name, c.why])).toEqual([
      ['Ops', 'locked'],
      ['Sales', 'already'],
      ['Twin', 'sameComputer'],
    ]);
    expect(peerChoices(self, bots, rows, 'in').map((c) => [c.name, c.why])).toEqual([
      ['Sales', null],
      ['Ops', 'locked'],
      ['Twin', 'sameComputer'],
    ]);
  });
});

describe('peerFailureOf', () => {
  it('reads the helper error field by field; anything else failed with no answer', () => {
    const e = Object.assign(new Error('x'), { name: 'BotPeerError', code: 'MESSAGING_UNAVAILABLE', status: 409, reason: 'fusion', remoteCode: 'messaging_unavailable' });
    expect(peerFailureOf(e)).toEqual({ code: 'MESSAGING_UNAVAILABLE', status: 409, reason: 'fusion', remoteCode: 'messaging_unavailable', effectUnknown: false, renewalUnanswered: false });
    expect(peerFailureOf(new Error('boom'))).toEqual({ code: 'REQUEST_FAILED', status: 0, reason: undefined, remoteCode: undefined, effectUnknown: true, renewalUnanswered: false });
    expect(mayHaveGoneThrough(peerFailureOf(Object.assign(new Error('x'), { name: 'BotPeerError', code: 'REQUEST_FAILED', status: 502, effectUnknown: true })))).toBe(true);
    expect(mayHaveGoneThrough(peerFailureOf(Object.assign(new Error('x'), { name: 'BotPeerError', code: 'PAIR_STATE', status: 409 })))).toBe(false);
    expect(peerFailureOf(Object.assign(new Error('x'), { name: 'BotPeerError', code: 'IDENTITY_CHANGED' })).code).toBe('IDENTITY_CHANGED');
    expect(peerFailureOf(Object.assign(new Error('x'), { name: 'BotPeerError', code: 'NOT_A_CODE', status: 400 })).code).toBe('REQUEST_FAILED');
    expect(peerFailureOf(Object.assign(new Error('x'), { name: 'BotPeerError', code: 'SAME_COMPUTER' })).status).toBeUndefined();
    expect(peerFailureOf(Object.assign(new Error('x'), { name: 'BotPeerError', code: 'FEATURE_OFF', remoteCode: 'has spaces <b>' })).remoteCode).toBeUndefined();
    expect(['fusion', 'no_computer_id', 'owner_unknown', 'unsupported_build', 'computer_mismatch', undefined].map(unavailableReason)).toEqual(['fusion', 'noComputer', 'ownerUnknown', 'unsupportedBuild', 'computerMismatch', 'other']);
  });
});

describe('peerMarkOf and peerRowLabel', () => {
  const MID = 'pm_' + 'c'.repeat(24);
  const PH = 'bp_' + 'd'.repeat(24);
  it('a whole mark is kept; absent is no mark', () => {
    expect(peerMarkOf({ dir: 'in', pair_id: PH, message_id: MID })).toEqual({ dir: 'in', pairId: PH, messageId: MID, name: null });
    expect(peerMarkOf({ dir: 'out', pair_id: PH, message_id: MID, extra: 1 })).toEqual({ dir: 'out', pairId: PH, messageId: MID, name: null });
    expect(peerMarkOf({ dir: 'in', pair_id: PH, message_id: MID, name: ' Sales ' })).toEqual({ dir: 'in', pairId: PH, messageId: MID, name: 'Sales' });
    expect(peerMarkOf({ dir: 'in', pair_id: PH, message_id: MID, name: 'é'.repeat(40) })?.name).toBe('é'.repeat(40));
    expect(peerMarkOf(undefined)).toBeNull();
    expect(peerMarkOf(null)).toBeNull();
  });
  it('a malformed mark fails closed: a Bot exchange of unknown direction, never no mark', () => {
    for (const bad of ['bp_1', [], {}, { dir: 'in' }, { dir: 'sideways', pair_id: PH, message_id: MID }, { dir: 'in', pair_id: 'bp_zz', message_id: MID }, { dir: 'out', pair_id: PH, message_id: 'pm_1' }, { pair_id: PH, direction: 'answer', name: 'S' }]) {
      expect(peerMarkOf(bad), JSON.stringify(bad)).toEqual({ dir: null, pairId: '', messageId: '', name: null });
    }
    // A name present but not one line of 1 to 40 characters fails the whole mark closed.
    for (const name of [null, 3, '', ' ', 'a'.repeat(41), 'a\nb', 'a\u2028b', 'a\u0007']) {
      expect(peerMarkOf({ dir: 'in', pair_id: PH, message_id: MID, name }), JSON.stringify(name)).toEqual({ dir: null, pairId: '', messageId: '', name: null });
    }
  });
  it('labels follow the row and which Bot asked', () => {
    const inc = { dir: 'in' as const, pairId: PH, messageId: MID, name: null };
    const out = { ...inc, dir: 'out' as const };
    expect([peerRowLabel('user', inc), peerRowLabel('bot', inc), peerRowLabel('runtime', inc)]).toEqual(['askedIn', 'answerIn', 'askedIn']);
    expect([peerRowLabel('user', out), peerRowLabel('bot', out), peerRowLabel('runtime', out)]).toEqual(['askedOut', 'askedOut', 'askedOut']);
    expect(peerRowLabel('user', { dir: null, pairId: '', messageId: '', name: null })).toBe('exchange');
    const named = { ...inc, name: 'Sales' };
    expect([peerRowLabel('user', named), peerRowLabel('bot', named), peerRowLabel('runtime', named)]).toEqual(['askedInNamed', 'answerInNamed', 'askedInNamed']);
    expect(peerRowLabel('bot', { ...named, dir: 'out' })).toBe('askedOutNamed');
  });
});

describe('the progress steps', () => {
  it('every run waits for the new key after the servers and before the contacts, and the wait has its words', () => {
    for (const steps of [ALLOW_STEPS, FINISH_STEPS, RESUME_STEPS]) {
      const at = steps.indexOf('wait_key');
      expect(at).toBeGreaterThan(0);
      expect(steps.slice(at - 1, at + 2)).toEqual(['wait_hosts', 'wait_key', 'activate_contacts']);
    }
    expect(strings['peers.step.wait_key']).toBe('Wait a few seconds for the new key to reach every server');
  });
});
