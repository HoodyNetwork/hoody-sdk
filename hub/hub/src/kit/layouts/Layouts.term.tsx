import { selectFaq } from './faq.pure';
import { arrangedVariant, keepSlot, orderItems, slotOrder } from './annotate';
// Page layouts in the terminal. The same props and decisions as Layouts.tsx; the drawing is cells:
// - One scroll owner per region (termScroll.PageBody): a page's header (and a sticky footer: a save bar, a wizard's
//   footer, a detail's actions) stays put, the body scrolls by wheel and PageUp/PageDown/Home/End, and its position is
//   kept per route across navigation. A TablePage without questions does not scroll as a whole: its table scrolls.
// - Layout decisions read the width of the layout's own box (useBoxSize), not the terminal's: breakpoints in
//   termBreaks.ts (rails and summaries beside the body from a width, dashboard tracks by how many cards fit).
// - Cards are bordered boxes; a tone colours the frame and puts a mark before the title, so it reads in mono.
// - A computer's accent colour (DetailPage `accent`) is not drawn: the palette is tokens only.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type * as Web from './Layouts';
import { Button } from '../controls/Button';
import { Disclosure } from '../controls/Disclosure';
import { Link } from '../controls/Link';
import { useLocationHash, usePathname, useSearchParam } from '../nav';
import { ActionMenu } from '../overlays/Overlays';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import { Box, PaneSize, Scroll, Text, useBoxSize, useFocusControl, useFocusable, type Key } from '../../term/prim';
import { TAB_MORE_CELLS, tabWindow } from '../controls/Tabs.pure';
import type { BoxRenderable } from '../../term/prim/otui';
import { TableHome } from '../../term/prim/TableHome';
import { Skeleton } from '../states/States';
import { StateBody } from './anatomy/StateBody';
import { TermSection } from './anatomy/termSection';
import { Faq } from './Faq';
import { DetailHeader } from './ListDetailPage';
import { DetailStickCtx } from '../../term/jsx/sticky';
import { PageHeader, PrimaryButton } from './PageHeader';
import { useDetailPane } from './pane';
import { ASIDE_COLS, ASIDE_W, CAPPED_PAGE_COLS, CONTENT_MAX_COLS, FORM_MAX_COLS, SETTINGS_RAIL_COLS, SETTINGS_RAIL_W, SHORT_ROWS, WIZARD_STEPS_COLS, dashTracks } from './termBreaks';
import { Inline, QuestionsLast, say, useFocusSem, useTermSize, PageBlock } from './termParts';
import { PageBody, revealAnchor, type ScrollOwner } from './termScroll';
import { TabStrip } from './termTabs';
import { ViewStrip } from './views';
import { useWizardStep as useStep } from './wizardStep';
import { CardFrame, Measure, useCardFramed, focusInk, useHoverFill, TabRule, TabFace, tabFaceCells, GLYPH, TAB_LEAD_CELLS, tabUnder } from '@term/kit';
import { registerList } from '@term/prim';

export type { PageLoadingProps, PanelProps, CardTone, CanvasPageProps, TablePageProps, DetailTab, DetailPageProps, SettingsSection, SettingsPageProps, DashboardPageProps, WidgetProps, WizardStep, WizardPageProps, TileProps, WizardStepOptions, WizardFooterProps } from './Layouts';
export { SettingRow } from '../forms/SettingRow';

/** The route a page's scroll position is kept under. */
const useKeepKey = (): string => usePathname();
/** Rows between stacked parts: none on a short terminal. */
const useGapRows = (): number => (useTermSize().height >= SHORT_ROWS ? 1 : 0);

const TONE_MARK: Record<Web.CardTone, string> = { default: '', warn: '!', danger: '✗' };
const TONE_LINE = { default: 'line', warn: 'warn', danger: 'danger' } as const;

// ── Panel, Section ───────────────────────────────────────────────────────────────────────

/** A card's tone as CardFrame takes it. */
const cardTone = (tone: 'default' | 'warn' | 'danger'): 'warn' | 'danger' | undefined => (tone === 'default' ? undefined : tone);

// A card (kit CardFrame): the title in the top border, the actions at its end; a titled rule on a narrow pane or
// inside another card. A warn or danger card puts its tone's mark before the title (reads in mono).
export const Panel: typeof Web.Panel = ({ title, description, actions, flush, tone = 'default', notice, children }) => (
  <CardFrame tone={cardTone(tone)} padX={flush ? 0 : 1}
    title={title || tone !== 'default' ? (
      <>
        {tone !== 'default' && <Text colour={TONE_LINE[tone]} bold shrink={0}>{TONE_MARK[tone]}</Text>}
        {title ? <Box shrink={1} sem={{ role: 'heading', level: 2, ...(typeof title === 'string' ? { name: title } : {}) }}>{say(title, { bold: true, truncate: true })}</Box> : null}
      </>
    ) : undefined}
    end={actions || undefined}>
    {description !== undefined && description !== null && <Box padX={flush ? 1 : 0}><Measure><Inline>{description}</Inline></Measure></Box>}
    {children}
    {notice && <Box padX={flush ? 1 : 0}><Inline>{notice}</Inline></Box>}
  </CardFrame>
);

/** Terminal Section — group a heading, actions and body content. */
export const Section: typeof Web.Section = ({ title, description, actions, children }) => {
  const gap = useGapRows();
  return (
    <Box dir="column" shrink={0} pad={gap ? { bottom: 1 } : undefined}>
      <Box dir="row" wrap gapX={2} justify="between">{title ? <Box sem={{ role: 'heading', level: 3, ...(typeof title === 'string' ? { name: title } : {}) }}>{say(title, { bold: true })}</Box> : null}{actions && <Box dir="row" gap={2}>{actions}</Box>}</Box>
      {description !== undefined && description !== null && <Inline>{description}</Inline>}
      {children}
    </Box>
  );
};

// ── PageFrame, CanvasPage, TablePage ────────────────────────────────────────────────────

/** A capped page's content: the web's `.capped` width (termBreaks CONTENT_MAX_COLS) at the start edge. The scroll owner
 * around it keeps the pane's whole width, so its scrollbar stays at the pane's end edge on a big screen. */
