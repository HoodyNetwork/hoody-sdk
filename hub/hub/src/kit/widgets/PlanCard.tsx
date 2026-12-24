// PlanCard: one plan offered for sale, in a grid of equal-height cards. A group named by the plan (its name a kit
// Heading one level below the section around it) holding a chip, the price in the display price type (`--t-price`,
// which pages may not set), a lead line, label | value rows that read across a row of cards, a regions row, spec lines
// with the rest folded, a footnote, a note, and the action pinned at the bottom. It holds no commerce logic.
// A `wide` card takes a whole row of its PlanGrid, its rows side by side in the columns of the cards above it.
import { Children, isValidElement, useId, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { Disclosure } from '../controls/Disclosure';
import { SR_ONLY } from '../controls/SrOnly';
import { CountryFlag } from '../controls/CountryFlag';
import { Icon } from '../icons';
import { Heading, useHeadingLevel } from '../layouts/anatomy/Heading';
import { CutFrame } from '../layouts/CutFrame';
import { ErrorState, Skeleton } from '../states/States';
import { useStrings } from '../strings';
import strings from './PlanCard.strings.en.json';
import s from './PlanCard.module.css';

/** One label | value row of a plan (Memory | 6 GB). */
export interface PlanCardRow {
  /** A stable key for the row (the fact's id). */
  id: string;
  label: ReactNode;
  value: ReactNode;
  /** This row is the card's price line (From | $70 a month): its label small before its value in the price type,
   *  in the price's place instead of among the rows. For a card with no `price` of its own; one row at most. */
  price?: boolean;
}

/** One region a plan can run in, drawn as a small outlined tag. */
export interface PlanCardRegion {
  /** A stable key for the region. */
  id: string;
  /** A flag glyph shown before the name; decoration only (the name says the region). */
  flag?: string;
  name: string;
  /** No room left there: the tag is greyed and its spoken text ends in "full". */
  full?: boolean;
}

/** The regions row: a label ("8 regions", "Region"), then the region tags, or a note alone ("No region selection"). */
export interface PlanCardRegions {
  label: ReactNode;
  items?: readonly PlanCardRegion[];
  note?: ReactNode;
}

export interface PlanCardProps {
  /** The plan's name; also the card's accessible name. */
  name: string;
  /** A short chip beside the name (the catalogue's type label). */
  chip?: ReactNode;
  /** One line under the name, above the price: what the offer is. */
  subTitle?: ReactNode;
  /** The price, already formatted ("$12"), and its period ("/month"). `words`: the amount is words, not a figure ("A
   *  share"): a tier ticket sets it in the heading face at the name's size, wrapping between words. `saving`: a line
   *  right under the price for what this price saves (an offer tag and "Save $24"); `note`: a quiet line under that for how
   *  it is billed ("$120.00 billed yearly"). The note comes first, right under the price (price, then what is billed,
   *  then what it saves). Both stay in the price's place, so the rows under them still line up across a row of cards (a
   *  ticket presentation draws them at the top of its body instead). */
  price?: {
    amount: ReactNode;
    per?: ReactNode;
    words?: boolean;
    saving?: ReactNode;
    note?: ReactNode;
    /** The list price the shown price is lowered from ("$12.00"), struck through after the period; said as "Usually
     *  $12.00" to a screen reader. The page passes it only when its own figures say the price is lower: the card compares
     *  and computes nothing. */
    was?: ReactNode;
    /** The offer ribbon under the billed line: one full-width calm band, its words at the start ("2 months free") and
     *  what it saves at the end ("Save $24.00"). In the price's place, so the action under it lines up across a row. */
    offer?: { label?: ReactNode; amount?: ReactNode };
    /** A reassurance in the ribbon's place ("You keep it when you buy more."): the same slot and height as
     *  `offer`, so the action under it lines up across a row, but a calm neutral band with a check, never the offer tone. */
    keep?: ReactNode;
    /** `keep` under the action instead of in the ribbon's place (offer-first cards): for a row where no card shows an
     *  offer ribbon, so no card holds an empty ribbon row and every action stays right under its billed line. */
    keepUnder?: boolean;
    /** A plain fact in the ribbon's place on a card with no offer while its neighbours have one ("Monthly only"): the same
     *  slot and neutral band as `keep`, without its check, so the row's offer zone has no hole. */
    band?: ReactNode;
  };
  /** One line under the price. */
  lead?: ReactNode;
  /** The plan's facts as label | value rows, one description list, values at the inline end. */
  rows?: readonly PlanCardRow[];
  /** Where the plan runs, under the rows and visible without a press. A row's value that needs an explanation takes an
   *  InfoTip (keyboard and touch reachable). */
  regions?: PlanCardRegions;
  /** The spec lines shown on the card, each with a check mark. */
  specs?: readonly ReactNode[];
  /** Further spec lines, folded under "Show all {count} details" (count = every line). */
  more?: readonly ReactNode[];
  /** Under the specs: a retention note (a kit Band the page passes). */
  footnote?: ReactNode;
  /** Marks beside the name ("Yours", "Next step up"). */
  marks?: ReactNode;
  /** The card's one action, pinned at the bottom (right under the price with `offerFirst`). Not shown while loading or in
   *  the error state (the error offers Try again). */
  action?: ReactNode;
  /** The action's plate in ink: as strong as a primary, for the one card beside the accent card that sells as much. Only a
   *  secondary button takes it. */
  inkAction?: boolean;
  /** A quiet line in the action's place when the card offers nothing to this person ("Current plan", "Not an upgrade
   *  for n12"), drawn as a calm box one button high, so the parts under it still line up across a row of cards. Never
   *  beside an `action`. */
  actionNote?: ReactNode;
  /** The offer-first card of a pricing grid: the marks on the name's line, then the price, its billed line and its offer
   *  ribbon, then the action (or `actionNote`) right under them, so every price, offer and action sits in the top half of
   *  the card; the rows, regions and specs follow under a full-width line, and the `note` closes the card at its foot.
   *  In a PlanGrid each of those parts lines up across its row of cards. Not with a `presentation`. */
  offerFirst?: boolean;
  /** A line above the action (text). With state="error" it is the error's body under the kit's error title. */
  note?: ReactNode;
  /** With state="error": the kit's ErrorState (size sm) offers Try again and
   *  calls this. Without it the error shows no retry control. Pages never pass an ErrorState themselves. */
  onRetry?: () => void;
  /** With state="error" and onRetry: the retry is running. */
  retrying?: boolean;
  /** accent: the one card the page points at (a line in the plan frame colour, `--hx-plan-frame`, no tint); current: a
   *  plan the person has (the selected fill). */
  tone?: 'default' | 'accent' | 'current';
  /** The plan fills of a pricing grid, each with the plan edge (`--hx-plan-edge`): calm (the entry plans), plan (the
   *  middle one), lift (the top one). Without it the card keeps the kit card body and the panel line. */
  fill?: 'calm' | 'plan' | 'lift';
  /** A whole row of a PlanGrid (the grid's last child, with the grid's `wide`): the label | value rows sit side by
   *  side, one column of them under each column of cards, and read as one list where the grid is one column. */
  wide?: boolean;
  /** loading: skeleton lines in the price, lead and spec places, at the card's ready height. */
  state?: 'ready' | 'loading' | 'error';
  /** Draw the card as a ticket (CutFrame `ticket`, the quiet line): `tier-ticket` puts the price in a stub at the inline
   *  end behind a perforation (a band under the name in a narrow card), and the current tone becomes the accent edge
   *  instead of the selected fill; `standing-ticket` keeps the name and the price at the start and the body behind the
   *  tear line; `numbered-note` adds a stub at the inline start holding a decorative number (01, 02… the CSS counter
   *  `plan-note` over the sibling cards: the element holding a group of them sets `counter-reset: plan-note`, so each
   *  group counts from 01). The content and its order are unchanged. */
  presentation?: 'tier-ticket' | 'standing-ticket' | 'numbered-note';
  /** Extra class for the component root. */
  className?: string;
}

/** The text a node reads as (strings, numbers, elements' children; nothing else): the tier figure's length, which sizes
 *  it to the stub. Pure, no DOM, so the terminal sibling may share it. */
const textOf = (n: ReactNode): string =>
  typeof n === 'string' || typeof n === 'number'
    ? String(n)
    : Array.isArray(n)
      ? n.map(textOf).join('')
      : isValidElement<{ children?: ReactNode }>(n)
        ? textOf(n.props.children)
        : '';

/** One plan offered for sale: name, price, facts, specs and its one action, in a grid of equal-height cards. */
export function PlanCard({
  name,
  chip,
  subTitle,
  price,
  lead,
  rows = [],
  regions,
  specs = [],
  more = [],
  footnote,
  marks,
  action,
  inkAction,
  actionNote,
  offerFirst,
  note,
  onRetry,
  retrying,
  tone = 'default',
  fill,
  wide,
  state = 'ready',
  presentation,
  className,
}: PlanCardProps) {
  const t = useStrings(strings);
  const regionsId = useId();
  // The name is a Heading one below its context; the fold's heading is one below the name (clamped to h6).
  const foldLevel = Math.min(6, useHeadingLevel() + 2) as 2 | 3 | 4 | 5 | 6;
  const loading = state === 'loading';
  const error = state === 'error';
  // A row marked as the price is the price line of a card with no price of its own, never a row of the list.
  const priceRow = price ? undefined : rows.find((r) => r.price);
  const listed = rows.filter((r) => !r.price);
  // The price's own lines (what it saves, how it is billed): in the price's place on the plain card, at the top of the
  // body on a ticket (its price sits in a stub or a band with no room under it).
  // The offer-first card (never a ticket): its marks on the name's line, its action right under the price block.
  const offer = !!offerFirst && !presentation;
  // The keep line under the action (offer-first, a row with no ribbon): the body's first line, under the action's row.
  const keepUnder = offer && !!price?.keep && !!price.keepUnder;
  const priceExtra = !!(price && (price.saving || price.note || price.offer || (price.keep && !keepUnder) || price.band || (offer && price.was)));
  const extraInBody = priceExtra && !!presentation;
  const bottomAction = offer ? undefined : (action ?? (actionNote ? <span className={s.actionNote}>{actionNote}</span> : undefined));
  const hasBody = !!(lead || listed.length || regions || specs.length || more.length || footnote || note || bottomAction || extraInBody || keepUnder);
  const keepLine = price?.keep ? (
    <p className={[s.offer, s.keep, keepUnder && s.keepUnder].filter(Boolean).join(' ')} dir="auto" data-plan-part="price-keep" data-keep-at={keepUnder ? 'under-action' : undefined}>
      <Icon name="check" size="sm" className={s.keepIcon} />
      <span className={s.keepText}>{price.keep}</span>
    </p>
  ) : null;
  // A ticket: the tear line's element carries `data-ticket-seam` (its edge comes from the presentation's CSS).
  const tier = presentation === 'tier-ticket';
  const standing = presentation === 'standing-ticket';
  const numbered = presentation === 'numbered-note';
  const look = tier ? s.tier : standing ? s.standing : numbered ? s.numbered : undefined;
  // The two ticket prices take their own display type; the ordinary card keeps the commerce price type (--t-price).
  const amountClass = tier ? (price?.words ? s.tierWords : s.tierAmount) : standing ? s.standingAmount : offer ? (price?.words ? s.offerWords : s.offerPrice) : s.amount;
  // A tier figure's length sizes it to fit the stub on one line (PlanCard.module.css .tierAmount): the price's amount,
  // or the price row's value on a card with no price of its own.
  const amountSource = price ? (price.words ? undefined : price.amount) : priceRow?.value;
  const amountText = tier ? textOf(amountSource) : '';
  const amountChars = amountText ? ({ ['--amount-chars' as string]: [...amountText].length } as CSSProperties) : undefined;
  const seamOn = (on: boolean) => (on && !loading && !error ? '' : undefined);
  const line = (spec: ReactNode, i: number) => (
    <li key={i} className={s.spec}>
      <Icon name="check" size="sm" className={s.check} />
      <span dir="auto">{spec}</span>
    </li>
  );
  return (
    <CutFrame
      role="group"
      aria-label={name}
      aria-busy={loading || undefined}
      data-kit="plan-card"
      data-tone={tone}
      // The plan the person has is announced as theirs, not only drawn differently.
      aria-current={tone === 'current' ? 'true' : undefined}
      data-fill={fill}
      data-state={state}
      data-wide={wide || undefined}
      data-offer={offer || undefined}
      className={[s.card, wide && s.wide, look, className].filter(Boolean).join(' ')}
      innerClassName={s.inner}
      cut={presentation && !numbered ? 22 : 16}
      ticket={presentation ? { kind: 'quiet', owned: tier && tone === 'current' } : undefined}
    >
      {/* The numbered note's stub: its number is a CSS counter, decoration only (the cards' order says it). */}
      {numbered && <span className={s.num} aria-hidden="true" data-ticket-seam={seamOn(true)} />}
      <div className={s.head} data-plan-part="head">
        <div className={s.name} dir="auto">
          <Heading>{name}</Heading>
        </div>
        {chip && <span className={s.chip}>{chip}</span>}
        {/* The offer-first card's marks sit at the end of the name's line. */}
        {offer && marks && (
          <span className={s.headMarks} data-plan-part="marks">
            {marks}
          </span>
        )}
        {offer && subTitle && (
          <span className={s.headSub} dir="auto">
            {subTitle}
          </span>
        )}
      </div>
      {/* Its own line under the name on every card, one pill high when empty, so the prices of a row line up. */}
      {!offer && (
        <span className={s.marks} data-plan-part="marks">
          {subTitle && (
            <span className={s.subTitle} dir="auto">
              {subTitle}
            </span>
          )}
          {marks}
        </span>
      )}
      {loading ? (
        <div className={s.skeleton}>
          <Skeleton variant="text" rows={5} immediate />
        </div>
      ) : error ? (
        <ErrorState size="sm" body={note} onRetry={onRetry} retrying={retrying} className={s.error} />
      ) : (
        <>
          {price && !(priceExtra && !presentation) && (
            <p className={s.price} dir="auto" data-plan-part="price-line" data-ticket-seam={seamOn(tier)}>
              <span className={amountClass} data-plan-part="price" style={amountChars}>
                {price.amount}
              </span>
              {price.per && <span className={s.per}>{price.per}</span>}
            </p>
          )}
          {price && priceExtra && !presentation && (
            <div className={s.priceBlock} data-plan-part="price-block">
              <p className={s.price} dir="auto" data-plan-part="price-line">
                <span className={amountClass} data-plan-part="price" style={amountChars}>
                  {price.amount}
                </span>
                {price.per && <span className={s.per}>{price.per}</span>}
                {offer && price.was && (
                  <span className={s.was} data-plan-part="price-was">
                    <span className={SR_ONLY}>{t('planCard.was')} </span>
                    <s>{price.was}</s>
                  </span>
                )}
              </p>
              {price.note && (
                <p className={s.priceNote} dir="auto" data-plan-part="price-note">
                  {price.note}
                </p>
              )}
              {price.saving && (
                <p className={s.priceSaving} dir="auto" data-plan-part="price-saving">
                  {price.saving}
                </p>
              )}
              {price.offer && (price.offer.label || price.offer.amount) && (
                <p className={s.offer} dir="auto" data-plan-part="price-offer">
                  {price.offer.label && <span className={s.offerLabel}>{price.offer.label}</span>}
                  {price.offer.amount && <span className={s.offerAmount}>{price.offer.amount}</span>}
                </p>
              )}
              {price.band && (
                <p className={[s.offer, s.keep].join(' ')} dir="auto" data-plan-part="price-band">
                  {price.band}
                </p>
              )}
              {!keepUnder && keepLine}
            </div>
          )}
          {offer && (action || actionNote) && (
            <div className={s.offerAction} data-plan-part="action" data-ink={inkAction || undefined}>
              {action ?? <span className={s.actionNote}>{actionNote}</span>}
            </div>
          )}
          {priceRow && (
            <p className={s.price} dir="auto" data-plan-part="price-line" data-plan-row={priceRow.id} data-ticket-seam={seamOn(tier)}>
              <span className={s.per}>{priceRow.label}</span>
              <span className={amountClass} data-plan-part="price" style={amountChars}>
                {priceRow.value}
              </span>
            </p>
          )}
          {hasBody && (
            <div className={s.body} data-plan-part="body" data-ticket-seam={seamOn(standing)}>
              {keepUnder && keepLine}
              {extraInBody && price?.note && (
                <p className={s.priceNote} dir="auto" data-plan-part="price-note">
                  {price.note}
                </p>
              )}
              {extraInBody && price?.saving && (
                <p className={s.priceSaving} dir="auto" data-plan-part="price-saving">
                  {price.saving}
                </p>
              )}
              {lead && (
                <p className={s.lead} dir="auto">
                  {lead}
                </p>
              )}
              {listed.length > 0 && (
                <dl className={s.rows}>
                  {listed.map((r) => (
                    <div key={r.id} className={s.row} data-plan-row={r.id}>
                      <dt className={s.rowLabel} dir="auto">
                        {r.label}
                      </dt>
                      <dd className={s.rowValue} dir="auto">
                        {r.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {regions && (
                <div className={s.regions} data-plan-part="regions">
                  <span id={regionsId} className={s.regionsLabel} dir="auto">
                    {regions.label}
                  </span>
                  {regions.items && regions.items.length > 0 && (
                    <ul className={s.regionTags} aria-labelledby={regionsId}>
                      {regions.items.map((r) => (
                        <li key={r.id} className={s.region} data-full={r.full || undefined} dir="auto">
                          <CountryFlag code={r.flag}>{r.name}</CountryFlag>
                          {r.full && <span className={SR_ONLY}>{t('planCard.fullSuffix')}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {regions.note && (
                    <span className={s.regionsNote} dir="auto">
                      {regions.note}
                    </span>
                  )}
                </div>
              )}
              {specs.length > 0 && <ul className={s.specs}>{specs.map(line)}</ul>}
              {more.length > 0 && (
                <Disclosure
                  title={t('planCard.more', {
                    count: specs.length + more.length,
                  })}
                  level={foldLevel}
                  className={s.more}
                >
                  <ul className={s.specs}>{more.map(line)}</ul>
                </Disclosure>
              )}
              {footnote && (
                <div className={s.footnote} dir="auto">
                  {footnote}
                </div>
              )}
              {note && (
                <div className={s.note} dir="auto" data-plan-part="note">
                  {note}
                </div>
              )}
              {bottomAction && (
                <div className={s.action} data-plan-part="action">
                  {bottomAction}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </CutFrame>
  );
}

export interface PlanGridProps extends Omit<HTMLAttributes<HTMLDivElement>, 'style'> {
  /** The PlanCards (and at most a loading, error or empty state in a card's place). */
  children: ReactNode;
  /** The last child is a `wide` PlanCard: it takes a whole row under the others, and the others spread over no more
   *  columns than there are of them, so the wide card ends where their row ends. */
  wide?: boolean;
  /** Fixed columns: 3 on thirds (two under 600 px of content, a last odd card on the whole row), 2 on halves; one
   *  column under 480 px. Without it: equal columns at least 260 px wide, as many as fit. */
  columns?: 2 | 3;
  /** `tiers`: ticket cards (PlanCard `presentation`) on two equal columns from 1060 px of content (one below it), each
   *  card laying out its own parts, a `standing-ticket` card on a whole row. `columns` then only reaches the terminal. */
  arrangement?: 'tiers';
  /** The grid's switch row: one compact row on top of the cards, exactly the grid's width, a line under it. `bar` sits at
   *  the start (the switch: a SegmentedControl `variant="underline"`, whose chosen option's bar lies on the row's line),
   *  `barNote` after it (a quiet line, or one small control), `barEnd` at the end (a content-fit SegmentedControl, which
   *  folds to its Select when it does not fit, or a quiet line). In a narrow grid the switch takes a row of its own, its
   *  options sharing the width, and the note and the end share the row under it. Not with `arrangement`. */
  bar?: ReactNode;
  /** Supporting text in the plan toolbar. */
  barNote?: ReactNode;
  /** Content at the end of the plan toolbar. */
  barEnd?: ReactNode;
  /** One notice between the switch row and the cards (a kit Band about what the row shows), marked data-plan-part="notice". */
  notice?: ReactNode;
}

/**
 * The grid PlanCards sit in. Each card spans four rows of it and hands them to its parts (head, marks, price, body), so
 * every part lines up across the cards of one row: a card with two marks or a two-line name moves its neighbours' prices
 * with its own. Columns: equal ones at least 260 px wide (one column on a phone), or a fixed 2 or 3 (`columns`).
 * With `wide` the last card takes a row of its own under the others.
 */
export function PlanGrid({ children, columns, wide, arrangement, bar, barNote, barEnd, notice, className, ...rest }: PlanGridProps) {
  // The cards beside the wide one: the most columns the grid draws (a custom property, read by the grid's columns).
  const count = Children.toArray(children).length;
  const cards = wide ? Math.max(1, count - 1) : 0;
  // The cards that share the grid's rows (the wide one takes a row of its own). Four of them sit two by two where four
  // columns do not fit (never three and a lone fourth): the grid's box, a container, tells.
  const shared = wide ? cards : count;
  const grid = (
    <div
      {...rest}
      data-kit="plan-grid"
      data-cols={arrangement ? undefined : columns === 3 ? 'three' : columns === 2 ? 'two' : undefined}
      data-wide={(!arrangement && wide) || undefined}
      data-cards={arrangement ? undefined : shared}
      data-two-by-two={!arrangement && !columns && shared === 4 ? '' : undefined}
      data-plan-arrangement={arrangement}
      className={[arrangement ? s.tiersGrid : s.grid, className].filter(Boolean).join(' ')}
      style={wide ? ({ ['--plan-cards' as string]: cards } as CSSProperties) : undefined}
    >
      {children}
    </div>
  );
  // The switch row over the cards: the grid box's width, so its edges are the grid's.
  const head =
    !arrangement && (bar || barNote || barEnd) ? (
      <div className={s.bar} data-plan-part="bar" data-tb-size="32" /* the toolbar scope: its controls 32 px high (44 on touch), inside the 46 px row */>
        {bar && <div className={s.barStart}>{bar}</div>}
        {barNote && (
          <div className={s.barNote} dir="auto">
            {barNote}
          </div>
        )}
        {barEnd && (
          <div className={s.barEnd} dir="auto">
            {barEnd}
          </div>
        )}
      </div>
    ) : null;
  // The fitted grid sits in a box of its own: a grid's columns are set from its box's width (a container query cannot
  // read the element it styles).
  return arrangement ? (
    grid
  ) : (
    <div className={s.gridBox} data-bar={head || notice ? '' : undefined}>
      {head}
      {notice ? <div data-plan-part="notice">{notice}</div> : null}
      {grid}
    </div>
  );
}
