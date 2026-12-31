// Small display components: StatusPill, Tag, RowNote, Monogram, Facts (key/value), StatStrip, StatTile, ContextLine.
import { type CSSProperties, type ReactNode, isValidElement, useContext, useEffect, useState } from 'react';
import { Button as AriaButton } from 'react-aria-components';
import { IconButton, cx } from '../controls/Button';
import { useDisabledPressRef } from '../controls/disabledPress';
import { ExtLink, Link, TextButton, autolink } from '../controls/Link';
import { SR_ONLY } from '../controls/SrOnly';
import { CountryFlag } from '../controls/CountryFlag';
import { Icon, type IconName } from '../icons';
import { useStrings } from '../strings';
import { CardEdge, useCardCut } from '../layouts/CardEdge';
import { CutFrame } from '../layouts/CutFrame';
import { InClampedSubtitle } from '../layouts/subtitleScope';
import { InfoTip, plainText } from '../overlays/InfoTip';
import { CopyButton, IdChip } from './Ids';
import idStrings from './Ids.strings.en.json';
import { OwnDirection } from './OwnDirection';
import { latinDir } from './latinDir';
import { Meter } from '../widgets/Widgets';
import { factControls, factsPlan, type Fact } from './Display.pure';
import { SignText, type RowSign } from './SignText';
import { softBreaks } from './softBreaks';
import s from './Display.module.css';

export type Tone = 'neutral' | 'ok' | 'warn' | 'danger' | 'info' | 'accent';

export interface StatusPillProps {
  /** Semantic treatment of the content. */
  tone?: Tone;
  /** Show a state dot. The default omits it beside an icon or in quiet text. */
  dot?: boolean;
  /** With `dot`: the dot sends out a slow, soft pulse, for a state that is being watched right now and will change by
   * itself ("On the list"). Look only: the word says the state. Still under reduced motion and in performance mode. */
  live?: boolean;
  /** Kit icon to show with the label. */
  icon?: IconName;
  /** A short Hub-written status word. Use a Tag or plain text for user data. */
  children: ReactNode;
  /** Extra class for the component root. */
  className?: string;
  /** The words may break onto a second line inside their box (a long word in a narrow card: German, Portuguese) instead of
   * running past it. Left out, the pill is one 20 px line as always. */
  wrap?: boolean;
  /** Fill the status column, allowing a translated status to wrap. */
  fullWidth?: boolean;
  /** The localized labels that can occur in this column. Reserve the widest word, even for virtual rows. */
  columnLabels?: readonly string[];
  /** Muted inline text for a status beside a timestamp or busy mark. */
  quiet?: boolean;
  /** What the state means when its word is not the whole meaning ("Couldn't check"): the word becomes an InfoTip term
   * (a press or a resting mouse shows the sentence; while it shows, it describes the word), as Tag's `tip`. The dot or
   * icon stays outside the term. */
  tip?: string;
  /** No default dot: the word alone in the tone's ink, on a quiet row line where a mark would be noise (a "Current"
   * marker beside a name). `dot` or `icon` still draws its mark. */
  plain?: boolean;
}

/** Plain words in their own span, which centres their capitals on the dot, icon or plate beside them (bare text in a flex
 *  row takes no text-box). Content a caller built is its own element already. `data-hx-word` names it to a list that hides
 *  the second part of a pair (DataTable.module.css). */
const isPlain = (words: ReactNode): boolean => typeof words === 'string' || typeof words === 'number';
const worded = (words: ReactNode): ReactNode => (isPlain(words) ? <span className={s.word} data-hx-word="">{words}</span> : words);

/** The state of a thing in one short Hub-written word (Running, Failed), with a tone and an optional dot or icon.
 * Use Tag instead when the words are a label that does not change on its own, or text a person typed. */
