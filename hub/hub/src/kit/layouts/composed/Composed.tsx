// <Composed>: a page screen drawn from its blocks by the arrangement in force. The page keeps its data, state and
// behaviour; it hands its sections over as blocks with stable ids
// (kit/theme/v3/catalogue.ts BLOCK lists) and the template's other props, and the arrangement decides which block goes
// in which slot, in which order, at which size, and the template's variant, detail place, columns and density.
//
// - Under FULL (no ThemeLayout provider, or the theme says "default" everywhere) the screen is drawn with FULL's
//   arrangement and every leaf "default" leaves the page's own prop alone, so the page draws what it drew by hand.
// - A page may hand its own arrangement (`arrangement`: Home's, the theme's with the person's Customize choices on it);
//   it is checked against the catalogue first, family instances (per-item blocks) included.
// - A block the arrangement leaves out is not drawn. A block id the page does not supply is skipped.
// - A crash while drawing a theme's arrangement draws FULL's arrangement for this screen instead; a crash in
//   FULL's goes on to the page's own boundary (app/pageRouter.tsx), as any page crash does.
// - Templates: dashboard, list-detail, table and detail (a screen of its own, or nested as a list-detail's `detail`);
//   a nest whose template is hand-written is drawn from `nests` (the page's own node).
import { Component, Fragment, type ReactNode, useMemo } from 'react';
import { TableThemeContext, type TableTheme } from '../../data/DataTable.theme';
import type { Json } from '../../theme/v3/walk';
import type { FaqSpec } from '../Faq';
import { WidgetFootprint } from '../footprint';
import { DashboardPage, DetailPage, TablePage, type DashboardPageProps, type DetailPageProps, type DetailTab, type TablePageProps } from '../Layouts';
import { ListDetailPage, type ListDetailPageProps } from '../ListDetailPage';
import type { PageHeaderProps } from '../PageHeader';
import {
  arrangementKey,
  checkedArrangement,
  dashboardColumns,
  dashboardVariant,
  footprintOf,
  listDetailProps,
  nestArrangement,
  nestTemplate,
  screenArrangement,
  screenSpec,
  slotEntries,
  templateDensity,
  type GivenArr,
  type SlotEntry,
  type TemplateArr,
} from './arrangement';
import { useThemeLayout } from './ThemeLayout';

/** Where a block is drawn: its slot, and what the arrangement says of its size and parameters. */
export interface BlockAt {
  block: string;
  slot: string;
  size: SlotEntry['size'];
  params: Json;
}

/** One of the page's blocks: a node (most slots), the value a prop slot takes (a template's `header`, `faq`), or one
 *  tab of a detail (the detail's `tabs` slot: each tab is a block, drawn in the arrangement's order). */
export type Block = { node: (at: BlockAt) => ReactNode } | { header: PageHeaderProps } | { faq: FaqSpec | undefined } | { tab: DetailTab };
export type Blocks = Readonly<Record<string, Block>>;

/** DashboardPage's props that are not slots. */
export type DashboardRest = Omit<DashboardPageProps, 'header' | 'notice' | 'lead' | 'children' | 'faq' | 'columns'>;
/** ListDetailPage's props that are not slots; `detailOpen`: an item is open (its detail nest is drawn). */
export type ListDetailRest = Omit<ListDetailPageProps, 'header' | 'banner' | 'list' | 'detailFooter' | 'faq' | 'detail' | 'detailAt'> & { detailOpen: boolean };
/** TablePage's props that are not slots. */
export type TableRest = Pick<TablePageProps, 'views' | 'className'>;
/** DetailPage's props that are not slots (a screen of its own, or the detail nested in a list-detail). */
export type DetailRest = Pick<DetailPageProps, 'views' | 'tabParam' | 'asideLabel' | 'menu' | 'menuLabel' | 'accent' | 'onSelectQuestions' | 'state' | 'empty' | 'className'>;

