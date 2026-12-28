// List/detail. Two modes, chosen per page in its LAYOUT file:
//   fill: no selection = the list is a full-width table. A selection narrows the list to a
//         340 px pane in list presentation (resizable 280-560) and the detail fills the rest
//         (min 560). The grip on the line between them (PaneGrip: "Hide list", key \) gives the detail the
//         whole width; "Show list", the same grip, brings it back. The page remembers it (paneWidth.ts), and
//         ?list=0 folds one view only. A page with pictures for its rows shows them meanwhile as a strip (listStrip).
//   side: the table stays full width; a selection opens a 440 px inspector on the right
//         (resizable 360-640) that follows the keyboard's active row. Esc closes it.
// There is never an empty detail pane. When the page's own width cannot hold both pane minimums
// (list 280 + separator + detail 560 = 846 px inside its padding) both modes become one pane: the
// list, or the detail with "‹ <page>". Above that, side mode keeps the inspector beside the table, which drops
// columns by priority for the room it has.
// The selection lives in the URL (?sel=<id> by default, or the page passes `selected` when it
// keeps it in the path), so Back and deep links work.
import { Children, type KeyboardEvent, type ReactNode, type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { computerColor } from '@core';
import { EmptyPlace, useEmptyPlace } from '../states/emptyScope';
import { Button, IconButton, cx } from '../controls/Button';
import { latinDir } from '../data/latinDir';
import { usePageShortcuts } from '../../shell/pageShortcuts';
import { rowContentSig, titledRowNeed, useContainerNarrow, useContentNarrow, useRowFit } from '../media';
import { useLocationHash, useSearchParam } from '../nav';
import { ActionMenu, type MenuEntry } from '../overlays/Overlays';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import { HeadingBelow } from './anatomy/Heading';
import { StateBody } from './anatomy/StateBody';
import type { EmptySpec, SectionState } from './anatomy/types';
import { Faq, type FaqSpec, isFaqHash } from './Faq';
import { PageHeader, type PageHeaderProps, TitleText } from './PageHeader';
import { useKeptPlace } from './keepPlace';
import { PaneGrip } from './PaneGrip';
import { PaneStrip, type PaneStripProps } from './PaneStrip';
import { PaneSeparator, type PaneRange, useElementWidth, usePaneWidth } from './PaneSeparator';
import { useStoredPaneFlag } from './paneWidth';
import { type PageViews, ViewStrip } from './views';
import { DetailPaneContext, type DetailPane, ListPaneContext, type ListPane, useDetailPane } from './pane';
import { keepSlot, type ArrangedSlots } from './annotate';
import lay from './Layouts.module.css';
import sep from './PaneSeparator.module.css';
import s from './ListDetailPage.module.css';

/** The selected item id from the URL and its setter (pushes a history entry unless `replace`). */
export function useSelection(param = 'sel'): [string | undefined, (id: string | undefined, opts?: { replace?: boolean }) => void] {
  const [value, set] = useSearchParam(param);
  const select = useCallback((id: string | undefined, opts?: { replace?: boolean }) => set(id, opts), [set]);
  return [value, select];
}

export interface ListDetailPageProps<K extends string = string> {
  /** Page header (title, actions, primary). */
  header?: PageHeaderProps;
  /** 'fill' for a rich object with tabs, 'side' for a light record. Default 'fill'. */
  mode?: 'fill' | 'side';
  /** Where an open detail goes (a theme's `detail`):'side' (default) beside the list while the page
   *  holds both panes; 'replace' in the list's place at every width, as the one-pane screen below 846 px draws it (the
   *  list, header and list's views give way, "‹ <page>" leads back, Esc closes). */
  detailAt?: 'side' | 'replace';
  /** Above the list: notices. Search and filters belong to the DataTable's own toolbar. */
  toolbar?: ReactNode;
  /** The page's view switch: under the header and above the banner, at the same place as a DetailPage's,
   * so the bar keeps its y when a switch changes the layout. */
  views?: PageViews<K>;
  /** The views belong to the list: while a detail owns a one-pane screen (the list is gone, "‹ <page>" leads back) they are
   * hidden too, not left standing above the back link. Unset: they stay (a page-level switch, as on Computers). */
  viewsBelongToList?: boolean;
  /** The list's empty card takes the place its table frame has (no gap above it), so an empty list does not jump down from a
   * full one. Unset: the card keeps its own gap under the header. */
  emptyAsFrame?: boolean;
  /** Page-level notices: above both panes, outside the header and the list, so a selection in one-pane mode keeps them
   *. Object notices belong to the detail; the view switch is `views`. */
  banner?: ReactNode;
  /** Content of the list pane. */
  list: ReactNode;
  /** Fill mode, browser: each row's picture with its state, in the list's place while it is folded away beside a detail, 56 px
   *  wide (PaneStrip). Left out: the grip alone. */
  listStrip?: PaneStripProps;
  /** Browser: the detail alone (a page's Focus mode, with the shell's useChromeHidden): no page header, notices, list or grip, and no
   *  frame. Nothing is unmounted, and Esc in the detail is the page's own. */
  focused?: boolean;
  /** The list pane's data state, the strict Section's contract (SectionState): while it is not ready the kit draws it
   * (StateBody) where `list` goes, or with the rows partial and stale kept; absent or ready shows `list`. */
  state?: SectionState;
  /** Required when the state can be empty. */
  empty?: EmptySpec;
  /** The page's questions: the end of the list pane, so the explanation exists with no selection
   * (an empty list too). It goes with the list when a selection or `?list=0` hides it. */
  faq?: FaqSpec;
  /** The detail of the selected item; null when nothing is selected. */
  detail: ReactNode | null;
  /** The selection when the page keeps it itself (path); default reads `selectionParam`. */
  selected?: string;
  /** Clears the selection; default removes `selectionParam` (replace). */
  onClose?: () => void;
  /** Side mode: the inspector follows the active row; default sets `selectionParam` (replace). */
  onFollow?: (id: string) => void;
  /** URL search parameter that holds the selection. */
  selectionParam?: string;
  /** Fill mode: the detail's header carries a × Close at its end, so the way back to the full-width list is on
   *  screen where a keyboard's Esc is not (a reader, whose list narrows to a rail while it is open). Left off, the
   *  detail stays beside the list until another row is picked. */
  closeDetail?: boolean;
  /** Side mode: the pane always shows one row of the list, from the start. It is a frame of its own beside the list, not a
   *  drawer that is closed again: no ×, Esc in it leads back to its row, 16 px between the two, and its frame ends with its content. The
   *  page passes no detail where only one pane fits; if it does, "‹ <page>" and Esc lead back as ever. */
  detailStays?: boolean;
  /** Key under which the pane widths are remembered on this device. */
  storageKey?: string;
  /** Side mode: default inspector width (360-640, default 440; LAYOUT files set theirs). */
  inspectorWidth?: number;
  /** Fill mode: default list width beside the detail (280-560, default 340). */
  listWidth?: number;
  /** Actions pinned to the bottom of the detail or inspector: a sticky, flush footer
   * with a hairline above it. Primary last; the Outcome line goes on its start side. */
  detailFooter?: ReactNode;
  /** A theme's arrangement of this screen (annotate.ts): with `blocks`, a slot prop whose block it leaves out is not
   *  drawn. Absent or null: every prop as given. */
  arrangement?: ArrangedSlots | null;
  /** The block each slot prop carries (`toolbar`, `banner`, `list`, `faq`, `detailFooter`), by the prop's name. */
  blocks?: Readonly<Partial<Record<'toolbar' | 'banner' | 'list' | 'faq' | 'detailFooter', string>>>;
  /** Extra class for the component root. */
  className?: string;
}

const LIST_MIN = 280;
/** Under this page width (list 280 + separator 6 + detail 560 - 1) it is one pane; as `ldpage` in the CSS. */
export const STACK_MAX_PX = 845;
/** Under this content width a detail header wraps (ListDetailPage.module.css `.detailNarrow`, the `@container content (width < 600px)` line). */
const XS_PX = 600;
const LIST_MAX = 560;
/** The separator column, as --ld-sep in the CSS; the second one with `detailStays`. */
const SEP = 6;
const SEP_STAYS = 16;
/** tokens.css --detail-min: the detail's least width in fill mode. */
const DETAIL_MIN = 560;

function isTyping(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
}

/** Keep list selection and its detail pane together across pane sizes. */
export function ListDetailPage<K extends string = string>({
  header,
  mode = 'fill',
  detailAt = 'side',
  toolbar: givenToolbar,
  views,
  viewsBelongToList,
  emptyAsFrame,
  banner: givenBanner,
  list: givenList,
  listStrip,
  focused = false,
  state,
  empty,
  faq: givenFaq,
  detail,
  selected: selectedProp,
  closeDetail = false,
  detailStays = false,
  onClose,
  onFollow,
  selectionParam = 'sel',
  storageKey,
  inspectorWidth = 440,
  listWidth = 340,
  detailFooter: givenDetailFooter,
  arrangement,
  blocks,
  className,
}: ListDetailPageProps<K>) {
  const toolbar = keepSlot(givenToolbar, 'toolbar', arrangement, blocks);
  const banner = keepSlot(givenBanner, 'banner', arrangement, blocks);
  const list = keepSlot(givenList, 'list', arrangement, blocks) ?? null;
  const faq = keepSlot(givenFaq, 'faq', arrangement, blocks);
  const detailFooter = keepSlot(givenDetailFooter, 'detailFooter', arrangement, blocks);
  const t = useStrings(kitStrings);
  const [selParam, setSel] = useSelection(selectionParam);
  const hasDetail = detail !== null && detail !== undefined;
  const selKey = selectedProp ?? selParam ?? (hasDetail ? '·' : undefined);
  const inspector = useMemo<PaneRange>(() => ({ min: 360, max: 640, def: Math.min(640, Math.max(360, inspectorWidth)) }), [inspectorWidth]);
  const listRange = useMemo<PaneRange>(() => ({ min: LIST_MIN, max: LIST_MAX, def: Math.min(LIST_MAX, Math.max(LIST_MIN, listWidth)) }), [listWidth]);
  const [listW, setListW] = usePaneWidth(storageKey, 'list', listRange);
  const [inspW, setInspW] = usePaneWidth(storageKey, 'inspector', inspector);
  const [listParam, setListParam] = useSearchParam('list');
  const [folded, setFolded] = useStoredPaneFlag(storageKey, 'fold');
  const listHidden = mode === 'fill' && hasDetail && (folded || listParam === '0');
  const listRef = useRef<HTMLElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const splitRef = useRef<HTMLDivElement>(null);
  const splitW = useElementWidth(splitRef, hasDetail);
  // The CSS draws the inspector at most at the split's width less the list's least width and the
  // separator. The separator works from that drawn width (keys, drag, ARIA), so a saved width wider
  // than the room never makes it lag; the saved width itself is kept for a wider page.
  const inspRange = useMemo<PaneRange>(() => {
    if (splitW === undefined) return inspector;
    const room = Math.max(inspector.min, Math.min(inspector.max, splitW - LIST_MIN - (detailStays ? SEP_STAYS : SEP)));
    return { min: inspector.min, max: room, def: Math.min(inspector.def, room) };
  }, [inspector, splitW, detailStays]);
  const inspShown = Math.min(inspW, inspRange.max);
  // Fill: the list gives way first (the CSS keeps the detail's least width), and its handle works from what is drawn too.
  const listDrawRange = useMemo<PaneRange>(() => {
    if (splitW === undefined) return listRange;
    const room = Math.max(LIST_MIN, Math.min(LIST_MAX, splitW - DETAIL_MIN - SEP));
    return { min: LIST_MIN, max: room, def: Math.min(listRange.def, room) };
  }, [listRange, splitW]);
  const listShown = Math.min(listW, listDrawRange.max);

  const close = useCallback(() => (onClose ? onClose() : setSel(undefined, { replace: true })), [onClose, setSel]);
  const follow = useCallback((id: string) => (onFollow ? onFollow(id) : setSel(id, { replace: true })), [onFollow, setSel]);
  const toggleList = useCallback(() => {
    setFolded(!listHidden);
    setListParam(listHidden ? undefined : '0', { replace: true, keepScroll: true });
  }, [listHidden, setFolded, setListParam]);
  useKeptPlace(detailRef, `${listHidden ? 'folded' : 'beside'}${focused ? ' alone' : ''}`);
  const focusActiveRow = useCallback(() => {
    const row = listRef.current?.querySelector<HTMLElement>('tr[tabindex="0"]') ?? listRef.current?.querySelector<HTMLElement>('[tabindex="0"]');
    row?.focus();
  }, []);

  // A new selection in fill mode moves focus to the detail title (unless focus is in the
  // detail already); a closed selection returns it to the list's active row.
  const prevKey = useRef(selKey);
  useEffect(() => {
    const before = prevKey.current;
    prevKey.current = selKey;
    if (before === selKey) return;
    if (selKey === undefined) {
      if (detailRef.current === null || !document.activeElement || document.activeElement === document.body) requestAnimationFrame(focusActiveRow);
      return;
    }
    // A side inspector leaves focus on the row it follows, unless the detail replaces the list (the row is gone then).
    if (mode !== 'fill' && detailAt !== 'replace') return;
    if (detailRef.current?.contains(document.activeElement)) return;
    requestAnimationFrame(() => detailRef.current?.querySelector<HTMLElement>('[data-hub-title]')?.focus({ preventScroll: true }));
  }, [selKey, mode, detailAt, focusActiveRow]);

  // Phone footer with the on-screen keyboard open: the bottom bar is under the keyboard,
  // so the sticky footer follows the visual viewport's bottom edge instead and Save stays reachable.
  const hasFooter = hasDetail && detailFooter != null;
  useEffect(() => {
    const vv = window.visualViewport;
    const el = detailRef.current;
    if (!hasFooter || !vv || !el) return;
    const follow = () => {
      const covered = window.innerHeight - (vv.height + vv.offsetTop);
      if (covered > KEYBOARD_MIN) el.style.setProperty('--ld-footer-bottom', `${Math.round(covered)}px`);
      else el.style.removeProperty('--ld-footer-bottom');
    };
    follow();
    vv.addEventListener('resize', follow);
    vv.addEventListener('scroll', follow);
    return () => {
      vv.removeEventListener('resize', follow);
      vv.removeEventListener('scroll', follow);
      el.style.removeProperty('--ld-footer-bottom');
    };
  }, [hasFooter]);

  // Closing the detail shows the list again; a stale ?list=0 does not outlive it.
  useEffect(() => {
    if (!hasDetail && listParam !== undefined) setListParam(undefined, { replace: true });
  }, [hasDetail, listParam, setListParam]);

  // `\` hides or shows the list beside a fill-mode detail. A page key (usePageShortcuts): never under
  // an open dialog or in a field, and listed in the `?` sheet.
  usePageShortcuts([{ key: '\\', label: listHidden ? t('listDetail.showList') : t('listDetail.hideList'), run: toggleList, enabled: mode === 'fill' && hasDetail && detailAt !== 'replace' && !focused }]);

  // One pane under the page width that holds both minimums: the list is then the whole screen, on the same rail grid.
  const narrowPage = useContainerNarrow(STACK_MAX_PX + 1, splitRef);
  // detailAt 'replace': an open detail is the one pane at every width (the CSS `.replace.hasDetail` draws it as below 846).
  const replaced = detailAt === 'replace' && hasDetail;
  const stacked = narrowPage || replaced;
  // A pane that is always there is not closed while it stands beside the list.
  const staysOpen = detailStays && !stacked;

  // Esc: fill detail → back to the list row (selection kept); list → clear the
  // selection; side inspector → close (one that stays → back to its row). Keys from overlays (portals) are not ours.
  const onListKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Escape' || e.defaultPrevented || !hasDetail || staysOpen || isTyping(e.target)) return;
    if (!(e.target instanceof Node) || !e.currentTarget.contains(e.target)) return;
    e.preventDefault();
    close();
  };
  const onDetailKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Escape' || e.defaultPrevented || focused || isTyping(e.target)) return;
    if (!(e.target instanceof Node) || !e.currentTarget.contains(e.target)) return;
    e.preventDefault();
    // Fill mode goes back to the row only while the list shows beside the detail; with the list
    // hidden (`\`, or one pane when both pane minimums do not fit) there is no row to go to, so Esc closes, as in side mode.
    const list = listRef.current;
    const listShown = mode === 'fill' && !listHidden && list !== null && getComputedStyle(list).display !== 'none';
    if (listShown || staysOpen) focusActiveRow();
    else {
      close();
      requestAnimationFrame(focusActiveRow);
    }
  };

  const parentPlace = useEmptyPlace();
  const listPane = useMemo<ListPane>(
    () => ({ list: true, ...(mode === 'fill' ? (hasDetail ? { presentation: 'list', rail: true } : stacked ? { rail: true } : {}) : hasDetail ? { follow } : {}) }),
    [mode, hasDetail, stacked, follow],
  );
  // A rail does not hold the questions: beside a detail the rows get the pane, and a FaqLink in the detail opens its
  // peek. A hash that targets them still draws them, so the link lands.
  const hash = useLocationHash();
  const faqShown = faq && (mode !== 'fill' || !hasDetail || isFaqHash(hash));
  const faqAsked = isFaqHash(hash);
  const detailPane = useMemo<DetailPane>(() => ({ mode, onePane: stacked, listHidden, toggleList, close, closable: closeDetail, stays: detailStays }), [mode, stacked, listHidden, toggleList, close, closeDetail, detailStays]);
  const title = typeof header?.title === 'string' ? header.title : undefined;
  const compact = mode === 'fill' && hasDetail;
  const strip = listHidden && !stacked && !focused && listStrip ? listStrip : null;

  return (
    <div
      className={cx(s.page, s[mode], hasDetail && s.hasDetail, listHidden && s.listHidden, detailAt === 'replace' && s.replace, detailStays && s.stays, strip !== null && s.hasStrip, focused && hasDetail && s.alone, className)}
      data-detail-at={detailAt === 'replace' ? 'replace' : undefined}
      data-detail-alone={focused && hasDetail ? '' : undefined}
      style={{ ['--ld-list-w' as string]: `${listW}px`, ['--ld-insp-w' as string]: `${inspW}px` }}
    >
      {header && (
        <div className={s.header}>
          <PageHeader {...header} size={compact ? 'sm' : header.size} primaryAsFab={!hasDetail && header.primaryAsFab !== false} primaryQuiet={header.primaryQuiet} tabsFollow={header.tabsFollow ?? views !== undefined} />
        </div>
      )}
      {views && <ViewStrip views={views} className={cx(s.views, viewsBelongToList && s.viewsOfList)} />}
      {banner && <div className={cx(lay.noticeStack, s.banner)}>{banner}</div>}
      <div ref={splitRef} className={s.split}>
        <ListPaneContext.Provider value={listPane}>
          {/* Esc inside the list clears the selection; the rows own every other key. */}
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
          <section ref={listRef} className={cx(s.list, emptyAsFrame && s.listEmptyAsFrame)} aria-label={title} onKeyDown={onListKey}>
            {toolbar && <div className={cx(lay.noticeStack, s.listToolbar)}>{toolbar}</div>}
            {/* A location naming the questions: the rows give way (faqAsked, the CSS), so the question lands and stays in view
                however long the rows take to arrive. */}
            <div className={cx(s.listBody, faqAsked && s.faqAsked)}>
              <EmptyPlace place={emptyAsFrame ? 'frame' : parentPlace}>
                <StateBody state={state} empty={empty} primary={undefined}>
                  {list}
                </StateBody>
              </EmptyPlace>
              {faqShown && (
                <div className={s.listFaq}>
                  <Faq faq={faq} titleLevel={3} />
                </div>
              )}
            </div>
          </section>
        </ListPaneContext.Provider>
        {strip !== null && (
          <nav className={s.strip} data-list-strip="" aria-label={title ?? t('listDetail.backToList')}>
            <PaneStrip {...strip} />
          </nav>
        )}
        {/* One place in the tree for both states, so the grip keeps the keyboard when it is pressed. */}
        {hasDetail && mode === 'fill' && detailAt !== 'replace' && !focused && (
          <div className={cx(sep.edge, s.handle)} data-pane-edge="">
            {!listHidden && <PaneSeparator value={listShown} range={listDrawRange} onChange={setListW} dir={1} label={t('listDetail.resize')} />}
            <PaneGrip
              key="grip"
              label={listHidden ? t('listDetail.showList') : t('listDetail.hideList')}
              shortcut="\"
              folded={listHidden}
              onToggle={toggleList}
              dir={1}
              value={listShown}
              range={listDrawRange}
              onChange={setListW}
            />
          </div>
        )}
        {hasDetail && mode === 'side' && <PaneSeparator className={s.handle} value={inspShown} range={inspRange} onChange={setInspW} dir={-1} label={t('listDetail.resizeInspector')} />}
        {hasDetail && (
          <DetailPaneContext.Provider value={detailPane}>
            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
            <section ref={detailRef} className={s.detail} aria-label={t('listDetail.detail')} onKeyDown={onDetailKey}>
              <div className={s.detailScroll} data-detail-scroll="">
                <div className={s.back}>
                  <Button variant="ghost" size="sm" icon="chevron-left" onPress={close}>
                    {title ?? t('listDetail.backToList')}
                  </Button>
                </div>
                {detail}
              </div>
              {detailFooter && <footer className={s.detailFooter} data-hub-sticky-foot="">{detailFooter}</footer>}
            </section>
          </DetailPaneContext.Provider>
        )}
      </div>
    </div>
  );
}

