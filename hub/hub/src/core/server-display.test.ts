import { describe, expect, it } from 'vitest';
import { computerPlace, computerPresentation, computerServers, rentalPresentation, savedServerName, serverDisplay, serverDisplays, subscriptionPresentation } from './server-display';
import { routingNode } from './hosts';

const id = '0112233445566778899aabbc';
const host = 'paid-aabbccddeeff001122334455';
const design = { server_id: id, server_name: 'node-den-1', subserver_name: host, server: { id, name: 'node-den-1', city: 'Denver',
  paid_subserver: true, specs: { cpu_cores: 6, ram_gb: 16 } } };

describe('server display and routing', () => {
  it('accepts saved Unicode spelling and counts code points', () => {
    for (const x of ['Bright Lynx', 'Denver Lab', 'हिन्दी', 'مختبر', '𐐀'.repeat(48),
      'Ha‘ena Lab', 'O‘zbek Lab', 'ᠮ\u180eᠠ', '漢\u{e0100}', 'Free-Swift-Fox-Abc-Ca-001 Lab',
      ...Array.from({ length: 14 }, (_, i) => '漢' + String.fromCodePoint(0xfe00 + i))]) expect(savedServerName(x)).toBe(x);
    for (const x of [null, {}, 0, true, '  ', 'x'.repeat(49), 'A\n', 'Lab\u202E', 'Free-Swift-Fox-Abc-Ca-001',
      'A\u200b', '#ff001122', 'free-amber-hawk-abc-fi-001', host, host.toUpperCase(), 'Ｐａｉｄ-１２３４', 'Lab ' + id]) {
      expect(savedServerName(x)).toBe('');
    }
  });

  it('accepts either wire shape, rejects conflicting rows and never changes the routing node', () => {
    const named = { ...design, server_display_name: 'Bright Lynx' };
    expect(computerPlace(named)).toBe('Denver · Bright Lynx');
    expect(computerPlace({ ...design, server: { ...design.server, display_name: 'Bright Lynx' } })).toBe('Denver · Bright Lynx');
    for (const server of [{ ...design.server, display_name: 'Other' }, { ...design.server, id: 'other' }]) {
      expect(computerPlace({ ...named, server })).toBe('Paid · Denver · 6\u00a0vCPU · 16\u00a0GB');
    }
    expect(routingNode(named)).toBe('node-den-1');
  });

  it('uses known old-API facts once, without turning a routing or subscription reference into a name', () => {
    const sub = { server_id: id, server_name: host, plan: { title: 'Large', resources: { cpu_cores: 6, ram_gb: 16 } }, region: { city: 'Denver' } };
    expect(serverDisplay(subscriptionPresentation(sub))).toMatchObject({ label: 'Large · Denver · 6\u00a0vCPU · 16\u00a0GB', includesCity: true, includesSize: true, includesPlan: true });
    expect(serverDisplay(computerPresentation(design)).label).toBe('Paid · Denver · 6\u00a0vCPU · 16\u00a0GB');
    expect(serverDisplay(rentalPresentation({ id: 'rent', server: { id, name: host, city: 'Falkenstein', is_vm: false } })).label).toBe('Dedicated · Falkenstein');
    expect(serverDisplay({ plan: host, city: '#ffaa22', cpu: 0, ram: -1 }).label).toBe('Server');
  });

  it('only suffixes distinct fallback identities with the shortest distinguishing masked suffix', () => {
    const rows = [{ id }, { id }, { id: '11122334455667788992abbc' }, { id: '21122334455667788990ffff' }, {}];
    expect(serverDisplays(rows).map((x) => x.label)).toEqual(['Server · …aabbc', 'Server · …aabbc', 'Server · …2abbc', 'Server · …ffff', 'Server']);
    expect(serverDisplays(rows.slice(0, 2)).map((x) => x.label)).toEqual(['Server', 'Server']);
  });

  it('gives a computer its server as facts, the saved name, the exact name and the city, and none where the row tells nothing about it', () => {
    const named = { ...design, server_display_name: 'Bright Lynx' };
    const { city: _city, ...cityless } = design.server;
    expect(computerServers([
      named,
      { ...named, server: cityless },
      design,
      { ...named, server_name: null },
      { server_id: id, server_name: 'crisp-wren-dee-us' },
      { server_id: id, server: { id, name: host, is_free: true } },
      {},
      null,
    ])).toEqual([
      { name: 'Bright Lynx', id, saved: true, host: 'node-den-1', city: 'Denver' },
      { name: 'Bright Lynx', id, saved: true, host: 'node-den-1' },
      { name: 'Paid · Denver · 6\u00a0vCPU · 16\u00a0GB', id, host: 'node-den-1' },
      { name: 'Bright Lynx', id, saved: true, city: 'Denver' },
      { name: 'crisp-wren-dee-us', id },
      null,
      null,
      null,
    ]);
  });

  it('takes the exact name from the routing field alone, only when it is a host name, and never puts it into a label', () => {
    for (const server_name of ['', ' ', 'a b', 'node\u202E', '<b>', host, 7, {}]) expect(computerServers([{ server_id: id, server_name }])).toEqual([null]);
    // The nested name is the subserver's own, a host nothing serves.
    expect(computerServers([{ ...design, server_name: undefined }])).toEqual([{ name: 'Paid · Denver · 6\u00a0vCPU · 16\u00a0GB', id }]);
    expect(computerPlace({ server_id: id, server_name: 'crisp-wren-dee-us' })).toBe('Server');
  });
});
