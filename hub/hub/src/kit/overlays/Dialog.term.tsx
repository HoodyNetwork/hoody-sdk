// Dialogs in the terminal, on prim/Overlay's modal layer: a double-framed panel centred a fifth down
// (an `xl` one higher), over a dimmed page (a shaded one in mono). Widths: sm 60, lg 70, xl 100 columns (480/560/800 px
// at 8 px a column), never past the screen. The header (warning mark, title, close ×) and the buttons stay put; the body
// between them scrolls: with the focus, and on PageUp / PageDown / Home / End when the focused control does not take the
// key (a drawer's keys, term/prim/bodyKeys). "↓ PgDn" stands over the buttons while more of it is below.
//
// The web contract kept: Cancel and × are one close request (closes, or refuses while busy or checking; a pending
// outcome closes and moves to the sticky toast through the same LeaveWatch); Esc and a press on the scrim close only when
// dismissable, and a refused Esc says why on the hint line; `done` closes; `pending` locks the primary and shows Check
// again; a disabled primary that says why (primaryDisabledReason) stays a Tab stop, shows its reason while focused and
// never presses; Enter in a one-line text field presses the primary except in a danger dialog (with no primary the field
// keeps it, and with fieldEnter="field" too); initial focus is the first field,
// else Cancel, else the primary (initialFocus picks), and a confirm or a danger dialog opens on its typed field, else
// Cancel, never on the action. The close × never takes the initial focus.
//
// Not here (no terminal meaning): returnFocus / closeFocus (focus goes back to the opener by itself: the page never saw a
// key while the dialog was open), portalContainer, className, overlayId, describedBy, text selection, the focus
// rescue onto the outcome when the focused control is disabled (Tab moves on from a disabled control).
// Narrow terminals (the rule for every overlay; no phone sheet or tray): a Drawer goes full screen when it does not fit;
// a Popover, Menu, InfoTip or Tooltip stays anchored and is clamped inside the screen; a Dialog is clamped to the width.
import { SafetyNote, WindowTitle, WindowDescription } from './WindowHeading';
import { focusInk } from '../../term/prim/FocusInk';
import { Fragment, cloneElement, isValidElement, useEffect, useRef, useState, type ReactElement, type ReactNode, type RefObject } from 'react';
import type * as Web from './Dialog';
import { Button } from '../controls/Button';
import { FaqLink } from '../layouts/Faq';
import { LostAnswerCheck } from '../states/LostAnswerFoot';
import { Outcome, useCheck, usePendingToast, type CheckFn } from '../forms/Outcome';
import type { OutcomeLike } from '../outcome';
import { useStrings } from '../strings';
import { useDirtyAsk } from './Dialog.shared';
import { NavGuard } from './Drawer.shared';
import { useCloseOnContextEnd, useOverlayStack } from './shared';
import strings from './strings.en.json';
import { Box, PaneSize, Pressable, Scroll, Text, TextInput, Spacer } from '../../term/prim';
import { DiscardAsk } from './termDiscardAsk';
import { armReveal, useRevealInDialog } from './termReveal';
import { Layer, useLayer } from '../../term/prim/Overlay';
import { useBodyKeys, useMoreBelow, useOncePerRead, type ScrollBoxRenderable } from '@term/kit';
import { isPlain, pieces } from '../layouts/termParts';
import { Dom } from '../../term/jsx/dom';