const Capped = ({ children }: { children: ReactNode }) => <Box dir="column" shrink={0} maxWidth={CONTENT_MAX_COLS}>{children}</Box>;

/** A custom page's root: the page gutter, and the page scrolls as one document (the web's #hub-main). */
export const PageFrame: typeof Web.PageFrame = ({ children, capped }) => {
  const keep = useKeepKey();
  return (
    <PageBody keep={keep} padX={1}>{capped ? <Capped>{children}</Capped> : children}</PageBody>
  );
};

/** A page that is not there yet: its header stays (with its tab strip, when known), and the loading lines stand
 *  where its content will be. */
export const PageLoading: typeof Web.PageLoading = ({ title, subtitle, tabs, variant = 'detail', rows = 8 }) => (
  <PageFrame>
    <PageHeader title={title} {...(subtitle !== undefined ? { subtitle } : {})} {...(tabs !== undefined ? { tabsFollow: true } : {})} />
    {tabs}
    <Skeleton variant={variant} rows={rows} />
  </PageFrame>
);

/** A canvas page: no header row, no padding; its children fill the content area and draw their own controls. The
 * title is the shell's (the top bar names the page), as the web's is a hidden h1. */
// The web names the page with a visually hidden h1 (the canvas draws its own controls): here a heading with no rows.
export const CanvasPage: typeof Web.CanvasPage = ({ title, children }) => (
  <Box dir="column" grow={1} minHeight={0}>
    <Box height={0} sem={{ role: 'heading', level: 1, name: title }} />
    {children}
  </Box>
);

/** Terminal TablePage — place a table and its controls beneath a page header. */
export const TablePage: typeof Web.TablePage = ({ header, views, notice: givenNotice, stats: givenStats, children: givenChildren, faq: givenFaq, arrangement, blocks }) => {
  // A theme's arrangement leaves slots out as on the web (annotate.ts).
  const notice = keepSlot(givenNotice, 'notice', arrangement, blocks);
  const stats = keepSlot(givenStats, 'stats', arrangement, blocks);
  const children = keepSlot(givenChildren, 'children', arrangement, blocks);
  const faq = keepSlot(givenFaq, 'faq', arrangement, blocks);
  const keep = useKeepKey();
  const rows = (
    <>
      {notice}
      {stats && <PageBlock>{stats}</PageBlock>}
      {/* The page's own table: it takes the first focus even with questions under it (↓ moves its rows at once). */}
      <Box dir="column" grow={faq ? 0 : 1} minHeight={0} shrink={faq ? 0 : 1}><TableHome>{children}</TableHome></Box>
    </>
  );
  return (
    <Box dir="column" grow={1} padX={1} minHeight={0}>
      {/* The page's view switch closes the header, as on the web (no gap row between them). */}
      <PageHeader {...header} tabsFollow={header.tabsFollow ?? views !== undefined} />
      {views && <PageBlock><ViewStrip views={views} /></PageBlock>}
      {/* With questions the page scrolls as one document, the table growing with its rows (the web's rule); the
          questions end it. */}
      {faq ? <PageBody keep={keep}><QuestionsLast faq={<Faq faq={faq} titleLevel={2} />}>{rows}</QuestionsLast></PageBody> : rows}
    </Box>
  );
};

// ── DetailPage ──────────────────────────────────────────────────────────────────────────

function DetailGrid({ aside, state, empty, children }: { aside?: ReactNode; state?: Web.DetailPageProps['state']; empty?: Web.DetailPageProps['empty']; children: ReactNode }) {
  const [size, onSize] = useBoxSize();
  const beside = aside !== undefined && (size?.width ?? 0) >= ASIDE_COLS;
  const main = (
    <Box dir="column" grow={1} shrink={1} minWidth={0} gap={0}>
      <StateBody state={state} empty={empty} primary={undefined}>{children}</StateBody>
    </Box>
  );
  return (
    <Box dir={beside ? 'row' : 'column'} gap={beside ? 2 : 0} onSize={onSize} shrink={0}>
      {/* Facts rail: beside the main column on the end side when there is room; above it otherwise (the web's order). */}
      {aside !== undefined && !beside && <Box dir="column" shrink={0}>{aside}</Box>}
      {main}
      {aside !== undefined && beside && <Box dir="column" width={ASIDE_W} shrink={0}>{aside}</Box>}
    </Box>
  );
}

/** The least body rows a DetailPage keeps between its pinned head and footer; below it the head scrolls with the body. */
const BODY_MIN_ROWS = 4;