/** Less than this hidden under the visual viewport is browser chrome, not a keyboard. */
const KEYBOARD_MIN = 120;

export interface DetailHeaderProps {
  /** Title shown above the content. */
  title: ReactNode;
  /** What a name says on hover, keyboard focus and a tap (PageHeader's). */
  titleFacts?: PageHeaderProps['titleFacts'];
  /** The title is a sentence (a message's subject): it takes the lines it needs and is never cut. A name stays one line. */
  titleWraps?: boolean;
  /** A mark that belongs WITH the name (a computer's colour mark, an avatar): drawn before the title on its line,
   *  centred on it, and kept beside it when the header stacks. Not a status (that is `status`) and not a control row. */
  leading?: ReactNode;
  /** Status pills (or a count) next to the title, spaced like the page header's meta. */
  status?: ReactNode;
  /** 1-3 meta chips (server, realm, project), each a link. */
  meta?: ReactNode;
  /** Primary plus up to 2 buttons, primary last. */
  actions?: ReactNode;
  /** Icon buttons that stay on every tab of a detail (Settings), drawn right before the ⋯. Under 600 px they share the
   *  name's row with it, so the header needs no line for them. */
  tools?: ReactNode;
  /** Everything else, in the ⋯ menu: the header's end, before the pane control (Close stays the last
   * control, as a Drawer's ×), drawn as the bordered three-dot button (3:1 or more on every ground, WCAG 1.4.11): it
   * holds the irreversible actions (Delete, Remove, Copy with a new secret), so it is never a ghost. */
  menu?: readonly MenuEntry[];
  /** The ⋯ menu's name ("Actions for atlas"); defaults to "More actions". */
  menuLabel?: string;
  /** The computer's colour: a 4 px band at the header's top edge, inside the header so the measured sticky height
   * includes it. Normalised here (a raw value never reaches a style); a missing or invalid colour draws nothing. Below
   * 600 px the header scrolls away, so the band is hidden and DetailPage's tab bar carries it instead. */
  accent?: string;
  /** Ends the header in a hairline (a detail whose body starts right under it, with no tab or view strip). */
  ruled?: boolean;
  /** Extra class for the component root. */
  className?: string;
}

