/**
 * Deletions that wait: the rule for a DELETE that comes from the computer's
 * mount of a shared folder.
 *
 * After an upload that failed, or whose answer was lost, the computer's rclone
 * sends DELETE for the target itself (backend/webdav `updateSimple`). On the
 * wire that clean-up looks exactly like somebody's `rm`. The difference is in
 * the computer: during a clean-up the file still waits in its upload queue.
 *
 * So a DELETE is answered at once and only noted. For the computer the path is
 * gone (`hides`). Once a second the computer is asked how many files it still
 * has to send, and only a true 0, asked for after the note was made, carries
 * the note out. Any other number, and no answer, keep it. New content for the
 * path crosses the note out. Whatever is still noted at the end is not deleted.
 *
 * Two things show earlier whose DELETE it was. The first one after an upload
 * that failed is taken for the clean-up, and the path stays visible: the
 * computer goes on trying, and there the file still exists. A second one
 * without an upload in between is somebody's `rm`. And a request that puts a
 * file where a folder was deleted, or a folder where a file was, proves that
 * for the computer nothing is there any more (`clear`).
 *
 * Requests that were stuck while this machine slept arrive together when it
 * wakes up. What counts is the order in which they came (`turn`), not the
 * order in which they are done: an upload that came after a DELETE outlives it.
 *
 * Paths are the request's, percent-decoded, one character for each byte,
 * without a slash at either end (`pathKey`).
 */

export interface WaitingDelete {
  path: string;
  folder: boolean;
  /** The DELETE's own headers: it is carried out with the password it came with. */
  headers: string[];
  /** What the file looked like to the computer when it deleted it (its time and size); null for a folder. */
  stamp: string | null;
}

/** `changed`: it is not what the computer deleted. `not empty`: a folder. `unreachable`: try again later. */
export type DeleteOutcome = 'deleted' | 'changed' | 'not empty' | 'unreachable' | { failed: string };

export interface WaitingDeletesOptions {
  /** How many files the computer still has to send; null when it cannot be told. */
  dirty: () => Promise<number | null>;
  /** How many files programs in the computer had open at the last such answer; null when it cannot be told. */
  open?: () => number | null;
  /** Files the computer kept after a crash and has not sent since: how many, and how a person gets them here. */
  kept?: () => { files: number; how: string } | null;
  carryOut: (d: WaitingDelete) => Promise<DeleteOutcome>;
  say?: (level: 'info' | 'warn', message: string) => void;
  now?: () => number;
  everyMs?: number;
}

/** Something new on its way to a path. */
export interface Arrival {
  /** Resolves once no deletion at, above or below the path is being carried out. */
  ready: Promise<void>;
  /** Its place in the order of arrival. */
  turn: number;
  /** What it touches: where it goes to, then where it comes from. */
  paths: readonly string[];
  /**
   * It ended. `arrived`: the path now holds it, and notes made before it began no longer count. `stamp`: what it
   * looks like, wanted when `notedSince` says so.
   */
  end(arrived: boolean, stamp?: string | null): void;
}

interface Note extends WaitingDelete {
  seq: number;
  /** When it was first noted, and when last. */
  at: number;
  last: number;
  /** The path had an upload that failed or only just ended: this may be its clean-up. It never decides about a deletion. */
  unsure: boolean;
  /** Taken for the clean-up of an upload that failed: the computer still has the file, so it goes on seeing it. */
  visible: boolean;
}

/** A deletion that waits longer than this is told. */
export const TELL_AFTER_MS = 3000;
/** One that waits this long is told once more, with the reason. */
export const TELL_AGAIN_MS = 60_000;
/** A folder removed here may stand in an answer of rclone's for this long, when that was under way already. */
const GONE_MS = 100;
/** So soon after the last deletion in a folder `rm -r` asks whether it is empty, on a slow line too. */
const LAST_STEP_MS = 3000;
/** So long at most the computer's mount answers from a listing it was given; with `dir_cache_time: 0` (share.ts) it asks sooner. */
export const MOUNT_LISTING_MS = 1000;
/** After this it has certainly forgotten it. */
const FORGOTTEN_MS = MOUNT_LISTING_MS + 50;
/** An upload that ended well this recently, with no DELETE since, may still have lost its answer on the way. */
const RECENT_UPLOAD_MS = 60_000;
/** No answer to the question for this long counts as none. */
const ANSWER_MS = 10_000;
const NAMES_SHOWN = 20;

export function pathKey(decoded: string): string {
  return decoded.split('/').filter(Boolean).join('/');
}

