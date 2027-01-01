// FolderPick: the one folder chooser of the Hub. Closed: a folder's name and its path. Open: one box that finds in the present folder
// and takes a typed or pasted path; the usual places at the start side; the present folder at the end side, with the way there over it.
//   - A press on a row selects it, its arrow opens it. The one button below says what is chosen: "Choose /home/dev".
//   - A "/" in the box goes there at once: "/home/de" shows home, with "de" looked for. Backspace in an empty box goes one folder up.
//   - A typed path that is in no list has a row of its own, "Use /srv/data". Pressed, it is asked for once: it is chosen when it is there, else
//     it says why not, with "Make it" where a folder can be made, and "Use it anyway" unless it is known to be missing (`allowMissing`: then too).
//   - Up and Down select, Right opens, Left goes up, Enter chooses.
//   - What can't be chosen is grey and says why on hover and beside the button. It can still be opened.
//   - The host reads one folder at a time, only while this is open. `reads` takes the reads of FileChooser or of PathField as they are;
//     without reads a path can only be typed.
//   - mode "file" or "any" lists files too; with "file" a press on a folder opens it. For previews, several files or a search below a folder take FileChooser.
import { type KeyboardEvent, type MouseEvent, type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { BareButton } from '../controls/BareButton';
import { cx } from '../controls/Button';
import { SoftRow } from '../controls/SoftRow';
import { pathJoin, pathUp, type PathReads } from '../forms/pathPick';
import { isComposing } from '../forms/ime';
import { formatBytes } from '../format';
import { Icon } from '../icons';
import { compareNatural } from '../lang';
import { afterFrames, useIsPhone } from '../overlays/shared';
import { fullPathOf, pushRecent, readChooserMemory, rememberChooser, type ChooserEntry, type ChooserFolder, type ChooserPlace, type ChooserReads } from '../pickers/fileChooser';
import { PixelSign, type PixelSignName } from '../PixelSign';
import { useStrings } from '../strings';
import { PathTrack } from './PathBar';
import { PickShell, type PickFieldProps } from './PickShell';
import { softEdges, useWholeRows } from './wholeList';
import strings from './folder.strings.en.json';
import p from './Pick.module.css';
import s from './FolderPick.module.css';

type FolderReads = {
  readonly folder: ChooserFolder;
  readonly want: ChooserReads['want'];
  /** The home folder of the computer asked for; null while the host finds it out (it says something in the end). */
  readonly home?: string | null;
  readonly makeFolder?: FolderPickProps['makeFolder'];
};

export interface FolderPickPlace {
  id: string;
  label: string;
  /** Under the root, ending in "/" ('' is the root). */
  dir: string;
  sign?: PixelSignName;
  /** Instead of the sign: a storage service's own mark, 16 px. */
  mark?: ReactNode;
}

export interface FolderPickProps extends PickFieldProps {
  /** The chosen path under the root: a folder ends in "/", '' is the root itself. With `absolute`: "/home/dev". */
  value: string | undefined;
  onChange: (path: string) => void;
  mode?: 'folder' | 'file' | 'any';
  /** FileChooser's `{ folder, want }`, or PathField's reads. null: nothing can be listed here, a path is typed. */
  reads: FolderReads | PathReads | null;
  /** Value and onChange are full paths of the computer with no "/" at the end. Needs the root "/". */
  absolute?: boolean;
  /** The computer's id as the host's reads know it (null: the host has one place only), and its name for people. */
  computer?: string | null;
  computerName?: string;
  /** What the root is called ("/", "~"). */
  rootLabel?: string;
  /** The home folder and the current project's, under the root. The chooser opens at home while nothing is chosen. Without `home` it is
   *  what the reads say, and without that /home. */
  home?: string;
  project?: { name: string; dir: string };
  places?: readonly FolderPickPlace[];
  /** Why this one can't be chosen (the top of the computer, a file of another kind), or null. */
  refuse?: (path: string) => string | null;
  /** Why nothing can be read now ("atlas is off"). */
  off?: string;
  /** Makes a folder and resolves with why it could not, or null. The host reads the folder again. Without it: the reads' own. */
  makeFolder?: (dir: string, name: string) => Promise<string | null>;
  /** "New folder" as a window of the host's own. */
  onNewFolder?: (dir: string) => void;
  /** A path that isn't there yet can be chosen too (something makes it later). */
  allowMissing?: boolean;
  /** Where a folder may be left out: "No folder" below, while one is chosen. */
  onClear?: () => void;
  /** What the button does with the folder, instead of "Choose" ("New terminal"): for a pick that acts at once. */
  act?: string;
  /** What the closed field calls the folder, instead of its own name ("~"). */
  shown?: string | undefined;
  placeholder?: string | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
}

const MEMORY = 'folderpick';
/** Rows drawn at first, and with every scroll to the end. */
const STEP = 200;
/** After this long without an answer it is said, ms. */
const SLOW = 6000;

/** The row of a typed path that is in no list. */
const TYPED = '\0typed';
/** Why a path could not be opened: not there, not allowed, or the read does not say. */
type Lack = 'missing' | 'refused' | 'unsure';
const lackOf = (error: unknown): Lack => {
  const status = (error as { status?: unknown } | null | undefined)?.status;
  return status === 404 || status === 410 ? 'missing' : status === 403 ? 'refused' : 'unsure';
};

/** A folder under the root "/" as the path writes it ("home/ada/" is "/home/ada"), and back. */
const fullOf = (dir: string) => `/${dir.replace(/\/$/u, '')}`;
const underRoot = (path: string) => (path === '/' ? '' : `${path.slice(1)}/`);

const folderOf = (path: string) => path.slice(0, path.lastIndexOf('/', path.length - 2) + 1);
const nameOf = (path: string) => path.replace(/\/$/u, '').split('/').at(-1) ?? '';
const isFolder = (path: string) => path === '' || path.endsWith('/');

/** A long name is cut in its middle: how it begins and how it ends both tell folders apart. The whole one is the host's title. */
function Cut({ text }: { text: string }) {
  const all = Array.from(text);
  if (all.length < 24) return <bdi>{text}</bdi>;
  return <bdi className={s.cut}><span>{all.slice(0, -10).join('')}</span><span>{all.slice(-10).join('')}</span></bdi>;
}

/** Both kinds of reads as one. PathField's have no "read again": the folder is let go here, and the panel asks for it once more after
 *  that was drawn. Both in one press would end where they began, and the host would read nothing. */
function useReads(reads: FolderPickProps['reads']): (FolderReads & { again: () => void }) | null {
  const old = reads && !('folder' in reads) ? reads : null;
  const oldWant = old?.want;
  const wantOld = useMemo(() => (oldWant ? (at: ChooserPlace | null) => oldWant(at?.dir ?? null) : null), [oldWant]);
  if (!reads) return null;
  if ('folder' in reads) return { ...reads, again: () => reads.folder.retry?.() };
  return {
    folder: { place: reads.dir == null ? null : { computer: null, dir: reads.dir }, entries: reads.entries, ...(reads.failed ? { failed: true } : {}), ...(reads.outside ? { outside: true } : {}) },
    want: wantOld!,
    again: () => { reads.want(null); },
  };
}

export function FolderPick(props: FolderPickProps) {
  const { value: given, onChange, mode = 'folder', absolute, rootLabel = '/', placeholder, onOpenChange, computerName } = props;
  const t = useStrings(strings);
  const [open, setOpen] = useState(false);
  const show = (next: boolean) => { setOpen(next); onOpenChange?.(next); };
  // Inside, a path is always under the root and a folder ends in "/". A full path that may be either is what `mode` says.
  const value = given === undefined || (absolute && given === '') ? undefined
    : !absolute ? given : given === '/' ? '' : `${given.replace(/^\/+|\/+$/gu, '')}${mode === 'file' ? '' : '/'}`;
  const give = (path: string) => onChange(absolute ? `/${path.replace(/\/$/u, '')}` : path);
  const full = value === undefined ? '' : fullPathOf(rootLabel, value).replace(/(.)\/$/u, '$1');
  const name = value ? nameOf(value) : value === '' ? (rootLabel === '/' ? computerName ?? t('whole') : rootLabel) : '';
  return (
    <PickShell
      label={props.label} size={props.size} isDisabled={props.isDisabled} isInvalid={props.isInvalid} aria-describedby={props['aria-describedby']} className={props.className} fieldRef={props.fieldRef}
      isOpen={open} onOpenChange={show} width="wide"
      field={value === undefined ? <span className={p.placeholder}>{placeholder ?? t(mode === 'file' ? 'pickFile' : 'pick')}</span> : (
        <>
          <span className={p.lead} aria-hidden="true"><PixelSign name={isFolder(value) ? 'folder' : 'list'} size={16} /></span>
          <span className={p.fieldName} title={props.size === 'toolbar' ? full : undefined}><bdi>{props.shown ?? name}</bdi></span>{' '}
          {props.size !== 'toolbar' && full !== name ? <span className={s.fieldPath} dir="ltr" title={full}>{full}</span> : null}
        </>
      )}
    >
      {(close) => <Panel {...props} value={value} mode={mode} rootLabel={rootLabel} onChoose={(path) => { give(path); close(); }} close={close} />}
    </PickShell>
  );
}

/** What stands chosen in a FolderBrowse: its path (null: nothing), why it can't be taken, and whether it can. `choose` takes it. */
export interface FolderBrowseState { readonly path: string | null; readonly why: string | null; readonly ready: boolean; readonly choose: () => void }

export interface FolderBrowseProps extends Omit<FolderPickProps, 'value' | 'onChange' | 'absolute' | 'onClear' | 'onNewFolder' | 'placeholder' | 'onOpenChange' | keyof Omit<PickFieldProps, 'label'>> {
  label: string;
  /** The folder it opens in, with nothing chosen in it. */
  start: string;
  /** Called with the path under the root when it is taken: by the window's button (`choose`), by Enter, or after a typed path was asked for. */
  onChoose: (path: string) => void;
  /** The window's own button lives from this: the panel draws none. */
  onState: (now: FolderBrowseState) => void;
}

/** The chooser's inside for a window that asks for a folder ("Copy to"): the same box, places, way and list, under the window's title and over its buttons. */
export function FolderBrowse({ mode = 'folder', rootLabel = '/', ...props }: FolderBrowseProps) {
  return <div className={cx(p.pick, s.inWindow)}><Panel {...props} value={undefined} mode={mode} rootLabel={rootLabel} close={() => undefined} /></div>;
}

type PanelProps = Omit<FolderPickProps, 'value' | 'onChange'> & { value: string | undefined; mode: 'folder' | 'file' | 'any'; rootLabel: string; start?: string; onState?: FolderBrowseProps['onState']; onChoose: (path: string) => void; close: () => void };

function Panel({ label, value, start, onState, mode, reads: given, computer = null, computerName, rootLabel, home: givenHome, project, places, refuse, off, makeFolder: givenMake, onNewFolder, allowMissing = false, onClear, act, onChoose, close }: PanelProps) {
  const t = useStrings(strings);
  const base = useId();
  const phone = useIsPhone();
  const reads = useReads(given);
  const old = !!given && !('folder' in given);
  const makeFolder = givenMake ?? reads?.makeFolder;
  const own = givenHome ?? reads?.home ?? undefined;
  // A computer whose own home folder nobody knows starts where all of them are.
  const home = own ?? (rootLabel === '/' && computer !== null ? 'home/' : undefined);
  const [dir, setDir] = useState(() => (value ? folderOf(value) : value ?? start ?? home ?? ''));
  /** Until somebody goes anywhere it stands at home: 'start', or 'up' when that one can't be opened and the one above it is tried. */
  const [auto, setAuto] = useState<'start' | 'up' | null>(value === undefined && start === undefined ? 'start' : null);
  const asking = auto === 'start' && givenHome === undefined && reads?.home === null && !off;
  useEffect(() => { if (auto === 'start' && own !== undefined) setDir(own); }, [auto, own]);
  /** The selected row. null: the present folder itself. */
  const [sel, setSel] = useState<string | null>(() => value || null);
  const [query, setQuery] = useState('');
  const [drawn, setDrawn] = useState(STEP);
  const [slow, setSlow] = useState(false);
  /** Asked again: the wait begins anew. */
  const [round, setRound] = useState(0);
  const [naming, setNaming] = useState<{ name: string; busy?: boolean; why?: string } | null>(null);
  /** What is looked for was typed as a path: it can be chosen without being in a list. */
  const [byPath, setByPath] = useState(false);
  /** The typed path that is being asked for, or what came of it: `lack`, or words of the host's own. */
  const [check, setCheck] = useState<{ path: string; lack?: Lack; words?: string; busy?: boolean } | null>(null);
  const asked = check && !check.lack && !check.words ? `${check.path.replace(/\/$/u, '')}/` : null;
  /** The folder whose list hangs from an arrow of the path. */
  const [peek, setPeek] = useState<string | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  // Kept as this opened: a choice never moves the places under the pointer.
  const [recent] = useState(() => readChooserMemory(MEMORY).places.filter((x) => (x.computer?.id ?? null) === computer).map((x) => x.path));

  const at = useMemo<ChooserPlace>(() => ({ computer: old ? null : computer, dir: asked ?? peek ?? dir }), [old, computer, asked, peek, dir]);
  const want = reads?.want;
  const reading = !off && !!want;
  const letGo = old ? round : 0;
  useEffect(() => {
    if (!reading) return undefined;
    want(at);
    return undefined;
  }, [want, at, reading, letGo]);
  // Closed, or another host: nothing is asked for any more.
  useEffect(() => (want ? () => want(null) : undefined), [want]);

  const read = reads?.folder;
  const came = !asking && !!read?.place && read.place.dir === at.dir && read.place.computer === at.computer;
  const shut = off ?? read?.blocked ?? (read?.outside ? t('outside') : undefined);
  const fresh = { dir, computer, folder: read, here: came && peek === null, wall: shut, failed: peek === null && !asking && !came && !shut && read?.failed === true };
  // While an arrow of the path reads another folder, and until this one has answered again, the list stays as it was.
  const held = useRef(fresh);
  const holds = asked === null && held.current.here && held.current.dir === dir && held.current.computer === computer && !off && (peek !== null || (!came && !shut && !fresh.failed));
  if (!holds && asked === null) held.current = fresh;
  const { folder, here, wall, failed } = holds ? held.current : fresh;
  // For a moment after a step the host still speaks of the folder before: only a failure that stays leads up.
  const lost = auto !== null && failed && dir !== '';
  useEffect(() => {
    if (!lost) return undefined;
    const timer = setTimeout(() => { setAuto('up'); setDir(pathUp(dir)); }, 80);
    return () => clearTimeout(timer);
  }, [lost, dir]);
  // The answer about a typed path. As above, only a failure that stays counts.
  const answer = asked === null ? null : wall ? 'wall' : here ? 'here' : failed ? 'failed' : null;
  const error = folder?.error;
  const onAnswer = useRef<() => void>(() => undefined);
  onAnswer.current = () => {
    if (!check) return;
    if (answer === 'here') { setCheck(null); done(mode === 'any' ? asked! : check.path); }
    else setCheck({ path: check.path, ...(answer === 'wall' ? { words: wall! } : { lack: lackOf(error) }) });
  };
  useEffect(() => {
    if (answer === null) return undefined;
    const timer = setTimeout(() => onAnswer.current(), answer === 'failed' ? 80 : 0);
    return () => clearTimeout(timer);
  }, [answer, asked]);
  const waiting = reading && !here && !wall && (!failed || lost);
  useEffect(() => {
    setSlow(false);
    if (!waiting) return undefined;
    const timer = setTimeout(() => setSlow(true), SLOW);
    return () => clearTimeout(timer);
  }, [waiting, at, round]);
  useEffect(() => afterFrames(() => { if (!phone) box.current?.focus({ preventScroll: true }); }), [phone]);

  const all = useMemo(() => (here ? (folder?.entries ?? []).filter((e) => e.dir || mode !== 'folder') : [])
    .slice().sort((a, b) => Number(b.dir) - Number(a.dir) || Number(a.name.startsWith('.')) - Number(b.name.startsWith('.')) || compareNatural(a.name, b.name)), [here, folder, mode]);
  const words = query.trim().toLowerCase();
  const found = useMemo(() => (words ? all.filter((e) => e.name.toLowerCase().includes(words)).sort((a, b) => Number(b.name.toLowerCase().startsWith(words)) - Number(a.name.toLowerCase().startsWith(words))) : all), [all, words]);
  const idOf = (e: ChooserEntry) => pathJoin(dir, e);
  const optionId = (i: number) => `${base}-o${i}`;
  // While something is looked for, the first find is the selected one until another is pressed.
  const picked = found.findIndex((e) => idOf(e) === sel);
  // Where nothing can be listed, or not now, whatever is typed is meant as a path.
  const blind = !reads || !!off || failed;
  const name = query.trim();
  const typed = name && !/^[/~]|\//u.test(name) && (blind || (byPath && here && !all.some((e) => e.name === name))) ? dir + name + (mode === 'folder' ? '/' : '') : null;
  const last = found.length - (typed !== null && !blind ? 0 : 1);
  const index = typed !== null && !blind && (sel === TYPED || (picked < 0 && !found.length)) ? last : picked >= 0 ? picked : words && found.length ? 0 : -1;
  const row = index >= 0 ? found[index] : undefined;
  const onTyped = typed !== null && !row;
  const target = blind && typed !== null ? typed : row ? idOf(row) : onTyped ? typed : words ? null : dir;

  const whyNot = (path: string, e?: ChooserEntry): string | null =>
    e?.off ?? (mode === 'file' && isFolder(path) ? t('onlyFiles') : refuse?.(path) ?? null);
  const why = target === null ? null : whyNot(target, row);
  const ready = target !== null && !why && check === null && (onTyped || here);

  const go = (to: string, rest = '') => {
    setAuto(null);
    setPeek(null);
    setDir(to);
    setSel(null);
    setQuery(rest);
    setDrawn(STEP);
    setNaming(null);
    setByPath(false);
    setCheck(null);
    list.current?.scrollTo({ top: 0 });
    if (!phone) box.current?.focus({ preventScroll: true });
  };
  const opens = (e: ChooserEntry | undefined) => { if (e?.dir && !e.off) go(idOf(e)); };
  const done = (path: string) => {
    const kept = readChooserMemory(MEMORY);
    const place = isFolder(path) ? path : folderOf(path);
    rememberChooser(MEMORY, { ...kept, places: pushRecent(kept.places, { computer: computer === null ? null : { id: computer, name: computerName ?? computer }, path: place }) });
    onChoose(path);
  };
  /** A typed path is asked for once. A file shows only in the list of its folder. */
  const askFor = (path: string) => {
    if (whyNot(path)) return;
    if (!reads || off) done(path);
    else if (mode === 'file') setCheck({ path, lack: here && !old ? 'missing' : failed ? lackOf(error) : 'unsure' });
    else setCheck({ path });
  };
  const choose = () => {
    if (!ready || target === null) return;
    if (onTyped) askFor(target); else done(target);
  };
  // A window draws the button itself: it hears what stands chosen, and presses with what is chosen at that moment.
  const press = useRef(choose);
  press.current = choose;
  useEffect(() => { onState?.({ path: target, why, ready, choose: () => press.current() }); }, [onState, target, why, ready]);

  /** What is typed: up to its last "/" it is a way to go, the rest is looked for there. */
  const onType = (text: string) => {
    setDrawn(STEP);
    setCheck(null);
    const cut = text.lastIndexOf('/');
    if (cut < 0) { setQuery(text); setSel(null); if (!text) setByPath(false); return; }
    let way = text.slice(0, cut + 1).trimStart();
    let from = dir;
    const root = rootLabel.endsWith('/') ? rootLabel : `${rootLabel}/`;
    if (way.startsWith(root)) { way = way.slice(root.length); from = ''; }
    else if (way.startsWith('~/') && own !== undefined) { way = way.slice(2); from = own; }
    // A full path that does not lie under this root stays in the box: nothing is found for it, and nothing is read.
    else if (way.startsWith('/') || way.startsWith('~')) { setQuery(text); setSel(null); return; }
    for (const part of way.split('/')) {
      if (part === '..') from = pathUp(from);
      else if (part && part !== '.') from += `${part}/`;
    }
    go(from, text.slice(cut + 1));
    setByPath(true);
  };

  const move = (to: number) => {
    const next = Math.max(0, Math.min(last, to));
    const e = found[next];
    if (!e && (typed === null || blind)) return;
    if (next >= drawn) setDrawn(next + STEP);
    setSel(e ? idOf(e) : TYPED);
    afterFrames(() => document.getElementById(optionId(next))?.scrollIntoView({ block: 'nearest' }));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // The keys of an input method are its own: neither the list nor the window takes them.
    if (isComposing(e)) { e.stopPropagation(); return; }
    // Escape first empties the box; a second one closes.
    if (e.key === 'Escape' && query) { e.preventDefault(); e.stopPropagation(); setQuery(''); setSel(null); setByPath(false); setCheck(null); return; }
    const el = e.currentTarget;
    const atEnd = el.selectionStart === query.length && el.selectionEnd === query.length;
    const to = { ArrowDown: index + 1, ArrowUp: index - 1, PageDown: index + 8, PageUp: index - 8 }[e.key];
    if (to !== undefined) { e.preventDefault(); move(to); }
    else if (e.key === 'Enter') { e.preventDefault(); if (mode === 'file' && row?.dir) opens(row); else choose(); }
    else if (e.key === 'ArrowRight' && atEnd && row?.dir) { e.preventDefault(); opens(row); }
    else if ((e.key === 'ArrowLeft' || e.key === 'Backspace') && !query && dir) { e.preventDefault(); go(pathUp(dir)); }
  };

  // In the order and with the names of the menu of Files: the home folder, the disk, then what this page adds.
  const usual: readonly FolderPickPlace[] = [
    ...(home !== undefined ? [{ id: 'home', label: t(own === undefined && !asking ? 'homes' : 'home'), dir: home, sign: 'homefolder' as const }] : []),
    { id: 'top', label: rootLabel !== '/' ? rootLabel : computerName ? t('disk', { name: computerName }) : t('whole'), dir: '', sign: rootLabel === '/' ? 'disk' as const : 'homefolder' as const },
    ...(project ? [{ id: 'project', label: project.name, dir: project.dir, sign: 'folder' as const }] : []),
    ...(places ?? []),
  ].filter((x, i, xs) => xs.findIndex((y) => y.dir === x.dir) === i);
  const used = recent.filter((x) => !usual.some((y) => y.dir === x)).slice(0, 3);
  // One place alone says nothing: the folder has the whole room.
  const several = usual.length + used.length > 1;
  const place = (id: string, name: string, to: string, sign: PixelSignName = 'folder', mark?: ReactNode) => (
    <button key={id} type="button" className={s.place} aria-current={dir === to ? 'location' : undefined} title={fullPathOf(rootLabel, to)} onClick={() => go(to)}>
      {mark ?? <PixelSign name={sign} size={16} />}<Cut text={name} />
    </button>
  );

  // The path is drawn from "/" on; a root with another name ("~") says that one.
  const called = useCallback((part: string) => (part === '/' ? rootLabel : part), [rootLabel]);
  const line = (e: ChooserEntry, i: number): ReactNode => {
    const id = idOf(e);
    // Where a file is wanted, a folder is the way to it: never grey, and a press on it opens it.
    const way = mode === 'file' && e.dir && !e.off;
    const no = way ? null : whyNot(id, e);
    const on = i === index;
    const inside = (
      <>
        <span className={p.lead} aria-hidden="true"><PixelSign name={e.dir ? 'folder' : 'list'} size={16} /></span>
        <span className={cx(p.words, s.name)} title={no ? `${e.name}: ${no}` : e.name}><Cut text={e.name} /></span>
        {!e.dir && e.size != null ? <span className={p.figure}>{formatBytes(e.size)}</span> : null}
        {no ? <span className={p.srOnly}>{no}</span> : null}
      </>
    );
    if (phone) return (
      <div key={id} role="listitem" className={s.phoneRow} data-on={on || undefined}>
        <button type="button" className={p.row} aria-pressed={on} data-off={no ? '' : undefined} onClick={() => { if (way) opens(e); else setSel(id); }}>{inside}</button>
        {e.dir && !e.off ? <BareButton className={s.open} aria-label={t('open', { name: e.name })} onClick={() => opens(e)}><Icon name="chevron-right" size="sm" /></BareButton> : null}
      </div>
    );
    const press = (ev: MouseEvent) => { if (way || (ev.target as Element).closest('[data-open]')) opens(e); else setSel(id); };
    return (
      // The keys are the box's (aria-activedescendant); a row takes the pointer alone, and the focus stays in the box.
      <div key={id} id={optionId(i)} role="option" tabIndex={-1} aria-selected={on} className={cx(p.row, s.row)} data-off={no ? '' : undefined} onMouseDown={(ev) => ev.preventDefault()} onClick={press} onDoubleClick={way ? undefined : () => opens(e)} onKeyDown={undefined}>
        {inside}
        {e.dir && !e.off ? <span className={cx(s.open, s.sign)} data-open="" title={t('open', { name: e.name })}><Icon name="chevron-right" size="sm" /></span> : null}
      </div>
    );
  };

  const pathOf = (path: string) => fullPathOf(rootLabel, path).replace(/(.)\/$/u, '$1');
  const host = computerName ?? t('computer');
  const typedRow = (): ReactNode => {
    const no = whyNot(typed!);
    const inside = (
      <>
        <span className={p.lead} aria-hidden="true"><Icon name="arrow-right" size="sm" /></span>
        <span className={cx(p.words, s.name)} title={pathOf(typed!)}><Cut text={t('use', { path: pathOf(typed!) })} /></span>
        <span className={p.figure}>{t('notListed')}</span>
      </>
    );
    if (phone) return <div role="listitem" className={s.phoneRow} data-on={onTyped || undefined}><button type="button" className={p.row} data-off={no ? '' : undefined} onClick={() => { setSel(TYPED); askFor(typed!); }}>{inside}</button></div>;
    // The keys are the box's here too.
    return <div id={optionId(last)} role="option" tabIndex={-1} aria-selected={onTyped} className={cx(p.row, s.row)} data-off={no ? '' : undefined} onMouseDown={(ev) => ev.preventDefault()} onClick={() => { setSel(TYPED); askFor(typed!); }} onKeyDown={undefined}>{inside}</div>;
  };
  const makeTyped = async () => {
    if (!check || !makeFolder || check.busy) return;
    const { path } = check;
    setCheck({ ...check, busy: true });
    const no = await makeFolder(folderOf(path), nameOf(path)).catch(() => t('new.failed'));
    if (no) setCheck({ path, words: no }); else done(path);
  };
  const anyway = (path: string, lack: Lack) => (whyNot(path) === null && (lack !== 'missing' || allowMissing) ? <BareButton className={p.quiet} onClick={() => done(path)}>{t('anyway')}</BareButton> : null);
  /** What came of a typed path. */
  const verdict = check && (check.lack || check.words) ? (
    <>
      <p role="alert">{check.words ?? t(`${mode === 'file' ? 'file' : 'path'}.${check.lack!}`, { path: pathOf(check.path), computer: host })}</p>
      {check.lack && check.lack !== 'refused' && mode === 'folder' && makeFolder && folder?.place?.dir === dir ? <BareButton className={p.quiet} disabled={check.busy} onClick={() => void makeTyped()}>{t('makeIt')}</BareButton> : null}
      {check.lack ? anyway(check.path, check.lack) : null}
    </>
  ) : null;

  const again = reads && !wall ? <BareButton className={p.quiet} onClick={() => { setRound((n) => n + 1); reads.again(); box.current?.focus({ preventScroll: true }); }}>{t('again')}</BareButton> : null;
  const said = verdict ?? (wall ? <p>{wall}</p>
    : !reads ? <p>{t('typeOnly')}</p>
    : failed && !lost && asked === null ? <><p>{t(`failed.${lackOf(error)}`, { computer: host })}</p>{again}{mode === 'folder' && !name ? anyway(dir, lackOf(error)) : null}</>
    : waiting ? <><span className={s.dots} aria-hidden="true"><i /><i /><i /></span><p role="status" className={slow ? undefined : p.srOnly}>{t(slow ? 'slow' : 'reading', { computer: host })}</p>{slow ? again : null}{slow && asked !== null ? anyway(check!.path, 'unsure') : null}</>
    : found.length === 0 && typed === null ? <p>{words ? t(rootLabel !== '/' && /^[/~]/u.test(name) && !rootLabel.startsWith(name.replace(/(.)\/$/u, '$1')) ? 'notUnder' : 'none', { q: name, root: rootLabel }) : t(mode === 'folder' ? 'noFolders' : 'empty')}</p>
    : null);
  // No row stands cut: measured again in another folder, for other words, when a message gives way, and when the name line takes room.
  useWholeRows(list, {
    rows: `${said ? 'off' : 'on'}|${naming ? naming.why ?? 'name' : ''}|${dir}|${words}\n${found.slice(0, drawn).map((e) => e.name).join('\n')}`,
    isRow: '[role=option], [role=listitem]', chosen: '[aria-selected=true], [data-on]', steady: true,
  });
  // The path's arrows ask for a folder by its full path, and get the reads of this chooser. Another folder may be refused: that is the arrow's to say.
  const peeks = useCallback((path: string | null) => setPeek(path === null ? null : underRoot(path)), []);
  const arrows = useMemo(() => ({
    dir: peek === null ? null : fullOf(peek), entries: peek !== null && came ? read!.entries : [], reading: peek !== null && !came && !shut && !read?.failed,
    failed: peek !== null && !came && (shut || read?.failed) ? (lackOf(read?.error) === 'missing' ? 'gone' as const : 'other' as const) : null, want: peeks,
  }), [peek, came, shut, read, peeks]);
  const make = async () => {
    const name = naming?.name.trim();
    if (!makeFolder || !name || naming?.busy) return;
    setNaming({ name, busy: true });
    const no = name.includes('/') || name === '.' || name === '..' ? t('new.bad') : await makeFolder(dir, name).catch(() => t('new.failed'));
    if (no) { setNaming({ name, why: no }); return; }
    setNaming(null);
    setQuery('');
    setSel(`${dir}${name}/`);
  };

  // It stands with the folder it makes one in: beside its path, over the line that asks for the name. On a phone the path needs that room.
  const makeNew = (makeFolder || onNewFolder) && mode !== 'file' && here && !naming && !check ? (
    <BareButton className={s.make} onClick={() => { if (makeFolder) setNaming({ name: '' }); else { close(); afterFrames(() => onNewFolder?.(dir)); } }}>{t('new')}<Icon name="plus" size="sm" /></BareButton>
  ) : null;

  return (
    <div className={p.panel}>
      <div className={p.find}>
        <Icon name="search" size="sm" className={p.lens} />
        <input
          ref={box} className={p.search} value={query} onChange={(e) => onType(e.target.value)} onKeyDown={onKeyDown}
          placeholder={t(reads ? 'search' : 'type')} aria-label={t('searchIn', { label })} dir="ltr" autoComplete="off" autoCapitalize="off" spellCheck={false}
          {...(phone ? {} : { role: 'combobox', 'aria-expanded': true, 'aria-controls': `${base}-list`, 'aria-activedescendant': index >= 0 && (index < drawn || onTyped) ? optionId(index) : undefined })}
        />
        {query ? <BareButton className={p.iconButton} aria-label={t('clear')} onClick={() => { setQuery(''); setSel(null); box.current?.focus(); }}><Icon name="x" size="sm" /></BareButton> : null}
      </div>
      <div className={s.split} data-one={several ? undefined : ''}>
        {several ? <SoftRow as="nav" className={s.places} aria-label={t('places')}>
          {usual.map((x) => place(x.id, x.label, x.dir, x.sign, x.mark))}
          {used.map((x) => place(`used-${x}`, nameOf(x), x))}
        </SoftRow> : null}
        <div className={s.main}>
          <div className={s.top}>
            <nav className={s.way} aria-label={t('way')} dir="ltr">
              <PathTrack path={fullOf(dir)} reads={arrows} onGo={(to) => go(underRoot(to))} full={(path) => pathOf(underRoot(path))} show={called} />
            </nav>
            {phone ? null : makeNew}
          </div>
          {naming ? (
            <form className={s.naming} onSubmit={(e) => { e.preventDefault(); void make(); }}>
              <PixelSign name="folder" size={16} />
              <input
                className={p.search} value={naming.name} aria-label={t('new.name')} placeholder={t('new.name')} aria-invalid={naming.why ? true : undefined} readOnly={naming.busy ?? false}
                // eslint-disable-next-line jsx-a11y/no-autofocus -- it stands here because "New folder" was pressed
                autoFocus onChange={(e) => setNaming({ name: e.target.value })}
                onKeyDown={(e) => { if (isComposing(e)) { e.stopPropagation(); if (e.key === 'Enter') e.preventDefault(); return; } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setNaming(null); box.current?.focus(); } }}
              />
              <BareButton type="submit" className={p.quiet} disabled={!naming.name.trim() || naming.busy}>{t('new.go')}</BareButton>
              <BareButton className={p.iconButton} aria-label={t('new.no')} title={t('new.no')} disabled={naming.busy} onClick={() => { setNaming(null); if (!phone) box.current?.focus(); }}><Icon name="x" size="sm" /></BareButton>
              {naming.why ? <p role="alert">{naming.why}</p> : null}
            </form>
          ) : null}
          {said ? <div className={s.said} aria-busy={waiting || undefined}>{said}</div> : null}
          <div
            ref={list} id={`${base}-list`} role={phone ? 'list' : 'listbox'} aria-label={label} className={cx(s.list, softEdges)} hidden={!!said}
            onScroll={(e) => { const el = e.currentTarget; if (drawn < found.length && el.scrollHeight - el.scrollTop - el.clientHeight < 400) setDrawn((n) => n + STEP); }}
          >
            {said ? null : found.slice(0, drawn).map(line)}
            {!said && typed !== null && !blind ? typedRow() : null}
            {!said && (folder?.hidden ?? 0) > 0 ? <p className={p.end}>{t('hidden', { count: folder!.hidden! })}</p> : null}
          </div>
        </div>
      </div>
      <footer className={cx(p.foot, s.foot)} data-bare={onState ? '' : undefined}>
        {phone ? makeNew : null}
        {onClear && value !== undefined && !naming ? <BareButton className={p.quiet} onClick={() => { onClear(); close(); }}>{t(mode === 'folder' ? 'clearFolder' : 'clearFile')}</BareButton> : null}
        {onState ? null : <><span className={s.why} role="status">{why ?? ''}</span>
        <button type="button" className={cx(p.done, s.choose)} disabled={!ready} title={target === null ? undefined : fullPathOf(rootLabel, target)} onClick={choose}>
          {target === null || (mode === 'file' && isFolder(target)) ? act ?? t('choose') : <>{act ?? t('choose')} <Cut text={fullPathOf(rootLabel, target).replace(/(.)\/$/u, '$1')} /></>}
        </button></>}
      </footer>
    </div>
  );
}
