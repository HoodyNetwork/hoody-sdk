// The name of the one thing a page is about opens that page's "...", under the name. There is one menu: the name only asks for it, so what
// the dots offer and what the name offers can never differ. A head puts a NameMenuScope around itself, its title in NameOpens and its
// sign in MarkOpens; the page's own menu is a NamedMenu. Without a NamedMenu in the head (a page of an area, a list) the title is plain.
import { type HTMLAttributes, type KeyboardEvent, type ReactNode, type RefObject, createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cx } from '../controls/Button';
import { Icon } from '../icons';
import { useStrings } from '../strings';
import helpWords from './headHelp.strings.en.json';
import { ActionMenu, type ActionMenuProps } from './Menu';
import s from './NameMenu.module.css';

interface NameMenu {
  /** The name, under which the menu stands. */
  readonly at: RefObject<HTMLSpanElement | null>;
  /** What is there to be opened: the menu, or the window of a head that folded its menu away. */
  readonly has: Opens | null;
  /** It stands open under the name. */
  readonly open: boolean;
  readonly press: () => void;
  readonly join: (open: () => void, what: Opens) => () => void;
  readonly joined: () => boolean;
  readonly tell: (open: boolean) => void;
  /** Opens the page's questions, while the head has no room for its "?": the menu has the row Help then. */
  readonly help: Help;
  readonly lend: (help: Help) => void;
}
type Help = (() => void) | null;
type Opens = 'menu' | 'dialog';

const NameMenuContext = createContext<NameMenu | null>(null);

/** Around one head. `off`: this title is a sentence, or has something of its own to open. */
export function NameMenuScope({ off = false, children }: { off?: boolean; children: ReactNode }) {
  const at = useRef<HTMLSpanElement>(null);
  const opens = useRef<(() => void) | null>(null);
  const [has, setHas] = useState<Opens | null>(null);
  const [open, tell] = useState(false);
  const press = useCallback(() => opens.current?.(), []);
  const joined = useCallback(() => opens.current !== null, []);
  const join = useCallback((fn: () => void, what: Opens) => {
    opens.current = fn;
    setHas(what);
    return () => {
      if (opens.current !== fn) return;
      opens.current = null;
      setHas(null);
      tell(false);
    };
  }, []);
  const [help, setHelp] = useState<Help>(null);
  const lend = useCallback((fn: Help) => setHelp(() => fn), []);
  const value = useMemo(() => ({ at, has, open, press, join, joined, tell, help, lend }), [has, open, press, join, joined, help, lend]);
  return <NameMenuContext value={off ? null : value}>{children}</NameMenuContext>;
}

/** Around a head whose page may have put a scope around itself already: its menu is drawn into the head from further below (a folder's). */
export function HeadNameMenu({ children }: { children: ReactNode }) {
  return useContext(NameMenuContext) ? <>{children}</> : <NameMenuScope>{children}</NameMenuScope>;
}

/** Whether this head's "..." is a NamedMenu that stands in it now: then it can take the row Help. */
export const useHasNamedMenu = (): boolean => useContext(NameMenuContext)?.has === 'menu';

/** For a head without room for its "?": the NamedMenu that joined this head, wherever it is written, has the row Help while `help` (one
 *  function that stays the same) is given. */
export function useLendHelp(help: Help): void {
  const lend = useContext(NameMenuContext)?.lend;
  useLayoutEffect(() => {
    if (!lend || !help) return;
    lend(help);
    return () => lend(null);
  }, [lend, help]);
}

