// @vitest-environment node
// The realm-set write of New realm (./routes) against the Hoody API's published OpenAPI (the API's openapi.json); the
// Computers page's Realms drawer has the same test beside its own route (computers/realms.routes.contract.test.ts:
// a page test reads only its own page's routes). The fixtures answer any route
// they are given, so a wrong body key or an undeclared refusal passed every page test. Contract:
//   - each route is PUT /computers/{id}, and every body key it declares (realm_ids, expected_realm_ids) is a property
//     of that operation's request body;
//   - the refusals the pages act on are published for the operation under their status: 412 REALM_IDS_CHANGED (the
//     stored set is not the one read: nothing saved) and 409 REALM_IDS_UNREADABLE, and both are in core's generated
//     catalogue of the API's codes (error-codes.gen.ts), so the route itself declares neither;
//   - what the pages read back is published: a computer's `id` and `realm_ids` on its own read, on the computers list
//     and in the write's answer.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { siblingPath } from '@core/test/monorepo';
import { isPublishedCode } from '@core/error-codes.gen';
import { routes } from './routes';

interface Schema { properties?: Record<string, Schema>; items?: Schema; 'x-error-codes'?: Array<{ code?: string }> }
interface Op { requestBody?: { content?: Record<string, { schema?: Schema }> }; responses?: Record<string, { content?: Record<string, { schema?: Schema }> }> }
// The Hoody API's published spec is read from a local copy when this Hub sits in a checkout that also holds one (HUB_API_OPENAPI names another file).
// Without a spec the tests that need it are skipped; with one a missing file fails.
const SPEC_AT = siblingPath(process.env.HUB_API_OPENAPI, 'api-spec');
const spec = (SPEC_AT === null ? { paths: {} } : JSON.parse(readFileSync(SPEC_AT, 'utf8'))) as { paths: Record<string, Record<string, Op>> };

const apiPath = (p: string) => '/api/v1' + p.replace(/:(\w+)/g, '{$1}');
const opOf = (r: { method: string; path: string }): Op | undefined => spec.paths[apiPath(r.path)]?.[r.method.toLowerCase()];
const answer = (op: Op | undefined, status: string): Schema | undefined => op?.responses?.[status]?.content?.['application/json']?.schema;
const codesAt = (op: Op | undefined, status: string): string[] => (answer(op, status)?.['x-error-codes'] ?? []).map((c) => c.code ?? '');

const WRITERS = { 'realms page': routes.setRealms } as const;
const BODY = ['realm_ids', 'expected_realm_ids'];
const REFUSALS = [['412', 'REALM_IDS_CHANGED'], ['409', 'REALM_IDS_UNREADABLE']] as const;

describe.skipIf(SPEC_AT === null)('the realm-set write is an operation of the published API', () => {
  for (const [who, route] of Object.entries(WRITERS)) {
    it(`${who}: ${route.method} ${route.path} sends only published body keys, the set read before among them`, () => {
      expect(route).toMatchObject({ method: 'PUT', path: '/computers/:id', scope: 'base' });
      expect(route.body).toEqual(BODY);
      const op = opOf(route);
      expect(op, `${route.method} ${apiPath(route.path)} is not in openapi.json`).toBeDefined();
      const props = Object.keys(op?.requestBody?.content?.['application/json']?.schema?.properties ?? {});
      for (const k of route.body ?? []) expect(props, `body key ${k}`).toContain(k);
    });
    it(`${who}: the refusals it acts on are published under their status and known to core's catalogue`, () => {
      const op = opOf(route);
      for (const [status, code] of REFUSALS) {
        expect(codesAt(op, status), `${status} ${code}`).toContain(code);
        expect(isPublishedCode(code), `catalogue code ${code}`).toBe(true);
      }
    });
  }
});

describe.skipIf(SPEC_AT === null)('what the pages read of a computer\'s realms is published', () => {
  const data = (p: string, method: string, status = '200') => answer(spec.paths[p]?.[method], status)?.properties?.data;
  it('id and realm_ids on the computer\'s own read (the read before the write, and the read after a 412)', () => {
    const fields = Object.keys(data(apiPath(routes.computer.path), 'get')?.properties ?? {});
    for (const k of ['id', 'realm_ids']) expect(fields, k).toContain(k);
  });
  it('id and realm_ids on the computers list (the held change\'s proof) and in the write\'s own answer', () => {
    const listed = Object.keys(data('/api/v1/computers/', 'get')?.properties?.computers?.items?.properties ?? {});
    for (const k of ['id', 'realm_ids']) expect(listed, k).toContain(k);
    const written = Object.keys(data('/api/v1/computers/{id}', 'put')?.properties ?? {});
    for (const k of ['id', 'realm_ids']) expect(written, k).toContain(k);
  });
});