export function StatusPill({ tone = 'neutral', dot, live, icon, children, className, tip, wrap, fullWidth, columnLabels, quiet, plain }: StatusPillProps) {
  const word = tip ? <InfoTip text={tip} subject={plainText(children)}>{children}</InfoTip> : quiet ? children : worded(children);
  return (
    <span data-row-note={quiet ? '' : undefined} data-unsigned={plain && !dot && !icon ? '' : undefined} className={cx(quiet ? s.rowNote : s.pill, s[tone], (wrap || fullWidth || columnLabels) && s.pillWrap, fullWidth && s.pillFull, className)}>
      {(dot ?? (!icon && !quiet && !plain)) && <span className={cx(s.dot, live && s.dotLive)} aria-hidden="true" />}
      {icon && <Icon name={icon} size="sm" />}
      {columnLabels?.length ? (
        <span className={s.pillWords}>
          {isPlain(children) && !tip && !quiet ? word : <span>{word}</span>}
          {columnLabels.map((label, index) => (
            <span key={index} aria-hidden="true" data-width-label={label} />
          ))}
        </span>
      ) : word}
    </span>
  );
}

export interface StatusToggleProps extends Omit<StatusPillProps, 'className' | 'tip' | 'live' | 'wrap' | 'fullWidth' | 'columnLabels'> {
  /** Presses the switch: the caller changes the state (after a confirm, if one direction needs it). Left out on a
   * Popover's trigger: the popover gives the press. */
  onPress?: () => void;
  /** On, off, or `'mixed'` when the state cannot be told (aria-pressed). Left out, the pill is no switch but the press
   * that opens what its state means: the `trigger` of a kit Popover (the Computers card's access), a plain button. */
  isPressed?: boolean | 'mixed';
  /** Refuses presses and shows the disabled look. */
  isDisabled?: boolean;
  /** The button's name where the pill's words say too little alone ("Access of atlas: No access rules"); it holds
   * those words (label in name). Without it the pill's words name the button. */
  'aria-label'?: string;
  /** Extra class for the component root. */
  className?: string;
}

/** A state that is also its own switch, drawn as its StatusPill (a setting shown as its state where a Switch does not
 * fit: a confirm before one direction, or a third "cannot tell" state). One toggle button named by the pill's words;
 * the kit owns its focus ring, disabled look and coarse-pointer floor. Without `isPressed` it is the same pill as a
 * plain button, for a state with more to read behind it (a Popover's trigger): never a secondary Button with a chevron. */
export function StatusToggle({ onPress, isPressed, isDisabled, className, 'aria-label': ariaLabel, ...pill }: StatusToggleProps) {
  // Disabled while its change is sent, and enabled in place when that settles.
  const pressRef = useDisabledPressRef<HTMLButtonElement>();
  return (
    <AriaButton ref={pressRef} className={cx(s.pillPress, className)} aria-pressed={isPressed} aria-label={ariaLabel} isDisabled={isDisabled} onPress={onPress} data-status-pill-press="">
      <StatusPill {...pill} />
    </AriaButton>
  );
}

export type TagTone = 'neutral' | 'ok' | 'warn' | 'accent' | 'mark';

export type TagProps = {
  sign?: RowSign;
  /** `accent` only for the one thing to look at ("Recommended"); `warn` for a gap ("Needs a key"). */
  tone?: TagTone;
  /** Extra class for the component root. */
  className?: string;
  /** What the tag means when its words are not the whole meaning ("system", "Critical"): the tag becomes an InfoTip
   * term (its words are the trigger). With `onRemove` the term wraps the label; the remove button stays outside it. */
  tip?: string;
  /** The words may wrap: the box grows to their lines and never past its container (a long translation in a narrow card).
   *  Every other tag stays one line. */
  wrap?: boolean;
} & (
  | { children: ReactNode; onRemove?: never }
  | {
      /** The label as text: the remove button is named "Remove <label>". */
      children: string;
      /** Shows a remove button (a kit IconButton) after the label. */
      onRemove: () => void;
    }
);

/** Words only a screen reader gets: in the accessibility tree, no space on the screen (a mark's outcome, a state a dot
 *  shows). */
export function SrOnly({ children }: { children: ReactNode }) {
  return <span className={SR_ONLY}>{children}</span>;
}

