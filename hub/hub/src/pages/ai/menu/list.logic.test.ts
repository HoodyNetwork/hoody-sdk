import { describe, expect, it } from 'vitest';
import { ageOf, FOLDER_MAX, matches, mix, providerOf, RECENT_MAX, RECENT_MIN, sortChats, stay, talkState, type MenuBot, type MenuChat } from './list.logic';

let n = 0;
const chat = (o: Partial<MenuChat['row']>, computer = 'c1'): MenuChat => {
  const sid = 's' + ++n;
  const row = { key: 'global/' + sid, sid, realm: 'global', title: sid, cwd: '/home/ada/projects/my-app', at: 1000 - n, claude: false, group: 'today', mark: null, ...o } as MenuChat['row'];
  return { id: computer + '|' + row.key, row, computer, computerName: computer, href: '/ai/c/' + sid };
};
const none = () => false;
const DAY = 86_400_000;
const NOW = 100 * DAY;
const bot = (key: string, o: Partial<MenuBot> = {}): MenuBot => ({ key, name: key, href: '/bots?sel=' + key, computer: 'c1', computerName: 'c1', role: '', ask: '', at: NOW - 1000, waiting: false, running: false, ...o });
const opts = (o: Partial<Parameters<typeof mix>[2]> = {}) => ({ pinned: none, show: 'all' as const, botOf: (c: MenuChat) => c.row.origin?.botId ?? '', now: NOW, ...o });
const names = (l: { bot?: MenuBot; chat?: MenuChat }[]) => l.map((x) => x.bot?.name ?? x.chat?.row.title);
const by = (botId: string) => ({ origin: { botId, uid: 'u', realm: 'global', ref: 'r' } });

describe('Bots and agents in one list', () => {
  it('an agent carries the mark of its program or model, and none that is only guessed', () => {
    const p = (o: Partial<MenuChat['row']>) => providerOf(chat(o).row);
    expect([p({ claude: true, model: 'openai/x' }), p({ agy: true }), p({ model: 'openai/gpt-5' }), p({ model: 'hoody-ai/hoody-free' }), p({ model: 'mine/x' }), p({})])
      .toEqual(['claude', 'google', 'openai', 'hoody', 'other', 'other']);
  });
  it('stand once each, by what matters, then by the last word', () => {
    const m = mix([chat({ title: 'a', at: NOW - 5 }), chat({ title: 'w', at: NOW - 9, mark: 'running' })], [bot('b', { at: NOW - 3 }), bot('c', { at: NOW - 7 }), bot('n', { waiting: true })], opts());
    expect([names(m.needs), names(m.working), names(m.recent)]).toEqual([['n'], ['w'], ['b', 'a', 'c']]);
  });
  it('an agent a Bot started stands under it, and what it waits for counts for the Bot', () => {
    const m = mix([chat({ ...by('b'), group: 'needs' }), chat({ ...by('gone'), title: 'x' })], [bot('b')], opts());
    expect([names(m.needs), m.needs[0]!.kids.length, names(m.recent)]).toEqual([['b'], 1, ['x']]);
  });
  it('a Bot that stands above the list is left out of it while it rests, never while it waits or works', () => {
    const m = mix([chat({ ...by('k'), group: 'needs' })], [bot('r'), bot('n', { waiting: true }), bot('w', { running: true }), bot('k')], opts({ onTop: (x) => !!x.bot && talkState(x) === 'rest' }));
    expect([names(m.needs).sort(), names(m.working), names([...m.pinned, ...m.recent, ...m.older])]).toEqual([['k', 'n'], ['w'], []]);
  });
  it('Bots shows Bots only, Agents shows every agent by itself', () => {
    const list = [chat({ ...by('b'), title: 'k' }), chat({ title: 'a' })];
    expect(names(mix(list, [bot('b')], opts({ show: 'bots' })).recent)).toEqual(['b']);
    expect(names(mix(list, [bot('b')], opts({ show: 'agents' })).recent)).toEqual(['k', 'a']);
  });
  it('keeps the order on screen under the pointer, with the new state, until someone comes or goes', () => {
    const before = mix([], [bot('a', { at: NOW - 1 }), bot('b', { at: NOW - 2 })], opts());
    const after = mix([], [bot('a', { at: NOW - 1 }), bot('b', { waiting: true })], opts());
    const kept = stay(before, after);
    expect([names(kept.recent), kept.recent[1]!.bot!.waiting, names(kept.needs)]).toEqual([['a', 'b'], true, []]);
    // One that is new waits, one that is gone keeps its row; an older one joins at the end, and an open one counts at once.
    const more = mix([], [bot('b', { waiting: true }), bot('c', { at: NOW })], opts());
    expect([names(stay(before, more).recent), names(stay(before, more).older)]).toEqual([['a', 'b'], []]);
    const page = mix([], [bot('a', { at: NOW - 1 }), bot('b', { at: NOW - 2 }), bot('c', { at: NOW - 9 })], opts());
    expect([names(stay(before, page).recent), names(stay(before, page).older)]).toEqual([['a', 'b'], ['c']]);
    expect(stay(before, more, (x) => x.bot?.name === 'c')).toBe(more);
    expect(stay(mix([], [], opts()), more)).toBe(more);
    // Only a working one stood there: the chats that come below it move nothing, and none stands twice.
    const busy = mix([], [bot('a', { tasks: 1 })], opts());
    const loaded = mix([], [bot('a', { at: NOW }), bot('b', { at: NOW - 2 })], opts());
    expect([names(stay(busy, loaded).working), names(stay(busy, loaded).recent)]).toEqual([['a'], ['b']]);
  });
  it('folds the old and loses none; a new Bot stays in sight', () => {
    const list = [...Array.from({ length: RECENT_MAX + 2 }, (_, i) => bot('b' + i)), ...Array.from({ length: 3 }, (_, i) => bot('old' + i, { at: NOW - 30 * DAY }))];
    const m = mix([], list, opts());
    expect([m.recent.length, m.older.length]).toEqual([RECENT_MAX, 5]);
    expect(names(mix([], [...list.slice(0, RECENT_MIN), ...list.slice(-3), bot('new', { at: null })], opts()).recent)).toContain('new');
  });
});

