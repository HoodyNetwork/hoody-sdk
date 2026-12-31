// AreaList: a page's own list of places or mailboxes. On a wide screen the frame draws it in the
// second column, under the area's pages; without that column (a phone, a folded column, a theme's own shell) it stands
// where the page puts it.
import { createContext, type ReactNode, useContext, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import s from './AreaList.module.css';

export const AreaSlot = createContext<HTMLElement | null | undefined>(undefined);
/** The frame listens here for the place a page says is open (AreaList `here`). */
export const AreaHere = createContext<((tail: string | null) => void) | null>(null);

export interface AreaListProps {
  /** The list's name, also for a screen reader ("Mailboxes"). */
  title: string;
  /** Quiet icon buttons for the column's head: new, filter. */
  actions?: ReactNode;
  /** A field that narrows the list. */
  search?: ReactNode;
  /** The open place among the area's own rows, as the end of its address ('?view=wallet'), for a page that chooses it
   *  by itself when the address names none. */
  here?: string;
  /** The rows: SectionMenuList with SectionMenuItem, or a list part of the kit. */
  children: ReactNode;
}

export function AreaList({ title, actions, search, here, children }: AreaListProps) {
  const slot = useContext(AreaSlot);
  const tell = useContext(AreaHere);
  const home = useRef<HTMLDivElement>(null);
  const top = useRef(0);
  const focus = useRef<HTMLElement | null>(null);
  const [host] = useState(() => slot === undefined || typeof document === 'undefined' ? null : document.createElement('div'));
  useLayoutEffect(() => {
    if (!tell || here === undefined) return;
    tell(here);
    return () => tell(null);
  }, [tell, here]);
  // Move a single portal container. Activity disconnects the effect while a kept page is hidden.
  useLayoutEffect(() => {
    const parent = slot ?? home.current;
    if (!host || !parent) return;
    parent.append(host);
    if (slot) slot.scrollTop = top.current;
    if (focus.current && host.contains(focus.current) && document.activeElement === document.body) {
      focus.current.focus({ preventScroll: true });
    }
    focus.current = null;
    return () => {
      if (slot) top.current = slot.scrollTop;
      const active = document.activeElement;
      if (active instanceof HTMLElement && host.contains(active)) focus.current = active;
      host.remove();
    };
  }, [slot, host]);
  const list = (
    <section className={s.list} aria-label={title}>
      <div className={s.head}><strong>{title}</strong>{actions}</div>
      {search}
      {children}
    </section>
  );
  if (!host) return list;
  return <><div ref={home} hidden={!!slot} />{createPortal(list, host)}</>;
}
