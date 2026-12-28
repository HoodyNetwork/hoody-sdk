// A computer row says its server's size once: an old API's fallback label ("Large · Denver · 6 vCPU · 16 GB", maybe
// with a collision suffix at its end) already carries it, so the row's size part adds nothing; a named server keeps it.
import { describe, expect, it } from 'vitest';
import { serverDisplays } from '@core';
import { serverPresentation } from '../logic';
import { sizeBeyondLabel, serverNameOf } from './serverShown';
import type { Computer, Server } from '../types';

const id = '01122334455667788991abbc';
const server = (over: Partial<Server> = {}) => ({
  id, name: 'paid-aabbccddeeff001122334455', displayName: '', planTitle: 'Large', place: 'Denver', cpu: 6, ram: 16,
  disk: null, free: false, days: null, cap: null, kind: 'subserver', status: 'active', ...over,
}) as unknown as Server;
const computer = (displayName?: string) => ({
  id: 'design', name: 'design', status: 'running', project_id: 'p', server_id: id,
  server: { id, city: 'Denver', country: 'US', paid_subserver: true, specs: { cpu_cores: 6, ram_gb: 16 }, ...(displayName ? { display_name: displayName } : {}) },
}) as unknown as Computer;

describe('sizeBeyondLabel', () => {
  it('an old-API fallback label that holds the size leaves nothing to add', () => {
    const { shown, size } = sizeBeyondLabel(computer(), server());
    expect(shown.includesSize).toBe(true);
    expect(size.cores).toBeNull();
    expect(size.ramGb).toBeNull();
  });

  it('a twin fallback keeps its collision suffix last and still adds no size', () => {
    const twin = { ...server(), id: '11122334455667788992abbc' } as Server;
    const labels = serverDisplays([serverPresentation(server()), serverPresentation(twin)]);
    const placed = { ...server(), shown: labels[0]! } as Server;
    const { shown, size } = sizeBeyondLabel(computer(), placed);
    const row = [serverNameOf(computer(), placed), size.cores, size.ramGb].filter((x) => x !== null).join(' · ');
    expect(shown.collision?.suffix).toBeTruthy();
    expect(row.endsWith(shown.collision!.suffix)).toBe(true);
    expect(row.match(/6\u00a0vCPU/g)).toHaveLength(1);
  });

  it('a named server keeps the computer size beside its name', () => {
    const { shown, size } = sizeBeyondLabel(computer('Bright Lynx'), server({ displayName: 'Bright Lynx' }));
    expect(shown.label).toBe('Bright Lynx');
    expect(size).toMatchObject({ cores: 6, ramGb: 16 });
  });

  it('an expired computer does not match its listed server, so the row\'s own fallback (with size) decides', () => {
    const expired = { ...computer(), server_expired: true } as Computer;
    const { shown, size } = sizeBeyondLabel(expired, server({ cpu: null, ram: null }));
    expect(shown.includesSize).toBe(true);
    expect([size.cores, size.ramGb]).toEqual([null, null]);
  });

  it('with no matched server the label is the computer row\'s own fallback, and its size is not repeated either', () => {
    const { shown, size } = sizeBeyondLabel(computer(), undefined);
    expect(shown.includesSize).toBe(true);
    expect([size.cores, size.ramGb]).toEqual([null, null]);
  });
});
