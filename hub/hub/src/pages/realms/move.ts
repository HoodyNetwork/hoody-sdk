// Moving computers between realms: out of one, into another, or both. One computer at a time, each sent once, always over the
// realms read right before (the API refuses a set that moved meanwhile, and nothing is saved then). No React.
//   - Every other realm of a computer is kept. A computer is never left in no realm.
//   - A lost answer is read back; while nothing proves it, it stays "may have gone through". checkMove() only reads, and ends
//     either way: there as asked, or not changed so far. A send made then frees the lost one first; that one can no longer undo
//     it, since the API refuses it once the realms it was built on have changed.
//   - stopMove() ends the tracking of a lost send without reading or sending.
import type { Io, PickRow } from './logic';
import { REALM_IDS_CHANGED } from './logic';

/** `same`: a read after a lost answer still shows the realms from before. `stopped`: the person ended its tracking.
 *  `elsewhere`: another page sent an unfinished change. `kept`: core still tracks an earlier send, and this page could not free it. */
export type MoveState = 'waiting' | 'sending' | 'done' | 'changed' | 'unread' | 'unknown' | 'same' | 'stopped' | 'elsewhere' | 'kept' | 'failed' | 'last';
/** `sent`, `hold`: the lost send still tracked, with core's token for it. `where`: tells apart two computers of one name. */
export interface MoveItem { id: string; name: string; where?: string; state: MoveState; error?: unknown; sent?: string[] | undefined; hold?: string | undefined; plan?: MovePlan }
export interface MovePlan { from?: string | undefined; to?: string | undefined }

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** The realms after the move. */
export function movedSet(has: readonly string[], { from, to }: MovePlan): string[] {
  const out = has.filter((r) => r !== from);
  if (to !== undefined && !out.includes(to)) out.push(to);
  return out;
}
const landed = (has: readonly string[], { from, to }: MovePlan) => (from === undefined || !has.includes(from)) && (to === undefined || has.includes(to));

/** A computer's server and project, in one line. */
export const placeOf = (c: PickRow): string => [c.server, c.project].filter(Boolean).join(', ');
/** The computers whose name stands more than once among these. */
export const twinsOf = (rows: readonly { id: string; name: string }[]): ReadonlySet<string> => new Set(rows.filter((r) => rows.some((x) => x.id !== r.id && x.name === r.name)).map((r) => r.id));

export const itemsOf = (rows: readonly PickRow[]): MoveItem[] => {
  const twins = twinsOf(rows);
  return rows.map((r) => ({ id: r.id, name: r.name, ...(twins.has(r.id) ? { where: placeOf(r) } : {}), state: 'waiting' }));
};
export const allDone = (items: readonly MoveItem[]) => items.every((i) => i.state === 'done');
export const anyUnknown = (items: readonly MoveItem[]) => items.some((i) => i.state === 'unknown');
/** The realm holds more computers than the ones shown that are still to go: one came in meanwhile. */
export const cameIn = (now: number, shown: number, items: readonly MoveItem[] | null) => now > (items ? items.filter((i) => i.state !== 'done').length : shown);
/** A lost send of these is still tracked and this page can let go of it. */
export const anyTracked = (items: readonly MoveItem[]) => items.some((i) => i.sent !== undefined && (i.state === 'unknown' || i.state === 'same' || i.state === 'kept'));

const settle = (it: MoveItem, io: Io, how: 'applied' | 'dismiss') => io.settleRealms(it.id, it.sent ?? [], how, it.hold).catch(() => 'kept' as const);
const free: Pick<MoveItem, 'sent' | 'hold'> = { sent: undefined, hold: undefined };

/** Not freed: another page's is that page's to end; one that is kept stays recorded here with its token, so it can be tried again. */
const heldAs = (r: 'other' | 'kept'): Partial<MoveItem> & { state: MoveState } => (r === 'other' ? { ...free, state: 'elsewhere' } : { state: 'kept' });