/** Terminal DetailPage — organise a record, its sections and an optional facts rail. */
export const DetailPage = (<K extends string = string>({ header, views, banner: givenBanner, notice: givenNotice, tabs: givenTabs, tabParam = 'tab', aside: givenAside, menu, menuLabel, footer: givenFooter, faq: givenQuestions, onSelectQuestions, state, empty, children: givenChildren, arrangement, blocks }: Web.DetailPageProps<K>) => {
  // A theme's arrangement orders the tabs and leaves slots out as on the web (annotate.ts).
  const banner = keepSlot(givenBanner, 'banner', arrangement, blocks);
  const notice = keepSlot(givenNotice, 'notice', arrangement, blocks);
  const aside = keepSlot(givenAside, 'aside', arrangement, blocks);
  const footer = keepSlot(givenFooter, 'footer', arrangement, blocks);
  const questions = keepSlot(givenQuestions, 'faq', arrangement, blocks);
  const children = keepSlot(givenChildren, 'children', arrangement, blocks);
  // Keyed on the tab order, not the arrangement object (a page may hand a new one on every render).
  const tabOrder = slotOrder(arrangement, 'tabs');
  const tabs = useMemo(() => orderItems(givenTabs, tabOrder), [givenTabs, tabOrder]);
  const faq = selectFaq(questions, onSelectQuestions);
  const pane = useDetailPane();
  const keep = useKeepKey();
  const [tabValue, setTab] = useSearchParam(tabParam);
  const open = tabs?.find((x) => x.id === tabValue) ?? tabs?.[0];
  const grid = (main: ReactNode) => <DetailGrid aside={aside} state={state} empty={empty}>{main}</DetailGrid>;
  const strip = tabs && tabs.length > 0 && (
    <TabStrip items={tabs.map(({ id, label, badge }) => ({ id, label, badge }))} value={open?.id}
      onChange={(id) => setTab(id === tabs[0]?.id ? undefined : id, { replace: true })} />
  );
  const content = tabs ? grid(open?.content) : grid(children);
  const cap = pane ? undefined : CONTENT_MAX_COLS;
  // A short region (support's thread at 60x20: a 3-line title and a reply box of 8-14 rows in a 13-row pane) left the
  // body one row between a pinned head and a pinned footer, and they overdrew it. The web's pane scrolls as one, header
  // included, with only the footer sticky. Here, when pinning both would leave the body fewer than BODY_MIN_ROWS rows,
  // the head scrolls with the body and the footer keeps at most the rest (it scrolls inside itself past that). The
  // footer is a Scroll at every size, so its contents (a reply draft, a send's outcome) are never remounted by the
  // switch; the head holds no state. Decided from measured heights (the head's laid out in either place, the footer's
  // content), each the same or taller once short, so the decision cannot flip back and forth.
  const [region, onRegion] = useBoxSize();
  const [top, onTop] = useBoxSize();
  const [foot, onFoot] = useBoxSize();
  const footH = footer ? (foot?.height ?? 0) + 1 : 0;
  const short = region !== null && region.height - (top?.height ?? 0) - footH < BODY_MIN_ROWS;
  const more = menu?.length ? <ActionMenu items={menu} label={menuLabel} /> : undefined;
  const head = pane ? (
    <DetailHeader
      title={header.title}
      status={header.meta}
      meta={header.subtitle}
      actions={header.primary ? <>{header.search}{header.actions}{more}<PrimaryButton action={header.primary} quiet={header.primaryQuiet} /></> : header.search ? <>{header.search}{header.actions}</> : header.actions}
      menu={header.primary ? undefined : menu}
      menuLabel={menuLabel}
    />
  ) : (
    <PageHeader {...header} menu={more} />
  );
  // A page of its own stops at the web's content cap (a pane takes the room its split gives); the body's scroll owner
  // keeps the whole width. The tab bar stays put (the web's sticky tabs); the open tab's body scrolls under it.
  const topBox = (
    <Box dir="column" shrink={0} maxWidth={cap} onSize={onTop}>
      {head}
      {/* One blank row closes the strip, or the banner and notice under it when there are any (never a blank between
          the strip's rule and a banner). */}
      {views && (banner || notice ? <ViewStrip views={views} /> : <PageBlock><ViewStrip views={views} /></PageBlock>)}
      {(banner || notice) && <PageBlock>{banner}{notice}</PageBlock>}
      {strip}
    </Box>
  );
  const body = pane ? content : <Capped>{content}</Capped>;
  // A DetailPage pins its own head (and moves it into the scroll when short): its DetailHeader and tab strip never stick
  // inside the pane's scroll as a bare DetailHeader does.
  return (
    <DetailStickCtx.Provider value={null}>
    <Box dir="column" grow={1} minHeight={0} padX={pane ? 0 : 1} onSize={onRegion}>
      {!short && topBox}
      <PageBody keep={`${keep}#${open?.id ?? ''}`}>
        <QuestionsLast faq={faq && (pane ? <Faq faq={faq} titleLevel={3} /> : <Capped><Faq faq={faq} titleLevel={2} /></Capped>)}>
          {short && topBox}{body}
        </QuestionsLast>
      </PageBody>
      {footer && (
        // The rule is on a Box around the Scroll: an unsized Scroll is capped to its content's height, and a border of
        // its own would take that last row (the reply box's Send).
        <Box dir="column" shrink={0} border={['top']} borderColour="line" maxWidth={cap}>
          <Scroll shrink={0} followFocus {...(short && region ? { maxHeight: Math.max(1, region.height - BODY_MIN_ROWS - 1) } : {})}>
            <Box dir="row" shrink={0} wrap gapX={2} onSize={onFoot}>{footer}</Box>
          </Scroll>
        </Box>
      )}
    </Box>
    </DetailStickCtx.Provider>
  );
}) as typeof Web.DetailPage;

// ── SettingsPage ────────────────────────────────────────────────────────────────────────

/** How long a section says "here" on the web; in a terminal the jumped-to section's frame is lit until the next jump. */
export const HERE_MS: typeof Web.HERE_MS = 1200;
/** No DOM mark to clear: the "here" mark is the current section's frame (SettingsPage state). */
export const clearSectionHere: typeof Web.clearSectionHere = () => {};
/** The web scrolls an element; here sections are anchors in the page's scroll owner: an element argument cannot name
 * one, so this does nothing. Terminal code jumps with SettingsPage's menu or `?section=` (which it follows). */
export const scrollSettingsSection: typeof Web.scrollSettingsSection = () => {};

const FAQ_SECTION = 'faq';
/** A row-less mark at the top of the scrolling sections: revealing it brings the page back to its top. Not an
 *  anchorOf() id, so no section id can take it. */
const TOP_ANCHOR = 'hub-settings-top';
const anchorOf = (id: string): string => `hub-set-${id}`;

/** One entry of a section menu: Tab reaches the current one (the web's roving tabindex); j/k and the arrows walk. */
function MenuEntry({ title, current, onPress, onWalk, register, strip }: { title: string; current: boolean; onPress: () => void; onWalk: (step: 1 | -1) => void; register: (f: (() => void) | null) => void; strip?: boolean }): ReactNode {
  const f = useFocusable({
    // Tab reaches the current entry only (roving tab stop); the others take keys once focused (j/k, a press).
    tabStop: current,
    onKey: (k: Key) => {
      if (k.name === 'return' || k.name === 'space') { onPress(); return true; }
      if (k.ctrl || k.meta) return false;
      if (k.name === 'j' || k.name === 'down' || k.name === 'right') { onWalk(1); return true; }
      if (k.name === 'k' || k.name === 'up' || k.name === 'left') { onWalk(-1); return true; }
      return false;
    },
  });
  register(f.focus);
  const ref = useFocusSem(f, { role: 'button', name: title, ...(current ? { current: true } : {}) });
  const hover = useHoverFill(false, f.focused);
  return (
    <Box dir="row" boxRef={ref} shrink={0} {...hover} onPress={() => { f.focus(); onPress(); }}>
      {strip
        // The strip is a row of tabs (the shown section over the heavy run of the rule); the rail marks its current entry.
        ? <TabFace label={title} open={current} focused={f.focused} />
        : <Text truncate colour={current ? 'ink' : 'muted'} bold={current} {...focusInk(f.focused)}>{current ? GLYPH.current : ' '}{title} </Text>}
    </Box>
  );
}

