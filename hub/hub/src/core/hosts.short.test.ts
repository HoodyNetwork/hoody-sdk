// The proxy serves two programs under a short name too: the terminal as `t`, Notifications as `n`. Only core knows it:
// an address is built with the short name where the long one would not fit a host label (63 characters), and whatever
// reads an address back says the program's own name for either form.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { aliasRowsOf } from './aliases';
import { buildPortUrl, computerOfPortUrl, hostSegment, maskAddress, openableAddress, programLabel, programName, programOf, programOfPortUrl, setProxyDomain, targetOfPortUrl } from './hosts';
import { readLink } from './linkRead';

const P = '5d1c0a9e3b7f2468ace13579';
const C = 'b2d4f6a8c0e1357924680ace';
const PROXY = 'proxy.example.net';
const T = { project: { id: P }, container: { id: C, server_name: 'node-1' } };
const at = (label: string, rest = '/'): string => `https://${P}-${C}-${label}.node-1.${PROXY}${rest}`;
const build = (program: string, n: number): string => buildPortUrl(T.project, T.container, program, n);

beforeEach(() => setProxyDomain(PROXY));
afterEach(() => setProxyDomain(null));

describe('building', () => {
  it('Notifications is `n` with real ids, whatever its number; the terminal is `t` from five digits on', () => {
    expect(`${build('notifications', 1)}/`).toBe(at('n-1'));
    expect(`${build('notifications', 1601)}/`).toBe(at('n-1601'));
    expect(`${build('terminal', 9999)}/`).toBe(at('terminal-9999'));
    expect(`${build('terminal', 15001)}/`).toBe(at('t-15001'));
  });
  it('a long name that fits stays; a program without a short name keeps its own', () => {
    expect(hostSegment('p', 'c', 'notifications', '1')).toBe('notifications');
    expect(hostSegment(P, C, 'workspaces', '10000')).toBe('workspaces');
    expect(hostSegment(P, C, 'constructor', '1')).toBe('constructor');
  });
});

describe('reading back', () => {
  it('the short name and the old long address are the same program of the same computer', () => {
    for (const label of ['n-1', 'notifications-1']) {
      expect(programOfPortUrl(at(label)), label).toEqual({ computer: C, program: 'notifications' });
      expect(computerOfPortUrl(at(label)), label).toBe(C);
      expect(targetOfPortUrl(at(label)), label).toEqual(T);
      expect(readLink(at(label), { proxy: PROXY, origin: '' }), label).toMatchObject({ family: 'kit', name: 'notifications', n: '1', project: P, computer: C });
      // Under another domain the shape still says what it is.
      expect(readLink(at(label), { proxy: 'other.example', origin: '' }), label).toMatchObject({ family: 'shaped', name: 'notifications' });
    }
    expect(programOfPortUrl(at('t-15001'))).toEqual({ computer: C, program: 'terminal' });
  });
  it('port 0 stays a terminal\'s only', () => {
    expect(programOfPortUrl(at('t-0'))).toEqual({ computer: C, program: 'terminal' });
    expect(programOfPortUrl(at('n-0'))).toBeNull();
  });
  it('the mask hides the ids and leaves the program', () => {
    expect(maskAddress(at('n-1'))).toBe(`https://5d1c…3579-b2d4…0ace-n-1.node-1.${PROXY}/`);
  });
  it('a login\'s place has the program\'s own name, and only the address the Hub builds is one', () => {
    expect(programOf(at('n-3'), T)).toBe('notifications-3');
    expect(programOf(at('t-15001'), T)).toBe('terminal-15001');
    expect(programOf(at('terminal-1'), T)).toBe('terminal-1');
    // An address someone wrote short by hand is its own origin: it keeps its label, so that a login goes to that origin.
    expect(programOf(at('t-1'), T)).toBe('t-1');
    // The long one is no address a browser finds: nothing is sent there.
    expect(programOf(at('notifications-3'), T)).toBeNull();
  });
  it('names and stored labels', () => {
    expect(['n', 't', 'notifications', 'files', 'constructor'].map(programName)).toEqual(['notifications', 'terminal', 'notifications', 'files', 'constructor']);
    expect(['n-3', 't-15001', 't-1', 'files-1'].map((l) => programLabel(l, C))).toEqual(['notifications-3', 'terminal-15001', 't-1', 'files-1']);
  });
  it('an alias the API names by the short name goes to the same program', () => {
    const row = (program: string) => ({ id: 'a1', alias: 'x', url: '', index: 1, program });
    expect(aliasRowsOf({ data: { aliases: [row('n'), row('notifications'), row('http')] } }).map((a) => a.program)).toEqual(['notifications', 'notifications', 'http']);
  });
});

describe('opening an old address', () => {
  it('a long label no browser finds becomes the one that opens, path and query kept; any other address stays as it is', () => {
    expect(openableAddress(at('notifications-1', '/x?display=2#a'))).toBe(at('n-1', '/x?display=2#a'));
    expect(openableAddress(at('terminal-15001'))).toBe(at('t-15001'));
    for (const same of [at('n-1'), at('files-1', '/a%20b'), at('terminal-1'), 'https://example.org/notifications-1', 'nope']) expect(openableAddress(same)).toBe(same);
  });
});
