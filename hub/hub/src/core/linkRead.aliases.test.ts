// Vitest: the one section a Hub link in text leads to, the Aliases of one computer (pages/computers links.aliases). It comes through
// whole, or the link is what it was without it: the computer alone. Nothing else is kept beside what every page keeps.
import { describe, expect, it } from 'vitest';
import { links } from '../pages/computers/links';
import { computerHandle, computerSel, namesOneComputer } from './computer';
import { readLink } from './linkRead';

const ENV = { proxy: 'computers.cloud.test', origin: 'https://hub.cloud.test' };
const HUB = 'https://hub.cloud.test/auth/home';
const read = (path: string): string => (readLink(`${HUB}#${path}`, ENV)?.href ?? '').replace(`${HUB}#`, '');

const ATLAS = { id: 'c0a7150000000000aabbccdd', name: 'atlas' };
const SEL = computerSel(ATLAS);

describe("a link to a computer's Aliases", () => {
  it('comes through whole, as the Hub builds it', () => {
    expect(links.aliases(SEL)).toBe(`/computers?sel=${SEL}&tab=ports&at=aliases`);
    expect(read(links.aliases(SEL))).toBe(links.aliases(SEL));
    // In any order, and from every address that opens this Hub.
    expect(read(`/computers?at=aliases&tab=ports&sel=${SEL}`)).toBe(links.aliases(SEL));
    expect(readLink(`https://hub.cloud.test/auth/home.html#${links.aliases(SEL)}`, ENV)?.href).toBe(HUB + '#' + links.aliases(SEL));
  });

  it('a name with a space or in another script is a name', () => {
    for (const name of ['my box', 'бокс', 'a.b']) {
      const sel = computerSel({ ...ATLAS, name });
      const got = new URLSearchParams(read(links.aliases(sel)).split('?')[1]);
      expect([...got], name).toEqual([['sel', sel], ['tab', 'ports'], ['at', 'aliases']]);
    }
  });

  it('only for a computer that is named for certain: a link that could mean two leads to the choice between them, as before', () => {
    const handle = computerHandle(ATLAS);
    expect(namesOneComputer(handle)).toBe(false);
    for (const sel of [handle, 'atlas', '', ATLAS.id, `.${ATLAS.id.slice(-12)}`, `atlas.${ATLAS.id}`, SEL.toUpperCase(), `${SEL} `, `atlas\n.${ATLAS.id.slice(-12)}`, `${'x'.repeat(201)}.${ATLAS.id.slice(-12)}`]) {
      expect(read(links.aliases(sel)), JSON.stringify(sel)).not.toMatch(/tab=|at=/);
    }
    expect(read('/computers?tab=ports&at=aliases')).toBe('/computers');
  });

  it('half of it is none of it, and no other tab or section goes along', () => {
    const plain = `/computers?sel=${SEL}`;
    for (const rest of [
      'tab=ports', 'at=aliases', 'tab=ports&at=', 'tab=ports&at=ports', 'tab=ports&at=firewall', 'tab=network&at=aliases', 'tab=network&at=firewall', 'tab=desktop', 'tab=desktop&at=aliases',
      'tab=run&at=aliases', 'tab=Ports&at=aliases', 'tab=ports%20&at=aliases', 'tab=ports&at=aliases%20',
    ]) expect(read(`${plain}&${rest}`), rest).toBe(plain);
    // The first of two counts, as for every key.
    expect(read(`${plain}&tab=desktop&tab=ports&at=aliases`)).toBe(plain);
    expect(read(`/computers?sel=other&sel=${SEL}&tab=ports&at=aliases`)).toBe('/computers?sel=other');
  });

  it('only on the Computers page, written as the Hub writes it: a path the router could read as another page takes nothing along', () => {
    const query = `sel=${SEL}&tab=ports&at=aliases`;
    for (const page of [
      '/programs', '/board', '/files', '/bots', '/apps', '/computers/servers', '/computers/', '/Computers', '/%63omputers', '/computers/../board', '/x/../computers', '/computers%2F..%2Fboard', '/./computers',
    ]) expect(read(`${page}?${query}`), page).toBe(`${page}?sel=${SEL}`);
  });

  it('what acts beside it is gone', () => {
    const acts = 'alias=new&take=1&do=delete&new=1&get=1&open_realm=all&settings=voice&drawer=1&edit=1&add=x&connect=ssh&share=1&snapshots=1&q=words&view=x&state=y';
    expect(read(`${links.aliases(SEL)}&${acts}`)).toBe(links.aliases(SEL));
    expect(read(`/computers?${acts}&sel=${SEL}&tab=ports&at=aliases`)).toBe(links.aliases(SEL));
    expect(read(links.alias(SEL, 3000))).toBe(links.item(SEL));
  });

  it('every other link is what it was', () => {
    for (const [from, to] of [
      [links.ports(SEL), links.item(SEL)], [links.desktop(SEL), links.item(SEL)], [links.firewall(SEL), links.item(SEL)], [links.problems, '/computers'],
      ['/ai/c/s1?computer=h1&realm=r1&idend=b5c6d7e8f9a0', '/ai/c/s1?computer=h1&realm=r1&idend=b5c6d7e8f9a0'], ['/board?b=x&add=y', '/board?b=x'],
      ['/programs?tab=ports', '/programs'], ['/files?tab=transfers&path=%2Fx', '/files'], ['/billing?view=plans', '/billing'],
    ] as const) expect(read(from), from).toBe(to);
  });
});