/** Terminal SettingsPage — organise settings sections and their navigation. */
export const SettingsPage = (<K extends string = string>({ header, views, notice: givenNotice, sections: given, summary: givenSummary, footer: givenFooter, faq: givenFaq, sectionParam = 'section', nav: givenNav = 'rail', arrangement, blocks }: Web.SettingsPageProps<K>) => {
  const t = useStrings(kitStrings);
  // A theme's arrangement orders and leaves out sections, picks the nav and leaves slots out, as on the web (annotate.ts).
  const notice = keepSlot(givenNotice, 'notice', arrangement, blocks);
  const summary = keepSlot(givenSummary, 'summary', arrangement, blocks);
  const footer = keepSlot(givenFooter, 'footer', arrangement, blocks);
  const faq = keepSlot(givenFaq, 'faq', arrangement, blocks);
  const navMode = arrangedVariant(arrangement, ['rail', 'strip'] as const) ?? givenNav;
  const order = slotOrder(arrangement, 'sections');
  // A hidden section is left out of the page and its rail, as on the web.
  const sections = useMemo(() => (orderItems(given, order) ?? given).filter((x) => !x.hidden), [given, order]);
  const keep = useKeepKey();
  const gap = useGapRows();
  const [size, onSize] = useBoxSize();
  const width = size?.width ?? 0;
  const [at, setCurrent] = useSearchParam(sectionParam);
  // The section the link names, or the one that holds the place it names (`also`, `more`), as on the web.
  const current = sections.find((x) => at !== undefined && x.id !== at && (x.also?.includes(at) || x.more?.some((m) => m.id === at)))?.id ?? at;
  const entries = useMemo<readonly { id: string; title: string }[]>(
    () => (faq ? [...sections, { id: FAQ_SECTION, title: t('faq.title') }] : sections),
    [sections, faq, t],
  );
  const [active, setActive] = useState<string | undefined>(undefined);
  // Always one of the entries (as on the web): a link naming no section leaves the first one current.
  const isEntry = (id: string | undefined): id is string => id !== undefined && entries.some((x) => x.id === id);
  const shown = isEntry(active) ? active : isEntry(current) ? current : entries[0]?.id;
  const focusers = useRef(new Map<string, () => void>());
  // A jump's own scroll is not reading: the spy waits until it has settled.
  const quietUntil = useRef(0);
  // The questions are one closed row until they are asked for: the menu's entry and a link that names them open them,
  // walking past the entry with j and k does not (as on the web). `walkedTo`: the section a walk writes to the address,
  // until the address names another.
  const [faqAsked, setFaqAsked] = useState(0);
  const walkedTo = useRef<string | undefined>(undefined);
  const jump = (id: string, focusEntry: boolean, walking = false) => {
    quietUntil.current = Date.now() + 250;
    setActive(id);
    walkedTo.current = walking ? id : undefined;
    if (id === FAQ_SECTION && !walking) setFaqAsked((n) => n + 1);
    revealAnchor(anchorOf(id));
    setCurrent(id === entries[0]?.id ? undefined : id, { replace: true, keepScroll: true });
    if (focusEntry) setTimeout(() => focusers.current.get(id)?.(), 0);
  };
  const walk = (step: 1 | -1) => {
    const i = entries.findIndex((x) => x.id === shown);
    const next = entries[Math.min(entries.length - 1, Math.max(0, i + step))];
    if (next && next.id !== shown) jump(next.id, true, true);
  };
  // A deep link (or a later ?section= written by the page) brings its section into view once it is laid out; one that
  // names a part of a card (`more`) brings the part, while the menu marks the card.
  const place = at !== undefined && sections.some((x) => x.id === current && x.more?.some((m) => m.id === at)) ? at : current;
  const handled = useRef<{ card: string; place: string } | undefined>(undefined);
  useEffect(() => {
    if (walkedTo.current !== current) walkedTo.current = undefined;
    if (!current || !place) { handled.current = undefined; return; }
    if (handled.current?.card === current && handled.current.place === place) return;
    handled.current = { card: current, place };
    quietUntil.current = Date.now() + 250;
    setActive(current);
    if (current === FAQ_SECTION && walkedTo.current !== current) setFaqAsked((n) => n + 1);
    // A part that is not drawn (its card is folded, or shows its state instead) leaves the link at the card.
    const id = setTimeout(() => { if (!revealAnchor(anchorOf(place))) revealAnchor(anchorOf(current)); }, 0);
    return () => clearTimeout(id);
  }, [current, place]);
  // A revealed linked section that leaves the page (a loading placeholder whose read fails, so the page draws no
  // sections) sends the page to its top, as a link that names nothing does. The scroll position never depends on
  // whether the reveal or the failure comes first.
  const linkedGone = handled.current !== undefined && !entries.some((x) => x.id === handled.current?.card);
  useEffect(() => {
    if (!linkedGone) return;
    handled.current = undefined;
    setActive(undefined);
    revealAnchor(TOP_ANCHOR);
  }, [linkedGone]);
  // Arriving on an anchor that names a section ('/notifications/learn#browser'; the web scrolls to it, a page's own
  // landing has nothing to scroll here): that section, once, unless ?section= already said which.
  const arrivedOn = useRef(useLocationHash());
  useEffect(() => {
    const at = arrivedOn.current;
    const id = current ? undefined : entries.find((x) => at === x.id || at.endsWith(`#${x.id}`))?.id;
    if (!id) return;
    quietUntil.current = Date.now() + 250;
    setActive(id);
    if (id === FAQ_SECTION) setFaqAsked((n) => n + 1);
    const timer = setTimeout(() => revealAnchor(anchorOf(id)), 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- on arrival only
  }, []);
  // Scroll-spy (the web's): reading by wheel or Page keys moves the mark to the last section whose top has reached the
  // top two rows; at the very end, the last section (it may never reach the top).
  // Answered at once, and again once layout settled: the notice can come before the sections are laid out (a kept
  // position restored on mount).
  const spyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (spyTimer.current) clearTimeout(spyTimer.current); }, []);
  const spyNow = useRef<(owner: ScrollOwner) => void>(() => {});
  spyNow.current = (owner) => {
    if (Date.now() < quietUntil.current || entries.length < 2) return;
    const top = owner.top();
    const ys = entries.map((x) => owner.offsetOf(anchorOf(x.id)));
    // Not laid out yet (sections still stacked at one row): the deferred pass answers.
    if (ys.some((y, i) => i > 0 && y !== undefined && ys[i - 1] !== undefined && y <= ys[i - 1]!)) return;
    let at: string | undefined;
    entries.forEach((x, i) => { const y = ys[i]; if (y !== undefined && y <= top + 2) at = x.id; });
    const last = entries[entries.length - 1];
    const lastY = last && owner.offsetOf(anchorOf(last.id));
    if (last && lastY !== undefined && top > 0 && top >= owner.end() && lastY < top + owner.rows()) at = last.id;
    const next = at ?? entries[0]?.id;
    if (next && next !== shown) setActive(next);
  };
  const spy = (_top: number, owner: ScrollOwner) => {
    spyNow.current(owner);
    if (spyTimer.current) clearTimeout(spyTimer.current);
    spyTimer.current = setTimeout(() => { spyTimer.current = null; spyNow.current(owner); }, 30);
  };
  const rail = entries.length > 1;
  // j and k walk the menu: said for the `?` sheet, as a list's rows do. Enter only opens the entry that is shown already.
  const menuBox = useRef<BoxRenderable | null>(null);
  useEffect(() => registerList({ node: () => menuBox.current, keys: () => ({ move: true }) }), []);
  // nav="strip": the strip at every width, as on the web (the page sits beside another page's rail).
  const railBeside = rail && navMode !== 'strip' && width >= SETTINGS_RAIL_COLS;
  const summaryBeside = summary !== undefined && width >= ASIDE_COLS + (railBeside ? SETTINGS_RAIL_W : 0);
  // The strip's room is the page's width inside its one-cell padding, less its lead cell; an entry is a tab.
  const stripWidths = entries.map((x) => tabFaceCells(x.title));
  const shownAt = Math.max(0, entries.findIndex((x) => x.id === shown));
  const stripWin = width > 0
    ? tabWindow(stripWidths, shownAt, width - 2 - TAB_LEAD_CELLS)
    : { from: 0, to: entries.length };
  const menu = rail && (
    railBeside ? (
      <Box dir="column" boxRef={menuBox} width={SETTINGS_RAIL_W} shrink={0} border={['right']} borderColour="line" sem={{ role: 'navigation', name: t('settings.sections') }}>
        <Text colour="faint">{t('settings.sections')}</Text>
        {entries.map((x) => (
          <MenuEntry key={x.id} title={x.title} current={x.id === shown} onPress={() => jump(x.id, false)} onWalk={walk}
            register={(fn) => { if (fn) focusers.current.set(x.id, fn); }} />
        ))}
      </Box>
    ) : (
      // Narrow: the web's phone strip, one row that never wraps (the web scrolls it sideways between edge chevrons).
      // Wider than its room, it folds as kit Tabs do: a window around the shown section, "‹ n" / "n ›" counting the
      // sections out of view (Layouts.strip.term.test.tsx). Before the page is measured, every section.
      <Box dir="column" boxRef={menuBox} shrink={0} sem={{ role: 'navigation', name: t('settings.sections') }}>
        <Box dir="row" shrink={0}>
          {TAB_LEAD_CELLS > 0 ? <Text>{' '.repeat(TAB_LEAD_CELLS)}</Text> : null}
          {stripWin.from > 0 ? <Text colour="muted">{`‹ ${stripWin.from} `.padEnd(TAB_MORE_CELLS)}</Text> : null}
          {entries.slice(stripWin.from, stripWin.to).map((x) => (
            <MenuEntry key={x.id} strip title={x.title} current={x.id === shown} onPress={() => jump(x.id, false)} onWalk={walk}
              register={(fn) => { if (fn) focusers.current.set(x.id, fn); }} />
          ))}
          {stripWin.to < entries.length ? <Text colour="muted">{` ${entries.length - stripWin.to} ›`.padStart(TAB_MORE_CELLS)}</Text> : null}
        </Box>
        <TabRule under={width > 0 ? tabUnder(stripWidths, shownAt, stripWin.from, stripWin.to, TAB_LEAD_CELLS + (stripWin.from > 0 ? TAB_MORE_CELLS : 0)) : null} />
      </Box>
    )
  );
  // Wide split (as on the web): beside a summary, the first `wide` section and every later one move under both
  // columns. The summary then scrolls with the form part above them instead of standing beside the whole page.
  const firstWide = summaryBeside ? sections.findIndex((x) => x.wide) : -1;
  const cards = sections.map((x, i) => {
    return (
      <Box key={x.id} dir="column" shrink={0} pad={gap ? { bottom: 1 } : undefined} maxWidth={firstWide >= 0 && i >= firstWide && !x.wide ? FORM_MAX_COLS : undefined}>
        <TermSection anchor={anchorOf(x.id)} title={x.title} count={x.count} info={x.info} description={x.description} actions={x.actions}
          notices={x.notices} promise={x.promise} state={x.state} empty={x.empty} note={x.note} tone={x.tone} current={rail && x.id === shown} fold={x.fold} frame>
          {x.content}
          {x.more?.map((m) => <Box key={m.id} raw={{ id: anchorOf(m.id) }} dir="column" shrink={0} gap={1} pad={{ top: 1 }}>{m.content}</Box>)}
        </TermSection>
      </Box>
    );
  });
  const summaryCard = summary !== undefined && <Box dir="column" border borderColour="line" padX={1} shrink={0}>{summary}</Box>;
  const faqPart = faq && <Box raw={{ id: anchorOf(FAQ_SECTION) }} dir="column" shrink={0} maxWidth={FORM_MAX_COLS}><Faq faq={faq} titleLevel={2} asked={faqAsked} /></Box>;
  return (
    <Box dir="column" grow={1} padX={1} minHeight={0} maxWidth={CAPPED_PAGE_COLS} onSize={onSize}>
      <PageHeader {...header} />
      {views && <PageBlock><ViewStrip views={views} /></PageBlock>}
      {notice}
      {menu && !railBeside && menu}
      <Box dir="row" grow={1} minHeight={0} gap={railBeside ? 1 : 0}>
        {menu && railBeside && menu}
        {/* The form column is a measured pane: the rail and the summary take room a container question must not count. */}
        {/* The form column stops at the web's --form-max; from the first wide section on, the part under the form and
            the summary takes both columns (its other sections keep the form width). */}
        <PaneSize minWidth={0} minHeight={0} maxWidth={firstWide >= 0 ? FORM_MAX_COLS + 1 + ASIDE_W : FORM_MAX_COLS}>
        <PageBody keep={keep} onScroll={rail ? spy : undefined}>
          {/* Each section ends in its own blank row, so the questions add none. */}
          <QuestionsLast faq={faqPart} gap={false}>
          <Box raw={{ id: TOP_ANCHOR }} height={0} shrink={0} />
          {/* Summary: a strip above the form when it cannot sit beside it (the web's M size). */}
          {summary !== undefined && !summaryBeside && <Box pad={gap ? { bottom: 1 } : undefined}>{summaryCard}</Box>}
          {firstWide >= 0 ? (
            <>
              <Box dir="row" gap={1} shrink={0}>
                {/* Plain boxes, not PaneSize: a pane measured inside the scroll re-laid out after the first frame and left
                    the page opened scrolled past its first section (Account at 200x60). */}
                <Box dir="column" grow={1} shrink={1} minWidth={0}>{cards.slice(0, firstWide)}</Box>
                <Box dir="column" width={ASIDE_W} shrink={0}>{summaryCard}</Box>
              </Box>
              {cards.slice(firstWide)}
            </>
          ) : cards}
          </QuestionsLast>
        </PageBody>
        </PaneSize>
        {summaryBeside && firstWide < 0 && <PaneSize width={ASIDE_W} grow={0} shrink={0}>{summaryCard}</PaneSize>}
      </Box>
      {/* The save bar stays in reach under the scrolling sections (the web's sticky bar). */}
      {footer && <Box dir="row" shrink={0} border={['top']} borderColour="line">{footer}</Box>}
    </Box>
  );
}) as typeof Web.SettingsPage;

