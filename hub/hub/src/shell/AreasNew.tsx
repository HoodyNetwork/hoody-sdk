// The head of a panel: what can be made here, and from many things on a search. It stands above the list, which scrolls by itself.
// And the list itself: the first few rows, with the rest one press away.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button, Link } from 'react-aria-components';
import { ActionMenu } from '@kit';
import { SearchField } from '@kit/forms/fields';
import { Icon } from '@kit/icons';
import { useStrings } from '@kit/strings';
import { grouped, type NewItem } from './AreasMake';
import { Quiet, useMenu } from './AreasRow';
import own from './areas.strings.en.json';
import s from './AreasMenu.module.css';
import w from './AreasWork.module.css';

export type { NewItem } from './AreasMake';

interface Find { label: string; /** The grey words, where they say more than the name: what one can type. */ hint?: string; value: string; onChange: (value: string) => void; /** Enter: to the first one found. */ onEnter?: () => void }

/** The search of an area: a sign beside the title, and pressed (or "/" in the menu) a field in place of the title. Closed, the list is
 *  whole again; what was typed is there when it opens the next time. */
function Finder({ find, open, focus, setOpen }: { find: Find; open: boolean; /** The person opened it, not an address. */ focus: boolean; setOpen: (open: boolean) => void }) {
  const kept = useRef('');
  const sign = useRef<HTMLButtonElement>(null);
  const back = useRef(false);
  useEffect(() => { if (!open && back.current) { back.current = false; sign.current?.focus(); } }, [open]);
  if (!open) return <Button ref={sign} className={w.sign} aria-label={find.label} data-row="" data-menu-find="" onPress={() => { setOpen(true); if (kept.current) find.onChange(kept.current); }}><Icon name="search" size="sm" /></Button>;
  const close = () => { kept.current = find.value; find.onChange(''); setOpen(false); };
  return (
    // Whoever goes into a field that an address opened has opened it: emptied, it stays under their typing.
    <div className={w.finding} data-finding="" onFocus={() => setOpen(true)}
      onKeyDownCapture={(e) => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); back.current = true; close(); }}
      onBlur={(e) => { if (!find.value && !e.currentTarget.contains(e.relatedTarget)) close(); }}>
      <SearchField autoFocus={focus} label={find.label} placeholder={find.hint ?? find.label} value={find.value} onChange={find.onChange} width="full" {...(find.onEnter ? { onSubmit: find.onEnter } : {})} />
    </div>
  );
}

/** Beside the area's title, in the same place in every area: the search, and what can be made here. One thing is a link, more stand in a
 *  menu. `children`: the row under it, which kinds to show. */
export function PanelHead({ items, find, children }: { items: readonly NewItem[]; find?: Find | false; children?: ReactNode }) {
  const a = useStrings(own);
  const menu = useMenu();
  const [pressed, setOpen] = useState(false);
  const one = items.length === 1 ? items[0] : undefined;
  // Words that an address brought are shown too.
  const open = pressed || (!!find && !!find.value);
  const finding = !!find && open;
  return <>
    {menu.slots?.tools && createPortal(<>
      {find && <Finder find={find} open={open} focus={pressed} setOpen={setOpen} />}
      {!finding && items.length > 0 && (one
        ? <Link className={one.main ? `${w.main} ${w.yellow}` : w.main} href={one.href} aria-label={one.label} aria-current={one.current ? 'page' : undefined} data-row="" onPress={(e) => menu.go(one.href, e)}>
          <Icon name="plus" size="sm" />{one.short ?? a('newMachine')}</Link>
        : <ActionMenu label={a('newMachine')} placement="bottom end" trigger={<Button className={w.main} data-row=""><Icon name="plus" size="sm" />{a('newMachine')}</Button>}
          items={grouped(items, menu.follow)} />)}
    </>, menu.slots.tools)}
    {children && menu.slots?.row && createPortal(children, menu.slots.row)}
  </>;
}

/** The first eight rows, the open one always among them, then "Show 12 more". Two more are not worth a press: they stand; of a shorter list one. */
export function Few<T>({ rows, few = 8, open, children }: { rows: readonly T[]; /** Fewer, where several such lists stand one under the other. */ few?: number; open?: (row: T) => boolean; children: (row: T) => ReactNode }) {
  const a = useStrings(own);
  const [all, setAll] = useState(false);
  if (all || rows.length <= few + (few < 8 ? 1 : 2)) return <>{rows.map(children)}</>;
  const at = open ? rows.findIndex(open) : -1;
  const shown = at >= few ? [...rows.slice(0, few), rows[at] as T] : rows.slice(0, few);
  return <>{shown.map(children)}<Quiet icon="dots" name={a('showMore', { n: rows.length - shown.length })} onPress={() => setAll(true)} /></>;
}

/** Outlines of rows, while the file with a list is still on its way. */
export function RowsWait() {
  return <div className={s.wait} aria-hidden="true"><i /><i /><i /></div>;
}
