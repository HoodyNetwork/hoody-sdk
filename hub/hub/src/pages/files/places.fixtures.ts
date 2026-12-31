// Fake storage that is really open as folders, for the page with the places list: what the computer's files program
// lists (storage/fixtures.ts storageRules seeds) and the folders themselves, each with files of its own, so a way to the files
// ends in the right listing and a wrong one in none.
import { fixtureWorld } from '@core';
import { ATLAS_ID, CEDAR_ID, shareWire } from './shares/fixtures';
import type { StorageFixture } from './storage/fixtures';

const ADA = fixtureWorld.account.email;
const MEGA = '5e'.repeat(8);
const DRIVE = 'd4'.repeat(8);
const NAS = '3a'.repeat(8);
const IDLE = { auto_deliver: true, pending_uploads: { count: 0, bytes: 0 }, uploads: { state: 'idle', dirty: 0, open_handles: 0 } };

/** Where the files program opens a storage that stays open after a restart. */
const PERMANENT = '/hoody/mounts/permanent';
/** The two folders of one MEGA connection: the same name, told apart by the end of the folder alone. */
export const MEGA_FIRST = `${PERMANENT}/ada-example-com-on-mega-9a9ec6c91b241b55`;
export const MEGA_SECOND = `${PERMANENT}/ada-example-com-on-mega-60a58d626ed4ab50`;
const DRIVE_AT = `${PERMANENT}/google-drive-3f0a77c1e25b9d64`;
const NAS_AT = `${PERMANENT}/backups-77be01d94cf2a358`;
const PHOTOS_AT = '/hoody/shares/photos-7e5d9c1b';

const at = (id: string, backend: string, path: string, label: string, status = 'active', extra: object = IDLE) => ({ id: 'mount_' + id.repeat(16), backend_id: backend, mount_path: path, label, status, ...extra });
const mega = { id: MEGA, backend_type: 'mega', server: 'mega:generic', user: ADA, connected: true, created_at: '2026-11-26T09:00:00Z', mount_paths: [] };
const drive = { id: DRIVE, backend_type: 'drive', server: 'drive:generic', connected: true, created_at: '2026-10-08T09:00:00Z', mount_paths: [] };
const nas = { id: NAS, backend_type: 'sftp', server: 'sftp:nas.example', connected: true, created_at: '2026-09-17T09:00:00Z', mount_paths: [] };
const driveFolder = at('d4', DRIVE, DRIVE_AT, 'Google Drive');
const nasFolder = at('3a', NAS, NAS_AT, 'Backups');

/** One MEGA account, connected and not open as a folder yet. */
export const megaClosed: Partial<StorageFixture> = { backends: [mega], mounts: [] };
/** One MEGA account open as two folders. The program lists the second one first. */
export const megaTwice: Partial<StorageFixture> = {
  backends: [mega],
  mounts: [at('60', MEGA, MEGA_SECOND, `${ADA} on MEGA 2`), at('9a', MEGA, MEGA_FIRST, `${ADA} on MEGA`)],
};
/** One MEGA account open as one folder. */
export const megaOpen: Partial<StorageFixture> = { backends: [mega], mounts: [at('9a', MEGA, MEGA_FIRST, `${ADA} on MEGA`)] };
/** The same MEGA account connected twice, neither open as a folder. */
export const megaTwoConnections: Partial<StorageFixture> = { backends: [{ ...mega, id: '7c'.repeat(8) }, mega], mounts: [] };

/** Three storages, each open; with the home folder and a folder of cedar's that makes five places. */
export const fivePlaces: Partial<StorageFixture> = { backends: [mega, drive, nas], mounts: [at('9a', MEGA, MEGA_FIRST, `${ADA} on MEGA`), driveFolder, nasFolder] };
/** MEGA's folder is not working, Google Drive's is. */
export const oneBroken: Partial<StorageFixture> = { backends: [mega, drive], mounts: [at('9a', MEGA, MEGA_FIRST, `${ADA} on MEGA`, 'error'), driveFolder] };
/** Three files written to MEGA's folder have not reached it: held on the computer, for the person to decide. */
export const uploadsWaiting: Partial<StorageFixture> = {
  backends: [mega, drive],
  mounts: [at('9a', MEGA, MEGA_FIRST, `${ADA} on MEGA`, 'active', { ...IDLE, pending_uploads: { count: 3, bytes: 7_340_032 } }), driveFolder],
  held: [{
    id: '1f'.repeat(16), backend_id: MEGA, mount_id: 'mount_' + '9a'.repeat(16), state: 'pending', since: 1_795_600_000, file_count: 3, incomplete_count: 0, total_bytes: 7_340_032,
    reasons: { upload_failing: 3 }, deliverable: true,
    files: ['Holiday 2026/beach.jpg', 'Holiday 2026/harbour.jpg', 'budget.xlsx'].map((path, i) => ({ path_b64: btoa(path).replace(/=+$/, ''), path, size: 2_446_677, modified_at: 1_795_600_000 + i, reason: 'upload_failing', complete: true })),
  }],
};
/** Every kind of upload at once: one file MEGA would not take and one whose upload was stopped, three on their way to Google
 *  Drive, and a folder of Backups whose files program does not say how its uploads stand. */
