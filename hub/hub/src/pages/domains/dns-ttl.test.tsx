// Vitest: a record's cache time (TTL) on the DNS tab, and an ending with no grace period on Prices and at checkout.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply, type FixtureAnswer, type FixtureRequest, type FixtureRule } from '@core';
import { table } from './data';
import {
  TTL_DEFAULT, diffRecordSets, noLateRenewal, parseDnsList, parseRecordLines, recordLine, recordProblem, sameRecordSet, ttlUnit, type RecordInput, type TtlRule,
} from './logic';
import fixtures, { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
  vi.unstubAllGlobals();
});

const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const RULE: TtlRule = { min: 300, max: 86400, def: TTL_DEFAULT };
const dialogNamed = (name: string) => screen.findByRole('dialog', { name });
const fieldIn = (dialog: HTMLElement, label: string) => within(dialog).getByLabelText(label) as HTMLInputElement;
const filled = (s: string, vars: Record<string, string | number>) => Object.entries(vars).reduce((a, [k, v]) => a.split(`{{${k}}}`).join(String(v)), s);
const rowOf = (el: HTMLElement) => el.closest('li, tr, [role="row"]') as HTMLElement;
const tld = (t: string, o: Record<string, unknown> = {}) => ({
  tld: t, modes: ['own_name'], currency: 'USD', register_cents: 1000, renew_cents: 1000, post_expiry_renew_cents: 1000, restore_cents: 9999,
  first_year_discount: null, grace_days: 40, redemption_days: 30, min_years: 1, max_years: 10, https_only: false, ...o,
});
/** The bodies one write route was sent, the fixtures still answering it. */
function capture(route: (typeof routes)[keyof typeof routes]) {
  const bodies: unknown[] = [];
  // Never answers: its `when` notes the body and lets the fixtures answer as usual.
  const rule = reply(route, () => ok({}), {
    when: (req: FixtureRequest) => {
      bodies.push(req.body);
      return false;
    },
  });
  return { bodies, rule };
}

