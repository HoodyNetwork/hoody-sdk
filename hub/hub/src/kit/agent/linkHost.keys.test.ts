// Which links of a reply count as the same one (linkHost.tsx `key`, Reply.pure.ts marksOf): with the switch board_pair on the whole
// address, so that two views of one page each open what they say; with it off its path alone.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setProxyDomain } from '../../core/hosts';
import type { LinkHostValue } from './linkHost';
import { parseMd } from './md';
import { marksOf, siteMark } from './Reply.pure';

const C = { id: 'b'.repeat(24), project: 'a'.repeat(24), name: 'atlas' };
const host: LinkHostValue = {
  realm: 'global', lives: C, runs: C, openHub: () => undefined,
  computers: { rows: [{ id: C.id, project_id: C.project, name: C.name, server_name: 'node-1', status: 'running' }], complete: true, failed: false },
};
const port = (page: string): string => `https://${C.project}-${C.id}-http-3000.node-1.computers.cloud.test${page}`;
const opens = (text: string): string[] => [...marksOf(parseMd(text), host).values()].map((m) => { const u = new URL(m.copy); return `${u.protocol}//${u.port}${u.pathname}${u.search}${u.hash}`; });

beforeEach(() => { setProxyDomain('computers.cloud.test'); vi.stubGlobal('__HUB_BOARD_PAIR__', true); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('two links of one reply', () => {
  const PORTS = `${port('/orders?tab=a')} and ${port('/orders?tab=b')} and ${port('/orders#top')} and ${port('/orders?tab=a')}`;
  const LOCALS = 'http://localhost:3000/a?x=1 and http://localhost:3000/a?x=2 and https://localhost:3000/a?x=1 and http://localhost:3000/a?x=1';

  it('differ by query, by anchor and by http or https; the same address again is one link', () => {
    expect(opens(PORTS)).toEqual(['https:///orders?tab=a', 'https:///orders?tab=b', 'https:///orders#top']);
    expect(opens(LOCALS)).toEqual(['http://3000/a?x=1', 'http://3000/a?x=2', 'https://3000/a?x=1']);
  });

  it('the result row takes the last one the reply names, as it names it', () => {
    expect(siteMark(PORTS.split(' and ').slice(0, 2).join(' and '), host)?.copy).toBe(port('/orders?tab=b'));
  });

  it('with the switch off they are told apart by path alone, as ever', () => {
    vi.stubGlobal('__HUB_BOARD_PAIR__', false);
    expect(opens(PORTS)).toEqual(['https:///orders?tab=a']);
    expect(opens(LOCALS)).toEqual(['http://3000/a?x=1']);
  });
});
