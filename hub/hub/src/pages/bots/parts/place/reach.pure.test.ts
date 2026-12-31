// Vitest: what the card "Where people write to it" says of each way. A problem stands first, a paused Bot asks nothing, Telegram's
// privacy is no problem, and the address says the most serious thing alone.
import { describe, expect, it } from 'vitest';
import type { BotLink, Channel } from '../../data';
import { addressSays, appWays, freeKinds } from './reach.pure';

const app = (id: string, over: Partial<Channel> = {}): Channel => ({
  id, kind: 'telegram', label: id, enabled: true, state: 'running', needsOwner: false, people: 1, chats: 1, homeChat: null, reason: '',
  principals: [{ id: 'p', platformUser: '1', name: 'Ana', rights: ['chat', 'control'], owner: true, lang: '' }],
  chatRows: [], view: { settings: {}, effective: {} }, notes: [], ...over,
} as unknown as Channel);
const link = (over: Partial<BotLink> = {}): BotLink => ({ status: 'active', ownerEnabled: true, visitors: true, keysKnown: true, ...over } as BotLink);

describe('the connected apps', () => {
  it('a refused token comes first, then what waits for the person, then what runs, then what is paused', () => {
    const ways = appWays([app('paused', { state: 'paused' }), app('runs'), app('waits', { chatRows: [{ kind: 'group', state: 'requested' }] as never }), app('refused', { state: 'auth_failed' })], false);
    expect(ways.map((w) => w.app.id)).toEqual(['refused', 'waits', 'runs', 'paused']);
    expect(ways.map((w) => w.tone)).toEqual(['bad', 'wait', 'on', 'off']);
    expect(ways[0]?.wait).toMatchObject({ kind: 'signin', section: 'setup' });
  });

  it("Telegram's privacy is a choice: the app runs and nothing is asked", () => {
    const [way] = appWays([app('a', { notes: [{ code: 'telegram_privacy_on', field: 'mention_only' }] })], false);
    expect(way).toMatchObject({ tone: 'on', wait: undefined });
  });

  it('while the Bot has its apps paused, none asks for anything', () => {
    const [way] = appWays([app('a', { state: 'auth_failed' })], true);
    expect(way).toMatchObject({ tone: 'off', wait: undefined });
  });
});

describe('the address', () => {
  it.each([
    [link({ status: 'frozen', ownerEnabled: false }), null, 0, 'blocked', 'bad'],
    [link({ status: 'detached' }), null, 1, 'moved', 'bad'],
    [link({ status: 'disabled' }), null, 1, 'off', 'off'],
    [link({ ownerEnabled: false }), 'ready', 1, 'off', 'off'],
    [link({ status: 'unknown' }), null, 1, 'unknown', 'off'],
    [link({ visitors: false }), 'ready', 1, 'visitorsOff', 'off'],
    [link(), 'failed', 1, 'broken', 'bad'],
    [link(), 'ready', 0, 'noKey', 'wait'],
    [link({ keysKnown: false }), 'ready', 0, 'online', 'on'],
    [link(), 'pending', 1, 'making', 'soon'],
    [link(), 'ready', 1, 'online', 'on'],
    // Nobody checked it: it is on, and no more is claimed.
    [link(), null, 1, 'on', 'on'],
  ] as const)('%o, address %s, %i keys: %s', (l, ready, keys, says, tone) => {
    expect(addressSays(l, ready, keys)).toEqual({ says, tone });
  });
});

it('the kinds not connected yet keep the order of the Hub', () => {
  expect(freeKinds(['telegram', 'slack', 'discord'], ['slack'])).toEqual(['telegram', 'discord']);
});
