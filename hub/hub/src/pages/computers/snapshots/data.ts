// The snapshots feature's reads and changes, a second core source of the computers page (its own keys, so it never
// shares a cache entry with data.ts). No change is ever resent: a lost answer is read back through `reads` and
// held under its lock until a fresh read proves it or the person dismisses it. A restore is proved by the computer's
// receipt naming the request id it was sent with (restoreProved); a computer made from a snapshot by a new row that
// names exactly that origin and was handed to the host (copyFromProved). A snapshot's last_used_at proves neither: a
// copy moves it too.
import { computerReadRoute, computersPage, containersRoute, coreSource, type SourceTable } from '@core';
import { sentServer } from '../data';
import { copyRulesBody, type CopyRulesPicked } from '../parts/CopyRules.pure';
import { copyFromProved, restoreProved, snapshotGoneProved, snapshotProved, snapshotRenamedProved, snapshotsOf, type SnapshotList } from './logic';
import { snapshotRoutes } from './routes';

export const SNAP_LOCK = 'computer.snapshot';
export const COPY_FROM_LOCK = 'computer.copy_snapshot';
export const DROP_LOCK = 'computer.snapshot_delete';
export const RESTORE_LOCK = 'computer.snapshot_restore';
export const RENAME_LOCK = 'computer.snapshot_rename';

/** `expiry`: days to keep it (1 to 3650); absent sends none, and the server decides. */
/** `fresh` (never sent): a fresh, complete list read just before the send lacked the name (snapshotProved). */
export interface TakeVars { id: string; name: string; expiry?: number; fresh?: true }
export interface DropVars { id: string; name: string }
/** `createdAt` (restore, rename, copy): the snapshot's created_at exactly as the list returned it, sent back so the API
 *  acts only on that snapshot. `requestId`: the restore's own id, made at the press (newRequestId) and kept in the
 *  hold; the computer's receipt names it once the host confirmed that restore. */
export interface RestoreVars { id: string; name: string; requestId: string; createdAt: string }
/** `alias`: the new label; null removes it. */
export interface RenameVars { id: string; name: string; alias: string | null; createdAt: string }
/** A computer made from a snapshot: the source computer (`id`), the snapshot and its created time, the name, the target
 *  project and server, what else it takes over (`rules`: the source's firewall and network rules as they are now, never
 *  the snapshot's), and, never sent, `before` (every id the computers list showed at the press: pressBefore) and
 *  `realm` (the realm it is sent under, 'all' for the base host: pressRealm). */
export interface CopyFromVars { id: string; snapshot: string; createdAt: string; name: string; project: string; server: string; rules: CopyRulesPicked; before?: readonly string[]; realm?: string }

/** A restore's request id: `hub-` and 16 random letters and digits (the API takes 8 to 64 of [A-Za-z0-9_-]). */
export function newRequestId(random: (n: number) => Uint8Array = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n))): string {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  // 62 letters: bytes from 248 up are dropped, so every letter is equally likely.
  let out = '';
  while (out.length < 16) for (const b of random(32)) if (b < 248 && out.length < 16) out += abc[b % 62];
  return 'hub-' + out;
}

const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Record<string, unknown> | undefined => (v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined);

