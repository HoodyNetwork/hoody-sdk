// Fake-API rules for the snapshots routes, added to the computers page's fixture states (fixtures.ts spreads them
// into its reads; the pending state passes `pending`). Every computer of the fixture world starts with two snapshots,
// except those listed in `none`; a take adds to that computer's list (with the days asked for as its expiry), a delete
// takes from it, a restore moves the snapshot's last_used_at and records the computer's receipt (snapshotReceipts: the
// page's own read of the computer shows it), and a rename changes its alias. A computer made from a snapshot is answered
// with its origin but not added to the page's computers list (the page's own rules serve that list, as for its copy).
import { answers, fixtureWorld, reply, type FixtureAnswer, type FixtureRequest, type FixtureRule } from '@core';
import { snapshotRoutes } from './routes';

const cidOf = (r: FixtureRequest): string => /\/computers\/([^/?]+)/.exec(r.path)?.[1] ?? '';
const GB = 1024 ** 3;

export const snapshotRows = [
  { name: 'before-upgrade', alias: 'before-upgrade', created_at: '2026-10-20T09:12:00.000Z', last_used_at: null, expires_at: null, stateful: false, size: 3.2 * GB },
  { name: 'snap-20261018-2140', alias: null, created_at: '2026-10-18T21:40:00.000Z', last_used_at: '2026-10-21T10:00:00.000Z', expires_at: new Date(Date.now() + 19 * 86_400_000).toISOString(), stateful: true, size: 2.9 * GB },
];

/** Tests: every take as it was sent (the body), whatever the answer. */
export const snapshotTakes: unknown[] = [];
/** Each computer's restore receipt, as GET /computers/:id answers it once a restore was confirmed (computers/fixtures.ts
 *  adds it to that read). */
export const snapshotReceipts = new Map<string, Record<string, string>>();
/** A new session starts: the takes and receipts of the last one are forgotten (computers/fixtures.ts resetFixtureServer). */
export function resetSnapshotTakes(): void {
  snapshotTakes.length = 0;
  snapshotReceipts.clear();
}

export interface SnapshotRuleOpts {
  /** Take, Delete, Restore, Rename and New computer answer "may have gone through". */
  pending?: boolean;
  /** A restore goes through (the receipt is recorded) but its answer is lost. */
  restoreLost?: boolean;
  /** Computers with no snapshot (default: the world's third computer). */
  none?: readonly string[];
  /** The take refusal to answer instead (an API code), e.g. COMPUTER_SNAPSHOT_LIMIT. */
  refuse?: string;
  /** The list read fails. */
  listFails?: boolean;
  /** The list answers with a row the page cannot read (no name), so it is listed but not complete. */
  partial?: boolean;
  /** Hours since the newest snapshot, by computer id: its list then starts with one that old. */
  newest?: Readonly<Record<string, number>>;
}