/** A label on a row ("Included", "Your key", "Current"): quiet metadata, framed only when removable. A state
 * that changes on its own (running, failed) is a StatusPill instead. With `onRemove` it is a value
 * the person picked (a label on a key, a region in a filter) and carries its own remove button. */
export function Tag({ tone = 'neutral', children, className, onRemove, tip, wrap, sign }: TagProps) {
  const words = sign ? <SignText sign={sign}>{children}</SignText> : children;
  const label = tip ? (
    <InfoTip text={tip} subject={plainText(children)}>
      {words}
    </InfoTip>
  ) : worded(words);
  // data-hx-tag: a text surface that holds Tags inline (an EmptyState body) spaces its lines for them.
  if (!onRemove) return <span className={cx(s.tag, s[`tag_${tone}`], wrap && s.tagWrap, className)} data-hx-tag="">{label}</span>;
  return (
    <span className={cx(s.tag, s[`tag_${tone}`], s.tagRemovable, wrap && s.tagWrap, className)} data-hx-tag="">
      {label}
      <TagRemove label={children as string} onRemove={onRemove} />
    </span>
  );
}

function TagRemove({ label, onRemove }: { label: string; onRemove: () => void }) {
  const t = useStrings(idStrings);
  return <IconButton icon="x" size="sm" label={t('tag.remove', { label })} onPress={onRemove} className={s.tagRemove} />;
}

export interface RowNoteProps {
  sign?: RowSign;
  /** One Hub-written sentence about the row ("Couldn't confirm it stopped"). */
  children: ReactNode;
  /** Placement in the cell only (a page lines it up with its controls); the look is the kit's. */
  className?: string;
  /** One line, cut with an ellipsis instead of wrapping (a short label under a row's main line, such as an SSH key's
   *  comment). In a DataTable the cut cell's tooltip shows it whole; without hover (a touch phone), or while focus is in its row
   *  (keyboard), it wraps whole. Keep
   *  the whole text in children: CSS does the cutting. Somebody's own words or a path stand in one `<bdi>`, which is then the
   *  whole note: it reads in its own direction and is cut at its own end, at the cell's start edge in either direction. */
  cut?: boolean;
  /** With `cut`: where it would wrap whole without hover (a touch phone), it has two lines. Only for words that the thing's own page
   *  shows whole (what a role or a skill is for), never for a reason or a failure. */
  brief?: boolean;
}

/** A muted sentence in a table row's cell (the row's item meta): it wraps inside the cell, so a narrow column or
 * larger text never pushes it past the cell's edge (with `cut`, one line ending in an ellipsis). A state that changes
 * on its own is a StatusPill (one short word, never wraps); a label is a Tag. */
export function RowNote({ children, className, cut, brief, sign }: RowNoteProps) {
  // `dir="auto"` goes by the element's own text and passes over a <bdi> inside it: somebody's words stand in the box itself.
  const own = cut && isValidElement<{ children?: ReactNode }>(children) && children.type === 'bdi' ? children.props.children : undefined;
  return (
    <span data-row-note="" className={cx(s.rowNote, cut && s.rowNoteCut, cut && brief && s.rowNoteBrief, className)} dir={own === undefined ? undefined : 'auto'}>
      {sign ? <SignText sign={sign}>{own ?? children}</SignText> : own ?? children}
    </span>
  );
}

export interface MonogramProps {
  /** The name it stands for; only its first letter is drawn. */
  name: string;
  /** sm 16 px and md 24 px sit in a row; lg 36 px marks a card (PickCard), xl 56 px heads a page or panel. */
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Optional decorative tint behind a large or extra-large initial. Compact initials stay unframed. */
  tint?: RealmColor;
  /** A stable key (an id, an address, an entry's name) the kit turns into a tint: one hash and one palette for the Hub
   * (teal, green, purple, orange, pink; never the accent's yellow or the link blue), so every mark of one object has the
   * same colour on every page. `tint` wins when both are given. Decoration only, as `tint`. */
  tintKey?: string;
  /** Extra class for the component root. */
  className?: string;
}

