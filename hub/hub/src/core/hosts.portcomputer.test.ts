// computerOfPortUrl: the one reader of buildPortUrl's host format (the terminal desktop and note hand-offs use it). It
// reads the computer only from the whole shape, on this Hub's proxy domain.
import { afterEach, describe, expect, it } from 'vitest';
import { buildPortUrl, computerOfPortUrl, setProxyDomain } from './hosts';

const P = '64f0ada000000000000000aa';
const C = '64f0ada000000000000000bb';
afterEach(() => setProxyDomain(null));

describe('computerOfPortUrl', () => {
  it('reads the computer id back from an address buildPortUrl made', () => {
    setProxyDomain('proxy.example.net');
    for (const [proto, port] of [['http', 8080], ['display', 1], ['terminal', 7681]] as const) {
      const url = buildPortUrl({ id: P } as never, { id: C, server_name: 'node-1' } as never, proto, port);
      expect(url).not.toBe('');
      expect(computerOfPortUrl(url), url).toBe(C);
      expect(computerOfPortUrl(url + '/path/x?y=1'), url).toBe(C);
    }
  });
  it('answers null for another scheme, a host that only begins like one, another domain or no URL', () => {
    setProxyDomain('proxy.example.net');
    const good = `https://${P}-${C}-http-80.node-1.proxy.example.net/`;
    expect(computerOfPortUrl(good)).toBe(C);
    expect(computerOfPortUrl(good.replace('https:', 'http:'))).toBeNull();
    // A valid prefix with a wrong remainder: no protocol/port, no server, another domain, an own port, a bad port.
    expect(computerOfPortUrl(`https://${P}-${C}-.proxy.example.net/`)).toBeNull();
    expect(computerOfPortUrl(`https://${P}-${C}-http-80.proxy.example.net/`)).toBeNull();
    expect(computerOfPortUrl(`https://${P}-${C}-http-80.node-1.evil.example/`)).toBeNull();
    expect(computerOfPortUrl(`https://${P}-${C}-http-80.node-1.proxy.example.net.evil.example/`)).toBeNull();
    expect(computerOfPortUrl(`https://${P}-${C}-http-80.node-1.proxy.example.net:8443/`)).toBeNull();
    expect(computerOfPortUrl(`https://${P}-${C}-http-0.node-1.proxy.example.net/`)).toBeNull();
    // Port 0 is a terminal's only (a new temporary terminal): read back, long and short label.
    expect(computerOfPortUrl(`https://${P}-${C}-terminal-0.node-1.proxy.example.net/?ephemeral=true`)).toBe(C);
    expect(computerOfPortUrl(`https://${P}-${C}-t-0.node-1.proxy.example.net/`)).toBe(C);
    expect(computerOfPortUrl(`https://${P}-${C}-http-99999.node-1.proxy.example.net/`)).toBeNull();
    expect(computerOfPortUrl(`https://u:p@${P}-${C}-http-80.node-1.proxy.example.net/`)).toBeNull();
    expect(computerOfPortUrl('not a url')).toBeNull();
    setProxyDomain('cloud.example');
    // The host is compared lowercased (the URL parser folds it); a bare project label or plain http is no address.
    expect(computerOfPortUrl(`https://${P.toUpperCase()}-${C}-x-80.n.cloud.example`)).toBe(C);
    expect(computerOfPortUrl(`https://${P}.node-1.cloud.example`)).toBeNull();
    expect(computerOfPortUrl(`http://${P}-${C}-x-80.node-1.cloud.example`)).toBeNull();
    setProxyDomain('proxy.example.net');
    expect(computerOfPortUrl('')).toBeNull();
    // No proxy domain known: no address on another domain is ours (the fixture build adds only its own cloud.example).
    setProxyDomain('');
    expect(computerOfPortUrl(good)).toBeNull();
  });
});
