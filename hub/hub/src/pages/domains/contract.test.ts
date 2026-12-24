// Vitest: the Domains page against the Hoody API's own contract (api-spec.domains.json next to this file).
//
// What it holds the page to:
//   - every route the page declares exists in the API with the same method, and every query and body key it names is
//     one the API takes; a route the API requires If-Match on is declared ifMatch;
//   - every answer the page's fixtures give (reads and writes, in every state) validates against the API's declared answer
//     for that route, so the fixtures are real rows and the page is tested on what the API sends;
//   - the parsers read every declared answer the fixtures give (a fixture row a parser refuses is a page bug).
//
// Refresh: run this file once with DOMAINS_API_OPENAPI=<path to the API's openapi.json> and it rewrites "routes" in
// place from the API's /domains routes (descriptions and examples left out, $refs resolved), then runs as usual.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { FixtureAnswer, FixtureRequest, FixtureRule, Route } from '@core';
import fixtures, { resetFixtureServer } from './fixtures';
import {
  dataOf, parseAccepted, parseAutoRenew, parseCheck, parseContacts, parseDnsList, parseDnsWrite, parseDomain, parseDomainPage, parseLimits, parseLockAnswer, parseNameserversAnswer,
  parseOrder, parseOrderPage, parsePointAnswer, parseQuote, parseRegistrant, parseRegistrantAnswer, parseTlds, parseTransferRequestAnswer, parseVerification, parseWhoisPrivacyAnswer,
} from './logic';
import { routes } from './routes';

type Schema = Record<string, unknown>;
interface RouteSpec {
  readonly query: Record<string, Schema>;
  readonly headers: Record<string, { readonly required: boolean }>;
  readonly body: Schema | null;
  readonly answer?: Schema;
}
const FILE = join(import.meta.dirname, 'api-spec.domains.json');
/** Method + path with every path parameter as `{}`, without the /api/v1 prefix. */
const keyOf = (method: string, path: string) => `${method.toUpperCase()} ${path.replace(/^\/api\/v1/, '').replace(/\{[^}]+\}|:[A-Za-z_]+/g, '{}').replace(/(.)\/$/, '$1')}`;