export function snapshotRules(o: SnapshotRuleOpts = {}): FixtureRule[] {
  const none = new Set(o.none ?? [fixtureWorld.computers[2]?.id ?? '']);
  const unknown = answers.pending5xx(502);
  // Each computer's kept snapshots, so a preview take shows in the list read after it (one store per rule set).
  const kept = new Map<string, Array<Record<string, unknown>>>();
  const rowsOf = (id: string) => {
    let rows = kept.get(id);
    const hours = o.newest?.[id];
    if (!rows) kept.set(id, (rows = none.has(id) ? [] : snapshotRows.map((x, i) => ({ ...x, ...(hours !== undefined && i === 0 ? { created_at: new Date(Date.now() - hours * 3_600_000).toISOString() } : {}) }))));
    return rows;
  };
  const list = (r: FixtureRequest): FixtureAnswer => {
    const id = cidOf(r);
    const rows = rowsOf(id);
    const sent = o.partial ? [...rows, { alias: null, created_at: '2026-10-01T00:00:00.000Z' }] : rows;
    return answers.ok({ statusCode: 200, data: { computer_id: id, project_id: '', snapshot_count: sent.length, max_snapshots: 10, snapshots: sent } });
  };
  const taken = (r: FixtureRequest): FixtureAnswer => {
    const alias = String((r.body as { alias?: unknown } | undefined)?.alias ?? '');
    const days = Number((r.body as { expiry?: unknown } | undefined)?.expiry);
    const expires = Number.isInteger(days) && days > 0 ? new Date(Date.now() + days * 86_400_000).toISOString() : null;
    const snap = { name: alias, alias, created_at: new Date().toISOString(), last_used_at: null, expires_at: expires, stateful: false, size: 3 * GB };
    rowsOf(cidOf(r)).unshift(snap);
    return answers.ok({ statusCode: 201, data: { computer_id: cidOf(r), snapshot: snap } });
  };
  return [
    reply(snapshotRoutes.list, o.listFails ? answers.refused(500, 'SERVER_ERROR') : list),
    reply(snapshotRoutes.create, (r: FixtureRequest): FixtureAnswer => (snapshotTakes.push(r.body), o.pending ? unknown : o.refuse ? answers.refused(400, o.refuse) : taken(r))),
    reply(snapshotRoutes.remove, o.pending ? unknown : (r: FixtureRequest): FixtureAnswer => {
      const name = decodeURIComponent(r.path.split('?')[0]?.split('/').pop() ?? '');
      const rows = rowsOf(cidOf(r));
      const at = rows.findIndex((x) => x.name === name);
      if (at < 0) return answers.refused(404, 'NOT_FOUND');
      rows.splice(at, 1);
      return answers.ok({ statusCode: 200, data: { snapshot_name: name } });
    }),
    reply(snapshotRoutes.restore, o.pending ? unknown : (r: FixtureRequest): FixtureAnswer => {
      const name = decodeURIComponent(r.path.split('?')[0]?.split('/').pop() ?? '');
      const id = cidOf(r);
      const snap = rowsOf(id).find((x) => x.name === name);
      if (!snap) return answers.refused(404, 'NOT_FOUND');
      // The API's identity check: the name must still hold the snapshot whose created time was sent.
      if (r.query.expected_created_at !== undefined && Date.parse(String(r.query.expected_created_at)) !== Date.parse(String(snap.created_at))) return answers.refused(412, 'SNAPSHOT_REPLACED');
      const at = new Date().toISOString();
      snap.last_used_at = at;
      const receipt = { last_restored_snapshot: name, last_restored_at: at, last_restore_operation_id: `op-${snapshotReceipts.size + 1}`, last_restore_request_id: r.query.request_id ?? '' };
      snapshotReceipts.set(id, receipt);
      if (o.restoreLost) return unknown;
      return answers.ok({ statusCode: 200, data: { success: true, message: 'Snapshot restored.', computer_id: id, snapshot_name: name, operation_id: receipt.last_restore_operation_id, request_id: r.query.request_id ?? null, receipt_recorded: true, last_restored_snapshot: name, last_restored_at: at } });
    }),
    reply(snapshotRoutes.rename, o.pending ? unknown : (r: FixtureRequest): FixtureAnswer => {
      const name = decodeURIComponent(r.path.split('?')[0]?.split('/').slice(-2, -1)[0] ?? '');
      const snap = rowsOf(cidOf(r)).find((x) => x.name === name);
      if (!snap) return answers.refused(404, 'NOT_FOUND');
      snap.alias = (r.body as { alias?: string | null } | undefined)?.alias ?? null;
      return answers.ok({ statusCode: 200, data: { computer_id: cidOf(r), snapshot: snap } });
    }),
    reply(snapshotRoutes.copyFrom, o.pending ? unknown : (r: FixtureRequest): FixtureAnswer => {
      const b = (r.body ?? {}) as Record<string, unknown>;
      return answers.ok({ statusCode: 201, data: {
        id: 'f'.repeat(24), name: b.name, project_id: b.target_project_id, server_id: b.target_server_id, status: 'copying', source_computer_id: cidOf(r),
        source_snapshot: b.source_snapshot ?? null, source_snapshot_created_at: b.source_snapshot_created_at ?? null, copy_dispatched_at: new Date().toISOString(),
      } });
    }),
  ];
}
