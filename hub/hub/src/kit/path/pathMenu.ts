// pathMenu: the one menu of a file or folder, the same words in the same order wherever a path stands (a reply, a chat's files, an
// approval, a log line, a row in Files). It only builds the entries; what a place can do is handed in, and an entry whose place or
// address is missing is left out, never shown dead.
//
//   first sight   Open · Open beside the chat · Open on the Board · Open in a new tab | Link to this file only · Copy link · Copy path | More
//   under More    Download · Edit · Open a terminal here · Show in Files · Add to your message (or Ask an agent about it) · Who can open it
//
//   - Open is Files' preview of a file (at its line) and Files at a folder. A path the Files page can't show opens in a new tab only.
//   - The Board holds a folder, a text file in the editor, or a picture, sound or video at its own address. A PDF can't be shown in
//     the Board's frame, and an archive or the like nowhere, so the folder is offered instead, and the entry says so.
//   - Copy link says who can open it today, from the computer's own access setting, and changes nothing. Who can open it leads there.
import { computerHandle, computerSel } from '@core';
import type { MenuAction, MenuGroup, MenuList, PlainAction } from '../overlays/Overlays';
import type { Translate } from '../strings';
import type { HostComputer } from '../agent/linkHost';
import { boardPlace, fileAddress, filesHref, filesShows, isText, nameOf, parentOf, scriptsOff, type BoardPlace } from './links.pure';
import type strings from './path.strings.en.json';

type T = Translate<typeof strings>;

export interface PathThing {
  readonly computer: HostComputer;
  /** Whole, from the top folder: a home folder's `~` is already written out. */
  readonly path: string;
  readonly folder: boolean;
  readonly line?: number | undefined;
  /** What Copy path copies, when it was written another way (`~/app.ts:12`). */
  readonly written?: string | undefined;
}

export interface BoardFiles {
  readonly href: string; readonly label: string; readonly family: 'program'; readonly name: 'files'; readonly n: '1';
  readonly project: string; readonly computer: string;
  readonly open: BoardPlace;
}

/** What the place the path stands in can do. */
export interface PathWays {
  readonly openHub: (href: string) => void;
  readonly openTab: (url: string) => void;
  readonly beside?: ((what: { readonly path: string; readonly folder: boolean; readonly line?: number }) => void) | undefined;
  /** The Board's Add link for a files window of the computer opened on a folder or a text file, or ''. */
  readonly boardAdd?: ((target: BoardFiles) => string) | undefined;
  /** Puts words in the message box of the chat the path stands in. */
  readonly message?: ((text: string) => void) | undefined;
  /** Opens the side chat with those words, where the path stands in no chat. */
  readonly ask?: ((text: string) => void) | undefined;
  readonly who: 'open' | 'rules' | null;
  /** Makes the entry ask before an open link is copied (LinkAsk useLinkAsk). */
  readonly guard?: ((item: PlainAction) => PlainAction) | undefined;
  /** Opens the window of a link to this one file; absent where the computer can't make one. */
  readonly oneFile?: ((path: string) => void) | undefined;
  /** The session is the account's own: a session of shared access never hands on or edits by address. */
  readonly account: boolean;
  /** The session may start programs on the computer, so Files opens a terminal for it. */
  readonly runs: boolean;
}

/** The Board's Add link for the path, and whether it is the file's folder that goes there. */
export function boardWay(x: PathThing, boardAdd: PathWays['boardAdd']): { readonly href: string; readonly folder: boolean } | null {
  if (!boardAdd) return null;
  const { open, instead } = boardPlace(x.path, x.folder);
  const href = boardAdd({ href: '', label: nameOf(open.path), family: 'program', name: 'files', n: '1', project: x.computer.project, computer: x.computer.id, open });
  return href ? { href, folder: instead } : null;
}

export const copyPathItem = (t: T, text: string, why?: string): PlainAction => ({ id: 'copy', label: t('path'), icon: 'copy', copy: text, ...(why ? { description: why } : {}), onAction: () => undefined });

/** The entry that hands out the file's address, with who can open it today. */
export function copyLinkItem(x: PathThing, who: PathWays['who'], t: T): PlainAction {
  const link = fileAddress(x.computer, x.path, x.folder, 'page');
  return link
    ? { id: 'link', label: t('link'), icon: 'link', inPlace: true, copy: link, ...(who === 'open' ? { caution: true } : {}), description: t(who === 'open' ? 'link.open' : who === 'rules' ? 'link.rules' : 'link.unknown', { name: x.computer.name || t('computer.this') }), onAction: () => undefined }
    : { id: 'link', label: t('link'), icon: 'link', inPlace: true, isDisabled: true, disabledReason: t('link.none'), onAction: () => undefined };
}