export interface ComposedProps {
  /** The page id (kit/theme/v3 PAGE_IDS) and the screen drawn: the view from the route (route.ts shownView), the
   *  screen from the page's facts (shownScreen). */
  page: string;
  view: string;
  screen: string;
  blocks: Blocks;
  dashboard?: DashboardRest;
  listDetail?: ListDetailRest;
  table?: TableRest;
  /** The detail's props: the screen's own detail, or the one nested in its list-detail. */
  detail?: DetailRest;
  /** Nests the page draws itself: hand-written ones (Apps' Inspector), and any whose template has no adapter. */
  nests?: Readonly<Record<string, ReactNode>>;
  /** The page's own arrangement of this screen in place of the theme's (Home: the theme's with the person's Customize
   *  order and visibility on it). Checked against the catalogue first (arrangement.ts checkedArrangement: a block
   *  that is not the page's, or out of its place, is not drawn; family instances such as `home.url-widget:<id>` are
   *  the page's). Absent: the arrangement of the theme in force. null: FULL's. A crash drawing it draws FULL's. */
  arrangement?: GivenArr | null;
}

interface Drawn {
  page: string;
  view: string;
  screen: string;
  blocks: Blocks;
  props: ComposedProps;
  /** The theme's `layout.density` and preview (a nest's tables take the nest's own density first). */
  layoutDensity: string;
  preview: boolean;
}

const nodeOf = (blocks: Blocks, e: SlotEntry, slot: string): ReactNode => {
  const b = blocks[e.block];
  return b && 'node' in b ? b.node({ block: e.block, slot, size: e.size, params: e.params }) : null;
};
const headerOf = (blocks: Blocks, arr: TemplateArr): PageHeaderProps | undefined => {
  for (const e of slotEntries(arr, 'header')) {
    const b = blocks[e.block];
    if (b && 'header' in b) return b.header;
  }
  return undefined;
};
const faqOf = (blocks: Blocks, arr: TemplateArr): FaqSpec | undefined => {
  for (const e of slotEntries(arr, 'faq')) {
    const b = blocks[e.block];
    if (b && 'faq' in b) return b.faq;
  }
  return undefined;
};

/** A slot's nodes in order; undefined when none draws (so the template leaves the slot's place out, as without it). */
function nodes(d: Drawn, arr: TemplateArr, slot: string, wrap?: (e: SlotEntry, n: ReactNode) => ReactNode): ReactNode {
  const out: ReactNode[] = [];
  for (const e of slotEntries(arr, slot)) {
    const n = nodeOf(d.blocks, e, slot);
    if (n === null || n === undefined || n === false) continue;
    out.push(<Fragment key={e.block}>{wrap ? wrap(e, n) : n}</Fragment>);
  }
  return out.length > 0 ? out : undefined;
}

/** A dashboard card at its size class: a footprint for the Widget inside (footprint.ts); "default" gives none (the
 *  context's own value). Always the provider, so a size that comes or goes redraws the card in place: no remount. */
const sized = (e: SlotEntry, n: ReactNode): ReactNode => <WidgetFootprint.Provider value={footprintOf(e.size)}>{n}</WidgetFootprint.Provider>;

function drawDashboard(d: Drawn, arr: TemplateArr): ReactNode {
  const rest = d.props.dashboard ?? {};
  return (
    <DashboardPage
      {...rest}
      {...dashboardVariant(arr.variant)}
      header={headerOf(d.blocks, arr)}
      notice={nodes(d, arr, 'notice')}
      lead={nodes(d, arr, 'lead')}
      columns={dashboardColumns(arr)}
      faq={faqOf(d.blocks, arr)}
    >
      {nodes(d, arr, 'cards', sized)}
    </DashboardPage>
  );
}

function drawListDetail(d: Drawn, arr: TemplateArr, full: TemplateArr | null): ReactNode {
  const { detailOpen, ...rest } = d.props.listDetail ?? { detailOpen: false };
  const detailFooter = detailOpen ? nodes(d, arr, 'detailFooter') : undefined;
  // The pane's footer stands in for the nested detail's own (DetailPage `footer`): never both.
  const detail = detailOpen ? drawNest(d, arr, full, 'detail', { paneFooter: detailFooter !== undefined }) : null;
  return (
    <ListDetailPage
      {...rest}
      {...listDetailProps(arr)}
      header={headerOf(d.blocks, arr)}
      banner={nodes(d, arr, 'banner')}
      list={nodes(d, arr, 'list') ?? null}
      detailFooter={detailFooter}
      faq={faqOf(d.blocks, arr)}
      detail={detail ?? null}
    />
  );
}

