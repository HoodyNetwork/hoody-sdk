// Loading, empty, error and outcome states in the terminal. Same decisions as the web (States.tsx): the same unknown-outcome rules
// through errorDetails.pure (pending facts take over the surface), the same default words, the same slots. What differs
// is the drawing: an empty or failed state is the kit's one state block (prim StateBlock: the tone's mark and a bold
// title, the body and the actions two cells in; left-aligned, never centred, never framed), a skeleton is static bars
// in muted (no animation: an idle terminal app must stay idle), a dismiss that needs a warning asks in the kit's ConfirmDialog, as on the web.
import { Children, Fragment, isValidElement, useEffect, useRef, useState, type ReactNode } from 'react';
import type * as Web from './States';
import { ShutOutState, useShutErrors } from '../data/ShutOut';
import { Button } from '../controls/Button';
import { Link } from '../controls/Link';
import { ConfirmDialog } from '../overlays/Dialog';
import { useStopQuestion } from './stopQuestion';
import { useRevealInDialog } from '../overlays/termReveal';
import { Icon, type IconName } from '../icons';
import { OUTCOME_ICON, type OutcomeKind } from '../outcome';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import { Box, Text, useBoxSize, type Colour } from '../../term/prim';
import { cellWidth } from '@term/prim';
import { StateBlock, stateMark } from '@term/kit';
import { ErrorDetails } from './ErrorDetails';
import { useTermSize } from '../layouts/termParts';
import { KIND_OUTCOME, errorComputerWay, errorSentence, keyRefused, pendingFacts, shownKind, useErrorInfo } from './errorDetails.pure';
import { useInRail } from './emptyScope';
import stateStrings from './strings.en.json';

export type { SkeletonProps, EmptyStateProps, ErrorStateProps, OutcomeBannerProps, SkeletonTableCell } from './States';
export { EmptyPlace, EmptyRail, type EmptyPlaceKind } from './emptyScope';
export { Spinner } from './Spinner';

/** The web shows a skeleton only after 150 ms (fast answers never flash one); one timer, not a loop. */
const SKELETON_DELAY_MS = 150;
// The web's bar widths (40-70 %, varied per row, the same every render).
const WIDTHS = [62, 48, 70, 55, 41, 66, 52, 58, 45, 68] as const;
const widthAt = (i: number): number => WIDTHS[i % WIDTHS.length] ?? 55;
const bar = (cols: number, pct: number): string => '▁'.repeat(Math.max(3, Math.round((cols * pct) / 100)));

/** Terminal Skeleton — reserve space for the requested content shape during loading. */
export const Skeleton: typeof Web.Skeleton = ({ rows = 6, variant = 'rows', columns = 4, immediate }) => {
  const t = useStrings(kitStrings);
  const [shown, setShown] = useState(immediate === true);
  useEffect(() => {
    if (shown) return;
    const id = setTimeout(() => setShown(true), SKELETON_DELAY_MS);
    return () => clearTimeout(id);
  }, [shown]);
  const { height } = useTermSize();
  // The web sizes every bar as a percent of the skeleton's own box (title 40 %, rows 40-70 %, table cells across the
  // full width): the box is measured, and nothing but the words is drawn until it has a width.
  // No width of its own (the web's skeleton is a block: it fills a column, but beside a title in a row, a header's meta,
  // it is only as wide as its contents, and its percent bars come to nothing there): no 100 %, so a row keeps it to its
  // words, and a box no wider than the words draws no bars ("Plans & Billing  Loading…" on one line, not a full-width
  // bar on rows of its own).
  const [box, onSize] = useBoxSize();
  const words = `${stateMark('loading')} ${t('state.loading')}`;
  const room = (box?.width ?? 0) > cellWidth(words) ? (box?.width ?? 0) : 0;
  // Never taller than the screen can show; never a screenful of bars on a short terminal.
  const n = Math.max(1, Math.min(variant === 'widget' ? Math.min(rows, 3) : rows, Math.max(2, height - 10)));
  // The same measured box before and after the delay (a placeholder of another shape kept its width, so no size change
  // was ever reported and the bars never came).
  if (!shown) return <Box height={1} onSize={onSize} />;
  const head = variant === 'detail' || variant === 'widget';
  // Table cells as the web's .skCell (first flex 2, the rest flex 1, gap sp-4 = 2 cells): each cell's bar is its percent.
  const cols = Math.max(1, columns);
  const unit = Math.max(0, room - 2 * (cols - 1)) / (cols + 1);
  const cellW = (c: number): number => Math.floor(unit * (c === 0 ? 2 : 1));
  const cell = (c: number, pct: number): string => bar(cellW(c), pct).slice(0, Math.max(0, cellW(c))).padEnd(cellW(c));
  return (
    <Box dir="column" shrink={0} onSize={onSize} sem={{ role: 'status' }}>
      {/* The words a screen reader hears on the web, shown: a terminal has no live region, and a bare bar says nothing. */}
      <Text colour="muted">{words}</Text>
      {room > 0 && head && <Text colour="muted" dim truncate>{bar(room, variant === 'widget' ? 32 : 40)}{variant === 'detail' ? `  ${bar(8, 100)}` : ''}</Text>}
      {room > 0 && Array.from({ length: n }, (_, i) => (
        <Text key={i} colour="muted" dim truncate>
          {variant === 'table'
            ? Array.from({ length: cols }, (_, c) => cell(c, widthAt(i * 3 + c * 7))).join('  ').trimEnd()
            : bar(room, widthAt(i))}
        </Text>
      ))}
    </Box>
  );
};

