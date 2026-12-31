// Track: the steps of a guided setup on one spine, each with a state, at most one of them open. Use StepList instead
// for the numbered how-to rows inside one step (no state, no spine), SystemSteps when one step differs per system.
// A Drawer with primaryOnPhone mirrors the open step's primary in its sticky foot and marks its body
// [data-foot-primary]; Track.module.css then hides the step's own primary, so a panel shows one accent.
import { Children, createContext, isValidElement, useContext, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { cx } from '../controls/Button';
import { Icon } from '../icons';
import { useStrings } from '../strings';
import { SrOnly, Tag } from './Display';
import s from './Track.module.css';
import { firstNowStep, type TrackState } from './Track.pure';
import strings from './Track.strings.en.json';

export type { TrackState } from './Track.pure';
export { firstNowStep } from './Track.pure';

export interface TrackStepFoot {
  /** What happens when you press, or what the person does elsewhere ("Done in Telegram? This step closes once…"). */
  say?: ReactNode;
  /** The one primary button of the panel. */
  primary?: ReactNode;
  /** A quiet button beside it ("Not now" on an optional step). */
  secondary?: ReactNode;
}

export interface TrackStepProps {
  /** A stable id: the open step is named by it. */
  id: string;
  /** Current state to render. */
  state: TrackState;
  /** A standing condition on the step (rule: a warning about a step is its state, never a Band). */
  tone?: 'warn' | 'danger';
  /** A step the person may skip: a lighter node and an "Optional" tag. */
  optional?: boolean;
  /** The step's name, a few words ("Let it read groups"). */
  name: string;
  /** A done row's result at its end ("T Main", "1 group"). */
  result?: ReactNode;
  /** The open step's one why sentence, 110 characters at most. */
  why?: ReactNode;
  /** Tags at the end of the open step's head (kit Tag). */
  tags?: ReactNode;
  /** Supporting content below the step. */
  foot?: TrackStepFoot;
  /** The open step's body: a StepList, at most one Why, the field it needs. */
  children?: ReactNode;
}

export interface TrackProps {
  /** The track's accessible name ("Get it working"). */
  label: string;
  /** The open step's id, when the page owns it (a `nextStep(steps)` in its flow file); null opens none. */
  open?: string | null;
  /** Called with a step's id when the person opens it. */
  onOpen?: (id: string) => void;
  /** Called when the person closes the open step (its head is a button then, `aria-expanded`). A track that owns no
   *  `open` closes it itself and tells this too; a page that owns `open` closes it here, or leaves the head a plain
   *  heading (a wizard whose open step is its flow's). */
  onClose?: () => void;
  /** Uncontrolled: the step open at first. Left out, it is the first step in state `now`. */
  defaultOpen?: string | null;
  /** The form variant: every step shows its body unframed; only the open step is framed. */
  flat?: boolean;
  /** The steps side by side, for a flush card a page is about (Home's Start here): every step shows its body, the one in
   *  state `now` or `wait` wide and on the card's own fill, the others on the bar grey. A narrow card stacks them. No step opens
   *  or closes. A terminal draws the steps under each other, as `flat`. */
  across?: boolean;
  /** Heading level of a step's name, 2-6 (3 by default). */
  level?: 2 | 3 | 4 | 5 | 6;
  /** Content supplied by the caller. */
  children: ReactNode;
  /** Extra class for the component root. */
  className?: string;
}

interface StepCtx {
  n: number;
  open: boolean;
  flat: boolean;
  across: boolean;
  level: 2 | 3 | 4 | 5 | 6;
  /** The person opened this step just now: its heading takes focus, as the row they pressed is gone. */
  focus: boolean;
  onOpen: () => void;
  /** The open step may be closed by its head: undefined where it may not. */
  onClose: (() => void) | undefined;
}

const Ctx = createContext<StepCtx | null>(null);

function stepsOf(children: ReactNode): ReactElement<TrackStepProps>[] {
  return Children.toArray(children).filter((c): c is ReactElement<TrackStepProps> => isValidElement(c) && c.type === TrackStep);
}

function TrackRoot({ label, open, onOpen, onClose, defaultOpen, across = false, flat = across, level = 3, children, className }: TrackProps) {
  const steps = stepsOf(children);
  const [own, setOwn] = useState<string | null>(() => (defaultOpen !== undefined ? defaultOpen : firstNowStep(steps.map((c) => c.props))));
  const [moved, setMoved] = useState<string | null>(null);
  const current = across ? null : open !== undefined ? open : own;
  // A focus request lives for the one render that follows the press: the step it opened takes focus in that render's
  // effects (the one it closed, on its row, which replaces the head that was pressed); a request met later is dropped,
  // so a later programmatic open never steals focus.
  useEffect(() => {
    if (moved !== null) setMoved(null);
  }, [moved]);
  const list = (
    <ol className={cx(s.track, flat && s.flat, across && s.across, className)} aria-label={label}>
      {steps.map((c, i) => {
        const id = c.props.id;
        const ctx: StepCtx = {
          n: i + 1,
          open: current === id,
          flat,
          across,
          level,
          focus: moved === id,
          onOpen: () => {
            setMoved(id);
            if (open === undefined) setOwn(id);
            onOpen?.(id);
          },
          onClose:
            flat || (open !== undefined && !onClose)
              ? undefined
              : () => {
                  setMoved(id);
                  if (open === undefined) setOwn(null);
                  onClose?.();
                },
        };
        return (
          <Ctx.Provider key={id} value={ctx}>
            {c}
          </Ctx.Provider>
        );
      })}
    </ol>
  );
  // Side by side the list answers to a width it does not set itself, so the box around it is the one measured.
  return across ? <div className={s.acrossBox} data-track-across="">{list}</div> : list;
}

/** The tick of a done step, for a step list that draws its own tile: every list of the Hub marks a done step with an ink
 *  tick on the highlight colour (--hx-acc, --hx-acc-ink, --hx-acc-edge, --icon-line-sm: 3). A terminal has no tile: the
 *  tick itself takes the colour there. */
export function StepTick() {
  return <Icon name="check" size="sm" />;
}

function Node({ state, n, optional, inline }: { state: TrackState; n: number; optional?: boolean; inline?: boolean }) {
  return (
    <span className={cx(s.node, optional && s.nodeOptional, inline && s.nodeInline)} aria-hidden="true">
      {state === 'done' ? <StepTick /> : state === 'unknown' ? null : <span className={s.nodeNumber}>{n}</span>}
    </span>
  );
}

// One step. Open, it is the one framed card and holds everything about itself: its head (name, one why sentence,
// tags), its body (a StepList, at most one Why, a field) and its foot (what happens when you press, then the one
// primary). Closed, it is one row: a done row ends in its result; a later row shows its number, on a lighter node
// when optional; a wait row names an outcome the Hub has not seen yet; an unknown row is never drawn as done or as a
// warning (a hatched node and "Can't tell"). A closed row with something to show is a button: Enter or a click opens
// it, which closes the open one; the open step's head is a button too and closes it again (`onClose`; focus then
// lands on the step's row). Under `flat` every step shows its body with no frame and no row button.
// Under 600 px of the track's own width the open step takes the full width: its node moves from the side into the
// start of its name (so the numbering stays continuous), its tags move above its name, and its foot stacks.
function TrackStep({ id, state, tone, optional, name, result, why, tags, foot, children }: TrackStepProps) {
  const ctx = useContext(Ctx);
  const t = useStrings(strings);
  const headId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const rowButton = useRef<HTMLButtonElement>(null);
  const focus = ctx?.focus ?? false;
  // The head of the open step, the row of a closed one (the pressed head is gone: a handle may still name it).
  const opened = ctx?.open ?? false;
  useEffect(() => {
    if (focus) (opened ? heading : rowButton).current?.focus();
  }, [focus, opened]);
  if (!ctx) return null;
  const { n, open, flat, across, level, onOpen, onClose } = ctx;
  const H = `h${level}` as 'h3';
  const stateWord = t(`track.state.${state}`);
  const unknownTag = state === 'unknown' ? <Tag>{t('track.state.unknown')}</Tag> : null;
  const optionalTag = optional ? <Tag>{t('track.optional')}</Tag> : null;
  const shown = open || flat;
  const canOpen = !flat && !open && (children != null || why != null || foot != null);
  const li = cx(s.step, s[`state_${state}`], tone && s[`tone_${tone}`], open && s.open, flat && !open && s.unframed);
  if (!shown) {
    const row = (
      <>
        <Node state={state} n={n} optional={optional} />
        <span className={s.rowName}>
          {name}
          <SrOnly>{t('track.state.sr', { state: stateWord })}</SrOnly>
        </span>
        <span className={s.rowEnd}>
          {unknownTag}
          {optionalTag}
          {state === 'done' && result != null && <span className={s.result}>{result}</span>}
        </span>
      </>
    );
    return (
      <li className={li} data-step={id} data-state={state}>
        {canOpen ? (
          <button ref={rowButton} type="button" className={s.row} aria-expanded={false} onClick={onOpen}>
            {row}
          </button>
        ) : (
          <div className={s.row}>{row}</div>
        )}
      </li>
    );
  }
  // The open step's head closes it (a button in the heading, as the closed row opens): only where the track lets it
  // and the step has something to hide.
  const toggle = open && onClose !== undefined && (children != null || why != null || foot != null);
  const title = (
    <>
      {open && <Node state={state} n={n} optional={optional} inline />}
      {name}
      <SrOnly>{t('track.state.sr', { state: stateWord })}</SrOnly>
    </>
  );
  const head = (
    <div className={s.head}>
      <div className={s.headLine}>
        <H id={headId} ref={heading} tabIndex={open ? -1 : undefined} className={s.name}>
          {toggle ? (
            <button type="button" className={s.headToggle} aria-expanded={true} onClick={onClose}>
              {title}
            </button>
          ) : (
            title
          )}
        </H>
        {(tags != null || unknownTag || optionalTag) && (
          <span className={s.tags}>
            {optionalTag}
            {unknownTag}
            {tags}
          </span>
        )}
      </div>
      {why != null && <p className={s.why}>{why}</p>}
    </div>
  );
  const inner = (
    <>
      {head}
      {children != null && <div className={s.body}>{children}</div>}
      {foot && (foot.say != null || foot.primary != null || foot.secondary != null) && (
        <div className={s.foot}>
          {foot.say != null && <div className={s.say}>{foot.say}</div>}
          {(foot.primary != null || foot.secondary != null) && (
            <div className={s.actions}>
              {/* Side by side the buttons start at the step's text edge, the main one first. */}
              {!across && foot.secondary}
              {foot.primary != null && (
                <span className={s.primary} data-track-primary="">
                  {foot.primary}
                </span>
              )}
              {across && foot.secondary}
            </div>
          )}
        </div>
      )}
    </>
  );
  return (
    <li className={li} data-step={id} data-state={state} aria-current={across && (state === 'now' || state === 'wait') ? 'step' : undefined}>
      <Node state={state} n={n} optional={optional} />
      {open ? (
        <div className={s.card} role="region" aria-labelledby={headId}>
          {inner}
        </div>
      ) : (
        <div className={s.flatBody}>{inner}</div>
      )}
    </li>
  );
}

/** A guided setup's steps, each with a state (done, now, later, wait, unknown), on one spine with one step open:
 *  `<Track label><TrackStep id state name …/></Track>`. Use StepList instead for the numbered how-to rows of one step,
 *  SystemSteps for one step that differs per system. The step is the separate export `TrackStep`; `Track.Step` is not
 *  provided: a static member is an assignment at load, and kit modules do nothing at load (kitpure). */
export { TrackRoot as Track, TrackStep };
