// Vitest: the Email page against the Hoody API's own contract (api-spec.mail.json next to this file).
//
// What it holds the page to:
//   - every route the page declares exists in the API with the same method, and every query and body key it names is
//     one the API takes;
//   - every value set the page parses equals what the API answers: each value the API may send parses with a meaning
//     (and words) of its own, a value it never sends parses as a generic "other" (never breaking the page), and an
//     exported value list of logic.ts names exactly the API's set;
//   - every answer the page's fixtures give validates against the API's answer for that route (fixtures are real rows);
//   - every request body the data layer builds validates against the API's request schema.
//
// Refresh: the "routes" part comes from the API's openapi.json. Run this file once with
// MAIL_API_OPENAPI=<path to the API's openapi.json> and it rewrites "routes" in place (the hand-kept "answers",
// taken from the API and mail store sources, are left as they are), then runs as usual.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mailSummaryRoute, type FixtureAnswer, type FixtureRequest, type FixtureRule, type Route } from '@core';
import { build } from '@core/routes';
import { mailTable } from './data';
import fixtures, { MB_MAIN, PD_MAIN, PROJECT_SHARED } from './fixtures';
import * as L from './logic';
import { routes } from './routes';
import strings from './strings.en.json';

// ── the contract file ──
type Schema = Record<string, unknown>;
interface RouteSpec {
  readonly query: Record<string, Schema>;
  readonly body: Schema | null;
  readonly answer?: Schema;
  /** The query keys the API requires on this route. */
  readonly required?: readonly string[];
}
interface Contract {
  readonly routes: Record<string, RouteSpec>;
  readonly answerOf: Record<string, string>;
  readonly answers: Record<string, Schema>;
}
const FILE = join(import.meta.dirname, 'api-spec.mail.json');

/** Method + path with every path parameter as `{}`, without the /api/v1 prefix. */
const keyOf = (method: string, path: string) => `${method.toUpperCase()} ${path.replace(/^\/api\/v1/, '').replace(/\{[^}]+\}|:[A-Za-z_]+/g, '{}').replace(/(.)\/$/, '$1')}`;
/** The project routes the sharing section uses: the owner's projects and a project's members. */
const PROJECT_PATHS = /^\/api\/v1\/projects\/(\{[^}]+\}\/permissions(\/\{[^}]+\})?)?$/;

/** The "routes" part as the API's openapi.json at `openapiPath` gives it. */
/** The public spec is OpenAPI 3.1, where a nullable type reads `[type, 'null']`; the snapshot keeps the 3.0 form. */
function as30(o: object): object {
  const t = (o as { type?: unknown }).type;
  return Array.isArray(t) && t.length === 2 && t[1] === 'null' ? { ...o, type: t[0], nullable: true } : o;
}
/** JSON with every object's keys sorted, so the two spec forms compare by content, not by key order. */
const canon = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
function routesFrom(openapiPath: string): Record<string, RouteSpec> {
  const strip = (o: unknown): unknown => {
    if (Array.isArray(o)) return o.map(strip);
    if (o === null || typeof o !== 'object') return o;
    return Object.fromEntries(Object.entries(as30(o)).filter(([k]) => !['description', 'summary', 'x-error-codes', 'example', 'examples', 'title'].includes(k)).map(([k, v]) => [k, strip(v)]));
  };
  const api = JSON.parse(readFileSync(openapiPath, 'utf8')) as { paths: Record<string, Record<string, Schema>> };
  const out: Record<string, RouteSpec> = {};
  for (const [p, ops] of Object.entries(api.paths).sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (!p.startsWith('/api/v1/mail/') && !PROJECT_PATHS.test(p)) continue;
    for (const [m, op] of Object.entries(ops)) {
      if (!['get', 'post', 'put', 'patch', 'delete'].includes(m)) continue;
      if (PROJECT_PATHS.test(p) && (m === 'patch' || (p === '/api/v1/projects/' && m !== 'get'))) continue;
      const params = (op.parameters as { in: string; name: string; required?: boolean; schema?: Schema }[] | undefined) ?? [];
      const body = ((op.requestBody as Schema | undefined)?.content as Record<string, { schema?: Schema }> | undefined)?.['application/json']?.schema;
      let answer: Schema | undefined;
      for (const [code, r] of Object.entries((op.responses as Record<string, Schema> | undefined) ?? {})) {
        const s = (r.content as Record<string, { schema?: Schema }> | undefined)?.['application/json']?.schema;
        if (code.startsWith('2') && s) answer = strip(s) as Schema;
      }
      out[keyOf(m, p)] = {
        query: Object.fromEntries(params.filter((x) => x.in === 'query').map((x) => [x.name, strip(x.schema ?? {}) as Schema])),
        body: body ? (strip(body) as Schema) : null,
        ...(answer ? { answer } : {}),
        ...(params.some((x) => x.in === 'query' && x.required) ? { required: params.filter((x) => x.in === 'query' && x.required).map((x) => x.name) } : {}),
      };
    }
  }
  return out;
}
function refresh(openapiPath: string): void {
  const cur = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, unknown>;
  writeFileSync(FILE, JSON.stringify({ ...cur, routes: routesFrom(openapiPath) }, null, 1) + '\n');
}
if (process.env.MAIL_API_OPENAPI) refresh(process.env.MAIL_API_OPENAPI);
/** The API's spec next to this checkout, when there is one (a Hub checkout without the API checks the snapshot only). */
// The spec the snapshot is checked against: the package's own public spec (generated/openapi.public.json), else the
// file HOODY_API_SPEC names. With neither, the snapshot check is skipped and says so.
const PUBLIC_SPEC = join(import.meta.dirname, '../../../../../generated/openapi.public.json');
const API_SPEC = process.env.MAIL_API_OPENAPI ?? [PUBLIC_SPEC, process.env.HOODY_API_SPEC].find((f): f is string => !!f && existsSync(f));
if (!API_SPEC) process.stderr.write('contract.test.ts: no API spec (generated/openapi.public.json or HOODY_API_SPEC), so the routes snapshot check is skipped.\n');
const C = JSON.parse(readFileSync(FILE, 'utf8')) as Contract;

