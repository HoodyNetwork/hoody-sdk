// @vitest-environment node
// The snapshot routes against the Hoody API's published OpenAPI (the API's openapi.json). The fixtures answer
// any route they are given, so a route with the wrong method, path or body key passed every tab test. Contract:
//   - every snapshot route is an operation of the spec (method and path, ids as {id} and {name});
//   - every body key a route declares is a property of that operation's request body (a body-less operation declares
//     none, or an empty list), and every query key a query parameter of that operation;
//   - the snapshot fields the list read keeps (last_used_at, expires_at, stateful ...) are published fields of a snapshot.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { siblingPath } from '@core/test/monorepo';
import { snapshotRoutes } from './routes';
import { snapshotsOf } from './logic';

interface Schema { properties?: Record<string, Schema>; items?: Schema }
interface Op { parameters?: Array<{ in?: string; name?: string }>; requestBody?: { content?: Record<string, { schema?: Schema }> }; responses?: Record<string, { content?: Record<string, { schema?: Schema }> }> }
// The Hoody API's published spec is read from a local copy when this Hub sits in a checkout that also holds one (HUB_API_OPENAPI names another file).
// Without a spec the tests that need it are skipped; with one a missing file fails.
const SPEC_AT = siblingPath(process.env.HUB_API_OPENAPI, 'api-spec');
const spec = (SPEC_AT === null ? { paths: {} } : JSON.parse(readFileSync(SPEC_AT, 'utf8'))) as { paths: Record<string, Record<string, Op>> };

const apiPath = (p: string) => '/api/v1' + p.replace(/:(\w+)/g, '{$1}');
const opOf = (r: { method: string; path: string }): Op | undefined => spec.paths[apiPath(r.path)]?.[r.method.toLowerCase()];

describe.skipIf(SPEC_AT === null)('snapshot routes are operations of the published API', () => {
  for (const [name, route] of Object.entries(snapshotRoutes)) {
    it(`${name}: ${route.method} ${route.path}`, () => {
      const op = opOf(route);
      expect(op, `${route.method} ${apiPath(route.path)} is not in openapi.json`).toBeDefined();
      const props = Object.keys(op?.requestBody?.content?.['application/json']?.schema?.properties ?? {});
      for (const k of route.body ?? []) expect(props, `body key ${k}`).toContain(k);
      const query = (op?.parameters ?? []).filter((p) => p.in === 'query').map((p) => p.name);
      for (const k of route.query) expect(query, `query key ${k}`).toContain(k);
    });
  }
});

describe('snapshot routes as routes.ts writes them (no spec needed)', () => {
  it('pins the shape of the three routes added for restore, rename and keep-for', () => {
    expect(snapshotRoutes.restore).toMatchObject({ method: 'PATCH', path: '/computers/:id/snapshots/:name' });
    expect(snapshotRoutes.rename).toMatchObject({ method: 'PATCH', path: '/computers/:id/snapshots/:name/alias' });
    expect(snapshotRoutes.rename.body).toEqual(['alias']);
    // The snapshot's identity at the send, and the restore's own request id (its receipt).
    expect(snapshotRoutes.restore.query).toEqual(['request_id', 'expected_created_at']);
    expect(snapshotRoutes.rename.query).toEqual(['expected_created_at']);
    expect(snapshotRoutes.copyFrom.body).toContain('source_snapshot_created_at');
    expect(snapshotRoutes.create.body).toEqual(['alias', 'expiry']);
  });
});

describe.skipIf(SPEC_AT === null)('the snapshot fields the list read keeps are published', () => {
  it('last_used_at, expires_at, stateful, size, created_at, alias and name are fields of a listed snapshot', () => {
    const list = spec.paths['/api/v1/computers/{id}/snapshots']?.get?.responses?.['200']?.content?.['application/json']?.schema;
    const item = list?.properties?.data?.properties?.snapshots?.items?.properties ?? {};
    for (const k of ['name', 'alias', 'created_at', 'last_used_at', 'expires_at', 'stateful', 'size']) expect(Object.keys(item), k).toContain(k);
    const read = snapshotsOf({ data: { snapshots: [{ name: 'a', alias: 'b', created_at: '2026-01-02T03:04:05Z', last_used_at: 'd', expires_at: 'e', stateful: true, size: 5 }] } }, 'x').items[0];
    expect(read).toEqual({ name: 'a', alias: 'b', createdAt: '2026-01-02T03:04:05Z', lastUsedAt: 'd', expiresAt: 'e', stateful: true, size: 5 });
  });
});

describe.skipIf(SPEC_AT === null)('the proofs read published fields of a computer', () => {
  const fields = (p: string) => {
    const data = spec.paths[p]?.get?.responses?.['200']?.content?.['application/json']?.schema?.properties?.data;
    return Object.keys((p.endsWith('{id}') ? data : data?.properties?.computers?.items)?.properties ?? {});
  };
  it('a restore receipt on the computer detail; a copy origin on the computers list', () => {
    for (const k of ['id', 'last_restore_request_id']) expect(fields('/api/v1/computers/{id}'), k).toContain(k);
    for (const k of ['id', 'name', 'project_id', 'server_id', 'status', 'source_computer_id', 'source_snapshot', 'source_snapshot_created_at', 'copy_dispatched_at']) expect(fields('/api/v1/computers/'), k).toContain(k);
  });
});