/** The entry that opens the window of a link to this one file (oneFile.ts). Offered only where such a link can be made. */
export const oneFileItem = (open: () => void, t: T): PlainAction => ({ id: 'one', label: t('one'), icon: 'link', opens: true, description: t('one.is'), onAction: open });

export function tabItem(x: PathThing, openTab: (url: string) => void, t: T): PlainAction | null {
  const url = fileAddress(x.computer, x.path, x.folder, 'page');
  if (!url) return null;
  return { id: 'tab', label: t('tab'), icon: 'external', ...(!x.folder && scriptsOff(x.path) ? { description: t('tab.noScripts') } : {}), onAction: () => openTab(url) };
}

/** A file that a Bot or a chat keeps in its own store: it has a name and its bytes, but no path and so no address, until a copy of it
 *  lies on the computer. */
export interface KeptThing {
  readonly name: string;
  readonly computer: HostComputer | null;
  /** Where its copy lies on the computer; null: there is none yet. */
  readonly path: string | null;
  /** Where the copy would go; '' while that is not known. */
  readonly to: string;
  /** Why the computer can't take or show it now (it is off, its folder is not known). */
  readonly why?: string | undefined;
}
export interface KeptWays extends Pick<PathWays, 'openHub' | 'boardAdd' | 'who' | 'account' | 'runs' | 'oneFile'> {
  readonly beside?: (() => void) | undefined;
  /** Opens the bytes in a tab of their own; absent for a kind that would run there. */
  readonly tab?: (() => void) | undefined;
  readonly openTab: (url: string) => void;
  readonly download: () => void;
  /** Saves the copy, then does this with its path. */
  readonly put: (then: (path: string) => void) => void;
  /** Saves the copy and puts what `text` makes of its path on the clipboard, in the press itself. */
  readonly putAndCopy: (id: 'link' | 'copy', text: (path: string) => string) => void;
  /** Asks before a link to a computer without access rules is copied; absent once the person has said yes for that computer. */
  readonly askLink?: (() => void) | undefined;
  /** The entry that has just copied. */
  readonly copied: 'link' | 'copy' | null;
  /** What only this place can do with it (Delete), after a rule. */
  readonly last?: readonly PlainAction[] | undefined;
}

/** The menu of a kept file: the entries of a path's menu, in its order and words. What needs an address stands under one line that says
 *  a copy is saved first, and where. */
export function keptMenu(x: KeptThing, w: KeptWays, t: T): MenuList {
  const c = x.computer, at = x.path ?? x.to;
  const saved = x.path !== null;
  const thing: PathThing | null = c && at ? { computer: c, path: at, folder: false } : null;
  const open: PlainAction[] = [];
  if (w.beside) open.push({ id: 'beside', label: t('beside'), icon: 'panel-right', onAction: w.beside });
  if (w.tab) open.push({ id: 'tab', label: t('tab'), icon: 'external', onAction: w.tab });
  else if (thing && saved) { const tab = tabItem(thing, w.openTab, t); if (tab) open.push(tab); }

  const place: PlainAction[] = [];
  const can = thing !== null && x.why === undefined && (saved || w.runs);
  if (can) {
    const files = (path: string) => w.openHub(filesHref(computerHandle(thing.computer), parentOf(path), { cid: thing.computer.id, select: nameOf(path) }));
    const board = boardWay(thing, w.boardAdd);
    // The link that shows the least comes first.
    const one = w.account ? w.oneFile : undefined;
    if (one) place.push(oneFileItem(() => (saved ? one(at) : w.put(one)), t));
    const link = w.account ? copyLinkItem(thing, w.who, t) : null;
    if (link) {
      const { copy: _copy, ...bare } = link;
      place.push(link.isDisabled ? link : w.askLink ? { ...bare, opens: true, onAction: w.askLink } : saved ? link : {
        ...bare, stays: true, ...(w.copied === 'link' ? { label: t('copied'), icon: 'check' as const } : {}),
        onAction: () => w.putAndCopy('link', (path) => fileAddress(thing.computer, path, false, 'page')),
      });
    }
    if (filesShows(at)) place.push({ id: 'show', label: t('show'), icon: 'files', onAction: () => (saved ? files(at) : w.put(files)) });
    if (board) {
      const go = (path: string) => { const way = boardWay({ ...thing, path }, w.boardAdd); if (way) w.openHub(way.href); };
      place.push({ id: 'board', label: t(board.folder ? 'board.folder' : 'board'), icon: 'board', description: t(board.folder ? 'board.folder.is' : 'board.is'), onAction: () => (saved ? go(at) : w.put(go)) });
    }
    place.push(saved ? copyPathItem(t, at) : { id: 'copy', label: t(w.copied === 'copy' ? 'copied' : 'path'), icon: w.copied === 'copy' ? 'check' : 'copy', stays: true, onAction: () => w.putAndCopy('copy', (path) => path) });
  } else place.push({ id: 'link', label: t('link'), icon: 'link', isDisabled: true, disabledReason: x.why ?? t('kept.none'), onAction: () => undefined });

  return [
    ...(open.length ? [{ id: 'path-open', items: open }] : []),
    { id: 'path-copy', items: place, ...(can && !saved ? { label: t('kept.first', { name: thing.computer.name || t('computer.this') }) } : {}) },
    { id: 'path-rest', items: [{ id: 'download', label: t('download'), icon: 'download', onAction: w.download }] },
    ...(w.last?.length ? [{ id: 'path-last', items: w.last }] : []),
  ];
}

