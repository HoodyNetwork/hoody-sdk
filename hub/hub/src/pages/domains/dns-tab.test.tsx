// Vitest: the DNS tab: its records, its words and its publishing facts.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply, type FixtureAnswer, type FixtureRequest, type FixtureRule } from '@core';
import { table, type Write } from './data';
import { diffRecordSets, isHostName, looksElsewhere, parseDnsList, parseRecordLines, recordHandle, recordKey, recordProblem, shortName, type RecordInput } from './logic';
import { resetFixtureServer, stateOpens } from './fixtures';
import page from './page';
import { heldEntries } from './parts/common';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const lost: FixtureAnswer = { status: 502, body: { statusCode: 502, error: 'Bad Gateway', message: 'lost' } };
const changed: FixtureAnswer = { status: 412, body: { statusCode: 412, error: 'PRECONDITION_FAILED', message: 'changed', data: { zone_version: 9, etag: 'zone:v9' } } };
const hex = (n: number) => `d5${n.toString(16).padStart(22, '0')}`;
const rawRec = (n: number, type: string, name: string, value: string) => ({
  // read as the API answers on a domain whose DNS takes a cache time: every record names its TTL
  id: hex(n), type, name, value, priority: null, weight: null, port: null, ttl: 3600, managed_by: null, created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z',
});
const records = (items: unknown[], v: number): FixtureAnswer => ok({ items, zone_version: v, etag: `zone:v${v}` });
const dialogNamed = (name: string) => screen.findByRole('dialog', { name });
const fieldIn = (dialog: HTMLElement, label: string) => within(dialog).getByLabelText(label) as HTMLInputElement;
/** A string with its {{vars}} filled in, as the page shows it. */
const filled = (s: string, vars: Record<string, string | number>) => Object.entries(vars).reduce((a, [k, v]) => a.split(`{{${k}}}`).join(String(v)), s);

/** Opens Add a record on ada.dev, types a name and an IPv4 address and presses the drawer's Add record. */
async function addA(name: string, value: string, o: { state?: string; rules?: FixtureRule[] } = {}) {
  await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=new', ...(o.state ? { state: o.state } : {}), ...(o.rules ? { rules: o.rules } : {}) });
  const user = userEvent.setup();
  const dialog = await dialogNamed(strings['dns.addTitle']);
  await user.type(fieldIn(dialog, strings['dns.f.name']), `{Control>}a{/Control}${name}`);
  await user.type(fieldIn(dialog, strings['dns.f.value.A']), value);
  await user.click(within(dialog).getByRole('button', { name: strings['dns.add'] }));
  return { user, dialog };
}
/** A row's own actions menu (the ⋯ button on the row that shows `text`). */
async function rowMenu(text: string): Promise<void> {
  const trigger = /^(Row actions|More actions for )/;
  const rowOf = () => screen.queryAllByText(text).map((n) => n.closest<HTMLElement>('li, tr, [role="row"]')).find((r) => r && within(r).queryByRole('button', { name: trigger }));
  await waitFor(() => expect(rowOf()).toBeTruthy());
  await userEvent.click(within(rowOf()!).getByRole('button', { name: trigger }));
}

