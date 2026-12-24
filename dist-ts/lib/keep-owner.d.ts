/**
 * Files that root writes for the person whose home it is (`sudo -E hoody …`, a root shell with the person's HOME).
 *
 * Everything under `~/.hoody` is written 0600 in folders of 0700. Made by root they belong to root, and the person's own
 * `hoody` can then no longer read its settings, its saved sign-in or its locks. So a new file or folder gets the owner
 * it is meant for, through its open handle, before it is moved into place.
 *
 * Who that is, for root only (anyone else writes as themselves, and Windows has no owners of this kind):
 *
 * - Inside HOME, when the home belongs to somebody else: the owner of the home, but only in a folder that is theirs or
 *   their group's to write in (`~/.hoody` of a Hoody computer leads to `/hoody`, `root:<their group>` 1770). Any other
 *   folder, such as a link to a system folder or to `/tmp`, gets a file of root's, as before.
 * - Outside HOME: the owner of the file that is replaced, unless it lies in a folder everybody can write in (`/tmp`),
 *   where anybody could have put it. A new file stays root's: it can hold a sign-in, and the owner of the folder a
 *   path was typed for is not known to be the person it is for.
 *
 * The person can swap a folder in their home for a link at any moment. So root opens the folder once, judges what it has
 * opened, and makes, hands over and renames in that same open folder (`inFolderOf`), never by the path a second time.
 */
import { type Stats } from 'node:fs';
/** The user and group a file is handed to. */
interface FileOwner {
    uid: number;
    gid: number;
}
/** Where the file of this path is reached while its folder is open. */
type At = (file: string) => string;
/** The folder root writes in, held open; undefined when the path is used as it is (not root, or root's own home). */
export interface OpenFolder {
    readonly stat: Stats;
    /** Tells this folder from another one that stands at the same path later. */
    readonly id: string;
    /** Whether the path lies in the home root runs in, and whose home that is when it is not root's. */
    readonly inHome: boolean;
    readonly person: FileOwner | undefined;
}
/**
 * Run `run` in the folder of `path`. For root in somebody else's home, or outside every home, the folder is opened first
 * and `at(file)` names files in the OPEN folder, whatever the path leads to by then: `/proc/self/fd/<n>/name`, or, where
 * there is none (macOS), a name relative to the folder made the working directory for the length of this call. For
 * everybody else `at(file)` is the path as given. `run` must not wait for anything. `expected` is the `id` of an earlier
 * call: a different folder is an error (ESTALE).
 */
export declare function inFolderOf<T>(path: string, run: (at: At, folder: OpenFolder | undefined) => T, expected?: string): T;
/**
 * One line for the person when a new file outside HOME stays root's although the folder is somebody else's: they would
 * otherwise not know why they cannot read it. Ask before the file is moved into place; undefined = nothing to say.
 */
export declare function newFileStaysRoots(path: string): string | undefined;
/** Whether a file of `uid` in the home that `path` lies in is the person's own, seen by root. */
export declare function isPersonOfHome(path: string, uid: number): boolean;
/** Inside `inFolderOf(path)`: hand the open file `fd`, just made there for `path`, to its owner. Throws when that fails. */
export declare function handOver(fd: number, path: string, at: At, folder: OpenFolder | undefined): void;
/**
 * Create `tmp` new (an existing entry or a link there is an error), 0600, in the folder of `path`, with the owner the file
 * at `path` is meant to have. Nothing is left behind when that fails. Then `moveIntoPlace(tmp, path, <the answer>)`; for
 * a file that is made in place, `tmp` is `path`.
 */
export declare function writeNewFileFor(tmp: string, path: string, data: string | Uint8Array): string | undefined;
/** Rename `tmp` over `path`, in the folder writeNewFileFor made it in. `tmp` is still there when this throws. */
export declare function moveIntoPlace(tmp: string, path: string, folderId: string | undefined): void;
/** `chmod 0600` of a file made with writeNewFileFor, never of what a link at its place leads to. */
export declare function keepPrivate(tmp: string, path: string): void;
/**
 * `mkdir -p` with mode 0700. Every folder it makes inside the home of the person root runs for belongs to that person.
 * Throws when a folder cannot be handed over, and takes that folder away again: left behind, it would shut them out.
 */
export declare function makeFolderFor(dir: string): void;
/**
 * `mkdir -p` with mode 0700 for the records of running mounts and shares. The settings folder (`~/.hoody`) belongs to the
 * person as above; the folders below it stay root's when root makes them. The person's own `mount --prune` would
 * otherwise throw away the record of a mount of root's that still runs, because it cannot read it.
 */
export declare function makeRecordsFolder(dir: string): void;
export {};
