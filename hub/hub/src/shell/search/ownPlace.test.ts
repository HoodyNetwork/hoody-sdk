// Every "New …" and every place typed by its own name leads there first, on the web and in the terminal: both search with this
// matcher over the same pages (shell/CommandPalette.tsx, term/shell/Palette.tsx). What the shell itself adds has its own test.
import { describe, expect, it } from 'vitest';
import type { PageManifest } from '@kit/page';
import { pageFiles, readSrc, searchIndex } from '../../../scripts/search-index-gen';
import areaStrings from '../areas.strings.en.json';
import shellStrings from '../strings.en.json';
import { prepare, search, type Searchable } from './match';

const pages = Object.values(import.meta.glob<{ default: PageManifest }>('../../pages/*/page.ts', { eager: true })).map((m) => m.default);
const text = (p: PageManifest, key: string) => (p.strings as Record<string, string>)[key] ?? '';
const navs = pages.filter((p) => p.nav);
const commands = pages.flatMap((p) => (p.commands ?? []).map((c): Searchable => ({ kind: 'command', label: text(p, c.label), to: c.to ?? p.path, keywords: [p.id, ...(c.keywords ?? [])].join(' ') })));
// The shell's own New computer, as both searches add it.
const newComputer: Searchable = { kind: 'command', label: shellStrings['top.getComputer'], to: '/computers?get=1', keywords: 'new create add rent buy' };
const entries: Searchable[] = [
  newComputer,
  ...navs.map((p): Searchable => ({ kind: 'page', label: text(p, p.title), to: p.path, keywords: `${p.id} ${text(p, p.nav!.label)}`, also: text(p, p.nav!.label) })),
  ...commands,
  ...searchIndex(pageFiles(), readSrc).flatMap((d): Searchable[] => {
    const p = pages.find((x) => x.id === d.page);
    return p ? [{ kind: d.kind, label: d.label, to: p.path + d.to, ...(d.under ? { under: d.under } : {}), body: d.words }] : [];
  }),
];
const ready = entries.map(prepare);
const first = (typed: string) => search(ready, typed)[0];
const at = (to: string | undefined, place: string) => to === place || ['?', '#', '/'].some((x) => (to ?? '').startsWith(place + x));

/** As a person types it: small letters. */
const typed = (s: string) => s.toLowerCase();
const makes = [newComputer, ...commands].filter((c) => /^(new|create|add|write)\b/i.test(c.label));

/** What leads elsewhere, all of it at once: `typed -> what came first`. */
const astray = (list: readonly (readonly [say: string, right: (hit: Searchable | undefined) => boolean])[]) =>
  list.filter(([say, right]) => !right(first(say))).map(([say]) => `${say} -> ${first(say)?.label} (${first(say)?.to})`).join('; ');

/** What a person says, and the place it means: the menu's own words for what one can make, and what people call it. */
const SAID: readonly (readonly [say: string, path: string])[] = [
  ['new board', '/board?new=1'], ['new computer', '/computers?get=1'], ['new vm', '/vms?new=1'], ['new address', '/domains?add=1'], ['new realm', '/realms/new'],
  ['new browser', '/browsers?win=start'], ['new workflow', '/ai/auto/workflows?win=new-workflow'], ['new schedule', '/schedules?edit=new'], ['new feed', '/feed?begin=1'],
  ['new role', '/ai/agents?new=1'], ['new key', '/keys?new=1'], ['new ticket', '/support?new=1'], ['new chat', '/ai/new'], ['new agent chat', '/ai/new'], ['new agent', '/ai/new'], ['new bot', '/bots?drawer=new'],
  ['new note', '/notes?new=1'], ['new script', '/scripts/new'], ['new domain', '/domains/new'], ['new email', '/mail'], ['new folder', '/files?new=folder'], ['new tunnel', '/tunnels?setup=new'],
  ['connect a device', '/tunnels?setup=new'], ['new app', '/apps'], ['web addresses', '/domains'], ['new server', '/computers?get=1'], ['home', '/overview'], ['ai & bots', '/overview'],
];

describe('a place typed by its name is the first hit', () => {
  it('every command that makes something', () => {
    expect(astray(makes.map((c) => [typed(c.label), (h) => h?.to === c.to]))).toBe('');
  });
  it('every page, by its title and by its name in the menu', () => {
    expect(astray(navs.flatMap((p) => [typed(text(p, p.title)), typed(text(p, p.nav!.label))].map((say) => [say, (h: Searchable | undefined) => at(h?.to, p.path)] as const)))).toBe('');
  });
  it('every New ... of the menu has its place in the list below', () => {
    const says = new Set(SAID.map(([say]) => say));
    // `fresh` names the sign of a chat with something unread: nothing a person makes.
    const { fresh: _sign, ...menu } = areaStrings;
    expect(Object.values(menu).filter((x) => /^new /i.test(x) && !x.includes('{{')).map(typed).filter((x) => !says.has(x)).join('; ')).toBe('');
  });
  it('chats: their list, not a setting about them', () => {
    expect(first('chats')?.to).toBe('/ai');
  });
  it('ssh key: one of the two places that have it', () => {
    expect(['/keys/ssh', '/account?section=ssh']).toContain(first('ssh key')?.to);
  });
  it('what people say', () => {
    expect(astray(SAID.map(([say, path]) => [say, (h) => at(h?.to, path)]))).toBe('');
  });
});