const isBelow = (path: string, folder: string): boolean => path.startsWith(`${folder}/`);
const related = (a: string, b: string): boolean => a === b || isBelow(a, b) || isBelow(b, a);
const depthOf = (path: string): number => path.split('/').length;

/** The path itself, then every folder above it. */
function* upwards(path: string): Generator<string> {
  for (let p = path; p !== ''; p = p.slice(0, Math.max(0, p.lastIndexOf('/')))) yield p;
}

/** A path as text for a person. */
export function nameForPerson(path: string): string {
  // eslint-disable-next-line no-control-regex
  return Buffer.from(path, 'latin1').toString('utf8').replace(/[\u0000-\u001f\u007f-\u009f]/g, '?');
}

/** The paths that are not below another one of the list, as text for a person. */
function topNames(paths: readonly string[]): string[] {
  const all = new Set(paths);
  const top = [...all].filter((p) => {
    for (const above of upwards(p)) if (above !== p && all.has(above)) return false;
    return true;
  });
  return top.map(nameForPerson);
}

function named(names: readonly string[], shown: number): string {
  const rest = names.length - shown;
  return rest > 0 ? `${names.slice(0, shown).join(', ')} and ${rest} more` : names.join(', ');
}

const haveArrived = (n: number): string => (n === 1 ? '1 file has arrived' : `${n} files have arrived`);

export class WaitingDeletes {
  private readonly notes = new Map<string, Note>();
  private readonly arrivals = new Set<string[]>();
  /** The last upload of each path: whether it ended well, when, and the turn of the last one in place. */
  private readonly uploads = new Map<string, { ok: boolean; at: number; placed: number; cleaned?: boolean }>();
  /** Folders just removed, and when. */
  private readonly gone = new Map<string, number>();
  /** Listings that came back cut short and are being made again: no deletion starts meanwhile. */
  private readonly listings = new Set<Promise<unknown>>();
  /** For each listing that rclone is making now: what was deleted here meanwhile. It may still name that. */
  private readonly making = new Set<Set<string>>();
  /**
   * Folders whose last listing showed a noted file: when it was given, when the first DELETE in the folder came after
   * that, and what else the listing showed that is not noted yet.
   */
  private readonly showing = new Map<string, { at: number; first: number | null; left: Set<string> }>();
  private busy: { path: string; over: Promise<unknown> } | null = null;
  private round: Promise<void> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private seq = 0;
  private ended = false;
  /** How often the deletions that wait now were told. */
  private told = 0;
  private deleted: string[] = [];
  private lastDirty: number | null = null;
  private readonly now: () => number;

  constructor(private readonly opts: WaitingDeletesOptions) {
    this.now = opts.now ?? (() => Date.now());
  }

  /** For the computer this path is gone: it, or a folder above it, is noted or was just removed. */
  hides(path: string): boolean {
    if (this.notes.size === 0 && this.gone.size === 0) return false;
    for (const p of upwards(path)) {
      if (this.notes.get(p)?.visible === false || Date.now() - (this.gone.get(p) ?? 0) < GONE_MS) return true;
    }
    return false;
  }

  anyNoted(): boolean {
    return this.notes.size > 0;
  }

  /**
   * Everything still in a folder's listing is noted, the last of it just now: this is the end of an `rm -r`, which goes
   * on only when the folder looks empty (rclone's `Rmdir` asks for this listing). An `rm` that stopped an upload looks
   * like the clean-up of one that failed, so its file may still be visible. When it was such a clean-up after all, the
   * only file of a folder is missing from the listing for these seconds.
   */
  emptied(folder: string, children: readonly string[]): boolean {
    if (folder === '' || children.length === 0 || !children.every((p) => this.notes.has(p) || this.hides(p))) return false;
    // Not `Math.max(...)`: a folder can have more files than a call takes arguments.
    const latest = children.reduce((t, p) => Math.max(t, this.notes.get(p)?.last ?? 0), 0);
    return this.now() - latest < LAST_STEP_MS;
  }

  /** A listing begins. `deleted` fills with what is deleted here until `end`: its note is gone by then, and hides nothing. */
  listing(): { deleted: ReadonlySet<string>; end(): void } {
    const deleted = new Set<string>();
    this.making.add(deleted);
    return { deleted, end: () => void this.making.delete(deleted) };
  }

  /** The computer gets a listing of `folder` with these paths in it. */
  gives(folder: string, children: readonly string[]): void {
    const t = this.now();
    for (const [f, { at, first }] of this.showing) {
      if (f === folder || (first === null ? t - at >= LAST_STEP_MS : t - first >= FORGOTTEN_MS)) this.showing.delete(f);
    }
    if (folder === '' || !children.some((p) => this.notes.has(p))) return;
    this.showing.set(folder, { at: t, first: null, left: new Set(children.filter((p) => !this.notes.has(p))) });
  }