/** Below this many px a detail's name is squeezed: the header stacks instead (name on its own line, actions under it). */
const DETAIL_TITLE_FLOOR = 200;
const detailHeadTitle = titledRowNeed(DETAIL_TITLE_FLOOR);
/** A chip wider than the title column runs under the actions without widening the row, which no scroll width sees: the
 * row lacks what the widest chip lacks, so the actions drop below the chips instead of painting over them. */
const detailHeadNeed = (el: HTMLElement): number => {
  const meta = el.querySelector<HTMLElement>(`.${s.detailMeta}`);
  const widest = meta ? Math.max(0, ...[...meta.children].map((c) => c.getBoundingClientRect().width)) : 0;
  return detailHeadTitle(el) + Math.max(0, Math.ceil(widest) - (meta?.clientWidth ?? 0));
};

/**
 * Tells the tab strip under a detail header how far down to stick: the header's height while it sticks, 0 while it
 * scrolls away (a phone pane, or a page that unsticks it). Written as --detail-head-live on the header's parent, the
 * box its tab strip sits in, and followed as the header wraps, stacks or changes height (a fixed
 * offset left a gap or an overlap).
 */
function useStickyHeight(ref: RefObject<HTMLElement | null>): void {
  // The value this header wrote last: cleanup removes only that, and gives back what the parent had before.
  const wrote = useRef<{ host: HTMLElement; value: string; before: string } | null>(null);
  const put = useCallback(() => {
    const el = ref.current;
    const host = el?.parentElement;
    if (!el || !host) return;
    const value = `${getComputedStyle(el).position === 'sticky' ? el.offsetHeight : 0}px`;
    if (wrote.current?.host !== host) wrote.current = { host, value, before: host.style.getPropertyValue('--detail-head-live') };
    wrote.current.value = value;
    if (host.style.getPropertyValue('--detail-head-live') !== value) host.style.setProperty('--detail-head-live', value);
  }, [ref]);
  // After every commit: a header that stacked, or changed position by a class alone (no box resized), is read again.
  useLayoutEffect(() => put());
  useLayoutEffect(() => {
    const el = ref.current;
    const host = el?.parentElement;
    if (!el || !host) return;
    const stops: Array<() => void> = [];
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(put);
      ro.observe(el);
      // The pane crossing a width where the header stops sticking changes its position, not always its size.
      ro.observe(host);
      stops.push(() => ro.disconnect());
    } else {
      window.addEventListener('resize', put);
      stops.push(() => window.removeEventListener('resize', put));
    }
    return () => {
      stops.forEach((stop) => stop());
      const w = wrote.current;
      wrote.current = null;
      // Another header may have written since: its value stays.
      if (!w || w.host.style.getPropertyValue('--detail-head-live') !== w.value) return;
      if (w.before) w.host.style.setProperty('--detail-head-live', w.before);
      else w.host.style.removeProperty('--detail-head-live');
    };
  }, [ref, put]);
}