// ── a small JSON-schema checker (the keywords the contract uses) ──
const typeOf = (v: unknown): string => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
function check(s: Schema, v: unknown, at: string, errs: string[]): void {
  if (typeof s.$ref === 'string') {
    const target = C.answers[s.$ref];
    if (!target) errs.push(`${at}: no answer schema ${s.$ref}`);
    else check(target, v, at, errs);
    return;
  }
  if (Array.isArray(s.anyOf) || Array.isArray(s.oneOf)) {
    const alts = (s.anyOf ?? s.oneOf) as Schema[];
    const fits = alts.filter((a) => {
      const e: string[] = [];
      check(a, v, at, e);
      return e.length === 0;
    }).length;
    if (Array.isArray(s.oneOf) ? fits !== 1 : fits === 0) {
      // Name the closest alternative's problems.
      const tries = alts.map((a) => {
        const e: string[] = [];
        check(a, v, at, e);
        return e;
      }).sort((a, b) => a.length - b.length);
      errs.push(...(tries[0]?.length ? tries[0] : [`${at}: fits ${fits} alternatives of oneOf`]));
    }
    return;
  }
  if (v === null && s.nullable === true) return;
  if ('const' in s && v !== s.const) errs.push(`${at}: ${JSON.stringify(v)} is not ${JSON.stringify(s.const)}`);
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
    if (typeof s.minLength === 'number' && v.length < s.minLength) errs.push(`${at}: shorter than ${s.minLength}`);
    if (s.format === 'date-time' && Number.isNaN(Date.parse(v))) errs.push(`${at}: not a date-time`);
  }
  if (typeof v === 'number') {
    if (typeof s.minimum === 'number' && v < s.minimum) errs.push(`${at}: below ${s.minimum}`);
    if (typeof s.maximum === 'number' && v > s.maximum) errs.push(`${at}: above ${s.maximum}`);
  }
  if (Array.isArray(v)) {
    if (typeof s.maxItems === 'number' && v.length > s.maxItems) errs.push(`${at}: more than ${s.maxItems} items`);
    if (typeof s.minItems === 'number' && v.length < s.minItems) errs.push(`${at}: fewer than ${s.minItems} items`);
    if (s.uniqueItems === true && new Set(v.map((x) => JSON.stringify(x))).size !== v.length) errs.push(`${at}: items repeat`);
    if (s.items && typeof s.items === 'object' && !Array.isArray(s.items)) v.forEach((x, i) => check(s.items as Schema, x, `${at}[${i}]`, errs));
  }
  if (typeOf(v) === 'object') {
    const o = v as Record<string, unknown>;
    if (typeof s.minProperties === 'number' && Object.keys(o).length < s.minProperties) errs.push(`${at}: fewer than ${s.minProperties} fields`);
    for (const k of (s.required as string[] | undefined) ?? []) if (!(k in o)) errs.push(`${at}: missing ${k}`);
    const props = (s.properties as Record<string, Schema> | undefined) ?? {};
    for (const [k, x] of Object.entries(o)) {
      if (props[k]) check(props[k], x, `${at}.${k}`, errs);
      else if (s.additionalProperties === false) errs.push(`${at}: ${k} is not in the API's answer`);
      else if (s.additionalProperties && typeof s.additionalProperties === 'object') check(s.additionalProperties as Schema, x, `${at}.${k}`, errs);
    }
  }
}
const problems = (s: Schema, v: unknown, at = '$'): string[] => {
  const e: string[] = [];
  check(s, v, at, e);
  return e;
};
/** The schema at a dotted path inside a named answer (`items[]` steps into array items). */
function schemaAt(name: string, path: string): Schema {
  let s: Schema = C.answers[name]!;
  const deref = (x: Schema): Schema => (typeof x.$ref === 'string' ? deref(C.answers[x.$ref]!) : Array.isArray(x.oneOf) ? deref((x.oneOf as Schema[]).at(-1)!) : x);
  for (const step of path.split('.')) {
    s = deref(s);
    if (step.endsWith('[]')) s = deref((s.properties as Record<string, Schema>)[step.slice(0, -2)]!).items as Schema;
    else s = (s.properties as Record<string, Schema>)[step]!;
  }
  s = deref(s);
  if (Array.isArray(s.anyOf)) s = (s.anyOf as Schema[]).find((x) => Array.isArray(x.enum)) ?? s;
  return s;
}
const enumAt = (name: string, path: string): readonly string[] => {
  const e = schemaAt(name, path).enum;
  if (!Array.isArray(e)) throw new Error(`no value set at ${name}.${path}`);
  return e as string[];
};

// ── real rows (shaped as the API answers them), the bases the value-set table edits ──
const H = (n: number) => n.toString(16).padStart(24, 'a');
const T = 1_765_000_000;
const real: Record<string, Record<string, unknown>> = {
  mailbox: {
    id: MB_MAIN, address: `ada@${PD_MAIN.name}`, display_name: 'Ada', signature_text: null, state: 'active', role: 'owner', unread: { inbox: 2, held: 0, spam: 1 },
    storage: { used_bytes: 1000, max_bytes: 2_147_483_648, as_of: T }, plus_addressing: true, created_at: T, revision: 1,
  },
  address: {
    id: H(1), mailbox_id: MB_MAIN, address: `shop@ada.${PD_MAIN.name}`, domain: 'subdomain', platform_domain_id: PD_MAIN.id, domain_id: null, kind: 'alias', generated: false,
    note: null, state: 'active', expires_at: null, created_at: T,
  },
  domain: {
    id: H(2), name: 'ada.example.test', name_unicode: 'ada.example.test', state: 'verified', review: null, mx_state: 'ok', dkim_state: 'ok', catch_all_enabled: false,
    catch_all_mailbox_id: null, realm_ids: [], last_check_at: T, next_check_at: T + 3600, created_at: T, revision: 1,
  },
  hook: {
    id: H(3), kind: 'incoming', target_kind: 'external', url: 'https://hooks.example.test/mail', computer_id: null, port: null, path: null, mailbox_ids: [], timeout_ms: 5000,
    on_timeout: 'spam', state: 'active', pause_reason: null, fail_streak: 0, secret_last4: 'k3Qz', created_at: T, updated_at: T,
  },
  delivery: { delivery_id: H(4), at: T, outcome: 'ok', http_status: 200, latency_ms: 120, decision: null, message_ref: null, attempt: 1, test: false },
  destination: { id: H(5), address: 'ada@example.com', state: 'confirmed', pause_reason: null, confirm_sends: 1, last_confirm_at: T, created_at: T, updated_at: T },
  fwdRule: {
    id: H(6), source_kind: 'mailbox', source_id: MB_MAIN, tag: null, destination_ids: [H(5)], mode: 'keep_copy', filter: 'passed_checks', state: 'active', effective_state: 'active',
    paused_destination_ids: [], created_at: T, updated_at: T,
  },
  send: {
    id: H(7), mailbox_id: MB_MAIN, kind: 'compose', state: 'queued', unconfirmed: false, block_reason: null, sent_copy: null, recipient_count: 1, size_bytes: 4200, created_at: T, updated_at: T,
    recipients: [{ idx: 0, role: 'to', domain: 'example.test', status: 'queued', internal: false, smtp_enhanced: null, attempts: 0, next_attempt_at: null, address: 'bo@example.test' }],
  },
  sendAnswer: { id: H(7), send_id: H(7), state: 'queued', unconfirmed: false, recipients: [{ idx: 0, role: 'to', domain: 'example.test', status: 'queued' }] },
  export: { id: H(8), mailbox_id: MB_MAIN, state: 'ready', size_bytes: 1_400_000, expires_at: T + 86400, created_at: T },
  senderRule: { id: H(9), mailbox_id: null, list: 'block', match: 'domain', value: 'spam.example.test', note: null, created_at: T },
  message: {
    mailbox_id: MB_MAIN, message_id: 'm0001', thread_id: 't0001', folder: 'inbox', from: 'bo@example.test', from_name: 'Bo', to_address_id: null, tag: null, subject: 'Hello',
    snippet: 'Hi', received_at: T, size: 4200, unread: true, flagged: false, has_attachments: false, verified_hoody_sender: false, send_id: null, trashed_at: null,
  },
  platformDomain: { id: PD_MAIN.id, name: PD_MAIN.name, is_default: true, subdomains: true, usable: false, reason: 'tier' },
  member: {
    id: H(14), project_id: PROJECT_SHARED, user_id: H(15), permission_level: 'read', created_at: '2026-11-01T10:00:00.000Z', updated_at: '2026-11-01T10:00:00.000Z',
    user: { id: H(15), username: 'bo', alias: 'Bo' },
  },
};
const set = (o: Record<string, unknown>, path: string, v: unknown): Record<string, unknown> => {
  const c = structuredClone(o);
  const steps = path.split('.');
  let cur: Record<string, unknown> = c;
  for (const s of steps.slice(0, -1)) cur = (s.endsWith('[]') ? (cur[s.slice(0, -2)] as Record<string, unknown>[])[0] : cur[s]) as Record<string, unknown>;
  cur[steps.at(-1)!] = v;
  return c;
};