/** The tints a keyed mark draws from: realm colours, never yellow (the accent) or blue (links, focus, selection). */
const MARK_TINTS: readonly RealmColor[] = ['teal', 'green', 'purple', 'orange', 'pink'];

/** The tint of a key: a 31-multiplier string hash over its UTF-16 units, modulo the palette. */
function markTint(key: string): RealmColor {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return MARK_TINTS[h % MARK_TINTS.length]!;
}

const MONOGRAM_SIZE = { sm: undefined, md: s.monogram_md, lg: s.monogram_lg, xl: s.monogram_xl } as const;

/** A decorative initial beside the provider or app name. */
export function Monogram({ name, size = 'sm', tint: given, tintKey, className }: MonogramProps) {
  const letter = Array.from(name.trim())[0]?.toUpperCase() ?? '';
  const tint = given ?? (tintKey !== undefined ? markTint(tintKey) : undefined);
  return (
    <span data-monogram={size} data-monogram-large={size === 'lg' || size === 'xl' ? '' : undefined} className={cx(s.monogram, MONOGRAM_SIZE[size], tint && s.monogramTint, tint && `rc-${tint}`, className)} aria-hidden="true">
      {letter}
    </span>
  );
}

export type { Fact } from './Display.pure';
export { factControls };

// What a one-column Facts list draws (and a list on a phone that holds a long fact): 'rows', the compact ruled rows
// with the label beside its value, or 'stack', full-width cells with the label over the value.
const ONE_COLUMN = 'rows' as 'rows' | 'stack';

// One warning per fact label and control for the page's life: Facts re-render with fresh item arrays.
const factWarned = new Set<string>();

export interface FactsProps {
  /** Entries in display order. */
  items: readonly Fact[];
  /** Spec layout only. Lead with up to four short quantities, then responsive pairs in source order. */
  featured?: number;
  /**
   * `1`: one fact to a row, as compact ruled rows (the label beside its value, one label width for the list).
   * Otherwise (default 2) the grid fits its cells itself: up to four facts share a row, more take three or four to a
   * row, and a short last row widens to fill. Below the phone breakpoint, 600 px of its own width (rails, phones), a
   * list of short facts keeps two cells to a row and any other list becomes the one-column rows. For `spec`: its
   * columns, filled top-down, one below the phone breakpoint.
   */
  columns?: 1 | 2 | 3;
  /** Accessible name when the grid has no visible heading. */
  label?: string;
  /**
   * `grid` (default): ruled cells that share their borders, each the label in small text over its value; a fact
   * with a `meter` draws it under the value. `spec`: a spec sheet, the label at the start
   * and the value at the end of one row (a fact's `meter` is drawn after its value), a hairline under each row, a label that stays on one line until it would
   * take more than half the row; `columns` as for grid (one column below the phone breakpoint, 600 px of its own width).
   * `plain`: the spec rows without their rules: the label muted in a fixed column at the start, the value after it,
   * read as one more row of the list above it (Referrals' Withdrawal under the credit ledger).
   * `line`: the facts as one wrapping line, each label in small text just before its value, no rules and no
   * columns (`columns` is ignored): a docked summary's quiet facts under its sentence (Get a computer's "You get").
   */
  layout?: 'grid' | 'spec' | 'plain' | 'line';
  /** Extra class for the component root. */
  className?: string;
}

/** A code value (`mono`: a timer, a path, a header) keeps its own direction: a right-to-left page would draw the timer
 *  "0 2 * * *" as "* * * 2 0". */
const codeOrder = (f: Fact, value: ReactNode): ReactNode =>
  f.mono ? <OwnDirection text={typeof f.value === 'string' ? f.value : ''}>{value}</OwnDirection> : value;

/** A value shown short (Fact `short`), and whole while it is pressed open. */
function ShortValue({ value, short }: { value: string; short: string }) {
  const [whole, setWhole] = useState(false);
  return (
    <TextButton literal className={s.factShort} aria-label={value} aria-expanded={whole} onPress={() => setWhole((was) => !was)}>
      {softBreaks(whole ? value : short, 'ltr')}
    </TextButton>
  );
}

