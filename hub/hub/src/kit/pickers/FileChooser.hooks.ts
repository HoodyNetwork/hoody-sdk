// FileChooser's controller, shared by the web dialog (FileChooser.tsx) and its terminal sibling (FileChooser.term.tsx):
// the computer, the folder open on each one, the box, the selection, the chosen files, the search, the recents and what
// the primary takes. Each platform draws it and keeps only its own focus, keys and preview.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { pathCrumbs, pathUp } from '../forms/pathPick';
import { shortHelp } from '../overlays/Menu.model';
import { useStrings } from '../strings';
import type { FileChooserProps } from './FileChooser';
import {
  chooserRows, expandHome, fullPathOf, pushRecent, readChooserMemory, samePlace, topPlaces, typedPlace, updateChooserMemory, watchChooserMemory,
  type ChooserEntry, type ChooserFindAsk, type ChooserFolder, type ChooserMemory, type ChooserPlace, type ChooserPlaceLink, type ChooserResult, type ChooserSort, type ChooserView, type RecentItem,
} from './fileChooser';
import strings from './FileChooser.strings.en.json';

/** A row of the list: an entry of the open folder, or a match of a search (in `dirIn`). */
export interface ChooserRow {
  key: string;
  e: ChooserEntry;
  dirIn: string;
  /** Why it cannot be opened or chosen, when a reason is worth a line. */
  why: string | null;
  off: boolean;
}

export interface ChooserSideLink extends ChooserPlaceLink {
  title?: string;
  recent?: RecentItem;
  file?: boolean;
}

export type ChooserT = ReturnType<typeof useStrings<typeof strings>>;

/** A path as the one line under a menu entry: when it is too long its start goes, for its end tells two files of one name apart.
 *  `computer`: the name that stands before the path ("atlas: /srv"); it stays, a long one with its start only. */
export function pathLine(full: string, computer = ''): string {
  if (!shortHelp(full).more) return full;
  const head = computer && full.startsWith(`${computer}: `) ? `${computer}: ` : '';
  const name = [...computer];
  const lead = head && name.length > 14 ? `${name.slice(0, 13).join('')}…: ` : head;
  const path = [...full.slice(head.length)];
  for (let n = 1; n < path.length; n++) {
    const line = `${lead}…${path.slice(n).join('')}`;
    if (!shortHelp(line).more) return line;
  }
  return full;
}

const keyOf = (computer: string | null) => computer ?? '';
/** The place a selection belongs to: a selected name is a file of that folder on that computer only. */
const placeKey = (computer: string | null, dir: string) => `${keyOf(computer)}\n${dir}`;

/** Whether the open folder can be taken: a listing of exactly the folder shown came back whole (not reading, not failed,
 *  not out of the root, not blocked), and no search is shown. */
export function folderTakeable(place: ChooserPlace | null, folder: ChooserFolder, typedOutside: boolean, finding: boolean): boolean {
  if (place === null || typedOutside || finding) return false;
  if (!samePlace(folder.place, place)) return false;
  return folder.reading !== true && folder.failed !== true && folder.outside !== true && !folder.blocked;
}

/** What of a choice the host took, to keep in the recents: an explicit `false` refuses it all; a list names the part it
 *  took (only rows of the choice count, in the choice's order); anything else takes it whole. */
export function acceptedChoice(answer: unknown, list: readonly ChooserResult[]): readonly ChooserResult[] {
  if (answer === false) return [];
  if (!Array.isArray(answer)) return list;
  const took = answer as readonly unknown[];
  return list.filter((x) => took.includes(x));
}