const slot = (n: ReactNode, colour: Colour = 'muted'): ReactNode => {
  if (n === undefined || n === null || n === false || n === '') return null;
  if (typeof n === 'string' || typeof n === 'number') return <Text colour={colour}>{n}</Text>;
  const kids = Array.isArray(n) ? n : isValidElement(n) && n.type === Fragment ? Children.toArray((n.props as { children?: ReactNode }).children) : null;
  if (!kids || !kids.some((k) => typeof k === 'string' && k.trim() !== '')) return n;
  return (
    // The gap is between pieces on a line only: a wrapped piece starts the very next line.
    <Box dir="row" wrap gapX={1} gapY={0}>
      {kids.filter((k) => !(typeof k === 'string' && k.trim() === '')).map((k, i) => (typeof k === 'string' || typeof k === 'number' ? <Text key={i} colour={colour}>{String(k).trim()}</Text> : k))}
    </Box>
  );
};

/** The web's loading rows inside a column table's `<table>`, hidden from readers (aria-hidden): a terminal table has no
 *  `<tbody>` to fill, and DataTable.term draws its own loading state, so nothing is drawn. */
export const TableSkeletonBody: typeof Web.TableSkeletonBody = () => <></>;

/** The web's reader-only "Loading…" beside a skeleton a caller draws itself. A terminal has no live region, so the words
 *  are shown, as Skeleton shows them above. */
export const LoadingNote: typeof Web.LoadingNote = () => {
  const t = useStrings(kitStrings);
  return <Box shrink={0} sem={{ role: 'status' }}><Text colour="muted">{`${stateMark('loading')} ${t('state.loading')}`}</Text></Box>;
};

/** The web's `.emptyBody { max-width: 48ch }`, in cells. */
const EMPTY_BODY_MAX = 48;
/** From this many rows a page-size state has one blank row above it. */
const AIR_ROWS = 30;

/** An empty state's icon is decoration on the web. Here the state's mark is its tone's: "!" for a warning (the
 *  unreachable state), "·" for every other empty state; an icon's glyph is not drawn (one mark per tone, look.ts). */
const emptyTone = (icon: IconName): 'warn' | 'empty' => (icon === 'warn' ? 'warn' : 'empty');

/** Terminal EmptyState — describe an empty collection and its next available action. */
export const EmptyState: typeof Web.EmptyState = ({ icon = 'sparkle', title, body, action, secondary, hint, size: asked }) => {
  const rail = useInRail();
  const { height } = useTermSize();
  const size = asked ?? (rail ? 'sm' : 'md');
  const acts = action || secondary ? <>{action}{secondary}</> : null;
  if (size === 'compact') return <StateBlock size="line" tone={emptyTone(icon)} title={title} actions={action} />;
  // One layout wherever it stands (the web's `place` chooses between a centred card and a list's frame: neither is
  // drawn here). A page-size state gets a blank row above it when the terminal has rows to spare.
  const text = slot(body);
  return (
    <StateBlock tone={emptyTone(icon)} title={title} air={size === 'md' && !rail && height >= AIR_ROWS}
      body={text ? <Box dir="column" maxWidth={size === 'sm' ? EMPTY_BODY_MAX : undefined}>{text}</Box> : null}
      actions={acts} after={slot(hint, 'faint')} />
  );
};

