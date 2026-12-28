// TaskReport: what a task wrote when it ended, readable where it stands. Its words are drawn as the Bot's answers are (the kit
// Prose: markdown as React text, never HTML, no picture loaded from outside, links by the same rules), a little quieter.
//
// Contract, in plain words:
//   - Folded to about five lines with a soft end; "Show all" and "Show less" open and fold it in place. A short report has no such
//     button. The whole text stays in the page either way (a screen reader has all of it). The keyboard moved to a link or a
//     button under the fold opens it: the focus is never on something that cannot be seen.
//   - Opening never moves what is being read (ReportPlace: the log stops following its end for it), and an opened report stays
//     open (taskReport.open.ts).
//   - "Open task" is a real link to the task's own conversation, so a middle click or Ctrl/Cmd and a click open a browser tab, as
//     does the small sign beside it. With no way to the task (`href` null) neither is there.
//   - Copy writes the whole report as markdown, with the keys hidden that the page hides.
//   - A report the agent itself cut says so at its end.
// The report is outside text: taskReport.pure.ts hides keys in it before anything is drawn. The terminal draws the same words with
// a key of its own (TaskReport.term.tsx).
import { CopyButton, LinkButton, Prose, Row, RowNote, StatusPill, TextButton, Tooltip, useStrings } from '@kit';
import { useContext, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type RefObject } from 'react';
import { ReportPlace, useReportOpen } from './taskReport.open';
import { copyOf, FOLD_LINES, looksLong, type Report, type ReportState } from './taskReport.pure';
import strings from './TaskReport.strings.en.json';
import s from './taskReport.module.css';

export interface TaskReportProps {
  report: Report;
  /** Names the report among all others: what stays open is kept by it. */
  id: string;
  /** Its place in the log, for the terminal's key (the newest report has it). */
  at?: number;
  /** The task's title, for the buttons' names. */
  title: string | null;
  /** The task's own conversation; null when it cannot be opened from here. */
  href: string | null;
  /** The Messages tab in a browser: the kit's reading presentation. */
  reading?: boolean;
  /** Says how the task ended above the words, in a place with no head that says it. */
  ending?: boolean;
}

/** `long`: the words take more than one line past the fold, over the report's whole width. `beside`: they are short, and still
 *  are with Copy at the end of their first line. */
interface Shape { long: boolean; beside: boolean }

/**
 * The shape for the sizes there are now, read from both ways the words can stand (taskReport.module.css, `data-beside`); null
 * where nothing is laid out. Copy beside the words makes them narrower, and so maybe longer than the fold. Judged from the one
 * way they are drawn in, that goes round without end (too long beside Copy, short without it, beside it again), and a memory
 * that stops it can keep a shape the sizes no longer ask for. So both are tried in one step, the drawn one is put back before
 * anything is painted, and the same sizes always give the same shape. The report's own height is held meanwhile: a log that
 * follows its end would be cut by the lower one and lose its place.
 */
function shapeOf(report: HTMLElement, words: HTMLElement, may: boolean): Shape | null {
  const line = Number.parseFloat(getComputedStyle(words).lineHeight);
  const height = () => words.getBoundingClientRect().height;
  if (!(line > 0) || !(height() > 0)) return null;
  const over = () => height() > (FOLD_LINES + 1) * line + 1;
  if (!may) return { long: over(), beside: false };
  const drawn = report.hasAttribute('data-beside');
  report.style.blockSize = `${report.getBoundingClientRect().height}px`;
  report.style.overflow = 'clip';
  report.toggleAttribute('data-beside', false);
  const long = over();
  report.toggleAttribute('data-beside', !long);
  const beside = !long && !over();
  report.toggleAttribute('data-beside', drawn);
  report.style.removeProperty('block-size');
  report.style.removeProperty('overflow');
  return { long, beside };
}

/** The report's shape, measured again whenever a size it depends on changes: its width, its words' type, Copy. A guess from
 *  the text until something is laid out. `may`: nothing but Copy stands in its foot. */