function FactValue({ f }: { f: Fact }) {
  const t = useStrings(idStrings);
  if (f.id !== undefined) return <IdChip id={f.id} />;
  const shown = f.href ? (
    <Link href={f.href} variant="nav" className={s.factLink}>
      {f.value}
      <Icon name="chevron-right" size="sm" className={s.factChevron} />
    </Link>
  ) : f.url !== undefined ? (
    <ExtLink url={f.url} look="nav" {...(f.secretUrl !== undefined ? { secret: f.secretUrl } : {})} />
  ) : typeof f.value === 'string' && f.short !== undefined && f.short !== f.value ? (
    <ShortValue value={f.value} short={f.short} />
  ) : typeof f.value === 'string' ? (
    // A long host name, email or path breaks only after '.', '-', '/' or '@' (softBreaks); a value with a link in it
    // keeps the link's own text.
    codeOrder(f, ((a) => (typeof a === 'string' ? softBreaks(a) : a))(autolink(f.value, { look: 'nav' })))
  ) : (
    codeOrder(f, f.value)
  );
  if (f.copy === undefined) return <>{shown}</>;
  return (
    <span className={s.factCopyRow}>
      <span className={s.factCopyText}>{shown}</span>
      <CopyButton text={f.copy} label={t('copy.value', { label: f.label })} className={s.factCopy} />
    </span>
  );
}

/** A label drawn in the caps style keeps a term whose case is part of it ("vCPU", never "VCPU") as written. */
const AS_WRITTEN = /(vCPU)/;
function asWritten(label: string): ReactNode {
  const parts = label.split(AS_WRITTEN);
  return parts.length === 1 ? label : parts.map((x, i) => (i % 2 === 1 ? <span key={i} className={s.asWritten}>{x}</span> : x));
}

/** Label and value pairs about one thing (a host, a version, an id), as a description list drawn as a grid of ruled cells; a value may be
 * a link, a masked id or copyable text, never a control. Use Ledger instead when the rows are amounts that end in a
 * total, StatStrip when they are a few headline numbers above a table. */