export const uploadsMixed: Partial<StorageFixture> = {
  backends: [mega, drive, nas],
  mounts: [
    at('9a', MEGA, MEGA_FIRST, `${ADA} on MEGA`, 'active', { ...IDLE, pending_uploads: { count: 2, bytes: 4_893_354 } }),
    { ...driveFolder, uploads: { state: 'busy', dirty: 3, open_handles: 0 } },
    at('3a', NAS, NAS_AT, 'Backups', 'active', {}),
  ],
  held: [{ id: '2e'.repeat(16), backend_id: MEGA, mount_id: 'mount_' + '9a'.repeat(16), state: 'pending', since: 1_795_600_000, file_count: 2, incomplete_count: 0, total_bytes: 4_893_354, reasons: { upload_failing: 1, stopped_by_request: 1 }, deliverable: true }],
};
/** As uploadsMixed, with two records of unsent files that can't be read. */
export const uploadsUnreadable: Partial<StorageFixture> = { ...uploadsMixed, unreadable: [{ id: '7c'.repeat(16), reason: 'damaged', size: 2_318 }, { id: '8d'.repeat(16), reason: 'unreadable' }] };
/** Cedar's photos, shared with atlas and there while cedar runs. */
export const cedarPhotos = shareWire({ id: 'sh_0301', source_computer_id: CEDAR_ID, source_path: '/data/photos', mount_path: PHOTOS_AT, target_computer_id: ATLAS_ID });

/** Atlas's projects, lent to cedar to be read. */
export const atlasProjects = shareWire({ id: 'sh_0302', source_computer_id: ATLAS_ID, source_path: '/home/ada/projects', mount_path: '/hoody/shares/projects-1c4e8a20', target_computer_id: CEDAR_ID });

type Holds = { readonly dir: readonly string[]; readonly files: readonly (readonly [string, number])[] };
const MEGA_FILES: Holds = { dir: ['Documents', 'Holiday 2026'], files: [['budget.xlsx', 48_220], ['passport-scan.pdf', 1_204_511]] };
/** What each of them holds. */
const HOLDS: Readonly<Record<string, Holds>> = {
  [MEGA_FIRST]: MEGA_FILES,
  [MEGA_SECOND]: { dir: ['Scans'], files: [['contract.pdf', 402_118]] },
  [DRIVE_AT]: { dir: ['Team'], files: [['plan.docx', 88_104]] },
  [NAS_AT]: { dir: ['2026-12'], files: [['atlas.tar.gz', 9_216_004]] },
  [PHOTOS_AT]: { dir: ['2026'], files: [['harbour.jpg', 2_446_677], ['beach.jpg', 1_980_410]] },
};
/** A folder this page opened itself (storage/fixtures.ts: /mnt/hoody/<its own name>) is the account's again. */
const OPENED = /^\/mnt\/hoody\/[^/]+$/;
/** The folder of an open storage or of a share at `path`, or one of the folders in it; null when there is none. */
export function storageFolder(path: string): { dir: string[]; files: [string, number][] } | null {
  const of = (p: string): Holds | undefined => HOLDS[p] ?? (OPENED.test(p) ? MEGA_FILES : undefined);
  const cut = path.lastIndexOf('/');
  const name = path.slice(cut + 1);
  const own = of(path) ?? (of(path.slice(0, cut))?.dir.includes(name) ? { dir: [], files: [[`${name}.txt`, 1_204]] as const } : undefined);
  return own ? { dir: [...own.dir], files: own.files.map(([file, size]) => [file, size]) } : null;
}