describe('DNS', () => {
  it('a held record add names its record', async () => {
    await addA('files', '192.0.2.21', { state: 'writeUnknown' });
    expect(await screen.findByText(filled(strings['held.recordAdd'], { record: 'files A 192.0.2.21' }))).toBeTruthy();
  });

  it('a held record delete names its record', async () => {
    await renderPage(page, { state: 'writeUnknown', path: '/domains/ada.dev?tab=dns' });
    await rowMenu('192.0.2.10');
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['dns.deleteMenu']}`) }));
    const ask = await screen.findByRole('alertdialog').catch(() => dialogNamed(strings['dns.deleteTitle']));
    await userEvent.click(within(ask).getByRole('button', { name: strings['dns.delete'] }));
    expect(await screen.findByText(filled(strings['held.recordRemove'], { record: 'api A 192.0.2.10' }))).toBeTruthy();
  });

  it('a record write keeps its line in the held identity (cut when long); a held text may come from it', () => {
    const add = table.changes.recordAdd.identity({ domain: 'ada.dev', etag: 'zone:v1', record: { type: 'CNAME', name: 'WWW', value: 'App.Example.net.' } });
    expect(add.line).toBe('www CNAME app.example.net');
    const remove = table.changes.recordRemove.identity({ domain: 'ada.dev', etag: 'zone:v1', id: hex(1), line: 'api A 192.0.2.10' });
    expect(remove.line).toBe('api A 192.0.2.10');
    const long = table.changes.recordAdd.identity({ domain: 'ada.dev', etag: 'zone:v1', record: { type: 'TXT', name: '@', value: 'x'.repeat(300) } });
    expect(long.line?.length).toBe(80);
    expect(long.line?.endsWith('…')).toBe(true);
    const write = { held: [{ hold: 'h1', identity: { d: 'ada.dev', line: 'www A 192.0.2.10' } }], check: async () => false, stop: async () => undefined, checking: false } as unknown as Write<never>;
    expect(heldEntries([{ write, text: (i) => `Adding ${(i as { line: string }).line}` }])[0]?.text).toBe('Adding www A 192.0.2.10');
    expect(heldEntries([{ write, text: 'plain' }])[0]?.text).toBe('plain');
  });

  it('a replace that may have gone through keeps the text editor open with its text and band; Replace waits for Check again', async () => {
    await renderPage(page, { state: 'writeUnknown', path: '/domains/ada.dev?tab=dns&records=text' });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['text.title']);
    const box = fieldIn(dialog, strings['text.label']);
    fireEvent.change(box, { target: { value: `${box.value}\nfiles A 192.0.2.21` } });
    await user.click(within(dialog).getByRole('button', { name: strings['text.replace'] }));
    expect(await within(dialog).findByText(strings['held.recordsReplace'])).toBeTruthy();
    expect(fieldIn(dialog, strings['text.label']).value).toContain('files A 192.0.2.21');
    expect(isOff(within(dialog).getByRole('button', { name: strings['text.replace'] }))).toBe(true);
    await user.click(within(dialog).getByRole('button', { name: 'Check again' }));
    expect(await within(dialog).findByText(strings['held.dnsNote'])).toBeTruthy();
    expect(screen.getByRole('dialog', { name: strings['text.title'] })).toBeTruthy();
  });

  it('once a read proves the replace went through, the text editor closes', async () => {
    let applied: unknown[] | null = null;
    const rules = [
      reply(routes.records, () => (applied ? records(applied, 4) : records([rawRec(91, 'A', 'www', '192.0.2.91')], 3))),
      reply(routes.recordsReplace, (req: FixtureRequest) => {
        applied = (req.body as { records: Record<string, unknown>[] }).records.map((r, i) => rawRec(100 + i, String(r.type), String(r.name), String(r.value)));
        return lost;
      }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&records=text', rules });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['text.title']);
    const box = fieldIn(dialog, strings['text.label']);
    fireEvent.change(box, { target: { value: `${box.value}\nfiles A 192.0.2.21` } });
    await user.click(within(dialog).getByRole('button', { name: strings['text.replace'] }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['text.title'] })).toBeNull());
    expect(screen.queryByText(strings['held.recordsReplace'])).toBeNull();
  });

  it('when the read after a refused add fails, Take the latest records reads again and says when that fails; a read that works takes them', async () => {
    let phase: 'v8' | 'down' | 'v9' = 'v8';
    const docs = rawRec(81, 'A', 'docs', '192.0.2.81');
    const rules = [
      reply(routes.records, () => (phase === 'down' ? { status: 500, body: { statusCode: 500, error: 'Internal Server Error', message: 'down' } } : phase === 'v9' ? records([docs, rawRec(82, 'TXT', 'elsewhere', 'x')], 9) : records([docs], 8))),
      reply(routes.recordAdd, () => {
        phase = 'down';
        return changed;
      }),
    ];
    const { user, dialog } = await addA('files', '192.0.2.21', { rules });
    const take = await within(dialog).findByRole('button', { name: strings['dns.takeLatest'] });
    await waitFor(() => expect(isOff(take)).toBe(false));
    await user.click(take);
    expect(await within(dialog).findByText(strings['dns.readFailed'])).toBeTruthy();
    phase = 'v9';
    await user.click(within(dialog).getByRole('button', { name: strings.tryAgain }));
    await waitFor(() => expect(isOff(within(dialog).getByRole('button', { name: strings['dns.add'] }))).toBe(false));
    expect(within(dialog).queryByText(strings['dns.readFailed'])).toBeNull();
  });

  it('an add refused for a changed list says other records changed and offers Take the latest records', async () => {
    const { dialog } = await addA('files', '192.0.2.21', { state: 'stale' });
    expect(await within(dialog).findByText(strings['dns.changedElsewhereOther'])).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: strings['dns.takeLatest'] })).toBeTruthy();
    expect(within(dialog).queryByText(strings['dns.changedElsewhereRecord'])).toBeNull();
  });

  it('a record changed elsewhere says this record changed and shows its latest line', async () => {
    let moved = false;
    const rules = [
      reply(routes.records, () => records([rawRec(85, 'A', 'files', moved ? '192.0.2.86' : '192.0.2.85')], moved ? 9 : 8)),
      reply(routes.recordSet, () => {
        moved = true;
        return changed;
      }),
    ];
    await renderPage(page, { path: `/domains/ada.dev?tab=dns&record=${recordHandle({ id: hex(85), name: 'files', type: 'A' })}`, rules });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.editTitle']);
    await user.type(fieldIn(dialog, strings['dns.f.value.A']), '{Control>}a{/Control}192.0.2.99');
    await user.click(within(dialog).getByRole('button', { name: strings['dns.save'] }));
    expect(await within(dialog).findByText(strings['dns.changedElsewhereRecord'])).toBeTruthy();
    expect(within(dialog).getByText('files A 192.0.2.86')).toBeTruthy();
  });

  it('the apex record with its name cleared (still the domain itself) takes a rename made elsewhere, never undoes it', async () => {
    let renamed = false;
    const bodies: Record<string, unknown>[] = [];
    const rules = [
      reply(routes.records, () => records([rawRec(85, 'A', renamed ? 'www' : '@', '192.0.2.85')], renamed ? 9 : 8)),
      reply(routes.recordSet, (req: FixtureRequest) => {
        bodies.push(req.body as Record<string, unknown>);
        if (bodies.length === 1) {
          renamed = true;
          return changed;
        }
        return ok({ zone_version: 10, etag: 'zone:v10', publish_status: 'published', record: rawRec(85, 'A', 'www', '192.0.2.99') });
      }),
    ];
    await renderPage(page, { path: `/domains/ada.dev?tab=dns&record=${recordHandle({ id: hex(85), name: '@', type: 'A' })}`, rules });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.editTitle']);
    await user.clear(fieldIn(dialog, strings['dns.f.name']));
    await user.type(fieldIn(dialog, strings['dns.f.value.A']), '{Control>}a{/Control}192.0.2.99');
    await user.click(within(dialog).getByRole('button', { name: strings['dns.save'] }));
    const take = await within(dialog).findByRole('button', { name: strings['dns.takeLatest'] });
    await waitFor(() => expect(isOff(take)).toBe(false));
    await user.click(take);
    await waitFor(() => expect(fieldIn(dialog, strings['dns.f.name']).value).toBe('www'));
    await waitFor(() => expect(isOff(within(dialog).getByRole('button', { name: strings['dns.save'] }))).toBe(false));
    await user.click(within(dialog).getByRole('button', { name: strings['dns.save'] }));
    await waitFor(() => expect(bodies).toHaveLength(2));
    expect(bodies[0]).toMatchObject({ name: '@', value: '192.0.2.99' });
    expect(bodies[1]).toMatchObject({ name: 'www', value: '192.0.2.99' });
  });

  it('a Check again that proves nothing says so; Stop tracking asks in the DNS words', async () => {
    await addA('files', '192.0.2.21', { state: 'writeUnknown' });
    await screen.findByText(filled(strings['held.recordAdd'], { record: 'files A 192.0.2.21' }));
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText(strings['held.dnsNote'])).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Stop tracking' }));
    expect(await screen.findByText(strings['held.dnsDismissBody'])).toBeTruthy();
  });

  it('on the person\'s own nameservers the DNS tab shows the custom nameservers notice without publish state', async () => {
    await renderPage(page, { path: '/domains/granite-labs.net?tab=dns' });
    expect(await screen.findByText(strings['dns.customNotice'])).toBeTruthy();
    expect(screen.queryByText(/^Published /)).toBeNull();
    expect(screen.queryByText(strings['dns.version'])).toBeNull();
    expect(screen.queryByText(strings['dns.ttlFixed'])).toBeNull();
  });

  it('a new SRV record starts with an empty port, so it is always typed', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=new' });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.addTitle']);
    await user.click(within(dialog).getByRole('button', { name: new RegExp(strings['dns.f.type']) }));
    await user.click(await screen.findByRole('option', { name: strings['dns.type.SRV'] }));
    const port = (await within(dialog).findByRole('textbox', { name: strings['dns.f.port'] })) as HTMLInputElement;
    expect(port.value).toBe('');
  });

  it('the DNS tab says in its records description that changes take a while to reach everyone; the Overview does not', async () => {
    const note = new RegExp(strings['dns.propagationNote'].replace('.', '\\.'));
    await renderPage(page, { path: '/domains/ada.dev?tab=dns' });
    expect(await screen.findByText(note, undefined, { timeout: 20000 })).toBeTruthy();
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: '/domains/ada.dev' });
    await screen.findByRole('tab', { name: strings['tab.dns'] }, { timeout: 20000 });
    expect(screen.queryByText(note)).toBeNull();
  });

  it('an empty name is the domain itself: the form takes it with no problem and sends @', async () => {
    const bodies: unknown[] = [];
    // Only listens: never matches, so the page's own answer adds the record.
    const listen = reply(routes.recordAdd, ok({}), { when: (req: FixtureRequest) => { bodies.push(req.body); return false; } });
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=new', rules: [listen] });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.addTitle']);
    expect(within(dialog).getByText(filled(strings['dns.f.nameHelp'], { domain: 'ada.dev' }))).toBeTruthy();
    await user.clear(fieldIn(dialog, strings['dns.f.name']));
    await user.type(fieldIn(dialog, strings['dns.f.name']), '   ');
    await user.type(fieldIn(dialog, strings['dns.f.value.A']), '192.0.2.77');
    await user.click(within(dialog).getByRole('button', { name: strings['dns.add'] }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ type: 'A', name: '@', value: '192.0.2.77' });
    expect(within(dialog).queryByText(strings['dns.problem.name'])).toBeNull();
    expect(recordProblem({ type: 'A', name: '', value: '192.0.2.10' }, 'ada.dev')).toBeNull();
    expect(recordProblem({ type: 'A', name: '  ', value: '192.0.2.10' }, 'ada.dev')).toBeNull();
    expect(recordProblem({ type: 'CNAME', name: '', value: 'example.net' }, 'ada.dev')?.key).toBe('dns.problem.cnameApex');
  });

  it('in text, a blank or "" name is the domain itself: read as @, no change for the same record, a repeat of @, and a replace read back as done', () => {
    // Written "" or " ": the domain itself, as the API stores it.
    for (const line of ['"" A 192.0.2.10', '" " A 192.0.2.10', '@ A 192.0.2.10']) {
      const p = parseRecordLines(line, 'ada.dev');
      expect(p.problems, line).toEqual([]);
      expect(p.records, line).toEqual([{ type: 'A', name: '@', value: '192.0.2.10' }]);
    }
    // The preview: an unchanged apex record written with an empty name is no change.
    const stored: RecordInput[] = [{ type: 'A', name: '@', value: '192.0.2.10' }];
    expect(diffRecordSets(stored, parseRecordLines('"" A 192.0.2.10', 'ada.dev').records)).toEqual({ deletes: [], adds: [], changes: [], unchanged: 1 });
    expect(diffRecordSets(stored, [{ type: 'A', name: '', value: '192.0.2.10' }])).toEqual({ deletes: [], adds: [], changes: [], unchanged: 1 });
    // A repeat: @ and "" are the same record.
    expect(parseRecordLines('@ A 192.0.2.10\n"" A 192.0.2.10', 'ada.dev').problems.map((p) => p.key)).toEqual(['text.problem.twice']);
    expect(recordKey({ type: 'A', name: '', value: '192.0.2.10' })).toBe(recordKey({ type: 'A', name: '@', value: '192.0.2.10' }));
    // A replace sent with an empty name is proved by a read that holds the record at @.
    const id = table.changes.recordsReplace.identity({ domain: 'ada.dev', records: [{ type: 'A', name: '', value: '192.0.2.10' }] } as never);
    const read = parseDnsList({ items: [rawRec(90, 'A', '@', '192.0.2.10')], zone_version: 4, etag: 'zone:v4' });
    expect(read).not.toBeNull();
    expect(table.changes.recordsReplace.proves(id, [[{ ...read!, domain: 'ada.dev' }]])).toBe('applied');
  });

  it.each([
    ['_hoody.ada.dev', '_hoody', '_hoody.ada.dev'],
    ['HDY1._domainkey.Ada.Dev.', 'hdy1._domainkey', 'hdy1._domainkey.ada.dev'],
    ['ada.dev', '@', 'ada.dev'],
    ['Ada.dev.', '@', 'ada.dev'],
  ])('a name typed in full (%s), as Email shows it: the form shows the short name before saving, and sends it', async (typed, name, full) => {
    const bodies: unknown[] = [];
    // Only listens: never matches, so the page's own answer adds the record.
    const listen = reply(routes.recordAdd, ok({}), { when: (req: FixtureRequest) => { bodies.push(req.body); return false; } });
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=new', rules: [listen] });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.addTitle']);
    await user.type(fieldIn(dialog, strings['dns.f.name']), `{Control>}a{/Control}${typed}`);
    expect(within(dialog).getByText(filled(strings['dns.f.nameCut'], { name, full }))).toBeTruthy();
    expect(bodies).toHaveLength(0);
    await user.type(fieldIn(dialog, strings['dns.f.value.A']), '192.0.2.21');
    await user.click(within(dialog).getByRole('button', { name: strings['dns.add'] }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ type: 'A', name, value: '192.0.2.21' });
  });

  it('a name of another domain is refused in the form, which says how to write one that is meant', async () => {
    const bodies: unknown[] = [];
    const listen = reply(routes.recordAdd, ok({}), { when: (req: FixtureRequest) => { bodies.push(req.body); return false; } });
    const { user, dialog } = await addA('www.example.net', '192.0.2.21', { rules: [listen] });
    expect(await within(dialog).findByText(filled(strings['dns.problem.nameOther'], { domain: 'ada.dev', full: 'www.example.net.ada.dev' }))).toBeTruthy();
    expect(bodies).toHaveLength(0);
    // Typed in full, it is a name of this domain like any other.
    await user.type(fieldIn(dialog, strings['dns.f.name']), '.ada.dev');
    await user.click(within(dialog).getByRole('button', { name: strings['dns.add'] }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ name: 'www.example.net' });
  });

  it('a name with a dot in it says where it will answer before it is saved', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=new' });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.addTitle']);
    await user.type(fieldIn(dialog, strings['dns.f.name']), '{Control>}a{/Control}www.other.eu');
    expect(within(dialog).getByText(filled(strings['dns.f.nameCut'], { name: 'www.other.eu', full: 'www.other.eu.ada.dev' }))).toBeTruthy();
    // A plain name keeps the general help, and so does one that is not finished.
    for (const plain of ['www', 'www.']) {
      await user.type(fieldIn(dialog, strings['dns.f.name']), `{Control>}a{/Control}${plain}`);
      expect(within(dialog).getByText(filled(strings['dns.f.nameHelp'], { domain: 'ada.dev' }))).toBeTruthy();
    }
  });

  it('a stored record whose name reads like one of another domain can still be changed', async () => {
    const bodies: unknown[] = [];
    const rules = [
      reply(routes.records, records([rawRec(86, 'A', 'api.net', '192.0.2.86')], 8)),
      reply(routes.recordSet, (req: FixtureRequest) => {
        bodies.push(req.body);
        return ok({ zone_version: 9, etag: 'zone:v9', publish_status: 'published', record: rawRec(86, 'A', 'api.net', '192.0.2.99') });
      }),
    ];
    await renderPage(page, { path: `/domains/ada.dev?tab=dns&record=${recordHandle({ id: hex(86), name: 'api.net', type: 'A' })}`, rules });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.editTitle']);
    await user.type(fieldIn(dialog, strings['dns.f.value.A']), '{Control>}a{/Control}192.0.2.99');
    await user.click(within(dialog).getByRole('button', { name: strings['dns.save'] }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ value: '192.0.2.99' });
  });

  it('the domain is cut off a name at a dot only, and a name that merely contains it is one of another domain', () => {
    const short = (name: string) => shortName(name, 'flower-shop.example');
    expect(short('_hoody.flower-shop.example')).toBe('_hoody');
    expect(short(' _HOODY.Flower-Shop.Example. ')).toBe('_hoody');
    expect(short('flower-shop.example')).toBe('@');
    expect(short('flower-shop.example.')).toBe('@');
    expect(short('*.flower-shop.example')).toBe('*');
    expect(short('www.flower-shop.example.flower-shop.example')).toBe('www');
    for (const own of ['www', '@', '', '_sip._tcp', 'hdy1._domainkey', 'api.staging']) {
      expect(short(own), own).toBe(own || '@');
      expect(looksElsewhere(own, 'flower-shop.example'), own).toBe(false);
    }
    for (const other of ['flower-shop.example.other.com', 'flower-shop.example.other.eu', 'myflower-shop.example', 'www.myflower-shop.example', 'other-shop.example', 'www.other.com', 'www.other.eu.']) {
      expect(short(other), other).toBe(other);
      expect(looksElsewhere(other, 'flower-shop.example'), other).toBe(true);
      expect(looksElsewhere(`${other.replace(/\.$/, '')}.flower-shop.example`, 'flower-shop.example'), other).toBe(false);
    }
    expect(recordProblem({ type: 'A', name: '.flower-shop.example', value: '192.0.2.10' }, 'flower-shop.example')?.key).toBe('dns.problem.name');
    // A CNAME on the domain itself, and one that points at itself, are found under the full name too.
    expect(recordProblem({ type: 'CNAME', name: 'ada.dev', value: 'example.net' }, 'ada.dev')?.key).toBe('dns.problem.cnameApex');
    expect(recordProblem({ type: 'CNAME', name: 'www.ada.dev', value: 'www.ada.dev' }, 'ada.dev')?.key).toBe('dns.problem.cnameSelf');
  });

  it('in text, a full name is read as its short one, and one of another domain with its last dot is refused', () => {
    const p = parseRecordLines('_hoody.ada.dev TXT "hoody-verify=abc"\nada.dev. MX 10 mx1.example.net\nwww A 192.0.2.10', 'ada.dev');
    expect(p.problems).toEqual([]);
    expect(p.records.map((r) => r.name)).toEqual(['_hoody', '@', 'www']);
    expect(parseRecordLines('www.ada.dev A 192.0.2.10\nwww A 192.0.2.10', 'ada.dev').problems.map((x) => x.key)).toEqual(['text.problem.twice']);
    expect(parseRecordLines('www.example.net. A 192.0.2.10', 'ada.dev').problems).toEqual([{ line: 1, key: 'text.problem.nameOther' }]);
  });

  it('a CNAME, MX or SRV target is a full host name as the API takes it', () => {
    expect(isHostName('mail')).toBe(false);
    expect(isHostName('192.0.2.10')).toBe(false);
    expect(isHostName('mx.a')).toBe(false);
    expect(isHostName('mx1.example.net')).toBe(true);
    expect(isHostName('mx1.example.net.')).toBe(true);
    expect(isHostName('shop.xn--p1ai')).toBe(true);
    expect(isHostName('hdy1._domainkey.example.net')).toBe(false);
    expect(isHostName('hdy1._domainkey.example.net', true)).toBe(true);
    expect(recordProblem({ type: 'MX', name: '@', value: 'mail', priority: 10 })?.key).toBe('dns.problem.host');
    expect(recordProblem({ type: 'CNAME', name: 'www', value: '192.0.2.10' })?.key).toBe('dns.problem.host');
    expect(recordProblem({ type: 'CNAME', name: 'dkim', value: 'hdy1._domainkey.example.net' })).toBeNull();
    expect(recordProblem({ type: 'SRV', name: '_sip._tcp', value: 'sip_1.example.net', priority: 10, weight: 5, port: 5060 })?.key).toBe('dns.problem.host');
  });

  it('an ended domain says records change only while it is active; a registering one says once it is', async () => {
    await renderPage(page, { path: '/domains/quill-press.net?tab=dns' });
    expect((await screen.findAllByText(strings['dns.off.statusEnded'])).length).toBeGreaterThan(0);
    cleanup();
    await renderPage(page, { path: '/domains/atlas-notes.org?tab=dns' });
    expect((await screen.findAllByText(strings['dns.off.status'])).length).toBeGreaterThan(0);
    expect(screen.queryByText(strings['dns.off.statusEnded'])).toBeNull();
  });

  it('the add drawer\'s button says Add record; editing says Save record', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=new' });
    const dialog = await dialogNamed(strings['dns.addTitle']);
    expect(within(dialog).getByRole('button', { name: strings['dns.add'] })).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: strings['dns.save'] })).toBeNull();
  });

  it('the search finds what a row shows: an SRV port, and who added a record', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&q=5060' });
    expect(await screen.findByText('_sip._tcp')).toBeTruthy();
    expect(screen.queryByText('_dmarc')).toBeNull();
    cleanup();
    await renderPage(page, { path: `/domains/ada.dev?tab=dns&q=${strings['dns.kept.point']}` });
    expect(await screen.findByText('p-7f3c2a.example.net')).toBeTruthy();
    expect(screen.queryByText('_dmarc')).toBeNull();
  });

  it('a TXT value may be 255 characters, as the API takes it', () => {
    expect(recordProblem({ type: 'TXT', name: '@', value: 'a'.repeat(255) })).toBeNull();
    expect(recordProblem({ type: 'TXT', name: '@', value: 'a'.repeat(256) })?.key).toBe('dns.problem.txtLong');
  });

  it('text names are read in lower case; an empty TXT says how to write one', () => {
    expect(parseRecordLines('WWW A 192.0.2.10')).toEqual({ records: [{ type: 'A', name: 'www', value: '192.0.2.10' }], problems: [], lines: [1] });
    expect(parseRecordLines('@ TXT ""').problems.map((p) => p.key)).toEqual(['text.problem.shape.TXT']);
  });

  it('a rate limit with a named wait is one sentence, never "try again" twice', async () => {
    const rules = [reply(routes.recordAdd, () => ({ status: 429, body: { statusCode: 429, error: 'RATE_LIMIT_EXCEEDED', message: 'slow down' }, headers: { 'retry-after': '120' } }))];
    const { dialog } = await addA('files', '192.0.2.21', { rules });
    expect(await within(dialog).findByText(filled(strings['refusal.RATE_LIMIT_EXCEEDED_wait_other'], { count: 2 }))).toBeTruthy();
  });

  it('fixture dates follow the clock of the answer: the owner email deadline is 9 days away', async () => {
    await renderPage(page, { path: '/domains/acme-storefront.com' });
    expect(await screen.findByText(/\b9 days left\b/)).toBeTruthy();
  });

  it('the may-have-gone-through state is writeUnknown, named apart from other pages\' unknown', () => {
    expect(stateOpens).toHaveProperty('writeUnknown');
    expect(stateOpens).not.toHaveProperty('unknown');
  });
});