  /**
   * How long the answer to the DELETE of `path` has to wait. When it is the last one in a folder whose listing showed a
   * noted file, the computer's mount would refuse the `rmdir` that comes next, from that listing and without asking.
   * Once it has forgotten the listing it asks, and `emptied` answers. The mount counts from when it has read the listing,
   * which on a slow line is later than when it was given: at the first DELETE after it at the latest, because `rm` looks
   * a file up before it deletes it.
   */
  lastStepIn(path: string): number {
    const t = this.now();
    const shown = this.showing.get(path.slice(0, Math.max(0, path.lastIndexOf('/'))));
    if (!shown || (shown.first === null && t - shown.at >= LAST_STEP_MS)) return 0;
    shown.first ??= t;
    shown.left.delete(path);
    return shown.left.size > 0 ? 0 : Math.max(0, shown.first + FORGOTTEN_MS - t);
  }

  /** The DELETE of `path` is answered only now: `emptied` counts from here. */
  answeredLate(path: string): void {
    const note = this.notes.get(path);
    if (note) note.last = this.now();
  }

  /** What is noted at exactly this path. */
  noted(path: string): 'file' | 'folder' | null {
    const note = this.notes.get(path);
    return note ? (note.folder ? 'folder' : 'file') : null;
  }

  /** How long until rclone's own listing no longer shows a folder just removed at `path`. */
  goneFor(path: string): number {
    return Math.max(0, (this.gone.get(path) ?? 0) + GONE_MS - Date.now());
  }

  /** No deletion starts until `work` is over. */
  async hush<T>(work: Promise<T>): Promise<T> {
    this.listings.add(work);
    try {
      return await work;
    } finally {
      this.listings.delete(work);
    }
  }

  /** The path is noted, and by somebody's `rm`: no upload of it failed or ended just before. */
  isWish(path: string): boolean {
    return this.notes.get(path)?.unsure === false;
  }

  /** The path was deleted after `turn`. */
  notedSince(path: string, turn: number): boolean {
    return (this.notes.get(path)?.seq ?? 0) > turn;
  }

  /** The place of a request in the order of arrival. A DELETE takes it before anything else is asked. */
  turn(): number {
    return ++this.seq;
  }

  /** Note a DELETE that came at `turn`. False once `end` was called: nothing is noted any more. */
  hold(d: WaitingDelete, turn: number): boolean {
    if (this.ended) return false;
    const u = this.uploads.get(d.path);
    // An upload that came after this DELETE is in place already: the DELETE was for what stood there before.
    if (u && u.placed > turn) return true;
    const visible = u?.ok === false && !u.cleaned && !d.folder;
    const unsure = visible || (u?.ok === true && !u.cleaned && this.now() - u.at < RECENT_UPLOAD_MS);
    if (u) u.cleaned = true;
    const before = this.notes.get(d.path);
    // A new note each time: an answer asked for before this moment does not count for it. But what the first DELETE
    // found stays: the computer has not seen the file since, so a change made here in between is not what it deletes.
    const { folder, stamp } = before ?? d;
    this.notes.set(d.path, { ...d, folder, stamp, seq: Math.max(turn, before?.seq ?? 0), at: before?.at ?? this.now(), last: this.now(), unsure, visible });
    this.plan();
    return true;
  }

  /** Something new is on its way to `path` (a MOVE names its source too). Nothing it touches is deleted until `end`. */
  begin(...paths: string[]): Arrival {
    const turn = this.turn();
    this.arrivals.add(paths);
    const busy = this.busy;
    const ready = busy && paths.some((p) => related(p, busy.path)) ? busy.over.then(() => undefined) : Promise.resolve();
    let over = false;
    return {
      ready,
      turn,
      paths,
      end: (arrived, stamp) => {
        if (over) return;
        over = true;
        this.arrivals.delete(paths);
        if (!arrived) return;
        // Only a MOVE brings what is below as well. An MKCOL comes before every upload, for a folder that is there already.
        if (paths.length > 1) for (const deleted of this.making) for (const p of deleted) if (isBelow(p, paths[0]!)) deleted.delete(p);
        for (const p of upwards(paths[0]!)) {
          this.gone.delete(p);
          for (const deleted of this.making) deleted.delete(p);
          const note = this.notes.get(p);
          if (!note) continue;
          if (note.seq < turn) this.notes.delete(p);
          // Deleted while this was still arriving: the note stays, for exactly what has now arrived.
          else if (p === paths[0] && stamp !== undefined) note.stamp = stamp;
        }
        this.finishBatch();
      },
    };
  }

