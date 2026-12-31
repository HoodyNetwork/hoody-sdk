// The notes in the menu's panel, under the page's own row: the menu leaves an empty place there (data-menu-below="notes") and the
// page draws into it, so the note has the page to itself. Without that place (the panel folded, a phone) the page keeps its list.
// One list at a time, by a switch the browser remembers. Recent: the notes of all computers by day, the last changed first, each with
// its computer. Folders: computer (kit ComputerGroup), section (MenuSection, closed but the one with the open note), notes; a level
// with one entry is left out. While words stand in the field, its finds stand here alone (NoteFind). Computers without notes are not named here; those that
// cannot answer stand in one line at the end.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ActionMenu, ComputerLink, SegmentedControl, Skeleton, TextButton, countryFlag, formatAge, formatNumber, formatRelative, openOutside, useSignInAction, useStrings, type RowActionEntry } from '@kit';
import { ComputerGroup, ComputersAway, type AwayComputer } from '@kit/data/ComputerGroup';
import { AreaGroupPlain, AreaGroupRow } from '@kit/layouts/AreaGroup';
import { useStoredPaneFlag } from '@kit/layouts/paneWidth';
import { usePagesOf } from '@kit/pick';
import { fixtureModeActive } from '@core';
import { fixturePageOf } from '../fixtureApiSeam';
import { dayOf, isAway, twinWord, type Day } from '../logic';
import strings from '../strings.en.json';
import { sectionNamed } from '../sections';
import type { Computer, Loaded, Row, Section } from '../types';
import { targetOf } from './GroupNote';
import { MenuSection } from './MenuSection';
import { notesUrl } from './NewNote';
import s from './desk.module.css';

const PLACE = '[data-menu-below="notes"]';

/** An empty place the menu leaves for the page, while it stands: the list's, or another one by its selector. */
export function useMenuPlace(enabled: boolean, at: string = PLACE): HTMLElement | null {
  const [place, setPlace] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!enabled) return setPlace(null);
    // A panel the menu only keeps out of sight (folded, another area) is no place to draw in.
    const look = () => { const el = document.querySelector<HTMLElement>(at); setPlace(el?.closest('[data-kept]') ? null : el); };
    look();
    const seen = new MutationObserver(look);
    seen.observe(document.body, { childList: true, subtree: true, attributeFilter: ['data-kept'] });
    return () => seen.disconnect();
  }, [enabled, at]);
  return place;
}

/** Draws into one of the menu's empty places. */
export const InMenu = ({ place, children }: { place: HTMLElement; children: ReactNode }): ReactNode => createPortal(children, place);

function SignIn({ computer, onDone }: { computer: Computer; onDone: () => void }) {
  const signIn = useSignInAction(`${computer.id}/notes-1`, onDone);
  return signIn ? <TextButton onPress={signIn.press}>{signIn.label}</TextButton> : <OpenNotes computer={computer} />;
}

/** Its own Notes in a new tab: they open there also where the Hub cannot list them. */
function OpenNotes({ computer }: { computer: Computer }) {
  const t = useStrings(strings);
  const url = notesUrl(computer);
  return url ? <TextButton icon="external" aria-label={`${t('action.openNotes')}, ${computer.name}`} onPress={() => openOutside(url)}>{t('action.openNotes')}</TextButton> : null;
}

type Loads = Readonly<Record<string, Loaded | undefined>>;

/** The computers whose notes cannot be read, folded into one line, each with its state and its way: at the end of the menu's list, and
 *  under the page's own table where no menu stands beside it (a phone). */