export function Facts({ items, featured, columns = 2, label, layout = 'grid', className }: FactsProps) {
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    for (const { label: l, control } of factControls(items)) {
      const key = `${l}\u0000${control}`;
      if (factWarned.has(key)) continue;
      factWarned.add(key);
      // eslint-disable-next-line no-console -- dev-only diagnostic: a warning, never a throw
      console.warn(`hub Facts: "${l}" holds a ${control}; a fact with an action is a SettingRow`);
    }
  }, [items]);
  const grid = items.filter((f) => !f.wide);
  const wide = items.filter((f) => f.wide);
  if (layout === 'grid') {
    const plan = factsPlan(grid, columns);
    const firstOfLast = grid.length - plan.last;
    const cell = (f: Fact, i: number, span: number) => (
      <div key={`${i}-${f.label}`} className={cx(s.cell, f.wide && s.cellWide)} style={{ '--cell-span': span } as CSSProperties}>
        <dt className={s.cellLabel}>{asWritten(f.label)}</dt>
        <dd className={cx(s.cellValue, f.mono && s.cellMono)}>
          <span className={s.cellText}>
            <FactValue f={f} />
          </span>
          {f.meter && <Meter size="fill" value={f.meter.value} label={f.meter.label} className={s.cellMeter} />}
        </dd>
      </div>
    );
    const rowsWhen = ONE_COLUMN === 'stack' ? undefined : columns === 1 ? 'always' : plan.phoneOne || wide.length > 0 ? 'narrow' : undefined;
    return (
      <div className={cx(s.factsWrap, className)}>
        <dl className={s.cells} data-across={plan.across} data-phone={plan.phoneOne || wide.length > 0 ? 'one' : 'two'} data-rows={rowsWhen} aria-label={label}>
          {grid.map((f, i) => cell(f, i, 12 / (i >= firstOfLast ? plan.last : plan.across)))}
          {wide.map((f, i) => cell(f, grid.length + i, 12))}
        </dl>
      </div>
    );
  }
  const rows = Math.max(1, Math.ceil(grid.length / columns));
  const row = (f: Fact, i: number) => (
    <div key={`${i}-${f.label}`} className={cx(s.fact, f.wide && s.factWide)}>
      <dt className={cx(s.factLabel, f.name && s.factName)}>{f.label}</dt>
      <dd className={cx(s.factValue, f.mono && s.mono)}>
        {f.meter ? (
          <span className={s.factPair}>
            <FactValue f={f} />
            <Meter value={f.meter.value} label={f.meter.label} />
          </span>
        ) : (
          <FactValue f={f} />
        )}
      </dd>
    </div>
  );
  if (layout === 'spec' && featured !== undefined) {
    const count = Math.min(4, Math.max(0, featured), items.length);
    return (
      <div className={cx(s.factsWrap, className)}>
        <dl className={s.specPairs} aria-label={label}>
          {items.map((f, i) => i < count ? (
            <div key={i} className={s.quantity} style={{ '--quantity-span': 12 / count } as CSSProperties}>
              <dt>{f.label}</dt>
              <dd><FactValue f={f} /></dd>
            </div>
          ) : row(f, i))}
        </dl>
      </div>
    );
  }
  return (
    <div className={cx(s.factsWrap, layout === 'spec' ? s.spec : layout === 'line' ? s.line : s.plain, className)} data-spec-sheet={layout === 'spec' ? '' : undefined}>
      <dl className={cx(s.facts, s[`cols${columns}`])} style={{ '--fact-rows': rows } as CSSProperties} aria-label={label}>
        {grid.map(row)}
      </dl>
      {wide.length > 0 && <dl className={cx(s.facts, s.cols1, grid.length > 0 && s.factsAfter)}>{wide.map((f, i) => row(f, grid.length + i))}</dl>}
    </div>
  );
}

export interface StatTileProps {
  /** Label that identifies this control. */
  label: string;
  /** Formatted figure to display. */
  value: ReactNode;
  /** A short change or context line under the value. */
  hint?: ReactNode;
  /** Semantic treatment of the content. */
  tone?: Tone;
  /** Kit icon to show with the label. */
  icon?: IconName;
  /** What the number counts or means, behind an icon-form InfoTip after the label (the number stays plain). */
  tip?: string;
  /** Extra class for the component root. */
  className?: string;
}

/** A figure with its unit ("38 ms", "8 GB") on a right-to-left page, which would draw it as "ms 38". */
const figure = (value: ReactNode): ReactNode => (latinDir(value) ? <bdi dir="ltr">{value}</bdi> : value);

/** One headline number in its own card: a caps label, the value (toned when it is a status), an optional hint.
 * Use StatStrip instead when several stats sit side by side above a table: one strip, never a row of cards. */
export function StatTile({ label, value, hint, tone = 'neutral', icon, tip, className }: StatTileProps) {
  const cut = useCardCut();
  return (
    <div {...cut} className={cx(s.stat, className)}>
      <CardEdge />
      <div className={s.statHead}>
        {icon && <Icon name={icon} size="sm" />}
        <span className={s.statLabel}>{label}</span>
        {tip && <InfoTip text={tip} subject={label} />}
      </div>
      <div className={cx(s.statValue, s[`v_${tone}`])}>{figure(value)}</div>
      {hint && <div className={s.statHint}>{hint}</div>}
    </div>
  );
}

export interface Stat {
  /** Caps label ("Computers"). */
  label: string;
  /** The number, in ink. Never status-coloured: a status gets the dot instead. */
  value: ReactNode;
  /** A short muted caption after the number ("7 running · 4 stopped", "of 16"). */
  detail?: ReactNode;
  /** Only when the stat IS a status ("Open alerts"): a dot in this tone before the label. */
  status?: Tone;
  /** Spoken text for the dot ("needs you"); without it the dot is decoration. */
  statusLabel?: string;
  /** A small decorative icon before the label (a strip of selling points: "Computers", "Hardware"). Never carries
   *  meaning of its own (hidden from assistive tech; the terminal draws decorative icons as nothing), and not drawn
   *  beside a status dot. */
  icon?: IconName;
}

