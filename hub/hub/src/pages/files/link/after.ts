// What this tab does with a downloaded file once it is there: compares its SHA-256, puts it in the place of the one that had the name,
// unpacks it. The computer's downloader does none of it, so it happens while the Hub is open in this tab, whatever page is shown (the
// window says so); a tab closed before leaves the whole file, under the name the computer gave it.
//   - In this order, and a step that did not come out well ends it: a file with another SHA-256 replaces nothing and is not unpacked.
//   - Replacing: the computer keeps both first (`name-1`). That file is then copied over the old one, and removed only once the old
//     name is known to hold the new bytes (the copy's answer, or both SHA-256 read now). A folder of that name is left alone.
//   - It waits its turn: nothing is sent while another Files change on this computer is on its way or unclear (uploadGate); after
//     GATE_MS both files stay and it says so.
//   - Unpacking goes into a new folder beside it (data.ts sendExtract), never into one that is there.
import { api, outcomeOf } from '@core';
import { extractFolderName, openableArchive } from '../archive';
import { extractNow, freshListing, refreshFolders, uploadGate, type FilesComputer } from '../data';
import { joinPath, nameIn, partsOf } from '../logic';
import { deleteRoute, hashRoute, moveRoute } from '../routes';
import { entryOf, patchEntry, readOne, settle, settleGone, type AfterResult } from './data';
import type { LinkRecord } from './logic';
import { replaceRoute } from './routes';

export interface AfterPlan {
  /** The SHA-256 it should have. */
  readonly sum?: string | null;
  /** The name it takes from another file. */
  readonly replace?: string | null;
  readonly unpack?: boolean;
}

const GATE_MS = 5 * 60_000;
let pace = 2_000;
/** Tests only: how often a download with steps is looked at (null: as always). */
export function setAfterPaceForTest(ms: number | null): void { pace = ms ?? 2_000; }
const pause = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });
const at = (c: FilesComputer, path: string) => ({ target: { project: { id: c.project_id }, container: { id: c.id, server_name: c.server_name } }, params: { parts: partsOf(path) } });

async function hashNow(c: FilesComputer, path: string): Promise<string | null> {
  try {
    const h = (await api(hashRoute as never, { ...at(c, path), query: { hash: '' } })) as { hash?: unknown } | null;
    return typeof h?.hash === 'string' ? h.hash.toLowerCase() : null;
  } catch { return null; }
}

/** Nothing else changes files on this computer, or false when that did not come. */
async function free(c: FilesComputer): Promise<boolean> {
  for (const end = Date.now() + GATE_MS; ; await pause(pace)) {
    const no = uploadGate(c.id);
    if (no === null) return true;
    if (no === 'CHANGES_OFF' || Date.now() > end) return false;
  }
}

async function replace(c: FilesComputer, id: string, folder: string, saved: string, want: string, sum: string | null): Promise<NonNullable<AfterResult['replace']>> {
  if (!(await free(c))) return 'kept';
  const now = await freshListing(c, folder);
  if (!entryOf(id)) return 'kept'; // signed out meanwhile
  const there = now === 'failed' ? 'unknown' : nameIn(now, want);
  if (there === 'unknown' || (there !== 'absent' && there.dir)) return 'kept';
  const from = joinPath(folder, saved), to = joinPath(folder, want);
  try {
    // The old one went meanwhile: a plain move, which itself refuses a taken name.
    if (there === 'absent') { await api(moveRoute as never, { ...at(c, from), query: { move_to: to }, recovers: true }); return 'done'; }
    await api(replaceRoute as never, { ...at(c, from), query: { copy_to: to, overwrite: 'true' }, recovers: true });
  } catch (e) {
    if (outcomeOf(e, true) === 'failed' || there === 'absent') return outcomeOf(e, true) === 'failed' ? 'kept' : 'unsure';
    const mine = sum ?? (await hashNow(c, from));
    if (!mine || (await hashNow(c, to)) !== mine) return 'unsure';
  }
  // The second one is this download's own file. Left behind, it is only one file too many.
  await api(deleteRoute as never, { ...at(c, from), recovers: true }).catch(() => {});
  return 'done';
}

async function steps(c: FilesComputer, id: string, folder: string, rec: LinkRecord, plan: AfterPlan): Promise<void> {
  let name = rec.filename;
  const say = (step: 'sum' | 'replace' | 'unpack' | null, more: AfterResult = {}) => patchEntry(id, { step, after: { ...entryOf(id)?.after, ...more } });
  if (plan.sum) {
    say('sum');
    const got = rec.sha256 ?? (await hashNow(c, joinPath(folder, name)));
    say(null, { sum: got === null ? 'unread' : got === plan.sum ? 'ok' : 'other' });
    if (got !== plan.sum) return;
  }
  // Signed out meanwhile: nothing more is sent.
  if (!entryOf(id)) return;
  if (plan.replace && plan.replace !== name) {
    say('replace');
    const r = await replace(c, id, folder, name, plan.replace, rec.sha256);
    if (r === 'done') { name = plan.replace; patchEntry(id, { savedAs: name }); }
    say(null, { replace: r });
    refreshFolders(c.id);
    if (r !== 'done') return;
  }
  if (plan.unpack && openableArchive(name)) {
    say('unpack');
    const now = (await free(c)) ? await freshListing(c, folder) : 'failed';
    const into = now === 'failed' ? null : extractFolderName(name, now.entries.map((e) => e.name), folder);
    if (!entryOf(id)) return;
    if (!into) { say(null, { unpack: 'failed' }); return; }
    try { await extractNow(c, joinPath(folder, name), into); say(null, { unpack: 'done', into }); }
    catch (e) { say(null, { unpack: outcomeOf(e, true) === 'failed' || (e as { kind?: unknown } | null)?.kind === 'not_sent' ? 'failed' : 'unsure', into }); refreshFolders(c.id); }
  }
}

/** Follows a download of this tab to its end, then does what was asked for. Ends with the tab, a sign-out (its entry is gone) or a
 *  download that did not come whole. */
export async function followUp(c: FilesComputer, id: string, plan: AfterPlan): Promise<void> {
  if (!plan.sum && !plan.replace && !plan.unpack) return;
  const began = Date.now();
  for (;;) {
    await pause(Date.now() - began < 60_000 ? pace : pace * 5);
    const e = entryOf(id);
    if (!e) return;
    if (e.state === 'sending' || e.state === 'waiting' || e.state === 'unknown') continue;
    if (e.state !== 'accepted' && e.state !== 'done' && e.state !== 'unchecked') return;
    const rec = await readOne(c, id);
    if (rec === 'none') { settleGone(id); return; }
    if (rec === null || rec.status === 'downloading') continue;
    await settle(c, rec);
    // A page that shows it may be settling it at this moment.
    if (entryOf(id)?.state === 'accepted') continue;
    const s = entryOf(id)?.state;
    if (rec.status === 'completed' && rec.filename && (s === 'done' || s === 'unchecked')) await steps(c, id, e.folder, rec, plan);
    return;
  }
}
