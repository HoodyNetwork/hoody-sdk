// DataTable: every tabular surface in the Hub. One panel holding a toolbar (`--toolbar-h`), a sticky header (`--th-h`),
// rows (`--table-row-h`; `--row-h-dense` compact), selection with a bulk bar, row actions, group rows, expandable rows,
// keys, sorting kept in the URL, a pager and virtual rows above 200. Columns declare a priority 1-4 and drop by it until
// the rest fit (DataTableLayout.ts); once too few fit, or beside a fill-mode detail, rows become 2-line list rows.
import {
  type ColumnDef,
  type TableOptions,
  type SortingState,
  type VisibilityState,
  type Row,
  type Cell,
  type CellContext,
  type HeaderContext,
  flexRender,
  createRow,
  type Table,
  type RowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { defaultRangeExtractor, useVirtualizer, type Range } from '@tanstack/react-virtual';
import { themePreviewLive } from '@core/themeApply';
import { memo, type CSSProperties, Fragment, type KeyboardEvent, type ReactNode, type MouseEvent, type PointerEvent, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Focusable, Menu, MenuItem, MenuSection, MenuTrigger, Popover, Header, Separator } from 'react-aria-components';
import { sameListProps } from '../listMemo';
import { Button, IconButton, cx } from '../controls/Button';
import { Checkbox, SearchField, Switch } from '../forms/fields';
import { useFieldLock } from '../forms/lock';
import { Icon, type IconName } from '../icons';
import { useSearchParam } from '../nav';
import { CardEdge, CardScope, TABLE_CUT, useCardCut } from '../layouts/CardEdge';
import { InCard } from '../layouts/cardScope';
import { CutFrame } from '../layouts/CutFrame';
import { toolbarSizeProps, type ToolbarSize } from '../layouts/PageHeader';
import { frameEdge } from '../hubFrame';
import { POPOVER_OFFSET } from '../overlays/shared';
import { HeadSlot } from '../layouts/headSlot';
import { useDetailPane, useListPane } from '../layouts/pane';
import { jumpTakes } from '../jumpWait';
import { useMedia, useRowFit } from '../media';
import { ExtLink, TextButton, autolink } from '../controls/Link';
import { SR_ONLY } from '../controls/SrOnly';
import { InfoTip } from '../overlays/InfoTip';
import { useIsPhone } from '../overlays/shared';
import { Tooltip } from '../overlays/Popover';
import { ActionMenu, MenuFrame, menuPopoverClass, runMenuAction, type MenuAbout, type MenuEntry } from '../overlays/Overlays';
import { MenuSign } from '../overlays/MenuSign';
import { EmptyPlace, EmptyState, ErrorState, LoadingNote, Skeleton, TableSkeletonBody } from '../states/States';
import { SpecEmpty } from '../layouts/anatomy/StateBody';
import type { EmptySpec } from '../layouts/anatomy/types';
import { NoMatchState } from '../states/Recipes';
import { errorSentenceNode, useErrorInfo } from '../states/ErrorDetails';
import { keyRefused } from '../states/errorDetails.pure';
import { Band } from '../states/Band';
import stateStrings from '../states/strings.en.json';
import { motionOff } from '../perf';
import { byLocale } from '../lang';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import tableStrings from './DataTable.strings.en.json';
import { clearClipTitle, clipTitle, hoverPointer } from './clipTitle';
import { useFontsReady } from './fontsReady';
import { latinDir } from './latinDir';
import { OwnDirection } from './OwnDirection';
import { PinnedStart, clearOfPins, pinHeight } from '../layouts/pinned';
import { observeScrollFromNow, useRowScroll } from './rowScroll';
import { useDrawnType } from './drawnType';
import { CellPlaceContext, LineColumnsContext, NO_LINES } from './cellPlace';
import { CELL_PAD as FIT_CELL_PAD, CHIP_FACETS_MAX, type CellType, type ColumnSpec, EDGE_PAD, type Edges, FIT_MAX, FIT_ROWS, type ListRole, NARROW_TOOLBAR_BELOW, type TextMetrics, fitWidth, formatSort, headerLines, headerWidth, headerWrapWidth, listLabelOf, pageSlice, parseSort, planCards, planList, planWithLines, sheetWidths, tableFits, textWidth, toolbarSteps, edgePadOf } from './DataTableLayout';

export { CHIP_FACETS_MAX } from './DataTableLayout';
import { type DataView } from './DataTableView';
import { busyMark } from './busy';
import { ComputerSquare } from './ComputerSquare';
import { decodeTablePrefs, mergeTablePrefs, tableDensity, tablePrefsKey, type TablePrefs } from './tablePrefs';
import { useTableTheme } from './DataTable.theme';
import { bulkPicks, drawnMember, flattenItems, groupParents, itemKey, type Item, type TableGroup } from './DataTableItems';

export type { TableGroup } from './DataTableItems';
import { splitActions, type RowAction, type RowActionEntry, type RowActionState } from './DataTableActions';
import { runRowKey } from './rowKeys';

export { splitActions } from './DataTableActions';
export type { RowAction, RowActionEntry, RowActionState, RowActionSplit } from './DataTableActions';
import { type DropTarget, type RowDrag, useTableDrag } from './drag';
import { FILTER_CONTROL, FilterChips, FiltersButton, isSegmentedFilter, type FilterChip } from './FilterChips';
import { MarkAllRead, type MarkAllOf } from './MessageRows';
import { useMarkAllName } from './markAllName';
import { type Presentation, type PresentationItem, PresentationFitContext, PresentationSwitch, useCardsOrList } from './Presentation';
import { CELL_PAD, HOVER_W, MENU_W, inlineWidth } from './rowControlMetrics';
import { tagMetrics } from './pillMetrics';
import { openMarks } from '../openMarks';
import groupLook from '../overlays/groupHead.module.css';
import s from './DataTable.module.css';

const OPEN_IN_ROW = [
  { box: 'tr', open: '[aria-expanded="true"]', mark: 'data-holds-open' },
  { box: 'tr', open: '[data-row-menu] [aria-expanded="true"]', mark: 'data-menu-open' },
  { box: '[data-row-menu]', open: '[aria-expanded="true"]', mark: 'data-holds-open' },
];

/** The pager's numbers, grouped as the language in use writes them (1.201 in German). */
const pagerNumber = byLocale((l) => new Intl.NumberFormat(l));
/** The columns one cell stands for (`sheet.spanOf`), as the language in use lists them ("Plus, Pro"). */
const columnNames = byLocale((l) => new Intl.ListFormat(l, { style: 'narrow', type: 'conjunction' }));

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData, TValue> {
    /** Column alignment; numbers and dates align to the end. */
    align?: 'start' | 'end' | 'center';
    /** Width as a CSS length ('120px', '22%'). Columns without one share the rest. */
    width?: string;
    /** How the column takes width: 'fixed' its px `width`; 'fit' its longest text over the
     * rows (measured from the data, `fitText` or the string value; at most `maxWidth`); 'fill' the room the others
     * leave (by `grow` among several). Unset: 'fixed' with a px width, else a share of the spare by `grow`. */
    size?: 'fixed' | 'fit' | 'fill';
    /** A 'fit' column's text for one row, when the cell is not its plain string value (a pill's words, a formatted
     * date). A 'fit' column needs this or a string/number accessor. */
    fitText?: (row: TData) => string;
    /** Extra px a 'fit' cell needs beside its text (an icon, a dot, a chevron). */
    fitPad?: number;
    /** A 'fit' column's Tag for one row, drawn on its own line under the text (a "Lowest price" mark). The column fits it
     *  whole: its width (kit Tag metrics, pillMetrics.ts) is part of the content and of the floor, past `maxWidth`. */
    fitTag?: (row: TData) => string | null | undefined;
    /** A 'fit' column whose words are not drawn in the cell font measures them in its own type and box: a StatusPill
     *  column passes `statusPillMetrics(dot)` (kit/data/pillMetrics.ts), the status word's font and dot gap.
     *  The cell's own side padding (DataTableLayout.ts CELL_PAD) and `fitPad` still add. */
    fitMetrics?: TextMetrics;
    /** A 'fit' column whose cell draws its words heavier or larger than the plain cell (a MarkCell weight="strong" price:
     *  'strong'; a name in --t-group: 'group') measures them in that type (DataTableLayout.ts cellMetrics), so the
     *  column is as wide as its words are drawn. Web only: a terminal cell is a cell. `fitMetrics` wins over it. */
    fitType?: CellType;
    /** The widest a 'fit' column asks for (default 320); a longer text is cut and gets its tooltip. A wrapping (`wraps`)
     *  'fit' column never goes below its longest word, whatever `minWidth` and `maxWidth` say. */
    maxWidth?: number;
    /** How the cell's text gives way when the column is narrower (terminal; the web cuts at the end with CSS):
     *  'end' (default) plain text, one "…" at the end; 'start' keeps the tail (an id, a host); 'path' keeps whole trailing
     *  path segments ("…/backup.tar.gz"); 'never' status words and verbs, never cut: the column takes its widest value
     *  (a StatusPill column with `fitMetrics` is 'never' by default). */
    cut?: 'end' | 'start' | 'path' | 'never';
    /** Monospace, tabular cell text (ids, hosts, counts). */
    mono?: boolean;
    /** Name in the view menu (and for header-width checks) when the header is not a plain string. */
    label?: string;
    /** A plain-string header that may break onto two lines at its last space ("Cores /" over "threads") rather than
     * drop its column: the column's floor is the wider of the two lines, and it still grows to the whole label when the
     * room allows, so the label breaks only in a narrow table. Tables only: the terminal's header is one line. Not with
     * stickyGroups: its group rows stick under a one-line header. */
    headerWraps?: boolean;
    /** The id of the column whose cell shows this column's words as its second line. With room to spare the words stand
     * in this column and each row is one line; with less, this column is the first to go and the cell draws the line
     * itself: it asks `useLineColumn(<this column's id>)` (kit) and leaves the line out while that is true. Give this
     * column `fitText`, and `fitText` with `fitPad` to each column that must stay whole beside it (the name first of all).
     * Web tables only: never a column of a list row, a card or a terminal. */
    lineOf?: string;
    /** Off until the user turns it on in the view menu. */
    defaultHidden?: boolean;
    /** Never hidden, by the view menu or by width (the name column). Implies priority 1. */
    pinned?: boolean;
    /** 1 (last to drop) to 4 (first to drop). Default 2. */
    priority?: 1 | 2 | 3 | 4;
    /** The least width this column's content needs (px). The pinned column defaults to 220;
     * others to their `width` in px, else 120. The header label's width is always respected. */
    minWidth?: number;
    /** Share of the spare width a column without `width` takes (default 1; pinned 2). */
    grow?: number;
    /** List presentation role: 'primary' (line 1, left), 'status' (line 1, right), 'lead'
     * (before the primary: an unread dot, a severity icon), 'meta' (line 2, in column order),
     * 'tail' (line 1, after the primary: a short count such as a conversation's emails; nothing when its cell is empty),
     * false (never in list rows). Unmarked columns fill line 2 by priority. */
    list?: ListRole;
    /** false: list rows only, never a table column (the mirror of `list: false`): a line-2 field a table shows elsewhere. */
    table?: false;
    /** On a list-only status (`table: false, list: 'status'`): the id of the table column that says the same in other
     * words. The table keeps that column as it keeps a status of its own: with no room for it the rows become list rows,
     * instead of the state going without a word. */
    statusOf?: string;
    /** A list or card field can show its column heading, always or when the row needs it. A string
     * supplies a custom label. By default the value stands alone. */
    listLabel?: boolean | string | ((row: TData) => boolean);
    /** A list-row field whose content wraps inside it onto the lines it needs, never cut and never past it (a link whose
     * words are its whole visible name): words and links wrap, a run with no break point breaks anywhere, atoms (Tag,
     * StatusPill) wrap whole between each other, and its listLabel wraps within its half of the field. Off by default:
     * plain text can shorten beside whole fields. A primary keeps the name on one line and can wrap its notes.
     * A multi-line lead spans both lines beside the name and metadata. */
    listWraps?: boolean;
    /** A list field that grows into the remaining space. Its cell decides which words to shorten. */
    listFill?: boolean;
    /** The list row's status stands in a column of its own right before the row's menu, level with it: a time, on one line
     * in every row. The row's word button stands before it. A narrow list keeps it at the end of line 1. The row's lead
     * and its controls then stand on the name's first line, not between the two lines. */
    listAtMenu?: boolean;
    /** The list row's status stands in the middle of the row, level with the lead and the menu: a time, before the
     * row's controls (in a rail, right before its menu), for lists whose rows all have the same ones or none. A narrow
     * list keeps it at the end of line 1. */
    listMiddle?: boolean;
    /** A table cell whose text wraps onto the lines it needs instead of ending in an ellipsis (a name that must show
     * whole): words wrap, a run with no break point breaks anywhere, and the row grows with its tallest cell (virtual
     * rows are measured, so they grow too). A row whose text fits one line keeps the table's row height. Content that
     * keeps its own one line (a Tag, a StatusPill, a truncating Link) stays whole and wraps as a unit. Off by default.
     * Table presentation only: the header, sorting, selection and keys are unchanged, and list rows and cards follow
     * `listWraps`. */
    wraps?: boolean;
    /** One or two plain sentences (an InfoTip, at most 200 characters) that explain the column: an InfoTip after the
     * header text in table presentation, and the list or card label (`listLabel`) as its term, so every presentation
     * carries it. A header tip alone is not the explanation of a number: numeric columns still want `listLabel`. The
     * list and cards title (the primary column) has no label, so its tip shows in table presentation only. */
    tip?: string;
    /** Cards presentation: 'foot' puts the field in the card's full-width footer (a usage block), false keeps it off
     * cards. Unmarked columns take their list role (title line, or one body line each). Cards only. */
    card?: 'foot' | false;
    /** @deprecated use priority. Hide while the table is narrower than this. */
    hideBelow?: number;
    /** Cells render through one stable host component, so a new `cell` function (columns rebuilt for a changed row or
     * handler) keeps the cell mounted: its state, focus and open menus survive a refresh. React compares a cell's hooks
     * from one render to the next, so change this key when the `cell` function really becomes a different component
     * (a different set of hooks); that cell then mounts afresh. */
    cellKey?: string | number;
  }
}

/** A marked row's tone (rowMark): 'acc' the highlight (Sign-in sessions' "This browser"), 'ink' (unread). */
export type DataTableMarkTone = 'acc' | 'ink';

/** A list-wide secondary action or switch (`toolbarActions`): a button or a Switch in the toolbar, an item of the view
 *  menu when the toolbar is tight. */
export interface ToolbarAction {
  id: string;
  /** Words from the page's strings (t('…')), never data: the toolbar draws them in the theme's capitals. */
  label: string;
  icon?: IconName;
  onPress?: () => void;
  /** A switch: on or off. A Switch in the toolbar, a checked item in the menu. */
  selected?: boolean;
  onSelectedChange?: (on: boolean) => void;
  isDisabled?: boolean;
  /** Working: the button shows its busy pulse and refuses presses (the menu item is disabled). */
  busy?: boolean;
  /** In the toolbar, the icon alone (the label is its name and tooltip). Needs `icon`. */
  iconOnly?: boolean;
}

/** A table read as one sheet (`sheet`): what the table asks of the page. The web's drawing only: the terminal's table takes
 *  no notice of it and draws its columns, groups and cells as ever. */
export interface TableSheet<T> {
  /** How many columns this row's cell in `columnId` reaches over, itself included (default 1): one answer for several
   *  columns is said once. The cells it covers are not drawn; as cards its label names every column it stands for. The
   *  terminal draws every cell, so give the covered cells their content too. */
  spanOf?: (row: T, columnId: string) => number;
}

