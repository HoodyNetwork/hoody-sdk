// ComputerWait: what stands on the screen while somebody waits for one of their computers. The computer itself is at work (ComputerWaitArt),
// the three steps that really happen stand beside it, the seconds count up, and a sentence says what one can do meanwhile.
//
//   - Five sizes: `block` (a card beside a conversation), `row` (over a message box), `short` (there, where a phone has hardly room for the
//     messages: picture, title, seconds and the way out; steps and sentence are only read, until it ends badly: then the sentence shows), `line` (in a list), `page` (in the middle of one).
//   - It keeps one size from the first step to the last: every sentence, title and label it can show holds its room from the start, in
//     each language and with each computer's name.
//   - It is read out once per step and once at the end. The seconds and the sentences that come later are not.
//   - Without motion (the system's setting, performance mode) the pictures stand still; steps, seconds and words go on.
//   - A press whose button goes (Cancel, once it is sent) leaves the keyboard here.
import { type CSSProperties, type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { cx } from '../controls/Button';
import { SR_ONLY } from '../controls/SrOnly';
import { Area } from '../look/parts';
import { motionOff } from '../perf';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import { ComputerWaitArt } from './ComputerWaitArt';
import restartStrings from './RestartComputer.strings.en.json';
import strings from './ComputerWait.strings.en.json';
import { lineOf, WAIT_LINES, WAIT_STEPS, waitGoesOn, waitPassed, type Waiting, type WaitStep } from './waiting.pure';
import s from './ComputerWait.module.css';

export interface ComputerWaitProps {
  form: 'block' | 'row' | 'short' | 'line' | 'page';
  /** The computer's name. */
  name: string;
  wait: Waiting;
  /** The one way out there is right now: Cancel, Try again, Check again. */
  action?: ReactNode;
  /** The good end was shown long enough: it goes, and tells when the room it had is gone. */
  leaving?: boolean;
  onLeft?: () => void;
  className?: string | undefined;
}

/** So long after the press the keyboard is still looked after. */
const FRESH_MS = 2_000;
/** So long the box takes to close. */
const LEAVE_MS = 420;
const ENDS: readonly WaitStep[] = ['done', 'notSent', 'slow'];
/** What was read out last of each computer. */
const told = new Map<string, string>();
/** So many letters of a name fit into the one line of a phone beside what happens. */
const SHORT_NAME = 22;
/** How wide words are, in digits: a full-width letter takes two. */
const widthOf = (words: string): number => [...words].reduce((n, x) => n + (x > '\u2e7f' ? 2 : 1), 0);

/** The title of each step, and the sentence that goes with it right now. */
export function useWaitWords(name: string) {
  const t = useStrings(strings);
  const tr = useStrings(restartStrings);
  const title = (step: WaitStep, current = true, starts = false): string => {
    if (step === 'reach') return tr('title.waiting', { name });
    if (step === 'restart' && !starts) return tr('title.restarting', { name });
    if (step === 'restart' || step === 'programs') return tr('title.starting', { name });
    if (step === 'done') return t(current ? 'title.done' : 'title.back', { name });
    return t(step === 'slow' ? 'title.slow' : 'title.notRestarted', { name });
  };
  return { t, title };
}

/** Whole seconds since each of two moments, told anew with every full second since the first. */
function useSeconds(since: number | null, sentAt: number | null, on: boolean): readonly [number | null, number | null] {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const from = since ?? sentAt;
    if (!on || from === null) return undefined;
    let timer: ReturnType<typeof setTimeout>;
    const tick = (): void => {
      setNow(Date.now());
      timer = setTimeout(tick, 1000 - ((Date.now() - from) % 1000) + 5);
    };
    tick();
    return () => clearTimeout(timer);
  }, [since, sentAt, on]);
  const passed = (from: number | null): number | null => (from === null ? null : Math.max(0, Math.floor((now - from) / 1000)));
  return [passed(since), passed(sentAt)];
}

/** Words that hold their room and are neither seen nor read. */
const Room = ({ words, className }: { words: readonly string[]; className?: string | undefined }) => (
  <>{words.map((w) => <span key={w} className={cx(s.room, className)} data-room={w} aria-hidden="true" />)}</>
);