/** HTML block tags: a body holding one of them stacks its pieces, as block boxes do on the web. */
const BLOCK_TAGS = new Set(['p', 'div', 'ul', 'ol', 'dl', 'pre', 'section', 'blockquote', 'table', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
// A page's `<p>` reaches here as the compat runtime's Dom element (jsx-runtime), its tag in props.
const tagOf = (p: ReactNode): string | null => (isValidElement(p) ? (typeof p.type === 'string' ? p.type : p.type === Dom ? String((p.props as { tag?: unknown }).tag) : null) : null);
const stacks = (body: ReactNode): boolean => pieces(body).some((p) => BLOCK_TAGS.has(tagOf(p) ?? ''));

export type { DialogFaq, DialogProps, ConfirmDialogProps, DangerConfirmProps, OutcomeActions } from './Dialog';

// A dialog whose action is off says why first. A page that blocks its confirm puts a `failed` OutcomeBanner among the
// dialog's children (Account > Remove all local data: a payment on this device has no final answer yet), after the
// body and the list of consequences. At 80x24 that is below the fold of the scrolling body: the action was dim and the
// first screen did not say why. Only in that case (the primary is disabled and such a note is among the children) the
// note is drawn above the body. Nothing else moves: with the action on, or with no such note, the children are drawn
// as given, in the web's order.
type Kids = { children?: ReactNode };
const present = (n: ReactNode): boolean => n !== null && n !== undefined && n !== false && n !== true && n !== '';
const isBlockingNote = (n: ReactNode): boolean =>
  isValidElement(n) && (n.type as { hxOutcomeNote?: unknown } | null)?.hxOutcomeNote === true && (n.props as { kind?: unknown }).kind === 'failed';
/** The one thing inside a wrapper (`<div class=banner><OutcomeBanner/></div>`), else null. */
function onlyChild(el: ReactElement): ReactNode {
  const c = (el.props as Kids).children;
  const all = (Array.isArray(c) ? c : [c]).filter(present);
  return all.length === 1 ? all[0] : null;
}
/** `children` with each blocking note (bare, or alone in one wrapper) taken out into `out`. Every other child keeps
 *  its place and its key (a null stands where a note was), so nothing beside a note is mounted again. Looks through
 *  fragments and lists only: a note deeper in the page's own layout stays where the page put it. */
function liftBlocking(node: ReactNode, out: ReactNode[]): ReactNode {
  if (Array.isArray(node)) return node.map((n) => liftBlocking(n, out));
  if (!isValidElement(node)) return node;
  if (node.type === Fragment) {
    const c = (node.props as Kids).children;
    return Array.isArray(c) ? cloneElement(node, undefined, ...c.map((n) => liftBlocking(n, out))) : cloneElement(node, undefined, liftBlocking(c, out));
  }
  if (isBlockingNote(node) || isBlockingNote(onlyChild(node))) { out.push(node); return null; }
  return node;
}

/** Dialog widths in columns (the web's 480 / 560 / 800 px). */
const DIALOG_COLS = { sm: 60, lg: 70, xl: 100 } as const;

/** The mark over the buttons while rows of the body are hidden below: the way down and its key (no word to translate). */
const MORE_BELOW = '↓ PgDn';

/** What scrolls the body besides Tab (a drawer's keys, term/prim/bodyKeys), and whether more of it is below. Inside the Layer,
 *  so only this dialog's keys; draws nothing. */
function BodyKeys({ scroll, onMore }: { scroll: RefObject<ScrollBoxRenderable | null>; onMore: (more: boolean) => void }) {
  useBodyKeys(scroll);
  useMoreBelow(scroll, onMore);
  return null;
}

/** The dialog's own outcome: brought into view when it appears below the fold of a scrolling body (termReveal.ts). */
function RevealedBox({ children }: { children: ReactNode }) {
  const self = useRef<unknown>(null);
  useRevealInDialog(self);
  return <Box boxRef={self as never /* contract-any: engine node type */}>{children}</Box>;
}

/** The close × of a header: a press or Enter makes the same request as Cancel; never in the initial focus. */
function CloseX({ disabled, hint, onPress }: { disabled: boolean; hint: boolean; onPress: () => void }) {
  const layer = useLayer();
  return (
    <Pressable dir="row" shrink={0} disabled={disabled || layer?.settled === false} onPress={onPress}>
      {({ focused }) => (
        // The label is the web's accessible name; a terminal shows the mark and, when Esc works, its key.
        <Text colour={disabled ? 'faint' : 'muted'} {...focusInk(focused)}>{hint ? 'Esc ×' : '×'}</Text>
      )}
    </Pressable>
  );
}

function LeaveWatch({ outcome, onCheck }: { outcome: OutcomeLike | undefined; onCheck: CheckFn | undefined }) {
  usePendingToast(outcome ?? null, onCheck);
  return null;
}

/** Terminal Dialog — open a labelled modal with focus restoration. */
export const Dialog: typeof Web.Dialog = ({
  isOpen,
  onOpenChange,
  title,
  sign,
  why,
  safe,
  titleMark,
  meta,
  actions,
  tabs,
  footer,
  body,
  children,
  size = 'sm',
  tone = 'default',
  primaryLabel,
  onPrimary,
  primaryDisabled,
  primaryDisabledReason,
  primaryTone,
  primaryVariant,
  cancelLabel,
  hideCancel,
  isDismissable = true,
  dirty = false,
  guardParams,
  busy = false,
  outcome,
  toastOnLeave = true,
  outcomeDetail,
  outcomeActions,
  outcomeNote,
  outcomeAlert,
  pendingAbove = false,
  onCheck,
  checking,
  initialFocus,
  fieldEnter = 'primary',
  role = 'dialog',
  faq,
}) => {
  const t = useStrings(strings);
  useOverlayStack('dialog', isOpen);
  const guarded = role === 'alertdialog' || tone === 'danger';
  const [closeAsked, setCloseAsked] = useState(false);
  const requestOpen = (open: boolean) => {
    if (!open) setCloseAsked(true);
    onOpenChange(open);
  };
  // `dirty`: the person's own closes ask first, as on the web (Dialog.shared.ts); a context end closes with no question.
  const unsaved = useDirtyAsk({ isOpen, dirty: dirty && outcome?.kind !== 'pending', busy, close: () => requestOpen(false) });
  useCloseOnContextEnd(isOpen, () => {
    unsaved.withdraw();
    requestOpen(false);
  });
  const [checkBusy, check] = useCheck(onCheck, checking);
  // The leave watch outlives the open dialog by one render (see the web Dialog): the same state, the same rules.
  const [watching, setWatching] = useState(isOpen);
  if (isOpen && !watching) {
    setWatching(true);
    if (closeAsked) setCloseAsked(false);
  }
  const [openOutcome, setOpenOutcome] = useState(outcome);
  if (isOpen && openOutcome !== outcome) setOpenOutcome(outcome);
  useEffect(() => {
    if (!isOpen) setWatching(false);
  }, [isOpen]);
  const watched = isOpen ? outcome : (outcome ?? (closeAsked ? openOutcome : undefined));
  const lastCheck = useRef(onCheck);
  useEffect(() => {
    if (isOpen) lastCheck.current = onCheck;
  }, [isOpen, onCheck]);
  const watchedCheck = isOpen ? onCheck : lastCheck.current;

  const done = outcome?.kind === 'done';
  useEffect(() => {
    if (isOpen && done) onOpenChange(false);
  }, [isOpen, done, onOpenChange]);

  const locked = outcome?.kind === 'pending';
  const canPrimary = primaryLabel !== undefined && !locked && !primaryDisabled && !busy && !unsaved.asking;
  // The body scroll; once the primary action has fired, a note that appears in the body is brought into view.
  const bodyScroll = useRef<ScrollBoxRenderable | null>(null);
  const [moreBelow, setMoreBelow] = useState(false);
  // Two Enters in one terminal read press the primary once (prim/paint.ts useOncePerRead); a later read presses it again.
  const once = useOncePerRead();
  const press = () => {
    if (canPrimary) once(() => { armReveal(bodyScroll.current); onPrimary?.(); });
  };
  // The reason a disabled action is off comes first (liftBlocking).
  const blocking: ReactNode[] = [];
  const lifted = primaryLabel !== undefined && primaryDisabled ? liftBlocking(children, blocking) : children;
  const rest = blocking.length > 0 ? lifted : children;
  const dismissable = isDismissable && !busy && !checkBusy;
  const maybe = outcome?.kind === 'pending';
  const refused = !dismissable && (busy || checkBusy || maybe);
  const [escHint, setEscHint] = useState(false);
  if (escHint && !refused) setEscHint(false);
  const onEscape = () => {
    // Esc on the open question answers it the safe way (Keep editing), as the side panel's.
    if (unsaved.asking) unsaved.keep();
    else if (dismissable) unsaved.request();
    else if (refused) setEscHint(true);
  };

  const pTone = primaryTone ?? tone;
  const variant: Web.DialogProps['primaryVariant'] = primaryVariant ?? 'primary';
  // Initial focus: a guarded dialog opens on its typed field (its own autoFocus) or Cancel, never the
  // action; an ordinary one on the first field (Tab from nothing, the × held out), else Cancel, else the primary.
  // A typed confirm names its field (ConfirmDialog `typed`): it opens there even when the page drew the field itself
  // without autoFocus (Files' delete opened on Cancel and swallowed the typed name).
  const want = guarded ? (initialFocus === 'field' ? 'field' : 'cancel') : (initialFocus ?? 'field');
  // Only as the dialog opens: the buttons are drawn anew after the unsaved question, which gives the focus back itself.
  const askedAtOpen = useRef(unsaved.pulse);
  if (!isOpen) askedAtOpen.current = unsaved.pulse;
  const opening = unsaved.pulse === askedAtOpen.current;
  const cancelFirst = opening && want === 'cancel' && !hideCancel;
  const primaryFirst = opening && (want === 'primary' || (want === 'cancel' && hideCancel && !guarded));
  const held = guarded && want === 'cancel' && (hideCancel || busy || checkBusy);
  const width = DIALOG_COLS[size];
  const hint = unsaved.leaveRefused ? t('busyLeave') : escHint ? (checkBusy ? t('checkingHint') : busy ? t('busyHint') : maybe ? t('pendingHint') : '') : '';

  return (
    <>
      {(isOpen || watching) && <LeaveWatch outcome={toastOnLeave ? watched : undefined} onCheck={watchedCheck} />}
      {unsaved.guarded && <NavGuard onBlock={unsaved.onNavBlock} {...(guardParams ? { params: guardParams } : {})} />}
      <Layer
        open={isOpen}
        kind="modal"
        place={{ at: 'center', width, top: size === 'xl' ? 'tenth' : 'fifth' }}
        frameColour={tone === 'danger' ? 'danger' : 'lineStrong'}
        sem={{ role, name: title }}
        padX={1}
        // A guarded dialog whose Cancel cannot take the focus (none drawn, or off while it is busy or a check reads):
        // it opens with nothing focused rather than on its action, and Cancel takes the focus once it is on.
        initialFocus={want === 'field' ? 'first' : held ? 'held' : 'none'}
        onEscape={onEscape}
        onOutside={() => { if (dismissable) unsaved.request(); }}
        onKeyFirst={(k, inField) => {
          // Enter in a one-line text field presses the primary; never in a danger dialog (only its button confirms).
          // With no primary the field keeps its Enter, as on the web, where the field's own handler sees it first
          // (Rename realms: Enter in a name field saves that row; taking it here pressed nothing and saved nothing).
          // `fieldEnter="field"`: a field that acts on Enter itself keeps it (this runs before the field sees the key;
          // the FileChooser's path box: taking it here chose the folder already open instead of the one typed).
          if (k.name !== 'return' || k.shift || k.ctrl || k.meta || !inField || tone === 'danger' || primaryLabel === undefined || fieldEnter === 'field') return false;
          press();
          return true;
        }}
      >
        {/* Only the body scrolls: the head, rule and buttons never shrink (a squeezed rule drew under the body). */}
        <Box dir="row" gap={1} shrink={0}>
          {tone === 'danger' && <Text colour="danger" bold>!</Text>}
          <WindowTitle sign={sign} title={title} mark={titleMark} />
          {actions}
          {!hideCancel && <CloseX disabled={busy || checkBusy} hint={dismissable} onPress={unsaved.request} />}
        </Box>
        {/* A top border on a 1-row box: fills the width the panel really got (a counted rule wrapped when the screen
            clamped the panel narrower than its size, 24 dashes on the next row at 80 columns). */}
        <Box height={1} shrink={0} border={['top']} borderColour="line" />
        <WindowDescription why={why} />
        {typeof meta === 'string' ? <Text colour="muted">{meta}</Text> : meta}
        {tabs}
        <PaneSize grow={0} shrink={1}>
        <Scroll followFocus shrink={1} gap={1} scrollRef={bodyScroll}>
          {/* A block, as the web's `<div class=body>`: block children (paragraphs) stack; words and inline parts flow on
              one row (a row laid two paragraphs side by side, the second past the box: programs' system confirm).
              Text alone (a string, or a fragment of strings: `{name} {t('once')}`) is ONE Text, so it wraps as one
              sentence (one Text per piece laid the pieces side by side, each wrapping in its own column over the other),
              and it keeps its height in the scrolling body (a Text shrinks by default: it was cut to one line). */}
          {blocking.length > 0 && <Box shrink={0}>{blocking.map((n, i) => <Fragment key={i}>{n}</Fragment>)}</Box>}
          {body !== undefined && body !== null && body !== false && (isPlain(body) ? <Text shrink={0}>{pieces(body).join('')}</Text> : <Box dir={stacks(body) ? 'column' : 'row'}>{body}</Box>)}
          {faq && <Box dir="row"><FaqLink item={faq.item}>{faq.label}</FaqLink></Box>}
          {rest !== undefined && rest !== null && rest !== false && <Box>{rest}</Box>}
          {outcome && outcome.kind !== 'done' && !(locked && pendingAbove) && (
            <RevealedBox>
              <Outcome outcome={outcome} variant="block" {...(outcomeAlert ? { alert: true } : {})} {...(outcomeDetail !== undefined ? { detail: outcomeDetail } : {})} {...(check ? { onCheck: check } : {})} checking={checkBusy} />
              {/* The page's recovery actions on a pending outcome, after Check again (the web's order), then its live
                  note. The function form asks for the detail sentence's element id: a terminal has none, and the
                  sentence is read right above the actions. */}
              {outcome.kind === 'pending' && outcomeActions ? (
                <>
                  <Box dir="row" gapX={2} wrap shrink={0}>{typeof outcomeActions === 'function' ? outcomeActions({ detailId: undefined }) : outcomeActions}</Box>
                  {outcomeNote !== undefined && outcomeNote !== null && outcomeNote !== false && outcomeNote !== '' ? (
                    <Box dir="row" shrink={0} sem={{ role: 'status' }}>{typeof outcomeNote === 'string' || typeof outcomeNote === 'number' ? <Text colour="muted">{String(outcomeNote)}</Text> : outcomeNote}</Box>
                  ) : null}
                </>
              ) : null}
            </RevealedBox>
          )}
        </Scroll>
        </PaneSize>
        <BodyKeys scroll={bodyScroll} onMore={setMoreBelow} />
        {hint !== '' && <Text colour="warn" shrink={0}>! {hint}</Text>}
        {/* The blank row over the buttons says when there is more of the body below (the web darkens its rule there); the
            question has its own line in that row. */}
        {!unsaved.asking && <Box height={1} shrink={0}>{moreBelow ? <Text colour="muted">{MORE_BELOW}</Text> : null}</Box>}
        {!unsaved.asking && safe && <SafetyNote>{safe}</SafetyNote>}
        {unsaved.asking ? (
          // The side panel's question (termDiscardAsk.tsx), in place of the buttons.
          <DiscardAsk key={unsaved.pulse} text={t('discardAsk')} keepLabel={t('keepEditing')} discardLabel={t('discard')} body={bodyScroll} onKeep={unsaved.keep} onDiscard={unsaved.discard} />
        ) : (
          <Box dir="row" gap={2} shrink={0}>
            {footer}
            <Spacer />
            {!hideCancel && (
              <Button variant="secondary" isDisabled={busy || checkBusy} autoFocus={cancelFirst} onPress={unsaved.request}>
                {cancelLabel ?? t('cancel')}
              </Button>
            )}
            {locked && pendingAbove && check ? <LostAnswerCheck onCheck={() => void check()} checking={checkBusy} /> : primaryLabel !== undefined && (
              <Button variant={variant} {...(pTone === 'danger' ? { tone: 'danger' as const } : {})} busy={busy} isDisabled={locked || primaryDisabled} disabledReason={locked ? undefined : primaryDisabledReason} autoFocus={primaryFirst} onPress={press}>
                {primaryLabel}
              </Button>
            )}
          </Box>
        )}
      </Layer>
    </>
  );
};

/** Terminal ConfirmDialog — show the consequences of an action before accepting a decision. */
export const ConfirmDialog: typeof Web.ConfirmDialog = ({ confirmLabel, onConfirm, confirmDisabled, confirmDisabledReason, typed, tone = 'default', consequences, lose, stays, safe, children, ...rest }) => {
  const t = useStrings(strings);
  const rows = consequences && consequences.length > 0 ? consequences : null;
  const gone = lose && lose.length > 0 ? lose : null;
  return (
    <Dialog
      {...rest}
      safe={safe === undefined && gone ? t('final') : safe}
      role="alertdialog"
      tone={tone}
      size={typed ? 'lg' : 'sm'}
      primaryLabel={confirmLabel ?? t('confirm')}
      onPrimary={onConfirm}
      primaryDisabled={confirmDisabled}
      primaryDisabledReason={confirmDisabledReason}
      primaryTone={tone}
      // A typed destructive action stays outlined until the name matches.
      primaryVariant={tone === 'danger' && typed && confirmDisabled ? 'secondary' : 'primary'}
      initialFocus={typed ? 'field' : undefined}
    >
      {gone || rows || stays || children ? (
        <>
          {gone && (
            <Box>
              <Text bold>{t('lose')}</Text>
              {gone.map((c, i) => <Text key={i}>• {typeof c === 'string' ? c : c.text}</Text>)}
            </Box>
          )}
          {stays && (
            <Box>
              <Text bold>{t('stays')}</Text>
              <Text>{stays}</Text>
            </Box>
          )}
          {rows && (
            <Box>
              {/* A fixed list, never reordered: its place is its key (two lines may read the same). */}
              {rows.map((c, i) => <Text key={i}>• {c}</Text>)}
            </Box>
          )}
          {children}
        </>
      ) : undefined}
    </Dialog>
  );
};

/** DangerConfirm's typed field: label above, the field taking the focus when the dialog opens. The label is also the
 *  field's name (the web's field is labelled by it), so a reader on the field hears what to type. */
function TypeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }): ReactNode {
  return (
    <Box pad={{ top: 1 }}>
      <Text colour="muted">{label}</Text>
      <Box dir="row" border borderColour="line">
        <TextInput value={value} onChange={onChange} grow={1} autoFocus sem={{ name: label }} />
      </Box>
    </Box>
  );
}

/** Terminal DangerConfirm — request confirmation for a destructive change. */
export const DangerConfirm: typeof Web.DangerConfirm = ({ confirmText, consequences, isOpen, ...rest }) => {
  const t = useStrings(strings);
  const want = confirmText.trim();
  const [typed, setTyped] = useState('');
  useEffect(() => {
    if (!isOpen) setTyped('');
  }, [isOpen]);
  return (
    <ConfirmDialog {...rest} isOpen={isOpen} tone="danger" typed consequences={consequences} confirmDisabled={want === '' || typed.trim() !== want}>
      <TypeField label={t('typeToConfirm', { text: want })} value={typed} onChange={setTyped} />
    </ConfirmDialog>
  );
};