/** The public spec is OpenAPI 3.1, where a nullable type reads `[type, 'null']`; the snapshot keeps the 3.0 form. */
function as30(o: object): object {
  const t = (o as { type?: unknown }).type;
  return Array.isArray(t) && t.length === 2 && t[1] === 'null' ? { ...o, type: t[0], nullable: true } : o;
}
/** JSON with every object's keys sorted, so the two spec forms compare by content, not by key order. */
const canon = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
function routesFrom(openapiPath: string): Record<string, RouteSpec> {
  const api = JSON.parse(readFileSync(openapiPath, 'utf8')) as { paths: Record<string, Record<string, Schema>> } & Schema;
  const resolve = (o: unknown, seen: readonly string[] = []): unknown => {
    if (Array.isArray(o)) return o.map((x) => resolve(x, seen));
    if (o === null || typeof o !== 'object') return o;
    const ref = (o as { $ref?: unknown }).$ref;
    if (typeof ref === 'string' && !seen.includes(ref)) {
      let t: unknown = api;
      for (const part of ref.replace(/^#\//, '').split('/')) t = (t as Record<string, unknown>)[part];
      return resolve(t, [...seen, ref]);
    }
    return Object.fromEntries(Object.entries(as30(o)).filter(([k]) => !['description', 'summary', 'x-error-codes', 'example', 'examples', 'title'].includes(k)).map(([k, v]) => [k, resolve(v, seen)]));
  };
  const out: Record<string, RouteSpec> = {};
  for (const [p, ops] of Object.entries(api.paths).sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (!p.startsWith('/api/v1/domains')) continue;
    for (const [m, op] of Object.entries(ops)) {
      if (!['get', 'post', 'put', 'patch', 'delete'].includes(m)) continue;
      const params = (op.parameters as { in: string; name: string; required?: boolean; schema?: Schema }[] | undefined) ?? [];
      const body = ((op.requestBody as Schema | undefined)?.content as Record<string, { schema?: Schema }> | undefined)?.['application/json']?.schema;
      let answer: Schema | undefined;
      for (const [code, r] of Object.entries((op.responses as Record<string, Schema> | undefined) ?? {})) {
        const s = (r.content as Record<string, { schema?: Schema }> | undefined)?.['application/json']?.schema;
        if (code.startsWith('2') && s) answer = resolve(s) as Schema;
      }
      out[keyOf(m, p)] = {
        query: Object.fromEntries(params.filter((x) => x.in === 'query').map((x) => [x.name, resolve(x.schema ?? {}) as Schema])),
        headers: Object.fromEntries(params.filter((x) => x.in === 'header').map((x) => [x.name.toLowerCase(), { required: x.required === true }])),
        body: body ? (resolve(body) as Schema) : null,
        ...(answer ? { answer } : {}),
      };
    }
  }
  return out;
}
if (process.env.DOMAINS_API_OPENAPI) {
  const cur = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, unknown>) : {};
  writeFileSync(FILE, JSON.stringify({ about: 'The /domains routes of the Hoody API, for contract.test.ts: method + path, query, If-Match, body and the declared 2xx answer schemas, copied from the API\'s openapi.json by the refresh mode of contract.test.ts.', ...cur, routes: routesFrom(process.env.DOMAINS_API_OPENAPI) }, null, 1) + '\n');
}
// The spec the snapshot is checked against: the package's own public spec (generated/openapi.public.json), else the
// file HOODY_API_SPEC names. With neither, the snapshot check is skipped and says so.
const PUBLIC_SPEC = join(import.meta.dirname, '../../../../../generated/openapi.public.json');
const API_SPEC = process.env.DOMAINS_API_OPENAPI ?? [PUBLIC_SPEC, process.env.HOODY_API_SPEC].find((f): f is string => !!f && existsSync(f));
// eslint-disable-next-line no-console -- a skipped check has to say so
if (!API_SPEC) console.info('contract.test.ts: no API spec (generated/openapi.public.json or HOODY_API_SPEC), so the routes snapshot check is skipped.');
const C = JSON.parse(readFileSync(FILE, 'utf8')) as { routes: Record<string, RouteSpec> };

// ── a small JSON-schema checker (the keywords the contract uses) ──
const typeOf = (v: unknown): string => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
function check(s: Schema, v: unknown, at: string, errs: string[]): void {
  if (Array.isArray(s.anyOf) || Array.isArray(s.oneOf)) {
    const alts = (s.anyOf ?? s.oneOf) as Schema[];
    if (!alts.some((a) => problems(a, v, at).length === 0)) errs.push(`${at}: fits no alternative`);
    return;
  }
  if (v === null && s.nullable === true) return;
  if (s.type !== undefined) {
    const want = (Array.isArray(s.type) ? s.type : [s.type]) as string[];
    const t = typeOf(v);
    if (!want.includes(t) && !(t === 'integer' && want.includes('number'))) {
      errs.push(`${at}: ${t} where the API has ${want.join('|')}`);
      return;
    }
  }
  if (Array.isArray(s.enum) && v !== null && !s.enum.includes(v)) errs.push(`${at}: ${JSON.stringify(v)} is not one of the API's ${JSON.stringify(s.enum)}`);
  if (typeof v === 'string') {
    if (typeof s.pattern === 'string' && !new RegExp(s.pattern).test(v)) errs.push(`${at}: ${JSON.stringify(v)} does not match ${s.pattern}`);
    if (typeof s.maxLength === 'number' && v.length > s.maxLength) errs.push(`${at}: longer than ${s.maxLength}`);
    if (s.format === 'date-time' && Number.isNaN(Date.parse(v))) errs.push(`${at}: not a date-time`);
  }
  if (typeof v === 'number') {
    if (typeof s.minimum === 'number' && v < s.minimum) errs.push(`${at}: below ${s.minimum}`);
    if (typeof s.maximum === 'number' && v > s.maximum) errs.push(`${at}: above ${s.maximum}`);
  }
  if (Array.isArray(v)) {
    if (typeof s.maxItems === 'number' && v.length > s.maxItems) errs.push(`${at}: more than ${s.maxItems} items`);
    if (s.items && typeof s.items === 'object' && !Array.isArray(s.items)) v.forEach((x, i) => check(s.items as Schema, x, `${at}[${i}]`, errs));
  }
  if (typeOf(v) === 'object') {
    const o = v as Record<string, unknown>;
    for (const k of (s.required as string[] | undefined) ?? []) if (!(k in o)) errs.push(`${at}: missing ${k}`);
    const props = (s.properties as Record<string, Schema> | undefined) ?? {};
    for (const [k, x] of Object.entries(o)) {
      if (props[k]) check(props[k], x, `${at}.${k}`, errs);
      else if (s.additionalProperties === false || (s.properties && s.additionalProperties === undefined)) errs.push(`${at}: ${k} is not in the API's answer`);
    }
  }
}
function problems(s: Schema, v: unknown, at = '$'): string[] {
  const e: string[] = [];
  check(s, v, at, e);
  return e;
}

const declared = Object.entries(routes as Record<string, Route>);

describe('domains contract: routes', () => {
  it.each(declared)('%s is an API route, with keys the API takes', (_name, r) => {
    const k = keyOf(r.method, r.path);
    const spec = C.routes[k];
    expect(spec, `${k} is not a route of the API`).toBeDefined();
    if (!spec) return;
    expect(r.query.filter((q) => !(q in spec.query)), `${k}: query keys the API does not take`).toEqual([]);
    const props = (spec.body?.properties as Record<string, unknown> | undefined) ?? {};
    expect((r.body ?? []).filter((b) => !(b in props)), `${k}: body keys the API does not take`).toEqual([]);
    // If-Match: the page sends it where the API takes it (required or not), and never where it does not.
    expect(r.ifMatch, `${k}: If-Match`).toBe('if-match' in spec.headers);
  });
  it.skipIf(!API_SPEC)('the routes snapshot is the API spec as it is now (refresh with DOMAINS_API_OPENAPI)', () => {
    expect(canon(C.routes), `api-spec.domains.json differs from ${API_SPEC}`).toBe(canon(routesFrom(API_SPEC!)));
  });
  it('the checker can fail: a status the API never sends is refused', () => {
    const decl = C.routes['GET /domains/{}']!.answer!;
    const row = { statusCode: 200, message: 'ok', data: { id: 'ab'.repeat(12), name: 'example.com', status: 'zz_not_an_api_value' } };
    expect(problems(decl, row).some((e) => e.includes('zz_not_an_api_value'))).toBe(true);
  });
});

// ── fixture answers ──
const ID = { domain: 'ada.dev', recordId: 'd50000000000000000000007', id: 'c70000000000000000000002' } as const;
/** ada.dev's renewal last month (fixtures.ts sampleWorld). */
const ORDER_ID = 'e10000000000000000000384';
/** The domain a route is walked on: ada.dev, except the owner-email resend (ada.dev's is confirmed: acme-storefront.com's waits). */
const domainFor = (path: string) => (path.endsWith('/verification/send') ? 'acme-storefront.com' : ID.domain);
const fill = (path: string) =>
  path.replace(/:([A-Za-z_]+)/g, (_m, p: keyof typeof ID) => (p === 'id' && path.startsWith('/domains/orders/') ? ORDER_ID : p === 'domain' ? domainFor(path) : ID[p] ?? 'x'));
const QUERY: Record<string, Record<string, string>> = {
  'GET /domains': { limit: '200' },
  'GET /domains/check': { names: 'ada-studio.com,taken-name.com,ada.unknownending,bad_name.com,my-hoody.com' },
  'GET /domains/quote': { name: 'ada-labs.shop', action: 'register', years: '2', registration_mode: 'own_name' },
  'GET /domains/orders': { limit: '200', domain: 'd00000000000000000000001' },
};
const BODY: Record<string, unknown> = {
  'POST /domains/{}/dns/records': { type: 'TXT', name: 'files', value: 'example-text' },
  'PATCH /domains/{}/dns/records/{}': { type: 'A', name: 'api', value: '192.0.2.11' },
  'PUT /domains/{}/dns/records': { records: [{ type: 'A', name: 'www', value: '192.0.2.10' }] },
  'POST /domains/{}/point': { computer_id: 'c0a7150000000000000000a1', port: 3000, program: 'http', host: 'www', apex: 'none', replace_conflicts: true },
  'POST /domains/{}/unpoint': {},
  'POST /domains/contacts': { label: 'Work', is_default: false, first_name: 'Ada', last_name: 'Example', organization: null, email: 'ada@example.com', phone: '+1.4165550123', address1: '1 Example Road', address2: null, city: 'Toronto', state: null, postal_code: 'M5X 1A9', country: 'CA' },
  'PATCH /domains/contacts/{}': { label: 'Acme' },
  'POST /domains/contacts/{}/make-default': {},
  'DELETE /domains/contacts/{}': undefined,
  'DELETE /domains/{}/dns/records/{}': undefined,
  'POST /domains': {
    name: 'ada-studio.com', years: 1, registration_mode: 'own_name', contact_id: 'c70000000000000000000001', auto_renew: true, accept_registration_agreement: true,
    idempotency_key: 'hub-contract-buy-0001', max_charge_cents: 1899,
  },
  'PUT /domains/{}/auto-renew': { auto_renew: true, renew_lead_days: 40 },
  'PATCH /domains/{}/registrant': { contact: { city: 'Ottawa' } },
  'POST /domains/{}/verification/send': {},
  'PUT /domains/{}/transfer-lock': { transfer_lock: false },
  'PUT /domains/{}/nameservers': { mode: 'custom', hosts: ['ns1.example.net', 'ns2.example.net'] },
  'POST /domains/{}/auth-code': { current_password: 'example-password' },
  'PUT /domains/{}/whois-privacy': { whois_privacy: false },
  'POST /domains/{}/transfer-code-request': { current_password: 'example-password' },
  'DELETE /domains/{}/transfer-code-request': undefined,
};
/** Changes the sample account refuses by design (its domains show their transfer code here and have no WHOIS privacy
 *  choice): the `byRequest` state answers them. */
const NOT_IN_SAMPLE: ReadonlySet<string> = new Set(['PUT /domains/{}/whois-privacy', 'POST /domains/{}/transfer-code-request', 'DELETE /domains/{}/transfer-code-request']);
/** The parser the page reads each answer's data with. */
const PARSE: Record<string, (d: unknown) => unknown> = {
  'GET /domains': parseDomainPage, 'GET /domains/{}': parseDomain, 'GET /domains/limits': parseLimits, 'GET /domains/tlds': parseTlds, 'GET /domains/check': parseCheck,
  'GET /domains/quote': parseQuote, 'GET /domains/{}/dns/records': parseDnsList, 'GET /domains/contacts': parseContacts,
  'POST /domains/{}/dns/records': parseDnsWrite, 'PATCH /domains/{}/dns/records/{}': parseDnsWrite, 'DELETE /domains/{}/dns/records/{}': parseDnsWrite, 'PUT /domains/{}/dns/records': parseDnsWrite,
  'POST /domains/{}/point': parsePointAnswer,
  'GET /domains/orders': parseOrderPage, 'GET /domains/orders/{}': parseOrder, 'POST /domains': parseAccepted, 'POST /domains/{}/renew': parseAccepted, 'PUT /domains/{}/auto-renew': parseAutoRenew,
  'GET /domains/{}/registrant': parseRegistrant, 'PATCH /domains/{}/registrant': parseRegistrantAnswer, 'POST /domains/{}/verification/send': parseVerification,
  'PUT /domains/{}/transfer-lock': parseLockAnswer, 'PUT /domains/{}/nameservers': parseNameserversAnswer,
  'PUT /domains/{}/whois-privacy': parseWhoisPrivacyAnswer, 'POST /domains/{}/transfer-code-request': parseTransferRequestAnswer,
};

async function answerOf(rule: FixtureRule, req: FixtureRequest): Promise<FixtureAnswer | undefined> {
  return typeof rule.answer === 'function' ? await rule.answer(req) : rule.answer;
}
function requestFor(rule: FixtureRule, body: unknown): FixtureRequest {
  const k = keyOf(rule.route.method, rule.route.path);
  const etag = rule.route.ifMatch ? { ifMatch: 'zone:v8' } : {};
  return { route: rule.route, method: rule.route.method, path: '/api/v1' + fill(rule.route.path), query: QUERY[k] ?? {}, body, target: null, n: 1, ...etag };
}
/** A renewal is sent against the expiry the domain shows: read from the state's own (fresh) world first. */
async function bodyFor(k: string, rules: readonly FixtureRule[]): Promise<unknown> {
  if (k !== 'POST /domains/{}/renew') return BODY[k];
  const read = rules.find((r) => keyOf(r.route.method, r.route.path) === 'GET /domains/{}');
  const a = read ? await answerOf(read, requestFor(read, undefined)) : undefined;
  const d = (a?.body as { data?: { expires_at?: string } } | undefined)?.data;
  return { years: 1, expected_expires_at: d?.expires_at ?? '2030-01-01T00:00:00.000Z', idempotency_key: 'hub-contract-renew-0001', max_charge_cents: 1699 };
}

describe('domains contract: fixture answers', () => {
  const states = Object.entries(fixtures.states as Record<string, readonly FixtureRule[]>);
  it.each(states)('state %s answers as the API does, and the page reads every answer', async (_s, rules) => {
    const bad: string[] = [];
    // Reads first, then writes (a write changes the state's own world).
    const ordered = [...rules].sort((a, b) => Number(b.route.method === 'GET') - Number(a.route.method === 'GET'));
    for (const rule of ordered) {
      if (!rule.route.path.startsWith('/domains')) continue;
      const k = keyOf(rule.route.method, rule.route.path);
      // Each write against the sample account as it starts (its records at version 8), so every write is answered.
      if (rule.route.method !== 'GET') resetFixtureServer();
      const a = await answerOf(rule, requestFor(rule, await bodyFor(k, rules)));
      if (!a || a.raw || (a.delayMs ?? 0) > 10_000 || a.network) continue;
      if ((a.status ?? 200) >= 300) {
        // Only the states that refuse on purpose may refuse; the sample account answers every read and write.
        if (_s === 'many' && !NOT_IN_SAMPLE.has(k)) bad.push(`${k}: the sample account refused (${a.status ?? ''})`);
        continue;
      }
      const decl = C.routes[k]?.answer;
      if (decl) bad.push(...problems(decl, a.body, k));
      else bad.push(`${k}: the API declares no answer`);
      const parse = PARSE[k];
      if (parse && parse(dataOf(a.body)) === null) bad.push(`${k}: the page's parser refuses the fixture's answer`);
    }
    expect(bad.join('\n')).toBe('');
  });
});