  /** `from` is now `to`, with everything below it. What was noted below `from` is noted below `to`. */
  moved(from: string, to: string): void {
    for (const [p, note] of [...this.notes]) {
      if (p === from || p === to || isBelow(p, to)) this.notes.delete(p);
      else if (isBelow(p, from)) {
        this.notes.delete(p);
        const path = to + p.slice(from.length);
        this.notes.set(path, { ...note, path });
      }
    }
    this.uploads.delete(from);
    this.finishBatch();
  }

  /** An upload of `path` begins or has failed, or, with its `turn`, is in place. After a `renamed` file no clean-up comes. */
  uploaded(path: string, turn?: number, renamed = false): void {
    const t = this.now();
    // The oldest come first. The computer tries a failed one again within 5 minutes; an hour later it is forgotten.
    for (const [p, u] of this.uploads) {
      if (t - u.at < RECENT_UPLOAD_MS) break;
      if (u.ok || t - u.at >= 3_600_000) this.uploads.delete(p);
    }
    const placed = Math.max(turn ?? 0, this.uploads.get(path)?.placed ?? 0);
    this.uploads.delete(path);
    this.uploads.set(path, { ok: turn !== undefined, at: t, placed, cleaned: renamed });
  }

  /** An upload of `path` that came after `turn` is in place already. */
  overtaken(path: string, turn: number): boolean {
    return (this.uploads.get(path)?.placed ?? 0) > turn;
  }

  /**
   * `arrival` puts a file where a folder is noted, or a folder where a file is: carry out what was noted there, and
   * below, before it came. False when something stays.
   */
  async clear(path: string, arrival: Arrival): Promise<boolean> {
    const asked = [...this.notes.values()].filter((n) => n.seq < arrival.turn && (n.path === path || isBelow(n.path, path)));
    if (!asked.some((n) => n.path === path)) return true;
    let whole = false;
    await this.inTurn(async () => {
      whole = await this.carryOut(asked, arrival.paths);
    });
    return whole;
  }

  /** What waits, for a line at the stop; null when nothing does, or nothing holds it up. */
  stopText(): string | null {
    const wishes = topNames([...this.notes.values()].filter((n) => !n.unsure).map((n) => n.path)).length;
    if (wishes === 0 || !this.lastDirty) return null;
    const files = this.lastDirty === 1 ? '1 file is' : `${this.lastDirty} files are`;
    return `Stopping. ${files} still arriving, then ${wishes} ${wishes === 1 ? 'is' : 'are'} deleted.`;
  }

  /** The computer has confirmed that it holds nothing more: as good as a 0 for everything noted. */
  async finish(): Promise<void> {
    await this.inTurn(async () => void (await this.carryOut([...this.notes.values()])));
  }

  /** No deletion starts any more; one that has begun is finished. What is left is told, and stays. */
  async end(): Promise<void> {
    if (this.ended) return;
    this.ended = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    await this.busy?.over;
    const left = [...this.notes.values()];
    const pick = (unsure: boolean): string[] => topNames(left.filter((n) => n.unsure === unsure).map((n) => n.path));
    const wishes = pick(false);
    const unsure = pick(true);
    this.notes.clear();
    if (wishes.length) this.say('warn', `Not deleted, because the share stopped first: ${named(wishes, NAMES_SHOWN)}`);
    if (unsure.length) this.say('warn', `The computer's last change may be missing here: ${named(unsure, NAMES_SHOWN)}`);
  }

  private say(level: 'info' | 'warn', message: string): void {
    this.opts.say?.(level, message);
  }

  private plan(): void {
    if (this.timer || this.ended || this.notes.size === 0) return;
    this.timer = setTimeout(() => {
      void this.look().finally(() => {
        this.timer = null;
        this.plan();
      });
    }, this.opts.everyMs ?? 1000);
    this.timer.unref?.();
  }

  private inTurn(work: () => Promise<void>): Promise<void> {
    this.round = this.round.then(work, work);
    return this.round;
  }

  private async ask(): Promise<number | null> {
    let late: ReturnType<typeof setTimeout> | undefined;
    const none = new Promise<null>((r) => {
      late = setTimeout(() => r(null), ANSWER_MS);
      late.unref?.();
    });
    try {
      return await Promise.race([this.opts.dirty(), none]);
    } catch {
      return null;
    } finally {
      clearTimeout(late);
    }
  }