// ── DashboardPage, Widget, Tile ─────────────────────────────────────────────────────────

const WIDGET_SPAN = { s: 1, m: 2, l: Number.POSITIVE_INFINITY } as const;

/** The dashboard a Widget is laid out in: its column count and the cells a span takes. Read by the Widget itself, not
 *  from the page's children, because a page may put its cards anywhere below DashboardPage (Home draws them from a
 *  component through a `display: contents` wrapper, as the web grid's items). A Widget opens a null scope for its own
 *  body, so a card inside a card is not a grid item. */
interface DashGrid {
  tracks: number;
  cells(span: number): number;
  /** The Widget's box, so the grid can tell its cards from the full-width rows between them. */
  claim(box: unknown): () => void;
}
const DashCtx = createContext<DashGrid | null>(null);

/** Terminal DashboardPage — arrange summary widgets beneath a page header. */
export const DashboardPage: typeof Web.DashboardPage = ({ header, notice, lead, children, faq, cardMin }) => {
  const keep = useKeepKey();
  const gap = useGapRows();
  // Framed cards are parted by the grid's row gap; cards drawn as titled rules keep their own blank row under them.
  const framed = useCardFramed();
  const [size, onSize] = useBoxSize();
  // The page's scroll bar takes one column while the cards overflow: a layout that fits differently one column wider
  // (no bar) can then stop overflowing, lose the bar, overflow again, for ever. One column more than the width laid out
  // keeps that layout (the cards grow into the column); any other change lays out again.
  const laid = useRef(0);
  const seen = size?.width ?? 0;
  const width = seen === laid.current + 1 ? laid.current : seen;
  laid.current = width;
  const tracks = dashTracks(width, 1, cardMin);
  // One wrapping row: each card is its span's width and grows into what its line leaves (so a short last line fills, as on
  // the web); a line's cards are as tall as its tallest (stretch), unless one is `fit`. Reading order = Tab order (no
  // 'dense' reordering in a terminal).
  // Anything else in the grid (a strip, a notice, an empty state; the web gives those `grid-column: 1 / -1`) takes a
  // line of its own: after each layout, a grid child that is not a claimed card is set to the full width.
  const grid = useRef<BoxRenderable | null>(null);
  const cards = useRef(new Set<unknown>());
  const fullRows = useCallback(() => {
    const g = grid.current;
    if (!g || g.isDestroyed) return;
    for (const c of g.getChildren() as BoxRenderable[]) {
      if (!cards.current.has(c) && c.width !== g.width) c.width = '100%';
    }
  }, []);
  const ctx = useMemo<DashGrid>(() => {
    const col = Math.max(1, Math.floor((width - (tracks - 1)) / tracks));
    return {
      tracks,
      cells: (span) => span * col + (span - 1),
      claim: (box) => { cards.current.add(box); queueMicrotask(fullRows); return () => { cards.current.delete(box); }; },
    };
  }, [width, tracks, fullRows]);
  // A grid child that is not a card can come after the last size change and the last claim, with neither to set its width:
  // a notice that arrives with a late read (Home's "Could not check your account's setup") kept its max-content width and
  // wrapped its sentence beside a blank half line, depending on what the session had read before. Every layout pass of the
  // grid sets such a child to the full width (a no-op once it is), chained like the other lifecycle passes (centre.ts).
  // Hooked through the grid box's own ref: each box gets the pass when it mounts and gives it back when it leaves.
  const unhook = useRef<(() => void) | null>(null);
  const gridRef = useCallback((node: BoxRenderable | null) => {
    unhook.current?.();
    unhook.current = null;
    grid.current = node;
    const g = node as (BoxRenderable & { onLifecyclePass?: (() => void) | null }) | null;
    if (!g) return;
    let alive = true;
    const before = g.onLifecyclePass ?? null;
    const mine = (): void => { before?.(); if (alive) fullRows(); };
    g.onLifecyclePass = mine;
    unhook.current = () => {
      alive = false;
      if (!g.isDestroyed && g.onLifecyclePass === mine) g.onLifecyclePass = before;
    };
  }, [fullRows]);
  const tiles = (
    <Box dir="row" wrap gapX={1} gapY={framed ? gap : 0} shrink={0} boxRef={gridRef} onSize={(w, h) => { onSize(w, h); fullRows(); }}>
      <DashCtx.Provider value={size ? ctx : null}>{size ? children : null}</DashCtx.Provider>
    </Box>
  );
  return (
    <Box dir="column" grow={1} padX={1} minHeight={0}>
      <Capped>
        {header && <PageHeader size="lg" {...header} />}
        {notice}
      </Capped>
      <PageBody keep={keep}>
        <Capped>
          {/* The page's leading blocks (`lead`) scroll with the cards, one under the other before them; `columns` is the
              web's (the terminal lays its cards out by its own width). The questions end the page. */}
          <QuestionsLast faq={faq && <Faq faq={faq} titleLevel={2} />}>{lead}{tiles}</QuestionsLast>
        </Capped>
      </PageBody>
    </Box>
  );
};