function drawTable(d: Drawn, arr: TemplateArr): ReactNode {
  const header = headerOf(d.blocks, arr);
  if (!header) return null;
  return (
    <TablePage {...(d.props.table ?? {})} header={header} notice={nodes(d, arr, 'notice')} stats={nodes(d, arr, 'stats')} faq={faqOf(d.blocks, arr)}>
      {nodes(d, arr, 'table')}
    </TablePage>
  );
}

/** The `tabs` slot as DetailPage tabs, in the arrangement's order (a tab block left out is not drawn). */
function tabsOf(d: Drawn, arr: TemplateArr): DetailTab[] {
  const out: DetailTab[] = [];
  for (const e of slotEntries(arr, 'tabs')) {
    const b = d.blocks[e.block];
    if (b && 'tab' in b) out.push(b.tab);
  }
  return out;
}

/** Detail `variant`: aside (default) draws the `aside` blocks as the facts rail; plain draws no rail, the same blocks
 *  under the main column's content (each tab's, with tabs), so nothing is lost. */
function drawDetail(d: Drawn, arr: TemplateArr, at: { paneFooter: boolean }): ReactNode {
  const head = headerOf(d.blocks, arr);
  if (!head) return null;
  // A detail header has no context row and takes its ⋯ from the detail's own `menu` (DetailPage header type).
  const { context: _context, menu: _menu, ...header } = head;
  const aside = nodes(d, arr, 'aside');
  const plain = arr.variant === 'plain';
  const under = (n: ReactNode) => (plain && aside ? <>{n}{aside}</> : n);
  const tabs = tabsOf(d, arr).map((t) => ({ ...t, content: under(t.content) }));
  const base = {
    ...(d.props.detail ?? {}),
    header,
    banner: nodes(d, arr, 'banner'),
    notice: nodes(d, arr, 'notice'),
    aside: plain ? undefined : aside,
    footer: at.paneFooter ? undefined : nodes(d, arr, 'footer'),
    faq: faqOf(d.blocks, arr),
  };
  // A document never has both: a tab block's only slot is `tabs`, a main block's only slot is `main`.
  return tabs.length > 0 ? <DetailPage {...base} tabs={tabs} /> : <DetailPage {...base}>{under(nodes(d, arr, 'main'))}</DetailPage>;
}

/** A nest of the screen (ListDetail's `detail`): a detail is drawn from its blocks, its tables at the nest's own
 *  density (else the screen's, else the theme's). A hand-written nest, or a detail whose header block the page does
 *  not hand over (it draws that detail itself), is the page's node from `nests`. */
function drawNest(d: Drawn, arr: TemplateArr, full: TemplateArr | null, nest: string, at: { paneFooter: boolean }): ReactNode {
  const tpl = nestTemplate(d.page, d.view, d.screen, nest);
  const own = d.props.nests?.[nest] ?? null;
  const nestArr = nestArrangement(arr, full, nest);
  if (tpl !== 'detail' || !nestArr) return own;
  const drawn = drawDetail(d, nestArr, at);
  if (drawn === null) return own;
  const density = nestArr.density !== 'default' ? nestArr.density : templateDensity(arr, d.layoutDensity);
  return (
    <Tables densityDefault={density} preview={d.preview}>
      {drawn}
    </Tables>
  );
}