/** The 64 px header of a detail: name, status, meta chips, actions, then the
 * pane control: × in a side-mode inspector, and in a fill-mode pane whose page asks for it (closeDetail). It fits its own
 * width, not the page's: when the actions leave the name less than DETAIL_TITLE_FLOOR (or the
 * row overflows), the name takes its own line and wraps, and the actions go to the line below. */
export function DetailHeader({ title, titleFacts, titleWraps, leading, status, meta, actions, tools, menu, menuLabel, accent, ruled, className }: DetailHeaderProps) {
  const t = useStrings(kitStrings);
  const pane = useDetailPane();
  const ref = useRef<HTMLElement>(null);
  const stacked = useRowFit(ref, 1, typeof title === 'string' ? title : '', true, detailHeadNeed, rowContentSig) === 1;
  const [anchor, narrow] = useContentNarrow(XS_PX);
  useStickyHeight(ref);
  const band = computerColor({ color: accent });
  // The end group (⋯, pane control): drawn only with a control in it (one pane draws no pane control). On a wrapped
  // header (stacked, or under 600 px) it keeps the name row and the page's buttons go below, so it comes first in the
  // DOM there too and Tab follows what is seen; on one line it ends the header.
  // Folding the list is the grip's between the panes (PaneGrip), no button here.
  const paneCtl = pane && !pane.onePane && !pane.stays && (pane.mode === 'side' || pane.closable);
  const end =
    paneCtl || (menu && menu.length > 0) || tools ? (
      <div className={s.detailEnd} data-detail-end="">
        {tools}
        {menu && menu.length > 0 && <ActionMenu items={menu} label={menuLabel} />}
        {paneCtl && pane.mode === 'fill' && pane.closable && <IconButton className={s.paneCtl} icon="x" label={t('listDetail.close')} onPress={pane.close} />}
        {paneCtl && pane.mode === 'side' && <IconButton className={s.paneCtl} icon="x" label={t('listDetail.close')} onPress={pane.close} shortcut="Esc" />}
      </div>
    ) : null;
  const wrapped = stacked || narrow;
  // Under 600 px (narrow) the name has its line to itself and the state starts the meta line, so every phone
  // header reads the same: name, then state and facts on one quiet line. The meta's own tags and pills are drawn
  // plain there (data-quiet-tags, Display.module.css); the state keeps its pill. With `tools` on the name's row the line
  // comes after them, at the header's whole width: seen and tabbed in one order.
  const metaBelow = narrow && Boolean(tools);
  const metaLine =
    meta || (narrow && status) ? (
      <div className={s.detailMeta}>
        {narrow && status && <span className={s.detailStatus}>{status}</span>}
        {meta && (narrow ? <span className={s.detailMetaItems} data-quiet-tags="">{meta}</span> : meta)}
      </div>
    ) : null;
  return (
    <header
      ref={(el) => {
        ref.current = el;
        anchor(el);
      }}
      className={cx(s.detailHeader, stacked && s.detailStacked, narrow && s.detailNarrow, ruled && s.detailRuled, className)}
      data-acts=""
      data-ruled={ruled ? '' : undefined}
      data-tools={tools ? '' : undefined}
    >
      {band && <span className={s.detailAccent} aria-hidden="true" data-detail-accent={band} style={{ ['--computer' as string]: band }} />}
      <div className={s.detailTitles}>
        <div className={s.detailTitleLine}>
          {leading && (
            <span className={s.detailLeading} data-detail-leading="">
              {leading}
            </span>
          )}
          <h2 className={cx(s.detailTitle, titleWraps && s.detailTitleWraps)} dir={latinDir(title)} tabIndex={-1} data-hub-title="">
            <TitleText title={title} facts={titleFacts} />
          </h2>
          {status && !narrow && <span className={s.detailStatus}>{status}</span>}
        </div>
        {!metaBelow && metaLine}
      </div>
      {wrapped && end}
      {metaBelow && metaLine}
      {actions && <div className={s.detailActions}>{actions}</div>}
      {!wrapped && end}
    </header>
  );
}