/** Terminal Widget — group a dashboard reading with its actions. */
export const Widget: typeof Web.Widget = ({ size = 'm', viewAll, menu, actions, title, description, flush, tone = 'default', notice, fit, level, children }) => {
  const t = useStrings(kitStrings);
  const dash = useContext(DashCtx);
  const box = useRef<BoxRenderable | null>(null);
  useLayoutEffect(() => (dash && box.current ? dash.claim(box.current) : undefined), [dash]);
  // In a dashboard: the span's width, growing into its line's leftover. Elsewhere (a column of cards): its content's
  // height; it fills a row it sits in only if that row asks (align stretch).
  const cell = dash ? { width: dash.cells(Math.min(dash.tracks, WIDGET_SPAN[size])), grow: 1, shrink: 1, minWidth: 0 } : { grow: 0 };
  const hasHead = title !== undefined || actions !== undefined || viewAll !== undefined || (menu !== undefined && menu.length > 0);
  const hasEnd = actions !== undefined || viewAll !== undefined || (menu !== undefined && menu.length > 0);
  const link = viewAll && <Link href={viewAll.href}>{`${viewAll.label ?? t('widget.viewAll')} ›`}</Link>;
  return (
    // `fit`: as high as its content (no stretching to the row's tallest card); `level`: the body takes the card's height.
    // Only in a dashboard's line: in a column of cards (a form's groups in a drawer) `start` is the WIDTH, and a card
    // as wide as its content is not the web's (there `fit` only drops the least height): a group of setting rows in
    // it flipped between side by side and stacked for ever, and one wider than the drawer was cut at its edge.
    <CardFrame boxRef={box} tone={cardTone(tone)} padX={flush ? 0 : 1} box={{ ...cell, ...(fit && dash ? { alignSelf: 'start' } : {}) }}
      title={hasHead && ((title !== undefined && title !== '') || tone !== 'default') ? (
        <>
          {tone !== 'default' && <Text colour={TONE_LINE[tone]} bold shrink={0}>{TONE_MARK[tone]}</Text>}
          {say(title, { bold: true, truncate: true })}
        </>
      ) : undefined}
      end={hasEnd ? (
        <>
          {actions}
          {viewAll && !viewAll.end && link}
          {menu && menu.length > 0 && <ActionMenu items={menu} size="sm" />}
          {viewAll?.end && link}
        </>
      ) : undefined}>
      {description !== undefined && description !== null && <Box padX={flush ? 1 : 0}><Measure><Inline>{description}</Inline></Measure></Box>}
      <DashCtx.Provider value={null}>{level ? <Box dir="column" grow={1}>{children}</Box> : children}</DashCtx.Provider>
      {notice && <Box padX={flush ? 1 : 0}><Inline>{notice}</Inline></Box>}
    </CardFrame>
  );
};