/** Terminal ErrorState — explain a failed read and provide the available recovery action. As the web: a read that a computer's
 *  own access rules refused is said in the words every page has for it (data/ShutOut.tsx). */
export const ErrorState: typeof Web.ErrorState = (props) => {
  const shut = useShutErrors([props.error], () => props.onRetry?.())[0] ?? null;
  return shut === null ? <FailedState {...props} /> : <ShutOutState computers={[{ computer: shut }]} {...(props.size ? { size: props.size } : {})} />;
};

const FailedState: typeof Web.ErrorState = ({ title, body, onRetry, retrying, secondary, pendingSecondary, size: asked, error, errorWords }) => {
  const rail = useInRail();
  const size = asked ?? (rail ? 'sm' : 'md');
  const t = useStrings(kitStrings);
  const ts = useStrings(stateStrings);
  const info = useErrorInfo(error);
  const pending = pendingFacts(info);
  // The page's own way out first; without one, the way the words name (a computer that is off, or that keeps the Hub out).
  const way = !pending && secondary == null && info ? errorComputerWay(info, errorWords, ts) : null;
  const extra = pending ? pendingSecondary : way ? <Link href={way.href}>{way.text}</Link> : secondary;
  const own = pending ? { title: t('outcome.pending.title'), body: undefined } : { title, body };
  const mapped = info && (pending || body !== null) ? errorSentence(info, errorWords, ts) : undefined;
  const text = own.body !== undefined ? own.body : (mapped ?? (own.title === undefined ? t('state.errorBody') : null));
  const retry = pending || keyRefused(info) ? undefined : onRetry;
  const { height } = useTermSize();
  const stateTone = pending ? 'warn' as const : 'error' as const;
  if (size === 'compact') {
    return (
      // The one-line form: the mark, the words (they wrap in their own column), "·", then the actions together. Never
      // wider than its container: as a piece of a wrapping row (Billing's header meta) it was as wide as its sentence.
      <StateBlock size="line" tone={stateTone} sem={{ role: 'alert' }} lineInk={pending ? 'ink' : 'danger'}
        title={<Text colour={pending ? 'ink' : 'danger'}>{own.title ?? ts('state.compactError')}{mapped ? <Text colour="muted">{' ' + mapped}</Text> : null}</Text>}
        actions={retry || extra || info ? <>{retry && <Button size="sm" variant="ghost" onPress={retry} isDisabled={retrying}>{t('action.retry')}</Button>}{extra}{info && <ErrorDetails error={info} mode="button" />}</> : null} />
    );
  }
  return (
    // The state block (sm and md alike): the mark in the tone's colour, the title in bold ink, the body and the actions
    // two cells in; left-aligned, at most the reading measure wide.
    <StateBlock tone={stateTone} sem={{ role: 'alert' }} air={size === 'md' && height >= AIR_ROWS}
      title={own.title ?? t('state.errorTitle')}
      body={text !== null ? slot(text) : null}
      actions={retry || extra ? <>{retry && <Button onPress={retry} busy={retrying}>{t('action.retry')}</Button>}{extra}</> : null}
      after={info ? <ErrorDetails error={info} /> : null} />
  );
};

const OUTCOME_TONE: Record<OutcomeKind, Colour> = { done: 'ok', pending: 'warn', failed: 'danger', not_sent: 'blueText', stale: 'blueText' };

