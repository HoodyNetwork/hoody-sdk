// What people typed into the search on 29 December, word for word, and the place each sentence must lead to: among the first
// three hits, by the words a page keeps with its commands (page.ts `keywords`) and by its questions. A sentence about
// something the Hub does not have finds nothing. A new sentence goes in here first, then its word into the page.
import { describe, expect, it } from 'vitest';
import type { PageManifest } from '@kit/page';
import { pageFiles, readSrc, searchIndex } from '../../../scripts/search-index-gen';
import { isSentence, prepare, search, type Searchable } from './match';

const pages = Object.values(import.meta.glob<{ default: PageManifest }>('../../pages/*/page.ts', { eager: true })).map((m) => m.default);
const text = (p: PageManifest, key: string) => (p.strings as Record<string, string>)[key] ?? '';
const entries: Searchable[] = [
  ...pages.filter((p) => p.nav).map((p) => ({ kind: 'page' as const, label: text(p, p.title), to: p.path, keywords: `${p.id} ${text(p, p.nav!.label)}` })),
  ...pages.flatMap((p) => (p.commands ?? []).map((c) => ({ kind: 'command' as const, label: text(p, c.label), to: c.to ?? p.path, keywords: [p.id, ...(c.keywords ?? [])].join(' ') }))),
  ...searchIndex(pageFiles(), readSrc).flatMap((d) => {
    const p = pages.find((x) => x.id === d.page);
    return p ? [{ kind: d.kind, label: d.label, to: p.path + d.to, ...(d.under ? { under: d.under } : {}), body: d.words }] : [];
  }),
].map((e) => e as Searchable);
const ready = entries.map(prepare);
const first = (typed: string) => search(ready, typed, 3).map((e) => e.to ?? '');
const at = (to: string, place: string) => to === place || ['?', '#', '/'].some((x) => to.startsWith(place + x));

const TYPED: readonly (readonly [typed: string, place: string])[] = [
  ['why was I charged', '/billing'],
  ['Why was I charged 12 dollars?', '/billing'],
  ['charged', '/billing'],
  ['stop everything', '/ai/rules'],
  ['Stop everything the AI is doing right now', '/ai/rules'],
  ['stop agents', '/ai/rules'],
  ['run the little script again', '/scripts'],
  ['Run the little script again that I saved last week', '/scripts'],
  ['run my script', '/scripts'],
  ['reach my laptop at home', '/tunnels'],
  ['side by side', '/board'],
  ['fewer messages', '/notifications/learn'],
  // The roles were called Agents.
  ['agents', '/ai/agents'],
];

describe('a sentence in everyday words', () => {
  it.each(TYPED)('"%s" leads to %s', (typed, place) => {
    expect(first(typed).some((to) => at(to, place)), first(typed).join('  ')).toBe(true);
  });

  it.each(['who is the president of France', 'cook pasta with tomatoes tonight', 'book a flight to Paris for Monday', 'tell me a joke about cats'])('"%s" finds nothing', (typed) => {
    expect(first(typed)).toEqual([]);
  });

  // Small lists of their own, so that a page's changed words change nothing here.
  const find = (typed: string, list: readonly Searchable[]) => search(list.map(prepare), typed, 5).map((e) => e.to);
  const DOCS: readonly Searchable[] = [
    { kind: 'page', label: 'Domains', to: '/domains' },
    { kind: 'command', label: 'Connect OpenAI', to: '/models?connect=openai' },
    { kind: 'command', label: 'Connect Anthropic', to: '/models?connect=anthropic' },
    { kind: 'command', label: 'Invoices and details', to: '/billing?view=documents' },
    { kind: 'page', label: 'Vault', to: '/vault' },
    { kind: 'faq', label: 'Where are my passwords saved?', to: '/scripts#faq-saved' },
    { kind: 'faq', label: 'Can I export?', to: '/vault#faq-export', body: 'every saved password' },
    { kind: 'setting', label: 'Password length', to: '/vault?set=length' },
  ];

  it('a word nothing has does not empty the list', () => {
    expect(find('november invoice', DOCS)[0]).toBe('/billing?view=documents');
    expect(find('please the november invoice from yesterday', DOCS)[0]).toBe('/billing?view=documents');
    expect(find('november yesterday', DOCS)).toEqual([]);
  });

  it('what to do counts less than with what', () => {
    expect(find('connect my domain', DOCS)[0]).toBe('/domains');
  });

  it('a place comes before a question, since Enter opens the first row', () => {
    const got = find('my saved passwords', DOCS);
    expect(got[0]).toMatch(/^\/vault/);
    expect(got).toContain('/scripts#faq-saved');
  });

  it('lists one address once', () => {
    const all = search(ready, 'run my script', 50).slice(0, 5).map((e) => e.to);
    expect(new Set(all).size).toBe(all.length);
  });

  it('is told from a name', () => {
    expect(['billing', 'api keys', 'sign in', 'log out', 'why me', 'run my script'].map(isSentence)).toEqual([false, false, false, false, true, true]);
  });
});