export function ComputerWait({ form, name, wait, action, leaving = false, onLeft, className }: ComputerWaitProps) {
  const { t, title: titleOf } = useWaitWords(name);
  const tk = useStrings(kitStrings);
  const tr = useStrings(restartStrings);
  const { step, starts } = wait;
  const on = waitGoesOn(step);
  const [waited, gone] = useSeconds(wait.since, wait.sentAt, on);
  const title = titleOf(step, wait.current, starts);
  // In the one line of a phone a long name is cut, never what happens: some languages say that after the name. The whole name is read.
  const letters = [...name], cut = useWaitWords(letters.length > SHORT_NAME ? `${letters.slice(0, SHORT_NAME - 1).join('')}…` : name).title;
  const shown = form === 'short' ? cut(step, wait.current, starts) : title;
  const acts = action !== undefined && action !== null && action !== false;
  // "You can cancel" is said only beside Cancel.
  const line = lineOf(wait, waited, gone, acts, t);
  const clock = !on || waited === null ? null : waited < 60 ? t('seconds', { n: waited }) : t('minutes', { m: Math.floor(waited / 60), n: waited % 60 });
  // The longest the clock gets, in this language: the title leaves it that much from the start.
  const room = { '--clock': `${widthOf(t('minutes', { m: 10, n: 59 }))}ch` } as CSSProperties;

  // Said once per step. The words come after the region itself stands, so that the first step is heard as well.
  const [said, setSaid] = useState('');
  const words = useRef('');
  useEffect(() => { words.current = on ? title : `${title}. ${line}`; });
  const own = useId(), of = wait.of ?? own;
  useEffect(() => {
    // Another form of the same wait has said this already (the card gave way to the row, or something lay over it for a while).
    const what = `${step} ${wait.since ?? ''}`;
    if (told.get(of) === what) return;
    told.set(of, what);
    setSaid(words.current);
  }, [of, step, wait.since]);

  const root = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null), inside = useRef(false);
  // The box goes while the keyboard is in it (Cancel was pressed, or another form takes its place): it goes on where the box stood.
  useLayoutEffect(() => {
    const el = root.current;
    return () => {
      if (!el?.contains(document.activeElement)) return;
      // Where it stood: in its parent, and, as a whole line of a list can be exchanged, in the few around that one.
      const places: { readonly at: Element; readonly was: Element; readonly nth: number; readonly others: ReadonlySet<Element> }[] = [];
      for (let x: Element = el; x.parentElement && places.length < 4; x = x.parentElement) {
        const all = [...x.parentElement.children];
        places.push({ at: x.parentElement, was: x, nth: all.indexOf(x), others: new Set(all.filter((y) => y !== x)) });
      }
      setTimeout(() => {
        if (document.activeElement && document.activeElement !== document.body) return;
        // Another form of the same computer's wait first, never another computer's.
        const other = [...document.querySelectorAll<HTMLElement>('[data-computer-wait]')].find((x) => x.dataset.of === of && !x.closest('[inert], [hidden]'));
        // Only where something was exchanged. What stood beside it and only moved up belongs to something else (the next computer's line),
        // and so does what else is in a list or a page that stayed.
        // Fewer than before: the line went, and what stands there now can be the next computer's, drawn anew.
        const ways = places.filter((p) => p.at.isConnected && !p.was.isConnected && p.at.children.length > p.others.size).map((p) => p.at.children[p.nth]).filter((x) => x && !places.some((p) => p.others.has(x)));
        const next = ways.map((x) => x?.querySelector<HTMLElement>('[data-act] :is(button, a[href])') ?? x?.querySelector<HTMLElement>('button:not([disabled]), a[href]')).find((x) => x);
        (other?.querySelector<HTMLElement>('[role="group"]') ?? next ?? document.querySelector<HTMLElement>('h1[data-hub-title]'))?.focus({ preventScroll: true });
      }, 50);
    };
  }, [of]);
  const pressed = wait.since !== null;
  // The press came from a button, or from a question, that is gone: the keyboard would be at the top of the page, or, from a line of a
  // list, on the page's heading.
  // Only right after the press: who comes to the page later starts at its heading.
  const pressedAt = useRef(wait.since);
  useEffect(() => { pressedAt.current = wait.since; });
  useEffect(() => {
    if (!pressed) return undefined;
    const take = (): void => {
      const at = document.activeElement;
      if (Date.now() - (pressedAt.current ?? 0) < FRESH_MS && (!at || at === document.body || (form === 'line' && at.tagName === 'H1'))) body.current?.focus({ preventScroll: true });
    };
    const timers = [setTimeout(take, 50), setTimeout(take, 400)];
    return () => { for (const t of timers) clearTimeout(t); };
  }, [pressed, form]);
  useLayoutEffect(() => {
    if (!acts && inside.current) { inside.current = false; body.current?.focus({ preventScroll: true }); }
  }, [acts]);

  const left = useRef(onLeft);
  useEffect(() => { left.current = onLeft; });
  useEffect(() => {
    if (!leaving) return undefined;
    // A card alone in its place closes together with that place: the gap around it goes too.
    const own = root.current, around = own?.parentElement;
    const el = form === 'block' && around?.children.length === 1 ? around : own, gap =el?.parentElement ? Number.parseFloat(getComputedStyle(el.parentElement).rowGap) || 0 : 0;
    if (!el?.animate || motionOff()) { left.current?.(); return undefined; }
    const goes = el.animate([
      { blockSize: `${el.offsetHeight}px`, opacity: 1, overflow: 'hidden' },
      { blockSize: `${el.offsetHeight}px`, opacity: 0, overflow: 'hidden', offset: 0.45 },
      { blockSize: 0, minBlockSize: 0, marginBlockEnd: `${-gap}px`, opacity: 0, overflow: 'hidden' },
    ], { duration: LEAVE_MS, easing: 'ease-out', fill: 'forwards' });
    // By the clock and not by the animation's own end, which a page that is not drawn never reaches.
    const over = setTimeout(() => left.current?.(), LEAVE_MS);
    goes.finished.catch(() => undefined);
    return () => { clearTimeout(over); goes.cancel(); };
  }, [leaving, form]);

  const at = (WAIT_STEPS as readonly string[]).indexOf(step);
  const passed = waitPassed(wait);
  const brief = form === 'short', small = brief || form === 'row' || form === 'line';
  // There can be two ways out (Check again, Open Computers): side by side, or under each other.
  const ways = acts && <span className={s.ways} data-act="">{action}</span>;
  const head = (
    <span className={s.head} style={room}>
      <span className={s.now}>
        <span className={s.title}>{shown}</span>
        {clock !== null && <span className={s.time} aria-hidden="true">{clock}</span>}
      </span>
      {!brief && <Room words={WAIT_STEPS.map((x) => titleOf(x))} className={s.timed} />}
      {!brief && <Room words={[...ENDS.map((x) => titleOf(x)), titleOf('done', false)]} className={s.title} />}
    </span>
  );
  const inner = (
    <div
      ref={body} className={s.body} data-form={form} data-phase={step} role="group" aria-label={title} tabIndex={-1}
      onFocus={(e) => { inside.current = e.target !== e.currentTarget; }} onBlur={() => { inside.current = false; }}
    >
      <span className={SR_ONLY} role="status">{said}</span>
      <div className={s.art}><ComputerWaitArt step={step} small={small} /></div>
      {form !== 'block' && head}
      <div className={brief ? SR_ONLY : s.mid}>
        {!starts && (
          <ol className={s.steps}>
            {WAIT_STEPS.map((k, i) => (
              <li key={k} aria-current={i === at ? 'step' : undefined} data-passed={i < passed ? '' : undefined} data-stopped={!on && step !== 'done' && i === passed ? '' : undefined}>
                <span className={s.point} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" focusable="false"><path d="m2 7 3.3 3.3L12 3.6" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" /></svg>
                </span>
                <span className={s.label} data-room={t(`step.${k}`)}><span>{t(`step.${k}`)}{i < passed && <span className={SR_ONLY}> {t('step.done')}</span>}</span></span>
              </li>
            ))}
          </ol>
        )}
        {form === 'block' && <div className={s.act}>{ways}</div>}
      </div>
      <p className={brief && (on || step === 'done') ? SR_ONLY : s.note}><span>{line}</span><Room words={brief ? [] : [...new Set([...WAIT_LINES.map((k) => t(`line.${k}`)), ...(wait.lines ?? [])])]} /></p>
      {(small || form === 'page') && <div className={s.act}>{ways}<Room words={brief ? [] : [tk('action.cancel'), tk('action.retry'), tr('again')]} className={s.actRoom} /></div>}
    </div>
  );
  return (
    <div ref={root} className={cx(s.wait, className)} data-computer-wait={form} data-of={of} inert={leaving}>
      {form === 'block' ? <Area title={title} name={title} signed={head}>{inner}</Area> : inner}
    </div>
  );
}
