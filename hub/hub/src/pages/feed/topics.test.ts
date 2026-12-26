// What the first question of a new Feed may name: things that are there, and nothing hidden, private or of a Bot's own.
import { describe, expect, it } from 'vitest';
import type { AliasRow, ChatSession } from '@core';
import { folderOf, topicsOf, type Found } from './topics';

const chat = (cwd: string, lastAt: number | null, more: Partial<ChatSession> = {}): ChatSession => ({ id: `${cwd}@${lastAt}`, realm: 'r1', cwd, startedAt: 1, lastAt, claude: false, pendingGate: false, origin: null, ...more });
const alias = (url: string, program?: string): AliasRow => ({ id: url, name: url, url, port: 3000, createdAt: '', ...(program ? { program } : {}) });
const found = (more: Partial<Found>): Found => ({ chats: [], addresses: [], bots: [], ...more });
const names = (more: Partial<Found>): string[] => topicsOf(found(more)).map((t) => t.name);

describe('a folder a chat worked in', () => {
  it.each([
    ['/home/user/candle-shop', 'candle-shop'],
    ['/home/user/work/spring market/', 'spring market'],
    ['/srv/site', 'site'],
    ['/root/site', 'site'],
  ])('%s can be a topic', (cwd, name) => { expect(folderOf(cwd)).toEqual({ name, path: cwd.replace(/\/$/, '') }); });
  it.each(['', 'candle-shop', '/', '/home', '/home/user', '/home/user/', '/root', '/srv'])('%s is no project', (cwd) => { expect(folderOf(cwd)).toBeNull(); });
  it.each([
    '/home/user/.config', '/home/user/.config/tool', '/home/user/site/node_modules', '/home/user/site/node_modules/left-pad', '/home/user/site/dist',
    '/home/user/api-keys', '/home/user/Secrets/site', '/home/user/my-passwords', '/home/user/credentials',
  ])('%s is never offered', (cwd) => { expect(folderOf(cwd)).toBeNull(); });
});

describe('what is offered', () => {
  it('the folder used last comes first, each one once, with its latest day', () => {
    const chats = [chat('/home/user/a', 10), chat('/home/user/b', 30), chat('/home/user/a/', 20)];
    expect(topicsOf(found({ chats }))).toEqual([{ kind: 'folder', name: 'b', path: '/home/user/b', at: 30 }, { kind: 'folder', name: 'a', path: '/home/user/a', at: 20 }]);
  });
  it('a chat that has not answered yet counts from its beginning', () => {
    expect(topicsOf(found({ chats: [chat('/home/user/a', null, { startedAt: 7 })] }))).toEqual([{ kind: 'folder', name: 'a', path: '/home/user/a', at: 7 }]);
  });
  it('the folder of a Bot’s own chats is not offered', () => {
    expect(names({ chats: [chat('/home/user/bots/scout', 1, { origin: { botId: 'scout', uid: 'u', realm: 'r1' } })] })).toEqual([]);
  });
  it('an address as people type it; not a program’s link, not a private name, not one that cannot be read', () => {
    const addresses = [alias('https://desk.hoody.link/', 'terminal'), alias('https://my-secret.hoody.link/', 'http'), alias('nothing'), alias('https://candles.hoody.link/', 'http'), alias('https://older.hoody.link/')];
    expect(names({ addresses })).toEqual(['candles.hoody.link', 'older.hoody.link']);
  });
  it('three at most: two folders, an address, and what is left over fills the room', () => {
    const chats = ['a', 'b', 'c', 'd'].map((n, i) => chat(`/home/user/${n}`, 100 - i));
    const addresses = [alias('https://x.hoody.link/'), alias('https://y.hoody.link/')];
    const bots = [{ id: 'one', name: 'One' }, { id: 'two', name: 'Two' }];
    expect(names({ chats, addresses, bots })).toEqual(['a', 'b', 'x.hoody.link']);
    expect(names({ chats: chats.slice(0, 1), addresses, bots })).toEqual(['a', 'x.hoody.link', 'One']);
    expect(names({ chats })).toEqual(['a', 'b', 'c']);
    expect(names({ bots })).toEqual(['One', 'Two']);
    expect(names({})).toEqual([]);
  });
});