interface ValueRow {
  readonly what: string;
  /** The answer schema and the field path inside it. */
  readonly answer: string;
  readonly field: string;
  readonly base: Record<string, unknown>;
  readonly parse: (r: unknown) => unknown;
  /** Some values only fit with other fields set (a paused hook has its reason, say). */
  readonly fit?: (row: Record<string, unknown>, v: string) => Record<string, unknown>;
  /** The logic.ts export that lists the same values, when it has one. */
  readonly list?: string;
  /** Where the parsed value of the field is (dotted; `*` is a map's or list's first entry; nothing there reads as
   *  "dropped"). Every API value must read as its own (not "other"); a value the API never sends
   *  must read as `unknown` (default "other"). Without it, a value the API never sends must still parse. */
  readonly read?: string;
  readonly unknown?: string;
  /** API values whose meaning is the neutral "other" (the API's own "won't say why"). */
  readonly neutral?: readonly string[];
  /** The strings prefix every read value (and "other") has words under. */
  readonly words?: string;
}
const usageOf = (patch: (u: Record<string, unknown>) => void) => {
  const u: Record<string, unknown> = {
    resets_at: T, items: [{ key: 'max_mailboxes', kind: 'count', max: 10, used: 1, source: 'plan' }],
    sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, mailboxes: [],
  };
  patch(u);
  return u;
};
/** The value at a dotted path of a parsed row. */
const at = (o: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((x, k) => {
    if (x instanceof Map) return k === '*' ? [...x.values()][0] : x.get(k);
    if (Array.isArray(x)) return x[k === '*' ? 0 : Number(k)];
    return x !== null && typeof x === 'object' ? (x as Record<string, unknown>)[k] : undefined;
  }, o) ?? 'dropped';
const VALUES: readonly ValueRow[] = [
  { what: 'mailbox state', answer: 'mailbox', field: 'state', base: real.mailbox!, parse: L.parseMailbox, read: 'state', fit: (r, v) => (v === 'deleting' ? { ...r, restore_until: T, restorable: true } : r) },
  { what: 'mailbox role', answer: 'mailbox', field: 'role', base: real.mailbox!, parse: L.parseMailbox, read: 'role' },
  { what: 'address kind', answer: 'address', field: 'kind', base: real.address!, parse: L.parseAddress, read: 'kind' },
  { what: 'address state', answer: 'address', field: 'state', base: real.address!, parse: L.parseAddress, read: 'state', words: 'addr.state.' },
  { what: 'domain state', answer: 'domainFull', field: 'state', base: real.domain!, parse: L.parseDomain, read: 'state', words: 'domain.state.', list: 'DOMAIN_STATES' },
  { what: 'domain mx state', answer: 'domainFull', field: 'mx_state', base: real.domain!, parse: L.parseDomain, read: 'mxState' },
  { what: 'domain dkim state', answer: 'domainFull', field: 'dkim_state', base: real.domain!, parse: L.parseDomain, read: 'dkimState' },
  { what: 'hook kind', answer: 'hook', field: 'kind', base: real.hook!, parse: L.parseHook, read: 'kind', list: 'HOOK_KINDS' },
  { what: 'hook target', answer: 'hook', field: 'target_kind', base: real.hook!, parse: L.parseHook, read: 'targetKind', list: 'HOOK_TARGETS', fit: (r, v) => (v === 'computer' ? { ...r, url: null, computer_id: H(11), port: 8080, path: '/mail' } : r) },
  { what: 'hook on_timeout', answer: 'hook', field: 'on_timeout', base: real.hook!, parse: L.parseHook, read: 'onTimeout', list: 'HOOK_ON_TIMEOUT' },
  { what: 'hook state', answer: 'hook', field: 'state', base: real.hook!, parse: L.parseHook, read: 'state', list: 'HOOK_STATES' },
  { what: 'hook delivery outcome', answer: 'delivery', field: 'outcome', base: real.delivery!, parse: L.parseHookDelivery, read: 'result', list: 'HOOK_OUTCOMES' },
  { what: 'forwarding destination state', answer: 'destination', field: 'state', base: real.destination!, parse: L.parseDestination, read: 'state', list: 'DEST_STATES' },
  { what: 'forwarding rule source', answer: 'fwdRule', field: 'source_kind', base: real.fwdRule!, parse: L.parseFwdRule, read: 'sourceKind', list: 'FWD_SOURCES', fit: (r, v) => (v === 'tag' ? { ...r, tag: 'github' } : r) },
  { what: 'forwarding rule mode', answer: 'fwdRule', field: 'mode', base: real.fwdRule!, parse: L.parseFwdRule, read: 'mode', list: 'FWD_MODES' },
  { what: 'forwarding rule filter', answer: 'fwdRule', field: 'filter', base: real.fwdRule!, parse: L.parseFwdRule, read: 'filter', list: 'FWD_FILTERS' },
  { what: 'forwarding rule state', answer: 'fwdRule', field: 'state', base: real.fwdRule!, parse: L.parseFwdRule, read: 'state', list: 'FWD_RULE_STATES', fit: (r, v) => ({ ...r, effective_state: v }) },
  { what: 'forwarding rule effective state', answer: 'fwdRule', field: 'effective_state', base: real.fwdRule!, parse: L.parseFwdRule, read: 'effectiveState' },
  { what: 'send state', answer: 'send', field: 'state', base: real.send!, parse: L.parseSend, read: 'state', list: 'SEND_STATES', fit: (r, v) => (v === 'sent' ? set(r, 'recipients[].status', 'sent') : r) },
  { what: 'send recipient role', answer: 'send', field: 'recipients[].role', base: real.send!, parse: L.parseSend, read: 'recipients.0.role' },
  { what: 'send recipient status', answer: 'send', field: 'recipients[].status', base: real.send!, parse: L.parseSend, read: 'recipients.0.status', list: 'RECIPIENT_STATES' },
  { what: 'send answer state (also the by-key read)', answer: 'sendAnswer', field: 'state', base: real.sendAnswer!, parse: L.parseSendAnswer, read: 'state' },
  { what: 'export state', answer: 'export', field: 'state', base: real.export!, parse: L.parseExport, read: 'state', list: 'EXPORT_STATES' },
  { what: 'sender rule list', answer: 'senderRule', field: 'list', base: real.senderRule!, parse: L.parseSenderRule, read: 'list', list: 'SENDER_LISTS' },
  { what: 'sender rule match', answer: 'senderRule', field: 'match', base: real.senderRule!, parse: L.parseSenderRule, read: 'match', list: 'SENDER_MATCHES' },
  { what: 'message folder', answer: 'message', field: 'folder', base: real.message!, parse: L.parseMessage, read: 'folder', list: 'FOLDERS' },
  { what: 'member level', answer: 'member', field: 'permission_level', base: real.member!, parse: L.parseMember, read: 'level', list: 'MEMBER_LEVELS' },
  { what: 'platform domain reason', answer: 'platformDomain', field: 'reason', base: real.platformDomain!, parse: (r) => L.parsePlatformDomains({ items: [r] }), read: '0.reason', words: 'pdomain.reason.' },
  { what: 'usage sending mode', answer: 'usage', field: 'sending.mode', base: usageOf(() => undefined), parse: L.parseUsage, read: 'sending.mode' },
  // Read as held or not: a state the API never sends still parses (the page shows the account as it can).
  { what: 'usage sending state', answer: 'usage', field: 'sending.state', base: usageOf(() => undefined), parse: L.parseUsage },
  { what: 'usage forwarding', answer: 'usage', field: 'forwarding.available', base: usageOf(() => undefined), parse: L.parseUsage, read: 'forwarding' },
  // A limit of a kind or key this page does not know is left out of the limits shown; the rest of usage still reads.
  { what: 'usage item kind', answer: 'usageItem', field: 'kind', base: usageOf(() => undefined), parse: L.parseUsage, read: 'items.*.kind', unknown: 'dropped', fit: (r, v) => set(r, 'items', [v === 'feature' ? { key: 'sharing_allowed', kind: v, allowed: true } : v === 'enum' ? { key: 'sending_mode', kind: v, value: 'full' } : v === 'days' ? { key: 'trash_days', kind: v, value: 30 } : { key: 'max_mailboxes', kind: v, max: 10 }]) },
  { what: 'usage key', answer: 'usageItem', field: 'key', base: usageOf(() => undefined), parse: L.parseUsage, read: 'items.*.key', unknown: 'dropped', list: 'LIMIT_KEYS', fit: (r, v) => set(r, 'items', [{ key: v, kind: 'count', max: 1 }]) },
  { what: 'account sending state', answer: 'account', field: 'sending_state', base: { state: 'active', subdomain: null, subdomain_catch_all: false, default_mailbox_id: null, sending_state: 'ok', holds: [], subdomain_changed_at: null, created_at: T }, parse: L.parseAccount },
  // `unavailable` is the API's neutral answer (it never says why): the page's neutral "other" wording is its meaning.
  { what: 'name check reason', answer: 'nameCheck', field: 'reason', base: { available: false, reason: 'lookalike' }, parse: L.parseAddressCheck, read: 'reason', neutral: ['unavailable'], words: 'addr.verdict.' },
];
/** A value the API never sends. */
const MUTANT = 'zz_not_an_api_value';

describe('mail contract: routes', () => {
  const declared: [string, Route][] = [...Object.entries(routes as Record<string, Route>), ['mailSummary', mailSummaryRoute as Route]];
  it.each(declared)('%s is an API route, with keys the API takes', (_name, r) => {
    const k = keyOf(r.method, r.path);
    const spec = C.routes[k];
    expect(spec, `${k} is not a route of the API`).toBeDefined();
    if (!spec) return;
    const unknownQuery = r.query.filter((q) => !(q in spec.query));
    expect(unknownQuery, `${k}: query keys the API does not take`).toEqual([]);
    const props = (spec.body?.properties as Record<string, unknown> | undefined) ?? {};
    const unknownBody = (r.body ?? []).filter((b) => !(b in props));
    expect(unknownBody, `${k}: body keys the API does not take`).toEqual([]);
  });
  it.skipIf(!API_SPEC)('the routes snapshot is the API spec as it is now (refresh with MAIL_API_OPENAPI)', () => {
    expect(canon(C.routes), `api-spec.mail.json differs from ${API_SPEC}`).toBe(canon(routesFrom(API_SPEC!)));
  });
  it('every JSON route the page answers for has a response schema the API declares', () => {
    expect(Object.keys(C.answerOf).filter((k) => C.routes[k] && !C.routes[k]!.answer)).toEqual([]);
  });
  it('a declared answer refuses a row the API never sends (the check can fail)', () => {
    const decl = C.routes['GET /mail/forwarding/destinations']!.answer!;
    const ok = { statusCode: 200, message: 'ok', data: { items: [real.destination], pagination: null } };
    const bad = { ...ok, data: { ...ok.data, items: [{ ...real.destination, state: MUTANT }] } };
    expect(problems(decl, bad).some((e) => e.includes(MUTANT))).toBe(true);
    expect(problems(decl, { message: 'ok', data: ok.data }).some((e) => e.includes('missing statusCode'))).toBe(true);
  });
  it('the hand-kept answers agree with the declared ones: the same value sets, no field the API does not declare', () => {
    const bad: string[] = [];
    const deref = (x: Schema | undefined): Schema | undefined => {
      if (!x) return x;
      if (typeof x.$ref === 'string') return deref(C.answers[x.$ref]);
      const alts = (x.anyOf ?? x.oneOf) as Schema[] | undefined;
      return alts ? deref(alts.find((y) => y.type !== 'null') ?? alts[0]) : x;
    };
    // An answer kept by hand as alternatives (one shape per state) is held per alternative: its values are among the declared ones.
    const walk = (hand: Schema | undefined, decl: Schema | undefined, at: string, seen: Set<Schema>, part = false): void => {
      let h = hand;
      while (h && typeof h.$ref === 'string') h = C.answers[h.$ref];
      const alts = ((h?.anyOf ?? h?.oneOf) as Schema[] | undefined)?.filter((y) => y.type !== 'null');
      if (alts && alts.length > 1) {
        for (const x of alts) walk(x, decl, at, seen, true);
        return;
      }
      h = deref(h);
      const d = deref(decl);
      if (!h || !d || seen.has(h)) return;
      const next = new Set(seen).add(h);
      if (Array.isArray(h.enum) && Array.isArray(d.enum)) {
        const a = [...(h.enum as unknown[])].filter((v) => v !== null).sort() as string[], b = [...(d.enum as unknown[])].filter((v) => v !== null).sort() as string[];
        if (part ? a.some((v) => !b.includes(v)) : JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${at}: hand-kept ${JSON.stringify(a)}, declared ${JSON.stringify(b)}`);
      }
      if (h.items || d.items) walk(h.items as Schema | undefined, d.items as Schema | undefined, `${at}[]`, next, part);
      const hp = (h.properties as Record<string, Schema> | undefined) ?? {}, dp = (d.properties as Record<string, Schema> | undefined) ?? {};
      if (Object.keys(dp).length === 0) return;
      for (const k of Object.keys(hp)) {
        if (!(k in dp)) bad.push(`${at}.${k}: kept by hand, not declared by the API`);
        else walk(hp[k], dp[k], `${at}.${k}`, next, part);
      }
    };
    for (const [k, name] of Object.entries(C.answerOf)) {
      const decl = C.routes[k]?.answer;
      const data = deref((decl?.properties as Record<string, Schema> | undefined)?.data);
      if (data) walk(C.answers[name], data, `${k} ${name}`, new Set());
    }
    expect(bad.join('\n')).toBe('');
  });
  it('every route the contract answers for has an answer schema', () => {
    expect(Object.keys(C.answerOf).filter((k) => !C.routes[k])).toEqual([]);
    expect(Object.values(C.answerOf).filter((n) => !C.answers[n])).toEqual([]);
  });
});

describe('mail contract: value sets', () => {
  it.each(VALUES.map((v) => [v.what, v] as const))('%s: every API value has its own meaning, a value the API never sends reads as other', (_w, row) => {
    const values = enumAt(row.answer, row.field);
    const fails: string[] = [];
    const rowWith = (v: string) => (row.fit ?? ((x) => x))(set(row.base, row.field, v), v);
    const words = strings as Record<string, string>;
    for (const v of values) {
      const p = row.parse(rowWith(v));
      if (p === null) {
        fails.push(v);
        continue;
      }
      if (!row.read) continue;
      const got = at(p, row.read);
      if (got === (row.unknown ?? 'other') && !row.neutral?.includes(v)) fails.push(`${v} (no meaning of its own)`);
      else if (row.words && !(`${row.words}${String(got)}` in words)) fails.push(`${v} (no words ${row.words}${String(got)})`);
    }
    expect(fails, `API values of ${row.what} the page refuses or misreads (the API sends ${JSON.stringify(values)})`).toEqual([]);
    const p = row.parse(rowWith(MUTANT));
    expect(p, `${row.what}: a value the API never sends must not break the read`).not.toBeNull();
    if (p !== null && row.read) expect(at(p, row.read), `${row.what}: a value the API never sends reads as ${row.unknown ?? 'other'}`).toBe(row.unknown ?? 'other');
    if (row.words) expect(`${row.words}other` in words, `${row.what}: words for other`).toBe(true);
  });
  it.each(VALUES.filter((v) => v.list).map((v) => [v.list!, v] as const))('%s lists exactly the API values', (name, row) => {
    const list = (L as Record<string, unknown>)[name];
    if (list === undefined) return; // not exported (yet): the row above still holds the parser to the API
    expect([...(list as readonly string[])].sort(), `${name} vs the API`).toEqual([...enumAt(row.answer, row.field)].sort());
  });
  const NULLABLE: readonly (readonly [string, Record<string, unknown>, (r: unknown) => unknown])[] = [
    ['mailbox', real.mailbox!, L.parseMailbox], ['address', real.address!, L.parseAddress], ['domainFull', real.domain!, L.parseDomain], ['hook', real.hook!, L.parseHook],
    ['delivery', real.delivery!, L.parseHookDelivery], ['destination', real.destination!, L.parseDestination], ['fwdRule', real.fwdRule!, L.parseFwdRule], ['send', real.send!, L.parseSend],
    ['export', real.export!, L.parseExport], ['senderRule', real.senderRule!, L.parseSenderRule], ['message', real.message!, L.parseMessage],
  ];
  it.each(NULLABLE)('%s: every field the API may send as null still parses when it is null', (name, base, parse) => {
    const props = (C.answers[name]!.properties ?? {}) as Record<string, Schema>;
    const allowsNull = (s: Schema): boolean => (Array.isArray(s.type) && s.type.includes('null')) || (Array.isArray(s.anyOf) && (s.anyOf as Schema[]).some((x) => x.type === 'null'));
    // A hook's own target field is what makes it a hook of that target: null there is a contradiction, not a null field.
    const own = name === 'hook' ? ['url'] : [];
    const refused = Object.entries(props).filter(([k, s]) => k in base && !own.includes(k) && allowsNull(s) && parse({ ...base, [k]: null }) === null).map(([k]) => k);
    expect(refused, `${name}: null fields the page refuses`).toEqual([]);
  });
  it('the real rows the table edits are real (each validates against its API answer)', () => {
    const bad: string[] = [];
    for (const row of VALUES) bad.push(...problems(C.answers[row.answer === 'usageItem' ? 'usage' : row.answer]!, row.base, row.what));
    expect(bad.join('\n')).toBe('');
  });
});

// ── fixtures: every answer they give for an API route validates ──
const DOMAIN_ID = 'd0' + '1'.padStart(22, '0');
const HOOK_ID = '40' + '1'.padStart(22, '0');
/** A hook edit as the drawer makes it: the real hook (one that decides, so its timeout is editable), the fields the
 *  user changed, and hookPatch's body for it. */
function hookEdit(change: Partial<L.HookDraft>): Record<string, unknown> {
  const before = L.parseHook({ ...real.hook, kind: 'incoming_strict' })!;
  const draft: L.HookDraft = { target: before.targetKind === 'computer' ? 'computer' : 'external', url: before.url ?? '', computer: before.computerId ?? undefined, port: before.port ?? 0, path: before.path ?? '/', mailboxIds: before.mailboxIds, timeoutMs: before.timeoutMs, onTimeout: before.onTimeout === 'other' ? 'spam' : before.onTimeout, ...change };
  const patch = L.hookPatch(before, draft);
  if (Object.keys(patch).length === 0) throw new Error('a sample edit that changes nothing');
  return patch;
}
const SEND_ID = '5e' + 'b'.padStart(22, '0');
const ADDR_ID = 'ad' + '1'.padStart(22, '0');
const DEST_ID = 'de' + '1'.padStart(22, '0');
const RULE_ID = 'f0' + '1'.padStart(22, '0');
const PARAMS: Record<string, string> = { id: MB_MAIN, mid: 'm0001', tid: 't0001', aid: 'a1', oid: '0e' + '1'.padStart(22, '0'), upload_id: H(12), pid: PROJECT_SHARED };
/** The id a route's `:id` names, by the resource the path starts with. */
function idFor(path: string): string {
  if (path.startsWith('/mail/domains/')) return DOMAIN_ID;
  if (path.startsWith('/mail/hooks/')) return HOOK_ID;
  if (path.startsWith('/mail/sends/')) return SEND_ID;
  if (path.startsWith('/mail/addresses/')) return ADDR_ID;
  if (path.startsWith('/mail/forwarding/destinations/')) return DEST_ID;
  if (path.startsWith('/mail/forwarding/rules/')) return RULE_ID;
  if (path.startsWith('/mail/sender-rules/')) return '70' + '1'.padStart(22, '0');
  return PARAMS.id!;
}
const fill = (path: string) => path.replace(/:([A-Za-z_]+)/g, (_m, p: string) => (p === 'id' ? idFor(path) : (PARAMS[p] ?? 'x')));

async function answerOf(rule: FixtureRule, req: FixtureRequest): Promise<FixtureAnswer | null> {
  if (rule.when && !rule.when(req)) return null;
  return typeof rule.answer === 'function' ? await rule.answer(req) : rule.answer;
}
const QUERY: Record<string, Record<string, string>> = {
  'GET /mail/addresses/check': { local_part: 'fresh-name' },
  'GET /mail/account/subdomain/check': { label: 'fresh-label' },
  'GET /mail/mailboxes/{}/from-check': { local_part: 'ada' },
  'GET /mail/tags': { mailbox_id: MB_MAIN },
};

describe('mail contract: fixture answers', () => {
  const states = Object.entries(fixtures.states as Record<string, readonly FixtureRule[]>);
  it.each(states)('state %s answers reads as the API does', async (_s, rules) => {
    const bad: string[] = [];
    // The account first: its first read starts the state's world again.
    const ordered = [...rules].sort((a, b) => Number(b.route.path === '/mail/account') - Number(a.route.path === '/mail/account'));
    for (const rule of ordered) {
      if (rule.route.method !== 'GET') continue;
      const k = keyOf(rule.route.method, rule.route.path);
      const name = C.answerOf[k];
      if (!name) continue; // byte routes and routes of other pages
      const req: FixtureRequest = { route: rule.route, method: 'GET', path: '/api/v1' + fill(rule.route.path), query: QUERY[k] ?? {}, body: undefined, target: null, n: 1 };
      const a = await answerOf(rule, req);
      if (!a || a.raw || a.delayMs || (a.status ?? 200) >= 300) continue;
      const data = (a.body as { data?: unknown } | undefined)?.data;
      bad.push(...problems(C.answers[name]!, data, k));
      // And the whole answer against the response schema the API declares for the route.
      const declared = C.routes[k]?.answer;
      if (declared) bad.push(...problems(declared, a.body, `${k} (declared)`));
    }
    expect(bad.join('\n')).toBe('');
  });
});

describe('mail contract: fixture answers to writes', () => {
  it('in the default state every write the data layer makes is answered as the API does', async () => {
    const rules = fixtures.states[fixtures.default] as readonly FixtureRule[];
    const bad: string[] = [];
    // A first read of the account starts the state's world again: each write meets the world as it starts.
    const reset = rules.find((r) => r.route === routes.account);
    for (const [name, ch] of changes) {
      if (reset) await answerOf(reset, { route: routes.account, method: 'GET', path: '/api/v1/mail/account', query: {}, body: undefined, target: null, n: 1 });
      const k = keyOf(ch.route.method, ch.route.path);
      const answerName = C.answerOf[k];
      const rule = rules.find((r) => r.route === ch.route);
      const v = SAMPLES[name]?.[0];
      if (!answerName || !rule || v === undefined || !ch.input) continue;
      const built = ch.input(v as never) as { params?: Record<string, string>; query?: Record<string, string>; body?: unknown };
      const lost = ch.route.params.filter((p) => typeof built.params?.[p] !== 'string');
      if (lost.length > 0) {
        bad.push(`${name}: the sample here no longer fits the change's input (no ${lost.join(', ')})`);
        continue;
      }
      const path = '/api/v1' + ch.route.path.replace(/:([A-Za-z_]+)/g, (_m, p: string) => built.params?.[p] ?? '');
      const req: FixtureRequest = { route: ch.route, method: ch.route.method, path, query: built.query ?? {}, body: built.body, target: null, idem: 'contract-key', n: 1 };
      const a = await answerOf(rule, req);
      if (!a || a.raw || ((a.status ?? 200) >= 300 && a.status !== 204)) continue;
      if (a.status === 204) {
        bad.push(`${name} (${k}): answered 204 with no body; the API answers 200 with ${answerName}`);
        continue;
      }
      bad.push(...problems(C.answers[answerName]!, (a.body as { data?: unknown } | undefined)?.data, `${name} (${k})`));
      const declared = C.routes[k]?.answer;
      if (declared) bad.push(...problems(declared, a.body, `${name} (${k}, declared)`));
    }
    expect(bad.join('\n')).toBe('');
  });
});

// ── request bodies the data layer builds ──
const MID = { mb: MB_MAIN, mid: 'm0001' };
/** What the screens pass each change (several variants where a choice changes the body). */
const SAMPLES: Record<string, readonly unknown[]> = {
  activate: [{ label: 'ada', pd: PD_MAIN.id }, {}],
  subdomainSet: [{ label: 'ada-two', pd: PD_MAIN.id, withMailboxes: true }],
  subdomainRemove: [{ withMailboxes: true }],
  accountSet: [{ defaultMailbox: MB_MAIN }, { catchAll: true }],
  domainAdd: [{ name: 'ada.example.test' }],
  domainCheck: [{ id: DOMAIN_ID, before: null }],
  domainSet: [{ id: DOMAIN_ID, catchAll: true, target: MB_MAIN }, { id: DOMAIN_ID, catchAll: false }],
  domainRemove: [{ id: DOMAIN_ID, withMailboxes: true }],
  mailboxAdd: [{ local: 'work', domain: 'base', pd: PD_MAIN.id, name: 'Work' }, { local: 'work', domain: 'subdomain' }, { local: 'work', domain: 'custom', did: DOMAIN_ID }],
  mailboxSet: [{ id: MB_MAIN, patch: { display_name: 'Ada', signature_text: 'Ada' } }, { id: MB_MAIN, patch: { retention_days: 'none', trash_days: 30, plus_addressing: false } }, { id: MB_MAIN, patch: { realm_ids: [] }, shown: 3 }],
  mailboxRemove: [{ id: MB_MAIN }],
  mailboxRestore: [{ id: MB_MAIN }],
  addressAdd: [{ mailbox: MB_MAIN, kind: 'alias', local: 'shop', domain: 'subdomain', note: 'Shop' }, { mailbox: MB_MAIN, kind: 'throwaway', expires: T + 86400 }],
  addressSet: [{ id: ADDR_ID, state: 'paused' }, { id: ADDR_ID, note: 'Shop' }, { id: ADDR_ID, note: null }],
  addressBurn: [{ id: ADDR_ID, mailbox: MB_MAIN }],
  messageSet: [{ ...MID, read: true }, { ...MID, folder: 'archive' }, { ...MID, flagged: true }],
  batch: ['read', 'unread', 'archive', 'spam', 'not_spam', 'trash', 'restore', 'delete_forever'].map((action) => ({ items: [MID], action })),
  messageTrash: [MID, { ...MID, permanent: true }],
  messageRestore: [MID],
  trashEmpty: [MB_MAIN],
  report: ['spam', 'phishing', 'malware', 'other', 'not_spam'].map((kind) => ({ ...MID, kind, note: 'Looks wrong' })),
  view: [{ ...MID, images: 'none' }, { ...MID, images: 'proxy' }],
  exportStart: [{ mb: MB_MAIN }, { mb: MB_MAIN, folder: 'inbox' }],
  exportRemove: [{ id: H(8), mb: MB_MAIN }],
  uploadRemove: [{ mb: MB_MAIN, upload: H(12) }],
  send: [{ mb: MB_MAIN, draft: 'd1', to: ['bo@example.test'], cc: [], bcc: [], subject: 'Hi', text: 'Hello', uploads: [], signature: true, fromAddress: H(1), unsubscribe: false }],
  reply: [{ ...MID, draft: 'd1', all: false, text: 'Thanks', uploads: [], signature: true }],
  forward: [{ ...MID, draft: 'd1', to: ['bo@example.test'], cc: [], bcc: [], text: 'See below', fromAddress: H(1) }],
  sendCancel: [H(7)],
  senderRuleAdd: [{ mailbox: MB_MAIN, list: 'block', match: 'address', value: 'bo@example.test' }],
  senderRuleAddAccount: [{ list: 'allow', match: 'domain', value: 'example.test', note: 'Work' }],
  senderRuleRemove: [{ id: H(9), mb: MB_MAIN }, { id: H(9), mb: null }],
  senderRuleRemoveAccount: [H(9)],
  optoutAdd: [{ mb: MB_MAIN, address: 'bo@example.test' }],
  optoutRemove: [{ mb: MB_MAIN, id: H(10) }],
  hookAdd: [
    { kind: 'incoming', target: 'external', url: 'https://hooks.example.test/mail', mailboxes: [], timeoutMs: 5000, onTimeout: 'spam' },
    { kind: 'incoming_strict', target: 'computer', computer: H(11), port: 8080, path: '/mail', mailboxes: [MB_MAIN], timeoutMs: 3000, onTimeout: 'tempfail' },
    { kind: 'presend', target: 'external', url: 'https://hooks.example.test/out', mailboxes: [], timeoutMs: 2000, onTimeout: 'spam' },
  ],
  hookSet: [
    { id: HOOK_ID, state: 'paused' },
    { id: HOOK_ID, patch: hookEdit({ timeoutMs: 4000 }) },
    { id: HOOK_ID, patch: hookEdit({ mailboxIds: [MB_MAIN] }) },
  ],
  // What the edit drawer sends (logic.ts hookPatch): only the changed fields; a changed target goes whole with its kind.
  hookEdit: [
    { id: HOOK_ID, patch: hookEdit({ url: 'https://hooks.example.test/other', timeoutMs: 4000 }) },
    { id: HOOK_ID, patch: hookEdit({ target: 'computer', computer: '5f0000000000000000000001', port: 8080, path: '/mail' }) },
    { id: HOOK_ID, patch: hookEdit({ target: 'computer', computer: '5f0000000000000000000001', port: 8080, path: '/mail', mailboxIds: [MB_MAIN], timeoutMs: 3000, onTimeout: 'tempfail' }) },
  ],
  hookRemove: [HOOK_ID],
  hookRotate: [{ id: HOOK_ID, last4: 'k3Qz' }],
  hookTest: [HOOK_ID],
  aiFilterSet: [{ mb: MB_MAIN, patch: { enabledIn: true, enabledOut: false, model: 'hoody-ai/hoody-free', rulesIn: 'Keep receipts', rulesOut: '', strict: false } }, { mb: MB_MAIN, patch: { strict: true } }, { mb: MB_MAIN, patch: { model: null } }],
  aiFilterOutOff: [{ mb: MB_MAIN }],
  aiFilterTest: [MID],
  autoReplySet: [{ mb: MB_MAIN, enabled: true, subject: 'Away', body: 'Back Monday', startsAt: T * 1000, endsAt: (T + 7 * 86400) * 1000, onceDays: 4 }, { mb: MB_MAIN, enabled: true, subject: 'Away', body: 'Back soon', startsAt: null, endsAt: null, onceDays: 4 }],
  autoReplyOff: [MB_MAIN],
  pgpAdd: [{ address: H(1), armored: '-----BEGIN PGP PUBLIC KEY BLOCK-----\nx\n-----END PGP PUBLIC KEY BLOCK-----' }],
  pgpSet: [{ id: H(13), wkd: true }],
  pgpRemove: [{ id: H(13), mb: MB_MAIN }],
  destinationAdd: [{ address: 'ada@example.com' }],
  destinationRemove: [DEST_ID],
  destinationResend: [{ id: DEST_ID, last: null }],
  destinationResume: [{ id: DEST_ID, state: 'confirmed' }],
  fwdRuleAdd: [
    { sourceKind: 'mailbox', sourceId: MB_MAIN, destinations: [H(5)], mode: 'keep_copy', filter: 'passed_checks' },
    { sourceKind: 'tag', sourceId: MB_MAIN, tag: 'github', destinations: [H(5)], mode: 'forward_only', filter: 'allowlist_only' },
  ],
  fwdRuleSet: [{ id: RULE_ID, state: 'paused' }, { id: RULE_ID, patch: { mode: 'forward_only' } }],
  fwdRuleEdit: [{ id: RULE_ID, patch: { mode: 'forward_only', filter: 'allowlist_only', destination_ids: [H(5)] } }],
  fwdRuleRemove: [RULE_ID],
  mailboxShare: [{ id: MB_MAIN, project: PROJECT_SHARED }, { id: MB_MAIN, project: null }],
};

interface ChangeLike {
  readonly route: Route;
  readonly input?: (v: never) => { params?: Record<string, string>; body?: unknown; query?: Record<string, string> };
}

/** What core sends for a call: the request its route builds from the input (a refusal is a problem), and every query
 *  key the API requires present. Returns the query as sent. */
function sent(name: string, r: Route, built: ReturnType<NonNullable<ChangeLike['input']>>, bad: string[]): Record<string, string> | undefined {
  const k = keyOf(r.method, r.path);
  const b = build(r, built as never);
  if ('refused' in b) {
    bad.push(`${name} (${k}): core refuses the call it builds (${b.refused})`);
    return undefined;
  }
  const missing = (C.routes[k]?.required ?? []).filter((q) => !(q in b.query));
  if (missing.length > 0) bad.push(`${name} (${k}): leaves out the required query ${missing.join(', ')}`);
  return { ...b.query };
}
const changes = Object.entries((mailTable.changes ?? {}) as Record<string, ChangeLike>);

/** A query value the Hub sends (a string) fits the API's parameter schema. */
function queryProblems(k: string, query: Record<string, string> | undefined): string[] {
  const spec = C.routes[k]?.query ?? {};
  const out: string[] = [];
  for (const [name, v] of Object.entries(query ?? {})) {
    const s = spec[name];
    if (!s) {
      out.push(`${k}: query ${name} is not one the API takes`);
      continue;
    }
    const value = s.type === 'boolean' ? (v === 'true' ? true : v === 'false' ? false : v) : s.type === 'integer' || s.type === 'number' ? (/^\d+$/.test(v) ? Number(v) : v) : v;
    out.push(...problems(s, value, `${k}?${name}`));
  }
  return out;
}

/** What the screens pass each read (the ones with a query to check). */
const READS: Record<string, readonly unknown[]> = {
  messages: [{ mailbox: MB_MAIN, folder: 'inbox', q: 'invoice', tag: 'github', unread: true, att: true, cursor: 'c1' }, { folder: 'sent', status: 'deferred' }],
  threads: [{ folder: 'inbox', unread: true }],
  sends: [{ mailbox: MB_MAIN, state: 'deferred' }],
  domains: [{ state: 'failing', sort: 'name' }, undefined],
  domainsAccount: [undefined, { cursor: H(20) }],
  hookDeliveries: [{ id: HOOK_ID, result: 'timeout', cursor: 'c1' }],
  senderRules: [{ mailbox: MB_MAIN, list: 'block' }],
  projects: [undefined],
  members: [PROJECT_SHARED],
  addressCheck: [{ local: 'shop', domain: 'base', pd: PD_MAIN.id }, { local: 'shop', domain: 'custom', did: DOMAIN_ID }],
  subdomainCheck: [{ label: 'ada', pd: PD_MAIN.id }],
  fromCheck: [{ mb: MB_MAIN, local: 'shop', domain: 'subdomain' }, { mb: MB_MAIN, local: 'shop', domain: 'custom', did: DOMAIN_ID }],
  tags: [MB_MAIN],
  receipt: [{ route: 'MBX-2', key: 'contract-key' }],
  sendByKey: [{ mb: MB_MAIN, key: 'contract-key' }],
  pgpKeys: [MB_MAIN],
  mailboxes: [undefined, { cursor: H(20) }],
  mailbox: [MB_MAIN],
  addresses: [undefined, { mailbox: MB_MAIN, kind: 'throwaway', state: 'burned', cursor: H(20) }],
  thread: [{ mb: MB_MAIN, tid: 't0001' }],
  message: [MID, { ...MID, headers: true }],
  sendOne: [H(7)],
  domain: [DOMAIN_ID],
  hook: [HOOK_ID],
  senderRulesAccount: [undefined, { list: 'allow', cursor: H(20) }],
  optouts: [{ mb: MB_MAIN }, { mb: MB_MAIN, cursor: H(20) }],
  aiFilter: [MB_MAIN],
  autoReply: [MB_MAIN],
  exports: [MB_MAIN],
};

describe('mail contract: request bodies', () => {
  it('every change has the shapes the screens send it listed here', () => {
    expect(changes.map(([n]) => n).filter((n) => !SAMPLES[n])).toEqual([]);
  });
  it.each(changes)('%s sends what the API takes', (name, ch) => {
    const k = keyOf(ch.route.method, ch.route.path);
    const spec = C.routes[k];
    expect(spec, `${k} is not a route of the API`).toBeDefined();
    if (!spec || !ch.input) return;
    const bad: string[] = [];
    for (const v of SAMPLES[name] ?? []) {
      const built = ch.input(v as never);
      bad.push(...queryProblems(k, sent(name, ch.route, built, bad)));
      const body = built.body;
      if (spec.body) bad.push(...problems(spec.body, body ?? {}, `${name} body`));
      else if (body !== undefined && (typeof body !== 'object' || body === null || Object.keys(body).length > 0)) bad.push(`${name}: sends a body the API does not take`);
    }
    expect(bad.join('\n')).toBe('');
  });
  it('the AI filter: one changed setting is the whole body, and an empty body is refused', () => {
    const ch = (mailTable.changes as unknown as Record<string, ChangeLike>).aiFilterSet!;
    const body = (patch: object) => ch.input!({ mb: MB_MAIN, patch } as never).body;
    expect(body({ strict: true })).toEqual({ strict_mode: true });
    expect(body({ model: null })).toEqual({ model: null });
    const spec = C.routes[keyOf(ch.route.method, ch.route.path)]!.body!;
    expect(problems(spec, body({ model: null }))).toEqual([]);
    expect(problems(spec, {})).toEqual(['$: fewer than 1 fields']);
  });
  it('reads send only query values the API takes', () => {
    const reads = Object.entries((mailTable.reads ?? {}) as Record<string, ChangeLike>);
    const bad: string[] = [];
    for (const [name, r] of reads) {
      if (!r.input) continue;
      for (const v of READS[name] ?? []) bad.push(...queryProblems(keyOf(r.route.method, r.route.path), sent(name, r.route, r.input(v as never), bad)));
    }
    expect(bad.join('\n')).toBe('');
  });
  it('every read that takes an input has a sample here', () => {
    const reads = Object.entries((mailTable.reads ?? {}) as Record<string, ChangeLike>);
    expect(reads.filter(([n, r]) => r.input && !READS[n]).map(([n]) => n)).toEqual([]);
  });
  it('the tags read sends the mailbox the API requires, and the fixtures refuse it without one', async () => {
    const tags = (mailTable.reads as Record<string, ChangeLike>).tags!;
    expect(C.routes[keyOf(tags.route.method, tags.route.path)]?.required).toContain('mailbox_id');
    const bad: string[] = [];
    expect(sent('tags', tags.route, tags.input!(MB_MAIN as never), bad)).toMatchObject({ mailbox_id: MB_MAIN });
    sent('tags', tags.route, tags.input!(undefined as never), bad);
    expect(bad.join('\n')).toMatch(/required query mailbox_id/);
    const rule = (fixtures.states[fixtures.default] as readonly FixtureRule[]).find((r) => r.route === tags.route)!;
    const a = await answerOf(rule, { route: tags.route, method: 'GET', path: '/api/v1/mail/tags', query: {}, body: undefined, target: null, n: 1 });
    expect(a?.status).toBe(400);
  });
});
