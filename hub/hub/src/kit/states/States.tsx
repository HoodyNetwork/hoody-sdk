// Loading, empty, error and outcome states: Skeleton, EmptyState, ErrorState and OutcomeBanner. Every async surface
// shows exactly one of these instead of a blank area.
// Which one: EmptyState for nothing to show yet (the fixed cases are in Recipes.tsx; a computer that did not answer is
// UnreachableState, never an empty state); ErrorState for a read that failed; OutcomeBanner for the result of a send
// about a whole section. Use the Outcome line (forms) where the action's button was, Band for a state of the whole
// page or table, and HeldBand for a held change a page tracks.
import { isValidElement, type ReactNode } from 'react';
import type { Art } from '../drawings/shapes';
import { EmptyPicture } from './EmptyPicture';
import { Button, cx } from '../controls/Button';
import { SR_ONLY } from '../controls/SrOnly';
import { TextButton } from '../controls/Link';
import { Icon, type IconName } from '../icons';
import { useInStrictSection } from '../layouts/anatomy/Heading';
import { CardEdge, useCardCut } from '../layouts/CardEdge';
import { ConfirmDialog } from '../overlays/Dialog';
import { ShutOutState, useShutErrors } from '../data/ShutOut';
import { useStopQuestion } from './stopQuestion';
import { OUTCOME_ICON, type OutcomeKind } from '../outcome';
import { ErrorDetails, KIND_OUTCOME, errorSentenceNode, pendingFacts, shownKind, useErrorInfo } from './ErrorDetails';
import { keyRefused } from './errorDetails.pure';
import type { ErrorWordsOptions } from './errorWords';
import { useComputerLogin } from './useComputerLogin';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import stateStrings from './strings.en.json';
import { useEmptyPlace, useInRail, type EmptyPlaceKind } from './emptyScope';
import s from './States.module.css';

export interface SkeletonProps {
  /** Number of placeholder rows. */
  rows?: number;
  /** The real layout it stands in for (a skeleton mirrors the page). */
  variant?: 'rows' | 'list' | 'cards' | 'table' | 'card' | 'text' | 'detail' | 'widget';
  /** Columns of a `table` skeleton (default 4). */
  columns?: number;
  /** Show it at once instead of after 150 ms (fast answers never flash a skeleton). */
  immediate?: boolean;
  /** Extra class for the component root. */
  className?: string;
}

// Block widths, 40-70 % and varied per row but the same on every render (no flicker, stable shots).
const WIDTHS = [62, 48, 70, 55, 41, 66, 52, 58, 45, 68] as const;
const widthAt = (i: number) => WIDTHS[i % WIDTHS.length] ?? 55;

/** Placeholder shapes while data loads (announced once as "Loading…"). */
export function Skeleton({ rows = 6, variant = 'rows', columns = 4, immediate, className }: SkeletonProps) {
  const t = useStrings(kitStrings);
  const lines = Array.from({ length: variant === 'widget' ? Math.min(rows, 3) : rows }, (_, i) => i);
  const cols = Array.from({ length: Math.max(1, columns) }, (_, i) => i);
  return (
    <div
      className={cx(s.skeleton, s[`sk_${variant}`], !immediate && s.delayed, className)}
      data-skeleton=""
      role="status"
      aria-live="polite"
    >
      <span className={SR_ONLY}>{t('state.loading')}</span>
      {(variant === 'detail' || variant === 'widget') && (
        <div className={s.skHead} aria-hidden="true">
          <div className={cx(s.bar, s.barTitle)} />
          {variant === 'detail' && <div className={cx(s.bar, s.barPill)} />}
        </div>
      )}
      {lines.map((i) => (
        <div key={i} className={s.skRow} aria-hidden="true">
          {variant === 'list' || variant === 'cards' ? (
            <>
              <div className={cx(s.bar, s.skMark)} />
              <div className={s.skLines}>
                <div className={s.bar} style={{ width: `${widthAt(i)}%` }} />
                <div className={s.bar} style={{ width: `${widthAt(i + 1)}%` }} />
              </div>
              <div className={cx(s.bar, s.barPill)} />
            </>
          ) : variant === 'table' ? (
            cols.map((c) => (
              <div key={c} className={s.skCell}>
                <div className={s.bar} style={{ width: `${widthAt(i * 3 + c * 7)}%` }} />
              </div>
            ))
          ) : (
            <div className={s.bar} style={{ width: `${widthAt(i)}%` }} />
          )}
        </div>
      ))}
    </div>
  );
}