export function useFileChooserCore({ mode, reads, computers, current, rootLabel, start: startNow, elsewhere, home, places, accept, limits, recents, onChoose, busy }: FileChooserProps) {
  const t = useStrings(strings);
  const many = computers !== undefined;
  // Where this opening started: a host that follows the folder asked for (PathField) never moves it.
  const [start] = useState(startNow);
  const usable = (id: string | undefined) => (id !== undefined && computers?.some((c) => c.id === id && !c.disabledReason) ? id : null);
  const [picked, setPicked] = useState<string | null>(() => usable(current));
  // The caller's computer is opened once the list names it (the list may arrive after the dialog).
  const auto = useRef(picked !== null);
  useEffect(() => {
    if (auto.current || !many || computers === null) return;
    auto.current = true;
    const id = usable(current);
    if (id !== null) setPicked(id);
  }, [computers, current]); // eslint-disable-line react-hooks/exhaustive-deps -- `usable` reads the same list
  const computer = many ? picked : null;
  const choice = computer === null ? undefined : computers?.find((c) => c.id === computer);

  // The folder open on each computer, and the folders gone through there (Back).
  const [dirs, setDirs] = useState<Readonly<Record<string, string>>>({});
  const [trail, setTrail] = useState<Readonly<Record<string, readonly string[]>>>({});
  const [text, setText] = useState('');
  // The selected file, by name, with the place it was selected in: typing or opening another folder never carries it.
  const [cursorAt, setCursorAt] = useState<{ at: string; key: string } | null>(null);
  const [pendingRecent, setPendingRecent] = useState(false);
  // The recent file last pressed, until the person does something else: the window says when its folder no longer has it.
  const [recentAt, setRecentAt] = useState<{ at: string; name: string } | null>(null);
  const [tray, setTray] = useState<readonly ChooserResult[]>([]);
  const [full, setFull] = useState(false);
  const [memory, setMemory] = useState<ChooserMemory>(() => readChooserMemory(recents));
  // The folders of earlier openings: a choice made in this one never moves the folder shown.
  const [earlier] = useState(memory.places);
  const own = !many || computer === current ? start : undefined;
  // The computers whose folder of an earlier opening is not there any more: they open at `elsewhere`.
  const [lost, setLost] = useState<readonly string[]>([]);
  const last = elsewhere === undefined || computer === null || lost.includes(computer) ? undefined : earlier.find((x) => x.computer?.id === computer)?.path;
  const first = own ?? last ?? (computer === null ? '' : elsewhere ?? '');
  const dir = dirs[keyOf(computer)] ?? first;
  // The latest memory, beside the state. Every write (the view, each accepted choice) builds on the memory of this
  // chooser name at the time of writing (updateChooserMemory), also after the dialog closed (a host's promise settles
  // once it is gone), so it never starts from an older list, this opening's or another's; another opening's write
  // shows here at once.
  const memoryNow = useRef(memory);
  const view = memory.view;
  const [ask, setAsk] = useState<ChooserFindAsk | null>(null);
  const rounds = useRef(0);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => watchChooserMemory(recents, (m) => {
    memoryNow.current = m;
    if (alive.current) setMemory(m);
  }), [recents]);

  // What the box means: a filter of the open folder, or a path whose folder is listed while it is typed.
  const asTyped = expandHome(text, rootLabel, home);
  const typed = typedPlace(asTyped, rootLabel);
  const outside = typed === 'outside';
  const typedDir = typed === 'outside' || 'filter' in typed ? null : (asTyped.startsWith(rootLabel.endsWith('/') ? rootLabel : `${rootLabel}/`) ? typed.dir : dir + typed.dir);
  const filter = typed === 'outside' ? '' : 'filter' in typed ? typed.filter : typed.name;
  const shown = typedDir ?? dir;
  const place = useMemo<ChooserPlace | null>(() => (many && computer === null ? null : { computer, dir: shown }), [many, computer, shown]);
  const cursor = cursorAt !== null && cursorAt.at === placeKey(computer, shown) ? cursorAt.key : null;
  /** Selects `key` in folder `inDir` of computer `on` (the folder shown, by default); null clears the selection. */
  const setCursor = (key: string | null, inDir: string = shown, on: string | null = computer) => {
    setPendingRecent(false);
    setRecentAt(null);
    setCursorAt(key === null ? null : { at: placeKey(on, inDir), key });
  };

  const writeMemory = (change: (m: ChooserMemory) => ChooserMemory) => {
    const out = updateChooserMemory(recents, memoryNow.current, change);
    memoryNow.current = out;
    if (alive.current) setMemory(out);
  };
  const setView = (next: Partial<ChooserView>) => writeMemory((m) => ({ ...m, view: { ...m.view, ...next } }));

  // One folder is asked for at a time; leaving tells the host to stop.
  const want = reads.want;
  useEffect(() => { want(outside ? null : place); }, [want, place, outside]);
  useEffect(() => () => want(null), [want]);
  const wantFind = reads.find?.want;
  useEffect(() => { wantFind?.(ask); }, [wantFind, ask]);
  useEffect(() => () => wantFind?.(null), [wantFind]);

  const folder = reads.folder;
  const here = !outside && samePlace(folder.place, place) ? folder : null;
  // Before the next paint: nobody asked for that folder now, so its error is never shown.
  const lostNow = own === undefined && last !== undefined && last !== elsewhere && computer !== null && dirs[keyOf(computer)] === undefined
    && samePlace(folder.gone ?? null, { computer, dir: last });
  useLayoutEffect(() => { if (lostNow && computer !== null) setLost((l) => [...l, computer]); }, [lostNow, computer]);
  const finding = ask !== null && reads.find !== undefined;
  const found = finding && reads.find!.of !== null && reads.find!.of.round === ask.round && reads.find!.of.query === ask.query ? reads.find! : null;

  const whyOf = (e: ChooserEntry): { why: string | null; off: boolean } => {
    if (e.off) return { why: e.off, off: true };
    if (e.dir) return { why: null, off: false };
    if (mode === 'folder') return { why: null, off: true };
    const no = accept?.(e) ?? null;
    return { why: no, off: no !== null };
  };
  const rows = useMemo<ChooserRow[]>(() => {
    if (finding) return (found?.items ?? []).map((e) => ({ key: e.dir_in + e.name, e, dirIn: e.dir_in, ...whyOf(e) }));
    return here ? chooserRows(here.entries, shown, view, filter).map((e) => ({ key: e.name, e, dirIn: shown, ...whyOf(e) })) : [];
  }, [finding, found, here, shown, view.sort, view.desc, view.hidden, filter, mode, accept]); // eslint-disable-line react-hooks/exhaustive-deps -- whyOf reads mode and accept
  const cursorRow = cursor === null ? undefined : rows.find((r) => r.key === cursor && !r.e.dir);

  const resultOf = (r: { dirIn: string; e: ChooserEntry } | null): ChooserResult => {
    const path = r === null ? shown : r.dirIn + r.e.name;
    return {
      computer: choice ? { id: choice.id, name: choice.name } : null,
      realm: choice?.realm?.name ?? null,
      path,
      fullPath: fullPathOf(rootLabel, path),
      name: r === null ? (pathCrumbs(shown).at(-1)?.[1] || rootLabel) : r.e.name,
      kind: r === null ? 'folder' : 'file',
      size: r === null ? null : r.e.size ?? null,
    };
  };
  const sameResult = (a: ChooserResult, b: ChooserResult) => a.path === b.path && (a.computer?.id ?? null) === (b.computer?.id ?? null);
  const inTray = (r: ChooserRow) => tray.some((x) => sameResult(x, resultOf(r)));
  const untray = (x: ChooserResult) => {
    setTray(tray.filter((y) => !sameResult(x, y)));
    setFull(false);
    // Pressed again under "Recent files" and taken out while its folder loads: it stays out. Another file's press goes on.
    const cut = x.path.lastIndexOf('/') + 1;
    if (recentAt?.name === x.path.slice(cut) && recentAt.at === placeKey(many ? x.computer?.id ?? null : null, x.path.slice(0, cut))) setPendingRecent(false);
  };

  /** Opens a folder on the computer shown: the box empties, the list starts at its top, a search ends. */
  const go = (to: string, select: string | null = null) => {
    const k = keyOf(computer);
    setTrail((tr) => (to === dir ? tr : { ...tr, [k]: [...(tr[k] ?? []), dir].slice(-50) }));
    setDirs((d) => ({ ...d, [k]: to }));
    setText('');
    setCursor(select, to);
    setAsk(null);
    setFailure(null);
  };
  const back = () => {
    const k = keyOf(computer);
    const before = trail[k] ?? [];
    const to = before.at(-1);
    if (to === undefined) return;
    setTrail((tr) => ({ ...tr, [k]: before.slice(0, -1) }));
    setDirs((d) => ({ ...d, [k]: to }));
    setText('');
    setCursor(null);
    setAsk(null);
  };
  const switchTo = (id: string) => {
    if (id === computer) return;
    // The folder typed so far is the place kept for the computer left.
    if (typedDir !== null) setDirs((d) => ({ ...d, [keyOf(computer)]: typedDir }));
    setPicked(id);
    setText('');
    setCursor(null);
    setAsk(null);
    setFailure(null);
  };

  const choose = (list: readonly ChooserResult[]) => {
    if (list.length === 0 || sending || busy) return;
    setFailure(null);
    // Kept only once the host took the choice, and only the part it took: a refusal (the host's `false`, or a rejection)
    // adds nothing. Each is added to the latest memory, so the side column shows it and a later choice keeps it.
    const keep = (took: readonly ChooserResult[]) => {
      if (took.length === 0) return;
      writeMemory((m) => {
        let out = m;
        for (const x of [...took].reverse()) {
          const item: RecentItem = { computer: x.computer, path: x.path };
          const folderOfIt: RecentItem = { computer: x.computer, path: x.kind === 'folder' ? x.path : x.path.slice(0, x.path.lastIndexOf('/') + 1) };
          out = { ...out, places: pushRecent(out.places, folderOfIt), ...(x.kind === 'file' ? { files: pushRecent(out.files, item) } : {}) };
        }
        return out;
      });
    };
    let done: ReturnType<FileChooserProps['onChoose']>;
    try { done = onChoose(list); } catch (err) { setFailure(err); return; }
    if (!done || typeof (done as Promise<unknown>).then !== 'function') {
      keep(acceptedChoice(done, list));
      return;
    }
    setSending(true);
    (done as Promise<unknown>).then(
      (answer) => { keep(acceptedChoice(answer, list)); if (alive.current) setSending(false); },
      (err: unknown) => { if (alive.current) { setSending(false); setFailure(err ?? true); } },
    );
  };

  const act = (key: string) => {
    const r = rows.find((x) => x.key === key);
    if (!r || r.off) { setPendingRecent(false); return; }
    if (r.e.dir) { go(r.dirIn + r.e.name + '/'); return; }
    // A match of a search opens its folder with the file selected: it is chosen there, among its neighbours.
    if (finding) { go(r.dirIn, r.e.name); return; }
    if (mode === 'file' || mode === 'any') {
      if (cursor === key) choose([resultOf(r)]);
      else setCursor(key);
      return;
    }
    if (mode !== 'files') return;
    setCursor(key);
    updateTray(r, 'toggle');
  };

  const updateTray = (r: ChooserRow, action: 'add' | 'toggle') => {
    const picked1 = resultOf(r);
    if (tray.some((x) => sameResult(x, picked1))) {
      if (action === 'toggle') untray(picked1);
      return;
    }
    if (limits?.maxFiles !== undefined && tray.length >= limits.maxFiles) { setFull(true); return; }
    setTray([...tray, picked1]);
  };

  /** Enter in the box: a typed folder becomes the open one; one match (or the name typed in full) is opened or selected. */
  const submitBox = () => {
    if (outside) return;
    // A folder typed whole (the path ends in "/") is the one opened, never its only entry: what Enter does must not
    // depend on whether its list has arrived yet.
    if (typedDir !== null && filter === '') { go(typedDir); return; }
    const exact = rows.find((r) => r.e.name === filter) ?? (rows.length === 1 ? rows[0] : undefined);
    if (exact && !exact.off) {
      if (exact.e.dir) { go(exact.dirIn + exact.e.name + '/'); return; }
      if (typedDir !== null) go(typedDir, exact.key);
      else setCursor(exact.key);
      // A hidden file named in full stays listed (the box keeps its name) while hidden files are off: it stays chosen.
      if (typedDir !== null && exact.e.name.startsWith('.') && !view.hidden) setText(exact.e.name);
      return;
    }
    // A typed path whose last part names nothing listed: that folder is opened, and the list says when it cannot be.
    if (typedDir !== null && rows.length === 0 && here !== null) go(`${typedDir}${filter}/`);
  };

  const typeText = (v: string) => { setText(v); setAsk(null); setFull(false); setPendingRecent(false); setRecentAt(null); };

  const findOff = reads.find && place ? (reads.find.off?.(place) ?? null) : null;
  const startFind = () => {
    if (!reads.find || !place || filter === '' || findOff) return;
    rounds.current += 1;
    setAsk({ computer, dir: shown, query: filter, round: rounds.current });
    setCursor(null);
  };
  const endFind = () => setAsk(null);

  const openRecent = (item: RecentItem, file: boolean) => {
    const id = item.computer?.id ?? null;
    if (many && id !== computer) {
      if (usable(id ?? undefined) === null) { setPendingRecent(false); return; }
      setPicked(id);
    }
    const cut = item.path.lastIndexOf('/') + 1;
    const to = file ? item.path.slice(0, cut) : item.path;
    const name = file ? item.path.slice(cut) : null;
    setDirs((d) => ({ ...d, [keyOf(many ? id : null)]: to }));
    // A hidden file is listed by its name in the box while hidden files are off (as in submitBox).
    setText(name !== null && name.startsWith('.') && !view.hidden ? name : '');
    setCursor(name, to, many ? id : null);
    setPendingRecent(file && mode === 'files');
    if (name !== null) setRecentAt({ at: placeKey(many ? id : null, to), name });
    setAsk(null);
  };
  const side = sideLinks({ t, places: places?.(computer) ?? [], memory, computer, rootLabel, home, many });
  const openSide = (l: ChooserSideLink) => (l.recent ? openRecent(l.recent, l.file === true) : go(l.dir));

  const sortBy = (col: ChooserSort) => setView(view.sort === col ? { desc: !view.desc } : { sort: col, desc: col !== 'name' });

  const working = sending || busy === true;
  const fileReady = cursorRow !== undefined && !cursorRow.off;
  // The open folder is what the primary takes: always in `folder`, and in `any` while no file is selected.
  const takesFolder = mode === 'folder' || (mode === 'any' && !fileReady);
  const canFolder = folderTakeable(place, folder, outside, finding);
  useEffect(() => {
    if (!pendingRecent) return;
    // Keep the request through a failed read so Try again can finish it.
    if (mode === 'files' && cursor !== null && !canFolder) return;
    setPendingRecent(false);
    if (mode === 'files' && fileReady) updateTray(cursorRow, 'add');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Only a new request or its listing can trigger a tray update.
  }, [pendingRecent, mode, cursor, canFolder, cursorRow, fileReady]);

  // Said only of a list that is there and whole.
  const missing = recentAt !== null && canFolder && recentAt.at === placeKey(computer, shown) && !folder.hidden
    && !folder.entries.some((e) => e.name === recentAt.name) ? recentAt.name : null;

  const primaryOff = takesFolder ? !canFolder : mode === 'files' ? tray.length === 0 : !fileReady;
  const onPrimary = () => {
    if (primaryOff) return;
    if (takesFolder) choose([resultOf(null)]);
    else if (mode === 'files') choose(tray);
    else if (cursorRow) choose([resultOf(cursorRow)]);
  };
  const canBack = (trail[keyOf(computer)] ?? []).length > 0;

  return {
    t, many, computer, choice, text, typeText, outside, filter, shown, place, folder, here, finding, found, ask, rows,
    cursor, cursorRow, tray, untray, inTray, full, missing, view, setView, sortBy, failure, working, takesFolder, primaryOff, onPrimary,
    go, back, canBack, switchTo, act, submitBox, findOff, startFind, endFind, side, openSide, setCursor,
    up: () => go(pathUp(shown)),
  };
}

