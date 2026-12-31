// Sentences of people who do not know a place's name: the place stands among the first three hits. By the words of everyday.ts
// together with what the pages say themselves.
import { describe, expect, it } from 'vitest';
import type { PageManifest } from '@kit/page';
import { pageFiles, readSrc, searchIndex } from '../../../scripts/search-index-gen';
import { everyday } from './everyday';
import { prepare, search, type Searchable } from './match';

const pages = Object.values(import.meta.glob<{ default: PageManifest }>('../../pages/*/page.ts', { eager: true })).map((m) => m.default);
const text = (p: PageManifest, key: string) => (p.strings as Record<string, string>)[key] ?? '';
const entries: Searchable[] = [
  ...pages.filter((p) => p.nav).map((p): Searchable => ({ kind: 'page', label: text(p, p.title), to: p.path, keywords: `${p.id} ${text(p, p.nav!.label)}` })),
  ...pages.flatMap((p) => (p.commands ?? []).map((c): Searchable => ({ kind: 'command', label: text(p, c.label), to: c.to ?? p.path, keywords: [p.id, ...(c.keywords ?? [])].join(' ') }))),
  ...searchIndex(pageFiles(), readSrc).flatMap((d): Searchable[] => {
    const p = pages.find((x) => x.id === d.page);
    return p ? [{ kind: d.kind, label: d.label, to: p.path + d.to, ...(d.under ? { under: d.under } : {}), body: d.words }] : [];
  }),
];
const ready = entries.map(prepare);
const at = (to: string, place: string) => to === place || ['?', '#', '/'].some((x) => to.startsWith(place + x));

const SAID: readonly (readonly [typed: string, ...places: string[]])[] = [
  ['let claude fix a bug in my code', '/ai'],
  ['I want to talk to the ai', '/ai'],
  ['use my chatgpt subscription here', '/ai/models', '/ai'],
  ['make the answers faster', '/ai/models'],
  ['nothing dangerous should run without asking me', '/ai/rules'],
  ['do this again every five minutes until it works', '/ai/auto/loops', '/schedules'],
  ['it should remember how I like my code', '/ai/knowledge/memory', '/ai/knowledge/instructions'],
  ['somebody who answers my telegram messages', '/bots'],
  ['a helper that watches things at night', '/bots'],
  ['interesting articles every morning', '/feed'],
  ['my machine is too slow', '/computers'],
  ['I need more disk space', '/computers', '/files'],
  ['go back to how it was yesterday', '/computers', '/logs'],
  ['put my docker container online', '/programs', '/domains'],
  ['keep my app running', '/programs'],
  ['send someone a big video', '/files'],
  ['where did my photos go', '/files'],
  ['run windows on it', '/vms'],
  ['open a website from another country', '/browsers', '/computers'],
  ['see everything on one screen', '/board'],
  ['my own web address', '/domains'],
  ['the certificate of my site is broken', '/domains'],
  ['show my local project to a client', '/tunnels', '/realms/new'],
  ['connect from my phone to home', '/tunnels'],
  ['too much junk in my inbox', '/mail'],
  ['somebody keeps writing to me, block him', '/mail/senders', '/mail'],
  ['write down an idea', '/notes'],
  ['keep my passwords safe', '/vault', '/account'],
  ['give a colleague access for a day', '/keys/shared', '/keys'],
  ['my program must log in to the api', '/keys', '/api'],
  ['I lost my phone with the codes', '/account'],
  ['who else is logged in', '/account'],
  ['keep work and private apart', '/realms/new', '/realms'],
  ['how much does all this cost me', '/billing'],
  ['receipt for my accountant', '/billing'],
  ['pay with bitcoin', '/billing'],
  ['I want my money back', '/support', '/billing'],
  ['talk to a real person', '/support'],
  ['it beeps all the time, make it quiet', '/notifications'],
  ['what happened while I was asleep', '/logs', '/notifications', '/feed'],
  ['do it every monday morning', '/schedules', '/ai/auto'],
  ['call a small function by url', '/scripts'],
  ['earn something by inviting friends', '/referrals'],
];

describe('a sentence of someone who does not know the name', () => {
  it.each(SAID)('"%s" leads to %s', (typed, ...places) => {
    const found = search(ready, typed, 3).map((e) => e.to ?? '');
    expect(found.some((to) => places.some((p) => at(to, p))), found.join('  ')).toBe(true);
  });

  it.each([
    ['¿Dónde están mis facturas?', '/billing'], ['quiero cambiar mi contraseña', '/account', '/vault'],
    ['mon serveur est trop lent', '/computers'], ['partager un dossier avec un ami', '/files', '/keys/shared'],
    ['wo sind meine Rechnungen', '/billing'], ['ich möchte eine Datei hochladen', '/files'], ['mein Rechner ist langsam', '/computers'],
    ['como cancelar minha assinatura', '/ai/models', '/billing'], ['voglio il rimborso', '/support'],
    ['şifremi değiştirmek istiyorum', '/account', '/vault'], ['saya mau bayar tagihan', '/billing'],
    ['パスワードを変更したい', '/account', '/vault'], ['환불 받고 싶어요', '/support'], ['我想下载文件', '/files'], ['أريد دفع الفاتورة', '/billing'],
  ])('"%s" in another language leads to %s', (typed, ...places) => {
    const found = search(ready, typed, 3).map((e) => e.to ?? '');
    expect(found.some((to) => places.some((p) => at(to, p))), found.join('  ')).toBe(true);
  });

  it('a sentence in words nobody knows leads nowhere', () => {
    expect(search(ready, 'zwolf gelbe Quallen tanzen', 3)).toEqual([]);
  });

  it('a question typed as it stands on its page comes first', () => {
    const questions = ready.filter((p) => p.item.kind === 'faq' && p.labelWords.length > 3);
    expect(questions.length).toBeGreaterThan(100);
    const missed = questions.filter((p) => prepare(search(ready, p.item.label, 1)[0]!).label !== p.label).map((p) => p.item.label);
    expect(missed).toEqual([]);
  });

  it('a typed name never finds a place by its everyday words alone', () => {
    const list = [prepare({ kind: 'page', label: 'Support', to: '/support' })];
    expect(everyday('/support')).toContain('refund');
    expect(search(list, 'human', 3)).toEqual([]);
    expect(search(list, 'I want a refund', 3)).toHaveLength(1);
  });
});
