// The page of AI's places Agents, Automations and Knowledge: one job over the whole width. Without a choice it is the overview
// (head, notices, list, questions); with one it is the opened thing alone, and the arrow before its name or Esc leads back.
// The Hub's menu lists the places, so there is no column and no second title here; the screens inside a place stand under the title
// (Inside.tsx), not over an opened thing. The parts take the props of the
// kit's ListDetailPage, DetailPage, DetailHeader, DetailBody and SubSection, so a screen says what it has and this says how it looks.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  Button, ComputerRequired, Faq, IconButton, joinedTabs, lacks, StateBody, useFieldAboveFoot, useGo, useIsPhone, useMedia, useSearchParam, useStrings,
  type EmptySpec, type FaqSpec, type IconName, type MenuEntry, type PixelSignName, type SectionState,
} from '@kit';
import { Area, Areas, LookPage, PageLead } from '@kit/look';
import { NamedMenu } from '@kit/overlays/NameMenu';
import { hostEnv } from '@core';
import { Inside, useHasInside } from './Inside';
import strings from './place.strings.en.json';
import s from './place.module.css';

/** On a body or a column: which of its blocks has nothing to show yet (place.module.css gives it no gap then). */
const saysNothing = lacks('data-says-nothing', 'div', '[aria-busy]', 'p:not([data-empty]), span, a, button, svg, h2, [aria-busy]', ['data-empty', 'aria-busy']);

interface Primary { label: string; icon?: IconName; onPress?: () => void; isDisabled?: boolean }

export interface PlaceHead {
  title: string;
  subtitle?: ReactNode;
  /** A quiet line of its own under the head. */
  context?: ReactNode;
  /** The sign before the title. */
  leading?: ReactNode;
  /** A count or a state in a word, before the buttons. */
  meta?: ReactNode;
  actions?: ReactNode;
  primary?: Primary;
  /** The way back of a page that is itself an opened thing (one project's memory). */
  breadcrumbs?: ReadonlyArray<{ label: string; href?: string }>;
  primaryQuiet?: boolean;
  /** On a phone: which part of the list is shown, beside the title; the main button is its sign alone then. */
  filter?: ReactNode;
  size?: 'lg' | 'md' | 'sm';
}

export interface PlaceProps {
  header: PlaceHead;
  toolbar?: ReactNode;
  banner?: ReactNode;
  list: ReactNode;
  /** Last on the overview, whatever state the list is in (the other things agents work with). */
  after?: ReactNode;
  state?: SectionState;
  empty?: EmptySpec;
  faq?: FaqSpec;
  detail: ReactNode | null;
  selected?: string;
  onClose?: () => void;
  selectionParam?: string;
  /** What the terminal's own page still draws (its views, its panes); the menu and the full width stand for them here. `top`: what a
   *  place with several screens shows under the head of each (Knowledge's shelves), in place of the row of links. */
  views?: object | undefined;
  mode?: 'fill' | 'side';
  storageKey?: string;
}

/** `heads`: an opened thing's own head says that it is there, and takes that back when it goes. */
const Way = createContext<{ label: string; close: () => void; heads: (by: 1 | -1) => void } | null>(null);

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

