// StepTrail: a turn's activity ledger in the conversation column and in the side dock. A summary row (how many steps, how long,
// the outcome; closed, also the active step or the most relevant completed one), then one row
// per step, the same line everywhere (kit/chat/run): outcome, what it was for or its kind, what it worked on (a path keeps its file's
// name), how long. The agent's own words between steps (kind `note`) are a line of prose, not a step. A command opens to itself and what
// it wrote; any other step only when there is more than its line shows: a text the line cuts, more than one line, or a text that was
// shortened before it got here (said so, and then never offered to copy). It draws what the block carries and nothing else.
import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { LineRow, PathText } from '../chat/run/LineRow';
import { RunRow } from '../chat/run/RunRow';
import { runOf, sameSteps, targetOf } from '../chat/run/run.pure';
import runStrings from '../chat/run/run.strings.en.json';
import rs from '../chat/run/run.module.css';
import { cx } from '../controls/Button';
import { TextButton } from '../controls/Link';
import { SR_ONLY } from '../controls/SrOnly';
import { CodeBlock } from '../data/Ids';
import { Icon } from '../icons';
import { Spinner } from '../states/States';
import { useStrings } from '../strings';
import type { ConvBlock, StepView } from './source';
import { useShownStep } from './showStep';
import { STEP_WORD } from './stepText';
import { TalkPartsContext } from './talkParts';
import { DecidedLine } from './GateCard';
import { StepPictures } from './StepPictures';
import strings from './SessionView.strings.en.json';
import s from './StepTrail.module.css';

export { stepText } from './stepText';

/** A step's mark, with its outcome as text for a screen reader (the icon and the dots are hidden). */
export function StepMark({ state, visible = false }: { state: StepView['state']; visible?: boolean }) {
  const t = useStrings(strings);
  const mark = state === 'running' ? <Spinner />
    : state === 'ok' ? <Icon name="check" size="sm" className={s.ok} />
      : state === 'denied' ? <Icon name="x" size="sm" className={s.denied} />
        : <span className={s.dot} data-state={state} aria-hidden="true" />;
  return <>{mark}<span className={visible ? undefined : SR_ONLY}>{t(STEP_WORD[state])}</span></>;
}

/** One step on its line: a command as every command (RunRow); of any other its purpose or its kind, and what it worked on. `all`: the
 *  steps this line stands for, when several in a row say the same. */