/** The side column's groups: places (the top folder, then the host's), recent places, recent files. On a host with
 *  computers a recent entry of another computer names it. */
function sideLinks({ t, places, memory, computer, rootLabel, home, many }: { t: ChooserT; places: readonly ChooserPlaceLink[]; memory: ChooserMemory; computer: string | null; rootLabel: string; home: string | undefined; many: boolean }): Array<{ id: string; label: string; links: ChooserSideLink[] }> {
  const recent = (list: readonly RecentItem[], file: boolean): ChooserSideLink[] => list.filter((x) => (many ? x.computer !== null : x.computer === null)).map((x, i) => {
    const full = fullPathOf(rootLabel, x.path);
    const short = file ? x.path.slice(x.path.lastIndexOf('/') + 1) : (x.path === '' ? rootLabel : x.path.replace(/\/$/u, '').split('/').pop() ?? x.path);
    const label = x.computer && x.computer.id !== computer ? t('fc.recentOn', { name: short, computer: x.computer.name }) : short;
    return { id: `${file ? 'rf' : 'rp'}${i}`, label, dir: x.path, icon: file ? 'file' : 'history', title: x.computer ? `${x.computer.name}: ${full}` : full, recent: x, file };
  });
  const out = [{ id: 'places', label: t('fc.places'), links: [...topPlaces(rootLabel, home, (k, v) => t(k, v)), ...places] as ChooserSideLink[] }];
  const rp = recent(memory.places, false);
  const rf = recent(memory.files, true);
  if (rp.length) out.push({ id: 'recent-places', label: t('fc.recentPlaces'), links: rp });
  if (rf.length) out.push({ id: 'recent-files', label: t('fc.recentFiles'), links: rf });
  return out;
}