export function Place({ header, toolbar, banner, list, after, state, empty, faq, detail, selected, onClose, selectionParam = 'sel', views }: PlaceProps) {
  const t = useStrings(strings);
  const [param, setParam] = useSearchParam(selectionParam);
  const isOpen = detail !== null && detail !== undefined;
  const key = isOpen ? selected ?? String(param ?? '') : undefined;
  const close = useCallback(() => (onClose ? onClose() : setParam(undefined, { replace: true })), [onClose, setParam]);
  const [heads, setHeads] = useState(0);
  const count = useCallback((by: 1 | -1) => setHeads((n) => n + by), []);
  const way = useMemo(() => ({ label: t('back', { page: header.title }), close, heads: count }), [t, header.title, close, count]);
  const box = useRef<HTMLDivElement>(null);
  const before = useRef(key);
  // Opened: the name has the focus. Closed: the row it was opened from.
  useEffect(() => {
    const was = before.current;
    before.current = key;
    // A terminal has no document: its own page moves the focus.
    if (was === key || hostEnv().browserPage !== true || typing(document.activeElement)) return;
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(key === undefined ? 'tr[tabindex="0"]' : '[data-hub-title]')?.focus({ preventScroll: key !== undefined }));
  }, [key]);
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Escape' || e.defaultPrevented || !isOpen || typing(e.target)) return;
    if (!(e.target instanceof Node) || !e.currentTarget.contains(e.target)) return;
    e.preventDefault();
    close();
  };
  const main = header.primary;
  const top = header.breadcrumbs ? undefined : (views as { top?: ReactNode } | undefined)?.top;
  // The drawn shelf that shows these ways in a browser is not drawn in a terminal.
  const inside = useHasInside() && (!top || hostEnv().browserPage !== true);
  // On a phone no page of the Hub has its sign before the title (PageLead leaves out its own).
  const phone = useIsPhone();
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Esc leads back from the opened thing; its own controls keep every other key
    <div ref={box} className={s.place} data-ai-page={isOpen ? 'opened' : 'overview'} onKeyDown={onKey}>
      <LookPage className={s.page}>
        {isOpen ? (
          <Way.Provider value={way}>
            {/* What has no head of its own (it is gone, still read, or cannot be read while agents are paused) has the place's name and
                the same way back. */}
            {heads === 0 && <PageLead title={header.title} mark={<BackButton label={way.label} onPress={close} />} />}
            {banner && <div className={s.notes}>{banner}</div>}
            {detail}
          </Way.Provider>
        ) : (
          <>
            <PageLead
              title={header.title}
              mark={header.breadcrumbs?.[0]?.href ? <BackLink to={header.breadcrumbs[0]} /> : phone ? undefined : header.leading}
              why={header.subtitle}
              {...(inside && !header.breadcrumbs ? { tabs: <Inside /> } : {})}
              more={<>{header.meta && <span className={s.status}>{header.meta}</span>}{header.actions}</>}
              action={header.filter && main ? <div className={s.filtered}>{header.filter}<IconButton variant={header.primaryQuiet ? 'secondary' : 'primary'} icon={main.icon ?? 'plus'} label={main.label} onPress={() => main.onPress?.()} /></div> : main && <Button variant={header.primaryQuiet ? 'secondary' : 'primary'} icon={main.icon} onPress={main.onPress} isDisabled={main.isDisabled}>{main.label}</Button>}
            />
            {top}
            {(banner || toolbar) && <div className={s.notes}>{banner}{toolbar}</div>}
            {/* Under a head with a row of its own the page has that row's ground, and so has the open word of a row in the list. */}
            <div className={inside && !header.breadcrumbs ? `${s.list} ${joinedTabs.host}` : s.list}>
              <StateBody state={state} empty={empty} primary={undefined}>{list}</StateBody>
              {header.context && <div className={s.context}>{header.context}</div>}
              {after}
            </div>
            {faq && <Faq faq={faq} titleLevel={2} className={s.faq} />}
          </>
        )}
      </LookPage>
    </div>
  );
}

/** A place without a list: its content stands where the list stands. */
export function PlacePage({ header, notice, state, faq, views, children }: { header: PlaceHead; notice?: ReactNode; state?: SectionState; faq?: FaqSpec; views?: PlaceProps['views']; children?: ReactNode }) {
  return <Place header={header} views={views} banner={notice} list={children} detail={null} {...(state ? { state } : {})} {...(faq ? { faq } : {})} />;
}

function BackLink({ to }: { to: { label: string; href?: string } }) {
  const t = useStrings(strings);
  const go = useGo();
  return <BackButton label={t('back', { page: to.label })} onPress={() => { if (to.href) go(to.href); }} />;
}

const BackButton = ({ label, onPress }: { label: string; onPress: () => void }) => <IconButton className={s.back} icon="chevron-left" size="sm" label={label} onPress={onPress} />;

export interface OpenedHeadProps {
  title: string;
  /** Its state in a word, before the buttons. */
  status?: ReactNode;
  /** One sentence: what it is. */
  meta?: ReactNode;
  actions?: ReactNode;
  /** What it is there for (Run, New chat): the yellow button, last in the head; on a phone it stays in sight while the rest folds. */
  main?: ReactNode;
  menu?: readonly MenuEntry[];
  menuLabel?: string;
}