  private async look(): Promise<void> {
    // Only what was noted before the question counts for its answer.
    const asked = [...this.notes.values()];
    if (asked.length === 0 || this.ended) return;
    this.lastDirty = await this.ask();
    if (this.lastDirty === 0) await this.inTurn(async () => void (await this.carryOut(asked)));
    else this.tell();
  }

  /** True when every one of them is done and nothing of it stays. */
  private async carryOut(asked: Note[], mine?: readonly string[]): Promise<boolean> {
    let skipped = 0;
    const changed: string[] = [];
    const notEmpty: string[] = [];
    const failed: string[] = [];
    const stay: string[] = [];
    // The deepest first, so that a folder is empty when its turn comes.
    const order = asked.map((note) => ({ note, depth: depthOf(note.path) })).sort((a, b) => b.depth - a.depth);
    for (const [i, { note }] of order.entries()) {
      if (this.listings.size > 0) await Promise.allSettled([...this.listings]);
      if (this.ended) {
        skipped += order.length - i;
        break;
      }
      const { path } = note;
      // Crossed out, noted again or moved since the question; or something new is on its way there.
      if (this.notes.get(path) !== note) continue;
      if ([...this.arrivals].some((a) => a !== mine && a.some((p) => related(p, path)))) {
        skipped++;
        continue;
      }
      const over = this.opts.carryOut(note).catch((err: unknown): DeleteOutcome => ({ failed: (err as Error).message }));
      this.busy = { path, over };
      const outcome = await over;
      this.busy = null;
      if (outcome === 'unreachable') {
        skipped += order.length - i;
        break;
      }
      if (this.notes.get(path) === note) this.notes.delete(path);
      this.uploads.delete(path);
      if (outcome === 'deleted') {
        this.deleted.push(path);
        for (const deleted of this.making) deleted.add(path);
        if (note.folder) this.removed(path);
        continue;
      }
      // A folder that stays because something in it stays is not named as well.
      if (!stay.some((p) => isBelow(p, path))) {
        if (outcome === 'changed') changed.push(path);
        else if (outcome === 'not empty') notEmpty.push(path);
        else failed.push(`${topNames([path])[0]} (${outcome.failed})`);
      }
      stay.push(path);
    }
    if (changed.length) this.say('warn', `Not deleted, because it changed on this machine: ${named(topNames(changed), NAMES_SHOWN)}`);
    if (notEmpty.length) this.say('warn', `Not deleted, because there is still something in it on this machine: ${named(topNames(notEmpty), NAMES_SHOWN)}`);
    if (failed.length) this.say('warn', `Could not delete: ${named(failed, NAMES_SHOWN)}`);
    this.finishBatch();
    return skipped === 0 && stay.length === 0;
  }

  private removed(folder: string): void {
    const t = Date.now();
    for (const [p, at] of this.gone) {
      if (t - at < GONE_MS) break;
      this.gone.delete(p);
    }
    this.gone.delete(folder);
    this.gone.set(folder, t);
  }

  /** When a deletion has waited for a while, and once more after a minute: a file that stays open there holds up all of them. */
  private tell(): void {
    if (this.told === 2 || this.ended) return;
    const wishes = [...this.notes.values()].filter((n) => !n.unsure);
    const longest = this.now() - wishes.reduce((t, n) => Math.min(t, n.at), Infinity);
    if (wishes.length === 0 || longest < (this.told ? TELL_AGAIN_MS : TELL_AFTER_MS)) return;
    this.told++;
    if (this.told === 2) {
      const n = topNames(wishes.map((w) => w.path)).length;
      const kept = this.opts.kept?.();
      if (kept) {
        const files = kept.files === 1 ? '1 file that was' : `${kept.files} files that were`;
        this.say('warn', `${n === 1 ? '1 deletion waits' : `${n} deletions wait`}: the computer still holds ${files} on the way here when it crashed or restarted. ${kept.how}`);
        return;
      }
      const open = this.opts.open?.();
      const why = open ? ` A program there still has ${open === 1 ? '1 file' : `${open} files`} open, a log or a database, say.` : '';
      this.say('info', `${n === 1 ? '1 deletion waits' : `${n} deletions wait`} until the computer has sent all its files here.${why}`);
      return;
    }
    const until = this.lastDirty ? haveArrived(this.lastDirty) : 'the computer confirms that everything has arrived';
    this.say('info', `Deleting ${named(topNames(wishes.map((n) => n.path)), 1)} once ${until}.`);
  }

  private finishBatch(): void {
    if (this.notes.size > 0) return;
    if (this.told && this.deleted.length) this.say('info', `Deleted: ${named(topNames(this.deleted), 1)}.`);
    this.told = 0;
    this.deleted = [];
  }
}