/** The "..." of the thing the page is about: an ActionMenu that its name opens too. */
export function NamedMenu(props: ActionMenuProps) {
  const name = useContext(NameMenuContext);
  const help = name?.help;
  const t = useStrings(helpWords);
  const { isOpen: asked, onOpenChange } = props;
  const [open, setOpen] = useState(false);
  // Kept when it closes: a menu that is going away stays where it stood.
  const [under, setUnder] = useState(false);
  const change = useRef(onOpenChange);
  useLayoutEffect(() => { change.current = onOpenChange; });
  const join = name?.join, tell = name?.tell;
  const some = props.items.length > 0;
  useLayoutEffect(() => {
    if (!join || !some) return;
    return join(() => { setUnder(true); setOpen(true); change.current?.(true); }, 'menu');
  }, [join, some]);
  const shown = open || asked === true;
  useLayoutEffect(() => { tell?.(shown && under); }, [tell, shown, under]);
  return (
    <ActionMenu
      {...props}
      {...(help ? { items: [...props.items, '-' as const, { id: 'head-help', label: t('help'), icon: 'help' as const, opens: true, inPlace: true, onAction: help }] } : {})}
      isOpen={shown}
      onOpenChange={(next) => {
        if (next) setUnder(false);
        setOpen(next);
        onOpenChange?.(next);
      }}
      {...(under && name ? { anchor: name.at, placement: 'bottom start' as const } : {})}
    />
  );
}

/** For a head that folds its buttons behind a "..." of its own where the room is short (a phone's): while they are folded the name opens
 *  that window, if it opened the menu in it before. Draws the head again when the name gains or loses its chevron, so the head measures
 *  itself with it. Gives the name, to stand the window under. */
export function useFoldedMenu(folded: boolean, shown: boolean, open: () => void): RefObject<HTMLSpanElement | null> | undefined {
  const name = useContext(NameMenuContext);
  const had = useRef(false);
  const press = useRef(open);
  useLayoutEffect(() => { press.current = open; });
  const join = name?.join, joined = name?.joined, tell = name?.tell;
  // After the menu's own joining: effects of what is inside the head run first.
  useLayoutEffect(() => { if (!folded) had.current = joined?.() ?? false; });
  useLayoutEffect(() => {
    if (!folded || !join || !had.current) return;
    return join(() => press.current(), 'dialog');
  }, [folded, join]);
  useLayoutEffect(() => { if (folded) tell?.(shown); }, [folded, tell, shown]);
  return name?.at;
}

/** Words that were just marked with the mouse are to be copied: letting go over them opens nothing. */
const marking = (el: Element): boolean => {
  const marked = window.getSelection();
  return !!marked && !marked.isCollapsed && marked.toString() !== '' && marked.containsNode(el, true);
};

/** The words of a title, inside its heading. Not a `button`: the words of one cannot be marked and copied. */
export function NameOpens({ children }: { children: ReactNode }) {
  const name = useContext(NameMenuContext);
  const at = name?.at, has = !!name?.has;
  // The heading is the head's own element: marked here, so that every head's gives the ring its room.
  useLayoutEffect(() => {
    const heading = has ? at?.current?.closest('h1, h2') : null;
    heading?.setAttribute('data-name-opens', '');
    return () => heading?.removeAttribute('data-name-opens');
  }, [at, has]);
  if (!name?.has) return <>{children}</>;
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'ArrowDown') return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    name.press();
  };
  return (
    <span ref={name.at} role="button" tabIndex={0} className={s.name} aria-haspopup={name.has} aria-expanded={name.open} data-name-menu=""
      onClick={(e) => { if (!marking(e.currentTarget)) name.press(); }} onKeyDown={onKeyDown}>
      <span className={s.words} data-name-words="">{children}</span>
      <Icon name="chevron-down" size="sm" />
    </span>
  );
}

/** The sign before the name: a press on it is one on the name, which the keyboard and a screen reader have already. A sign that is a
 *  button of its own (the way back) keeps its press. */
export function MarkOpens({ className, children, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  const name = useContext(NameMenuContext);
  if (!name?.has) return className === undefined ? <>{children}</> : <span {...rest} className={className}>{children}</span>;
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- a larger area for the pointer; the name beside it is the control
    <span {...rest} className={cx(className ?? s.sign, s.mark)} onClick={(e) => { if (!(e.target as Element).closest('button, a')) name.press(); }}>{children}</span>
  );
}