function draw(d: Drawn, arr: TemplateArr, full: TemplateArr | null): ReactNode {
  const spec = screenSpec(d.page, d.view, d.screen);
  if (!spec || spec.template === 'hand') return null;
  if (spec.template === 'dashboard') return drawDashboard(d, arr);
  if (spec.template === 'list-detail') return drawListDetail(d, arr, full);
  if (spec.template === 'table') return drawTable(d, arr);
  if (spec.template === 'detail') return drawDetail(d, arr, { paneFooter: false });
  // Settings, Wizard, Canvas and RailPane screens take the annotation form (kit/layouts/annotate.ts): the page draws
  // its template with `arrangement`, never through Composed.
  return null;
}

function Body({ d, arr, full }: { d: Drawn; arr: TemplateArr; full: TemplateArr | null }) {
  return <>{draw(d, arr, full)}</>;
}

interface BoundaryProps {
  children: ReactNode;
  fallback: () => ReactNode;
  /** The arrangement drawn: a new one is tried afresh. */
  resetKey: string;
}
interface BoundaryState {
  failed: boolean;
  key: string;
}
type BoundaryClass = new (props: BoundaryProps) => Component<BoundaryProps, BoundaryState>;
let boundaryClass: BoundaryClass | undefined;
/** A crash while drawing a theme's arrangement: FULL's arrangement for this screen instead. A crash there propagates
 *  (the page's own boundary). Made on first use: a kit module does nothing at load (kitpure), and a class that
 *  extends one is evaluated where it is written. */
function composedBoundary(): BoundaryClass {
  boundaryClass ??= class ComposedBoundary extends Component<BoundaryProps, BoundaryState> {
    override state: BoundaryState = { failed: false, key: this.props.resetKey };
    static getDerivedStateFromProps(props: BoundaryProps, state: BoundaryState): Partial<BoundaryState> | null {
      return props.resetKey === state.key ? null : { failed: false, key: props.resetKey };
    }
    static getDerivedStateFromError(): Partial<BoundaryState> {
      return { failed: true };
    }
    override render(): ReactNode {
      return this.state.failed ? this.props.fallback() : this.props.children;
    }
  };
  return boundaryClass;
}

/** Draw a page screen from its blocks by the arrangement in force (FULL's without a theme). */
export function Composed(props: ComposedProps) {
  const layout = useThemeLayout();
  const { page, view, screen } = props;
  const full = screenArrangement(null, page, view, screen);
  const given = props.arrangement;
  const themed =
    given !== undefined
      ? given && full
        ? checkedArrangement(page, `${view}/${screen}`, given)
        : null
      : layout.pages
        ? screenArrangement(layout.pages as Record<string, Json>, page, view, screen)
        : null;
  const arr = themed ?? full;
  if (!arr) return null;
  const d: Drawn = { page, view, screen, blocks: props.blocks, props, layoutDensity: layout.density, preview: layout.preview };
  // The blocks' node functions run inside <Body>, so a block that throws is inside the boundary.
  const body = (a: TemplateArr) => (
    <Tables densityDefault={templateDensity(a, layout.density)} preview={layout.preview}>
      <Body d={d} arr={a} full={full} />
    </Tables>
  );
  // One tree shape whatever the theme (a switch redraws in place, nothing remounts): the boundary is always there, and
  // starts over when the arrangement changes. Under FULL its fallback is FULL again, whose crash goes on to the page's.
  const ComposedBoundary = composedBoundary();
  return (
    <ComposedBoundary resetKey={arrangementKey(arr)} fallback={() => body(full ?? arr)}>
      {body(arr)}
    </ComposedBoundary>
  );
}

const NO_TABLE_THEME: TableTheme = {};

/** The theme's say over the tables of the screen (DataTable.theme.ts). Always a provider (one tree shape); with
 *  nothing to say its value is the context's own default, so tables draw and store as without a theme. */
function Tables({ densityDefault, preview, children }: { densityDefault: 'normal' | 'compact' | undefined; preview: boolean; children: ReactNode }) {
  const value = useMemo<TableTheme>(
    () => (densityDefault || preview ? { ...(densityDefault ? { densityDefault } : {}), ...(preview ? { preview: true } : {}) } : NO_TABLE_THEME),
    [densityDefault, preview],
  );
  return <TableThemeContext.Provider value={value}>{children}</TableThemeContext.Provider>;
}