function useShape(refs: { report: RefObject<HTMLDivElement | null>; words: RefObject<HTMLDivElement | null>; foot: RefObject<HTMLDivElement | null> }, body: string, may: boolean): Shape {
  const { report, words, foot } = refs;
  const [seen, setSeen] = useState<(Shape & { body: string }) | null>(null);
  const known = seen?.body === body ? seen : null;
  const long = known ? known.long : looksLong(body);
  useLayoutEffect(() => {
    const whole = report.current;
    const text = words.current;
    if (!whole || !text) return undefined;
    const measure = () => {
      const now = shapeOf(whole, text, may);
      // Hidden, it has no sizes: it keeps the shape it had.
      if (now) setSeen((was) => (was && was.body === body && was.long === now.long && was.beside === now.beside ? was : { ...now, body }));
    };
    measure();
    // A font can change what fits beside Copy and leave every size as it is.
    const fonts: FontFaceSet | undefined = document.fonts;
    fonts?.addEventListener?.('loadingdone', measure);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    for (const el of [whole, text, foot.current]) if (el) ro?.observe(el);
    return () => {
      fonts?.removeEventListener?.('loadingdone', measure);
      ro?.disconnect();
    };
  }, [report, words, foot, body, may]);
  return { long, beside: may && (known ? known.beside : !long) };
}

/** How the task ended, as one small word: in the row's head, or above the report where no head says it. Muted, and a failed one
 *  in the danger ink. */
export function ReportEnding({ state }: { state: ReportState }) {
  const t = useStrings(strings);
  return state === 'failed' ? <StatusPill plain tone="danger">{t('report.failed')}</StatusPill> : <StatusPill quiet>{t(`report.${state}`)}</StatusPill>;
}

export function TaskReport({ report, id, title, href, reading = false, ending = false }: TaskReportProps) {
  const t = useStrings(strings);
  const [open, setOpen] = useReportOpen(id);
  const keepPlace = useContext(ReportPlace);
  const words = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const wordsId = useId();
  const copied = useMemo(() => copyOf(report), [report]);
  const whole = useRef<HTMLDivElement>(null);
  // A short report with nothing but its Copy has it beside its words, not on a line of its own.
  const { long, beside } = useShape({ report: whole, words, foot }, report.body, !href && !report.cut);
  const folded = long && !open;
  // The buttons' names say whose they are: a thread holds several reports. Each starts with the words it shows.
  const named = <K extends 'report.showAll' | 'report.showLess' | 'report.open' | 'report.newTab'>(key: K) => (title ? t(`${key}One`, { title }) : t(key));
  const toggle = () => keepPlace(() => setOpen(!open), open ? foot.current : null);
  const reveal = (e: FocusEvent<HTMLDivElement>) => {
    if (folded && e.target.getBoundingClientRect().bottom > e.currentTarget.getBoundingClientRect().bottom + 1) keepPlace(() => setOpen(true));
  };
  return (
    <div ref={whole} className={s.report} data-task-report="" data-reading={reading ? '' : undefined} data-beside={beside ? '' : undefined} data-ending={ending && report.state ? report.state : undefined}>
      {ending && report.state && <ReportEnding state={report.state} />}
      {report.body !== '' && (
        <div className={s.fold} data-report-words="" data-folded={folded ? '' : undefined} style={{ '--report-lines': FOLD_LINES } as CSSProperties} onFocus={reveal}>
          <div ref={words} id={wordsId} className={s.words} dir={reading ? undefined : 'auto'}>
            <Prose text={report.body} presentation={reading ? 'reply' : undefined} />
          </div>
        </div>
      )}
      {(report.body !== '' || href) && (
        <div ref={foot} className={s.foot}>
          <Row gap={2} wrap>
            {report.cut && !folded && <RowNote>{t(href ? 'report.cutOpen' : 'report.cut')}</RowNote>}
            {long && (
              <TextButton aria-expanded={open} aria-controls={wordsId} aria-label={named(open ? 'report.showLess' : 'report.showAll')} onPress={toggle}>
                {t(open ? 'report.showLess' : 'report.showAll')}
              </TextButton>
            )}
            {href && (
              <Row gap={0}>
                <LinkButton href={href} size="sm" variant="ghost" aria-label={named('report.open')}>{t('report.open')}</LinkButton>
                <Tooltip content={t('report.newTab')}>
                  <LinkButton href={href} target="_blank" rel="noopener" size="sm" variant="ghost" icon="external" aria-label={named('report.newTab')} />
                </Tooltip>
              </Row>
            )}
            {report.body !== '' && <CopyButton text={copied} label={t('report.copy')} />}
          </Row>
        </div>
      )}
    </div>
  );
}