/** Terminal OutcomeBanner — present a change result and the actions still available. */
export const OutcomeBanner: typeof Web.OutcomeBanner = ({ kind: given, title: givenTitle, body: givenBody, known, checkLine, result, stopLine, onCheck, checking, onDismiss, dismissing, dismissWarned, attempt, actions: givenActions, error, errorWords }) => {
  const t = useStrings(kitStrings);
  const ts = useStrings(stateStrings);
  // In a dialog whose body scrolls, a note that appears below the fold is brought into view (termReveal.ts).
  const self = useRef<unknown>(null);
  useRevealInDialog(self);
  const info = useErrorInfo(given !== 'done' ? error : undefined, KIND_OUTCOME[given]);
  const kind = shownKind(given, info);
  const promoted = kind !== given;
  const title = promoted ? undefined : givenTitle;
  const body = promoted ? undefined : givenBody;
  const actions = promoted ? undefined : givenActions;
  const hasActions = actions !== undefined && actions !== null && actions !== false;
  const warn = kind === 'pending' && !!onDismiss && !(dismissWarned && !promoted);
  // The question holds the Stop tracking of its opening, as on the web: a later outcome's is never what it runs, and
  // it is dropped when the warning goes or another attempt takes the banner's place (stopQuestion.ts).
  const question = useStopQuestion(attempt, warn);
  const defaults: Record<OutcomeKind, { title: string; body?: string }> = {
    done: { title: t('outcome.done.title') },
    pending: { title: t('outcome.pending.title'), body: t('outcome.pending.body') },
    failed: { title: t('outcome.failed.title') },
    not_sent: { title: t('outcome.notSent.title') },
    stale: { title: t('outcome.stale.title'), body: t('outcome.stale.body') },
  };
  const d = defaults[kind];
  const mapped = info && kind !== 'pending' && kind !== 'done' ? errorSentence(info, errorWords, ts) : undefined;
  const shown = (l: ReactNode) => l !== undefined && l !== null && l !== '' && l !== false;
  const lines = promoted ? [] : [known, checkLine].filter(shown);
  const after = promoted ? [] : [stopLine].filter(shown);
  // What the last Check again found: its own status region under checkLine, mounted empty while `result` is null (the
  // web's rule); a promoted banner drops it with the lines.
  const resultSlot = !promoted && result !== undefined;
  const text = lines.length + after.length > 0 ? null : body !== undefined ? body : (mapped ?? (title === undefined || kind === 'pending' ? d.body : undefined));
  const tone = OUTCOME_TONE[kind];
  return (
    // maxWidth: never wider than its parent. In a row (a setting row's value cell, flex-end and wrapping) a banner that does
    // not shrink would overflow the cell's start edge; the web's banner shrinks to the cell and wraps its words.
    // shrink 0 stays for a column parent (never squashed in height).
    <Box dir="column" border={['left']} borderColour={tone} padX={1} shrink={0} maxWidth="100%" boxRef={self as never /* contract-any: engine node type */} sem={{ role: kind === 'failed' || kind === 'pending' ? 'alert' : 'status' }}>
      <Box dir="row" gap={1}>
        <Text colour={tone} bold><Icon name={OUTCOME_ICON[kind]} /></Text>
        <Box dir="column" grow={1} shrink={1}>
          <Text bold colour="ink">{title ?? d.title}</Text>
          {text !== null && text !== undefined && slot(text, 'ink')}
          {lines.map((l, i) => <Box key={i}>{slot(l, 'ink')}</Box>)}
          {resultSlot && <Box sem={{ role: 'status' }}>{slot(result, 'ink')}</Box>}
          {after.map((l, i) => <Box key={`a${i}`}>{slot(l, 'ink')}</Box>)}
          {info && <ErrorDetails error={info} />}
        </Box>
      </Box>
      {((kind === 'pending' && onCheck) || onDismiss || hasActions) && (
          <Box dir="row" gap={2} wrap pad={{ left: 2 }}>
            {kind === 'pending' && onCheck && <Button size="sm" variant="ghost" onPress={onCheck} busy={checking}>{t('outcome.pending.check')}</Button>}
            {hasActions && actions}
            {onDismiss && <Button size="sm" variant="ghost" busy={kind === 'pending' && dismissing === true} onPress={warn ? () => { if (onDismiss) question.ask(onDismiss); } : onDismiss}>{kind === 'pending' ? ts('err.stopTracking') : ts('err.hide')}</Button>}
          </Box>
      )}
      {warn && (
        // The web's "Stop tracking it?" confirm: the same kit dialog (an overlay over the page, focus kept inside).
        <ConfirmDialog
          isOpen={question.open}
          onOpenChange={(o) => { if (!o) question.close(); }}
          title={ts('outcome.pending.dismissTitle')}
          body={ts('outcome.pending.dismissBody')}
          confirmLabel={ts('outcome.pending.dismissConfirm')}
          onConfirm={question.confirm}
        />
      )}
    </Box>
  );
};
// A dialog whose action is off draws a `failed` one of these first (kit/overlays/Dialog.term.tsx, `liftBlocking`).
(OutcomeBanner as { hxOutcomeNote?: boolean }).hxOutcomeNote = true;