/** The props of DataTable: pass a `view` (useDataView) for a standard list, or the plain data props for a simple table. */
export interface DataTableProps<T> {
  /** Optional presentation for list-detail rails. Never hides a selection control or a real lead. */
  railLayout?: {
    /** Use the same rail rows for a standalone list, such as the phone Computers view. */
    standalone?: boolean;
    omitEmptyLead?: boolean;
    /** A mark for a rail whose primary column is plain text. */
    mark?: IconName;
    reserveGutter?: boolean;
    /** Extra metadata under the entire row. Keep actions in the normal actions slot. */
    details?: (row: T) => ReactNode;
  };
  /** Accessible name of the table (resolved string). */
  label: string;
  /** The standard data view (useDataView): rows, search, chips, sort, paging, selection and the
   * open row all come from it, URL-kept. Pass it instead of data/search/filters/selection. */
  view?: DataView<T>;
  /** Records to display. */
  data?: readonly T[] | undefined;
  /** Column definitions retain the value type of each accessor. */
  columns: TableOptions<T>['columns'];
  /** Return a stable key across sorting and filtering. */
  getRowId?: (row: T) => string;
  /** The head of a row's ⋯ menu: its sign, name and one fact. Defaults to the row's own name (the primary column, when it is plain text). */
  menuAbout?: (row: T) => MenuAbout | undefined;
  /** A read is in progress. */
  isLoading?: boolean;
  /** A load error: ErrorState with Try again (or a warning band when stale data is kept). */
  error?: unknown;
  /** Retry the last unsuccessful read. */
  onRetry?: () => void;
  /** The error state's sentence, when the page knows better than "couldn't reach the server" (the server answered,
   *  and the answer is what failed). Absent: the kit's sentence. */
  errorBody?: ReactNode;
  /** Nothing exists yet: this EmptyState replaces the toolbar and the table. */
  empty?: ReactNode;
  /** Nothing exists yet, as words the kit draws (the strict Section's EmptySpec; 'primary' draws no action here): for a
   *  table with no state home around it, such as a list pane's, whose empty differs by the view shown (a folder, a
   *  box). `empty` wins when both are given. */
  emptySpec?: EmptySpec;
  /** `ticket`: an embedded table's nothing-yet state drawn as a blank ticket (a slot not filled yet: quiet line, an
   *  empty stub behind a tear line) inside its section. A list pane's or a bare table's empty state keeps its place;
   *  a table with rows, filtered, loading or failed is unchanged. */
  emptyAppearance?: 'ticket';
  /** "No <items> match" text for the no-match state (defaults to the kit's). */
  noMatch?: string;
  /** The no-match state's main action, where the same words can find more elsewhere (NoMatchState `further`). */
  noMatchFurther?: { readonly label: string; readonly onPress: () => void } | undefined;
  /** Search box: true, or its placeholder. URL-kept under `searchParam`. With a `view` the box
   * shows unless this is false. */
  search?: boolean | string;
  /** Query parameter that stores the current search. */
  searchParam?: string;
  /** Text a row matches on (defaults to its visible cell values). */
  searchText?: (row: T) => string;
  /** Available filters for this list. */
  filters?: readonly FilterChip[];
  /** The result count at the toolbar's end ("60 computers"); defaults to "60 rows". */
  countLabel?: (count: number) => string;
  /** Row activation (click, Enter): opens the detail or inspector. false: rows open nothing, so they get
   * no open affordance (no pointer, no data-row-opens), not even the view's default open. */
  onRowAction?: ((row: T) => void) | false;
  /** The keyboard-active row moved (side inspectors follow it). */
  onActiveChange?: (row: T) => void;
  /** The open row (list/detail selection): selected look. */
  activeId?: string;
  /** Multi-select with checkboxes; pair with bulkActions. `'pick'`: the table only picks rows (a picker inside a
   * form): rows open nothing, not even the view's default open, so a click anywhere on a row toggles it. Plain `true`
   * does the same when the table has no row action (`onRowAction={false}` or no handler); with one, a click opens.
   * `'pickOne'`: as `'pick'` with one row at most: a radio leads each row (one shared name), and a click, Space or
   * Enter picks the row. */
  selectable?: boolean | 'pick' | 'pickOne';
  /** `selectable="pickOne"` only: the panel's confirm (its footer primary) as one step. Enter or a double click on a
   *  row picks it and confirms it; a click, Space or x still only picks. Inside a locked Form nothing picks or confirms. */
  onPickConfirm?: (row: T) => void;
  /** Stable keys of the selected rows. */
  selectedIds?: ReadonlySet<string>;
  /** Receive the next set of selected keys. */
  onSelectionChange?: (ids: Set<string>) => void;
  /** Actions for the current selection. */
  bulkActions?: (rows: T[]) => ReactNode;
  /** Keep Select in sight on lists with optional checks. In a narrow list its label becomes the icon's tooltip. */
  selectInToolbar?: boolean;
  /** For a list in a narrow pane: while rows are picked, their bar (count, actions, Clear) stands alone in the toolbar's
   *  place; both do not fit beside each other there. The terminal's toolbar wraps and keeps both. */
  bulkAlone?: boolean;
  /** The view menu's Select line in the page's own words, where they say what the picks are for ("Select chats to export"). */
  selectLabel?: string;
  /** That line's icon: a tick reads as "on" beside the ticked choices below it. */
  selectIcon?: IconName;
  /** Every action of a row, declared once (⋯ menu, inline button, hover icons, keys). */
  actions?: (row: T) => readonly RowActionEntry[];
  /** For a long list whose row menus take work to make: a word for what the row's end needs (its buttons and their words, whether
   *  it has a ⋯). Of the rows not in sight one menu per word is made, to keep the width of the column; without it each
   *  row's. Two rows that need another width must never say the same word. */
  actionsAlike?: (row: T) => string;
  /** Controls at the end of the toolbar (a secondary action; the primary lives in the page header). They take a
   *  second row of their own when the toolbar has no room left; prefer `toolbarActions`, which fold into the view menu. */
  toolbarEnd?: ReactNode;
  /** A message list's "Mark all read (25)": at the end of the toolbar, drawn while `count` is above 0. Unlike `toolbarEnd`
   *  it is no switch of the list, so the toolbar's own actions and Refresh keep their places beside it; where the row has
   *  no room for it beside a `toolbarEnd`, it is an item of the view menu. The press is given the rows this page of the
   *  list draws (not those on another page or in a collapsed group), so it can ask before it marks what was never in sight. */
  markAll?: MarkAllOf<T>;
  /** Secondary actions and switches of the list (Show usage, Explain…): in the toolbar while it has room, items of the
   *  view menu when it is tight. Their results go in `toolbarNote`, never in the toolbar row. */
  toolbarActions?: readonly ToolbarAction[];
  /** A line under the toolbar for what a toolbar action said (an Outcome, a Band, a role=status note). Drawn only
   *  while it holds text. */
  toolbarNote?: ReactNode;
  /** Where the chip filters go. 'row' (default): in the toolbar row, folding into the Filters button when the row is
   *  tight. 'tier': segmented filters stay in the row after the search; every chip filter sits in one flush bar under
   *  it that fills the width and wraps, so each stays reachable at every table width. List rows and a table narrower
   *  than the narrow toolbar keep 'row'. */
  filterBar?: 'row' | 'tier';
  /** The toolbar's control size: '32' makes its search, filters, view choice, view options and Refresh the compact
   *  size (`--ctl-h-compact`; `--touch-min` on a coarse pointer), as the Files page asks. Default: `--tb-ctl-h-default`. */
  toolbarSize?: ToolbarSize;
  /** The shared Cards / List choice (usePresentation). DataTable draws it in the toolbar: with words, as icons, or in
   *  the view menu when tight; it hides beside a detail pane, where the list is forced and the choice changes nothing.
   *  `items` offers other choices with the page's words (Files: List / Icons); default Cards / List. */
  presentChoice?: { value: Presentation; onChange: (p: Presentation) => void; items?: readonly PresentationItem[] };
  /** Reads the list again: a Reload icon at the right end of the toolbar. */
  onRefresh?: () => void;
  /** Remembers density, hidden columns and collapsed groups on this device. */
  storageKey?: string;
  /** Sort to use on first render. */
  initialSort?: SortingState;
  /** URL parameter that keeps the sort ('name' / '-name'). Default 'sort'; false keeps it in
   * memory (the default for `bare` tables). Two full tables on one page need distinct names. */
  sortParam?: string | false;
  /** Hide the ⚙ view menu. */
  noViewMenu?: boolean;
  /** Force a presentation; default follows the table's width. 'cards' is never chosen automatically: a page asks for
   *  it (the shared Cards/List switch), and it holds at every width, reflowing to one column. 'icons' is the folder
   *  grid: tiles of the row's lead cell drawn large and its primary cell under it; a click selects, a double
   *  click or Enter opens, a right click opens the row menu, arrows move in two dimensions. Never chosen automatically. */
  presentation?: 'auto' | 'table' | 'list' | 'cards' | 'icons';
  /** Cards presentation only: the page draws each card itself (its own frame, greys and layout) inside the kit's row,
   *  which keeps focus, keys, selection, the row menu and paging. `check` is the row's selection checkbox (null when
   *  the table has none) and `menu` its row menu (null when the row has no actions). The grid then takes the wider
   *  cards' track (420 px), a --sp-3 gap and no kit border, background or padding on the row. Without it, the kit's
   *  own card. */
  cardRender?: (row: T, slots: { check: ReactNode | null; menu: ReactNode | null }) => ReactNode;
  /** The kit's own cards only (no `cardRender`): 'stack' (default) is the card grid; 'rail' (the Servers
   *  cards) gives each card the panel's whole width, its title and fields on a 300 px tinted rail at the
   *  start and its footer beside them, from a 940 px table (900 px of cards). Narrower, the stacked card grid, its
   *  own track included. 'band' (the Projects cards) puts the title and the row
   *  menu in one 48 px band at the card's top, the card head's grey over its rule, with the fields under it; foot cells
   *  keep the bottom band, which then holds no menu. */
  cardShape?: 'stack' | 'rail' | 'band';
  /** Groups rows into collapsible sections; rows without a group come first. */
  groupBy?: (row: T) => string | undefined;
  /** Related entries collected under a common heading. */
  groups?: readonly TableGroup[];
  /** The one group asking for a response in this rail. Its count stays visible when collapsed. */
  attentionGroup?: string;
  /** How a group's header row is laid out. 'inline' (default): the title, count, `text` and `extra` on one line
   *  (`text` under the name on a narrow header). 'stacked': the title and count on the first line, the `extra` across the whole second line (its
   *  own start and end), more room around both. Either way the group's rows are indented under its label.
   *  A stacked table is never virtual: its headers are taller than the fixed row estimate.
   *  'plain': a heading that folds nothing, for a short list that only wants an order: the title, and the count at the
   *  row's end. Its rows keep the place they have in a list without groups; `text` and `extra` are not drawn. The
   *  terminal draws every group its own way. */
  groupHeader?: 'inline' | 'stacked' | 'plain';
  /** A group's header row sticks under the table header while its rows scroll past it, the next group's
   *  taking its place; with virtual rows the header in force is kept drawn. Defaults on for inline rail headers.
   *  Cards and icons lay rows out as a grid. */
  stickyGroups?: boolean;
  /** Controlled collapse: the ids of the collapsed groups (the page opens a group by leaving it
   * out). With it, a header press calls `onCollapsedGroupsChange` and nothing is remembered. */
  collapsedGroups?: readonly string[];
  /** Receive the updated set of collapsed groups. */
  onCollapsedGroupsChange?: (ids: string[]) => void;
  /** Sub-parts under a row (indented sub-table); a chevron opens them. */
  renderExpanded?: (row: T) => ReactNode;
  /** Decide which rows can reveal details. */
  canExpand?: (row: T) => boolean;
  /** A row to open from outside (Schedules' See output opens a run in History): once per `seq`, an expandable row is
   * expanded, brought to the top of the view and its toggle focused. `onRowOpened(seq)` answers once it is handled,
   * also when no such row is shown (the caller then drops the ask). */
  openRow?: { id: string; seq: number };
  /** Report a row opening. */
  onRowOpened?: (seq: number) => void;
  /** Client paging: rows per page, with the page number kept in the URL (`pageParam`). */
  pageSize?: number;
  /** Query parameter that stores the current page. */
  pageParam?: string;
  /** Server paging or a capped read: how many exist. Shows "Showing 50 of 312". */
  total?: number;
  /** 'newest' words the note "Showing newest 50 of 312" (logs, notifications). */
  totalOrder?: 'newest' | 'first';
  /** Request the next batch of entries. */
  onLoadMore?: () => void;
  /** More entries are being fetched. */
  loadingMore?: boolean;
  /** Virtual rows; defaults to on above 200 rows. */
  virtual?: boolean;
  /** Fill the region and scroll inside (default). In a scrolling card, use false with a view's pageSize and more. */
  fill?: boolean;
  /** The most height of the scroll box in px; past it the rows scroll inside the frame, the column header stays pinned
   * and the footer (Show more) stays below. Rows keep their own focus, so arrow keys reach every row and scroll to it. */
  maxHeight?: number;
  /** With fill={false}: the search line and the column heading stay in sight while the page or pane around the table scrolls, below
   *  --pin-top (kit/layouts/pinned.ts; a [data-pin-scope] around the table names it). */
  pinned?: boolean;
  /** Marks a row with a bar on its first cell and a wash (tokens --dt-mark-bar-<tone>/--dt-mark-wash-<tone>).
   * The mark is decorative: the row's own words must say why it is marked (a Tag such as "This browser"). */
  rowMark?: (row: T) => DataTableMarkTone | false | undefined;
  /** In a rail, a row's inline word is a text action on its line (no plate, no corner, never taller than the line), for
   * a rail whose rows end in words or marks at one x. Off: the word keeps its button. */
  railTextWord?: boolean;
  /** List rows: while some row has a ⋯, a row without one keeps its place free, so every word button ends on one line
   * and a row that loses its last menu entry (a message, once it is read) moves nothing. */
  menuRoom?: boolean;
  /** The pager names what it counts with `countLabel` ("1–20 of 23 Bots"), where a group's own count sits beside it. */
  pagerNamed?: boolean;
  /** 'dashed': dashed row lines, a shaded header over a dashed line, tabular
   * figures. Default 'solid'. */
  lines?: 'solid' | 'dashed';
  /** No toolbar, footer or panel border (small embedded tables). */
  bare?: boolean;
  /** A few things side by side on the page itself (Compare plans), with `bare` and `fill={false}`. The first column takes a
   *  third and the others share the rest; a header may be more than a word (a name, a price, a button) and stays in sight
   *  at the top of the page's scroll; `groups` are plain headings (no fold, no count, no indent); `spanOf` lets a cell
   *  reach over the columns after it. As cards the rows stand under one another as one list. It draws one frame around
   *  itself, with the corner, inset and line of a group of tiles. Unset: a table as ever. */
  sheet?: TableSheet<T>;
  /** The density the table starts in. The person's own choice in the view menu, remembered under `storageKey`, wins. */
  density?: 'normal' | 'compact';
  /** A theme's density for this table: applied while the person has not chosen one in the View
   *  menu, and followed when it changes (a theme switch redraws, nothing is written). Beats an unmarked stored density
   *  and `density`. Unset: the theme context's (TableTheme, set by the composed page), else none. */
  densityDefault?: 'normal' | 'compact';
  /** A preview of a theme draws this table: it writes nothing to storage, whatever the person does in it. The theme
   *  context's `preview` and a live shell preview (core/themeApply) count too. */
  preview?: boolean;
  /** Extra class for the component root. */
  className?: string;
  /** Rows can be dragged (table, list and icons; not cards): the page's type and payload (drag.tsx). */
  rowDrag?: RowDrag<T>;
  /** The table takes drops on its rows and its body, the empty state included (drag.tsx). */
  drop?: DropTarget<T>;
}

/** DataTable.module.css --group-indent (--rail-lead + --rail-gap): how much further in a row under a group starts. */
const GROUP_INDENT = 24;

function rowText(row: Row<unknown>): string {
  return row
    .getAllCells()
    .map((c) => {
      const v = c.getValue();
      return typeof v === 'string' || typeof v === 'number' ? String(v) : '';
    })
    .join(' ')
    .toLowerCase();
}

function colId<T>(c: ColumnDef<T, unknown>): string | undefined {
  return c.id ?? (c as { accessorKey?: string }).accessorKey;
}

/** The ids of the `table: false` leaf columns, inside groups too, resolved as TanStack does (id, else the accessor key
 *  with dots as underscores, else a string header), so a sort by one is always found. */
function listOnlyIds<T>(columns: ColumnDef<T, unknown>[], out = new Set<string>()): Set<string> {
  for (const c of columns) {
    const sub = (c as { columns?: ColumnDef<T, unknown>[] }).columns;
    if (sub?.length) {
      listOnlyIds(sub, out);
      continue;
    }
    if (c.meta?.table !== false) continue;
    const key = (c as { accessorKey?: string }).accessorKey;
    const id = c.id ?? (key ? key.replace(/\./g, '_') : typeof c.header === 'string' ? c.header : undefined);
    if (id !== undefined) out.add(id);
  }
  return out;
}

type Stored = TablePrefs;

function readStored(key: string | undefined): Stored {
  if (!key) return {};
  try {
    return decodeTablePrefs(window.localStorage.getItem(tablePrefsKey(key)));
  } catch {
    return {};
  }
}

/** Writes the fields a person just changed, merged into the stored entry (the terminal's fields and the chosen marks
 *  stay). Called only from a View menu or group action, never on mount, a theme switch or a preview's end, so a stored
 *  value is always one the person chose. */
function writeStored(key: string | undefined, v: Stored, preview: boolean): void {
  // A theme the person only previews leaves no saved view behind (core/themeApply.ts).
  if (!key || preview || themePreviewLive()) return;
  try {
    const k = tablePrefsKey(key);
    window.localStorage.setItem(k, mergeTablePrefs(window.localStorage.getItem(k), v));
  } catch {
    /* storage refused: the view just isn't remembered */
  }
}

// A header's InfoTip: its 24 px box (44 px on a coarse pointer, --touch-min) and the gap before it.
const TIP_W = 28;
const TIP_W_COARSE = 48;
/** The selection column (.colCheck): 40 with a mouse, --touch-min (44) on a coarse pointer. The plan reserves what is drawn,
 *  so a planned table (overflow-x hidden) never ends 4 px past its scroller on touch. */
const CHECK_W = 40;
/** A cut frame's actions cell ends --table-cut-clear (the 18 px slant plus the focus ring's 4 px) from the frame, not
 *  --sp-2 (8): 14 px more, so the last row's ⋯, its hover square and focus ring sit clear of the slant.
 *  Every row, so the ⋯ stay in one line. */
const CUT_END = 18 + 4 - 8;
const CHECK_W_COARSE = 44;
function menuOf(entries: readonly RowActionEntry[]): MenuEntry[] {
  return entries.map((e) => (e === '-' ? e : { ...e, shortcut: e.shortcut ?? e.key?.toUpperCase() }));
}

function headerLabel<T>(c: ColumnDef<T, unknown>): string {
  return c.meta?.label ?? (typeof c.header === 'string' ? c.header : '');
}

/** The width a scroll box has for its rows, read at once: without its bar, or the room it keeps for one (--keep-room), or
 *  would keep as a table (--plan-room: a list of a table that picks its form by this width).
 *  From the computed width, never getBoundingClientRect: a dialog that opens by growing is still small there, and its
 *  table would start as a list. Undefined where nothing has a size (a hidden box, a test DOM).
 *  That width holds the box's padding, and one look keeps a selected row's bar in it, before the rows (--bar-out): not theirs. */
function roomNow(box: HTMLElement): number | undefined {
  const cs = getComputedStyle(box);
  const before = Number.parseFloat(cs.getPropertyValue('padding-inline-start')) || 0;
  const whole = (/^\d+(?:\.\d+)?px$/.test(cs.width) ? Number.parseFloat(cs.width) : 0) - before;
  const keep = Math.max(...['--keep-room', '--plan-room'].map((v) => Number.parseFloat(cs.getPropertyValue(v)) || 0));
  const room = whole - Math.max(box.offsetWidth - box.clientWidth, keep);
  return whole > 0 && room > 0 ? room : undefined;
}

/** A header's words. A plain-string header with meta.headerWraps keeps the words before its last space on one line, so
 * when its column is narrow it breaks there and only there: "Cores /" over "threads" (plain spaces, so its accessible
 * name is the label as written). Any other header: undefined (the caller renders it as TanStack does). */
function headerWords<T>(c: ColumnDef<T, unknown>, asList: boolean): ReactNode {
  const header = c.header;
  if (typeof header !== 'string' || !c.meta?.headerWraps || asList) return undefined;
  const lines = headerLines(header);
  if (lines.length === 1) return header;
  return (
    <>
      <span className={s.thKeep}>{lines[0]}</span> {lines[1]}
    </>
  );
}

/** Kept rows under a failed refresh: the warning band says the rows may be old, then why (the error's mapped
 *  sentence), Try again, and the error's Details with "Copy details for support" (AGENTS.md "Errors"). */
function StaleBand({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const t = useStrings(kitStrings);
  const ts = useStrings(stateStrings);
  const info = useErrorInfo(error);
  const why = info ? errorSentenceNode(info, undefined, ts) : undefined;
  // The kit's warning Band, flush in the table's frame as a toolbar note is (a hairline below, the icon in the lead
  // column): the same words, Retry and Details as before, in the one look every stale or refused read has.
  return (
    <Band
      tone="warn"
      size="table"
      flush
      error={info ? error : undefined}
      actions={
        onRetry && !keyRefused(info) && (
          <Button variant="ghost" size="sm" onPress={onRetry}>
            {t('action.retry')}
          </Button>
        )
      }
    >
      {t('table.staleData')}
      {why && <> {why}</>}
    </Band>
  );
}

/** The one component type every function cell renders as. TanStack's flexRender makes a cell function the component
 * type itself, so columns rebuilt for changed props (a new row, a new handler) would give every cell a new type and
 * remount it: a keyboard user's focus on a row's Stop button would be lost at each refetch. Here the type never changes
 * and `render` is just called, so the cell's hooks live in this host and a new function keeps them. The host is keyed
 * by its column (a list, card or tile slot that a different column takes over mounts afresh) and by ColumnMeta.cellKey
 * (the way a column asks for a fresh mount itself). */
function CellHost<T>({ render, ctx }: { render: (ctx: CellContext<T, unknown>) => ReactNode; ctx: CellContext<T, unknown> }) {
  const drawn = render(ctx);
  return <>{latinDir(drawn) ? <bdi dir="ltr" className={s.latin}>{drawn}</bdi> : drawn}</>;
}

/** The same for a sheet's header: a rebuilt column keeps what its header holds mounted. */
function HeadHost<T>({ render, ctx }: { render: (ctx: HeaderContext<T, unknown>) => ReactNode; ctx: HeaderContext<T, unknown> }) {
  return <>{render(ctx)}</>;
}

/** A column's cell: a plain function through the stable host; anything else flexRender knows (an element, a string, a
 * memo or class component) through flexRender. */
function renderColumnCell<T>(cell: Cell<T, unknown>): ReactNode {
  const def = cell.column.columnDef.cell;
  const ctx = cell.getContext();
  // Plain text has no component state. Custom cell renderers still own a stable hook boundary.
  if (def === textCell) return textCell(ctx);
  if (typeof def === 'function' && !(def.prototype && 'isReactComponent' in def.prototype)) {
    return <CellHost<T> key={`${cell.column.id}\u0000${cell.column.columnDef.meta?.cellKey ?? ''}`} render={def as (c: CellContext<T, unknown>) => ReactNode} ctx={ctx} />;
  }
  return flexRender(def, ctx);
}

/** The cell of a column without its own `cell` (TanStack's default shows the value as text): a string's web addresses
 * become links (`autolink`, a secret-shaped address masked), and a value that is one address whole is cut at the end in
 * its one-line cell with the full shown text in a tooltip. Any other value shows as text. */
function textCell<T>(ctx: CellContext<T, unknown>): ReactNode {
  const v = ctx.renderValue();
  if (typeof v !== 'string') return (v as { toString?: () => string } | null | undefined)?.toString?.() ?? null;
  const parts = autolink(v, { look: 'nav' });
  if (Array.isArray(parts) && parts.length === 1) return <ExtLink url={v} look="nav" truncate />;
  // On a right-to-left page a text without a letter of its script (a path, a name) reads from the left and is cut at its
  // end; code with such a letter keeps its own direction. Everywhere else the text stands as it is.
  if (latinDir(v)) return <bdi dir="ltr" className={s.latin}>{parts}</bdi>;
  return ctx.column.columnDef.meta?.mono ? <OwnDirection text={v}>{parts}</OwnDirection> : parts;
}

/** One `toolbarActions` entry drawn in the toolbar: a Switch, an icon button, or a button with its words, each a toolbar
 *  control (as tall as the search field beside it). */
function ToolbarActionControl({ a }: { a: ToolbarAction }) {
  if (a.onSelectedChange) return <Switch label={a.label} isSelected={Boolean(a.selected)} onChange={a.onSelectedChange} isDisabled={a.isDisabled} />;
  if (a.iconOnly && a.icon) return <IconButton icon={a.icon} size="toolbar" label={a.label} isDisabled={a.isDisabled || a.busy} onPress={a.onPress} />;
  return (
    <Button size="toolbar" variant="ghost" icon={a.icon} busy={a.busy} isDisabled={a.isDisabled} onPress={a.onPress} className={s.tbWords}>
      {a.label}
    </Button>
  );
}

/** The page control that has the focus: its element, and its place among the page's controls. */
type HeldFocus = { el: HTMLElement; at: number } | null;
const controlsIn = (box: HTMLElement | null): HTMLElement[] => (box ? [...box.querySelectorAll<HTMLElement>('button, a[href], input, [tabindex="0"]')] : []);

/** The page's own controls in the toolbar (`toolbarEnd`). They are drawn anew when they move to the second row or back,
 *  which pressing one can cause ("Select all" becomes the longer "Clear all"): the one that had the focus gets it back. */
function PageEnd({ held, children }: { held: { current: HeldFocus }; children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const was = held.current;
    if (!was || was.el.isConnected || (document.activeElement && document.activeElement !== document.body)) return;
    controlsIn(box.current)[was.at]?.focus({ preventScroll: true });
  }, [held]);
  return (
    <span
      ref={box}
      className={s.pageEnd}
      onFocus={(e) => {
        // A control's popup is drawn elsewhere, and its focus arrives here through React.
        if (e.currentTarget.contains(e.target)) held.current = { el: e.target, at: controlsIn(e.currentTarget).indexOf(e.target) };
      }}
      onBlur={() => { held.current = null; }}
    >
      {children}
    </span>
  );
}

const defaultRowId = (row: unknown) => String((row as { id?: unknown }).id);

/** DataTable groups and pages flat rows itself. Keep TanStack's cell and accessor caches on unchanged rows.
 * A different column definition invalidates the cached values even when its column id stays the same. */
function flatRowModel<T>(table: Table<T>): () => RowModel<T> {
  let last: RowModel<T> | undefined;
  let data: T[] | undefined;
  let columns: TableOptions<T>['columns'] | undefined;
  let identify: TableOptions<T>['getRowId'];
  return () => {
    const next = table.options;
    if (last && next.data === data && next.columns === columns && identify === next.getRowId) return last;
    const previous = next.columns === columns ? last : undefined;
    const rows = next.data.map((item, index) => {
      const old = previous?.rows[index];
      const same = old && Object.is(old.original, item);
      if (same && identify === next.getRowId) return old;
      const id = next.getRowId?.(item, index) ?? String(index);
      return same && id === old.id ? old : createRow(table, id, item, index, 0);
    });
    data = next.data;
    columns = next.columns;
    identify = next.getRowId;
    const sameOrder = previous && previous.rows.length === rows.length && rows.every((row, i) => row.id === previous.rows[i]?.id);
    if (sameOrder && rows.every((row, i) => row === previous.rows[i])) return previous;
    const rowsById: Record<string, Row<T>> = sameOrder ? { ...previous.rowsById } : {};
    for (const row of rows) if (!sameOrder || row !== previous.rows[row.index]) rowsById[row.id] = row;
    last = { rows, flatRows: rows, rowsById };
    return last;
  };
}