describe('the chats in the menu', () => {
  it('stand once each: waiting, working, pinned, then by folder', () => {
    const list = [chat({ group: 'needs' }), chat({ mark: 'running' }), chat({}), chat({})];
    const pin = list[2]!.id;
    const s = sortChats(list, (id) => id === pin, 'Home');
    expect([s.needs.length, s.working.length, s.pinned.length, s.folders.length, s.folders[0]!.recent.length]).toEqual([1, 1, 1, 1, 1]);
  });
  it('a waiting chat that is pinned stands under Needs you only', () => {
    const s = sortChats([chat({ group: 'needs' })], () => true, 'Home');
    expect([s.needs.length, s.pinned.length]).toEqual([1, 0]);
  });
  it('folds what is older than a week and what is too many, and loses none', () => {
    const list = [...Array.from({ length: FOLDER_MAX + 3 }, () => chat({})), chat({ group: 'older' })];
    const [f] = sortChats(list, none, 'Home').folders;
    expect([f!.recent.length, f!.older.length]).toEqual([FOLDER_MAX, 4]);
  });
  it('shows the newest of a folder that has old chats only', () => {
    const [f] = sortChats(Array.from({ length: 5 }, () => chat({ group: 'older' })), none, 'Home').folders;
    expect([f!.recent.length, f!.older.length]).toEqual([2, 3]);
  });
  it('the home folder and no folder are one; folders of one name carry the one above', () => {
    const s = sortChats([chat({ cwd: '' }), chat({ cwd: '/home/ada' }), chat({ cwd: '/srv/a/web' }), chat({ cwd: '/srv/b/web' })], none, 'Home');
    expect(s.folders.map((f) => f.name)).toEqual(['Home', 'a/web', 'b/web']);
  });
  it('the same folder on two computers is two', () => {
    expect(sortChats([chat({}), chat({}, 'c2')], none, 'Home').folders).toHaveLength(2);
  });
  it('searches every word, in any field', () => {
    expect(matches('sign app', 'Fix the sign-up tests', undefined, '/srv/my-app')).toBe(true);
    expect(matches('sign mail', 'Fix the sign-up tests', '/srv/my-app')).toBe(false);
  });
  it('says an age in its largest unit', () => {
    const now = 10 * 86_400_000;
    expect([ageOf(now - 5, now), ageOf(now - 120_000, now), ageOf(now - 3 * 3_600_000, now), ageOf(0, now), ageOf(null, now)])
      .toEqual(['now', '2m', '3h', '10d', null]);
  });
});
