// What the search on top shows for a pasted link, an id or a server's name (pasted.ts): the thing, where it leads, and what is said when there is none.
import { describe, expect, it } from 'vitest';
import { whatText } from '@core';
import { makeT } from '@kit/strings';
import type { ShellComputer } from '../../context';
import strings from '../strings.en.json';
import { PASTE_ALL, PASTE_COPY, PASTE_OPEN, pastedOf, type Lists } from './pasted';

const PROJECT = '6a0000000000000000000002', ATLAS = 'c0a7150000000000000000a1', BOREALIS = 'c0a7150000000000000000b2', EMBER = 'c0a7150000000000000000e5';
const on = (id: string, name: string, host: string, server: string, project = PROJECT): ShellComputer => ({
  id, name, project, projectName: project === PROJECT ? 'Acme staging' : 'Home', ssh: `${name}.ssh.cloud.example`, running: true, state: 'running', place: 'Frankfurt, Germany',
  server: { name: server, host, id: host === 'fra-7' ? '5e0000000000000000000007' : '5e0000000000000000000012' },
}) as ShellComputer;
const LIST = [on(ATLAS, 'atlas', 'n12', 'Swift Otter', '6a0000000000000000000001'), on(BOREALIS, 'borealis', 'fra-7', 'Bright Lynx'), on(EMBER, 'ember', 'fra-7', 'Bright Lynx')];
const lists: Lists = { computers: LIST, realms: [{ id: '7e0000000000000000000009', name: 'Work' }], realmId: 'all', things: [], addresses: [], holders: { projects: [], servers: [], whole: true }, loading: false, more: false, mayAll: true, serves: () => true };
const t = makeT(strings);
const read = (text: string, more: Partial<Lists> = {}) => pastedOf(whatText(text, { origin: 'https://hoody.com', proxy: 'computers.hoody.com' }), { ...lists, ...more }, t);
const names = (text: string) => read(text)?.found.map((r) => r.name);
const link = (program: string) => `https://${PROJECT}-${BOREALIS}-${program}.fra-7.computers.hoody.com/`;

describe('what is found', () => {
  it.each([
    ['a computer id', BOREALIS, ['borealis']],
    ['a project id, with its computers', PROJECT, ['Project Acme staging', 'borealis', 'ember']],
    ['a server id, with its computers', '5e0000000000000000000007', ['Server Bright Lynx', 'borealis', 'ember']],
    ['the technical name of a server', 'fra-7', ['Server Bright Lynx', 'borealis', 'ember']],
    ['the beginning of it', 'fra-', ['Server Bright Lynx', 'borealis', 'ember']],
    ['the name of a server', 'bright lynx', ['Server Bright Lynx', 'borealis', 'ember']],
    ['the name of a project', 'Acme Staging', ['Project Acme staging', 'borealis', 'ember']],
    ['a realm id', '7e0000000000000000000009', ['Realm Work']],
    ['the link of a terminal', link('terminal-1'), ['Terminal of borealis', 'borealis']],
    ['the link of a port', link('http-3000'), ['Port 3000 on borealis', 'borealis']],
    ['an ssh command', 'ssh borealis.ssh.cloud.example', ['SSH access to borealis', 'borealis']],
  ])('%s', (_, text, found) => expect(names(text)).toEqual(found));

  it('a computer that has the name of a server stands first', () => {
    const same = { ...LIST[0]!, name: 'Bright Lynx' };
    expect(read('Bright Lynx', { computers: [same, LIST[1]!] })?.found.map((r) => r.id)).toEqual([`paste:computer:${ATLAS}`, 'paste:server:5e0000000000000000000007', `paste:computer:${BOREALIS}`]);
  });
  it('two servers on one host are two finds, each with a link of its own', () => {
    const FALCON = '5e0000000000000000000021', other = { ...LIST[2]!, server: { name: 'Calm Falcon', host: 'fra-7', id: FALCON } } as ShellComputer;
    const got = read('fra-7', { computers: [LIST[1]!, other] });
    expect(got?.found.map((r) => r.name)).toEqual(['Server Bright Lynx', 'Server Calm Falcon', 'borealis', 'ember']);
    expect(got?.found.slice(0, 2).map((r) => got.to.get(r.id))).toEqual(['/computers/servers?server=5e0000000000000000000007', '/computers/servers?server=' + FALCON]);
  });
  it('words stay a search: nothing of this section shows, and the names above leave the rest of the search on', () => {
    for (const text of ['why is my site down?', 'bright', 'borealis', 'docs', '']) expect(read(text), text).toBeNull();
    expect(read('fra-7')?.only).toBe(false);
    expect(read(BOREALIS)?.only).toBe(true);
    expect(read('ssh keys')).toBeNull();
    expect(read('ssh borealis')).toMatchObject({ only: false, copy: 'ssh borealis.ssh.cloud.example' });
  });
  it('a name that may be a word is marked: what the search finds itself stands above it; a technical name is none', () => {
    expect(read('Notes', { computers: [{ ...LIST[1]!, projectName: 'Notes' } as ShellComputer] })?.named).toBe(true);
    expect(read('bright lynx')?.named).toBe(true);
    for (const text of ['fra-7', 'fra-', BOREALIS, PROJECT]) expect(read(text)?.named, text).toBe(false);
  });
  it('a project and a server without a computer are found by their id and their link', () => {
    const holders = { projects: [{ id: '6a00000000000000000000aa', name: 'Empty' }], servers: [{ id: '5e00000000000000000000bb', name: 'Calm Falcon', host: 'sin-3' }], whole: true };
    const of = (text: string) => read(text, { holders })?.found.map((r) => r.name);
    for (const text of ['6a00000000000000000000aa', '6a00…00aa', '/api/v1/projects/6a00000000000000000000aa', '#/computers/projects?psel=Empty.00aa']) expect(of(text), text).toEqual(['Project Empty']);
    for (const text of ['5e00000000000000000000bb', '/api/v1/servers/5e00000000000000000000bb', '#/computers/servers?server=sin-3']) expect(of(text), text).toEqual(['Server Calm Falcon']);
  });
});

