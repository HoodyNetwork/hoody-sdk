// The menu's area "Notes". The Notes page draws its own list into the empty place while it is open (data-menu-below="notes",
// pages/notes); from any other page there are New note and the way to all notes.
import { useState, type ReactNode } from 'react';
import { rowMeans } from '@core';
import { PixelSign } from '@kit';
import { formatRelative } from '@kit/format';
import { lazyPanel } from '@kit/lazyPanel';
import { usePagesOf } from '@kit/pick/usePagesOf';
import { useStrings } from '@kit/strings';
import { loadsWith } from './areaPreload';
import { PanelHead, RowsWait } from './AreasNew';
import { Group, Row, useMenu } from './AreasRow';
import type { MenuNotes } from '../pages/notes/menu';
import words from './areas.strings.en.json';
import own from './areasThings.strings.en.json';
import s from './AreasWork.module.css';

const NOTES = '/notes';
/** So many notes at most; "All notes" leads to the rest. */
const MOST = 20;

const load = Object.values(import.meta.glob<{ NoteLists: (props: { draw: (lists: readonly MenuNotes[] | null) => ReactNode }) => ReactNode }>('../pages/notes/menu.tsx'))[0];
const Lists = load && lazyPanel(load, 'NoteLists', { fallback: <RowsWait /> });
if (Lists) loadsWith('notes', Lists.preload);

/** The notes of all computers, the last changed first, or those with these words in their title. From two computers on, each row names its own. */
function LastNotes({ lists, query }: { lists: readonly MenuNotes[]; query: string }) {
  const w = useStrings(words);
  const a = useStrings(own);
  const { path, search } = useMenu();
  const pages = usePagesOf();
  const typed = query.trim().toLowerCase();
  // A pasted link or id of a note finds it.
  const means = rowMeans<{ c: { id: string }; n: { href: string } }>(({ c, n }) => ({ to: n.href, computer: c.id }))(query);
  const several = lists.filter((c) => c.notes.length > 0).length > 1;
  const found = lists.flatMap((c) => c.notes.map((n) => ({ c, n }))).filter((x) => x.n.title.toLowerCase().includes(typed) || !!means?.(x)).sort((x, y) => (y.n.at ?? 0) - (x.n.at ?? 0));
  return <>
    {found.length > 0 && <Group {...(!typed && { title: a('notes.last') })}>{found.slice(0, MOST).map(({ c, n }) => <Row key={c.id + n.id} id={'note/' + n.id} name={n.title || w('untitled')} href={n.href} face={null}
      card={{ kind: 'note', name: n.title || w('untitled'), facts: [{ label: a('card.computer'), value: c.name, href: pages.computer(c) }, n.at === null ? null : { label: a('card.changed'), value: formatRelative(Math.min(n.at, Date.now())) }] }}
      {...(several && { tag: c.name })} {...(n.menu.length > 0 && { menu: n.menu })} current={path === NOTES && search.sel === c.id + '~' + n.id} />)}</Group>}
    {typed && !found.length && <Group none={w('noNote')} />}
  </>;
}

export function NotesArea() {
  const w = useStrings(words);
  const a = useStrings(own);
  const menu = useMenu();
  const [query, setQuery] = useState('');
  const here = menu.path === NOTES || menu.path.startsWith(NOTES + '/');
  const add = NOTES + '?new=1';
  return <>
    {/* The Notes page has its own New note and search in sight. */}
    {(!here || menu.touch) && <PanelHead items={[{ id: 'note', label: a('used.new'), href: add }]} find={!!Lists && { label: w('findNote'), value: query, onChange: setQuery }} />}
    {here && !menu.touch && <div className={s.slot} data-menu-below="notes" />}
    <div className={s.last}>
      <Group><Row id="notes" name={a('notes.all')} tip={a('notes.all.for')} href={NOTES + '?all=1'} face={<PixelSign name="book" size={20} />} current={here && !menu.search.sel} pin /></Group>
      {Lists && <Lists draw={(lists) => lists && <LastNotes lists={lists} query={query} />} />}
    </div>
  </>;
}
