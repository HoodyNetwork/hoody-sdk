// Vitest: a link in text to a computer's list of websites open to everyone (pages/computers links.openSites). It comes through whole, with
// a port number or without one, or the link is what it was without it: the computer alone. Nothing that acts goes along.
import { describe, expect, it } from 'vitest';
import { links } from '../pages/computers/links';
import { computerHandle, computerSel } from './computer';
import { readLink } from './linkRead';

const ENV = { proxy: 'computers.cloud.test', origin: 'https://hub.cloud.test' };
const HUB = 'https://hub.cloud.test/auth/home';
const read = (path: string): string => (readLink(`${HUB}#${path}`, ENV)?.href ?? '').replace(`${HUB}#`, '');
const ATLAS = { id: 'c0a7150000000000aabbccdd', name: 'atlas' };
const SEL = computerSel(ATLAS);
const PLAIN = `/computers?sel=${SEL}`;

describe("a link to a computer's websites open to everyone", () => {
  it('comes through whole, with a port and without one', () => {
    expect(links.openSites(SEL)).toBe(`${PLAIN}&tab=permissions&at=open`);
    expect(links.openSites(SEL, 8080)).toBe(`${PLAIN}&tab=permissions&at=open&port=8080`);
    expect(read(links.openSites(SEL))).toBe(links.openSites(SEL));
    expect(read(links.openSites(SEL, 8080))).toBe(links.openSites(SEL, 8080));
    expect(read(`/computers?port=8080&at=open&tab=permissions&sel=${SEL}`)).toBe(links.openSites(SEL, 8080));
  });

  it('a port that is no port number is left out', () => {
    for (const port of ['', '0', '65536', '080', '80.5', '-1', 'web', '8080-8090', '8080%20']) expect(read(`${links.openSites(SEL)}&port=${port}`), port).toBe(links.openSites(SEL));
  });

  it('half of it is none of it, a port goes with no other place, and what acts beside it is gone', () => {
    for (const rest of ['tab=permissions', 'at=open', 'tab=ports&at=open', 'tab=permissions&at=aliases', 'port=8080', 'tab=permissions&port=8080']) expect(read(`${PLAIN}&${rest}`), rest).toBe(PLAIN);
    expect(read(`${links.aliases(SEL)}&port=8080`)).toBe(links.aliases(SEL));
    expect(read(`${links.openSites(SEL, 8080)}&alias=new&take=1&do=save&new=1&open_realm=all`)).toBe(links.openSites(SEL, 8080));
  });

  it('only for a computer that is named for certain, on the Computers page', () => {
    for (const sel of [computerHandle(ATLAS), 'atlas', '', ATLAS.id]) expect(read(links.openSites(sel, 8080)), sel).not.toMatch(/tab=|at=|port=/);
    expect(read(`/board?sel=${SEL}&tab=permissions&at=open&port=8080`)).toBe(`/board?sel=${SEL}`);
  });
});
