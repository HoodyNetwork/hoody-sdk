// Vitest: which chat apps the Link tab names while the link's visitors are off (parts/link/openApps.ts). The switch does not
// reach the chat apps, so an app that lets everyone in is named, and an app whose access was not read is never called closed.
import { describe, expect, it } from 'vitest';
import type { Channel } from './data';
import { openApps } from './parts/link/openApps';

const app = (id: string, own: Record<string, unknown> = {}, over: Partial<Channel> = {}, source = 'channel'): Channel => {
  const all: Record<string, unknown> = { dm_policy: 'owner', group_mode: 'owner_approves', allowed_chats: [], ...own };
  const effective = Object.fromEntries(Object.entries(all).map(([k, value]) => [k, { value, source: k in own ? source : 'default' }]));
  return {
    id, kind: 'telegram', label: id, enabled: true, state: 'running', needsOwner: false, people: 1, chats: 1, homeChat: null, reason: '',
    principals: [], chatRows: [], notes: [], view: { settings: source === 'channel' ? own : {}, effective } as Channel['view'], ...over,
  };
};
const read = (channels: readonly Channel[] | undefined, paused = false, reading = false) => openApps({ channels, paused, reading });
const said = (channels: readonly Channel[], paused = false) => read(channels, paused).open.map((a) => `${a.id} ${a.way}`);

describe('the chat apps still open to everyone', () => {
  it('direct messages open to anyone, set by the app or by the Bot', () => {
    expect(said([app('own', { dm_policy: 'open' })])).toEqual(['own direct']);
    expect(said([app('bot', { dm_policy: 'open' }, {}, 'bot')])).toEqual(['bot direct']);
  });

  it('any group chat; with both open, one line for the app', () => {
    expect(said([app('g', { group_mode: 'open' })])).toEqual(['g groups']);
    expect(said([app('both', { dm_policy: 'open', group_mode: 'open' })])).toEqual(['both direct']);
  });

  it('every closed way is silent', () => {
    for (const dm_policy of ['owner', 'allowlist', 'pairing']) {
      for (const group_mode of ['off', 'owner_approves', 'allowlist']) expect(read([app('c', { dm_policy, group_mode })])).toEqual({ open: [], unread: false });
    }
  });

  it('an app that is off, a paused Bot and an app limited to named chats let nobody new in', () => {
    const own = { dm_policy: 'open', group_mode: 'open' };
    expect(said([app('off', own, { enabled: false })])).toEqual([]);
    expect(said([app('paused', own)], true)).toEqual([]);
    expect(said([app('named', { ...own, allowed_chats: ['5151001'] })])).toEqual([]);
  });

  it('two open apps of one kind carry their names, one alone does not', () => {
    const open = { dm_policy: 'open' };
    expect(read([app('a', open), app('b', open), app('c')]).open.map((a) => a.label)).toEqual(['a', 'b']);
    expect(read([app('a', open), app('s', open, { kind: 'slack' })]).open.map((a) => a.label)).toEqual(['', '']);
  });

  it('an access that was not read is said, and nothing is said while the read is on its way', () => {
    expect(read(undefined)).toEqual({ open: [], unread: true });
    expect(read(undefined, false, true)).toEqual({ open: [], unread: false });
    expect(read([app('new', { group_mode: 'members_vote' })])).toEqual({ open: [], unread: true });
    expect(read([app('new', { dm_policy: 'friends' })])).toEqual({ open: [], unread: true });
  });
});
