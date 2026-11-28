// Vitest: a file hoody-exec does not serve (a pre/post middleware file) is offered no new public link and
// no line that claims its address runs it; a served script keeps both.
import { describe, expect, it } from 'vitest';
import { servedAt, toItems } from './logic';
import { runLines } from './parts/runit';
import { shareWhy } from './parts/share';

const hosts = { root: 'hoody.com', api: 'api.hoody.com', install: 'install.hoody.com', sdk: 'sdk.hoody.com', hub: 'hub.hoody.com' };
const comp = { id: 'cee2a1b2-42de-7af1-9c3d-2c4b00000000', origin: 'https://b7d4-exec-1.orbit.computers.hoody.com', rows: [{ path: 'default/1/pre.ts' }, { path: 'default/1/weather.ts' }] };
const item = (path: string, route: string) => ({ path, route, keyed: false, managed: null, ownershipUnknown: false });

describe('an unserved middleware file', () => {
  it('is not served; a script is', () => {
    expect(servedAt('default/1/pre.ts')).toBe(false);
    expect(servedAt('default/1/api/post.ts')).toBe(false);
    expect(servedAt('default/1/weather.ts')).toBe(true);
  });

  it('gets no public link and no runnable lines', () => {
    expect(shareWhy(item('default/1/pre.ts', '/pre'), {}, false)).toEqual({ k: 'noAddress' });
    const r = runLines(item('default/1/pre.ts', '/pre'), comp, hosts);
    expect(r).toMatchObject({ cli: null, curl: null, note: 'unserved' });
  });

  it('a served script keeps both', () => {
    expect(shareWhy(item('default/1/weather.ts', '/weather'), {}, false)).toBeNull();
    expect(runLines(item('default/1/weather.ts', '/weather'), comp, hosts).curl).not.toBeNull();
  });
});

describe('one served rule', () => {
  it('an item\'s served is the same answer Share and Run it read', () => {
    const paths = ['default/1/pre.ts', 'default/1/api/post.ts', 'default/1/weather.ts', 'default/1/orders/[id].ts', 'default/1/[...rest].ts', 'default/1/docs/[[...p]].ts'];
    const c = { ...comp, name: 'orbit', handle: 'orbit.1111', state: 'on', caps: null, agent: {}, instances: {}, summary: {}, aliases: [], deleted: [], rows: paths.map((path) => ({ path, type: 'file' })) };
    const items = toItems([c] as never);
    expect(items.map((i) => i.path).sort()).toEqual([...paths].sort());
    for (const i of items) expect(i.served).toBe(servedAt(i.path));
    expect(items.filter((i) => !i.served).map((i) => i.path).sort()).toEqual(['default/1/api/post.ts', 'default/1/pre.ts']);
  });
});
