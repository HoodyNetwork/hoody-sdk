// A create, copy or delete whose answer was lost stays held until a fresh list proves it (never on a plain
// read), and the drawer or dialog that sent it reopens on the held change, never on a fresh form. A create and a copy
// are proved only by a computer the list did not show at the press (copy.proof.test.tsx: what the copy press records).
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { cardOf } from './cards.testing';
import { computersTable, copyOriginUnsaid } from './data';
import page from './page';
import strings from './strings.en.json';

const rows = (...r: Array<Record<string, unknown>>) => [[...r]];
const proves = (k: string, identity: unknown, answers: unknown[][]) => computersTable.changes![k]!.proves!(identity, answers as never);
const P = 'p'.repeat(24);
const X = 'x'.repeat(24);
const RA = 'a'.repeat(24);
const RB = 'b'.repeat(24);
// The server a create or copy is sent to; every row below sits on it (listMadeNew `server`: made.server.test.ts).
const SV = 's1';

// What the API writes on a live copy's row once it was handed to the host (the copy's proof needs it: data.ts copyMadeNew).
const D = { source_computer_id: X, source_snapshot: null, copy_dispatched_at: '2026-10-25T08:00:00.000Z' };

describe('computers: held create, copy and delete are proved by the list', () => {
  it('create: a list without the sent name proves nothing; with it, applied', () => {
    const id = computersTable.changes!.create!.identity!({ project: P, body: { name: 'cedar-2', server_id: SV }, before: [], realm: 'all' } as never);
    expect(id).toEqual({ project: P, name: 'cedar-2', before: [], realm: 'all', server: SV });
    expect(proves('create', id, rows({ id: X, name: 'cedar', project_id: P, server_id: SV }))).toBeUndefined();
    expect(proves('create', id, rows({ id: X, name: 'cedar-2', project_id: 'q'.repeat(24), server_id: SV }))).toBeUndefined();
    expect(proves('create', id, rows({ id: X, name: 'cedar-2', project_id: P, server_id: SV }))).toBe('applied');
  });
  it('create: a row the list showed under that name at the press proves nothing (a refused duplicate); a new one does', () => {
    const Y = 'y'.repeat(24);
    const id = computersTable.changes!.create!.identity!({ project: P, body: { name: 'cedar', server_id: SV }, before: [X], realm: 'all' } as never);
    expect(proves('create', id, rows({ id: X, name: 'cedar', project_id: P, server_id: SV }))).toBeUndefined();
    expect(proves('create', id, rows({ id: X, name: 'cedar', project_id: P, server_id: SV }, { id: Y, name: 'cedar', project_id: P, server_id: SV }))).toBe('applied');
  });
  it('create: with no list at the press (no `before`), no read proves it', () => {
    // Sent from the base host ('all', which a new row of any realm satisfies): only the missing `before` refuses.
    const id = computersTable.changes!.create!.identity!({ project: P, body: { name: 'cedar-2', server_id: SV }, realm: 'all' } as never);
    expect(id).toEqual({ project: P, name: 'cedar-2', realm: 'all', server: SV });
    expect(proves('create', id, rows({ id: X, name: 'cedar-2', project_id: P, server_id: SV }))).toBeUndefined();
    expect(proves('create', { project: P, name: 'cedar-2', realm: 'all', server: SV }, rows({ id: X, name: 'cedar-2', project_id: P, server_id: SV }))).toBeUndefined();
  });
  it("create: a realm's create is proved only by a row in that realm, never by another realm's row an All-realms read shows", () => {
    const R = 'a'.repeat(24);
    const S = 'b'.repeat(24);
    const Y = 'y'.repeat(24);
    // Sent in realm R, whose list showed no atlas in P at the press: P's atlas of realm S was out of its view.
    const id = computersTable.changes!.create!.identity!({ project: P, body: { name: 'atlas', server_id: SV }, before: [], realm: R } as never);
    expect(id).toEqual({ project: P, name: 'atlas', before: [], realm: R, server: SV });
    // An All-realms read-back shows S's atlas (the API refused the duplicate): nothing is proved, the create stays held.
    expect(proves('create', id, rows({ id: X, name: 'atlas', project_id: P, server_id: SV, realm_ids: [S] }))).toBeUndefined();
    expect(proves('create', id, rows({ id: X, name: 'atlas', project_id: P, server_id: SV }))).toBeUndefined();
    // A realm list holding anything but realm ids is no membership of R (core realmSetOf), never the ids that parse.
    for (const bad of [[R, null], [R, 'x'], [R, 7], 'x']) expect([bad, proves('create', id, rows({ id: Y, name: 'atlas', project_id: P, server_id: SV, realm_ids: bad }))]).toEqual([bad, undefined]);
    // The computer it made carries R.
    expect(proves('create', id, rows({ id: X, name: 'atlas', project_id: P, server_id: SV, realm_ids: [S] }, { id: Y, name: 'atlas', project_id: P, server_id: SV, realm_ids: [S, R] }))).toBe('applied');
    // Sent from the base host ('all'): a new row of any realm counts.
    const all = computersTable.changes!.create!.identity!({ project: P, body: { name: 'atlas', server_id: SV }, before: [X], realm: 'all' } as never);
    expect(proves('create', all, rows({ id: X, name: 'atlas', project_id: P, server_id: SV, realm_ids: [S] }))).toBeUndefined();
    expect(proves('create', all, rows({ id: Y, name: 'atlas', project_id: P, server_id: SV, realm_ids: [] }))).toBe('applied');
    // No realm in the identity: no read proves it.
    expect(proves('create', { project: P, name: 'atlas', before: [], server: SV }, rows({ id: Y, name: 'atlas', project_id: P, server_id: SV, realm_ids: [R] }))).toBeUndefined();
  });
  it('create: a row with no id proves nothing', () => {
    const id = computersTable.changes!.create!.identity!({ project: P, body: { name: 'cedar-2', server_id: SV }, before: [], realm: 'all' } as never);
    expect(proves('create', id, rows({ name: 'cedar-2', project_id: P, server_id: SV }))).toBeUndefined();
    expect(proves('create', id, rows({ id: '', name: 'cedar-2', project_id: P, server_id: SV }))).toBeUndefined();
  });
  it('copy: proved only by the sent name in the sent project', () => {
    const id = computersTable.changes!.copy!.identity!({ id: X, name: 'a-copy', project: P, server: SV, before: [], realm: 'all' } as never);
    expect(id).toEqual({ computer: X, name: 'a-copy', project: P, before: [], realm: 'all', server: SV });
    expect(proves('copy', id, rows({ ...D, id: X, name: 'a', project_id: P, server_id: SV }))).toBeUndefined();
    expect(proves('copy', id, rows({ ...D, id: 'y'.repeat(24), name: 'a-copy', project_id: 'q'.repeat(24), server_id: SV }))).toBeUndefined();
    expect(proves('copy', id, rows({ ...D, id: 'y'.repeat(24), name: 'a-copy', project_id: P, server_id: SV }))).toBe('applied');
  });
  it('copy: the row a copy to a taken name found proves nothing (the API answers that copy 409); a new one does', () => {
    const Y = 'y'.repeat(24);
    const Z = 'z'.repeat(24);
    // The list showed Y as a-copy in P at the press: the API refuses the copy (a computer with this name already
    // exists in the target project), and its lost 409 must not read as made when the read-back shows Y again.
    const id = computersTable.changes!.copy!.identity!({ id: X, name: 'a-copy', project: P, server: SV, before: [Y], realm: 'all' } as never);
    expect(proves('copy', id, rows({ ...D, id: Y, name: 'a-copy', project_id: P, server_id: SV }))).toBeUndefined();
    expect(proves('copy', id, rows({ ...D, id: Y, name: 'a-copy', project_id: P, server_id: SV }, { ...D, id: Z, name: 'a-copy', project_id: P, server_id: SV }))).toBe('applied');
  });
  it("copy: a realm's copy is proved only by a row in that realm; one from the base host by a new row of any realm", () => {
    const R = 'a'.repeat(24);
    const S = 'b'.repeat(24);
    const Y = 'y'.repeat(24);
    // Sent in realm R, whose list showed no a-copy in P: an All-realms read-back shows S's a-copy (the API refused the
    // copy, the name is taken project-wide): nothing is proved.
    const id = computersTable.changes!.copy!.identity!({ id: X, name: 'a-copy', project: P, server: SV, before: [], realm: R } as never);
    expect(id).toEqual({ computer: X, name: 'a-copy', project: P, before: [], realm: R, server: SV });
    expect(proves('copy', id, rows({ ...D, id: Y, name: 'a-copy', project_id: P, server_id: SV, realm_ids: [S] }))).toBeUndefined();
    expect(proves('copy', id, rows({ ...D, id: Y, name: 'a-copy', project_id: P, server_id: SV }))).toBeUndefined();
    expect(proves('copy', id, rows({ ...D, id: Y, name: 'a-copy', project_id: P, server_id: SV, realm_ids: [R, null] }))).toBeUndefined();
    // The copy it made is put in R only.
    expect(proves('copy', id, rows({ ...D, id: Y, name: 'a-copy', project_id: P, server_id: SV, realm_ids: [R] }))).toBe('applied');
    // From the base host the copy takes the source's realms: a new row of any realm counts, the old one never.
    const all = computersTable.changes!.copy!.identity!({ id: X, name: 'a-copy', project: P, server: SV, before: [Y], realm: 'all' } as never);
    expect(proves('copy', all, rows({ ...D, id: Y, name: 'a-copy', project_id: P, server_id: SV, realm_ids: [S] }))).toBeUndefined();
    expect(proves('copy', all, rows({ ...D, id: 'z'.repeat(24), name: 'a-copy', project_id: P, server_id: SV, realm_ids: [] }))).toBe('applied');
  });
  it('copy: only a row of this source, of no snapshot, handed to the host and not failed proves it', () => {
    const Y = 'y'.repeat(24);
    const id = computersTable.changes!.copy!.identity!({ id: X, name: 'a-copy', project: P, server: SV, before: [], realm: 'all' } as never);
    const row = { ...D, id: Y, name: 'a-copy', project_id: P, server_id: SV };
    expect(proves('copy', id, rows(row))).toBe('applied');
    // Not dispatched yet (the API may still refuse it and remove the row), another source, a copy from a snapshot, a
    // row that does not say (absent: a session without the snapshots right), or a failed copy: nothing is proved.
    for (const more of [{ copy_dispatched_at: null }, { copy_dispatched_at: '' }, { source_computer_id: 'z'.repeat(24) }, { source_computer_id: null }, { source_snapshot: 'nightly' }, { status: 'failed' }]) {
      expect(proves('copy', id, rows({ ...row, ...more })), JSON.stringify(more)).toBeUndefined();
    }
    const { source_snapshot: _none, ...unsaid } = row;
    expect(proves('copy', id, rows(unsaid))).toBeUndefined();
    // A create keeps its own proof: no origin fields asked.
    const made = computersTable.changes!.create!.identity!({ project: P, body: { name: 'a-copy', server_id: SV }, before: [], realm: 'all' } as never);
    expect(proves('create', made, rows({ id: Y, name: 'a-copy', project_id: P, server_id: SV }))).toBe('applied');
  });
  it('copy: a new row of the sent name and project that does not say where it came from is flagged for the band (no read can prove it)', () => {
    const Y = 'y'.repeat(24);
    const held = computersTable.changes!.copy!.identity!({ id: X, name: 'a-copy', project: P, server: SV, before: [X], realm: 'all' } as never) as Record<string, unknown>;
    const { source_snapshot: _none, ...unsaid } = { ...D, id: Y, name: 'a-copy', project_id: P, server_id: SV };
    expect(copyOriginUnsaid(held, [unsaid as never])).toBe(true);
    expect(proves('copy', held, rows(unsaid))).toBeUndefined();
    // A row that says (null: no snapshot), another name or project, a row the list showed at the press, no row, or no
    // hold: not that case.
    for (const r of [{ ...unsaid, source_snapshot: null }, { ...unsaid, name: 'b' }, { ...unsaid, project_id: 'q'.repeat(24) }, { ...unsaid, id: X }]) {
      expect(copyOriginUnsaid(held, [r as never]), JSON.stringify(r)).toBe(false);
    }
    expect(copyOriginUnsaid(held, [])).toBe(false);
    expect(copyOriginUnsaid(held, undefined)).toBe(false);
    expect(copyOriginUnsaid(null, [unsaid as never])).toBe(false);
    // A hold with no `before` cannot tell a new row from one the list already showed: never this case.
    const { before: _b, ...noBefore } = held;
    expect(copyOriginUnsaid(noBefore, [unsaid as never])).toBe(false);
    expect(strings['held.copyUnsaid']).toMatch(/\{\{name\}\}/);
  });
  it('copy: with no list at the press (no `before`), no realm, or a row with no id, no read proves it', () => {
    const Y = 'y'.repeat(24);
    const none = computersTable.changes!.copy!.identity!({ id: X, name: 'a-copy', project: P, server: SV, realm: 'all' } as never);
    expect(none).toEqual({ computer: X, name: 'a-copy', project: P, realm: 'all', server: SV });
    expect(proves('copy', none, rows({ ...D, id: Y, name: 'a-copy', project_id: P, server_id: SV }))).toBeUndefined();
    // A hold recorded before `before` and `realm` were kept (the old identity): held until the warned Dismiss.
    expect(proves('copy', { computer: X, name: 'a-copy', project: P }, rows({ ...D, id: Y, name: 'a-copy', project_id: P, server_id: SV }))).toBeUndefined();
    expect(proves('copy', { computer: X, name: 'a-copy', project: P, before: [] }, rows({ ...D, id: Y, name: 'a-copy', project_id: P, server_id: SV }))).toBeUndefined();
    const id = computersTable.changes!.copy!.identity!({ id: X, name: 'a-copy', project: P, server: SV, before: [], realm: 'all' } as never);
    expect(proves('copy', id, rows({ ...D, name: 'a-copy', project_id: P, server_id: SV }))).toBeUndefined();
    expect(proves('copy', id, rows({ ...D, id: '', name: 'a-copy', project_id: P, server_id: SV }))).toBeUndefined();
  });
  it('delete: no list proves it (a row missing from the realm list may only have moved out of the realm)', () => {
    expect(computersTable.changes!.remove!.proves).toBeUndefined();
    expect(computersTable.changes!.removeExpired!.proves).toBeUndefined();
  });
  it('rename and realms: proved only by the sent name or exact realm set', () => {
    expect(proves('rename', { computer: X, name: 'new' }, rows({ id: X, name: 'old' }))).toBeUndefined();
    expect(proves('rename', { computer: X, name: 'new' }, rows({ id: X, name: 'new' }))).toBe('applied');
    expect(proves('setRealms', { computer: X, realms: [RA, RB] }, rows({ id: X, realm_ids: [RA] }))).toBeUndefined();
    expect(proves('setRealms', { computer: X, realms: [RA, RB] }, rows({ id: X, realm_ids: [RB, RA] }))).toBe('applied');
  });
  it('realms: a row without a readable realm set proves nothing, an empty set included (core realmSetProves)', () => {
    const none = { computer: X, realms: [] };
    const account = (...r: Array<Record<string, unknown>>) => [{ rows: r, complete: true }];
    expect(proves('setRealms', none, rows({ id: X }))).toBeUndefined();
    expect(proves('setRealms', none, rows({ id: X, realm_ids: null }))).toBeUndefined();
    expect(proves('setRealms', none, [[[]], account({ id: X })])).toBeUndefined();
    expect(proves('setRealms', { computer: X, realms: [RA] }, rows({ id: X, realm_ids: [RA, 'not-a-realm'] }))).toBeUndefined();
    expect(proves('setRealms', none, rows({ id: X, realm_ids: [] }))).toBe('applied');
  });
  it('realms: a move out of the realm in view is proved by the every-realm list (the realm list no longer shows the row)', () => {
    expect(computersTable.changes!.setRealms!.reads).toEqual(['computers', 'accountComputers', 'importComputers']);
    const id = { computer: X, realms: [RB] };
    const account = (...r: Array<Record<string, unknown>>) => [{ rows: r, complete: true }];
    // Realm a's list lacks the row once it moved to b; the every-realm list shows it with exactly the sent set.
    expect(proves('setRealms', id, [[[]], account({ id: X, realm_ids: [RB] })])).toBe('applied');
    expect(proves('setRealms', id, [[[]], account({ id: X, realm_ids: [RA] })])).toBeUndefined();
    expect(proves('setRealms', id, [[[]], account()])).toBeUndefined();
    expect(proves('setRealms', id, [[[]]])).toBeUndefined();
  });
  it('alias and project creates: only a row this send made proves it (an id not in the list at the press)', () => {
    const al = (before?: string[]) => computersTable.changes!.aliasCreate!.identity!({ id: X, port: 3000, name: 'shop', ...(before ? { before } : {}) } as never);
    // Another client made the alias under the name before our send (ours then refused): its id was listed at the press.
    expect(proves('aliasCreate', al(['a0']), [[{ [X]: [{ id: 'a0', name: 'shop', port: 3000 }] }]])).toBeUndefined();
    expect(proves('aliasCreate', al(['a0']), [[{ [X]: [{ id: 'a0', name: 'shop', port: 3000 }, { id: 'a1', name: 'shop', port: 3000 }] }]])).toBe('applied');
    // No list at the press, or a held create recorded with the name only: nothing proves it.
    expect(proves('aliasCreate', al(), [[{ [X]: [{ id: 'a1', name: 'shop', port: 3000 }] }]])).toBeUndefined();
    expect(proves('aliasCreate', { computer: X, port: 3000, name: 'shop' }, [[{ [X]: [{ id: 'a1', name: 'shop', port: 3000 }] }]])).toBeUndefined();
    // Another computer's list never proves it.
    expect(proves('aliasCreate', al([]), [[{ ['y'.repeat(24)]: [{ id: 'a1', name: 'shop', port: 3000 }] }]])).toBeUndefined();
    const pc = (before?: string[], realm = 'all') => computersTable.changes!.projectCreate!.identity!({ name: 'Shop', color: '', realm, ...(before ? { before } : {}) } as never);
    expect(proves('projectCreate', pc(['p0']), [[[{ id: 'p0', name: 'Shop' }]]])).toBeUndefined();
    expect(proves('projectCreate', pc(['p0']), [[[{ id: 'p0', name: 'Shop' }, { id: 'p1', name: 'Shop' }]]])).toBe('applied');
    expect(proves('projectCreate', pc(), [[[{ id: 'p1', name: 'Shop' }]]])).toBeUndefined();
    expect(proves('projectCreate', { name: 'Shop' }, [[[{ id: 'p1', name: 'Shop' }]]])).toBeUndefined();
    expect(proves('projectCreate', pc([]), [[[{ name: 'Shop' }]]])).toBeUndefined();
  });
  it('a project create sent in a realm is proved only by a new project of that realm, also in an All-realms read', () => {
    const A = 'a'.repeat(24);
    const B = 'b'.repeat(24);
    // Sent in realm B, whose list held no "Shop"; the All-realms read shows realm A's older "Shop": no proof.
    const inB = computersTable.changes!.projectCreate!.identity!({ name: 'Shop', color: '', realm: B, before: ['p0'] } as never);
    expect(proves('projectCreate', inB, [[[{ id: 'p0', name: 'Web', realm_ids: [B] }, { id: 'pA', name: 'Shop', realm_ids: [A] }]]])).toBeUndefined();
    // A new "Shop" tagged with B proves it.
    expect(proves('projectCreate', inB, [[[{ id: 'pA', name: 'Shop', realm_ids: [A] }, { id: 'pB', name: 'Shop', realm_ids: [B] }]]])).toBe('applied');
    // A realm list that is not a list of realm ids proves nothing; neither does a hold that recorded no realm.
    expect(proves('projectCreate', inB, [[[{ id: 'pB', name: 'Shop', realm_ids: [B, 7] }]]])).toBeUndefined();
    expect(proves('projectCreate', { name: 'Shop', before: ['p0'] }, [[[{ id: 'pB', name: 'Shop', realm_ids: [B] }]]])).toBeUndefined();
  });
  it('ssh key and aliases: proved by a fresh read, never by a plain one; no list proves a redeem', () => {
    const key = 'ssh-ed25519 AAAAkey one';
    const id = computersTable.changes!.sshKey!.identity!({ id: X, key } as never);
    expect(JSON.stringify(id)).not.toContain('AAAAkey');
    expect(proves('sshKey', id, rows({ id: X, ssh_public_key: '' }))).toBeUndefined();
    expect(proves('sshKey', id, rows({ id: X, ssh_public_key: key }))).toBe('applied');
    const gone = computersTable.changes!.sshKey!.identity!({ id: X, key: null } as never);
    expect(proves('sshKey', gone, rows({ id: X, ssh_public_key: key }))).toBeUndefined();
    // A removal is proved only by a row that carries the slot empty: a row without the field proves nothing.
    expect(proves('sshKey', gone, rows({ id: X, ssh_public_key: '' }))).toBe('applied');
    expect(proves('sshKey', gone, rows({ id: X }))).toBeUndefined();
    // null is the API's answer for an empty slot (the list schema: string | null; a removal stores null): it proves it.
    expect(proves('sshKey', gone, rows({ id: X, ssh_public_key: null }))).toBe('applied');
    expect(proves('sshKey', id, rows({ id: X }))).toBeUndefined();
    // The same identity as the Keys page: the key stored without its comment still proves it.
    expect(proves('sshKey', id, rows({ id: X, ssh_public_key: 'ssh-ed25519 AAAAkey' }))).toBe('applied');
    const al = computersTable.changes!.aliasCreate!.identity!({ id: X, port: 3000, name: 'shop', before: ['a0'] } as never);
    expect(proves('aliasCreate', al, [[{ [X]: [] }]])).toBeUndefined();
    expect(proves('aliasCreate', al, [[{ [X]: [{ id: 'a1', name: 'shop', port: 3000 }] }]])).toBe('applied');
    const rm = computersTable.changes!.aliasRemove!.identity!({ id: X, alias: 'a1' } as never);
    expect(proves('aliasRemove', rm, [[{ [X]: [{ id: 'a1', name: 'shop', port: 3000 }] }]])).toBeUndefined();
    expect(proves('aliasRemove', rm, [[{ [X]: [] }]])).toBe('applied');
    expect(proves('aliasRemove', rm, [])).toBeUndefined();
    // Another computer's fresh list without the alias proves nothing; nor does a hold that names no computer.
    expect(proves('aliasRemove', rm, [[{ ['y'.repeat(24)]: [] }]])).toBeUndefined();
    expect(proves('aliasRemove', { alias: 'a1' }, [[{ [X]: [] }]])).toBeUndefined();
    // An alias answer without its list is a read error, never "no aliases" (so it never reaches a removal's proof).
    const sel = computersTable.reads!.aliases!.select!;
    expect(() => sel({ data: {} }, { id: X } as never)).toThrow();
    expect(sel({ data: { aliases: [], count: 0 } }, { id: X } as never)).toEqual({ [X]: [] });
    // So is a list with a row whose id cannot be read: that row may be the alias a removal is waiting on.
    expect(() => sel({ data: { aliases: [null] } }, { id: X } as never)).toThrow();
    expect(() => sel({ data: { aliases: [{ id: 7, alias: 'shop' }] } }, { id: X } as never)).toThrow();
    expect(() => sel({ data: { aliases: [{ id: 'a2', alias: 'shop' }, { alias: 'blog' }] } }, { id: X } as never)).toThrow();
    expect(sel({ data: { aliases: [{ id: 'a2', alias: 'shop' }], count: 1 } }, { id: X } as never)).toMatchObject({ [X]: [{ id: 'a2', name: 'shop' }] });
    // Not the computer's whole list (core aliasListWhole): no count, a count that disagrees, or a row of another
    // computer is unreadable too, so the removal's proof never reads it.
    expect(() => sel({ data: { aliases: [{ id: 'a2', alias: 'shop' }] } }, { id: X } as never)).toThrow();
    expect(() => sel({ data: { aliases: [{ id: 'a2', alias: 'shop' }], count: 2 } }, { id: X } as never)).toThrow();
    expect(() => sel({ data: { aliases: [{ id: 'a2', alias: 'shop', computer_id: 'another' }], count: 1 } }, { id: X } as never)).toThrow();
    expect(sel({ data: { aliases: [{ id: 'a2', alias: 'shop', computer_id: X }], count: 1 } }, { id: X } as never)).toMatchObject({ [X]: [{ id: 'a2' }] });
    // A computer in the list says nothing about the code: no list proves a redeem (ZeroState proves it by the setup state).
    expect(computersTable.changes!.redeem!.proves).toBeUndefined();
  });
  it('create: the drawer reopens on the held change, with no form and no second send', async () => {
    await renderPage(page, { state: 'pendingOps' });
    await cardOf('atlas');
    await userEvent.click(screen.getAllByRole('button', { name: strings['action.get'] })[0]!);
    const dlg = await screen.findByRole('dialog');
    await userEvent.click(within(dlg).getByRole('button', { name: strings['create.go'] }));
    expect(await within(dlg).findByText(/may already have been made/i, {}, { timeout: 8000 })).toBeInTheDocument();
    expect(within(dlg).queryByRole('textbox', { name: strings['field.name'] })).toBeNull();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getAllByRole('button', { name: strings['action.get'] })[0]!);
    const again = await screen.findByRole('dialog');
    expect(await within(again).findByText(/may already have been made/i)).toBeInTheDocument();
    expect(within(again).queryByRole('textbox', { name: strings['field.name'] })).toBeNull();
    expect(within(again).getByRole('button', { name: strings['held.dismiss'] })).toBeInTheDocument();
  }, 40000);
});