/** One cell of a `TableSkeletonBody` row: the table's own cell class, where its line sits, or no line (a check or
 *  actions cell). */
export interface SkeletonTableCell {
  className?: string;
  align?: 'start' | 'end' | 'center';
  bar?: boolean;
}

/**
 * A column table's loading rows, drawn inside the table's own `<table>` after its header: one line per declared column,
 * in that column's cell, so the loading table already has the shape of the loaded one. Hidden from readers (pair it
 * with `LoadingNote`); shown after 150 ms, as Skeleton.
 */
export function TableSkeletonBody({ rows = 8, cells, rowClassName }: { rows?: number; cells: readonly SkeletonTableCell[]; rowClassName?: string }) {
  return (
    <tbody className={s.delayed} data-skeleton="" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <tr key={i} className={rowClassName}>
          {cells.map((c, ci) => (
            <td key={ci} className={c.className}>
              {c.bar !== false && (
                <div
                  className={cx(s.bar, c.align === 'end' && s.barEnd, c.align === 'center' && s.barCenter)}
                  style={{ width: `${widthAt(i * 3 + ci * 7)}%` }}
                />
              )}
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}

/** "Loading…" for readers only, announced once: the words of a skeleton a caller draws itself. */
export function LoadingNote() {
  const t = useStrings(kitStrings);
  return (
    <span role="status" aria-live="polite" className={SR_ONLY}>
      {t('state.loading')}
    </span>
  );
}

export interface EmptyStateProps {
  /** Kit icon to show with the label. */
  icon?: IconName;
  /** What the place is for ("Your computers live here"); in `compact`, the one sentence. */
  title: string;
  /** One sentence on what you get or need. Not shown in `compact`. */
  body?: ReactNode;
  /** The one primary action (a kit Button; a TextButton in `compact`). */
  action?: ReactNode;
  /** Optional secondary link, usually the Guide topic ("How computers work"). */
  secondary?: ReactNode;
  /** Optional keyboard hint under the actions (<Shortcut keys="n" /> plus words). */
  hint?: ReactNode;
  /**
   * `md`: a page or pane (icon tile, display title). `sm`: inside a panel or table.
   * `compact`: one line plus one action, for widgets and small regions.
   */
  size?: 'sm' | 'md' | 'compact';
  /** Where an `md` card sits; by default the nearest EmptyPlace's, else `center`. */
  place?: EmptyPlaceKind;
  /** What the state says ends by itself (a computer that is starting): the icon tile's corner slowly dims and comes back.
   *  Look only: the words say it. Still under reduced motion and in performance mode; `compact` and the terminal draw no tile. */
  waiting?: boolean;
  /** A kit `Drawing` in place of the icon tile, where a picture explains what the place is for. Give `icon` too: `compact`
   *  and the terminal draw no picture. */
  picture?: ReactNode;
  /** In a wide card with more of the page under it: picture, words and actions stand in one row, so the card stays low. A narrow
   *  card and the terminal draw it as ever. */
  low?: boolean;
  /** Extra class for the empty state. */
  className?: string;
}

// The type, the contexts and their providers live in emptyScope.tsx (the overlays' reset ends them without a cycle).
export { EmptyPlace, EmptyRail, type EmptyPlaceKind } from './emptyScope';

// Page states share one frame. A list supplies its width and a surrounding card supplies its own edge.
function useStateFrame(asked: EmptyStateProps['size'], place?: EmptyPlaceKind) {
  const near = useEmptyPlace();
  const rail = useInRail();
  const cut = useCardCut();
  const size = asked ?? (rail ? 'sm' : 'md');
  const at = place ?? near;
  const card = size !== 'compact' && 'data-card-cut' in cut && (rail ? asked === 'md' : size === 'md' || at === 'frame');
  return {
    card,
    size,
    frameClass: cx(s.empty, s[size], card && s.card, card && at === 'frame' && s.frame),
    attrs: card ? { ...cut, 'data-empty-place': at } : undefined,
  };
}

/** The illustration a page's own kit `Drawing` names: it stands in the size of every empty place, whatever grain the page gives. */
const illusOf = (picture: ReactNode) => (isValidElement<{ art?: Art }>(picture) ? picture.props.art?.illus : undefined);

/** Describe an empty collection and its next available action. */
export function EmptyState({ icon = 'sparkle', title, body, action, secondary, hint, size: asked, place, picture, low, className }: EmptyStateProps) {
  const { size, card, frameClass, attrs } = useStateFrame(asked, place);
  const Title = useInStrictSection() ? 'p' : 'h2';
  const named = illusOf(picture);
  if (size === 'compact') {
    return (
      <p className={cx(s.compact, className)} data-empty-compact="">
        <Icon name={icon} size="sm" className={s.compactIcon} />
        <span className={s.compactText}>{title}</span>
        {action && (
          <>
            <span className={s.compactSep} aria-hidden="true">
              ·
            </span>
            {action}
          </>
        )}
      </p>
    );
  }
  const state = (
    <div className={cx(frameClass, card && s.bare, low && s.low, className)} {...attrs} data-acts="" data-empty-sm={size === 'sm' ? '' : undefined}>
      {picture && !named ? <div className={s.emptyPicture}>{picture}</div> : <EmptyPicture icon={icon} size={size} {...(named ? { name: named } : {})} />}
      <Title className={s.emptyTitle}>{title}</Title>
      {body && <p className={s.emptyBody}>{body}</p>}
      {(action || secondary) && (
        <div className={s.emptyActions} data-act-slot="">
          {action}
          {secondary}
        </div>
      )}
      {hint && <p className={s.emptyHint}>{hint}</p>}
    </div>
  );
  // The room is measured around it: an element cannot ask for its own width.
  return low ? <div className={s.lowRoom}>{state}</div> : state;
}

export interface ErrorStateProps {
  /** Select a centred card or fill the space reserved for a list. */
  place?: EmptyPlaceKind;
  /** What failed, in plain words ("Couldn't read your computers"). */
  title?: string;
  /** What to try. Not shown in `compact` (an `error`'s mapped sentence is, after the title). Defaults to the generic wording only when `title` is not
   *  given either; `null` shows none. */
  body?: ReactNode;
  /** Retry the last unsuccessful read. */
  onRetry?: () => void;
  /** A retry is already in progress. */
  retrying?: boolean;
  /** When retrying won't help: a link to status or the Guide. Not shown under facts that say pending. */
  secondary?: ReactNode;
  /** Under facts that say pending: a read-back ("Check again") shown instead of `secondary`. */
  pendingSecondary?: ReactNode;
  /** `compact`: "Couldn't load Bots · Try again" on one line, for widgets and small regions. */
  size?: 'sm' | 'md' | 'compact';
  /** The rejection (core): the body defaults to its mapped sentence, and a Details fold shows its facts with
   *  "Copy details for support". */
  error?: unknown;
  /** For `error`: a program URL's gateway answer reads "still starting"; a page's own sentence for one code. */
  errorWords?: ErrorWordsOptions;
  /** Extra class for the component root. */
  className?: string;
}

/** Explain a failed read and provide the available recovery action. A read that a computer's own access rules refused is said in
 *  the words every page has for it, with the way out (ShutOut.tsx): never the page's title and a Try again that can't help. */
export function ErrorState(props: ErrorStateProps) {
  const shut = useShutErrors([props.error], () => props.onRetry?.())[0] ?? null;
  const { size, place, className } = props;
  if (shut !== null) return <ShutOutState computers={[{ computer: shut }]} {...(size ? { size } : {})} {...(place ? { place } : {})} {...(className ? { className } : {})} />;
  return <FailedState {...props} />;
}

function FailedState({ title, body, onRetry, retrying, secondary, pendingSecondary, size: asked, place, error, errorWords, className }: ErrorStateProps) {
  const { size, card, frameClass, attrs } = useStateFrame(asked, place);
  const t = useStrings(kitStrings);
  const ts = useStrings(stateStrings);
  const info = useErrorInfo(error);
  const Title = useInStrictSection() ? 'p' : 'h2';
  // Facts saying pending make the whole state the pending one (pendingFacts): the pending title, icon and
  // guidance, and nothing to send again: neither Try again nor the page's `secondary` (it may hold a resend), only
  // `pendingSecondary` (a read-back). The page's title and body were written for a failure.
  const pending = pendingFacts(info);
  const extra = pending ? pendingSecondary : secondary;
  const own = pending ? { title: t('outcome.pending.title'), body: undefined } : { title, body };
  // The generic body goes only with the generic title: a page's own title is never followed by a
  // line that may contradict it. An error's mapped sentence says why, so it fits any title.
  // `body={null}`: no body at all.
  const mapped = info && (pending || body !== null) ? errorSentenceNode(info, errorWords, ts) : undefined;
  const text = own.body !== undefined ? own.body : (mapped ?? (own.title === undefined ? t('state.errorBody') : null));
  const retry = pending || keyRefused(info) ? undefined : onRetry;
  // A computer that asks for a login: the way on is the Hub's form, and the read goes again once it was given.
  const signIn = useComputerLogin(pending ? undefined : info?.loginAt, retry);
  const icon: IconName = pending ? OUTCOME_ICON.pending : OUTCOME_ICON.failed;
  if (size === 'compact') {
    return (
      <p className={cx(s.compact, !pending && s.compactError, className)} role="alert" data-outcome={pending ? 'pending' : undefined}>
        <Icon name={icon} size="sm" className={s.compactIcon} />
        <span className={s.compactText}>
          {own.title ?? ts('state.compactError')}
          {mapped && <span className={s.compactDetail}>{mapped}</span>}
        </span>
        {signIn && (
          <>
            <span className={s.compactSep} aria-hidden="true">
              ·
            </span>
            <TextButton onPress={signIn}>{ts('state.signIn')}</TextButton>
          </>
        )}
        {retry && (
          <>
            <span className={s.compactSep} aria-hidden="true">
              ·
            </span>
            {/* Busy, not off: it keeps the focus, so Escape still closes the window around it. */}
            <TextButton onPress={retry} busy={retrying}>
              {t('action.retry')}
            </TextButton>
          </>
        )}
        {extra}
        {info && <ErrorDetails error={info} mode="button" />}
      </p>
    );
  }
  return (
    <div className={cx(frameClass, !pending && s.error, className)} {...attrs} data-acts="" role="alert" data-outcome={pending ? 'pending' : undefined}>
      {card && <CardEdge />}
      <div className={cx(s.emptyIcon, !pending && s.errorIcon)}>
        <Icon name={icon} size="lg" />
      </div>
      <Title className={s.emptyTitle}>{own.title ?? t('state.errorTitle')}</Title>
      {text !== null && <p className={s.emptyBody}>{text}</p>}
      {(signIn || retry || extra) && (
        <div className={s.emptyActions} data-act-slot="">
          {signIn && (
            <Button variant="primary" icon="key" onPress={signIn}>
              {ts('state.signIn')}
            </Button>
          )}
          {retry && (
            <Button icon="reload" onPress={retry} busy={retrying}>
              {t('action.retry')}
            </Button>
          )}
          {extra}
        </div>
      )}
      {info && <ErrorDetails error={info} className={s.errorDetails} />}
    </div>
  );
}

export interface OutcomeBannerProps {
  /** Type of result to present. */
  kind: OutcomeKind;
  /** Override the title (resolved string). */
  title?: string;
  /** Detail text. Defaults to the kit wording for `stale` only when `title` is not given either, and for
   *  `pending` always (its unknown-outcome guidance); `null` shows none. */
  body?: ReactNode;
  /** The fixed shape of a "may have gone through" banner. Each line shows on its own, in this order, in
   *  place of `body`: what we know; what Check again reads; what Stop tracking does. Pass `checkLine` and `stopLine`
   *  only while that button is offered (on the banner or beside it). Pages pass the lines; they never join them. */
  known?: ReactNode;
  /** Instructions for checking the result. */
  checkLine?: ReactNode;
  /** What the last Check again found, on its own line under `checkLine` (which stays: it says what the button does).
   *  A status region, so a new result is read aloud. Pass `null` until there is a result: the region is mounted empty
   *  first, so the first result is announced too. Not given: no region. A promoted banner drops it with the lines. */
  result?: ReactNode;
  /** Explanation of what happens when tracking stops. */
  stopLine?: ReactNode;
  /** For `pending`: read back the authoritative state (never resend). */
  onCheck?: () => void;
  /** A check for the latest result is in progress. */
  checking?: boolean;
  /** Close the banner. On `pending` it usually forgets a change that may have gone through (its hold is lifted,
   *  so the next press is a fresh send): the kit asks "Stop tracking this?" first. */
  onDismiss?: () => void;
  /** On `pending`: the Stop tracking `onDismiss` started is still out (its removal not confirmed): the button shows busy. */
  dismissing?: boolean;
  /** The page asks before `onDismiss` itself, in its own words: the kit adds no second warning. */
  dismissWarned?: boolean;
  /** On `pending`: the identity of the attempt shown, compared with Object.is: its hold or key, or the attempt's own
   *  record as the page keeps it (the same object for as long as it is that attempt; never one rebuilt each render). An
   *  open "Stop tracking this?" belongs to the attempt it was opened for: when another attempt takes the banner's
   *  place, the question closes and its confirm runs nothing (AGENTS.md "Attempts bind to their target"). */
  attempt?: unknown;
  /** One recovery action that is neither Check again nor Stop tracking: "Send the same
   *  request again" (it keeps the request's key: never a fresh send), "Sign in again". Drawn before the close, so a
   *  drawer's footer keeps only Cancel and its primary. Written for the banner's own kind: a banner that facts turn
   *  pending drops it, as it drops the page's title and lines. */
  actions?: ReactNode;
  /** The rejection (core): the body defaults to its mapped sentence (not on `pending`, whose unknown-outcome guidance
   *  stays), and a Details fold shows its facts with "Copy details for support". */
  error?: unknown;
  /** Caller-provided explanation of the failure. */
  errorWords?: ErrorWordsOptions;
  /** Extra class for the component root. */
  className?: string;
}


/**
 * The one outcome banner. `pending` is the "this may have gone through" state: it offers a
 * read-back, never a resend.
 */
export function OutcomeBanner({
  kind: given,
  title: givenTitle,
  body: givenBody,
  known,
  checkLine,
  result,
  stopLine,
  onCheck,
  checking,
  onDismiss,
  dismissing,
  dismissWarned,
  attempt,
  actions: givenActions,
  error,
  errorWords,
  className,
}: OutcomeBannerProps) {
  const t = useStrings(kitStrings);
  const ts = useStrings(stateStrings);
  // The banner's kind is the page's unknown-outcome decision: Details follow it. A done banner has no error to show.
  const info = useErrorInfo(given !== 'done' ? error : undefined, KIND_OUTCOME[given]);
  // Facts saying pending under another kind make the whole banner pending (title, words, Check again, the close and
  // its warning): the page's title and sentence were written for the other kind, and its own warning too.
  const kind = shownKind(given, info);
  const promoted = kind !== given;
  const title = promoted ? undefined : givenTitle;
  const body = promoted ? undefined : givenBody;
  const actions = promoted ? undefined : givenActions;
  const hasActions = actions !== undefined && actions !== null && actions !== false;
  const warn = kind === 'pending' && !!onDismiss && !(dismissWarned && !promoted);
  // The question holds the Stop tracking the banner had when it was opened: a later outcome in its place (another
  // send's onDismiss) is never what its confirm runs. It is dropped when the warning goes (another kind, no close) and
  // when another attempt takes the banner's place; it never reopens on its own (stopQuestion.ts, shared with HeldBand).
  const question = useStopQuestion(attempt, warn);
  const defaults: Record<OutcomeKind, { title: string; body?: string }> = {
    done: { title: t('outcome.done.title') },
    pending: { title: t('outcome.pending.title'), body: t('outcome.pending.body') },
    failed: { title: t('outcome.failed.title') },
    not_sent: { title: t('outcome.notSent.title') },
    stale: { title: t('outcome.stale.title'), body: t('outcome.stale.body') },
  };
  const d = defaults[kind];
  // A default body goes only with the default title, except a pending outcome's: its "don't send it
  // again, check first" is unknown-outcome guidance true under any title. `body={null}`: no body at all.
  const mapped = info && kind !== 'pending' && kind !== 'done' ? errorSentenceNode(info, errorWords, ts) : undefined;
  // The page's lines were written for its own kind, like its title and body: a promoted banner drops them.
  const shown = (l: ReactNode) => l !== undefined && l !== null && l !== '' && l !== false;
  const lines = promoted ? [] : [known, checkLine].filter(shown);
  const after = promoted ? [] : [stopLine].filter(shown);
  const resultSlot = !promoted && result !== undefined;
  const text = lines.length + after.length > 0 ? null : body !== undefined ? body : (mapped ?? (title === undefined || kind === 'pending' ? d.body : undefined));
  return (
    <div
      className={cx(s.outcome, s[`o_${kind}`], className)}
      data-acts=""
      data-outcome={kind}
      role={kind === 'failed' || kind === 'pending' ? 'alert' : 'status'}
    >
      {/* The banner is the container; below 480 px its actions (Check again, the close) take their own row under
          the text, so the unknown-outcome sentence keeps the full width. */}
      <div className={s.outcomeInner}>
        <Icon name={OUTCOME_ICON[kind]} className={s.outcomeIcon} />
        <div className={s.outcomeText}>
          <strong className={s.outcomeTitle}>{title ?? d.title}</strong>
          {text && <span className={s.outcomeBody}>{text}</span>}
          {lines.map((l, i) => (
            <span key={i} className={s.outcomeBody}>
              {l}
            </span>
          ))}
          {resultSlot && (
            <span className={s.outcomeBody} role="status" data-outcome-result="">
              {result}
            </span>
          )}
          {after.map((l, i) => (
            <span key={`a${i}`} className={s.outcomeBody}>
              {l}
            </span>
          ))}
          {info && <ErrorDetails error={info} className={s.outcomeDetails} />}
        </div>
        {((kind === 'pending' && onCheck) || onDismiss || hasActions) && (
          <div className={s.outcomeActions}>
            {kind === 'pending' && onCheck && (
              <Button size="sm" variant="ghost" onPress={onCheck} busy={checking}>
                {t('outcome.pending.check')}
              </Button>
            )}
            {hasActions && <span className={s.outcomeRecover} data-act-slot="" data-outcome-actions="">{actions}</span>}
            {/* The close says what it does: a pending change is forgotten (Stop tracking, after the warning when the
                kit gives it), drawn as HeldBand draws it; any other note is only hidden. */}
            {onDismiss && (
              <span className={s.outcomeClose}>
                {kind === 'pending' ? (
                  <Button size="sm" variant="ghost" busy={dismissing === true} onPress={warn ? () => { if (onDismiss) question.ask(onDismiss); } : onDismiss}>
                    {ts('err.stopTracking')}
                  </Button>
                ) : (
                  <TextButton onPress={onDismiss}>{ts('err.hide')}</TextButton>
                )}
              </span>
            )}
          </div>
        )}
      </div>
      {warn && (
        <ConfirmDialog
          isOpen={question.open}
          onOpenChange={(o) => !o && question.close()}
          title={ts('outcome.pending.dismissTitle')}
          body={ts('outcome.pending.dismissBody')}
          confirmLabel={ts('outcome.pending.dismissConfirm')}
          onConfirm={question.confirm}
        />
      )}
    </div>
  );
}

// Spinner is its own module, so the kit Button draws it without importing States (which imports Button).
export { Spinner } from './Spinner';