/** A tile: a dashed-edge cell on the web; here a plain box with a light frame (the edge alone when `plain`). */
export const Tile: typeof Web.Tile = ({ plain, layout = 'stack', children }) => (
  <Box dir={layout === 'center' ? 'row' : 'column'} justify={layout === 'center' ? 'center' : 'start'} border borderColour={plain ? 'line' : 'lineStrong'} padX={1} grow={1}>
    {children}
  </Box>
);

// ── WizardPage ──────────────────────────────────────────────────────────────────────────

export const useWizardStep: typeof Web.useWizardStep = useStep;

/** Terminal WizardFooter — keep the current step’s navigation and validation together. */
export const WizardFooter: typeof Web.WizardFooter = ({ back, primary, secondary, note, noteId }) => {
  const t = useStrings(kitStrings);
  const row = (
    <Box dir="row" grow={1} justify="between" gap={2}>
      {back ? <Button aria-label={t('wizard.back')} isDisabled={back.isDisabled} onPress={back.onPress}>{t('wizard.back')}</Button> : <Box />}
      <Box dir="row" gap={2}>{secondary}{primary}</Box>
    </Box>
  );
  if (note === undefined || note === null || note === false) return row;
  // The note is one muted line above the row, never inside it; its id lets the page's primary say it as its reason.
  return (
    <Box dir="column" grow={1} shrink={1}>
      <Box dir="row" shrink={0} raw={noteId ? { id: noteId } : undefined}><Inline colour="muted">{note}</Inline></Box>
      {row}
    </Box>
  );
};

/** One step of a wizard: "✓1 Name" done, "▌2 Colour" current (the current mark of a vertical set), " 3 Members" to
 *  come; the lead cell is always there, so the numbers line up in a column. A done step is pressable when the page lets
 *  a person go back to it. */