describe('TTL in the records as text', () => {
  it('a line takes an optional cache time between the name and the type; without one the record gets the default', () => {
    const p = parseRecordLines('www 300 A 192.0.2.10\napi A 192.0.2.11\nmail 600 IN MX 10 mx.example.net\nold IN 900 A 192.0.2.12', 'ada.dev', undefined, undefined, RULE);
    expect(p.problems).toEqual([]);
    expect(p.records.map((r) => [r.name, r.ttl])).toEqual([['www', 300], ['api', TTL_DEFAULT], ['mail', 600], ['old', 900]]);
  });

  it('a cache time outside 300 to 86400 seconds is a problem of its line', () => {
    const p = parseRecordLines('www 60 A 192.0.2.10\napi 90000 A 192.0.2.11', 'ada.dev', undefined, undefined, RULE);
    expect(p.problems).toEqual([{ line: 1, key: 'dns.problem.ttl' }, { line: 2, key: 'dns.problem.ttl' }]);
  });

  it('where the DNS takes no cache time, a written one is read past and no record carries one', () => {
    const p = parseRecordLines('www 300 A 192.0.2.10', 'ada.dev');
    expect(p.problems).toEqual([]);
    expect(p.records[0]).toEqual({ type: 'A', name: 'www', value: '192.0.2.10' });
  });

  it('round trip: the default is never written, any other cache time is, and each line reads back as the same record', () => {
    const records: RecordInput[] = [
      { type: 'A', name: 'www', value: '192.0.2.10', ttl: TTL_DEFAULT },
      { type: 'TXT', name: '_dmarc', value: 'v=DMARC1; p=none', ttl: 86400 },
      { type: 'MX', name: '@', value: 'mx.example.net', priority: 10, ttl: 300 },
    ];
    const text = records.map((r) => recordLine(r)).join('\n');
    expect(text).toBe('www A 192.0.2.10\n_dmarc 86400 TXT "v=DMARC1; p=none"\n@ 300 MX 10 mx.example.net');
    const back = parseRecordLines(text, 'ada.dev', undefined, undefined, RULE);
    expect(back.problems).toEqual([]);
    expect(back.records).toEqual(records);
    expect(sameRecordSet(back.records, records)).toBe(true);
  });

  it('Hoody\'s own export reads back: header comments, $ORIGIN of this domain, $TTL, `name ttl IN TYPE data`; managed lines skipped', () => {
    // The API's zone file export for a domain whose DNS sets TTLs, verbatim in shape
    const exported = [
      '; Zone file for example.com (version 12)',
      '; Exported from Hoody. Records only: add the SOA and NS records of the DNS service you load this into.',
      '$ORIGIN example.com.',
      '$TTL 3600',
      '@        3600  IN MX    10 mx1.example.net.',
      '@        3600  IN TXT   "v=spf1 include:example.net -all"',
      '_dmarc   86400 IN TXT   "v=DMARC1; p=quarantine"',
      'api      300   IN A     192.0.2.10',
      'www      3600  IN CNAME p-7f3c2a.example.net. ; managed by Hoody point; remove when you leave Hoody',
      'hdy1._domainkey 3600 IN CNAME hdy1._domainkey.mail.example.net. ; managed by Hoody mail; remove when you leave Hoody',
      '',
    ].join('\n');
    const p = parseRecordLines(exported, 'example.com', undefined, undefined, RULE);
    expect(p.problems).toEqual([]);
    // the person's own four records; the two lines Point and Email keep are not theirs and are left out
    expect(p.records).toEqual([
      { type: 'MX', name: '@', value: 'mx1.example.net', priority: 10, ttl: 3600 },
      { type: 'TXT', name: '@', value: 'v=spf1 include:example.net -all', ttl: 3600 },
      { type: 'TXT', name: '_dmarc', value: 'v=DMARC1; p=quarantine', ttl: 86400 },
      { type: 'A', name: 'api', value: '192.0.2.10', ttl: 300 },
    ]);
    // printed again (the default not written) and read again: the same records
    const again = parseRecordLines(p.records.map((r) => recordLine(r)).join('\n'), 'example.com', undefined, undefined, RULE);
    expect(again.records).toEqual(p.records);
    expect(p.records.map((r) => recordLine(r))).toEqual(['@ MX 10 mx1.example.net', '@ TXT "v=spf1 include:example.net -all"', '_dmarc 86400 TXT "v=DMARC1; p=quarantine"', 'api 300 A 192.0.2.10']);
  });

  it('$TTL sets the default of the lines after it; another $ORIGIN, an out-of-range $TTL or another directive is a line problem', () => {
    const p = parseRecordLines('$TTL 600\nwww A 192.0.2.10\nmail 900 A 192.0.2.11\n$TTL 3600\napi A 192.0.2.12', 'example.com', undefined, undefined, RULE);
    expect(p.problems).toEqual([]);
    expect(p.records.map((r) => [r.name, r.ttl])).toEqual([['www', 600], ['mail', 900], ['api', 3600]]);
    const bad = parseRecordLines('$ORIGIN other.net.\n$TTL 60\n$INCLUDE more.zone\nwww A 192.0.2.10', 'example.com', undefined, undefined, RULE);
    expect(bad.problems).toEqual([{ line: 1, key: 'text.problem.origin' }, { line: 2, key: 'dns.problem.ttl' }, { line: 3, key: 'text.problem.directive' }]);
    // a bare TXT keeps its `;` (no space before it), a `;` after a space starts a comment
    expect(parseRecordLines('_dmarc TXT v=DMARC1; p=none', 'example.com').records[0]).toMatchObject({ value: 'v=DMARC1; p=none' });
    expect(parseRecordLines('www A 192.0.2.10 ; the shop', 'example.com').records[0]).toMatchObject({ value: '192.0.2.10' });
  });

  it('a TTL-only change is a change of a kept record: nothing deleted or added', () => {
    const before: RecordInput[] = [{ type: 'A', name: 'www', value: '192.0.2.10', ttl: 3600 }, { type: 'A', name: 'api', value: '192.0.2.11', ttl: 3600 }];
    const after: RecordInput[] = [{ type: 'A', name: 'www', value: '192.0.2.10', ttl: 300 }, { type: 'A', name: 'api', value: '192.0.2.11', ttl: 3600 }];
    const d = diffRecordSets(before, after);
    expect({ deletes: d.deletes.length, adds: d.adds.length, changes: d.changes.map((r) => r.ttl), unchanged: d.unchanged }).toEqual({ deletes: 0, adds: 0, changes: [300], unchanged: 1 });
    // and a read showing the old cache time does not prove the new set
    expect(sameRecordSet(before, after)).toBe(false);
  });

  it('the read-back proof: a TTL-only change is proved only by a read showing the new cache time', () => {
    const raw = (ttl: number | null) => parseDnsList({
      items: [{ id: `d5${'1'.padStart(22, '0')}`, type: 'A', name: 'www', value: '192.0.2.10', priority: null, weight: null, port: null, ttl, managed_by: null, created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z' }],
      zone_version: 4, etag: 'zone:v4',
    });
    const sentSet = table.changes.recordsReplace.identity({ domain: 'ada.dev', etag: 'zone:v3', records: [{ type: 'A', name: 'www', value: '192.0.2.10', ttl: 300 }] });
    const proves = (ttl: number | null) => table.changes.recordsReplace.proves(sentSet, [[{ ...raw(ttl)!, domain: 'ada.dev' }]]);
    expect(proves(3600)).toBeUndefined();
    expect(proves(300)).toBe('applied');
    const sentOne = table.changes.recordSet.identity({ domain: 'ada.dev', etag: 'zone:v3', id: `d5${'1'.padStart(22, '0')}`, record: { type: 'A', name: 'www', value: '192.0.2.10', ttl: 300 } });
    expect(table.changes.recordSet.proves(sentOne, [[{ ...raw(3600)!, domain: 'ada.dev' }]])).toBeUndefined();
    expect(table.changes.recordSet.proves(sentOne, [[{ ...raw(300)!, domain: 'ada.dev' }]])).toBe('applied');
    // a read that names no cache time proves nothing: unknown, never applied
    expect(proves(null)).toBeUndefined();
    expect(table.changes.recordSet.proves(sentOne, [[{ ...raw(null)!, domain: 'ada.dev' }]])).toBeUndefined();
  });

  it('the read-back proof of a set: every record must read back with its own sent TTL; one missing TTL keeps it unknown', () => {
    const rec = (n: number, value: string, ttl: number | null) => ({
      id: `d5${String(n).padStart(22, '0')}`, type: 'A', name: `h${n}`, value, priority: null, weight: null, port: null, ttl, managed_by: null,
      created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z',
    });
    const read = (a: number | null, b: number | null) => [[{ ...parseDnsList({ items: [rec(1, '192.0.2.1', a), rec(2, '192.0.2.2', b)], zone_version: 4, etag: 'zone:v4' })!, domain: 'ada.dev' }]];
    const sent = table.changes.recordsReplace.identity({ domain: 'ada.dev', etag: 'zone:v3', records: [
      { type: 'A', name: 'h1', value: '192.0.2.1', ttl: 300 }, { type: 'A', name: 'h2', value: '192.0.2.2', ttl: 900 },
    ] });
    expect(table.changes.recordsReplace.proves(sent, read(3600, null))).toBeUndefined();
    expect(table.changes.recordsReplace.proves(sent, read(300, null))).toBeUndefined();
    expect(table.changes.recordsReplace.proves(sent, read(300, 900))).toBe('applied');
    // a domain whose DNS takes no cache time sends none, and the read's served TTL is not compared
    const fixed = table.changes.recordsReplace.identity({ domain: 'ada.dev', etag: 'zone:v3', records: [
      { type: 'A', name: 'h1', value: '192.0.2.1' }, { type: 'A', name: 'h2', value: '192.0.2.2' },
    ] });
    expect(table.changes.recordsReplace.proves(fixed, read(7200, null))).toBe('applied');
  });

  it('the form check: a cache time is a whole number in the domain\'s range', () => {
    const r: RecordInput = { type: 'A', name: 'www', value: '192.0.2.10' };
    expect(recordProblem({ ...r, ttl: 300 }, 'ada.dev', undefined, RULE)).toBeNull();
    expect(recordProblem({ ...r, ttl: 299 }, 'ada.dev', undefined, RULE)).toEqual({ field: 'ttl', key: 'dns.problem.ttl' });
    expect(recordProblem({ ...r, ttl: Number.NaN }, 'ada.dev', undefined, RULE)).toEqual({ field: 'ttl', key: 'dns.problem.ttl' });
  });

  it('a cache time reads in its largest whole unit', () => {
    expect([300, 3600, 86400, 172800, 90, 5400, 7200, 900, 43200, 3601].map(ttlUnit)).toEqual([
      { unit: 'min', count: 5 }, { unit: 'hour', count: 1 }, { unit: 'day', count: 1 }, { unit: 'day', count: 2 }, { unit: 'sec', count: 90 }, { unit: 'min', count: 90 },
      { unit: 'hour', count: 2 }, { unit: 'min', count: 15 }, { unit: 'hour', count: 12 }, { unit: 'sec', count: 3601 },
    ]);
  });
});

describe('TTL on the DNS tab', () => {
  it('the list shows each record\'s cache time and the records\' line says it is set per record (never "fixed")', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=dns' });
    const dmarc = rowOf(await screen.findByText('_dmarc'));
    expect(within(dmarc).getByText('1 day')).toBeTruthy();
    expect(within(rowOf(screen.getByText('_sip._tcp'))).getByText('1 hour')).toBeTruthy();
    // the line under the records' title: per record, its default, and that changes take a while to reach everyone
    const line = strings['dns.cardMetaTtl'].split('{{state}}')[1]!.replace('{{time}}', '1 hour');
    expect(screen.getByText((text) => text.endsWith(line))).toBeTruthy();
    expect(screen.queryByText((text) => text.includes('TTL fixed on Hoody DNS'))).toBeNull();
  });

  it('Add a record with the 5 minute preset sends ttl 300 and the list shows it', async () => {
    const sent = capture(routes.recordAdd);
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=new', rules: [sent.rule] });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.addTitle']);
    await user.type(fieldIn(dialog, strings['dns.f.name']), '{Control>}a{/Control}files');
    await user.type(fieldIn(dialog, strings['dns.f.value.A']), '192.0.2.21');
    await user.click(within(dialog).getByRole('button', { name: new RegExp(strings['dns.f.ttl'].replace(/[()]/g, '\\$&')) }));
    await user.click(await screen.findByRole('option', { name: '5 min' }));
    await user.click(within(dialog).getByRole('button', { name: strings['dns.add'] }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['dns.addTitle'] })).toBeNull());
    expect(sent.bodies).toEqual([{ type: 'A', name: 'files', value: '192.0.2.21', ttl: 300 }]);
    expect(within(rowOf(await screen.findByText('files'))).getByText('5 min')).toBeTruthy();
  });

  it('a new record sends the default cache time when none is chosen', async () => {
    const sent = capture(routes.recordAdd);
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=new', rules: [sent.rule] });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.addTitle']);
    await user.type(fieldIn(dialog, strings['dns.f.name']), '{Control>}a{/Control}files');
    await user.type(fieldIn(dialog, strings['dns.f.value.A']), '192.0.2.21');
    await user.click(within(dialog).getByRole('button', { name: strings['dns.add'] }));
    await waitFor(() => expect(sent.bodies.length).toBe(1));
    expect(sent.bodies[0]).toMatchObject({ ttl: TTL_DEFAULT });
  });

  it('an empty custom cache time is named on the field and nothing is sent', async () => {
    const sent = capture(routes.recordAdd);
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=new', rules: [sent.rule] });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.addTitle']);
    await user.type(fieldIn(dialog, strings['dns.f.name']), '{Control>}a{/Control}files');
    await user.type(fieldIn(dialog, strings['dns.f.value.A']), '192.0.2.21');
    await user.click(within(dialog).getByRole('button', { name: new RegExp(strings['dns.f.ttl'].replace(/[()]/g, '\\$&')) }));
    await user.click(await screen.findByRole('option', { name: strings['dns.f.ttlCustom'] }));
    const seconds = (await within(dialog).findByRole('textbox', { name: filled(strings['dns.f.ttlSeconds'], { ttlMin: 300, ttlMax: 86400 }) })) as HTMLInputElement;
    await user.clear(seconds);
    await user.tab();
    await user.click(within(dialog).getByRole('button', { name: strings['dns.add'] }));
    expect(await within(dialog).findByText(filled(strings['dns.problem.ttl'], { ttlMin: 300, ttlMax: 86400 }))).toBeTruthy();
    expect(sent.bodies).toEqual([]);
  });

  it('an existing MX keeps its TTL: the edit form shows it read-only with how to change it; a new MX chooses its TTL', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=dns' });
    const user = userEvent.setup();
    const row = rowOf(await screen.findByText('10 mx1.example.net'));
    await user.click(within(row).getByRole('button', { name: /^(Row actions|More actions for )/ }));
    await user.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['dns.editMenu']}`) }));
    const dialog = await dialogNamed(strings['dns.editTitle']);
    expect(within(dialog).getByText(strings['dns.f.ttlMxKept'])).toBeTruthy();
    expect((within(dialog).getByLabelText(strings['dns.f.ttl']) as HTMLInputElement).readOnly).toBe(true);
    expect(within(dialog).queryByRole('button', { name: new RegExp(strings['dns.f.ttl'].replace(/[()]/g, '\\$&')) })).toBeNull();
    cleanup();
    resetFixtureServer();
    // a new MX: the TTL is chosen as for any record
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=new' });
    const add = await dialogNamed(strings['dns.addTitle']);
    await user.click(within(add).getByRole('button', { name: new RegExp(strings['dns.f.type']) }));
    await user.click(await screen.findByRole('option', { name: strings['dns.type.MX'] }));
    expect(within(add).getByRole('button', { name: new RegExp(strings['dns.f.ttl'].replace(/[()]/g, '\\$&')) })).toBeTruthy();
    expect(within(add).queryByText(strings['dns.f.ttlMxKept'])).toBeNull();
  });

  it('an existing MX switched to another type, given another TTL there and switched back shows and sends its stored TTL', async () => {
    const sent = capture(routes.recordSet);
    await renderPage(page, { path: '/domains/ada.dev?tab=dns', rules: [sent.rule] });
    const user = userEvent.setup();
    const row = rowOf(await screen.findByText('10 mx1.example.net'));
    await user.click(within(row).getByRole('button', { name: /^(Row actions|More actions for )/ }));
    await user.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['dns.editMenu']}`) }));
    const dialog = await dialogNamed(strings['dns.editTitle']);
    const ttlButton = () => within(dialog).getByRole('button', { name: new RegExp(strings['dns.f.ttl'].replace(/[()]/g, '\\$&')) });
    // away to TXT, where the TTL is chosen: 5 minutes
    await user.click(within(dialog).getByRole('button', { name: new RegExp(strings['dns.f.type']) }));
    await user.click(await screen.findByRole('option', { name: strings['dns.type.TXT'] }));
    await user.click(ttlButton());
    await user.click(await screen.findByRole('option', { name: '5 min' }));
    // back to MX: read-only again, at the stored 1 hour, and nothing to save
    await user.click(within(dialog).getByRole('button', { name: new RegExp(strings['dns.f.type']) }));
    await user.click(await screen.findByRole('option', { name: strings['dns.type.MX'] }));
    const kept = within(dialog).getByLabelText(strings['dns.f.ttl']) as HTMLInputElement;
    expect(kept.readOnly).toBe(true);
    expect(kept.value).toBe('1 hour');
    expect(within(dialog).getAllByText(strings['dns.noChanges']).length).toBeGreaterThan(0);
    // a real change (the priority) is sent with the stored TTL and taken
    await user.type(within(dialog).getByRole('textbox', { name: strings['dns.f.priority'] }), '{Control>}a{/Control}20');
    await user.tab();
    await user.click(within(dialog).getByRole('button', { name: strings['dns.save'] }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['dns.editTitle'] })).toBeNull());
    expect(sent.bodies).toEqual([{ type: 'MX', name: '@', value: 'mx1.example.net', priority: 20, ttl: TTL_DEFAULT }]);
  });

  it('the fixtures refuse a TTL-only change of an existing MX as the API does: on PATCH and on a replace (by index); no TTL sent keeps it', async () => {
    const many = fixtures.states.many as readonly FixtureRule[];
    const call = async (route: (typeof routes)[keyof typeof routes], path: string, body?: unknown, ifMatch?: string) => {
      const rule = many.find((r) => r.route === route)!;
      const req: FixtureRequest = { route: rule.route, method: rule.route.method, path: `/api/v1${path}`, query: {}, body, target: null, n: 1, ...(ifMatch ? { ifMatch } : {}) };
      return (typeof rule.answer === 'function' ? await rule.answer(req) : rule.answer) as FixtureAnswer;
    };
    type Row = { id: string; type: string; name: string; value: string; priority: number | null; weight: number | null; port: number | null; ttl: number | null; managed_by: string | null };
    const read = async () => ((await call(routes.records, '/domains/ada.dev/dns/records')).body as { data: { items: Row[]; etag: string } }).data;
    let list = await read();
    const mx = list.items.find((r) => r.type === 'MX' && r.value === 'mx1.example.net')!;
    expect(mx.ttl).toBe(TTL_DEFAULT);
    const body = (r: Row, ttl?: number) => ({ type: r.type, name: r.name, value: r.value, ...(r.priority === null ? {} : { priority: r.priority }), ...(r.weight === null ? {} : { weight: r.weight, port: r.port }), ...(ttl === undefined ? {} : { ttl }) });
    // PATCH: the TTL alone is refused, with the field
    const patched = await call(routes.recordSet, `/domains/ada.dev/dns/records/${mx.id}`, body(mx, 300), list.etag);
    expect(patched.status).toBe(422);
    expect(patched.body).toMatchObject({ error: 'DNS_MX_TTL_FIXED', data: { field: 'ttl' } });
    expect((patched.body as { data: object }).data).not.toHaveProperty('index');
    // a replace: the MX's index and the field
    const own = list.items.filter((r) => r.managed_by === null);
    const at = own.indexOf(mx);
    const replaced = await call(routes.recordsReplace, '/domains/ada.dev/dns/records', { records: own.map((r) => body(r, r === mx ? 300 : (r.ttl ?? TTL_DEFAULT))) }, list.etag);
    expect(replaced.status).toBe(422);
    expect(replaced.body).toMatchObject({ error: 'DNS_MX_TTL_FIXED', data: { field: 'ttl', index: at } });
    // nothing changed; then a replace sending no TTLs keeps every record's own (the _dmarc 86400 too), the MX not refused
    list = await read();
    expect(list.items.find((r) => r.id === mx.id)?.ttl).toBe(TTL_DEFAULT);
    const kept = await call(routes.recordsReplace, '/domains/ada.dev/dns/records', { records: own.map((r) => body(r)) }, list.etag);
    expect(kept.status).toBe(200);
    list = await read();
    expect(list.items.find((r) => r.name === '_dmarc')?.ttl).toBe(86400);
    // a PATCH of another field keeps the MX's TTL when it sends none
    const moved = list.items.find((r) => r.type === 'MX' && r.value === 'mx1.example.net')!;
    const prio = await call(routes.recordSet, `/domains/ada.dev/dns/records/${moved.id}`, { ...body(moved), priority: 20 }, list.etag);
    expect(prio.status).toBe(200);
    expect((await read()).items.find((r) => r.id === moved.id)).toMatchObject({ priority: 20, ttl: TTL_DEFAULT });
  });

  it('the text editor: a TTL-only change of an existing MX is refused by the API and said on its line; nothing is replaced', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&records=text' });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['text.title']);
    const box = fieldIn(dialog, strings['text.label']);
    const lines = box.value.split('\n');
    const at = lines.findIndex((l) => l === '@ MX 10 mx1.example.net');
    expect(at).toBeGreaterThanOrEqual(0);
    fireEvent.change(box, { target: { value: lines.map((l, i) => (i === at ? '@ 300 MX 10 mx1.example.net' : l)).join('\n') } });
    await user.click(within(dialog).getByRole('button', { name: strings['text.replace'] }));
    expect(await within(dialog).findByText(strings['text.problem.mxTtlFixed'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(within(dialog).getByText(filled(strings['text.line'], { n: at + 1 }))).toBeTruthy();
    // still the editor, and the MX still at its own TTL in the list
    expect(screen.getByRole('dialog', { name: strings['text.title'] })).toBeTruthy();
  });

  it('changing only the cache time of a record is a change: Save is on and the new TTL is sent', async () => {
    const sent = capture(routes.recordSet);
    await renderPage(page, { path: '/domains/ada.dev?tab=dns', rules: [sent.rule] });
    const user = userEvent.setup();
    const trigger = /^(Row actions|More actions for )/;
    const row = rowOf(await screen.findByText('_dmarc'));
    await user.click(within(row).getByRole('button', { name: trigger }));
    await user.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['dns.editMenu']}`) }));
    const dialog = await dialogNamed(strings['dns.editTitle']);
    await user.click(within(dialog).getByRole('button', { name: new RegExp(strings['dns.f.ttl'].replace(/[()]/g, '\\$&')) }));
    await user.click(await screen.findByRole('option', { name: filled(strings['dns.f.ttlDefault'], { time: '1 hour' }) }));
    await user.click(within(dialog).getByRole('button', { name: strings['dns.save'] }));
    await waitFor(() => expect(sent.bodies.length).toBe(1));
    expect(sent.bodies[0]).toMatchObject({ type: 'TXT', name: '_dmarc', ttl: TTL_DEFAULT });
  });

  it('a record kept at 7200 seconds reads "2 hours", opens as Custom 7200, and an edit of another field keeps 7200', async () => {
    const id = `d5${'7'.padStart(22, '0')}`;
    const raw = (value: string) => ({ id, type: 'A', name: 'legacy', value, priority: null, weight: null, port: null, ttl: 7200, managed_by: null, created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z' });
    const sent: unknown[] = [];
    let v = '192.0.2.70';
    const rules = [
      reply(routes.records, () => ok({ items: [raw(v)], zone_version: 8, etag: 'zone:v8' })),
      reply(routes.recordSet, (req: FixtureRequest) => {
        sent.push(req.body);
        v = String((req.body as { value?: unknown }).value);
        return ok({ record: raw(v), zone_version: 9, etag: 'zone:v9', publish_status: 'published' });
      }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?tab=dns', rules });
    const user = userEvent.setup();
    expect(within(rowOf(await screen.findByText('legacy'))).getByText('2 hours')).toBeTruthy();
    await user.click(within(rowOf(screen.getByText('legacy'))).getByRole('button', { name: /^(Row actions|More actions for )/ }));
    await user.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['dns.editMenu']}`) }));
    const dialog = await dialogNamed(strings['dns.editTitle']);
    const seconds = within(dialog).getByRole('textbox', { name: filled(strings['dns.f.ttlSeconds'], { ttlMin: 300, ttlMax: 86400 }) }) as HTMLInputElement;
    expect(seconds.value).toBe('7200');
    // opened as it is: nothing to save yet
    expect(within(dialog).getAllByText(strings['dns.noChanges']).length).toBeGreaterThan(0);
    await user.type(fieldIn(dialog, strings['dns.f.value.A']), '{Control>}a{/Control}192.0.2.71');
    await user.click(within(dialog).getByRole('button', { name: strings['dns.save'] }));
    await waitFor(() => expect(sent).toEqual([{ type: 'A', name: 'legacy', value: '192.0.2.71', ttl: 7200 }]));
  });

  it('where the DNS sets the cache time itself, the form has no TTL field and nothing carries one', async () => {
    const sent = capture(routes.recordAdd);
    await renderPage(page, { state: 'byRequest', path: '/domains/ada.dev?tab=dns&record=new', rules: [sent.rule] });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.addTitle']);
    expect(within(dialog).queryByText(strings['dns.f.ttl'])).toBeNull();
    await user.type(fieldIn(dialog, strings['dns.f.name']), '{Control>}a{/Control}files');
    await user.type(fieldIn(dialog, strings['dns.f.value.A']), '192.0.2.21');
    await user.click(within(dialog).getByRole('button', { name: strings['dns.add'] }));
    await waitFor(() => expect(sent.bodies.length).toBe(1));
    expect(sent.bodies[0]).not.toHaveProperty('ttl');
  });

  it('where the DNS sets the cache time itself: "fixed" only while every record has the DNS\'s default; otherwise each keeps its own', async () => {
    const kept = strings['dns.cardMetaTtlKept'].split('{{state}}')[1]!;
    // the fixture's records: 1 hour (its default), and _dmarc at 1 day
    await renderPage(page, { state: 'byRequest', path: '/domains/ada.dev?tab=dns' });
    expect(await screen.findByText((text) => text.endsWith(kept))).toBeTruthy();
    expect(screen.queryByText((text) => text.includes('TTL fixed on Hoody DNS'))).toBeNull();
    const records = (ttl: number | null) => [reply(routes.records, () => ok({
      items: [1, 2].map((n) => ({
        id: `d5${String(n).padStart(22, '0')}`, type: 'A', name: `h${n}`, value: `192.0.2.${n}`, priority: null, weight: null, port: null, ttl, managed_by: null,
        created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z',
      })),
      zone_version: 3, etag: 'zone:v3',
    }))];
    // every record at the default (3600 here): fixed
    for (const ttl of [3600, null]) {
      cleanup();
      resetFixtureServer();
      await renderPage(page, { state: 'byRequest', path: '/domains/ada.dev?tab=dns', rules: records(ttl) });
      expect(await screen.findByText((text) => text.includes('TTL fixed on Hoody DNS'))).toBeTruthy();
      expect(screen.queryByText((text) => text.endsWith(kept))).toBeNull();
    }
    // every record at one value that is not the default (all at 300): each keeps its own, never "fixed"
    cleanup();
    resetFixtureServer();
    await renderPage(page, { state: 'byRequest', path: '/domains/ada.dev?tab=dns', rules: records(300) });
    expect(await screen.findByText((text) => text.endsWith(kept))).toBeTruthy();
    expect(screen.queryByText((text) => text.includes('TTL fixed on Hoody DNS'))).toBeNull();
  }, 60_000);

  it('the text editor writes a non-default TTL; a TTL-only change shows as a new cache time, asks nothing and sends it', async () => {
    const sent = capture(routes.recordsReplace);
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&records=text', rules: [sent.rule] });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['text.title']);
    const box = fieldIn(dialog, strings['text.label']);
    const lines = box.value.split('\n');
    const dmarc = lines.find((l) => l.startsWith('_dmarc'))!;
    expect(dmarc).toBe('_dmarc 86400 TXT "v=DMARC1; p=quarantine"');
    expect(lines.find((l) => l.startsWith('api A'))).toBe('api A 192.0.2.10');
    fireEvent.change(box, { target: { value: lines.map((l) => (l === dmarc ? '_dmarc 300 TXT "v=DMARC1; p=quarantine"' : l)).join('\n') } });
    const summary = within(dialog).getByText(strings['text.willChange']).closest('div, li, tr') as HTMLElement;
    expect(within(summary.parentElement ?? summary).getAllByText(filled(strings['text.recordsCount_one'], { count: 1 })).length).toBeGreaterThan(0);
    await user.click(within(dialog).getByRole('button', { name: strings['text.replace'] }));
    // no delete to confirm: it is sent at once
    await waitFor(() => expect(sent.bodies.length).toBe(1));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    const records = (sent.bodies[0] as { records: Record<string, unknown>[] }).records;
    expect(records.find((r) => r.name === '_dmarc')).toMatchObject({ ttl: 300 });
    expect(records.find((r) => r.name === 'api' && r.type === 'A')).toMatchObject({ ttl: TTL_DEFAULT });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['text.title'] })).toBeNull());
    await waitFor(() => expect(within(rowOf(screen.getByText('_dmarc'))).getByText('5 min')).toBeTruthy());
  });
});