/** The head of an opened thing: the way back, its name, its state, what can be done with it. */
export function OpenedHead({ title, status, meta, actions, main, menu, menuLabel }: OpenedHeadProps) {
  const way = useContext(Way);
  const heads = way?.heads;
  // Before the page is drawn, so the place's own head never shows beside this one.
  useLayoutEffect(() => {
    heads?.(1);
    return () => heads?.(-1);
  }, [heads]);
  // The one line of a phone's head would hide the state behind its "...", and cut a long name: both stand under it there.
  // The width is the one at which PageLead draws that line.
  const phone = useMedia('(width < 768px)') && hostEnv().browserPage === true;
  const under = useRef<HTMLDivElement>(null);
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    const name = phone ? under.current?.previousElementSibling?.querySelector('[data-hub-title]') : null;
    if (!name) return;
    // On two lines (the head's last step) it is cut below, not at its end.
    const look = () => {
      // A name that opens the menu is cut inside its heading.
      const words = name.querySelector('[data-name-words]') ?? name;
      setCut(words.scrollWidth > words.clientWidth + 1 || words.scrollHeight > words.clientHeight + 4);
    };
    look();
    if (typeof ResizeObserver === 'undefined') return;
    const seen = new ResizeObserver(look);
    seen.observe(name);
    return () => seen.disconnect();
  }, [phone, title]);
  return (
    <>
      <PageLead
        title={title}
        mark={way && <BackButton label={way.label} onPress={way.close} />}
        why={meta}
        action={main}
        more={<>{!phone && status && <span className={s.status}>{status}</span>}{actions}{menu && menu.length > 0 && <NamedMenu items={menu} label={menuLabel} />}</>}
      />
      {phone && <div ref={under} className={s.under}>{cut && <p className={s.whole} aria-hidden="true"><bdi>{title}</bdi></p>}{status && <span className={s.status}>{status}</span>}</div>}
    </>
  );
}

/** What stands under it, 28 px apart. */
export function OpenedBody({ children }: { children?: ReactNode }) {
  return <div ref={saysNothing} className={s.body}>{children}</div>;
}

export interface OpenedProps {
  header: { title: string; meta?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; main?: ReactNode };
  notice?: ReactNode;
  /** Stays at the lower edge while the page scrolls (a save bar). */
  footer?: ReactNode;
  titleWraps?: boolean;
  children?: ReactNode;
}

export function Opened({ header, notice, footer, children }: OpenedProps) {
  const foot = useFieldAboveFoot<HTMLDivElement>();
  return (
    <>
      <OpenedHead title={header.title} status={header.meta} meta={header.subtitle} actions={header.actions} main={header.main} />
      {notice && <div className={s.notes}>{notice}</div>}
      <OpenedBody>{children}</OpenedBody>
      {footer && <div ref={foot} className={s.foot} data-hub-sticky-foot="">{footer}</div>}
    </>
  );
}

/** Two columns of blocks; under each other where it is narrow, `main` first. `even`: both end at the same line, for columns that
 *  have about as much to say; `split` other than 2-1 where neither leads. */
export function Cols({ main, side, even, split = '2-1' }: { main: ReactNode; side: ReactNode; even?: boolean; split?: '2-1' | '1-1' }) {
  const col = even ? `${s.col} ${s.even}` : s.col;
  return <Areas split={split}><div ref={saysNothing} className={col}>{main}</div><div ref={saysNothing} className={col}>{side}</div></Areas>;
}

export interface PartProps {
  title: string;
  sign?: PixelSignName;
  description?: ReactNode;
  count?: ReactNode;
  action?: ReactNode;
  state?: SectionState;
  id?: string;
  /** The body runs to the edges (rows, a table). */
  flush?: boolean;
  children?: ReactNode;
}

/** One block of an opened thing: a surface with its name. */
export function Part({ title, sign, description, count, action, state, id, flush, children }: PartProps) {
  return (
    <Area title={title} {...(sign ? { sign } : {})} {...(id ? { id } : {})} note={description} count={count} action={action} {...(flush ? { flush } : {})} className={s.part}>
      <StateBody state={state ?? { kind: 'ready' }} primary={undefined}>{children}</StateBody>
    </Area>
  );
}

/** No computer to show the place of: its head stays, and the list's room says how to get or pick one. */
export function NoComputer({ header }: { header: PlaceHead }) {
  return <Place header={header} list={<ComputerRequired state="none" inline />} detail={null} />;
}
