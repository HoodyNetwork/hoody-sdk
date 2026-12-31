import { describe, expect, it } from 'vitest';
import { words } from '../../search/match';
import { askedComputer } from './named';

const places = new Set(words('Terminal shell console Desktop screen Files folder document Programs Storage Access Logs Settings'));
const starts = (list: readonly string[]) => (w: string) => list.some((x) => x.startsWith(w));
const names = ['2', 'mira', 'computer', 'server', 'atlas', 'granite', 'web'];
const pages = ['backup', 'open', 'trash', 'api', 'files', 'google', 'drive', 'csv'];
const ask = (typed: string) => askedComputer(typed, ['atlas', 'granite', 'web', 'web-1'].map((name) => ({ name })), {
  on: new Set(['auf']), places, thing: starts(names), called: (x) => ['atlas', 'granite', 'web 1', 'mira', '2 0 docs'].some((n) => n.startsWith(x)), any: starts([...pages, 'large', 'black']),
  together: (list) => list.every((w) => ['google', 'drive', 'files'].includes(w)),
});

describe('the computer the words name', () => {
  it('is a listed one by its whole name', () => {
    expect(ask('files on atlas')!.named.map((c) => c.name)).toEqual(['atlas']);
    expect(ask('web-1 terminal')!.named.map((c) => c.name)).toEqual(['web-1']);
    expect(ask('files on web')!.named.map((c) => c.name)).toEqual(['web']);
    // A space for the hyphen. A number after a name is part of it only where such a name is listed.
    expect(ask('files on web 1')!.named.map((c) => c.name)).toEqual(['web-1']);
    expect(ask('files on web 2')).toEqual({ named: [], missing: 'web 2', close: [] });
    expect(ask('cobweb 2 files on web')!.named.map((c) => c.name)).toEqual(['web']);
    expect(ask('files on atlas 2')!.named.map((c) => c.name)).toEqual(['atlas']);
  });
  it('is the one typed letter by letter where two differ only in a hyphen', () => {
    const two = [{ name: 'web-1' }, { name: 'web_1' }];
    const known = { on: new Set<string>(), places, thing: () => false, called: () => false, any: () => false, together: () => false };
    expect(askedComputer('files on web_1', two, known)!.named).toEqual([two[1]]);
    expect(askedComputer('files on web 1', two, known)!.named).toEqual(two);
  });
  it.each([['files on web-3', 'web-3', ['web-1']], ['web-3 files', 'web-3', ['web-1']], ['files in quokka', 'quokka', []], ['terminal on startup', 'startup', []], ['files auf quokka', 'quokka', []], ['terminal on gpt-5', 'gpt-5', []], ['files on graniet', 'graniet', ['granite']], ['atlas-2 terminal', 'atlas-2', []], ['files on “quokka”?', 'quokka', []], ['files on api', 'api', []]])('%s names one that is not listed', (typed, name, close) => {
    const asked = ask(typed)!;
    expect([asked.missing, asked.close.map((c) => c.name)]).toEqual([name, close]);
  });
  it.each(['utf-8 files', 'gpt-5 terminal', 'files sur quokka', 'files on gra', 'files on my computer', 'files of mira', 'files on google drive', 'large files', 'open files', 'why is the terminal black', 'terminal is frozen', 'terminal frozen', 'bash shell', 'files on my laptop', 'files on both computers', 'stuck on terminal', 'trash of files', 'files in trash', 'files on'])('%s names none', (typed) => {
    expect(ask(typed)).toEqual({ named: [], close: [] });
  });
  it.each(['atlas', 'why is atlas slow', 'invoices', ''])('"%s" asks for no place', (typed) => {
    expect(ask(typed)).toBeUndefined();
  });
});