describe('an ending with no grace period', () => {
  it('the late renewal price says it is not offered, never "not available yet"', () => {
    expect(noLateRenewal({ graceDays: 0 })).toBe(true);
    expect(noLateRenewal({ graceDays: 30 })).toBe(false);
    expect(noLateRenewal({ graceDays: null })).toBe(false);
  });

  it('Prices: grace 0 and no restore fee name neither; grace 30 with no late price yet reads Not available yet', async () => {
    const rules = [reply(routes.tlds, () => ok({ items: [
      tld('de', { grace_days: 0, post_expiry_renew_cents: null, restore_cents: null }),
      tld('com', { post_expiry_renew_cents: null, restore_cents: 9999 }),
    ] }))];
    // A wide table keeps the two fees after expiry behind its view menu; the list of a narrow one says them in the row.
    vi.stubGlobal('ResizeObserver', class {
      constructor(private cb: (e: { contentRect: { width: number } }[]) => void) {}
      observe() { this.cb([{ contentRect: { width: 390 } }]); }
      unobserve() {}
      disconnect() {}
    });
    await renderPage(page, { path: '/domains/tlds', rules });
    const de = rowOf(await screen.findByText('.de'));
    // Neither fee exists: the row names neither.
    expect(de).not.toHaveTextContent(strings['price.lateLabel']);
    expect(de).not.toHaveTextContent(strings['price.restoreLabel']);
    const com = rowOf(screen.getByText('.com'));
    expect(com).toHaveTextContent(`${strings['price.lateLabel']}: ${strings.notYet} · ${strings['price.restoreLabel']}: $99.99`);
  });
});