export function NotesAway({ computers: given, loads, rows, onRetry }: { computers: readonly Computer[]; loads: Loads; rows: readonly Row[]; onRetry: (c: Computer) => void }): ReactNode {
  const t = useStrings(strings);
  const colours = __HUB_FIXTURES__ && fixtureModeActive() ? fixturePageOf()?.colours : undefined;
  const off = given.filter((c) => c.state !== 'running');
  const silent = given.filter((c) => c.state === 'running' && isAway(c, loads[c.id]) && !rows.some((r) => r.computerId === c.id));
  const away = [...off, ...silent].map((c): AwayComputer => {
    const l = loads[c.id];
    const at = { id: c.id, name: c.name, color: c.color ?? colours?.[c.name], target: targetOf(c) };
    if (c.state !== 'running') {
      const word = c.state === 'starting' ? 'starting' : c.state === 'attention' ? 'attention' : 'stopped';
      return { ...at, state: t(`stateShort.${word}`), why: t(word === 'stopped' ? 'state.stoppedHere' : `state.${word}`), action: word === 'starting' ? null : 'start' };
    }
    const state = (l?.state ?? 'cantTell') as 'busy';
    const own = l?.state === 'older' ? 'update'
      : l?.state === 'protected' ? <SignIn computer={c} onDone={() => onRetry(c)} />
        : l?.state === 'noAccess' || l?.state === 'notOwner' ? null : <TextButton onPress={() => onRetry(c)}>{t('action.tryAgain')}</TextButton>;
    // Its own Notes open in a new tab also where the Hub can't list them.
    const url = l?.state === 'older' ? notesUrl(c) : null;
    return { ...at, state: t(`stateShort.${state}`), why: t(`state.${state}`), action: own, also: url ? [{ id: 'open', label: t('action.openNotes'), icon: 'external', onAction: () => openOutside(url) }] : undefined, onReady: () => onRetry(c) };
  });
  return <ComputersAway page="notes" computers={away} off={!silent.length} />;
}

const DAYS: readonly Day[] = ['today', 'yesterday', 'earlier'];