export function pathMenu(x: PathThing, w: PathWays, t: T, more: { readonly all: boolean; readonly onAll: () => void }): MenuList {
  const { computer: c, path: p, folder } = x;
  const handle = computerHandle(c);
  const at = (where: string, o: Parameters<typeof filesHref>[2] = {}) => filesHref(handle, where, { cid: c.id, ...o });
  const shows = filesShows(p);
  const up = parentOf(p);
  const dir = folder ? p : up;
  const act = (id: string, label: string, icon: MenuAction['icon'], onAction: () => void, o: Partial<PlainAction> = {}): PlainAction => ({ id, label, ...(icon ? { icon } : {}), ...o, onAction });

  const open: PlainAction[] = [];
  if (shows) open.push(act('open', t('open'), folder ? 'files' : 'eye', () => w.openHub(folder ? at(p) : at(up, { select: nameOf(p), open: 'preview', line: x.line }))));
  if (shows && w.beside) open.push(act('beside', t('beside'), 'panel-right', () => w.beside?.({ path: p, folder, ...(x.line !== undefined ? { line: x.line } : {}) })));
  const board = boardWay(x, w.boardAdd);
  if (board) open.push(act('board', t(board.folder ? 'board.folder' : 'board'), 'board', () => w.openHub(board.href), { description: t(board.folder ? 'board.folder.is' : 'board.is') }));
  const tab = w.account || !folder ? tabItem(x, w.openTab, t) : null;
  if (tab) open.push(tab);

  const link = w.account ? copyLinkItem(x, w.who, t) : null;
  const one = w.account && !folder ? w.oneFile : undefined;
  const copy: PlainAction[] = [...(one ? [oneFileItem(() => one(p), t)] : []), ...(link ? [w.guard ? w.guard(link) : link] : []), copyPathItem(t, x.written ?? p)];

  const rest: PlainAction[] = [];
  const save = fileAddress(c, p, folder, folder ? 'zip' : 'download');
  if (save) rest.push(act('download', t(folder ? 'zip' : 'download'), 'download', () => w.openTab(save)));
  const edit = w.account && !folder && isText(p) ? fileAddress(c, p, false, 'edit') : '';
  if (edit) rest.push(act('edit', t('edit'), 'pen', () => w.openTab(edit)));
  if (w.runs && filesShows(dir)) rest.push(act('here', t('terminal'), 'terminal', () => w.openHub(at(dir, { open: 'here' })), { opens: true }));
  if (p !== '/' && filesShows(up)) rest.push(act('show', t('show'), 'files', () => w.openHub(at(up, { select: nameOf(p) }))));
  const words = t('ask.text', { path: x.written ?? p });
  if (w.message) rest.push(act('message', t('message'), 'message', () => w.message?.(words)));
  else if (w.ask) rest.push(act('ask', t('ask'), 'agent', () => w.ask?.(words)));
  if (w.account) rest.push(act('who', t('who'), 'lock', () => w.openHub(`/computers?sel=${encodeURIComponent(computerSel(c))}&tab=permissions`)));

  const group = (id: string, items: PlainAction[]): MenuGroup[] => (items.length ? [{ id, items }] : []);
  return [
    ...group('path-open', open),
    ...group('path-copy', copy),
    ...(more.all ? group('path-rest', rest) : rest.length ? group('path-more', [act('more', t('more'), 'dots', more.onAll, { stays: true, relists: true })]) : []),
  ];
}