function StepItem({ n, label, name = label, state, onPress }: { n: number; label: string; name?: string; state: 'done' | 'current' | 'next'; onPress?: () => void }): ReactNode {
  const f = useFocusable({ disabled: !onPress, onKey: (k) => (k.name === 'return' || k.name === 'space' ? (onPress?.(), true) : false) });
  const ref = useFocusSem(f, onPress
    ? { role: 'button', name }
    : { role: 'listitem', name: label, ...(state === 'current' ? { current: 'step' } : {}) });
  // Only a step that can be pressed (a done step the page lets a person go back to).
  const hover = useHoverFill(!onPress, f.focused);
  return (
    <Box dir="row" boxRef={ref} shrink={0} {...hover} onPress={onPress ? () => { f.focus(); onPress(); } : undefined}>
      <Text colour={state === 'current' ? 'ink' : 'muted'} bold={state === 'current'} {...focusInk(f.focused)}>
        {state === 'done' ? <Text colour="acc">✓</Text> : state === 'current' ? GLYPH.current : ' '}{n} {label}{'  '}
      </Text>
    </Box>
  );
}

/** Terminal WizardPage — organise a sequence of steps with persistent navigation. */
export const WizardPage: typeof Web.WizardPage = ({ header, steps, current, onStep, notice: givenNotice, summary: givenSummary, children: givenChildren, faq: givenFaq, footNote: givenFootNote, footer: givenFooter, variant: givenVariant = 'default', aside: givenAside, asideTitle, arrangement, blocks }) => {
  // A theme's arrangement picks the variant and leaves slots out, as on the web (annotate.ts).
  const themed = arrangedVariant(arrangement, ['stepped', 'flow'] as const);
  const variant = themed === 'flow' ? 'flow' : themed === 'stepped' ? 'default' : givenVariant;
  const notice = keepSlot(givenNotice, 'notice', arrangement, blocks);
  const summary = keepSlot(givenSummary, 'summary', arrangement, blocks);
  const children = keepSlot(givenChildren, 'children', arrangement, blocks);
  const faq = keepSlot(givenFaq, 'faq', arrangement, blocks);
  const footNote = keepSlot(givenFootNote, 'footNote', arrangement, blocks);
  const footer = keepSlot(givenFooter, 'footer', arrangement, blocks);
  const aside = keepSlot(givenAside, 'aside', arrangement, blocks);
  const t = useStrings(kitStrings);
  const keep = useKeepKey();
  const [size, onSize] = useBoxSize();
  const width = size?.width ?? 0;
  const step = steps[current];
  // flow: the steps are a strip over the page at every width, and the step may have a side card (`aside`): beside the
  // step while there is room for it, else folded above the step under its title.
  const flow = variant === 'flow';
  const besideSteps = !flow && width >= WIZARD_STEPS_COLS;
  const hasAside = flow && aside !== undefined && aside !== null && aside !== false;
  const besideAside = hasAside && width >= ASIDE_COLS;
  const besideSummary = summary !== undefined && width >= ASIDE_COLS + (besideSteps ? 22 : 0);
  // The body starts at its top on every step change (the web moves focus into the new step).
  const bodyKey = `${keep}#step-${current}`;
  // A real step change moves the focus into the new step, to its first stop (the web's wizardFocusTarget): never on the
  // first mount or a re-render. The control that sent the person on (Next, Enter in a field) is gone with its step.
  const focusCtl = useFocusControl();
  const stepBox = useRef<BoxRenderable | null>(null);
  const shownStep = useRef(current);
  useEffect(() => {
    if (shownStep.current === current) return;
    shownStep.current = current;
    // The Next press that brought the step must not also press its first control (the arrival guard), nor the footer
    // button kept in Next's place when the step has no control of its own (Next turned Create on a review step): the
    // guard is put on whatever has the focus at once, and again on the step's first control once it is laid out.
    focusCtl.arrived();
    const id = setTimeout(() => { focusCtl.focusFirst(stepBox.current, 'asked'); focusCtl.arrived(); }, 0);
    return () => clearTimeout(id);
  }, [current, focusCtl]);
  const list = (
    <Box dir={besideSteps ? 'column' : 'row'} wrap={!besideSteps} shrink={0} width={besideSteps ? 22 : undefined} border={besideSteps ? ['right'] : ['bottom']} borderColour="line" sem={{ role: 'list', name: t('wizard.steps') }}>
      {steps.map((x, i) => (
        <StepItem key={x.id} n={i + 1} label={x.label} {...(flow ? { name: t('wizard.goBack', { n: i + 1, label: x.label }) } : {})} state={i < current ? 'done' : i === current ? 'current' : 'next'} onPress={i < current && onStep ? () => onStep(i) : undefined} />
      ))}
    </Box>
  );
  return (
    <Box dir="column" grow={1} padX={1} minHeight={0} onSize={onSize}>
      <PageHeader {...header} />
      {/* The web's compact line ("Step 2 of 4 · Details" and a progress bar) says what the step list under it already
          shows (done, current, to come): here it is the list's status for a reader, with no row of its own. */}
      <Box height={0} shrink={0} sem={{ role: 'status', name: `${t('wizard.step', { n: current + 1, total: steps.length })}${step ? ` · ${step.label}` : ''}` }} />
      {notice}
      <Box dir={besideSteps ? 'row' : 'column'} grow={1} minHeight={0} gap={besideSteps ? 1 : 0}>
        {list}
        <PageBody key={bodyKey} keep={bodyKey}>
          <QuestionsLast faq={faq && <Faq faq={faq} titleLevel={2} />}>
            {hasAside && !besideAside ? <Disclosure title={asideTitle ?? ''}>{aside}</Disclosure> : null}
            <Box dir="column" shrink={0} boxRef={stepBox}>{children}</Box>
            {summary !== undefined && !besideSummary && <Box dir="column" border borderColour="line" padX={1} shrink={0}>{summary}</Box>}
            {footNote}
          </QuestionsLast>
        </PageBody>
        {/* Sized to its content: a bordered box in a row would otherwise stretch to the row's height (an empty frame). */}
        {besideSummary && <Box dir="column" width={ASIDE_W} alignSelf="start" border borderColour="line" padX={1} shrink={0}>{summary}</Box>}
        {besideAside && <Box dir="column" width={ASIDE_W} alignSelf="start" shrink={0} sem={{ role: 'complementary', ...(asideTitle ? { name: asideTitle } : {}) }}>{aside}</Box>}
      </Box>
      {footer && <Box dir="row" shrink={0} border={['top']} borderColour="line">{footer}</Box>}
    </Box>
  );
};
