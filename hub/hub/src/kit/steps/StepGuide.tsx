// One step at a time with a picture beside it: for a thing that is done in another program (make a bot there, copy its token here).
// What is finished folds to a row above, the step in hand has one thing to do, what comes after it stands below in words. For
// commands to type one after the other take SystemSteps; for a form, FormSection.
import { useEffect, useRef, type ReactNode } from 'react';
import { hostEnv } from '@core';
import { StepTick } from '../data/Track';
import { StateWord } from '../look';
import { useStrings } from '../strings';
import strings from './steps.strings.en.json';
import s from './StepGuide.module.css';

/** The step's title takes the focus when the step or its stage changes by a press, so the keyboard and a screen reader go on there. */
function useStepFocus(id: string, stage: string) {
  const ref = useRef<HTMLHeadingElement>(null);
  const seen = useRef(id);
  // The pressed control is gone (a row that led here, a button that turned into its result): the focus fell to the page or the window.
  useEffect(() => {
    // A terminal keeps its focus by itself, and has no document to ask.
    if (hostEnv().browserPage !== true) return;
    const at = document.activeElement;
    if (at === null || at === document.body || (at !== ref.current && at.contains(ref.current) && stage !== '')) ref.current?.focus();
  }, [stage]);
  useEffect(() => {
    if (seen.current === id) return;
    seen.current = id;
    ref.current?.focus();
  }, [id]);
  return ref;
}

export interface StepGuideProps {
  id: string;
  title: string;
  /** What to do, in one or two sentences. */
  say: ReactNode;
  /** Its place among the steps; absent for a step that stands alone. */
  at?: number | undefined;
  of?: number | undefined;
  /** The finished steps before it, each a row; `onBack` opens one again. */
  done?: readonly { id: string; title: string }[] | undefined;
  onBack?: ((id: string) => void) | undefined;
  /** What comes after it, in words. */
  then?: string | undefined;
  /** A press inside the step brought something new in its place (a code was made): another word here, and the focus goes on at the title. */
  stage?: string | undefined;
  /** What the person sees there: an AppSketch. Beside the step, below it where it is narrow. */
  picture?: ReactNode;
  children?: ReactNode;
}

export function StepGuide({ id, title, say, at, of, done = [], onBack, then, stage = '', picture, children }: StepGuideProps) {
  const t = useStrings(strings);
  const head = useStepFocus(id, stage);
  return (
    <div className={s.guide}>
      {done.length > 0 && (
        <ol className={s.done}>
          {done.map((d) => (
            <li key={d.id}>
              <span className={s.tick} aria-hidden="true"><StepTick /></span>
              <span>
                {onBack ? <button type="button" className={s.doneName} aria-label={t('again', { step: d.title })} onClick={() => onBack(d.id)}>{d.title}</button> : d.title}
              </span>
            </li>
          ))}
        </ol>
      )}
      <section className={s.step} data-guide-step={id} aria-labelledby={`guide-${id}`}>
        <div className={s.do}>
          <div className={s.head}>
            {at !== undefined && of !== undefined && <p className={s.count}>{t('count', { at, of })}</p>}
            <h3 id={`guide-${id}`} ref={head} tabIndex={-1} className={s.title}>{title}</h3>
          </div>
          <StepSay>{say}</StepSay>
          {children}
        </div>
        {picture}
      </section>
      {then && <StepNote>{t('then', { step: then })}</StepNote>}
    </div>
  );
}

/** A sentence of a step. */
export function StepSay({ children }: { children: ReactNode }) {
  return <p className={s.say}>{children}</p>;
}

/** A quiet line; `live` when it answers a press. */
export function StepNote({ live, children }: { live?: boolean; children: ReactNode }) {
  return <p className={s.note} role={live ? 'status' : undefined}>{children}</p>;
}

/** The one thing to copy, in a box of its own: a CodeLine. */
export function StepCopy({ children }: { children: ReactNode }) {
  return <div className={s.copy}>{children}</div>;
}

/** The way into the other program and the way on, in one row. */
export function StepActs({ children }: { children: ReactNode }) {
  return <div className={s.acts}>{children}</div>;
}

/** What the page waits for: three dots, and that nothing has to be pressed. */
export function StepWait({ children }: { children: string }) {
  return <p className={s.waits} role="status"><StateWord tone="soon" label={children} /></p>;
}

/** One of several ways to reach the same thing, under a line. */
export function StepWay({ title, say, children }: { title: string; say: ReactNode; children?: ReactNode }) {
  return <div className={s.way}><h4>{title}</h4><p>{say}</p>{children}</div>;
}

/** Ways that weigh the same, as cards side by side: StepWay inside. */
export function StepWays({ children }: { children: ReactNode }) {
  return <div className={s.ways}>{children}</div>;
}