export function NoteList({ place, finder, finding: want, rows, computers: given, loads, sel, all, actions, onOpen, onAll, onNew, onRetry, sections, onNewSection }: {
  /** The field over all notes with what it finds (NoteFind). `finding`: words stand in it, and its finds stand here instead of the list. */
  finder: ReactNode; finding: boolean;
  place: HTMLElement; rows: readonly Row[]; computers: readonly Computer[]; loads: Readonly<Record<string, Loaded | undefined>>;
  sel: string | undefined;
  /** The table of all notes stands on the page. */
  all: boolean;
  /** What can be done with a note: the same menu as in the table. */
  actions: (r: Row) => readonly RowActionEntry[];
  onOpen: (r: Row) => void; onAll: () => void;
  /** A new note on this computer; null where none can be made. */
  onNew: (c: Computer) => ((section?: Section) => void) | null; onRetry: (c: Computer) => void;
  /** A computer's sections by name; undefined where they are not known. */
  sections: (id: string) => readonly Section[] | undefined; onNewSection: (c: Computer) => void;
}): ReactNode {
  const t = useStrings(strings);
  const colours = __HUB_FIXTURES__ && fixtureModeActive() ? fixturePageOf()?.colours : undefined;
  const computers = colours ? given.map((c) => ({ ...c, color: c.color ?? colours[c.name] })) : given;
  const pages = usePagesOf();
  // One order, by name, whatever is open or in use.
  const groups = computers.map((c) => ({ c, mine: rows.filter((r) => r.computerId === c.id) })).filter((g) => g.mine.length)
    .sort((x, y) => x.c.name.localeCompare(y.c.name) || x.c.id.localeCompare(y.c.id));
  // Folders stand first; only the choice of Recent is remembered, so whoever never chose sees their folders.
  const [recent, setRecent] = useStoredPaneFlag('notes.list.recent', 'fold');
  const folders = !recent;
  const byTime = useMemo(() => [...rows].sort((x, y) => (y.at ?? 0) - (x.at ?? 0)), [rows]);
  const only = computers.length === 1;
  const twins = useMemo(() => twinWord(rows), [rows]);
  // With one section in all, its name on every row says nothing.
  const parted = useMemo(() => new Set(rows.map((r) => r.section)).size > 1, [rows]);
  // Not every note is read from a computer with very many: its number says "100+".
  const cut = (id: string) => { const l = loads[id]; return l?.state === 'ok' && (l.recent.partial || !!l.recent.more); };
  const number = (n: number, more: boolean) => formatNumber(n) + (more ? '+' : '');
  // A computer and a folder open for the note opened in them and stay open: going back to the list, or on to another one, folds nothing.
  const openRow = sel === undefined ? undefined : rows.find((r) => r.id === sel);
  const folderOf = (r: Row) => `${r.computerId} ${r.section}`;
  const [held, setHeld] = useState<Readonly<Record<string, string>>>({});
  if (openRow && held[folderOf(openRow)] !== openRow.id) setHeld({ ...held, [openRow.computerId]: openRow.id, [folderOf(openRow)]: openRow.id });
  // The computer's "+" makes a note or a section: its two ways open at the "+" itself.
  const [adds, setAdds] = useState<Computer | null>(null);
  const addAt = useRef<Element | null>(null);
  const addNew = adds && onNew(adds);
  const reads = !groups.length && computers.some((c) => c.state === 'running' && (!loads[c.id] || loads[c.id]?.state === 'loading'));
  // The three dots of a row: one menu for all of them, at the dots pressed.
  const [asks, setAsks] = useState<{ r: Row; at: string } | null>(null);
  const asksAt = useRef<Element | null>(null);
  // The open note is in sight when it was opened elsewhere; a press in this list never moves the list.
  const list = useRef<HTMLElement>(null);
  const pressed = useRef<string | undefined>(undefined);
  const openId = all ? undefined : openRow?.id;
  useEffect(() => {
    if (openId === undefined || pressed.current === openId) return;
    const id = requestAnimationFrame(() => list.current?.querySelector('[data-tree] [aria-current]')?.scrollIntoView?.({ block: 'nearest' }));
    return () => cancelAnimationFrame(id);
  }, [openId]);
  const row = (r: Row, from: 'day' | 'tree') => {
    const name = r.title || t('note.title');
    const at = `${from} ${r.id}`;
    const changed = r.at === null ? t('list.noTime') : formatRelative(r.at);
    /** With its computer before `rest`: the name behind its sign, in a row that is pressed whole. */
    const signed = (rest: string, by: string) => <span><ComputerLink plain name={r.computer} id={r.computerId} />{rest && by + rest}</span>;
    // By time the day and the order say when, so the end of the row says where: the computer, or the section where all are on one.
    // Notes with the same title say one word more, the one that tells them apart.
    const named = groups.length > 1 || (r.id === openId && !only);
    const words = from === 'tree' ? ''
      : [parted && (r.id === openId || groups.length < 2 || twins.get(r.id) === 'section') ? r.section : '', twins.get(r.id) === 'time' && r.at !== null ? formatAge(r.at) : ''].filter(Boolean).join(', ');
    const stands = from === 'tree' ? undefined : named ? signed(words, ', ') : words;
    return <AreaGroupRow key={r.id} name={name} current={r.id === openId}
      card={{ kind: 'note', name, line: r.section || undefined, facts: [{ label: t('filter.computer'), value: r.computer, href: pages.computer({ id: r.computerId, name: r.computer }) }, { label: t('col.changed'), value: changed }] }}
      stands={stands} tells={twins.has(r.id)}
      dots={{ label: t('list.more', { note: name }), open: asks?.at === at, onPress: (e) => { asksAt.current = e.target; setAsks({ r, at }); } }}
      onPress={() => { pressed.current = r.id; onOpen(r); }} />;
  };
  /** What stands under a computer: its folders, or its notes alone where there is one folder at most. */
  const under = (c: Computer, mine: readonly Row[]) => {
    const known = sections(c.id);
    const names = [...new Set([...mine.map((r) => r.section), ...(known ?? []).map((x) => x.name)])].sort((x, y) => x.localeCompare(y));
    if (names.length < 2) return mine.map((r) => row(r, 'tree'));
    return names.map((section) => {
      const notes = mine.filter((r) => r.section === section);
      const drawn = notes.map((r) => row(r, 'tree'));
      if (!section) return drawn;
      return <MenuSection key={section} at={c.id} name={section} section={sectionNamed(known, section)} count={cut(c.id) ? undefined : formatNumber(notes.length)} holds={held[`${c.id} ${section}`]} onNew={onNew(c)}>
        {drawn.length ? drawn : <p className={s.menuState}>{t(cut(c.id) ? 'list.noneLately' : 'list.noneHere')}</p>}
      </MenuSection>;
    });
  };
  const addOn = (c: Computer) => {
    const add = onNew(c);
    const known = sections(c.id);
    return add ? { label: t(known ? 'list.addOn' : 'list.newOn', { computer: c.name }), onPress: (e: { target: Element }) => { if (!known) return add(); addAt.current = e.target; setAdds(c); } } : undefined;
  };
  return createPortal(
    <nav ref={list} className={s.menuList} aria-label={t('table')}>
      {finder}
      {!want && <>{rows.length > 0 && <div className={s.menuSwitch}><SegmentedControl label={t('list.order')} fullWidth items={[{ id: 'recent', label: t('list.last') }, { id: 'folders', label: t('list.folders') }]} value={folders ? 'folders' : 'recent'} onChange={(v) => setRecent(v === 'recent')} /></div>}
      <button type="button" data-row="" className={s.menuNote} aria-current={all ? 'page' : undefined} onClick={onAll}><span>{t('list.all')}</span><span className={s.menuCount}>{rows.length ? number(rows.length, groups.some((g) => cut(g.c.id))) : ''}</span></button>
      <div className={s.menuGroups}>
        {!folders && <div data-tree="">{DAYS.map((day) => {
          const its = byTime.filter((r) => dayOf(r.at) === day);
          return its.length > 0 && <AreaGroupPlain key={day} title={t(`list.${day}`)}>{its.map((r) => row(r, 'day'))}</AreaGroupPlain>;
        })}</div>}
        {folders && <div data-tree="">
          {groups.map(({ c, mine }) => (only
            ? <AreaGroupPlain key={c.id} title={t(new Set([...mine.map((r) => r.section), ...(sections(c.id) ?? []).map((x) => x.name)]).size > 1 ? 'list.sections' : 'table')} add={addOn(c)}>{under(c, mine)}</AreaGroupPlain>
            : <ComputerGroup key={c.id} page="notes" computer={{ ...c, flag: countryFlag(c.country) || undefined }} calm count={number(mine.length, cut(c.id))} holds={held[c.id]} add={addOn(c)}>{under(c, mine)}</ComputerGroup>))}
        </div>}
        <ActionMenu trigger={null} anchor={asksAt} placement="bottom end" isOpen={asks !== null} onOpenChange={(o) => { if (!o) setAsks(null); }} about={asks ? { name: asks.r.title || t('note.title'), sign: 'book' } : undefined} items={asks ? actions(asks.r) : []} />
        <ActionMenu trigger={null} anchor={addAt} placement="bottom start" isOpen={adds !== null} onOpenChange={(o) => { if (!o) setAdds(null); }} title={adds ? t('list.addOn', { computer: adds.name }) : ''}
          items={[{ id: 'note', label: t('action.new'), icon: 'notes', opens: true, onAction: () => addNew?.() }, { id: 'section', label: t('list.newSection'), icon: 'plus', opens: true, onAction: () => { if (adds) onNewSection(adds); } }]} />
        {reads && <Skeleton variant="rows" rows={3} />}
        <NotesAway computers={given} loads={loads} rows={rows} onRetry={onRetry} />
      </div></>}
    </nav>,
    place,
  );
}