/** A lost send, read back once. */
async function look(it: MoveItem, io: Io): Promise<MoveItem> {
  const back = it.sent ? await io.readRealms(it.id).catch(() => null) : null;
  if (!back || !it.sent) return it;
  const exact = same(back, it.sent);
  if (!exact && !(it.plan && landed(back, it.plan))) return { ...it, state: 'same' };
  // There as asked. With other realms than sent beside it, someone changed them since: the lost send is over all the same. It
  // is done only once its tracking has ended: one that is kept would hold the computer's realms on every page.
  const r = await settle(it, io, exact ? 'applied' : 'dismiss');
  return r === 'settled' ? { ...it, ...free, state: 'done' } : { ...it, ...heldAs(r) };
}

/** Sends every item that is not done and not unknown. Answers the items as they are at the end. */
export async function runMove(items: readonly MoveItem[], plan: MovePlan, io: Io, tell: (items: MoveItem[]) => void): Promise<MoveItem[]> {
  const list = items.map((i) => ({ ...i }));
  const put = (at: number, next: Partial<MoveItem>) => { list[at] = { ...list[at]!, error: undefined, ...next }; tell(list.map((i) => ({ ...i }))); };
  for (let at = 0; at < list.length; at++) {
    const it = list[at]!;
    if (it.state === 'done' || it.state === 'unknown') continue;
    if (!io.alive()) break;
    put(at, { state: 'sending' });
    // Nothing new goes out while an earlier send of this computer is still tracked: it is freed first.
    if (it.sent) {
      const r = await settle(it, io, 'dismiss');
      if (r !== 'settled') { put(at, heldAs(r)); continue; }
      put(at, free);
    }
    const has = await io.readRealms(it.id).catch(() => null);
    if (has === null) { put(at, { state: 'unread' }); continue; }
    if (landed(has, plan)) { put(at, { state: 'done' }); continue; }
    const next = movedSet(has, plan);
    if (next.length === 0) { put(at, { state: 'last' }); continue; }
    if (!io.alive()) { put(at, { state: 'waiting' }); break; }
    const r = await io.writeRealms(it.id, next, has).catch(() => ({ outcome: 'unknown' as const }));
    if (r.outcome === 'done') { put(at, { state: 'done' }); continue; }
    if (r.outcome === 'failed') { put(at, r.code === REALM_IDS_CHANGED ? { state: 'changed' } : { state: 'failed', error: r.error }); continue; }
    if ('other' in r && r.other) { put(at, { state: 'elsewhere' }); continue; }
    const hold = 'hold' in r && typeof r.hold === 'string' ? { hold: r.hold } : {};
    put(at, { state: 'unknown', sent: next, plan, ...hold });
    if (r.outcome === 'stale') break;
    // Right after the send only a proof counts: "not there" may just be too early.
    const now = await look(list[at]!, io);
    if (now.state !== 'same') put(at, now);
  }
  await io.refresh().catch(() => undefined);
  return list;
}

/** Reads the unknown ones again; sends nothing. */
export async function checkMove(items: readonly MoveItem[], io: Io): Promise<MoveItem[]> {
  const out: MoveItem[] = [];
  for (const it of items) out.push(it.state === 'unknown' ? await look(it, io) : it);
  await io.refresh().catch(() => undefined);
  return out;
}

/** Ends the tracking of every lost send here. One that is not freed by its own token is another page's (`elsewhere`) or still
 *  tracked by core (`kept`), and can be tried again. */
export async function stopMove(items: readonly MoveItem[], io: Io): Promise<MoveItem[]> {
  const out: MoveItem[] = [];
  for (const it of items) {
    if (!anyTracked([it])) { out.push(it); continue; }
    const r = await settle(it, io, 'dismiss');
    out.push(r === 'settled' ? { ...it, ...free, state: 'stopped' } : { ...it, ...heldAs(r) });
  }
  return out;
}
