// The snapshot requests of the computers page, declared once. Nothing else leaves this folder.
// A snapshot is taken synchronously and has no idempotency key, so a lost answer is read back through the list,
// never sent again. A restore, a rename and a computer made from a snapshot name the snapshot by its created time as
// the list returned it (expected_created_at, source_snapshot_created_at): the API refuses SNAPSHOT_REPLACED when the
// name now holds another snapshot. A restore also sends the Hub's own request id, which the API records on the
// computer once the host confirmed that restore (the receipt, last_restore_request_id): a lost answer is read back
// through the computer. A computer made from a snapshot is the API's copy with source_snapshot (asynchronous: the new
// computer shows in the list as copying), proved by a row naming that origin once the copy was handed to the host
// (copy_dispatched_at). A deleted snapshot is proved by a fresh list without it, a rename by the new alias in a
// fresh list.
import { defineRoute } from '@core';

// The API answers these before any change on restore, alias update and copy (it could not read the snapshot list to
// check the created time sent: "No changes were made"), a 503 included: a definite refusal, never a held change.
const NOT_APPLIED = ['SNAPSHOT_INVENTORY_UNAVAILABLE'] as const;

export const snapshotRoutes = {
  list: defineRoute({ method: 'GET', path: '/computers/:id/snapshots', scope: 'realm' }),
  create: defineRoute({ method: 'POST', path: '/computers/:id/snapshots', scope: 'realm', body: ['alias', 'expiry'] }),
  remove: defineRoute({ method: 'DELETE', path: '/computers/:id/snapshots/:name', scope: 'realm' }),
  // A restore replaces the computer's files and settings with the snapshot's: sent once, a lost answer is read back
  // through the computer's receipt (last_restore_request_id names the request id sent). COMPUTER_SHARES_FOLDERS: this
  // computer gives a shared folder, or its withdrawal is unfinished. The API answers it before anything is sent to the
  // host, so it is a definite refusal too, and it has its own words (kit/states/errorWords.ts).
  // SNAPSHOT_RESTORED_NOT_STARTED (409): the restore is done and only the start after it failed, so it is no refusal.
  // The tab says to start the computer; a second restore would lose what changed since.
  restore: defineRoute({ method: 'PATCH', path: '/computers/:id/snapshots/:name', scope: 'realm', query: ['request_id', 'expected_created_at'], body: [], refuses: [...NOT_APPLIED, 'COMPUTER_SHARES_FOLDERS'], codes: ['SNAPSHOT_RESTORED_NOT_STARTED'] }),
  rename: defineRoute({ method: 'PATCH', path: '/computers/:id/snapshots/:name/alias', scope: 'realm', query: ['expected_created_at'], body: ['alias'], refuses: NOT_APPLIED }),
  copyFrom: defineRoute({
    method: 'POST', path: '/computers/:id/copy', scope: 'realm',
    body: ['name', 'target_project_id', 'target_server_id', 'source_snapshot', 'source_snapshot_created_at', 'copy_firewall_rules', 'copy_network_rules'], refuses: NOT_APPLIED,
  }),
} as const;