describe('where it leads', () => {
  it('a pasted path or command never comes out of it', () => {
    const p = read(`${link('terminal-1')}?cmd=reboot&shell=sh`)!;
    expect(p.to.get(p.found[0]!.id)).toBe('/board/open/borealis.00b2/terminal-1');
    expect(JSON.stringify([...p.to, p.open, p.copy])).not.toMatch(/reboot|shell/);
  });
  it('a stopped computer has no page to open', () => {
    const p = read(link('terminal-1'), { computers: [{ ...LIST[1]!, running: false, state: 'stopped' } as ShellComputer] })!;
    expect(p.ways.map((r) => r.id)).not.toContain(PASTE_OPEN);
    expect(p.to.get(p.found[0]!.id)).toBe('/computers?sel=borealis.0000000000b2&tab=programs');
  });
  it('the SSH command can be copied', () => {
    const p = read('ssh borealis.ssh.cloud.example')!;
    expect(p.copy).toBe('ssh borealis.ssh.cloud.example');
    expect(p.ways.map((r) => r.id)).toEqual([PASTE_COPY]);
  });
});

describe('what is said when nothing is found', () => {
  const GONE = 'c0a7150000000000000000ff';
  it('in all realms, in one realm, while the list is read, and when only a part of it was read', () => {
    expect(read(GONE)).toMatchObject({ found: [], ways: [], title: strings['find.p.noId'], only: true });
    const work = read(GONE, { realmId: '7e0000000000000000000009' })!;
    expect(work.title).toBe('Nothing found in Work with this ID');
    expect(work.ways.map((r) => r.id)).toEqual([PASTE_ALL]);
    expect(read(GONE, { loading: true })?.title).toBe(strings['find.p.reading']);
    expect(read(GONE, { more: true })?.title).toBe('Not among the first 3 computers');
  });
  it('waits for every list it compares, and does not call missing what it could not compare', () => {
    for (const more of [{ things: undefined }, { holders: undefined }]) expect(read(GONE, more)?.title).toBe(strings['find.p.reading']);
    expect(read(GONE, { unread: true })?.title).toBe(strings['find.p.unread']);
    for (const more of [{ things: null }, { holders: null }, { holders: { projects: [], servers: [], whole: false } }]) expect(read(GONE, more)?.title).toBe(strings['find.p.part']);
    expect(read('https://nobody.example/')?.title).toBe(strings['find.p.noLink']);
    expect(read('https://nobody.example/', { addresses: undefined })?.title).toBe(strings['find.p.reading']);
    expect(read('https://nobody.example/', { addresses: null })?.title).toBe(strings['find.p.part']);
  });
});
