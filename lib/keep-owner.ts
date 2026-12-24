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
import {
  chmodSync, closeSync, constants as fsc, fchmodSync, fchownSync, fstatSync, lstatSync, mkdirSync, openSync, readdirSync, renameSync, rmdirSync,
  statSync, unlinkSync, writeFileSync, type Stats,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

/** The user and group a file is handed to. */
interface FileOwner {
  uid: number;
  gid: number;
}

const isRoot = (): boolean => process.platform !== 'win32' && typeof process.geteuid === 'function' && process.geteuid() === 0;

/** The home that `path` lies in, by its spelling: `~/.hoody` can be a link that leads out of it. */
function homeOf(path: string): string | undefined {
  for (const home of [process.env.HOME, homedir()]) {
    if (!home || !isAbsolute(home)) continue;
    const rest = relative(resolve(home), resolve(path));
    if (rest !== '' && rest !== '..' && !rest.startsWith(`..${sep}`) && !isAbsolute(rest)) return resolve(home);
  }
  return undefined;
}

/** The person whose home it is when root runs in it; undefined for root's own home, one that is not there yet, and everybody else. */
function personOf(path: string): FileOwner | undefined {
  const home = homeOf(path);
  if (home === undefined) return undefined;
  try {
    const st = statSync(home);
    return st.uid === 0 ? undefined : { uid: st.uid, gid: st.gid };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
}

/**
 * Whether the folder is `person`'s, or their group's to write in. One that everybody can write in does not count: in
 * `/tmp` they could not touch the files of others, and through a link there root would hand them over.
 */
const mayWriteIn = (folder: Stats, person: FileOwner): boolean =>
  folder.uid === person.uid || ((folder.mode & 0o030) === 0o030 && folder.gid === person.gid);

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

const idOf = (st: Stats): string => `${st.dev}:${st.ino}`;

/** What stands at the path is no longer the folder that was opened. */
const folderChanged = (dir: string): Error =>
  Object.assign(new Error(`The folder ${dir} was replaced while hoody wrote in it, so nothing was saved there. Try again.`), { code: 'ESTALE' });

/**
 * Run `run` in the folder of `path`. For root in somebody else's home, or outside every home, the folder is opened first
 * and `at(file)` names files in the OPEN folder, whatever the path leads to by then: `/proc/self/fd/<n>/name`, or, where
 * there is none (macOS), a name relative to the folder made the working directory for the length of this call. For
 * everybody else `at(file)` is the path as given. `run` must not wait for anything. `expected` is the `id` of an earlier
 * call: a different folder is an error (ESTALE).
 */
export function inFolderOf<T>(path: string, run: (at: At, folder: OpenFolder | undefined) => T, expected?: string): T {
  const dir = dirname(path);
  if (!isRoot()) return run((file) => file, undefined);
  const inHome = homeOf(path) !== undefined;
  const person = personOf(path);
  if (inHome && person === undefined) return run((file) => file, undefined);
  // `<folder>/` names the folder itself: a temp file for it would be made beside it.
  if (path.endsWith(sep)) throw Object.assign(new Error(`${path} is a folder, not a file.`), { code: 'EISDIR' });

  const fd = openSync(dir, fsc.O_RDONLY | fsc.O_DIRECTORY);
  const byHandle = `/proc/self/fd/${fd}`;
  const runAt = (folder: OpenFolder, prefix: string): T => {
    try {
      return run((file) => prefix + basename(file), folder);
    } catch (err) {
      throw namedByPath(err, prefix, dir);
    }
  };
  try {
    const stat = fstatSync(fd);
    const folder: OpenFolder = { stat, id: idOf(stat), inHome, person };
    if (expected !== undefined && expected !== folder.id) throw folderChanged(dir);
    if (leadsTo(byHandle, folder.id)) return runAt(folder, `${byHandle}/`);
    let back = '/'; // the working directory was deleted, or cannot be entered again: no relative path works from it either
    try { back = process.cwd(); } catch { /* deleted */ }
    process.chdir(dir);
    try {
      if (!leadsTo('.', folder.id)) throw folderChanged(dir);
      return runAt(folder, `.${sep}`);
    } finally {
      try { process.chdir(back); } catch { process.chdir('/'); }
    }
  } finally {
    closeSync(fd);
  }
}

/** The same error with the paths the person knows, instead of the open folder's number or a bare name. */
function namedByPath(err: unknown, prefix: string, dir: string): unknown {
  if (!(err instanceof Error)) return err;
  const e = err as NodeJS.ErrnoException & { dest?: string };
  for (const key of ['path', 'dest'] as const) {
    const was = e[key];
    if (typeof was !== 'string' || !was.startsWith(prefix)) continue;
    const now = join(dir, was.slice(prefix.length));
    e.message = e.message.replaceAll(`'${was}'`, `'${now}'`);
    e[key] = now;
  }
  return e;
}

function leadsTo(folder: string, id: string): boolean {
  try {
    return idOf(statSync(folder)) === id;
  } catch {
    return false;
  }
}

/** The owner a file written at `path` is handed to; undefined = it stays with who writes it. */
function ownerFor(path: string, at: At, folder: OpenFolder | undefined): FileOwner | undefined {
  if (folder === undefined) return undefined;
  if (folder.inHome) return folder.person !== undefined && mayWriteIn(folder.stat, folder.person) ? folder.person : undefined;
  let old;
  try {
    old = lstatSync(at(path));
  } catch {
    return undefined; // a new file
  }
  if (!old.isFile() || old.uid === 0 || (folder.stat.mode & 0o002) !== 0) return undefined;
  return { uid: old.uid, gid: old.gid };
}

/**
 * One line for the person when a new file outside HOME stays root's although the folder is somebody else's: they would
 * otherwise not know why they cannot read it. Ask before the file is moved into place; undefined = nothing to say.
 */
export function newFileStaysRoots(path: string): string | undefined {
  if (!isRoot() || homeOf(path) !== undefined) return undefined;
  try {
    lstatSync(path);
    return undefined; // not new
  } catch {
    /* new */
  }
  try {
    const { uid } = statSync(dirname(path));
    const plain = path.startsWith('-') ? `./${path}` : path;
    const typed = /^[\w@%+=:,./-]+$/.test(plain) ? plain : `'${plain.replace(/'/g, `'\\''`)}'`;
    return uid === 0 ? undefined : `Note: ${path} belongs to root, so user ${uid}, who owns the folder, cannot read it. To give it to them: chown ${uid} ${typed}`;
  } catch {
    return undefined;
  }
}

/** Whether a file of `uid` in the home that `path` lies in is the person's own, seen by root. */
export function isPersonOfHome(path: string, uid: number): boolean {
  if (!isRoot()) return false;
  try {
    return personOf(path)?.uid === uid;
  } catch {
    return false;
  }
}

/** `fchown` for the person; a failure says who is shut out and what to do, with the code EOWNER. */
function giveTo(fd: number, owner: FileOwner, what: 'file' | 'folder'): void {
  if (fstatSync(fd).uid === owner.uid) return; // a mount that gives every file to one user
  try {
    fchownSync(fd, owner.uid, owner.gid);
  } catch (err) {
    const why = (err as NodeJS.ErrnoException).code ?? 'unknown error';
    throw Object.assign(
      new Error(`Root could not hand the new ${what} to user ${owner.uid} (${why}). That user could not read it, so it was not kept. Run hoody as that user.`),
      { code: 'EOWNER' },
    );
  }
}

/** Inside `inFolderOf(path)`: hand the open file `fd`, just made there for `path`, to its owner. Throws when that fails. */
export function handOver(fd: number, path: string, at: At, folder: OpenFolder | undefined): void {
  const owner = ownerFor(path, at, folder);
  if (owner !== undefined) giveTo(fd, owner, 'file');
}

/**
 * Create `tmp` new (an existing entry or a link there is an error), 0600, in the folder of `path`, with the owner the file
 * at `path` is meant to have. Nothing is left behind when that fails. Then `moveIntoPlace(tmp, path, <the answer>)`; for
 * a file that is made in place, `tmp` is `path`.
 */
export function writeNewFileFor(tmp: string, path: string, data: string | Uint8Array): string | undefined {
  return inFolderOf(path, (at, folder) => {
    const file = at(tmp);
    const fd = openSync(file, 'wx', 0o600);
    try {
      try {
        handOver(fd, path, at, folder);
        writeFileSync(fd, data);
      } finally {
        closeSync(fd);
      }
    } catch (err) {
      try { unlinkSync(file); } catch { /* gone */ }
      throw err;
    }
    return folder?.id;
  });
}

/** Rename `tmp` over `path`, in the folder writeNewFileFor made it in. `tmp` is still there when this throws. */
export function moveIntoPlace(tmp: string, path: string, folderId: string | undefined): void {
  inFolderOf(path, (at) => renameSync(at(tmp), at(path)), folderId);
}

/** `chmod 0600` of a file made with writeNewFileFor, never of what a link at its place leads to. */
export function keepPrivate(tmp: string, path: string): void {
  inFolderOf(path, (at, folder) => {
    if (folder === undefined) {
      chmodSync(tmp, 0o600);
      return;
    }
    // O_NONBLOCK: a pipe put in its place would otherwise hold root here for good.
    const fd = openSync(at(tmp), fsc.O_RDONLY | fsc.O_NOFOLLOW | fsc.O_NONBLOCK);
    try {
      fchmodSync(fd, 0o600);
    } finally {
      closeSync(fd);
    }
  });
}

/**
 * Whether the open folder `fd` holds nothing. Read in the folder itself, never by name: another one can stand there by
 * now. Without /proc it is entered through `name` for that, and counts as empty only when that led to the same folder.
 */
function isEmptyFolder(fd: number, name: string): boolean {
  const byHandle = `/proc/self/fd/${fd}`;
  const id = idOf(fstatSync(fd));
  if (leadsTo(byHandle, id)) return readdirSync(byHandle).length === 0;
  process.chdir(name);
  try {
    return leadsTo('.', id) && readdirSync('.').length === 0;
  } finally {
    process.chdir('..');
  }
}

const isFolder = (path: string): boolean => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};

/**
 * `mkdir -p` with mode 0700. Every folder it makes inside the home of the person root runs for belongs to that person.
 * Throws when a folder cannot be handed over, and takes that folder away again: left behind, it would shut them out.
 */
export function makeFolderFor(dir: string): void {
  if (!isRoot()) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    return;
  }
  const missing: string[] = [];
  for (let at = resolve(dir); ; at = dirname(at)) {
    try {
      statSync(at);
      break;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT' || dirname(at) === at) break; // mkdir below says what is wrong
      missing.unshift(at);
    }
  }
  for (const path of missing) {
    const goOn = inFolderOf(path, (at, parent) => {
      const name = at(path);
      try {
        mkdirSync(name, { mode: 0o700 });
      } catch (err) {
        // Another run made it; or a file or a dangling link stands there, and the mkdir below says so.
        if ((err as NodeJS.ErrnoException).code === 'EEXIST') return isFolder(name);
        throw err;
      }
      const person = parent?.person;
      if (parent === undefined || person === undefined || !mayWriteIn(parent.stat, person)) return true;
      try {
        const fd = openSync(name, fsc.O_RDONLY | fsc.O_DIRECTORY | fsc.O_NOFOLLOW);
        try {
          // Only the folder just made: root's, and empty.
          if (fstatSync(fd).uid === 0 && isEmptyFolder(fd, name)) giveTo(fd, person, 'folder');
        } finally {
          closeSync(fd);
        }
      } catch (err) {
        try { if (leadsTo(dirname(name), parent.id)) rmdirSync(name); } catch { /* not empty, or gone */ }
        throw err;
      }
      return true;
    });
    if (!goOn) break;
  }
  // A dangling link, a file in the way, a path that ends in the root: mkdir's own answer.
  mkdirSync(dir, { recursive: true, mode: 0o700 });
}

/**
 * `mkdir -p` with mode 0700 for the records of running mounts and shares. The settings folder (`~/.hoody`) belongs to the
 * person as above; the folders below it stay root's when root makes them. The person's own `mount --prune` would
 * otherwise throw away the record of a mount of root's that still runs, because it cannot read it.
 */
export function makeRecordsFolder(dir: string): void {
  const parts = resolve(dir).split(sep);
  const settings = parts.lastIndexOf('.hoody');
  if (settings > 0) makeFolderFor(parts.slice(0, settings + 1).join(sep));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
}
