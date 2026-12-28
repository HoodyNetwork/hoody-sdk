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
export type DeleteOutcome = 'deleted' | 'changed' | 'not empty' | 'unreachable' | {
    failed: string;
};
export interface WaitingDeletesOptions {
    /** How many files the computer still has to send; null when it cannot be told. */
    dirty: () => Promise<number | null>;
    /** How many files programs in the computer had open at the last such answer; null when it cannot be told. */
    open?: () => number | null;
    /** Files the computer kept after a crash and has not sent since: how many, and how a person gets them here. */
    kept?: () => {
        files: number;
        how: string;
    } | null;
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
/** A deletion that waits longer than this is told. */
export declare const TELL_AFTER_MS = 3000;
/** One that waits this long is told once more, with the reason. */
export declare const TELL_AGAIN_MS = 60000;
/** So long at most the computer's mount answers from a listing it was given; with `dir_cache_time: 0` (share.ts) it asks sooner. */
export declare const MOUNT_LISTING_MS = 1000;
export declare function pathKey(decoded: string): string;
/** A path as text for a person. */
export declare function nameForPerson(path: string): string;
export declare class WaitingDeletes {
    private readonly opts;
    private readonly notes;
    private readonly arrivals;
    /** The last upload of each path: whether it ended well, when, and the turn of the last one in place. */
    private readonly uploads;
    /** Folders just removed, and when. */
    private readonly gone;
    /** Listings that came back cut short and are being made again: no deletion starts meanwhile. */
    private readonly listings;
    /** For each listing that rclone is making now: what was deleted here meanwhile. It may still name that. */
    private readonly making;
    /**
     * Folders whose last listing showed a noted file: when it was given, when the first DELETE in the folder came after
     * that, and what else the listing showed that is not noted yet.
     */
    private readonly showing;
    private busy;
    private round;
    private timer;
    private seq;
    private ended;
    /** How often the deletions that wait now were told. */
    private told;
    private deleted;
    private lastDirty;
    private readonly now;
    constructor(opts: WaitingDeletesOptions);
    /** For the computer this path is gone: it, or a folder above it, is noted or was just removed. */
    hides(path: string): boolean;
    anyNoted(): boolean;
    /**
     * Everything still in a folder's listing is noted, the last of it just now: this is the end of an `rm -r`, which goes
     * on only when the folder looks empty (rclone's `Rmdir` asks for this listing). An `rm` that stopped an upload looks
     * like the clean-up of one that failed, so its file may still be visible. When it was such a clean-up after all, the
     * only file of a folder is missing from the listing for these seconds.
     */
    emptied(folder: string, children: readonly string[]): boolean;
    /** A listing begins. `deleted` fills with what is deleted here until `end`: its note is gone by then, and hides nothing. */
    listing(): {
        deleted: ReadonlySet<string>;
        end(): void;
    };
    /** The computer gets a listing of `folder` with these paths in it. */
    gives(folder: string, children: readonly string[]): void;
    /**
     * How long the answer to the DELETE of `path` has to wait. When it is the last one in a folder whose listing showed a
     * noted file, the computer's mount would refuse the `rmdir` that comes next, from that listing and without asking.
     * Once it has forgotten the listing it asks, and `emptied` answers. The mount counts from when it has read the listing,
     * which on a slow line is later than when it was given: at the first DELETE after it at the latest, because `rm` looks
     * a file up before it deletes it.
     */
    lastStepIn(path: string): number;
    /** The DELETE of `path` is answered only now: `emptied` counts from here. */
    answeredLate(path: string): void;
    /** What is noted at exactly this path. */
    noted(path: string): 'file' | 'folder' | null;
    /** How long until rclone's own listing no longer shows a folder just removed at `path`. */
    goneFor(path: string): number;
    /** No deletion starts until `work` is over. */
    hush<T>(work: Promise<T>): Promise<T>;
    /** The path is noted, and by somebody's `rm`: no upload of it failed or ended just before. */
    isWish(path: string): boolean;
    /** The path was deleted after `turn`. */
    notedSince(path: string, turn: number): boolean;
    /** The place of a request in the order of arrival. A DELETE takes it before anything else is asked. */
    turn(): number;
    /** Note a DELETE that came at `turn`. False once `end` was called: nothing is noted any more. */
    hold(d: WaitingDelete, turn: number): boolean;
    /** Something new is on its way to `path` (a MOVE names its source too). Nothing it touches is deleted until `end`. */
    begin(...paths: string[]): Arrival;
    /** `from` is now `to`, with everything below it. What was noted below `from` is noted below `to`. */
    moved(from: string, to: string): void;
    /** An upload of `path` begins or has failed, or, with its `turn`, is in place. After a `renamed` file no clean-up comes. */
    uploaded(path: string, turn?: number, renamed?: boolean): void;
    /** An upload of `path` that came after `turn` is in place already. */
    overtaken(path: string, turn: number): boolean;
    /**
     * `arrival` puts a file where a folder is noted, or a folder where a file is: carry out what was noted there, and
     * below, before it came. False when something stays.
     */
    clear(path: string, arrival: Arrival): Promise<boolean>;
    /** What waits, for a line at the stop; null when nothing does, or nothing holds it up. */
    stopText(): string | null;
    /** The computer has confirmed that it holds nothing more: as good as a 0 for everything noted. */
    finish(): Promise<void>;
    /** No deletion starts any more; one that has begun is finished. What is left is told, and stays. */
    end(): Promise<void>;
    private say;
    private plan;
    private inTurn;
    private ask;
    private look;
    /** True when every one of them is done and nothing of it stays. */
    private carryOut;
    private removed;
    /** When a deletion has waited for a while, and once more after a minute: a file that stays open there holds up all of them. */
    private tell;
    private finishBatch;
}
