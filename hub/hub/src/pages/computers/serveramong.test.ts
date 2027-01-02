// What a computer's facts call its server, beside lines of their own for place and size.
import { describe, expect, it } from 'vitest';
import { serverAmongFacts, sizeAmongFacts } from './parts/serverShown';
import type { Computer, Server } from './types';

const ID = 'aaaaaaaaaaaaaaaaaaaa1abc';
const box = (server: object = {}) => ({ id: 'c'.repeat(24), name: 'box', status: 'running', project_id: 'p'.repeat(24), server_id: ID, server: { id: ID, city: 'Detroit', ...server } }) as unknown as Computer;
const plus = (more: object = {}) => ({ id: ID, name: 'node-1', displayName: '', status: 'active', place: 'Detroit', cpu: 3, ram: 6, disk: 75, free: false, kind: 'subserver', planTitle: 'Plus', days: 20, cap: null, ...more }) as unknown as Server;

describe('serverAmongFacts', () => {
  it('a name of its own, else the plan alone: never the place or the size again', () => {
    expect(serverAmongFacts(box(), plus({ displayName: 'Calm Falcon' }))).toEqual({ name: 'Calm Falcon', named: true });
    expect(serverAmongFacts(box(), plus())).toEqual({ name: 'Plus', named: false });
    expect(serverAmongFacts(box({ is_free: true, paid_subserver: false }), undefined)).toEqual({ name: 'Free', named: false });
  });

  it('two servers of one plan, place and size keep the end of the id that tells them apart', () => {
    const shown = { label: 'Plus · Detroit · 3 vCPU · 6 GB · …1abc', named: false, includesCity: true, includesSize: true, includesPlan: true, collision: { base: 'Plus · Detroit · 3 vCPU · 6 GB', suffix: '…1abc' } };
    expect(serverAmongFacts(box(), plus({ shown })).name).toBe('Plus · …1abc');
  });

  it('nothing known: empty, not the word "Server"', () => {
    expect(serverAmongFacts(box(), undefined)).toEqual({ name: '', named: false });
  });

  it('free by the computer\'s row, whatever the servers list calls it', () => {
    expect(serverAmongFacts(box({ is_free: true }), plus({ planTitle: undefined }))).toEqual({ name: 'Free', named: false });
  });
});

describe('sizeAmongFacts', () => {
  it('what the row leaves out, or says as 0, comes from the matched server, with what its cores are', () => {
    expect(sizeAmongFacts(box(), plus())).toEqual({ cores: 3, ramGb: 6, kind: 'shared' });
    expect(sizeAmongFacts(box({ is_free: false, paid_subserver: false, specs: { cpu_cores: 0, ram_gb: 0 } }), plus({ kind: 'metal', planTitle: undefined, cpu: 6, ram: 16 }))).toEqual({ cores: 6, ramGb: 16, kind: 'dedicated' });
    expect(sizeAmongFacts(box({ specs: { cpu_cores: 2 } }), plus({ kind: 'metal', planTitle: undefined }))).toEqual({ cores: 2, ramGb: 6, kind: 'dedicated' });
  });

  it('a server with a name of its own keeps the row\'s size', () => {
    expect(sizeAmongFacts(box({ specs: { cpu_cores: 2, ram_gb: 4 } }), plus({ displayName: 'Calm Falcon' }))).toEqual({ cores: 2, ramGb: 4, kind: 'unknown' });
  });
});