/** Esc that ends a list's selection: not a key something else took, not in a field, not in or under an open dialog or menu. */
function escEndsSelecting(e: { key: string; defaultPrevented: boolean; target: EventTarget | null }): boolean {
  if (e.key !== 'Escape' || e.defaultPrevented) return false;
  const el = e.target instanceof Element ? e.target : null;
  if (el instanceof HTMLElement && (el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return false;
  if (el?.closest('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [aria-modal="true"]')) return false;
  return document.querySelector('[aria-modal="true"], [role="menu"]') === null;
}

/** The Hub's table: one set of columns drawn as a table, 2-line list rows, cards or icon tiles, with search, filters,
 *  sort, selection, row actions, groups and paging. */
export const DataTable = memo(TableView, sameListProps) as typeof TableView;

// The grid gives the action the remainder after the group name. Remember the
// worded width while the same, potentially focused, control shows just its sign.
function fitGroup(extra: HTMLSpanElement | null) {
  if (!extra || typeof ResizeObserver === 'undefined') return;
  const content = extra.firstElementChild;
  if (!content) return;
  let room = 0;
  let full = 0;
  const observer = new ResizeObserver(entries => {
    const folded = extra.hasAttribute('data-sign');
    for (const entry of entries) {
      if (entry.target === extra) room = entry.contentRect.width;
      else if (!folded) full = entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width;
    }
    extra.toggleAttribute('data-sign', full > room);
  });
  const buttons = content.querySelectorAll<HTMLElement>('button, a[href]');
  const titles: HTMLElement[] = [];
  for (const button of [content, ...buttons]) {
    if (!(button instanceof HTMLElement) || !button.matches('button, a[href]') || button.title) continue;
    const name = button.getAttribute('aria-label') || button.textContent?.trim();
    if (!name) continue;
    button.title = name;
    titles.push(button);
  }
  observer.observe(extra);
  observer.observe(content, { box: 'border-box' });
  return () => {
    observer.disconnect();
    extra.removeAttribute('data-sign');
    for (const button of titles) button.removeAttribute('title');
  };
}

/** What the end of a row needs (actionsWidth): its hover icons, the width of its button, whether it has a ⋯ and a chevron. */
interface EndNeed { readonly hover: number; readonly inline: number; readonly menu: boolean; readonly chevron: boolean }
const NO_NEED: EndNeed = { hover: 0, inline: 0, menu: false, chevron: false };
const widestNeed = (needs: readonly EndNeed[]): EndNeed => needs.reduce((w, n) => ({
  hover: Math.max(w.hover, n.hover), inline: Math.max(w.inline, n.inline), menu: w.menu || n.menu, chevron: w.chevron || n.chevron,
}), NO_NEED);
function endNeedWidth({ hover, inline, menu, chevron }: EndNeed): number {
  const w = hover * HOVER_W + inline + (menu ? MENU_W : 0) + (chevron ? MENU_W : 0);
  return w > 0 && !menu && !chevron ? w + CELL_PAD : w;
}
const sameRows = <T,>(a: readonly T[] | undefined, b: readonly T[] | undefined): boolean => a === b || (!!a && !!b && a.length === b.length && a.every((r, i) => r === b[i]));

function TableView<T>(props: DataTableProps<T>) {
  const view = props.view;
  // The slanted close: a framed table that is no rail and sits in no card gets the cut corner (CardEdge.module.css).
  const outermost = useCardCut()['data-card-cut'] !== undefined;
  const {
    label,
    columns,
    onRetry,
    errorBody,
    empty,
    emptySpec,
    emptyAppearance,
    noMatch,
    noMatchFurther,
    searchParam = 'q',
    searchText,
    countLabel,
    onActiveChange,
    selectable,
    bulkActions,
    selectInToolbar,
    bulkAlone,
    selectLabel,
    selectIcon,
    actions,
    actionsAlike,
    toolbarEnd,
    markAll,
    toolbarActions,
    toolbarNote,
    toolbarSize,
    filterBar = 'row',
    presentChoice,
    onRefresh,
    storageKey,
    initialSort,
    noViewMenu,
    presentation = 'auto',
    cardRender,
    cardShape = 'stack',
    groupBy: ownGroupBy,
    groups: ownGroups,
    groupHeader = 'inline',
    stickyGroups,
    collapsedGroups,
    onCollapsedGroupsChange,
    renderExpanded,
    canExpand,
    openRow: openAsk,
    onRowOpened,
    pageParam = 'page',
    totalOrder = 'first',
    loadingMore,
    virtual,
    fill = true,
    maxHeight,
    pinned = false,
    rowMark,
    railTextWord,
    menuRoom,
    pagerNamed,
    lines = 'solid',
    bare,
    sheet,
    className,
    rowDrag,
    drop,
  } = props;
  // A view supplies the data and every piece of state; the plain props stay for simple tables.
  // hasData: rows of this context exist; after a context switch there are none (loading or error).
  const data = view ? (view.hasData && (view.rows.length > 0 || !view.isLoading) ? view.rows : undefined) : props.data;
  // One row identity: with a view, the view's (its picks, its open row and its selectedRows read the same ids the
  // checkboxes write); a plain table takes its own, else the rows' `id`.
  const getRowId = view ? view.getRowId : (props.getRowId ?? defaultRowId);
  const isLoading = view ? view.isLoading : props.isLoading;
  const error = view ? view.error : props.error;
  const search = view ? (props.search === false || !view.searchable ? false : (props.search ?? true)) : props.search;
  const filters = view ? view.chips : props.filters;
  const activeId = props.activeId ?? view?.activeId;
  const pickOne = selectable === 'pickOne';
  const onRowAction = props.onRowAction === false || selectable === 'pick' || pickOne ? undefined : (props.onRowAction ?? (view ? (r: T) => view.open(getRowId(r)) : undefined));
  // A selectable table with nothing to open is a picker: a click on the row picks it.
  const pick = Boolean(selectable) && !onRowAction;
  const selectedIds = props.selectedIds ?? (selectable ? view?.selected : undefined);
  const onSelectionChange = props.onSelectionChange ?? view?.setSelected;
  const pageSize = view ? undefined : props.pageSize;
  // A grouped view (useDataView `group`) draws its groups when the page passes neither groupBy nor groups of its
  // own; a group's count is its whole match, not only the rows on this page.
  const viewGroups = ownGroupBy || ownGroups ? undefined : view?.groups;
  const groupBy = ownGroupBy ?? (viewGroups ? view?.groupOf : undefined);
  const groups = useMemo<readonly TableGroup[] | undefined>(
    () => ownGroups ?? viewGroups?.map((g) => ({ id: g.id, label: g.label, count: g.count })),
    [ownGroups, viewGroups],
  );
  // Nested groups (TableGroup.parent): the table's own groups only.
  const parents = useMemo(() => (viewGroups ? undefined : groupParents(groups)), [groups, viewGroups]);
  const total = view ? (props.total ?? (view.matched > view.rows.length ? view.matched : undefined)) : props.total;
  // With a view, its own "Show more" comes first; past the rows the page has read (`total` above them), the
  // page's server Load more.
  const serverMore = view ? !view.canShowMore && props.onLoadMore !== undefined && total !== undefined && view.total < total : false;
  const onLoadMore = view ? (view.canShowMore ? view.showMore : serverMore ? props.onLoadMore : undefined) : props.onLoadMore;
  const t = useStrings(kitStrings);
  const tt = useStrings(tableStrings);
  const pane = useListPane();
  const detail = useDetailPane();
  // A split can change the list's framing while its search still has focus.
  const localTools = Boolean(bare || !outermost || detail || (pane.flush && !pane.list));
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const toolbarAt = useCallback((el: HTMLDivElement | null) => {
    toolbarRef.current = el;
    const ends = el && pinned ? [pinHeight(el, '--pin-tools'), el.parentElement && clearOfPins(el.parentElement)] : [];
    return () => { toolbarRef.current = null; for (const end of ends) end?.(); };
  }, [pinned]);
  const searchInput = useRef<HTMLInputElement>(null);
  const [headSearch, setHeadSearch] = useState(false);
  const [headCount, setHeadCount] = useState(false);
  const stored = useMemo(() => readStored(storageKey), [storageKey]);
  const [urlQuery, setUrlQuery] = useSearchParam(view ? '__noq' : searchParam);
  const query = view ? view.q : urlQuery;
  const setQuery = useCallback(
    (v: string | undefined, opts?: { replace?: boolean }) => (view ? view.setQ(v ?? '') : setUrlQuery(v, opts)),
    [view, setUrlQuery],
  );
  const sortParam = view ? false : (props.sortParam ?? (bare ? false : 'sort'));
  const [sortUrl, setSortUrl] = useSearchParam(sortParam || '__nosort');
  const [pageUrl, setPageUrl] = useSearchParam(pageSize ? pageParam : '__nopage');
  // A column with `table: false` has no header to sort by: it is never a sort, from the URL, the view or initialSort.
  // Only flagged ids are dropped (listOnlyIds); every other sort is left as it was.
  const listOnly = useMemo(() => listOnlyIds(columns), [columns]);
  const knownIds = useMemo(() => new Set(columns.map((c) => colId(c)).filter((x): x is string => x !== undefined && !listOnly.has(x))), [columns, listOnly]);
  const [sortLocal, setSortLocal] = useState<SortingState>(initialSort ?? []);
  const viewSort = view?.sort;
  const sorting = useMemo<SortingState>(() => {
    const known = (s: SortingState): SortingState => (listOnly.size ? s.filter((x) => !listOnly.has(x.id)) : s);
    if (view) return viewSort ? known([viewSort]) : [];
    if (!sortParam) return known(sortLocal);
    return sortUrl === undefined ? known(initialSort ?? []) : parseSort(sortUrl, knownIds);
  }, [view, viewSort, sortParam, sortLocal, sortUrl, initialSort, knownIds, listOnly]);
  const setSorting = useCallback(
    (updater: SortingState | ((old: SortingState) => SortingState)) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater;
      if (view) view.setSort(next[0] ? { id: next[0].id, desc: next[0].desc } : undefined);
      else if (sortParam) setSortUrl(formatSort(next), { replace: true });
      else setSortLocal(next);
    },
    [view, sorting, sortParam, setSortUrl],
  );
  // Density: the person's choice (made here, or stored with its chosen mark) > the theme's default (reactive) > today's
  // start (an unmarked stored density, the page's own, normal). Nothing inherited is ever written (writeStored).
  const theme = useTableTheme();
  const preview = Boolean(props.preview ?? theme.preview);
  const [ownDensity, setOwnDensity] = useState<'normal' | 'compact' | undefined>(undefined);
  const density = tableDensity(stored, ownDensity, props.densityDefault ?? theme.densityDefault, props.density);
  const chooseDensity = (d: 'normal' | 'compact') => {
    setOwnDensity(d);
    writeStored(storageKey, { density: d, chosen: { density: true } }, preview);
  };
  const startVisibility = (): VisibilityState => {
    const v: VisibilityState = {};
    for (const c of columns) {
      const id = colId(c);
      if (id && c.meta?.defaultHidden) v[id] = false;
    }
    // A pinned column is never hidden, whatever the stored list says.
    const pinned = new Set(columns.filter((c) => c.meta?.pinned).map((c) => colId(c)));
    for (const id of stored.hidden ?? []) if (!pinned.has(id)) v[id] = false;
    for (const id of stored.shown ?? []) v[id] = true;
    return v;
  };
  const startCollapsed = (): Set<string> => new Set(stored.collapsed ?? (groups ?? []).filter((g) => g.defaultCollapsed).map((g) => g.id));
  const [visibility, setVisibility] = useState(startVisibility);
  const [ownCollapsed, setOwnCollapsed] = useState(startCollapsed);
  // Another table drawn at this place (a tab that swaps its table): density, columns and folded groups start again from
  // that table's own entry, before anything is drawn. Nothing is written.
  const [keyDrawn, setKeyDrawn] = useState(storageKey);
  if (keyDrawn !== storageKey) {
    setKeyDrawn(storageKey);
    setOwnDensity(undefined);
    setVisibility(startVisibility());
    setOwnCollapsed(startCollapsed());
  }
  const collapsed = useMemo(() => (collapsedGroups ? new Set(collapsedGroups) : ownCollapsed), [collapsedGroups, ownCollapsed]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [listSelecting, setListSelecting] = useState(false);
  // The person's column choice (View menu): drawn, and stored with its chosen mark. A mount writes nothing.
  const chooseVisibility = (next: VisibilityState) => {
    setVisibility(next);
    const hidden = Object.entries(next).filter(([, v]) => !v).map(([k]) => k);
    const shown = Object.entries(next).filter(([, v]) => v).map(([k]) => k);
    writeStored(storageKey, { hidden, shown, chosen: { columns: true } }, preview);
  };
  const chooseCollapsed = (next: Set<string>) => {
    setOwnCollapsed(next);
    writeStored(storageKey, { collapsed: [...next] }, preview);
  };

  const rows = useMemo(() => (data ?? []) as T[], [data]);

  // The table's own width (its scroll box, scrollbar excluded) picks columns and presentation.
  const wrapRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  const [measured, setMeasured] = useState<number | undefined>(undefined);
  // The box is measured as it arrives, before anything is painted: with no width yet, a narrow box would show every column
  // squeezed into it.
  const scrollCallback = useCallback((el: HTMLDivElement | null) => {
    scrollRef.current = el;
    setScrollEl(el);
    const now = el ? roomNow(el) : undefined;
    if (now !== undefined) setMeasured(now);
  }, []);
  // A row shows its actions while something in it is open.
  useLayoutEffect(() => (scrollEl ? openMarks(scrollEl, OPEN_IN_ROW) : undefined), [scrollEl]);
  // The first drawing comes before the box is there. A phone's window says it then: the box is never wider, so rows that are
  // there at once (coming back to a page) are drawn as the list they stay, not as a table that is thrown away for it.
  const phone = useIsPhone();
  const width = measured ?? (phone ? window.innerWidth : Number.POSITIVE_INFINITY);
  // The room of the scroll box's bar (--keep-room, DataTable.module.css) while there is nothing to scroll: the rows then run to
  // the frame and hold that room inside their last cell. `width` is without it either way, so the plan, and every row's
  // height with it, is the same with the bar and without one: the answer cannot turn itself round.
  const [endRoom, setEndRoom] = useState(0);
  const measureRest = useCallback((box: HTMLElement) => {
    const keep = Number.parseFloat(getComputedStyle(box).getPropertyValue('--keep-room')) || 0;
    setEndRoom(keep > 0 && box.scrollHeight <= box.clientHeight + 1 ? keep : 0);
  }, []);
  useEffect(() => {
    if (!scrollEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      if (!entry) return;
      // Drawn at once, in the picture the new width belongs to: a phone that turns or a panel that opens would else show
      // the old columns in the new box first.
      flushSync(() => {
        measureRest(scrollEl);
        setMeasured(roomNow(scrollEl) ?? entry.contentRect.width);
      });
    });
    ro.observe(scrollEl);
    // Its rows can outgrow a box that keeps its size.
    const rowsRo = new ResizeObserver(() => measureRest(scrollEl));
    if (scrollEl.firstElementChild) rowsRo.observe(scrollEl.firstElementChild);
    return () => { ro.disconnect(); rowsRo.disconnect(); };
  }, [scrollEl, measureRest]);
  // Rows that arrive or go are read before they are painted.
  useLayoutEffect(() => {
    if (scrollEl) measureRest(scrollEl);
  }, [scrollEl, measureRest, data]);

  // What the CSS draws at the two ends of a row: a flush section (layouts .flush) sets --dt-first-inset and
  // --dt-actions-end wider than the --sp-4 default, and the planner budgets the same extra for a 'fit' column drawn at
  // an end (DataTableLayout.edgePadOf). Read from the table's own computed style, the variables its cells use, and only
  // inside a flush body (Layouts mark it data-flush): the only place they are set, and a computed-style read is not free.
  const [edgePad, setEdgePad] = useState({ start: EDGE_PAD, end: EDGE_PAD });
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap?.closest('[data-flush]')) return;
    const cs = getComputedStyle(wrap);
    const next = { start: edgePadOf(cs.getPropertyValue('--dt-first-inset')), end: edgePadOf(cs.getPropertyValue('--dt-actions-end')) };
    setEdgePad((p) => (p.start === next.start && p.end === next.end ? p : next));
  }, [width, scrollEl]);

  const table = useReactTable<T>({
    data: rows,
    columns,
    getRowId,
    defaultColumn: { cell: textCell },
    state: { sorting, globalFilter: view ? '' : (query ?? ''), columnVisibility: visibility },
    manualSorting: Boolean(view),
    manualFiltering: Boolean(view),
    onSortingChange: setSorting,
    // A list that opens sorted: a press on the sorted column turns its order round, always, and never switches sorting off
    // (that looked like a press that lost the order). Any other list keeps the third press: it leads back to the page's own order.
    enableSortingRemoval: view ? !view.opensSorted : !initialSort?.length,
    onColumnVisibilityChange: setVisibility,
    globalFilterFn: (row, _col, value: string) => {
      const needle = value.trim().toLowerCase();
      if (!needle) return true;
      const hay = searchText ? searchText(row.original).toLowerCase() : rowText(row as Row<unknown>);
      return needle.split(/\s+/).every((w) => hay.includes(w));
    },
    getCoreRowModel: flatRowModel,
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const filteredRows = table.getRowModel().rows;
  const slice = useMemo(() => (pageSize ? pageSlice(filteredRows.length, pageSize, Number(pageUrl ?? '1')) : null), [filteredRows.length, pageSize, pageUrl]);
  const visibleRows = useMemo(() => (slice ? filteredRows.slice(slice.start, slice.end) : filteredRows), [filteredRows, slice]);

  // A new search or filter starts again at page 1.
  const filterKey = `${query ?? ''}|${(filters ?? []).map((f) => f.value ?? '').join('|')}`;
  // With a view, "matched" is the view's (search + filters over every row, or the server's).
  const lastFilterKey = useRef(filterKey);
  useEffect(() => {
    if (lastFilterKey.current === filterKey) return;
    lastFilterKey.current = filterKey;
    if (pageSize && pageUrl !== undefined) setPageUrl(undefined, { replace: true });
  }, [filterKey, pageSize, pageUrl, setPageUrl]);

  // Row actions: declared once, split once (splitActions) for the ⋯ menu, the inline button, hover icons, the row's
  // open and keys.
  // A device that cannot hover (a phone, or a fine pointer without hover) never sees the hover icons, so it splits as a
  // touch screen: they stay in ⋯ and the row open shows as a chevron.
  const coarsePointer = useMedia('(pointer: coarse)');
  const noHover = useMedia('(hover: none)');
  const coarse = coarsePointer || noHover;
  const explicitOpen = typeof props.onRowAction === 'function';
  const actionMap = useMemo(() => {
    const m = new Map<string, readonly RowActionEntry[]>();
    if (actions) for (const r of visibleRows) m.set(r.id, actions(r.original));
    if (import.meta.env.DEV) {
      for (const [id, list] of m) {
        const opens = list.filter((a) => a !== '-' && a.rowOpen).length;
        if (opens > 1) throw new Error(`hub DataTable: row ${id} has ${opens} rowOpen actions; a row has one open at most`);
        if (opens === 1 && explicitOpen) throw new Error(`hub DataTable: row ${id} has a rowOpen action and the table an onRowAction; drop onRowAction`);
        if (opens === 1 && pick) throw new Error(`hub DataTable: row ${id} has a rowOpen action in a table whose row click picks; nothing could open it`);
      }
    }
    return m;
  }, [actions, visibleRows, explicitOpen, pick]);
  const pointer = coarse ? 'coarse' : 'fine';
  // A hover-capable pointer reaches the ⋯ only through its row, and the row keeps its icons revealed while that menu is
  // open (DataTable.module.css), so the cell and the menu both split as a hovered or focused row.
  const splitOf = useCallback(
    (id: string, presentation: RowActionState['presentation']) => splitActions(actionMap.get(id) ?? [], { presentation, pointer, rowFocused: true, hovered: false }),
    [actionMap, pointer],
  );
  /** A card or tile draws an actions slot only for something in it: a drawn action, a menu, or the coarse chevron. */
  const drawsActions = (id: string) => {
    const split = splitOf(id, 'cards');
    return split.shown.length > 0 || split.menu.length > 0 || (coarse && split.rowOpen !== undefined);
  };
  const rowOpenOf = (row: Row<T>): RowAction | undefined => (actions ? (actionMap.get(row.id) ?? []).find((a): a is RowAction => a !== '-' && a.rowOpen === true) : undefined);
  /** The row looks and acts openable only when something opens it: an enabled rowOpen, else onRowAction. A disabled
   * rowOpen opens nothing and never falls back to onRowAction. */
  const opens = (row: Row<T>) => {
    const own = rowOpenOf(row);
    return own ? !own.isDisabled : Boolean(onRowAction);
  };
  // A fine pointer draws no control for a rowOpen (the row itself opens): its label becomes the row's accessible
  // description, so a screen reader on the focused row hears what Enter does. A coarse pointer
  // names it on the chevron instead.
  const openDescId = useId();
  const openDescOf = (row: Row<T>): string | undefined => {
    if (coarse) return undefined;
    const own = rowOpenOf(row);
    return own && !own.isDisabled ? own.label : undefined;
  };
  const openRow = (row: Row<T>) => {
    const own = rowOpenOf(row);
    if (own) {
      if (!own.isDisabled) void runMenuAction(own);
      return;
    }
    onRowAction?.(row.original);
  };
  // The actions column is as wide as the widest of all matching rows needs, not of the page shown: a new sort or the next
  // page never moves the columns under the pointer. A very long list keeps to the rows drawn.
  const matchedNow = view && !view.serverMode && view.matchedRows.length <= FIT_ROWS ? view.matchedRows : undefined;
  // The same rows in a new array (a page whose columns are new at every draw sorts again at every draw) are no other rows.
  const matchedHeld = useRef(matchedNow);
  if (!sameRows(matchedHeld.current, matchedNow)) matchedHeld.current = matchedNow;
  const matched = matchedHeld.current;
  const endNeed = (list: readonly RowActionEntry[]): EndNeed => {
    const split = splitActions(list, { presentation: 'table', pointer, rowFocused: true, hovered: false });
    const first = split.shown.find((a) => a.inline);
    return {
      hover: split.shown.filter((a) => !a.inline).length,
      inline: first ? inlineWidth(first.short ?? first.label, first.icon !== undefined) : 0,
      menu: split.menu.length > 0,
      chevron: coarse && split.rowOpen !== undefined,
    };
  };
  const drawnNeeds = useMemo(
    () => [...actionMap.values()].map(endNeed),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- endNeed reads `pointer` and `coarse` only
    [actionMap, pointer, coarse],
  );
  // A page's `actions` is a new function at each of its draws. The menus of the rows not in sight are made again only for other
  // rows, or when a row in sight needs something else than before (a right that came, a list that became read-only), never at
  // every draw: a folder of a thousand files made its thousand menus eight times while it opened.
  const drawnKinds = [...new Set(drawnNeeds.map((n) => `${n.hover} ${n.inline} ${n.menu} ${n.chevron}`))].sort().join('|');
  const matchedNeed = useMemo(() => {
    if (!actions || !matched) return NO_NEED;
    const alike = new Map<unknown, T>();
    for (const r of matched) { const word = actionsAlike ? actionsAlike(r) : r; if (!alike.has(word)) alike.set(word, r); }
    return widestNeed([...alike.values()].map((r) => endNeed(actions(r))));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `actions`, `actionsAlike` and `endNeed` are new at every draw: see above
  }, [matched, drawnKinds, pointer, coarse, !actions]);
  const actionsWidth = actions ? endNeedWidth(widestNeed([matchedNeed, ...drawnNeeds])) : 0;
  const hasActions = actionsWidth > 0;
  /** Some row of the list has a ⋯ (rowActionCell keeps its place free on the others). */
  const listMenus = useMemo(() => [...actionMap.keys()].some((id) => splitOf(id, 'list').menu.length > 0), [actionMap, splitOf]);
  // A frame that may be cut (`cut` below adds the rail test): its actions column carries the slant's clearance.
  const endWidth = actionsWidth + (hasActions && !bare && !pane.flush && outermost ? CUT_END : 0);

  // A 'fit' column's content width: measured from the data over the loaded filtered rows in data order (the
  // first FIT_ROWS, so a new sort never moves the widths), never from the DOM (virtual rows would move it while
  // scrolling). A column with its own `cell` measures `fitText` (its displayed words); a plain column, its string or
  // number value. Scrolling and resizing never measure again; new rows, new columns (a new locale), loaded web fonts
  // and a new drawn type (a look, theme or language that draws the cells or headers in another size: drawnType.ts) do.
  // Words and headers are measured in the type the look draws, so a look with larger text never wraps a city inside
  // its name or cuts a price.
  const fontsReady = useFontsReady();
  const drawn = useDrawnType();
  // TanStack keeps the filtered model's rows until the data or a filter changes.
  const fitSample = table.getFilteredRowModel().rows;
  const fitWidths = useMemo(() => {
    const out: Record<string, number> = {};
    const words: Record<string, number> = {};
    const leaves = table.getAllLeafColumns();
    const sample = fitSample;
    // Second lines that may become columns are measured over every matching row, not the page shown: turning the page then
    // never brings a column or takes one away.
    const matchedAll = leaves.some((c) => c.columnDef.meta?.lineOf) ? matched : undefined;
    leaves.forEach((c) => {
      const meta = c.columnDef.meta;
      // A column that holds a second line, and beside it every column that says its words, are measured whatever their size:
      // the line becomes a column only where all of those stay whole (planWithLines).
      if (!meta || (meta.size !== 'fit' && !meta.lineOf && !(meta.fitText && leaves.some((x) => x.columnDef.meta?.lineOf)))) return;
      const fitText = meta.fitText;
      const custom = c.columnDef.cell !== undefined && c.columnDef.cell !== textCell;
      if (import.meta.env.DEV && !fitText && (custom || !c.accessorFn)) {
        throw new Error(`hub DataTable: column ${c.id} is size 'fit' and draws its own cell (or has no value); give it fitText, the words its cell shows`);
      }
      const word1 = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
      const texts = matchedAll
        ? matchedAll.map((r, i) => (fitText ? fitText(r) ?? '' : word1(c.accessorFn?.(r, i))))
        : sample.map((r) => (fitText ? fitText(r.original) ?? '' : word1(r.getValue(c.id))));
      // A second line nobody has (the rows are still read, or none has one) needs no column.
      if (meta.lineOf && !texts.some(Boolean)) return;
      // The first drawn column's lead (a stacked group's indent, a row's expand chevron) and the edge cells' padding are
      // the planner's (Edges): which column is first is known only once hidden and dropped columns are gone.
      const m = meta.fitMetrics;
      // An end-aligned cell (DataTable.module.css .end) and a MarkCell's text (cells.module.css .markedText, the
      // 'strong' type's cell) draw tabular figures: measured at the drawn face's tabular digit advance.
      const tabular = meta.align === 'end' || meta.fitType === 'strong';
      const measure = (runs: Iterable<string>, max?: number) => (m
        ? textWidth(runs, { ...m, pad: (m.pad ?? 0) + FIT_CELL_PAD + (meta.fitPad ?? 0), max: max ?? FIT_MAX })
        : fitWidth(runs, { mono: meta.mono, type: meta.fitType, extra: meta.fitPad ?? 0, max, drawn, tabular }));
      out[c.id] = measure(texts, meta.maxWidth);
      // The parts that never break: a wrapping cell's longest word and the whole tag. They floor the column (ColumnSpec.words).
      const fitTag = meta.fitTag;
      const tag = fitTag ? textWidth(sample.map((r) => fitTag(r.original) ?? ''), { ...tagMetrics(), pad: (tagMetrics().pad ?? 0) + FIT_CELL_PAD, max: FIT_MAX }) : 0;
      // A no-break space is part of its word: "6 GB" is one.
      // A column measured only for its second line keeps the least width it always had.
      const word = meta.wraps && meta.size === 'fit' ? measure(texts.flatMap((x) => x.split(/[^\S\u00a0]+/))) : 0;
      if (tag > 0 || word > 0) {
        words[c.id] = Math.max(tag, word);
        out[c.id] = Math.max(out[c.id] ?? 0, words[c.id] ?? 0);
      }
    });
    return { content: out, words };
    // `columns` re-measures when the page swaps its column set (the table instance stays the same).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, columns, fitSample, matched, fontsReady, drawn]);

  // The body cell under a hovering pointer owns a native tooltip while its text is cut. It is checked when the
  // pointer comes in and again after every render while it stays (a resize re-plans the widths, a refetch changes the
  // text, a virtual row hands the slot to another row), and cleared when the pointer leaves.
  const clipCell = useRef<HTMLElement | null>(null);
  const clipEnter = useCallback((e: PointerEvent<HTMLElement>) => {
    if (!hoverPointer(e.pointerType)) return;
    if (clipCell.current && clipCell.current !== e.currentTarget) clearClipTitle(clipCell.current);
    clipCell.current = e.currentTarget;
    clipTitle(e.currentTarget);
  }, []);
  const clipLeave = useCallback((e: PointerEvent<HTMLElement>) => {
    clearClipTitle(e.currentTarget);
    if (clipCell.current === e.currentTarget) clipCell.current = null;
  }, []);
  useLayoutEffect(() => {
    const el = clipCell.current;
    if (!el) return;
    if (el.isConnected) clipTitle(el);
    else {
      clearClipTitle(el);
      clipCell.current = null;
    }
  });
  // Unmount: stop watching the hovered cell now, never waiting on an observer callback.
  useEffect(
    () => () => {
      if (clipCell.current) clearClipTitle(clipCell.current);
      clipCell.current = null;
    },
    [],
  );

  // Which columns fit, and how wide each is.
  const plan = useMemo(() => {
    const specs: ColumnSpec[] = [];
    const legacyHidden: string[] = [];
    for (const c of table.getAllLeafColumns()) {
      if (visibility[c.id] === false) continue;
      const meta = c.columnDef.meta;
      if (meta?.table === false) {
        legacyHidden.push(c.id);
        continue;
      }
      if (!meta?.pinned && meta?.hideBelow && width < meta.hideBelow) {
        legacyHidden.push(c.id);
        continue;
      }
      const lbl = headerLabel(c.columnDef as ColumnDef<T, unknown>);
      const tipW = meta?.tip ? (coarse ? TIP_W_COARSE : TIP_W) : 0;
      // A header that may break (meta.headerWraps) floors the column at its wider line and asks for the whole label as
      // content, so it is on one line whenever the room allows.
      const wraps = Boolean(lbl && meta?.headerWraps && typeof c.columnDef.header === 'string');
      const wholeHeader = lbl ? headerWidth(lbl, c.getCanSort(), drawn) + tipW : undefined;
      const content = fitWidths.content[c.id];
      specs.push({
        id: c.id,
        priority: meta?.pinned ? 1 : (meta?.priority ?? 2),
        pinned: Boolean(meta?.pinned),
        width: meta?.width,
        minWidth: meta?.minWidth,
        grow: meta?.grow,
        size: meta?.size,
        content: wraps && content !== undefined && wholeHeader !== undefined ? Math.max(content, wholeHeader) : content,
        words: fitWidths.words[c.id],
        headerMin: wraps ? headerWrapWidth(lbl, c.getCanSort(), drawn) + tipW : wholeHeader,
        lineOf: meta?.lineOf,
      });
    }
    // A table with row actions and no rows (an empty box) plans as if its rows' ⋯ column were there: empty and filled, it picks the
    // same layout (list or table) at one width, so a phone does not show a bare column header over its empty state.
    const emptyMenu = actions && actionMap.size === 0 ? MENU_W : 0;
    const reserved = (selectable ? (coarsePointer ? CHECK_W_COARSE : CHECK_W) : 0) + endWidth + emptyMenu;
    // The row's first cell starts, and its last ends, further in than the fit measure allows (4 px, more in a flush
    // section), unless the checkbox or actions cell is there. The first content cell of a row under a group also holds the group indent: .groupIndent
    // pads it --group-indent (24 px, the chevron's lead column and gap) more than its own start (every
    // grouped table, stacked or not). And an expandable table's row chevron: a 20 px button (or its 20 px gap) and
    // .firstCell's --sp-1 gap, 24 px. The planner gives them to the columns at the ends.
    const indent = groupBy && groups?.length && !sheet && groupHeader !== 'plain' ? (parents ? 2 * GROUP_INDENT : GROUP_INDENT) : 0;
    const edges: Edges = { start: selectable ? 0 : edgePad.start, end: hasActions ? 0 : edgePad.end, lead: indent + (renderExpanded ? 24 : 0) };
    const p = planWithLines(specs, width - reserved, edges);
    const status = table.getAllLeafColumns().find((c) => c.columnDef.meta?.list === 'status');
    const statusId = status?.columnDef.meta?.statusOf ?? status?.id;
    return { ...p, dropped: [...legacyHidden, ...p.dropped], fits: tableFits(specs.filter((x) => x.lineOf === undefined), width - reserved, statusId, edges) };
    // `columns` re-plans when the page swaps its column set (the table instance stays the same).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, columns, visibility, width, selectable, actionsWidth, hasActions, groupBy, groups, renderExpanded, coarse, coarsePointer, fitWidths, parents, endWidth, edgePad, actions, actionMap, drawn]);
  const dropped = useMemo(() => new Set(plan.dropped), [plan.dropped]);
  // The second lines that stand as columns now: a cell leaves its line out only then. The same set until it changes.
  const lineIds = plan.lines.join('\u0000');
  const lineColumns = useMemo(() => (lineIds ? new Set(lineIds.split('\u0000')) : NO_LINES), [lineIds]);
  // Two-line list beside a detail, or once the name, status and one more column no longer fit.
  // Cards share the list's toolbar, view menu and selection rules; only the rows are drawn as cards. Beside a fill-mode
  // detail (the pane asks for list rows) cards give way to list rows.
  const asCards = presentation === 'cards' && pane.presentation !== 'list';
  // Icons take the cards' path: the list's toolbar and rules, tiles instead of cards.
  const asIcons = presentation === 'icons' && pane.presentation !== 'list';
  const asTiles = asCards || asIcons;
  // Cards beside a detail pane give way to list rows (never to the wide table).
  const asList = presentation === 'cards' || presentation === 'icons' || presentation === 'list' || (presentation === 'auto' && (pane.presentation === 'list' || !plan.fits));
  const rail = asList && !asTiles && Boolean(pane.rail || props.railLayout?.standalone);
  // A row's own controls take the size its table asks for, set here and never by a token: the kit Button's `sm` at the
  // default density (the ⋯ is as tall as the inline button beside it); `xs` (the touch hit built in) in a compact table
  // and in a left rail, whose ⋯ column is as wide as the ⋯.
  const rowSize = density === 'compact' || rail ? 'xs' : 'sm';
  // Every row uses a frameless menu with the same touch target.
  const menuTrigger = <IconButton icon="dots" label={t('table.rowActions')} size={rowSize} className={s.rowMore} />;
  const leafColumns = table.getVisibleLeafColumns().filter((c) => !dropped.has(c.id));

  // Flatten rows, group headers and expanded parts into one list (the virtualizer counts it).
  const filtered = view ? view.isFiltered : (query ?? '').trim() !== '' || (filters?.some((f) => !f.required && f.value !== undefined && f.value !== '') ?? false);
  // While a search or filter is on, every group with a match is open, so a match is never hidden
  // in a collapsed group; a header press then closes it for this search only. Clearing the search
  // brings the page's or the person's collapse back.
  const filterSig = filtered ? `${(query ?? '').trim()}\u0000${(filters ?? []).map((f) => `${f.id}=${f.value ?? ''}`).join('\u0001')}` : '';
  const [searchClosed, setSearchClosed] = useState<{ sig: string; ids: Set<string> }>({ sig: '', ids: new Set() });
  // A new or cleared search forgets the groups closed during the last one (the same search typed
  // again opens them again).
  if (searchClosed.sig !== filterSig) setSearchClosed({ sig: filterSig, ids: new Set() });
  const isCollapsed = useCallback(
    (id: string) => (filtered ? searchClosed.sig === filterSig && searchClosed.ids.has(id) : collapsed.has(id)),
    [filtered, filterSig, searchClosed, collapsed],
  );
  const toggleGroup = (id: string) => {
    if (filtered) {
      const ids = new Set(searchClosed.sig === filterSig ? searchClosed.ids : []);
      if (ids.has(id)) ids.delete(id);
      else ids.add(id);
      setSearchClosed({ sig: filterSig, ids });
      return;
    }
    const next = new Set(collapsed);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    if (collapsedGroups) onCollapsedGroupsChange?.([...next]);
    else chooseCollapsed(next);
  };

  const items = useMemo<Item<T, Row<T>>[]>(
    () => flattenItems<T, Row<T>>({ rows: visibleRows, groupBy, groups, isCollapsed, expanded, renderExpanded: Boolean(renderExpanded), viewGroups: Boolean(viewGroups), parents }),
    [visibleRows, groupBy, groups, isCollapsed, expanded, renderExpanded, viewGroups, parents],
  );
  const rowItems = useMemo(() => items.filter((x): x is Extract<Item<T, Row<T>>, { kind: 'row' }> => x.kind === 'row'), [items]);
  // List rows keep room for the chevron only while one of them has it: a list where nothing unfolds starts on its text
  // edge, not behind an empty column. A table keeps the slot, its header has the same one.
  const chevronSlot = Boolean(renderExpanded) && (!asList || !canExpand || rowItems.some((x) => canExpand(x.row.original)));

  // Cards and icons wrap into a grid: never virtual (pages page or load more instead). Stacked group headers are taller
  // than the fixed 40 px estimate and grow with their extra, so a stacked table is never virtual either.
  const stacked = groupHeader === 'stacked';
  const plain = groupHeader === 'plain';
  const useVirtual = !asTiles && !stacked && (virtual ?? items.length > 200);
  const rowScroll = useRowScroll(scrollRef, useVirtual);
  // Estimates only: a table row 44 (kit/tokens.css --table-row-h), a list row 52/56, a group row 40 as drawn. Every
  // drawn row is measured (vRow below), so a row taller than its estimate (a list row whose line 2 wraps)
  // moves the rows after it by its real height. Its own index attribute: data-index is the row's index among rows
  // (focus finds a row by it), the virtualizer counts items (group and expanded rows too). A row's size is its laid-out
  // height unrounded (the library's own measure rounds, so a 44.5 px row would move every row after it by half a pixel
  // each), and its estimate where nothing is laid out (a 0 height: jsdom, a detached row). Sizes are cached by item
  // identity (itemKey), not position: after a row above collapses, the row that moves up keeps its own size.
  const rowH = asList ? (density === 'compact' ? 52 : 56) : density === 'compact' ? 32 : 44;
  const getItemKey = useCallback((i: number) => { const item = items[i]; return item ? itemKey(item) : i; }, [items]);
  // stickyGroups: the drawn range always holds the header of the group its first item is in, so the header in force
  // stays drawn (and stuck) while that group's rows scroll by far below it.
  const sticksGroups = (stickyGroups ?? (rail && !stacked)) && !asTiles && items.some((x) => x.kind === 'group');
  const groupStarts = useMemo(() => (sticksGroups ? items.flatMap((x, i) => (x.kind === 'group' ? [i] : [])) : []), [items, sticksGroups]);
  const stickyRange = useCallback(
    (range: Range) => {
      const base = defaultRangeExtractor(range);
      // The header in force, and under nested groups the child in force under it (a child header resets with each
      // top-level one).
      let head = -1;
      let child = -1;
      for (const i of groupStarts) {
        if (i > range.startIndex) break;
        const it = items[i];
        if (it?.kind === 'group' && it.depth === 1) child = i;
        else [head, child] = [i, -1];
      }
      const kept = [head, child].filter((i) => i >= 0 && !base.includes(i));
      return kept.length > 0 ? [...kept, ...base] : base;
    },
    [groupStarts, items],
  );
  // Nested groups under stickyGroups: a sticky cell sticks within the whole table, so only the children of the parent
  // in force (the last top-level header at or above the sticky edge) are sticky; an earlier parent's child would
  // otherwise stay stuck under a later parent. The child sticks under that parent's drawn height (a header whose text
  // wraps, a coarse pointer), set on the table as --group-head-h. Picked on scroll, on a resize of the scroller or the
  // table, and after every render (a virtual window that moved, rows measured anew).
  const nestedSticky = sticksGroups && parents !== undefined;
  const trackHeaders = sticksGroups && (rail || nestedSticky);
  const [parentInForce, setParentInForce] = useState<string | undefined>(undefined);
  const syncHeaders = useCallback(() => {
    const box = scrollRef.current;
    if (!box) return;
    if (!nestedSticky) {
      // A cell sticks within the whole table. Use the unstuck rows as section boundaries
      // so the next rail heading pushes the old one away instead of covering its button.
      const top = box.getBoundingClientRect().top;
      const heads = Array.from(box.querySelectorAll<HTMLElement>(`:scope > table > tbody > tr.${s.groupRow}`),
        (row) => ({ row, rect: row.getBoundingClientRect() }));
      heads.forEach(({ row, rect }, i) => {
        const room = (heads[i + 1]?.rect.top ?? Infinity) - top;
        const offset = room <= 0 ? 'auto' : room < rect.height ? `${room - rect.height}px` : '';
        if (row.style.getPropertyValue('--rail-group-top') !== offset) row.style.setProperty('--rail-group-top', offset);
      });
      return;
    }
    const th = asList ? undefined : box.querySelector<HTMLElement>(':scope > table > thead th');
    const edge = (th ? th.getBoundingClientRect().bottom : box.getBoundingClientRect().top) + 1;
    let head: HTMLElement | undefined;
    for (const tr of box.querySelectorAll<HTMLElement>(':scope > table > tbody > tr[data-group-top]')) if (tr.getBoundingClientRect().top <= edge) head = tr;
    const h = head?.getBoundingClientRect().height ?? 0;
    const tableEl = box.querySelector<HTMLElement>(':scope > table');
    if (tableEl && h > 0 && tableEl.style.getPropertyValue('--group-head-h') !== `${h}px`) tableEl.style.setProperty('--group-head-h', `${h}px`);
    const id = head?.dataset.groupTop;
    setParentInForce((cur) => (cur === id ? cur : id));
  }, [nestedSticky, asList]);
  useEffect(() => {
    const box = scrollRef.current;
    if (!trackHeaders || !box) return;
    box.addEventListener('scroll', syncHeaders, { passive: true });
    const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(syncHeaders);
    ro?.observe(box);
    const tableEl = box.querySelector(':scope > table');
    if (tableEl) ro?.observe(tableEl);
    return () => {
      box.removeEventListener('scroll', syncHeaders);
      ro?.disconnect();
    };
  }, [trackHeaders, syncHeaders]);
  // After every render: the drawn headers may have moved without a scroll.
  useEffect(() => {
    if (trackHeaders) syncHeaders();
  });
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => rowScroll.box,
    scrollMargin: rowScroll.margin,
    observeElementOffset: observeScrollFromNow,
    estimateSize: (i) => (items[i]?.kind === 'group' ? 40 : rowH),
    getItemKey,
    overscan: 12,
    enabled: useVirtual,
    indexAttribute: 'data-vindex',
    ...(sticksGroups ? { rangeExtractor: stickyRange } : {}),
    measureElement: (el, entry, inst) => {
      const h = entry?.borderBoxSize?.[0]?.blockSize ?? el.getBoundingClientRect().height;
      return h > 0 ? h : inst.options.estimateSize(inst.indexFromElement(el));
    },
  });

  // One row is in the tab order; j/k and arrows move it (roving tabindex).
  const [focusIndex, setFocusIndex] = useState(0);
  // The tab stop belongs to a row, not a position: when rows move (a group above opens or closes,
  // a sort), it follows the same row id.
  const focusId = useRef<string | undefined>(undefined);
  useEffect(() => {
    const id = focusId.current;
    const i = id === undefined ? -1 : rowItems.findIndex((x) => x.row.id === id);
    if (i >= 0) setFocusIndex(i);
  }, [rowItems]);
  useEffect(() => {
    focusId.current = rowItems[focusIndex]?.row.id;
  }, [focusIndex, rowItems]);
  useEffect(() => {
    if (focusIndex >= rowItems.length) setFocusIndex(Math.max(0, rowItems.length - 1));
  }, [focusIndex, rowItems.length]);
  useEffect(() => {
    if (activeId === undefined) return;
    const i = rowItems.findIndex((x) => x.row.id === activeId);
    if (i >= 0) setFocusIndex(i);
  }, [activeId, rowItems]);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  // List rows with a status and their actions in the end column: each row's end column takes the widest
  // row's actions, so the statuses end at one edge whatever each row's button says. Measured from the buttons' own
  // boxes (never from the column, which this widens); nothing is set where nothing has a size (a test DOM).
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const measure = () => {
      const wraps = [...body.querySelectorAll<HTMLElement>(`:scope > tr > td > .${CSS.escape(s.listGridRows!)} > .${CSS.escape(s.rowActionsWrap!)}`)];
      const withStatus = wraps.filter((w) => w.parentElement?.querySelector(`:scope > .${CSS.escape(s.listStatus!)}`));
      let widest = 0;
      for (const w of withStatus) {
        const boxes = [...w.children].map((c) => c.getBoundingClientRect()).filter((b) => b.width > 0);
        if (boxes.length) widest = Math.max(widest, Math.max(...boxes.map((b) => b.right)) - Math.min(...boxes.map((b) => b.left)));
      }
      const min = withStatus.length > 1 && widest > 0 ? `${Math.ceil(widest)}px` : '';
      for (const w of wraps) {
        const want = withStatus.includes(w) ? min : '';
        if (w.style.minInlineSize !== want) w.style.minInlineSize = want;
      }
      // A status before the menu (listAtMenu, listMiddle): every row gives it the widest one's room, so the buttons
      // before it end at one edge too. Measured from its words' own box, never from the column.
      const cells = wraps.flatMap((w) => [...w.querySelectorAll<HTMLElement>(`:scope > .${CSS.escape(s.listAtMenu!)}`)]);
      const most = Math.max(0, ...cells.map((c) => c.firstElementChild?.getBoundingClientRect().width ?? 0));
      const least = cells.length > 1 && most > 0 ? `${Math.ceil(most)}px` : '';
      for (const c of cells) if (c.style.minInlineSize !== least) c.style.minInlineSize = least;
    };
    measure();
    // A web font that arrives later changes the buttons' widths.
    let live = true;
    void document.fonts?.ready.then(() => { if (live) measure(); });
    return () => { live = false; };
  }, [rowItems, width]);
  const activeTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(activeTimer.current), []);
  // What a pending follow calls, kept current every render.
  const activeTargets = useRef({ onActiveChange, follow: pane.follow });
  useLayoutEffect(() => {
    activeTargets.current = { onActiveChange, follow: pane.follow };
  });
  // A context switch (account, realm, computer) drops the old context's per-row state: expanded
  // rows, list checkboxes, and a pending follow of an old row.
  const contextKey = view?.contextKey;
  const lastContext = useRef(contextKey);
  useEffect(() => {
    if (lastContext.current === contextKey) return;
    lastContext.current = contextKey;
    window.clearTimeout(activeTimer.current);
    setExpanded(new Set());
    setListSelecting(false);
    setFocusIndex(0);
  }, [contextKey]);
  const focusRow = useCallback(
    (i: number) => {
      const n = Math.max(0, Math.min(rowItems.length - 1, i));
      setFocusIndex(n);
      const target = rowItems[n];
      if (!target) return;
      if (useVirtual) virtualizer.scrollToIndex(items.indexOf(target), { align: 'auto' });
      requestAnimationFrame(() => {
        bodyRef.current?.querySelector<HTMLElement>(`:scope > tr[data-index="${n}"]`)?.focus();
      });
      if (onActiveChange || pane.follow) {
        window.clearTimeout(activeTimer.current);
        // The wait reads the handlers as they are when it ends: a detail closed inside it (Down then Esc) stays closed.
        activeTimer.current = window.setTimeout(() => {
          const live = activeTargets.current;
          if (live.onActiveChange) live.onActiveChange(target.row.original);
          else live.follow?.(target.row.id);
        }, 150);
      }
    },
    [rowItems, items, useVirtual, virtualizer, onActiveChange, pane.follow],
  );

  const selected = selectedIds ?? new Set<string>();
  // Inside a locked Form the row checkboxes are disabled, so no path may change the selection: every click, key,
  // select-all, Clear and menu command ends here, and this one guard holds them all.
  const locked = useFieldLock(false);
  // The COMMITTED lock: a render React has not committed (a transition that unlocks the Form and suspends) never unlocks
  // a key or click on what is still shown locked (the document Esc listener runs the latest render's handler).
  const lockedLive = useRef(locked);
  // The callback too: a switch to another table that waits (suspended) never sends the shown table's change to it.
  const onSelectionLive = useRef(onSelectionChange);
  useLayoutEffect(() => {
    lockedLive.current = locked;
    onSelectionLive.current = onSelectionChange;
  });
  const setSelected = (next: Set<string>) => {
    if (lockedLive.current) return;
    onSelectionLive.current?.(next);
  };
  // A selection that empties (a bulk action done, the page clearing its picks, the last pick undone) ends selecting mode
  // too: on a phone the next tap opens a row again instead of checking it.
  const selCount = selected.size;
  const lastSelCount = useRef(selCount);
  useEffect(() => {
    if (lastSelCount.current > 0 && selCount === 0) setListSelecting(false);
    lastSelCount.current = selCount;
  }, [selCount]);
  // Esc ends a selection (or the selecting mode) even when no row holds the focus, as the bar's "Done (Esc)" says: pressing
  // Select hands its place to that bar, so the focus is lost to the page. As in the terminal. Never a one-of pick, never a
  // key something else took (a row, a detail, an overlay), never in a field, never under an open dialog or menu.
  const selectingNow = !pickOne && (selCount > 0 || listSelecting);
  // Published at commit (the document listener runs it): Esc ends the selection of the table shown, never one that waits.
  const endSelecting = useRef(() => undefined as void);
  useLayoutEffect(() => {
    endSelecting.current = () => {
      setSelected(new Set());
      setListSelecting(false);
    };
  });
  useEffect(() => {
    if (!selectingNow) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!escEndsSelecting(e)) return;
      e.preventDefault();
      endSelecting.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selectingNow]);
  // A key on the table's own bar (its Done, a bulk action) ends the selection before the page around takes Esc to close
  // a detail. Keys from overlays opened here (portals) are not the table's.
  const onFrameKey = (e: KeyboardEvent<HTMLElement>) => {
    if (!selectingNow || !(e.target instanceof Node) || !(e.currentTarget.contains(e.target) || searchInput.current?.closest('[data-hub-search]')?.contains(e.target)) || !escEndsSelecting(e)) return;
    e.preventDefault();
    endSelecting.current();
  };
  const toggle = (id: string) => {
    if (pickOne) {
      setSelected(new Set([id]));
      return;
    }
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };
  // pickOne: one native radio per row, all of one name, so a reader hears "1 of N" and only one can be on.
  const radioName = useId();
  const pickControl = (id: string, on: boolean) =>
    pickOne ? (
      <input type="radio" className={s.pickRadio} name={radioName} checked={on} disabled={locked} aria-label={t('table.selectRow')} onChange={() => toggle(id)} />
    ) : (
      <Checkbox aria-label={t('table.selectRow')} isSelected={on} onChange={() => toggle(id)} />
    );
  // Select all takes the rows this page draws: a row of a group the table does not list is never drawn, never picked.
  const isDrawn = drawnMember<T>({ groupBy, groups, viewGroups: Boolean(viewGroups), parents });
  const allIds = selectable && !pickOne ? visibleRows.filter((r) => isDrawn(r.original)).map((r) => r.id) : [];
  const allSelected = allIds.length > 0 && allIds.every((id) => selected.has(id));
  const someSelected = !allSelected && allIds.some((id) => selected.has(id));
  const toggleExpanded = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  // openRow: handled once per seq. The row is expanded now; once that render is in, its row comes to the top and its
  // toggle takes the focus (one frame later: the expanded part is drawn by then). The frame is cancelled only when the
  // table goes, never by the render the expansion itself causes.
  const openedSeq = useRef<number | null>(null);
  const openFrame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(openFrame.current), []);
  useEffect(() => {
    if (!openAsk || openedSeq.current === openAsk.seq) return;
    openedSeq.current = openAsk.seq;
    const at = rowItems.findIndex((it) => it.row.id === openAsk.id);
    const target = rowItems[at];
    if (!target) {
      onRowOpened?.(openAsk.seq);
      return;
    }
    if (renderExpanded && (!canExpand || canExpand(target.row.original))) setExpanded((prev) => (prev.has(openAsk.id) ? prev : new Set(prev).add(openAsk.id)));
    if (useVirtual) virtualizer.scrollToIndex(items.indexOf(target), { align: 'start' });
    const id = openAsk.id;
    cancelAnimationFrame(openFrame.current);
    openFrame.current = requestAnimationFrame(() => {
      const tr = bodyRef.current?.querySelector<HTMLElement>(`:scope > tr[data-row-id="${CSS.escape(id)}"]`);
      tr?.scrollIntoView({ block: 'start', behavior: motionOff() ? 'auto' : 'smooth' });
      tr?.querySelector<HTMLElement>('button[aria-expanded]')?.focus({ preventScroll: true });
    });
    onRowOpened?.(openAsk.seq);
  }, [openAsk, rowItems, items, renderExpanded, canExpand, useVirtual, virtualizer, onRowOpened]);
  // List rows show checkboxes only while selecting (from the view menu or with picks made).
  const listChecks = Boolean(selectable) && asList && (listSelecting || selected.size > 0 || pick);
  const showChecks = Boolean(selectable) && (!asList || listChecks);

  // Icons wrap into lines: up and down move by the tiles of one line, measured from the drawn tiles (the grid reflows
  // with the width, so it is read at the key press).
  const tilesPerLine = () => {
    const tiles = bodyRef.current?.querySelectorAll<HTMLElement>(':scope > tr[data-row-id]') ?? [];
    let n = 0;
    while (n < tiles.length && tiles[n]!.offsetTop === tiles[0]!.offsetTop) n++;
    return Math.max(1, n);
  };
  // One line up or down in the grid. Off the grid, down goes to the last tile only when a lower line exists (a column
  // past the end of a shorter last line); otherwise focus stays: it never slides sideways along its own line.
  const tileStep = (i: number, dir: 1 | -1) => {
    const d = tilesPerLine();
    const to = i + dir * d;
    if (to >= 0 && to < rowItems.length) return to;
    if (dir > 0 && Math.floor(i / d) < Math.floor((rowItems.length - 1) / d)) return rowItems.length - 1;
    return i;
  };
  const page = () => {
    if (!asIcons) {
      // This table's own rows (not a nested table's) drawn wholly in sight, less one: inside the scroller, below its
      // sticky header cells (the th stick, the thead scrolls away; a list's header is screen-reader only, no cover) and
      // inside the window. Rows grow (a wrapped list line 2), so a count from the
      // estimate would step past the rows in sight; a row taller than the view leaves none wholly in sight, a step of 1.
      // The estimate only where nothing is laid out (jsdom).
      const box = scrollRef.current?.getBoundingClientRect();
      const head = asList ? undefined : scrollRef.current?.querySelector<HTMLElement>(':scope > table > thead th')?.getBoundingClientRect();
      const top = Math.max(box?.top ?? 0, head && head.height > 0 ? head.bottom : 0, 0);
      const bottom = Math.min(box?.bottom ?? 0, window.innerHeight);
      const drawn = [...(bodyRef.current?.querySelectorAll<HTMLElement>(':scope > tr[data-row-id]') ?? [])].map((r) => r.getBoundingClientRect()).filter((b) => b.height > 0);
      if (box && box.height > 0 && drawn.length > 0) return Math.max(1, drawn.filter((b) => b.top >= top - 0.5 && b.bottom <= bottom + 0.5).length - 1);
      return Math.max(1, Math.floor((scrollRef.current?.clientHeight ?? 400) / rowH) - 1);
    }
    const tileH = bodyRef.current?.querySelector<HTMLElement>(':scope > tr[data-row-id]')?.offsetHeight || 120;
    return tilesPerLine() * Math.max(1, Math.floor((scrollRef.current?.clientHeight ?? 400) / tileH) - 1);
  };
  /** True when the event's target is in the row's own DOM (false for a portal a cell opened). */
  const inRow = (e: MouseEvent<HTMLTableRowElement>): boolean => e.target instanceof Node && e.currentTarget.contains(e.target);
  const onRowKey = (e: KeyboardEvent<HTMLTableRowElement>, row: Row<T>, i: number) => {
    if (e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey) return;
    // `g` came just before: this letter names the page to go to, and is never this row's own key.
    if (jumpTakes(e.key)) return;
    switch (e.key) {
      case 'j':
      case 'J':
      case 'ArrowDown': {
        const to = asIcons ? tileStep(i, 1) : i + 1;
        if (e.shiftKey && selectable && !pickOne) setSelected(new Set([...selected, row.id, rowItems[to]?.row.id ?? row.id]));
        focusRow(to);
        break;
      }
      case 'k':
      case 'K':
      case 'ArrowUp': {
        const to = asIcons ? tileStep(i, -1) : i - 1;
        if (e.shiftKey && selectable && !pickOne) setSelected(new Set([...selected, row.id, rowItems[to]?.row.id ?? row.id]));
        focusRow(to);
        break;
      }
      case 'Home':
        focusRow(0);
        break;
      case 'End':
        focusRow(rowItems.length - 1);
        break;
      case 'PageDown':
        focusRow(i + page());
        break;
      case 'PageUp':
        focusRow(i - page());
        break;
      case 'Enter':
        if (pick) {
          toggle(row.id);
          if (pickOne && !locked) props.onPickConfirm?.(row.original);
        } else openRow(row);
        break;
      case 'o':
        if (!pick) openRow(row);
        break;
      case 'ArrowRight':
      case 'ArrowLeft':
        // Cards and tiles sit side by side: left and right move between them (a card opens its parts with its chevron).
        // The arrow names a side of the screen: right to left, the tile on the left is the next one.
        if (asTiles) {
          focusRow(i + ((e.key === 'ArrowRight') !== (getComputedStyle(e.currentTarget).direction === 'rtl') ? 1 : -1));
          break;
        }
        if (!renderExpanded || (canExpand && !canExpand(row.original))) return;
        if ((e.key === 'ArrowRight') !== expanded.has(row.id)) toggleExpanded(row.id);
        break;
      case ' ':
      case 'x':
        if (!selectable) return;
        toggle(row.id);
        break;
      case 'Escape':
        // A selection (or the selecting mode itself) ends first; the next Esc belongs to the page (closes the detail).
        // A one-of pick is a radio group: Esc never clears it and goes on to the panel or page around (as the terminal).
        if (pickOne || (selected.size === 0 && !listSelecting)) return;
        setSelected(new Set());
        setListSelecting(false);
        break;
      case '.':
      case 'ContextMenu':
        e.currentTarget.querySelector<HTMLElement>('[data-row-menu] button')?.click();
        break;
      default:
        if (!runRowKey(e, actionMap.get(row.id) ?? [])) return;
    }
    e.preventDefault();
  };
  const onRowClick = (e: MouseEvent<HTMLTableRowElement>, row: Row<T>, i: number) => {
    // A click inside a portal a cell opened (an InfoTip's popover) bubbles here through React but is not in the row.
    if (!inRow(e)) return;
    setFocusIndex(i);
    const el = e.target as HTMLElement;
    // A page's own card can hold a field: a click into it writes there, it does not open the row.
    if (el.closest('button, a, input, textarea, select, label, [contenteditable="true"], [role="checkbox"], [data-row-actions]')) return;
    // A tile is picked by a click (Ctrl or Cmd adds it, as do clicks while selecting) and opened by a double click.
    if (asIcons && selectable !== 'pick') {
      if (!selectable) return;
      if (listSelecting || e.ctrlKey || e.metaKey) toggle(row.id);
      else setSelected(new Set([row.id]));
      return;
    }
    if (listChecks || pick) {
      toggle(row.id);
      return;
    }
    // The first click of a double click opened its row: the second lands on what came up under the mouse, and opens nothing.
    if (e.detail > 1) return;
    openRow(row);
  };

  // Unchanged text rows can retain their elements. Keyboard movement and clicks always use the latest table.
  const rowEvents = useRef({ onRowKey, onRowClick });
  useLayoutEffect(() => { rowEvents.current = { onRowKey, onRowClick }; });
  const textOnly = !asTiles && !asList && !hasActions && !showChecks && !renderExpanded &&
    leafColumns.every(c => c.columnDef.cell === textCell);
  const visibleText = textOnly ? JSON.stringify(leafColumns.map(c => c.id)) : null;
  const textRows = useMemo(() => visibleText === null ? null :
    new WeakMap<Row<T>, { attrs: object; indent: boolean; deep: boolean; node: ReactNode }>(), [visibleText]);

  // Clearing the filters of a table with no rows at all takes the toolbar away (the empty state has none), and the
  // pressed button with it: focus then goes to the empty state's first control, else to the empty state itself, so a
  // keyboard user is never dropped on the page.
  const clearedFromInside = useRef(false);
  useEffect(() => {
    if (!clearedFromInside.current) return;
    clearedFromInside.current = false;
    const at = document.activeElement;
    if (at && at !== document.body && at.isConnected) return;
    const wrap = wrapRef.current;
    if (!wrap?.hasAttribute('data-dataview-empty')) return;
    (wrap.querySelector<HTMLElement>('button:not([disabled]), a[href]') ?? wrap).focus({ preventScroll: true });
  });
  const clearAll = () => {
    clearedFromInside.current = Boolean(wrapRef.current?.contains(document.activeElement) || searchInput.current?.closest('[data-hub-search]')?.contains(document.activeElement));
    if (view) {
      view.clearAll();
      return;
    }
    setQuery(undefined, { replace: true });
    filters?.forEach((f) => !f.required && f.onChange(undefined));
  };
  const matchedCount = view ? view.matched : filteredRows.length;
  const allCount = view ? view.total : rows.length;
  const selectedRows = selected.size ? rows.filter((r) => selected.has(getRowId(r))) : [];
  // The bulk bar's count and payload, in the order the person sees the picks (page by page, then as each page draws
  // them under the table's own groups), never a row the table does not draw. A view that owns the picks gives them over
  // every page (its selectedRows: the matched rows, so a pick a filter hides is left out); a page's own selectedIds
  // keep the table's rows, in its sorted and filtered order first.
  const groupsDrawn = { groupBy, groups, viewGroups: Boolean(viewGroups), parents, getId: getRowId };
  const viewPicks = () => (view && props.selectedIds === undefined
    ? bulkPicks(view.selectedRows, { ...groupsDrawn, order: view.matchedRows, ...(view.pageSize && !view.more && !view.serverMode ? { pageSize: view.pageSize } : {}) })
    : undefined);
  const bulkRows = !selectable || !bulkActions ? [] :
    viewPicks() ?? bulkPicks(selectedRows, { ...groupsDrawn, order: filteredRows.map((r) => r.original), ...(slice && pageSize ? { pageSize } : {}) });
  const dnd = useTableDrag(
    rowDrag,
    drop,
    (id) => table.getCoreRowModel().rowsById[id]?.original,
    (id) => {
      const one = table.getCoreRowModel().rowsById[id]?.original;
      // A picked row takes every pick along, the ones on other pages too: what the bulk bar counts is what goes.
      return selected.has(id) ? viewPicks() ?? selectedRows : one === undefined ? [] : [one];
    },
    // Cards take no drag or drop (their tiles are no rows to aim at).
    asCards,
    getRowId,
  );
  const colCount = asList ? 1 : leafColumns.length + (showChecks ? 1 : 0) + (hasActions ? 1 : 0);
  const nothingYet = !error && !(isLoading && !data) && allCount === 0;
  // A required filter (Active | Ended) picks which rows exist: "none" is that box, not the page.
  const switched = filters?.some((f) => f.required) ?? false;
  // The cross-page data-view spec (dataview-pages.spec.ts) finds every kit data view by these.
  const dataViewMarks = view ? { 'data-dataview': view.keys.q, 'data-dataview-sort': view.keys.sort, 'data-dataview-page': view.keys.page } : {};
  // Test hook (e2e-search, busy.ts): present only while the table loads, kept rows on screen included.
  const busy = busyMark(Boolean(isLoading));

  const virtualItems = useVirtual ? virtualizer.getVirtualItems() : null;
  // An item's start and end count from the top of the box it scrolls in, the spacers from the first row.
  const padTop = virtualItems?.[0] ? virtualItems[0].start - rowScroll.margin : 0;
  // No item in the range: the box is not looked at yet, or it is 0 px tall. The spacer then holds the height of all rows,
  // so a box that takes its height from its rows opens, is measured, and the rows in sight are drawn. Without it the box
  // stays shut and the list empty.
  const lastDrawn = virtualItems?.[virtualItems.length - 1];
  const padBottom = virtualItems ? virtualizer.getTotalSize() - (lastDrawn ? lastDrawn.end - rowScroll.margin : 0) : 0;
  // Each drawn item with its index in `items` (the virtualizer's index).
  // A kept sticky header drawn ahead of the range leaves a gap before the range's first item: `gap` is its height.
  const renderItems: Array<{ item: Item<T, Row<T>>; vi: number; gap?: number }> = virtualItems
    ? virtualItems.flatMap((v, k) => {
        const item = items[v.index];
        const prev = k > 0 ? virtualItems[k - 1] : undefined;
        const gap = prev && v.start > prev.end ? v.start - prev.end : 0;
        return item ? [{ item, vi: v.index, ...(gap > 0 ? { gap } : {}) }] : [];
      })
    : items.map((item, vi) => ({ item, vi }));
  // stickyGroups: a spacer of the gap's height before the item it precedes. Every item is wrapped the same way, gap or
  // not, under its own key, so a row never remounts when a gap comes or goes (focus stays). Without the prop, as drawn.
  const withGap = (gap: number | undefined, key: string | number, node: ReactNode): ReactNode =>
    sticksGroups ? (
      <Fragment key={key}>
        {gap ? (
          <tr aria-hidden="true">
            <td colSpan={colCount} style={{ height: gap }} className={s.pad} />
          </tr>
        ) : null}
        {node}
      </Fragment>
    ) : (
      node
    );
  // What a drawn row spreads while virtual: its item index and the virtualizer's measuring ref.
  const vRow = (vi: number) => (useVirtual ? { 'data-vindex': vi, ref: virtualizer.measureElement } : {});

  // Kept rows under a failed refresh get the warning band; with none to keep it is the error state.
  const staleKept = data !== undefined && data.length > 0;
  let state: ReactNode = null;
  if (error && !staleKept) {
    state = <ErrorState onRetry={onRetry} size="sm" body={errorBody} error={error} />;
  } else if (isLoading && !data) {
    // Column tables draw their own placeholders under the header. A detail can force cards into a list.
    state = asList ? <Skeleton variant={asCards ? 'cards' : 'list'} rows={asCards ? 9 : 8} /> : <LoadingNote />;
  } else if (matchedCount === 0 && (filtered || (allCount > 0 && !switched))) {
    // Pages that pre-filter `data` have allCount 0 under a chip; still the no-match state.
    state = <NoMatchState onClear={clearAll} title={noMatch} size="sm" {...(noMatchFurther ? { further: noMatchFurther } : {})} />;
  } else if (matchedCount === 0 && switched) {
    // An empty box of a required switch (Active | Ended), whether or not the other box has rows: Clear filters keeps
    // the switch, so it could not help; the table's empty state shows, and its toolbar stays so the switch does too.
    state = empty ?? (emptySpec ? <SpecEmpty spec={emptySpec} /> : <EmptyState title={t('state.emptyTitle')} size="sm" />);
  }

  // The toolbar fits itself (toolbarSteps): it measures its own row and moves controls only as far as it must. The
  // Cards / List choice changes nothing beside a detail (the pane forces list rows), so it is not offered there.
  const tbActions = toolbarActions ?? [];
  // Select lives in exactly one place, either in the toolbar or in the view menu.
  const selectInBar = Boolean(selectInToolbar) && !noViewMenu && Boolean(selectable) && asList && !pick;
  // A list in selecting mode with nothing picked yet keeps the bar too (its count and the way out): rows only toggle there,
  // so with no bar a person on a phone has no sign of the mode and no button to end it.
  const selectingEmpty = Boolean(selectable && bulkActions && asList && listChecks && !pick && bulkRows.length === 0);
  const showBulk = Boolean(selectable && bulkActions && (bulkRows.length > 0 || selectingEmpty));
  // bulkAlone: the view menu's button leaves with the rest of the toolbar, and the closing menu gives the focus back to
  // it, so the focus is lost. It goes to the bar that stands there now.
  const barAlone = showBulk && Boolean(bulkAlone);
  useEffect(() => {
    if (!barAlone) return;
    let frames = 0;
    const look = () => {
      if (document.activeElement === document.body) toolbarRef.current?.querySelector('button')?.focus();
      else if (++frames < 40) frame = requestAnimationFrame(look);
    };
    let frame = requestAnimationFrame(look);
    return () => cancelAnimationFrame(frame);
  }, [barAlone]);
  // While the bulk bar shows, its own Clear or Done is the one way out: the toolbar button would be a second one.
  const compactSelect = selectInBar && !showBulk && width < 600;
  const renderSelect = (words: boolean) => {
    if (!selectInBar || showBulk) return null;
    const icon = listChecks ? 'x' : 'check';
    const labelKey = listChecks ? 'select.stop' : 'select.start';
    const onPress = () => {
      setListSelecting(!listChecks);
      if (listChecks) setSelected(new Set());
    };
    return words ? (
      <Button size="toolbar" variant="ghost" icon={icon} className={s.tbWords} onPress={onPress}>{tt(labelKey)}</Button>
    ) : (
      <IconButton size="toolbar" icon={icon} label={tt(labelKey)} onPress={onPress} />
    );
  };
  const selectButton = renderSelect(!compactSelect);
  const marks = markAll && markAll.count > 0 ? markAll : undefined;
  const markAllName = useMarkAllName(marks?.count ?? 0, marks?.label);
  const pressMarkAll = () => marks?.onPress(rowItems.map((x) => x.row.original));
  const hasEnd = selectButton !== null || Boolean(toolbarEnd) || marks !== undefined;
  const presentShown = presentChoice !== undefined && pane.presentation !== 'list';
  const cardsOrList = useCardsOrList();
  const presentItems = presentChoice?.items ?? cardsOrList;
  const countShown = !isLoading && !(error && !staleKept) && (localTools || !headCount || filtered);
  // The first read of a column table: one loading line per column, in that column's cell, under the real header.
  const columnSkeleton = !(error && !staleKept) && Boolean(isLoading) && !data && !asList;
  // The second filter tier: the row keeps the segmented filters, the bar under it every chip. Never for list rows (they
  // fold the chips) or below the narrow toolbar, where the bar would take more than two lines.
  const allFilters = filters ?? [];
  const tier = filterBar === 'tier' && !bare && !(asList && !asTiles) && !(width < NARROW_TOOLBAR_BELOW) && allFilters.some((f) => !isSegmentedFilter(f));
  const rowFilters = tier ? allFilters.filter(isSegmentedFilter) : allFilters;
  const barFilters = tier ? allFilters.filter((f) => !isSegmentedFilter(f)) : [];
  // More than CHIP_FACETS_MAX chip facets stay behind the Filters button at every width: decided by their count, never
  // by the room left in the row. A segmented filter is not a chip facet (it is the row's state switch).
  const manyFacets = rowFilters.filter((f) => !isSegmentedFilter(f)).length > CHIP_FACETS_MAX;
  // A single state switch can stay in a list toolbar. The usual fit steps fold it when its labels need more room.
  const listSwitch = asList && !asTiles && filterBar === 'row' && rowFilters.length === 1 && rowFilters.every(isSegmentedFilter);
  const steps = toolbarSteps({
    filters: rowFilters.length > 0,
    chips: listSwitch || (!(asList && !asTiles) && !manyFacets),
    filtersSay: rowFilters.some((f) => f.required),
    listSwitch,
    count: countShown,
    present: presentShown,
    actions: tbActions.length > 0,
    // Select alone is not worth a second row, and beside the page's own control that one keeps the row.
    endFolds: !noViewMenu && (selectButton !== null || marks !== undefined) && (Boolean(toolbarEnd) || marks === undefined),
    end: Boolean(toolbarEnd) || marks !== undefined,
  });
  const pageEndFocus = useRef<HeldFocus>(null);
  // Clear all alone in row 1 leaves with the filters it clears: focus goes to the first filter control still drawn, in
  // row 1 (a segmented filter, the folded Filters button), else the first chip of the second tier.
  const tierClearFocus = () =>
    toolbarRef.current?.querySelector<HTMLElement>(FILTER_CONTROL) ?? wrapRef.current?.querySelector<HTMLElement>('[data-toolbar-tier="2"]')?.querySelector<HTMLElement>(FILTER_CONTROL);
  // What the row holds, never the values in it: a filter changed in an open popover never resets the fit.
  const fitKey = [
    !localTools && headSearch ? 'head' : 'local',
    steps.map((x) => `${x.filters}${x.count ? 1 : 0}${x.present}${x.actions}${x.endMenu ? 1 : 0}${x.endRow ? 1 : 0}${x.room ? 1 : 0}`).join(','),
    rowFilters.map((f) => `${f.id}:${f.label}:${f.display ?? ''}`).join('|'),
    tbActions.map((a) => `${a.id}:${a.label}`).join('|'),
    countLabel ? 'c' : '',
    // The select button's words change with the mode (Select / Done), and the bulk bar takes its place: the row is
    // measured again.
    selectButton !== null ? (listChecks ? 'sel:stop' : 'sel:start') : '',
    // The words search and Mark all read must keep whole (another folder, a wider reach); a new number alone starts nothing.
    typeof search === 'string' ? search : '',
    marks ? `mark:${marks.label ?? ''}` : '',
    // The page's own control may word itself by the search ("Select all", "Select all shown").
    toolbarEnd && view?.isFiltered ? 'end:found' : '',
  ].join('\n');
  const stepIndex = useRowFit(toolbarRef, steps.length - 1, fitKey, !bare && !(selectable && bulkRows.length > 0 && bulkActions));
  const fit = steps[stepIndex] ?? steps[0];
  const markButton = marks && !fit.endMenu ? <MarkAllRead {...marks} onPress={pressMarkAll} /> : null;
  const pageEnd = toolbarEnd ? <PageEnd held={pageEndFocus}>{toolbarEnd}</PageEnd> : null;
  const endItems = !hasEnd ? undefined : fit.endRow ? (
    <>
      {/* The table's own stand at the start, under the search field. The row has room for Select's word: a bare check
          beside "Mark all read" would read as that button's mark. */}
      {(markButton !== null || selectButton !== null) && <span className={s.row2Start}>{markButton}{selectButton !== null && renderSelect(true)}</span>}
      {pageEnd}
    </>
  ) : (
    <>
      {!fit.endMenu && selectButton}
      {pageEnd}
      {markButton}
    </>
  );

  // Nothing exists yet: the page-area EmptyState, no toolbar. A page's own list (a ListDetailPage list pane, never a
  // bare or embedded table) gives its empty card the table frame's place.
  if (nothingYet && !filtered && !switched) {
    const nothing = empty ?? (emptySpec ? <SpecEmpty spec={emptySpec} size="md" /> : <EmptyState title={t('state.emptyTitle')} />);
    // A blank ticket: the sentence in the body, an empty stub (decoration) behind the tear line it marks.
    const ticket = emptyAppearance === 'ticket' && !pane.list && !bare;
    return (
      <div className={cx(s.nothing, ticket && s.nothingTicket, className)} ref={wrapRef} tabIndex={-1} {...dataViewMarks} {...busy} data-dataview-empty="" data-fill={fill ? '' : undefined} {...dnd.frameProps}>
        {!localTools && <HeadSlot place="tools" onHeadCount={setHeadCount} onHeadSearch={setHeadSearch} />}
        {ticket ? (
          <CutFrame ticket={{ kind: 'blank' }} innerClassName={s.emptyTicket}>
            <div className={s.emptyTicketBody}>{nothing}</div>
            <span className={s.emptyTicketStub} data-ticket-seam="" aria-hidden="true" />
          </CutFrame>
        ) : pane.list && !bare ? (
          <EmptyPlace place="frame">{nothing}</EmptyPlace>
        ) : (
          nothing
        )}
        {dnd.hint}
      </div>
    );
  }

  const hideable = table.getAllLeafColumns().filter((c) => c.getCanHide() && !c.columnDef.meta?.pinned && c.columnDef.meta?.table !== false);
  const countText = countLabel ? countLabel(matchedCount) : t('table.rows', { count: matchedCount });
  const showViewMenu = !noViewMenu;
  // "Select rows" / "Stop selecting": a list with a row action only; a picker is always selecting. A toolbar button that
  // found no room is here too.
  const selectCommand = showViewMenu && Boolean(selectable) && asList && !pick && (!selectInBar || (fit.endMenu && selectButton !== null));
  const markInMenu = showViewMenu && fit.endMenu && marks !== undefined;
  // Cards have no header row to sort by: the toolbar's Sort menu offers the same columns, through the header's own
  // toggle (same order of asc, desc, off, and the same ?sort in the URL).
  // Never a table: false column: its sort is dropped (listOnly), so picking it would do nothing.
  const sortable = asTiles ? table.getAllLeafColumns().filter((c) => c.getCanSort() && visibility[c.id] !== false && !listOnly.has(c.id)) : [];
  // Ids carry a prefix so they never meet the view menu's own (density:, group, select, column ids).
  const sortItems = sortable.map((c) => {
    const dir = c.getIsSorted();
    return (
      <MenuItem key={`sort:${c.id}`} id={`sort:${c.id}`} className={s.menuItem}>
        <span className={s.menuCheck}>{dir && <Icon name={dir === 'asc' ? 'arrow-up' : 'arrow-down'} size="sm" />}</span>
        {c.columnDef.meta?.label ?? (typeof c.columnDef.header === 'string' ? c.columnDef.header : c.id)}
        {dir && <span className={SR_ONLY}>{t(dir === 'asc' ? 'table.sortedAsc' : 'table.sortedDesc')}</span>}
      </MenuItem>
    );
  });
  const sortBy = (key: string) => {
    if (key.startsWith('sort:')) table.getColumn(key.slice(5))?.getToggleSortingHandler()?.({});
  };

  const listLayout = planList(
    table
      .getAllLeafColumns()
      .filter((c) => visibility[c.id] !== false && !c.columnDef.meta?.lineOf)
      .map((c) => ({ id: c.id, role: c.columnDef.meta?.list, priority: c.columnDef.meta?.priority ?? 2, pinned: Boolean(c.columnDef.meta?.pinned), wraps: c.columnDef.meta?.listWraps === true })),
  );
  const listCells = (row: Row<T>) => {
    const byId = new Map(row.getAllCells().map((c) => [c.column.id, c] as const));
    return {
      lead: listLayout.lead ? byId.get(listLayout.lead) : undefined,
      primary: listLayout.primary ? byId.get(listLayout.primary) : undefined,
      status: listLayout.status ? byId.get(listLayout.status) : undefined,
      tail: listLayout.tail ? byId.get(listLayout.tail) : undefined,
      meta: listLayout.meta.map((id) => byId.get(id)).filter((c): c is Cell<T, unknown> => c !== undefined),
    };
  };
  const cardLayout = planCards(
    table
      .getAllLeafColumns()
      .filter((c) => visibility[c.id] !== false && !c.columnDef.meta?.lineOf)
      .map((c) => ({ id: c.id, role: c.columnDef.meta?.list, priority: c.columnDef.meta?.priority ?? 2, pinned: Boolean(c.columnDef.meta?.pinned), card: c.columnDef.meta?.card, wraps: c.columnDef.meta?.listWraps === true })),
  );
  const cardCells = (row: Row<T>) => {
    const byId = new Map(row.getAllCells().map((c) => [c.column.id, c] as const));
    const pick = (ids: string[]) => ids.map((id) => byId.get(id)).filter((c): c is Cell<T, unknown> => c !== undefined);
    return {
      lead: cardLayout.lead ? byId.get(cardLayout.lead) : undefined,
      primary: cardLayout.primary ? byId.get(cardLayout.primary) : undefined,
      status: cardLayout.status ? byId.get(cardLayout.status) : undefined,
      meta: pick(cardLayout.meta),
      foot: pick(cardLayout.foot),
    };
  };
  // A grid of cards is not laid out as a table, so its elements name their table roles (role=table/row/cell).
  const role = (r: string) => (asTiles ? { role: r } : {});
  const renderCell = (c: Cell<T, unknown> | undefined) => (c ? renderColumnCell(c) : null);
  // A list or card field's label; with the column's tip, the label is the InfoTip's term ("Size", dotted).
  const listLabelNode = (c: Cell<T, unknown>, rail = false) => {
    const label = listLabelOf(c);
    if (label === null) return null;
    const tip = c.column.columnDef.meta?.tip;
    if (rail && !tip) return <span className={SR_ONLY}>{label} </span>;
    return (
      <span className={s.listLabel}>
        {tip ? (
          <InfoTip text={tip} subject={label}>
            {label}
          </InfoTip>
        ) : (
          label
        )}
      </span>
    );
  };

  // The cells a row draws, each with the cells it stands for: itself, and in a sheet the ones it reaches over (spanOf).
  const spanned = (row: Row<T>, cells: Cell<T, unknown>[]): { cell: Cell<T, unknown>; over: Cell<T, unknown>[] }[] => {
    const out: { cell: Cell<T, unknown>; over: Cell<T, unknown>[] }[] = [];
    for (let i = 0; i < cells.length; ) {
      const cell = cells[i]!;
      const over = cells.slice(i, i + Math.max(1, sheet?.spanOf?.(row.original, cell.column.id) ?? 1));
      out.push({ cell, over });
      i += over.length;
    }
    return out;
  };

  // `part` splits a list row's actions for a rail: the inline word stays on line 2, the ⋯ has its own column.
  // `own` is the status with a column of its own: right before the ⋯ (column meta listAtMenu), or before every control
  // (`first`, column meta listMiddle). A row without actions has it alone.
  const aboutOf = (row: Row<T>): MenuAbout | undefined => {
    const own = props.menuAbout?.(row.original);
    if (own || !listLayout.primary) return own;
    const column = table.getColumn(listLayout.primary);
    const name = column?.accessorFn ? row.getValue(listLayout.primary) : undefined;
    return typeof name === 'string' && name ? { name } : undefined;
  };
  const rowActionCell = (row: Row<T>, inList: boolean, part?: 'word' | 'end', own?: ReactNode, first = false) => {
    const statusCell = own === undefined ? null : <span className={cx(s.listAtMenu, first && s.listMiddle)} data-list-at-menu={first ? undefined : ''} data-list-middle={first ? '' : undefined}><span>{own}</span></span>;
    const alone = statusCell && <div className={s.rowActionsWrap} data-row-size={rowSize}>{statusCell}</div>;
    if (!hasActions) return alone;
    const room = menuRoom === true && inList && !asCards && !asIcons && part === undefined && listMenus;
    if (actions) {
      const { rowOpen, shown, menu } = splitOf(row.id, !inList ? 'table' : asCards || asIcons ? 'cards' : 'list');
      const inline = shown.find((a) => a.inline);
      const hover = shown.filter((a) => a !== inline);
      const word = inList && !asCards && !asIcons && part === undefined && !inline
        ? menu.find((a): a is RowAction => a !== '-' && a.onPoint === true) : undefined;
      if (!shown.length && !menu.length && !(coarse && rowOpen) && !room) return alone;
      if (part === 'word' && !inline) return null;
      if (part === 'end' && menu.length === 0 && !(coarse && rowOpen)) return null;
      return (
        <div className={s.rowActionsWrap} data-row-size={rowSize}>
          {first && statusCell}
          {part !== 'end' && inline && (
            <span data-row-actions="">
              {(() => {
                // A short word shows its whole name as the tooltip, as an icon button does. Disabled with a reason, the
                // soft-disabled Button's own tip says why; a short word's tip then starts with the whole name (as an
                // icon button's "Name. Reason"), so the full label stays in view.
                const named = inline.short !== undefined && inline.short !== inline.label;
                const why = inline.isDisabled && inline.disabledReason ? (named ? `${inline.label}. ${inline.disabledReason}` : inline.disabledReason) : undefined;
                // In a rail list row the word is a text action on its line (no plate, no corner, never taller than the line), so the
                // row ends in words like its neighbours; a danger word keeps its tone. Cards and tiles keep the plate.
                const b = railTextWord && rail && inList ? (
                  <TextButton
                    icon={inline.icon}
                    tone={inline.tone === 'danger' ? 'danger' : 'default'}
                    isDisabled={inline.isDisabled}
                    disabledReason={why}
                    onPress={() => void runMenuAction(inline)}
                    aria-label={inline.short !== undefined ? inline.label : undefined}
                  >
                    {inline.short ?? inline.label}
                  </TextButton>
                ) : (
                  <Button
                    size={rowSize}
                    // A tile is narrow: its word gives way (ellipsis) rather than run past the tile.
                    shrink={asIcons}
                    icon={inline.icon}
                    isDisabled={inline.isDisabled}
                    disabledReason={why}
                    onPress={() => void runMenuAction(inline)}
                    {...(inline.tone === 'danger' ? { tone: 'danger' as const } : { variant: 'secondary' as const, chip: false })}
                    aria-label={inline.short !== undefined ? inline.label : undefined}
                  >
                    {inline.short ?? inline.label}
                  </Button>
                );
                // The wrapper stays while the reason comes and goes (its tip only turns off), so the button is the same
                // element and a keyboard user keeps focus on it.
                return named ? (
                  <Tooltip content={inline.label} isDisabled={!!why}>
                    {b}
                  </Tooltip>
                ) : (
                  b
                );
              })()}
            </span>
          )}
          {word && (
            // Hidden from a screen reader and out of the Tab order: the ⋯ beside it lists the same action.
            <span className={s.pointWord} data-row-actions="" data-point-word="" aria-hidden="true">
              <Button literal size={rowSize} chip={false} excludeFromTabOrder isDisabled={word.isDisabled} onPress={() => void runMenuAction(word)}>
                {word.short ?? word.label}
              </Button>
            </span>
          )}
          {part === undefined && hover.length > 0 && (
            <div className={s.rowActions} data-row-actions="">
              {hover.map((a) => (
                <IconButton
                  key={a.id}
                  icon={a.icon as IconName}
                  label={a.label}
                  shortcut={a.shortcut ?? a.key?.toUpperCase()}
                  size={rowSize}
                  isDisabled={a.isDisabled}
                  disabledReason={a.disabledReason}
                  onPress={() => void runMenuAction(a)}
                  variant="ghost"
                  tone={a.tone === 'danger' ? 'danger' : undefined}
                />
              ))}
            </div>
          )}
          {!first && statusCell}
          {part !== 'word' && menu.length > 0 && (
            <div data-row-menu="" data-row-actions="">
              <ActionMenu items={menuOf(menu)} label={t('table.rowActions')} about={aboutOf(row)} size="sm" trigger={menuTrigger} />
            </div>
          )}
          {room && menu.length === 0 && <span className={s.menuRoom} aria-hidden="true" data-menu-room="" />}
          {part !== 'word' && coarse && rowOpen && (
            <span data-row-open="" data-row-actions="">
              <IconButton icon="chevron-right" label={rowOpen.label} size={rowSize} variant="ghost" isDisabled={rowOpen.isDisabled} disabledReason={rowOpen.disabledReason} onPress={() => void runMenuAction(rowOpen)} />
            </span>
          )}
        </div>
      );
    }
    return null;
  };

  // With the page's server Load more, the note counts the rows read against the server's total (the toolbar
  // count is what matches the search and filters).
  const shownCount = serverMore && view ? view.total : view ? view.rows.length : rows.length;
  const footerNote =
    total !== undefined && total > shownCount && !(view && view.pages > 1)
      ? tt(totalOrder === 'newest' ? 'showing.newest' : 'showing.first', { shown: shownCount, total })
      : undefined;
  const viewPager =
    view && view.pages > 1 && view.pageSize
      ? { page: view.page, pages: view.pages, start: view.rowOffset, end: view.rowOffset + view.rows.length }
      : null;
  const pager = viewPager ?? (slice && slice.pages > 1 ? slice : null);
  const pagerTotal = view ? view.matched : filteredRows.length;
  const goPage = (n: number) => (view ? view.setPage(n) : setPageUrl(n <= 1 ? undefined : String(n)));
  const canLoadMore = Boolean(onLoadMore) && (view ? view.canShowMore || serverMore : total !== undefined && rows.length < total);
  // Rows still unread on the server keep Load more under a no-match state: matches may be among them.
  const showFooter = !bare && (state === null || serverMore) && (footerNote !== undefined || pager !== null || canLoadMore);
  const showSearch = Boolean(search);
  const hasFilters = Boolean(filters && filters.length > 0);
  // A toolbar with nothing in it is not drawn.
  // A table this narrow with only a count has nothing worth a row.
  const showToolbar = !bare && (showBulk || showSearch || hasFilters || showViewMenu || Boolean(endItems) || Boolean(onRefresh) || tbActions.length > 0 || presentShown || (countShown && width >= NARROW_TOOLBAR_BELOW));
  // The row does not fit itself while the bulk bar shows (useRowFit is off and gives step 0), so a switch left in it
  // would sit over the bulk actions on a narrow page: it waits in the view menu until the selection clears.
  const presentInMenu = presentShown && (fit.present === 'menu' || showBulk);
  // In a list with its own end switch, keep the related icon commands together in View.
  const listTools = showViewMenu && !!toolbarEnd && tbActions.length > 0 && tbActions.every((a) => a.onSelectedChange || (presentation === 'list' && a.iconOnly));
  const actionsInMenu = listTools || (tbActions.length > 0 && fit.actions === 'menu');
  // In the menu a switch is a checkbox item and a plain action a menu item: two sections, so each keeps its role.
  const menuToggles = tbActions.filter((a) => a.onSelectedChange);
  const menuPresses = tbActions.filter((a) => !a.onSelectedChange);
  const showMenu = showViewMenu || presentInMenu || actionsInMenu;
  // A group chevron sits above the row's mark. Grouping alone never inserts a second, empty mark.
  const railMark = props.railLayout?.mark;
  const railLead = rail && (listLayout.lead !== undefined || listChecks || railMark !== undefined);
  // The end column is the rows' actions: none, and the grid has no track for it.
  const railEnd = rail && hasActions;
  // A list row's word button stands on its second line: always in a rail, elsewhere unless a wide list wraps its names.
  const wideWraps = !rail && width >= 560 && listLayout.primary !== undefined && table.getColumn(listLayout.primary)?.columnDef.meta?.listWraps === true;
  const actsOnLine = (id: string) => !wideWraps && actionMap.get(id)?.some((a) => a !== '-' && a.inline && !a.rowOpen) === true;
  const lastFit = (stepIndex > 0 || rail) && stepIndex === steps.length - 1;
  const hasWidths = Object.keys(plan.widths).length > 0 && !asList;
  const colWidths = sheet && hasWidths ? sheetWidths(leafColumns.map((c) => c.id), width) : plan.widths;
  // A table drawn from a width plan never scrolls sideways. planColumns drops columns until the floors fit and, when
  // even the pinned ones do not, scales them to the room, so the widths always add up to it: the scroller hides its
  // horizontal bar (data-x 'fit'). No flag before the first measure or as a list, where the browser lays out the rows.
  const xFit = hasWidths && Number.isFinite(width) ? 'fit' : undefined;
  // The corner's 18 px slant reaches into the frame's last 18 px. A footer keeps --table-cut clear at its end
  // (DataTable.module.css), so the pager's last button and its focus ring stay whole.
  const cut = !bare && !pane.flush && !rail && outermost;

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Escape pressed on the table's own bar ends the selection; the controls are inside
    <div className={cx(s.wrap, !bare && !pane.flush && s.framed, fill && s.fill, rail && s.rail, railLead && s.railLead, railEnd && s.railEnd, sheet && s.sheet, showFooter && s.withFooter, className)} data-rail={rail ? '' : undefined} data-form-auto={rail && presentation === 'auto' && pane.presentation !== 'list' ? '' : undefined} data-fill={fill ? '' : undefined} data-pinned={pinned && !fill ? '' : undefined} data-density={density} data-table-frame={bare ? undefined : ''} data-bare-lines={bare && asList && !asTiles && !onRowAction && !hasActions && !showChecks ? '' : undefined} data-table-cut={cut ? '' : undefined} data-list-own={!bare && !pane.flush && rail && outermost ? '' : undefined} ref={wrapRef} {...dataViewMarks} {...busy} {...dnd.frameProps} onKeyDown={onFrameKey}>
      {cut && <CardEdge cut={TABLE_CUT} mark="table" />}
      {pinned && <PinnedStart list={wrapRef} context={view?.contextKey ?? ''} asked={JSON.stringify([view?.query.q ?? query, view?.query.filters ?? filters?.map((f) => f.value), sorting])} />}
      {dnd.hint}
      {view?.isRefreshing && <div className={s.refreshBar} role="progressbar" aria-label={tt('refreshing')} />}
        {showToolbar && (
          <div className={cx(s.toolbar, stacked && s.toolbarStacked, tier && !showBulk && s.toolbarTiered)} ref={toolbarAt} data-bulk-alone={showBulk && bulkAlone ? '' : undefined} data-tools-rail={rail ? '' : undefined} data-tools-cards={asCards ? '' : undefined} data-fit={lastFit ? 'last' : undefined} data-room={fit.room ? '' : undefined} data-switch-tight={listSwitch && fit.filters === 'chips' && !fit.count ? '' : undefined} {...toolbarSizeProps(toolbarSize)}>
            <HeadSlot place="tools" local={localTools} onHeadCount={setHeadCount} onHeadSearch={setHeadSearch}>
              {search && !showBulk && (
                <SearchField
                  size="toolbar"
                  inputRef={searchInput}
                  value={query ?? ''}
                  onChange={(v) => setQuery(v, { replace: true })}
                  // The page's own words in a rail too ("Search Inbox" says where it looks). While another control can still
                  // move, the field is as wide as they are (data-hint, DataTable.module.css); after that a field too short
                  // for them says "Search" (SearchField).
                  placeholder={typeof search === 'string' ? search : undefined}
                  data-hint={typeof search === 'string' && steps.length > 1 && !lastFit ? search : undefined}
                  className={s.search}
                  data-hub-search=""
                />
              )}
            </HeadSlot>
            {showBulk && bulkActions ? (
              <div className={s.bulk} data-tools-bulk="">
                <span className={s.bulkCount}>{t('table.selected', { count: bulkRows.length })}</span>
                {bulkRows.length > 0 && bulkActions(bulkRows)}
                <Button
                  variant="ghost"
                  size="sm"
                  shortcut="Esc"
                  // Escape ends it from anywhere but a field or an open overlay: the badge shows it, nothing announces it here.
                  aria-keyshortcuts=""
                  onPress={() => {
                    setSelected(new Set());
                    setListSelecting(false);
                  }}
                >
                  {bulkRows.length > 0 ? t('action.clear') : tt('select.stop')}
                </Button>
              </div>
            ) : (
              <>
                {/* Cards keep the chips while the toolbar has room (they stand in for the wide table, not for list rows). */}
                {rowFilters.length > 0 && (fit.filters === 'chips' ? <FilterChips filters={rowFilters} onClearAll={clearAll} clearOf={tier ? allFilters : undefined} /> : <FiltersButton filters={rowFilters} onClearAll={clearAll} iconOnly={fit.filters === 'icon'} {...(view?.whole ? { shown: matchedCount, total: allCount } : {})} />)}
                {/* With a second tier, Clear all (two or more set) ends this row, not the bar. */}
                {tier && (rowFilters.length === 0 || fit.filters !== 'chips') && <FilterChips filters={[]} onClearAll={clearAll} clearOf={allFilters} focusAfterClear={tierClearFocus} />}
              </>
            )}
            <div className={s.toolbarEnd}>
              {/* A failed read has no count: "0 rows" would claim an answer that never came. */}
              {/* Right before a switch it would read as that switch's words ("50 conversations", on or off): it stands by the
                  filters then, at the start of the free room. */}
              {fit.count && countShown && <span className={s.count} data-count-start={!actionsInMenu && !(presentShown && !presentInMenu) && tbActions[0]?.onSelectedChange ? '' : undefined}>{countText}</span>}
              {presentShown && presentChoice && !presentInMenu && (
                <PresentationFitContext.Provider value={fit.present === 'icons' ? 'icons' : 'labels'}>
                  <PresentationSwitch value={presentChoice.value} onChange={presentChoice.onChange} items={presentChoice.items} />
                </PresentationFitContext.Provider>
              )}
              {!actionsInMenu && tbActions.map((a) => <ToolbarActionControl key={a.id} a={a} />)}
              {showMenu && (
                <MenuTrigger>
                  <IconButton icon={showViewMenu ? 'sliders' : 'dots'} label={showViewMenu ? t('table.view') : t('action.more')} size="toolbar" />
                  <Popover className={cx(menuPopoverClass, s.popover)} placement="bottom end" offset={POPOVER_OFFSET} {...frameEdge()}><MenuFrame>
                    <Menu
                      className={s.menu}
                      aria-label={showViewMenu ? t('table.view') : t('action.more')}
                      disabledKeys={[
                        ...(actionsInMenu ? tbActions.filter((a) => a.isDisabled || a.busy).map((a) => (a.onSelectedChange ? `toggle:${a.id}` : `act:${a.id}`)) : []),
                        ...(marks?.isDisabled || marks?.busy ? ['mark-all'] : []),
                      ]}
                      onAction={(key) => {
                        const k = String(key);
                        // Cards/List and the switches are chosen through their sections' selection (below), not here.
                        if (k.startsWith('present:') || k.startsWith('toggle:')) return;
                        if (k === 'refresh') {
                          onRefresh?.();
                          return;
                        }
                        if (k === 'mark-all') {
                          pressMarkAll();
                          return;
                        }
                        if (k.startsWith('act:')) {
                          tbActions.find((x) => `act:${x.id}` === k)?.onPress?.();
                          return;
                        }
                        sortBy(k);
                        if (k === 'density:normal' || k === 'density:compact') chooseDensity(k === 'density:compact' ? 'compact' : 'normal');
                        if (k === 'select') {
                          // The item reads "Stop selecting" whenever checks show (a row picked by key too), so it ends the mode.
                          setListSelecting(!listChecks);
                          if (listChecks) setSelected(new Set());
                        }
                      }}
                    >
                      {markInMenu && (
                        <MenuItem id="mark-all" className={s.menuItem} textValue={markAllName}>
                          <span className={s.menuCheck}><Icon name="check" size="sm" /></span>
                          {markAllName}
                        </MenuItem>
                      )}
                      {markInMenu && <Separator className={s.menuSep} />}
                      {presentInMenu && presentChoice && (
                        <>
                          <MenuSection
                            selectionMode="single"
                            disallowEmptySelection
                            selectedKeys={[`present:${presentChoice.value}`]}
                            onSelectionChange={(keys) => {
                              const k = keys === 'all' ? undefined : [...keys][0];
                              const hit = presentItems.find((p) => `present:${p.id}` === k);
                              if (hit) presentChoice.onChange(hit.id);
                            }}
                          >
                            <Header className={cx(groupLook.head, s.menuHead)}>{t('table.present')}</Header>
                            {presentItems.map((p) => (
                              <MenuItem key={p.id} id={`present:${p.id}`} className={s.menuItem}>
                                <span className={s.menuCheck}>{presentChoice.value === p.id && <Icon name="check" size="sm" />}</span>
                                {p.label}
                              </MenuItem>
                            ))}
                          </MenuSection>
                          {(actionsInMenu || showViewMenu) && <Separator className={s.menuSep} />}
                        </>
                      )}
                      {actionsInMenu && (
                        <>
                          {menuToggles.length > 0 && (
                            <MenuSection
                              selectionMode="multiple"
                              selectedKeys={menuToggles.filter((a) => a.selected).map((a) => `toggle:${a.id}`)}
                              onSelectionChange={(keys) => {
                                for (const a of menuToggles) {
                                  const on = keys === 'all' || keys.has(`toggle:${a.id}`);
                                  if (on !== Boolean(a.selected)) a.onSelectedChange?.(on);
                                }
                              }}
                            >
                              {menuToggles.map((a) => (
                                <MenuItem key={a.id} id={`toggle:${a.id}`} className={s.menuItem} textValue={a.label}>
                                  <span className={s.menuCheck}>{a.selected && <Icon name="check" size="sm" />}</span>
                                  {a.label}
                                </MenuItem>
                              ))}
                            </MenuSection>
                          )}
                          {menuPresses.length > 0 && (
                            <MenuSection>
                              {menuPresses.map((a) => (
                                <MenuItem key={a.id} id={`act:${a.id}`} className={s.menuItem} textValue={a.label}>
                                  <span className={s.menuCheck}>{a.icon && <MenuSign icon={a.icon} />}</span>
                                  {a.label}
                                </MenuItem>
                              ))}
                            </MenuSection>
                          )}
                          {showViewMenu && <Separator className={s.menuSep} />}
                        </>
                      )}
                      {listTools && onRefresh && (
                        <MenuItem id="refresh" className={s.menuItem} textValue={tt('refresh')}>
                          <span className={s.menuCheck}><MenuSign icon="reload" /></span>
                          {tt('refresh')}
                        </MenuItem>
                      )}
                      {showViewMenu && sortItems.length > 0 && (
                        <>
                          <MenuSection>
                            <Header className={cx(groupLook.head, s.menuHead)}>{t('table.sortBy')}</Header>
                            {sortItems}
                          </MenuSection>
                          <Separator className={s.menuSep} />
                        </>
                      )}
                      {selectCommand && (
                        <MenuSection>
                          <MenuItem id="select" className={s.menuItem}>
                            <span className={s.menuCheck}>
                              <MenuSign icon={listChecks ? 'x' : selectIcon ?? 'check'} />
                            </span>
                            {listChecks ? tt('select.stop') : selectLabel ?? tt('select.start')}
                          </MenuItem>
                        </MenuSection>
                      )}
                      {selectCommand && <Separator className={s.menuSep} />}
                      {showViewMenu && (
                      <MenuSection>
                        <Header className={cx(groupLook.head, s.menuHead)}>{t('table.density')}</Header>
                        {(['normal', 'compact'] as const).map((d) => (
                          <MenuItem key={d} id={`density:${d}`} className={s.menuItem}>
                            <span className={s.menuCheck}>{density === d && <Icon name="check" size="sm" />}</span>
                            {t(d === 'normal' ? 'table.densityNormal' : 'table.densityCompact')}
                          </MenuItem>
                        ))}
                      </MenuSection>
                      )}
                      {showViewMenu && hideable.length > 0 && !asList && (
                        <>
                          <Separator className={s.menuSep} />
                          <MenuSection
                            selectionMode="multiple"
                            selectedKeys={new Set(hideable.filter((c) => visibility[c.id] !== false).map((c) => c.id))}
                            onSelectionChange={(keys) => {
                              if (keys === 'all') return;
                              const next = { ...visibility };
                              for (const c of hideable) next[c.id] = keys.has(c.id);
                              chooseVisibility(next);
                            }}
                          >
                            <Header className={cx(groupLook.head, s.menuHead)}>{t('table.columns')}</Header>
                            {hideable.map((c) => (
                              <MenuItem key={c.id} id={c.id} className={s.menuItem}>
                                {({ isSelected }) => (
                                  <>
                                    <span className={s.menuCheck}>{isSelected && <Icon name="check" size="sm" />}</span>
                                    <span className={cx(s.menuLabel, isSelected && dropped.has(c.id) && s.menuMuted)}>
                                      {c.columnDef.meta?.label ?? (typeof c.columnDef.header === 'string' ? c.columnDef.header : c.id)}
                                    </span>
                                  </>
                                )}
                              </MenuItem>
                            ))}
                          </MenuSection>
                        </>
                      )}
                    </Menu>
</MenuFrame></Popover>
                </MenuTrigger>
              )}
              {/* Without a view menu, Sort by is its own menu (a narrow toolbar has no room for both). */}
              {sortable.length > 0 && !showViewMenu && (
                <MenuTrigger>
                  <IconButton icon="chevrons-up-down" label={t('table.sortBy')} size="toolbar" />
                  <Popover className={cx(menuPopoverClass, s.popover)} placement="bottom end" offset={POPOVER_OFFSET} {...frameEdge()}><MenuFrame>
                    <Menu className={s.menu} aria-label={t('table.sortBy')} onAction={(key) => sortBy(String(key))}>
                      {sortItems}
                    </Menu>
</MenuFrame></Popover>
                </MenuTrigger>
              )}
              {!fit.endRow && endItems}
              {onRefresh && !listTools && <IconButton icon="reload" size="toolbar" label={tt('refresh')} onPress={onRefresh} />}
            </div>
            {fit.endRow && endItems && <div className={s.toolbarRow2} data-tools-second="">{endItems}</div>}
          </div>
        )}
      {!showToolbar && !localTools && <HeadSlot place="tools" onHeadCount={setHeadCount} onHeadSearch={setHeadSearch} />}
      {showToolbar && !showBulk && headCount && filtered && countShown && !fit.count && (
        <div className={s.toolbarNote}>{countText}</div>
      )}
      {showToolbar && tier && !showBulk && (
        <div className={s.tierBar} data-toolbar-tier="2" {...toolbarSizeProps(toolbarSize)}>
          <FilterChips filters={barFilters} bar />
        </div>
      )}
      {!bare && toolbarNote !== undefined && toolbarNote !== null && toolbarNote !== false && <div className={s.toolbarNote}>{toolbarNote}</div>}
      {Boolean(error) && staleKept && <StaleBand error={error} onRetry={onRetry} />}
      {/* data-plan-width: the scroll box width (whole px, without its bar's room) this render's plan was made for, written in the
          same commit as the plan, so a test can tell the drawn columns and presentation are the ones for the box's current
          width. data-rest: nothing to scroll, so the rows run to the frame (DataTable.module.css). */}
      <div className={cx(s.scroll, maxHeight !== undefined && s.capped, rail && props.railLayout?.reserveGutter && s.railGutter)} style={maxHeight !== undefined ? ({ '--dt-cap': `${maxHeight}px` } as CSSProperties) : undefined} ref={scrollCallback} data-list-fade={fill && !bare && !pane.flush && outermost ? '' : undefined} data-plan-width={measured === undefined ? undefined : Math.round(measured)} data-rest={endRoom > 0 ? '' : undefined} data-x={xFit} data-scroll-box="">
        <table className={cx(s.table, lines === 'dashed' && s.ledger, sticksGroups && s.stickyGroups, asList && s.list, asCards && s.cards, asCards && cardRender && s.cardsCustom, asCards && !cardRender && cardShape === 'rail' && s.cardsRail, asIcons && s.icons)} data-group-header={stacked ? 'stacked' : undefined} {...role('table')} aria-label={label} aria-rowcount={(view ? view.matched : filteredRows.length) + 1}>
          {!asList && (
            <colgroup>
              {showChecks && <col className={s.colCheck} />}
              {leafColumns.map((c, i) => {
                // The last column holds the bar's room while no bar stands there.
                const own = hasWidths ? colWidths[c.id] : undefined;
                const w = own !== undefined && !hasActions && i === leafColumns.length - 1 ? own + endRoom : own;
                const style = w !== undefined ? { width: `${w}px` } : c.columnDef.meta?.width ? { width: c.columnDef.meta.width } : undefined;
                return <col key={c.id} style={style} />;
              })}
              {hasActions && <col style={{ width: `${endWidth + endRoom}px` }} />}
            </colgroup>
          )}
          {/* The first read's column placeholders sit under the real header, so it stays drawn then. */}
          <thead className={cx(s.thead, (asList || (state !== null && !columnSkeleton)) && s.srOnlyHead)} {...role('rowgroup')}>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} {...role('row')}>
                {showChecks && !asList && pickOne && (
                  <th className={s.thCheck} scope="col">
                    <span className={SR_ONLY}>{t('table.selectRow')}</span>
                  </th>
                )}
                {showChecks && !asList && !pickOne && (
                  <th className={s.thCheck} scope="col">
                    <Checkbox
                      aria-label={t('table.selectAll')}
                      // Nothing to select while the first read draws its loading lines under the header.
                      isDisabled={columnSkeleton}
                      isSelected={allSelected}
                      isIndeterminate={someSelected}
                      onChange={(v) => {
                        const next = new Set(selected);
                        for (const id of allIds) { if (v) next.add(id); else next.delete(id); }
                        setSelected(next);
                      }}
                    />
                  </th>
                )}
                {(asList ? hg.headers.filter((h) => h.column.id === listLayout.primary).slice(0, 1) : hg.headers.filter((h) => !dropped.has(h.column.id))).map((h, hi) => {
                  const meta = h.column.columnDef.meta;
                  const canSort = h.column.getCanSort() && !asList;
                  const dir = h.column.getIsSorted();
                  const own = h.column.columnDef.header;
                  // A sheet's header is a part of the page (a button in it keeps the focus): one stable host, as a cell has.
                  const words = headerWords(h.column.columnDef, asList) ?? (sheet && typeof own === 'function' ? <HeadHost<T> render={own} ctx={h.getContext()} /> : flexRender(own, h.getContext()));
                  const label = h.isPlaceholder ? null : canSort ? (
                    <button type="button" className={s.sortBtn} onClick={h.column.getToggleSortingHandler()}>
                      <span className={s.thLabel}>{words}</span>
                      <Icon
                        name={dir === 'asc' ? 'arrow-up' : dir === 'desc' ? 'arrow-down' : 'chevrons-up-down'}
                        size="sm"
                        className={cx(s.sortIcon, dir && s.sortActive)}
                      />
                    </button>
                  ) : (
                    <span className={s.thLabel}>{words}</span>
                  );
                  // The tip sits after the label, outside the sort button: one control never holds another.
                  // The list and cards header is visually hidden: a tip there would be a control no one sees.
                  const head =
                    label && meta?.tip && !asList ? (
                      <span className={s.thTip}>
                        {label}
                        <InfoTip text={meta.tip} subject={headerLabel(h.column.columnDef)} />
                      </span>
                    ) : (
                      label
                    );
                  return (
                    <th
                      key={h.id}
                      {...role('columnheader')}
                      scope="col"
                      // A sheet's header may hold a price and a button: read with a cell, it is its column's name alone.
                      abbr={sheet ? headerLabel(h.column.columnDef) : undefined}
                      className={cx(s.th, meta?.align === 'end' && s.end, meta?.align === 'center' && s.center, meta?.headerWraps && !asList && s.thWraps)}
                      aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : canSort ? 'none' : undefined}
                    >
                      {/* Rows keep a chevron slot before their first cell when rows can expand: the header keeps it too,
                          so the first column lines up with its header. */}
                      {hi === 0 && renderExpanded && !asList ? (
                        <span className={s.firstCell}>
                          <span className={s.expanderGap} />
                          {head}
                        </span>
                      ) : (
                        head
                      )}
                    </th>
                  );
                })}
                {hasActions && !asList && (
                  // Named by text for readers (visually hidden), never an aria-label on an empty cell (axe empty-table-header).
                  <th className={s.thActions} scope="col">
                    <span className={SR_ONLY}>{t('table.rowActions')}</span>
                  </th>
                )}
              </tr>
            ))}
          </thead>
          {columnSkeleton && (
            <TableSkeletonBody
              rowClassName={cx(s.tr, s.skelRow)}
              cells={[
                ...(showChecks ? [{ className: s.tdCheck, bar: false }] : []),
                ...leafColumns.map((c) => {
                  const align = c.columnDef.meta?.align;
                  return { className: cx(s.td, align === 'end' && s.end, align === 'center' && s.center), align };
                }),
                ...(hasActions ? [{ className: s.tdActions, bar: false }] : []),
              ]}
            />
          )}
          {state === null && (
            // Cells drawn as table columns sit under their headers (cellPlace.ts); list rows, cards and icons (asList: the
            // header row is then visually hidden) are headerless.
            <CellPlaceContext.Provider value={asList ? 'list' : 'table'}>
            <LineColumnsContext.Provider value={asList ? NO_LINES : lineColumns}>
            <tbody ref={bodyRef} {...role('rowgroup')}>
              {padTop > 0 && (
                <tr aria-hidden="true">
                  <td colSpan={colCount} style={{ height: padTop }} className={s.pad} />
                </tr>
              )}
              {renderItems.map(({ item, vi, gap }) => withGap(gap, itemKey(item), (() => {
                if (item.kind === 'group' && sheet) {
                  // A sheet's group is a heading over its rows: nothing to fold, nothing to count.
                  return (
                    <tr key={itemKey(item)} className={cx(s.groupRow, s.sheetGroup)} {...role('row')} {...vRow(vi)}>
                      <td colSpan={colCount} {...role('cell')}>
                        <span className={s.groupLabel} role="heading" aria-level={3}>{item.group.label}</span>
                      </td>
                    </tr>
                  );
                }
                if (item.kind === 'group' && plain) {
                  return (
                    <tr key={itemKey(item)} className={s.groupRow} {...role('row')} {...vRow(vi)}>
                      <td colSpan={colCount} {...role('cell')}>
                        <span className={s.groupPlain}>
                          <span className={s.groupLabel} role="heading" aria-level={item.group.level ?? 3}>{item.group.label}</span>{' '}
                          <span className={s.groupCount}>{item.group.countLabel ?? item.count}</span>
                        </span>
                      </td>
                    </tr>
                  );
                }
                if (item.kind === 'group') {
                  const open = !isCollapsed(item.group.id);
                  const machine = stacked ? undefined : item.group.computer;
                  const header = (
                    <button
                      type="button"
                      className={cx(s.groupBtn, stacked && s.groupBtnStacked)}
                      aria-expanded={open}
                      onClick={() => toggleGroup(item.group.id)}
                    >
                      <Icon name={open ? 'chevron-down' : 'chevron-right'} size="sm" />
                      {!stacked && item.group.picture ? <span className={s.groupPicture} aria-hidden="true">{item.group.picture}</span> : null}
                      {machine ? (
                        <>
                          <ComputerSquare name={machine.name ?? item.group.label} color={machine.color} />
                          <bdi className={s.groupLabel}>{machine.name ?? item.group.label}</bdi>
                          {machine.flag && <span className={s.groupFlag} aria-hidden="true">{machine.flag}</span>}
                        </>
                      ) : <span className={s.groupLabel}>{item.group.label}</span>}
                      <span className={s.groupCount} data-attention={rail && props.attentionGroup === item.group.id && item.count > 0 ? '' : undefined}>
                        {item.group.countLabel ?? item.count}
                      </span>
                    </button>
                  );
                  const [tip, ...tipMore] = item.group.tip ?? [];
                  return (
                    <tr
                      key={itemKey(item)}
                      data-group-row=""
                      className={cx(
                        s.groupRow,
                        stacked && s.groupRowStacked,
                        !stacked && item.group.extraEnd && s.groupRowEnd,
                        machine && s.groupComputer,
                        item.depth === 1 && s.groupRowChild,
                        item.depth === 1 && nestedSticky && parents?.get(item.group.id) === parentInForce && s.groupChildInForce,
                      )}
                      {...(parents ? (item.depth === 1 ? { 'data-group-depth': '1' } : { 'data-group-top': item.group.id }) : {})}
                      {...role('row')}
                      {...vRow(vi)}
                    >
                      <td colSpan={colCount} {...role('cell')}>
                        <span className={cx(s.groupInner, stacked && s.groupInnerStacked)}>
                          {item.group.tip ? (
                            <Tooltip content={tip ?? ''} lines={tipMore} isolate isDisabled={tip === undefined}>
                              <Focusable>{header}</Focusable>
                            </Tooltip>
                          ) : header}
                          {coarse && !stacked && item.group.touchLine?.length ? (
                            <span className={s.groupTouchLine} data-group-touch-line="">
                              {item.group.touchLine.map((name, i) => <Fragment key={i}>{i > 0 ? ' · ' : null}<bdi>{name}</bdi></Fragment>)}
                            </span>
                          ) : null}
                          {item.group.text ? (
                            <span className={s.groupText} data-group-text="">{item.group.text}</span>
                          ) : null}
                          {stacked && item.group.extra ? (
                            <span ref={asList && !asTiles ? fitGroup : undefined} className={s.groupExtra} data-group-extra="">{item.group.extra}</span>
                          ) : item.group.extraEnd && item.group.extra ? (
                            <span ref={asList && !asTiles ? fitGroup : undefined} className={s.groupExtraEnd} data-group-extra-end="">{item.group.extra}</span>
                          ) : item.group.extra ? (
                            <span ref={asList && !asTiles ? fitGroup : undefined} className={s.groupExtraInline} data-group-extra-inline="">{item.group.extra}</span>
                          ) : null}
                        </span>
                      </td>
                    </tr>
                  );
                }
                if (item.kind === 'note') {
                  // The group's own note: one cell across the row, its action in the tab order between the header and
                  // the group's rows (the rows' roving focus never lands on it).
                  return (
                    <tr key={itemKey(item)} className={s.groupNoteRow} {...role('row')} {...vRow(vi)}>
                      <td colSpan={colCount} {...role('cell')}>
                        <div className={s.groupNote} data-group-note="">
                          {item.group.note}
                        </div>
                      </td>
                    </tr>
                  );
                }
                if (item.kind === 'expanded') {
                  return (
                    <tr key={itemKey(item)} className={s.expandedRow} {...role('row')} {...vRow(vi)}>
                      <td colSpan={colCount} {...role('cell')}>
                        <div className={s.expandedBody}>{renderExpanded?.(item.row.original)}</div>
                      </td>
                    </tr>
                  );
                }
                const { row, index } = item;
                // A row under a group header is indented under its label (its first content cell, never a checkbox or a
                // tile): the group's child.
                const indent = item.inGroup === true && !sheet && !plain;
                // Under a child group (TableGroup.parent): two indents in.
                const deep = item.deep === true;
                const isActive = activeId !== undefined && row.id === activeId;
                const isSelected = selected.has(row.id);
                const expandable = renderExpanded && (!canExpand || canExpand(row.original));
                const chevron = expandable ? (
                  <button
                    type="button"
                    className={s.expander}
                    aria-expanded={expanded.has(row.id)}
                    aria-label={t(expanded.has(row.id) ? 'table.collapseRow' : 'table.expandRow')}
                    onClick={() => toggleExpanded(row.id)}
                  >
                    <Icon name={expanded.has(row.id) ? 'chevron-down' : 'chevron-right'} size="sm" />
                  </button>
                ) : chevronSlot ? (
                  <span className={s.expanderGap} />
                ) : null;
                const attrs = {
                  'data-index': index,
                  'data-row-id': row.id,
                  'data-mark': rowMark?.(row.original) || undefined,
                  // Enter/click opens the row (dataview-pages.spec.ts expects an effect only then).
                  'data-row-opens': opens(row) && !pick ? '' : undefined,
                  'aria-describedby': !pick && openDescOf(row) !== undefined ? `${openDescId}-${row.index}` : undefined,
                  'aria-rowindex': (view ? view.rowOffset : (slice?.start ?? 0)) + index + 2,
                  'aria-selected': selectable ? isSelected : isActive || undefined,
                  // Where rows can be ticked, aria-selected is the tick, so aria-current names the open row.
                  'aria-current': (selectable && isActive) || undefined,
                  tabIndex: index === focusIndex ? 0 : -1,
                  className: cx(s.tr, (opens(row) || listChecks || pick) && s.clickable, isActive && s.active, isSelected && s.selected),
                  ...dnd.rowProps(row.id, row.original),
                  ...vRow(vi),
                };
                const cached = textRows?.get(row);
                if (cached && cached.indent === indent && cached.deep === deep && sameListProps(cached.attrs, attrs)) return cached.node;
                const rowProps = {
                  ...attrs,
                  onClick: (e: MouseEvent<HTMLTableRowElement>) => rowEvents.current.onRowClick(e, row, index),
                  ...(pickOne && props.onPickConfirm
                    ? {
                        onDoubleClick: (e: MouseEvent<HTMLTableRowElement>) => {
                          if (locked || !inRow(e) || (e.target as HTMLElement).closest('button, a, [data-row-actions]')) return;
                          toggle(row.id);
                          props.onPickConfirm?.(row.original);
                        },
                      }
                    : {}),
                  onKeyDown: (e: KeyboardEvent<HTMLTableRowElement>) => rowEvents.current.onRowKey(e, row, index),
                  onFocus: () => setFocusIndex(index),
                };
                if (asIcons) {
                  const { lead, primary } = cardCells(row);
                  const hasMenu = splitOf(row.id, 'cards').menu.length > 0;
                  return (
                    // A tile, like a card, names its row and cell roles. A double click opens it; a right click opens
                    // the same row menu as its ⋯ button (and `.`).
                    <tr
                      key={itemKey(item)}
                      {...rowProps}
                      className={cx(rowProps.className, (selectable || opens(row)) && s.clickable)}
                      role="row"
                      onDoubleClick={(e: MouseEvent<HTMLTableRowElement>) => {
                        if (!inRow(e) || (e.target as HTMLElement).closest('button, a, input, label, [role="checkbox"], [data-row-actions]')) return;
                        if (!pick) openRow(row);
                        else if (pickOne && props.onPickConfirm && !locked) {
                          toggle(row.id);
                          props.onPickConfirm(row.original);
                        }
                      }}
                      onContextMenu={(e: MouseEvent<HTMLTableRowElement>) => {
                        if (!hasMenu) return;
                        e.preventDefault();
                        setFocusIndex(index);
                        e.currentTarget.querySelector<HTMLElement>('[data-row-menu] button')?.click();
                      }}
                    >
                      {/* eslint-disable-next-line jsx-a11y/no-interactive-element-to-noninteractive-role */}
                      <td className={s.tileCell} role="cell">
                        {listChecks && (
                          <span className={s.tileCheck}>
                            {pickControl(row.id, isSelected)}
                          </span>
                        )}
                        {lead && <span className={s.tileArt}>{renderCell(lead)}</span>}
                        <span className={s.tileName}>{renderCell(primary)}</span>
                        {hasActions && <div className={s.tileActions}>{rowActionCell(row, true)}</div>}
                      </td>
                    </tr>
                  );
                }
                if (asCards && cardRender) {
                  const menu = (actions ? drawsActions(row.id) : hasActions) ? rowActionCell(row, true) : null;
                  const check = listChecks ? pickControl(row.id, isSelected) : null;
                  return (
                    <tr key={itemKey(item)} {...rowProps} role="row">
                      {/* eslint-disable-next-line jsx-a11y/no-interactive-element-to-noninteractive-role */}
                      <td className={s.customCardCell} role="cell">
                        {/* A record card is outermost, as a native card row is (CardEdge row): the card scope a box
                            around the table gave ends here, and only that one (cardScope.ts). */}
                        <InCard.Provider value={false}>{cardRender(row.original, { check, menu })}</InCard.Provider>
                      </td>
                    </tr>
                  );
                }
                if (asCards) {
                  const { lead, primary, status, meta, foot } = cardCells(row);
                  // This row's own menu: an actions callback may give a row nothing (a read-only project), and then
                  // the card draws no menu slot, so no empty band.
                  const cardMenu = actions ? drawsActions(row.id) : hasActions;
                  // A header band (cardShape 'band') holds the row menu at the title's end, so the bottom band has none.
                  const headBand = cardShape === 'band';
                  const bottomMenu = cardMenu && !headBand;
                  return (
                    // A card is laid out as a block, which drops the implicit row and cell roles: it names them (the
                    // row stays the focusable, pressable row it is in table and list). It has the card corner.
                    <tr key={itemKey(item)} {...rowProps} role="row" data-card-cut={sheet ? undefined : ''}>
                      {/* eslint-disable-next-line jsx-a11y/no-interactive-element-to-noninteractive-role */}
                      <td className={cx(s.cardCell, headBand && s.cardCellBand)} role="cell">
                        {!sheet && <CardEdge row />}
                        <div className={cx(s.cardTop, headBand && s.cardHeadBand)}>
                          {listChecks && (
                            <span className={s.listCheck}>
                              {pickControl(row.id, isSelected)}
                            </span>
                          )}
                          {chevron}
                          {lead && <span className={s.listLead}>{renderCell(lead)}</span>}
                          <span className={s.cardTitle}>{renderCell(primary)}</span>
                          {status && <span className={s.listStatus}>{renderCell(status)}</span>}
                          {headBand && cardMenu && <div className={s.cardActions}>{rowActionCell(row, true)}</div>}
                        </div>
                        {meta.length > 0 && (
                          <div className={s.cardBody}>
                            {/* One field per line; an empty cell takes no line. */}
                            {spanned(row, meta).map(({ cell: c, over }) => (
                              <div key={c.id} className={s.cardItem} data-meta-wraps={c.column.columnDef.meta?.listWraps ? '' : undefined}>
                                {over.length > 1 ? <span className={s.listLabel}>{columnNames().format(over.map((x) => listLabelOf(x) ?? headerLabel(x.column.columnDef)))}</span> : listLabelNode(c)}
                                <span className={s.cardValue}>{renderCell(c)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        {/* One band at the card's bottom: the foot cells (a computer's Restart) at its start,
                            the row menu at its end, on the same line in every card of a row. */}
                        {(foot.length > 0 || bottomMenu) && (
                          <div className={s.cardBottom}>
                            {foot.length > 0 && (
                              <div className={s.cardFoot}>
                                {foot.map((c) => (
                                  <div key={c.id} className={s.cardFootItem}>
                                    {renderCell(c)}
                                  </div>
                                ))}
                              </div>
                            )}
                            {bottomMenu && <div className={s.cardActions}>{rowActionCell(row, true)}</div>}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                }
                if (asList) {
                  const { lead, primary, status, tail, meta } = listCells(row);
                  if (rail) {
                    // One signal opposite the name. A dedicated tail (for example a date) takes priority.
                    const signal = tail ?? status;
                    // A pane as wide as a tablet's page has room for it in the row's middle (column meta listMiddle).
                    const middle = signal !== undefined && signal === status && width >= 560 && signal.column.columnDef.meta?.listMiddle === true;
                    const fields = tail && status ? [status, ...meta] : meta;
                    const details = props.railLayout?.details?.(row.original);
                    return (
                      <tr key={itemKey(item)} {...rowProps}>
                        <td className={cx(s.listCell, indent && s.groupIndent, deep && s.groupIndent2)} data-group-indent={indent ? (deep ? '2' : '') : undefined}>
                          <div className={cx(s.listGrid, listChecks && s.railPick)} data-quiet-tags="">
                            {railLead && (
                              <span className={s.listLead} data-rail-lead="">
                                {listChecks ? pickControl(row.id, isSelected) : lead ? renderCell(lead) : railMark && <Icon name={railMark} size="sm" />}
                              </span>
                            )}
                            <div className={s.listLines}>
                              <div className={s.listLine1} data-rail-paired={primary?.column.columnDef.meta?.listWraps && signal?.column.columnDef.meta?.listWraps ? '' : undefined}>
                                {chevron}
                                <span className={s.listPrimary} data-list-name="" data-meta-wraps={primary?.column.columnDef.meta?.listWraps ? '' : undefined} onPointerEnter={clipEnter} onPointerLeave={clipLeave} onPointerCancel={clipLeave}>{renderCell(primary)}</span>
                                {signal && !middle && <span className={s.listTail} onPointerEnter={clipEnter} onPointerLeave={clipLeave} onPointerCancel={clipLeave}>{renderCell(signal)}</span>}
                              </div>
                              <div className={s.listLine2} data-line-acts={actsOnLine(row.id) ? '' : undefined}>
                                <span className={s.listMeta}>
                                  {fields.map((c) => (
                                    <span key={c.id} className={s.listItem} data-meta-wraps={c.column.columnDef.meta?.listWraps ? '' : undefined} data-list-fill={c.column.columnDef.meta?.listFill ? '' : undefined} onPointerEnter={clipEnter} onPointerLeave={clipLeave} onPointerCancel={clipLeave}>
                                      {listLabelNode(c, true)}
                                      <span className={s.listValue}>{renderCell(c)}</span>
                                    </span>
                                  ))}
                                </span>
                                {rowActionCell(row, true, 'word')}
                              </div>
                            </div>
                            {middle && <span className={cx(s.listAtMenu, s.listMiddle)} data-list-middle=""><span>{renderCell(signal)}</span></span>}
                            {rowActionCell(row, true, 'end')}
                            {details != null && <div className={s.railDetails}>{details}</div>}
                          </div>
                        </td>
                      </tr>
                    );
                  }
                  // Icons span both lines. A word button shares the metadata line.
                  const sideActions = !actsOnLine(row.id);
                  const place = status?.column.columnDef.meta;
                  const ownColumn = status !== undefined && width >= 560 && sideActions && (place?.listAtMenu === true || place?.listMiddle === true);
                  const controls = rowActionCell(row, true, undefined, ownColumn ? renderCell(status) : undefined, place?.listAtMenu !== true);
                  return (
                    <tr key={itemKey(item)} {...rowProps}>
                      <td className={cx(s.listCell, indent && s.groupIndent, deep && s.groupIndent2)} data-group-indent={indent ? (deep ? '2' : '') : undefined}>
                        <div className={cx(s.listGrid, s.listGridRows)} data-list-one-line={place?.listAtMenu ? '' : undefined}>
                          {listChecks && (
                            <span className={s.listCheck}>
                              {pickControl(row.id, isSelected)}
                            </span>
                          )}
                          {(chevron || lead) && (
                            <span className={s.listLeadCol} data-meta-wraps={lead?.column.columnDef.meta?.listWraps ? '' : undefined}>
                              {chevron}
                              {lead && <span className={s.listLead}>{renderCell(lead)}</span>}
                            </span>
                          )}
                          <div className={s.listLines}>
                            <div className={s.listLine1}>
                              <span className={s.listPrimary} data-list-name="" data-meta-wraps={primary?.column.columnDef.meta?.listWraps ? '' : undefined} onPointerEnter={clipEnter} onPointerLeave={clipLeave} onPointerCancel={clipLeave}>{renderCell(primary)}</span>
                              {tail && <span className={s.listTail}>{renderCell(tail)}</span>}
                            </div>
                            <div className={s.listLine2} data-line-acts={sideActions ? undefined : ''}>
                              <span className={s.listMeta}>
                                {/* Whole fields by priority, wrapping whole onto more lines: every field stays in
                                    sight, nothing scrolls. A field wider than the whole line is cut
                                    and, under a hovering pointer, gets its words as a tooltip (clipTitle). */}
                                {/* An empty cell (a cell that renders nothing) takes no place and no separator. */}
                                {/* An opted-in label sits beside the value, so an empty value still hides the field. */}
                                {meta.map((c) => (
                                  <span key={c.id} className={s.listItem} data-meta-wraps={c.column.columnDef.meta?.listWraps ? '' : undefined} data-list-fill={c.column.columnDef.meta?.listFill ? '' : undefined} onPointerEnter={clipEnter} onPointerLeave={clipLeave} onPointerCancel={clipLeave}>
                                    {listLabelNode(c)}
                                    <span className={s.listValue}>{renderCell(c)}</span>
                                  </span>
                                ))}
                              </span>
                              {!sideActions && controls}
                            </div>
                          </div>
                          {status && !ownColumn && <span className={s.listStatus}>{renderCell(status)}</span>}
                          {sideActions && controls}
                        </div>
                      </td>
                    </tr>
                  );
                }
                const node = (
                  <tr key={itemKey(item)} {...rowProps}>
                    {showChecks && (
                      <td className={s.tdCheck}>
                        {pickControl(row.id, isSelected)}
                      </td>
                    )}
                    {spanned(row, row.getVisibleCells().filter((cell) => !dropped.has(cell.column.id)))
                      .map(({ cell, over }, ci) => {
                        const meta = cell.column.columnDef.meta;
                        return (
                          <td
                            key={cell.id}
                            colSpan={over.length > 1 ? over.length : undefined}
                            className={cx(s.td, meta?.align === 'end' && s.end, meta?.align === 'center' && s.center, meta?.mono && s.mono, ci === 0 && indent && s.groupIndent, ci === 0 && deep && s.groupIndent2)}
                            data-group-indent={ci === 0 && indent ? (deep ? '2' : '') : undefined}
                            data-cell-wraps={meta?.wraps ? '' : undefined}
                            onPointerEnter={clipEnter}
                            onPointerLeave={clipLeave}
                            onPointerCancel={clipLeave}
                          >
                            {ci === 0 && chevron ? (
                              <span className={s.firstCell}>
                                {chevron}
                                <span className={s.cellText}>{renderCell(cell)}</span>
                              </span>
                            ) : (
                              renderCell(cell)
                            )}
                          </td>
                        );
                      })}
                    {hasActions && <td className={s.tdActions}>{rowActionCell(row, false)}</td>}
                  </tr>
                );
                textRows?.set(row, { attrs, indent, deep, node });
                return node;
              })()))}
              {padBottom > 0 && (
                <tr aria-hidden="true">
                  <td colSpan={colCount} style={{ height: padBottom }} className={s.pad} />
                </tr>
              )}
            </tbody>
            </LineColumnsContext.Provider>
            </CellPlaceContext.Provider>
          )}
        </table>
        {/* The rendered rows' open descriptions (openDescOf), read by aria-describedby; never shown. */}
        {!coarse && !pick && actions && (
          <div hidden>
            {renderItems.map(({ item }) => {
              if (item.kind !== 'row') return null;
              const d = openDescOf(item.row);
              return d === undefined ? null : <span key={itemKey(item)} id={`${openDescId}-${item.row.index}`}>{d}</span>;
            })}
          </div>
        )}
        {/* Inside the table's own frame: a page-size empty state there draws no card of its own. */}
        {state && <CardScope>{state}</CardScope>}
      </div>
      {showFooter && (
        <div className={s.footer}>
          {footerNote && <span className={s.count}>{footerNote}</span>}
          {canLoadMore && onLoadMore && (
            <Button size="sm" busy={loadingMore ?? (view?.isRefreshing && view.isLoading)} onPress={onLoadMore}>
              {view && !serverMore ? tt('more') : t('table.loadMore')}
            </Button>
          )}
          {pager && (
            <nav className={s.pager} aria-label={tt('pager.label')}>
              <span className={s.count}>
                {pagerNamed && countLabel
                  ? tt('pager.rangeNamed', { start: pagerNumber().format(pager.start + 1), end: pagerNumber().format(pager.end), count: countLabel(pagerTotal) })
                  : tt('pager.range', { start: pagerNumber().format(pager.start + 1), end: pagerNumber().format(pager.end), total: pagerNumber().format(pagerTotal) })}
              </span>
              <IconButton
                icon="chevron-left"
                label={tt('pager.prev')}
                size="sm"
                isDisabled={pager.page <= 1}
                onPress={() => goPage(pager.page - 1)}
              />
              <IconButton icon="chevron-right" label={tt('pager.next')} size="sm" isDisabled={pager.page >= pager.pages} onPress={() => goPage(pager.page + 1)} />
            </nav>
          )}
        </div>
      )}
    </div>
  );
}