/** A detail's body inside a ListDetail pane: starts at the pane's inset, the same as the DetailHeader and tab strip
 * above it, so a page never pads its own. Kit parts inside it start flush. Its headings sit under the pane title (the
 * DetailHeader h2), so a section in it is an h3. */
export function DetailBody({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div className={cx(s.detailBody, className)} data-parts="" data-acts="">
      <HeadingBelow level={2}>{children}</HeadingBelow>
    </div>
  );
}

export interface DetailFooterProps {
  /** What to know before acting (a balance short, a limit): a full-width line above the actions, never squeezed beside them. */
  notice?: ReactNode;
  /** The footer's own content (a reply box's status line, its banners and its field): whole lines under the notice and
   *  above the actions, one column at the footer's full width, never squeezed beside the buttons. The actions (Send)
   *  stay the footer's `children`. */
  body?: ReactNode;
  /** The actions, primary last; they wrap, and each takes its own line in a narrow pane. None (a footer that only says
   *  why nothing can be done here) draws no action row. */
  children?: ReactNode;
  /** One reversible action (Pause) at the start edge, at its own width: its box never moves or resizes when the buttons
   *  after it change (Check again giving way to Edit, labels of other widths), so a second tap on a button that was just
   *  replaced never lands on it. Shown off, not left out, while it cannot act. */
  start?: ReactNode;
}

/** The parts of a detail footer: pass it as ListDetailPage's `detailFooter` or DetailPage's `footer`. */
export function DetailFooter({ notice, body, start, children }: DetailFooterProps) {
  const hasActions = Children.toArray(children).length > 0 || (start !== undefined && start !== null && start !== false);
  return (
    <div className={s.footerParts}>
      {notice && <div className={s.footerNotice}>{notice}</div>}
      {body !== undefined && body !== null && body !== false && <div className={s.footerBody}>{body}</div>}
      {hasActions && (
        <div className={s.footerActions} data-acts="">
          {start !== undefined && start !== null && start !== false && <div className={s.footerStart}>{start}</div>}
          {children}
        </div>
      )}
    </div>
  );
}
