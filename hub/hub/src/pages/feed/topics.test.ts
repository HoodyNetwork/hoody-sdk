// Recent work and examples for just the Bot that asks.
import { describe, expect, it } from 'vitest';
import type { ChatSession } from '@core';
import en from './parts/First.strings.en.json';
import { folderOf, topicsOf, type Found } from './topics';

const chat = (cwd: string, lastAt: number | null, more: Partial<ChatSession> = {}): ChatSession => ({ id: `${cwd}@${lastAt}`, realm: 'r1', cwd, startedAt: 1, lastAt, claude: false, pendingGate: false, origin: null, ...more });
const found = (more: Partial<Found>): Found => ({ chats: [], feeds: [], bot: '', now: 100, t: (key) => en[key], ...more });
const asked = (botId: string, name: string, at: number): ChatSession =>
  chat('/home/user/bot', at, { name, origin: { botId, uid: 'u', realm: 'r1' } });
const names = (more: Partial<Found>): string[] => topicsOf(found(more)).map((t) => t.name);

describe('a folder a chat worked in', () => {
  it.each([
    ['/home/user/my-cli', 'my-cli'],
    ['/home/user/work/docs site/', 'docs site'],
    ['/srv/site', 'site'],
    ['/root/site', 'site'],
  ])('%s can be a topic', (cwd, name) => { expect(folderOf(cwd)).toEqual({ name, path: cwd.replace(/\/$/, '') }); });
  it.each(['', 'my-cli', '/','/home', '/home/user', '/home/user/', '/root', '/srv'])('%s is no project', (cwd) => { expect(folderOf(cwd)).toBeNull(); });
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
  it('offers only named chats of this Bot, newest first, then its examples and personal folders', () => {
    const bot = 'site-guard';
    const chats = [
      asked(bot, 'Review tokens', 10), asked('other', 'Sort mail', 75), asked(bot, ' review TOKENS ', 5),
      { ...asked(bot, ' ', 90), firstMessage: 'Never shown' }, chat('/home/user/code', 95),
    ];
    expect(names({ bot, chats })).toEqual(['Review tokens', en.down, 'code']);
    expect(names({ bot, chats: [...chats, asked(bot, 'Newest', 50)] })).toEqual(['Newest', 'Review tokens', en.down]);
  });
  it('accepts 30 days but excludes 31 days and unknown dates for both kinds of chat', () => {
    const day = 86_400_000;
    const chats = [
      asked('scout', 'By a clock ahead', day * 32 + 60_000), asked('scout', 'Old', day), chat('/home/user/old', day), chat('/home/user/missing', null, { startedAt: null }),
      asked('scout', 'Recent', day * 2), chat('/home/user/new', day * 2),
    ];
    expect(names({ chats, now: 32 * day, bot: 'scout' })).toEqual(['By a clock ahead', 'Recent', 'new']);
  });
  it('skips whole Feed names, first goal lines, folder paths and duplicates, including translated examples', () => {
    const bot = 'website-builder';
    const feeds = [{ name: '  BLOG ', goal: ' Docs \nTools', folder: ' /HOME/user/old/ ' }, { name: en.tool.toUpperCase(), goal: '', folder: '' }];
    const chats = [asked(bot, 'blog', 90), asked(bot, 'docs', 60), chat('/home/user/old', 54), chat('/srv/blog', 42), chat('/srv/Tools', 15), chat('/tmp2/tools', 7)];
    expect(names({ bot, chats, feeds })).toEqual([en.docs, en.launch, 'Tools']);
    expect(names({ bot, chats, feeds, t: () => ' Blog ' })).toEqual(['Tools']);
  });
  it('matches complete slugs and their numbered copies only', () => {
    for (const bot of ['project-remix', 'project-remix-2', 'project-remix-30']) expect(names({ bot })).toEqual([en.ship, en.issues]);
    for (const bot of ['', 'personal', 'website-builder-1', 'site-guard-copy', 'constructor']) expect(names({ bot })).toEqual([]);
  });
  // The ready-made Bots there are today. One that comes later without examples of its own has just the open field.
  it.each([
    'backup-keeper', 'daily-desk', 'invoice-desk', 'meeting-notes', 'morning-brief', 'page-watch', 'school-digest', 'second-brain',
    'server-caretaker', 'site-guard', 'website-builder',
  ])('has an example for %s', (bot) => {
    expect(names({ bot }).length).toBeGreaterThan(0);
  });
});