function StepRow({ r, all }: { r: StepView; all: readonly StepView[] }) {
  const [open, setOpen] = useState(false);
  const run = runOf(r);
  return run ? <RunRow run={run} open={open} onOpen={setOpen} /> : <OtherStep r={r} all={all} open={open} onOpen={setOpen} />;
}
function OtherStep({ r, all, open, onOpen }: { r: StepView; all: readonly StepView[]; open: boolean; onOpen: (open: boolean) => void }) {
  const t = useStrings(strings), tr = useStrings(runStrings);
  // Which words the line cuts: what the step worked on, and what it was for.
  const [clipped, setClipped] = useState(false);
  const [kindCut, setKindCut] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  // Several of the same: each with what it read, one under the other (the lines of a file differ).
  const texts = [...new Set(all.map((x) => x.text ?? x.summary ?? ''))].filter(Boolean);
  const whole = texts.join('\n'), cut = all.some((x) => x.cut), purpose = r.ran?.purpose;
  const title = t(cut ? 'sv.step.textStart' : 'sv.step.text', { step: r.verb });
  // Whether the line cuts a text is a fact of the layout: read from the boxes, again whenever their size changes.
  useLayoutEffect(() => {
    const over = (x: Element) => x.scrollWidth > x.clientWidth + 1;
    const read = () => {
      const [kind, path] = box.current?.children ?? [];
      setKindCut(!!kind && over(kind));
      setClipped(!!path && [path, ...path.children].some(over));
    };
    read();
    // The line's words are drawn anew when it becomes a button: the row around them stays, and is the one watched.
    const row = box.current?.closest('li');
    if (!row || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(read);
    ro.observe(row);
    return () => ro.disconnect();
  }, [r.summary, r.verb, purpose, all.length]);
  // The detail repeats the text only when the line cannot show all of it. A step that made pictures always opens: they are in the detail.
  const textMore = whole !== '' && (clipped || cut || whole.includes('\n'));
  const under = !!r.pictures?.length || textMore;
  // Open, the line shows its purpose whole and cuts it no longer. One that was opened stays a button, so closing it keeps the keyboard there.
  const [pressed, setPressed] = useState(open);
  const more = under || kindCut || open || pressed;
  const calm = r.state === 'running' || r.state === 'ok';
  // A command this browser kept without its words: the code it ended with is said all the same (RunRow).
  const code = r.state === 'ok' && r.ran?.exit !== undefined ? tr('run.exit', { n: r.ran.exit }) : null;
  return (
    <LineRow
      id={r.id} state={r.state} word={code ?? t(STEP_WORD[r.state])} plain={code !== null} note={r.note} open={open} onOpen={more ? (o) => { setPressed(true); onOpen(o); } : undefined}
      facts={<>
        {all.length > 1 && <span className={rs.fact}>{tr('run.times', { n: all.length })}</span>}
        {code && <span className={rs.fact} aria-hidden="true">{code}</span>}
        {!calm && <span className={cx(rs.fact, r.state === 'failed' && rs.bad)} aria-hidden="true">{t(STEP_WORD[r.state])}</span>}
        {r.time && <time className={rs.took}>{r.time}</time>}
      </>}
      body={under ? <>
        {/* A shortened text is named as that and has no Copy. It is what the step worked on, never called its input. */}
        {textMore && <CodeBlock
          code={whole}
          label={title}
          header={title}
          wrap
          noCopy={cut}
          lang="plain" // reason: a path, a pattern or a query is in no one language
        />}
        {textMore && cut && <p className={s.detailLine}>{t('sv.step.cutText')}</p>}
        {r.pictures && r.pictures.length > 0 && <StepPictures items={r.pictures} />}
      </> : undefined}
    >
      <span ref={box} className={rs.what}>
        <span className={rs.kind} dir="auto">{purpose ?? r.verb}</span>
        {/* Several reads of one file: the file alone, which lines each read stands in the detail (the same lines each time: here). */}
        {r.summary && <PathText text={all.some((x) => x.summary !== r.summary) ? targetOf(r) : r.summary} />}
      </span>
    </LineRow>
  );
}

const OUTCOMES = ['unknown', 'waits', 'notDone', 'denied', 'notDecided'] as const;

/** How many steps an open-by-itself list shows (TalkParts `stepsOpen`). */
const LAST_STEPS = 5;

/** The stretch from this step on. */
function fromStep(all: readonly WorkPart[], id: string): readonly WorkPart[] {
  const at = all.findIndex((x) => x.k === 'steps' && x.rows.some((r) => r.id === id));
  return all.slice(at).map((x, i) => (i === 0 && x.k === 'steps' ? { ...x, rows: x.rows.slice(x.rows.findIndex((r) => r.id === id)) } : x));
}

/** One stretch of work as one quiet line ("Worked for 2 m 14 s, 3 steps"), opened on a press. `parts`: every step list and decided
 *  approval of that stretch, in their order (absent: `b` alone). `ran`: how long the whole turn took, when it is over and known. */
export function StepTrail({ b, parts, ran, said }: { b: Extract<ConvBlock, { k: 'steps' }>; parts?: readonly WorkPart[]; ran?: string; /** The note that stands in the log beside this line: not said again in the opened list. */ said?: string }) {
  const t = useStrings(strings);
  const { stepsOpen = false } = useContext(TalkPartsContext);
  const [open, setOpen] = useState(stepsOpen);
  const [whole, setWhole] = useState(false);
  const all = parts ?? [b];
  const steps = all.flatMap((x) => (x.k === 'steps' ? x.rows.filter((r) => r.kind !== 'note') : []));
  // Open by itself, the list shows its end; the steps before it are one press away. One alone is shown: a line saying so takes its room.
  const before = steps.length - LAST_STEPS, earlier = stepsOpen && !whole && before > 1 ? before : 0;
  const from = earlier ? steps[earlier]?.id : undefined;
  const shown = from === undefined ? all : fromStep(all, from);
  const running = all.some((x) => x.k === 'steps' && x.state === 'running');
  const failed = steps.filter((r) => r.state === 'failed').length;
  const outcomes = OUTCOMES.filter((state) => steps.some((r) => r.state === state));
  const count = steps.length ? t(steps.length === 1 ? 'sv.trail.step' : 'sv.trail.steps', { n: steps.length }) : b.count ?? b.label;
  const box = useRef<HTMLDivElement>(null);
  useShownStep(box, steps.map((r) => r.id), () => { setOpen(true); setWhole(true); });
  return (
    <div ref={box} className={s.trail} data-plain={stepsOpen ? '' : undefined}>
      {/* Named by what it shows (WCAG 2.5.3); aria-expanded says open or closed. */}
      <TextButton literal aria-expanded={open} onPress={() => setOpen((v) => !v)} className={s.trailRow}>
        <span className={s.trailText}>{running ? t('sv.trail.working') : ran ? t('sv.trail.worked', { time: ran }) : t('sv.trail.workedPlain')}</span>
        {/* A step that failed on the way is no failed task: it is counted in the line's own color, and its reason stands in its row. */}
        <span className={s.trailCount}>{failed ? t('sv.trail.failed', { steps: count, n: failed }) : count}</span>
        {outcomes.map((state) => <span key={state} className={s.trailMark}><StepMark state={state} visible /></span>)}
        <Icon name={open ? 'chevron-down' : 'chevron-right'} size="sm" />
      </TextButton>
      {/* What a person refused, and why, is never folded away with the steps. */}
      {!open && all.map((x) => (x.k === 'decided' && x.d.kind === 'deny' ? <DecidedLine key={x.key} d={x.d} /> : null))}
      {open && earlier > 0 && <TextButton onPress={() => setWhole(true)} className={s.trailRow}>{t('sv.trail.earlier', { n: earlier })}</TextButton>}
      {open && shown.map((x) => (x.k === 'decided'
        ? <DecidedLine key={x.key} d={x.d} />
        : x.rows.every((r) => r.id === said) ? null : (
          <ol key={x.key} className={s.steps}>
            {sameSteps(x.rows).map(({ r, all: same }) => (r.id === said ? null : r.kind === 'note'
              ? <li key={r.id} className={s.note} data-step="note">{r.summary}</li>
              : <StepRow key={r.id} r={r} all={same} />))}
          </ol>
        )))}
    </div>
  );
}
export type WorkPart = Extract<ConvBlock, { k: 'steps' | 'decided' }>;