export const snapshotsTable: SourceTable = {
  reads: {
    snapshots: {
      route: snapshotRoutes.list,
      input: (p: { id: string }) => ({ params: { id: p.id } }),
      select: (raw, p: { id: string }) => snapshotsOf(raw, p.id),
    },
    // The computers list under this source's own key: read again after a lost copy answer (copyFromProved).
    snapRows: { route: containersRoute, input: () => ({ query: { limit: 100 } }), select: (raw) => arr(obj(obj(raw)?.data)?.computers) },
    // One computer's own row, read after a lost restore answer: its receipt (restoreProved). Only the tab holding a
    // held restore reads it (useRestoreReceipt).
    restoreComputer: {
      route: computerReadRoute,
      input: (p: { id: string }) => ({ params: { id: p.id } }),
      select: (raw) => obj(obj(raw)?.data) ?? null,
    },
  },
  changes: {
    take: {
      route: snapshotRoutes.create,
      // The alias is the name: a valid name is kept whole by the API, so the list shows exactly what was sent.
      input: (v: TakeVars) => ({ params: { id: v.id }, body: v.expiry === undefined ? { alias: v.name } : { alias: v.name, expiry: v.expiry } }),
      reads: ['snapshots'],
      lock: SNAP_LOCK, lockKey: (v: TakeVars) => ({ computer: v.id, name: v.name }),
      identity: (v: TakeVars) => ({ computer: v.id, name: v.name, ...(v.fresh ? { fresh: true } : {}) }),
      // One computer's change in every realm view: a realm switch never hides the hold or offers a fresh send;
      // core still reads it back (and proves it) only in the realm it was sent in.
      acrossRealms: true,
      proves: snapshotProved,
    },
    drop: {
      route: snapshotRoutes.remove,
      input: (v: DropVars) => ({ params: { id: v.id, name: v.name } }),
      reads: ['snapshots'],
      lock: DROP_LOCK, lockKey: (v: DropVars) => ({ computer: v.id, name: v.name }),
      acrossRealms: true,
      proves: snapshotGoneProved,
    },
    restore: {
      route: snapshotRoutes.restore,
      input: (v: RestoreVars) => ({ params: { id: v.id, name: v.name }, query: { request_id: v.requestId, expected_created_at: v.createdAt }, body: {} }),
      reads: ['restoreComputer'],
      // One restore at a time per computer, in every tab: the lock is the computer; the identity (what the held change
      // shows) keeps the snapshot, its created time and the request id the receipt is matched on.
      lock: RESTORE_LOCK, lockKey: (v: RestoreVars) => ({ computer: v.id }),
      identity: (v: RestoreVars) => ({ computer: v.id, name: v.name, requestId: v.requestId, createdAt: v.createdAt }),
      acrossRealms: true,
      proves: restoreProved,
    },
    rename: {
      route: snapshotRoutes.rename,
      input: (v: RenameVars) => ({ params: { id: v.id, name: v.name }, query: { expected_created_at: v.createdAt }, body: { alias: v.alias } }),
      reads: ['snapshots'],
      // One rename at a time per snapshot, whatever label each tab typed.
      lock: RENAME_LOCK, lockKey: (v: RenameVars) => ({ computer: v.id, name: v.name }),
      identity: (v: RenameVars) => ({ computer: v.id, name: v.name, alias: v.alias, createdAt: v.createdAt }),
      acrossRealms: true,
      proves: snapshotRenamedProved,
    },
    copyFrom: {
      route: snapshotRoutes.copyFrom,
      input: (v: CopyFromVars) => ({
        params: { id: v.id },
        body: { name: v.name, target_project_id: v.project, target_server_id: v.server, source_snapshot: v.snapshot, source_snapshot_created_at: v.createdAt, ...copyRulesBody(v.rules) },
      }),
      reads: ['snapRows'],
      // A new computer shows in the top bar's picker without a visit to Home, as the page's own copy (data.ts copy).
      coreReads: [computersPage],
      lock: COPY_FROM_LOCK, lockKey: (v: CopyFromVars) => ({ computer: v.id, snapshot: v.snapshot, name: v.name, project: v.project }),
      // The identity adds the snapshot's created time and the target server sent, and `before` and `realm` (never sent).
      identity: (v: CopyFromVars) => ({
        computer: v.id, snapshot: v.snapshot, createdAt: v.createdAt, name: v.name, project: v.project, ...sentServer(v.server),
        ...(v.before ? { before: [...v.before] } : {}), ...(v.realm ? { realm: v.realm } : {}),
      }),
      acrossRealms: true,
      proves: copyFromProved,
    },
  },
};

const source = coreSource('computers', snapshotsTable);

export function useSnapshots(id: string | undefined, enabled: boolean) {
  return source.useQuery<SnapshotList, { id: string }>('snapshots', { id: id ?? '' }, { enabled: enabled && !!id });
}
/** The computer's own row while a restore of it is held (`enabled`): Check again reads its receipt. */
export function useRestoreReceipt(id: string, enabled: boolean) {
  return source.useQuery<Record<string, unknown> | null, { id: string }>('restoreComputer', { id }, { enabled: enabled && !!id });
}
export const useTakeSnapshot = () => source.useMutation<unknown, TakeVars>('take');
export const useDropSnapshot = () => source.useMutation<unknown, DropVars>('drop');
export const useRestoreSnapshot = () => source.useMutation<unknown, RestoreVars>('restore');
export const useRenameSnapshot = () => source.useMutation<unknown, RenameVars>('rename');
export const useCopyFromSnapshot = () => source.useMutation<unknown, CopyFromVars>('copyFrom');