export interface StatStripProps {
  /** Entries in display order. */
  items: readonly Stat[];
  /** A link or action for the entire summary, outside its definition list. */
  action?: ReactNode;
  /** Accessible name for the strip ("Summary"). */
  label?: string;
  /** Below 600 px wide: `pairs` (default) wraps the cells two to a row; `rows` gives each stat a row, label and caption
   *  at the start and the number at the end (an odd count never leaves one cell alone on a row). */
  narrow?: 'pairs' | 'rows';
  /** `balance`: one amount that is yours (a referral credit) on a grey ticket plate, its label after an accent pip and
   *  the amount large in ink, label, amount and caption one under the other at every width (`narrow` is not read).
   *  `quiet-ledger`: counts that inform rather than lead: caps labels, quieter muted numbers, roomier cells.
   *  `points`: short selling points, not numbers: each label (2 to 4 words, with its `icon`) in ink, its value one short
   *  line in the small muted type, compact cells (the Bare metal view's strip over the listings). */
  appearance?: 'balance' | 'quiet-ledger' | 'points';
  /** Extra class for the component root. */
  className?: string;
}

/**
 * A strip of up to five stats above a table: caps label over an ink number (`--t-readout`) over a muted caption
 * (`--t-small`), dashed dividers, never cards. Below 600 px wide the cells wrap two to a row, or one stat per row
 * with `narrow="rows"`. Use StatTile instead when one number stands alone as a card, Facts for label/value pairs
 * that are not headline numbers.
 */
export function StatStrip({ items, label, narrow = 'pairs', appearance, className, action }: StatStripProps) {
  const balance = appearance === 'balance';
  const dl = (
    <dl className={cx(s.ss, balance && s.balance, appearance === 'quiet-ledger' && s.quietLedger, appearance === 'points' && s.points)} style={{ '--stats': Math.min(items.length, 5) } as CSSProperties} aria-label={label} data-narrow={balance ? undefined : narrow}>
      {items.slice(0, 5).map((x) => (
        <div key={x.label} className={s.ssItem}>
          <dt className={s.ssLabel}>
            {balance && !x.status && !x.icon && <span aria-hidden="true" className={s.balancePip} />}
            {x.status && (
              <span className={cx(s.ssDot, s[`ssDot_${x.status}`])} role={x.statusLabel ? 'img' : undefined} aria-label={x.statusLabel} aria-hidden={x.statusLabel ? undefined : true} />
            )}
            {!x.status && x.icon && <Icon name={x.icon} size="sm" className={s.ssIcon} />}
            {x.label}
          </dt>
          <dd className={s.ssValue}>
            <span className={s.ssNumber}>{figure(x.value)}</span>
            {x.detail !== undefined && <span className={s.ssDetail}>{x.detail}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
  return (
    <div className={cx(s.ssWrap, className)}>
      {balance ? (
        <CutFrame cut={18} ticket={{ kind: 'plate' }}>
          {dl}
        </CutFrame>
      ) : (
        dl
      )}
      {action != null && <div className={s.stripAction}>{action}</div>}
    </div>
  );
}

export type RealmColor = 'blue' | 'green' | 'orange' | 'pink' | 'purple' | 'red' | 'teal' | 'yellow';

export interface ContextLineProps {
  /** The realm: its colour square and name. */
  realm?: { name: string; color?: RealmColor; href?: string };
  /** The computer: a state dot in `tone`, its name, and `state` as the dot's spoken text. */
  computer?: { name: string; tone?: Tone; state?: string; href?: string };
  /** The server: a flag (a country code, its emoji or a kit flag element) and its name. `place`: what the flag says of
   *  where it stands (kit placeLine); without it the flag says the country, where the name does not. */
  server?: { name: string; flag?: ReactNode; place?: string; href?: string };
  /** Extra class for the component root. */
  className?: string;
}

/**
 * Where you are, on one line: realm square + name · state dot + computer ·
 * flag + server. Each part is a link when it has an href. Ink text; the realm truncates first,
 * then the server, the computer last.
 */
export function ContextLine({ realm, computer, server, className }: ContextLineProps) {
  // Read while rendering, not from the DOM afterwards: a ContextLine any descendant of the subtitle adds, at any render,
  // is caught, and nothing else in the subtitle can be mistaken for one.
  const clamped = useContext(InClampedSubtitle);
  if (import.meta.env.DEV && clamped) throw new Error('hub PageHeader: a ContextLine is in `subtitle`, whose clamp clips its tap targets; pass it as `context`');
  const parts: Array<{ key: string; node: ReactNode; href?: string }> = [];
  if (realm) {
    parts.push({
      key: 'realm',
      href: realm.href,
      node: (
        <>
          <span className={s.realmSquare} style={realm.color ? { background: `var(--hx-r-${realm.color})` } : undefined} aria-hidden="true" />
          <span className={s.ctxText}>{realm.name}</span>
        </>
      ),
    });
  }
  if (computer) {
    parts.push({
      key: 'computer',
      href: computer.href,
      node: (
        <>
          <span className={cx(s.ctxDot, s[`cd_${computer.tone ?? 'neutral'}`])} aria-hidden="true" />
          <span className={s.ctxText}>{computer.name}</span>
          {computer.state && <span className={SR_ONLY}>{computer.state}</span>}
        </>
      ),
    });
  }
  if (server) {
    parts.push({
      key: 'server',
      href: server.href,
      node: (
        <>
          {/* The kit's flag beside its text (CountryFlag: --gap-dot; the flag says the place the name does not); a flag
              element a caller passes sits --gap-dot from the name through the link's own gap. */}
          {server.flag === undefined || typeof server.flag === 'string' ? (
            <CountryFlag code={server.flag} place={server.place}>
              <bdi className={s.ctxText}>{server.name}</bdi>
            </CountryFlag>
          ) : (
            <>
              {server.flag}
              <bdi className={s.ctxText}>{server.name}</bdi>
            </>
          )}
        </>
      ),
    });
  }
  return (
    <p className={cx(s.context, className)}>
      {parts.map((p, i) => (
        <span key={p.key} className={cx(s.ctxPart, s[`cp_${p.key}`])}>
          {i > 0 && (
            <span className={s.ctxSep} aria-hidden="true">
              ·
            </span>
          )}
          {p.href ? (
            <Link href={p.href} variant="nav" className={s.ctxLink}>
              {p.node}
            </Link>
          ) : (
            <span className={s.ctxLink}>{p.node}</span>
          )}
        </span>
      ))}
    </p>
  );
}

export interface ThreadItemProps {
  /** The row name. The caller determines whose message and what date to announce. */
  label: string;
  /** Name of the person who wrote the message. */
  author: string;
  /** Formatted time shown to the reader. */
  time: string;
  /** Machine-readable timestamp. */
  dateTime?: string;
  /** Shown above the first message on this date. */
  day?: string;
  /** Whether the signed-in person wrote this message. */
  mine?: boolean;
  /** Content supplied by the caller. */
  children: ReactNode;
}

/** A single message inside the page's ordered list. Delivery and paging belong to the page. */
export function ThreadItem({ label, author, time, dateTime, day, mine, children }: ThreadItemProps) {
  return (
    <li aria-label={label} className={s.message} data-mine={mine || undefined}>
      {day && <div className={s.day}>{day}</div>}
      <div className={s.bubble}>
        <div className={s.byline}>
          <bdi>{author}</bdi>
          <time dateTime={dateTime}>{time}</time>
        </div>
        <div className={s.messageBody} dir="auto">{children}</div>
      </div>
    </li>
  );
}
