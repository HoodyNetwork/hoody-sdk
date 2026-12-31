// The shape of the task reports of a page, measured together. Every reading of a size after a change makes the browser lay out the whole
// page, and a report has to be tried in two ways. Each on its own, a chat with a hundred reports laid out its whole length hundreds of
// times as it opened. Here all reports are changed first and read then: three layouts for all of them.
import { useLayoutEffect, useState, type RefObject } from 'react';
import { FOLD_LINES, looksLong } from './taskReport.pure';

/** `long`: the words take more than one line past the fold, over the report's whole width. `beside`: they are short, and still
 *  are with Copy at the end of their first line. */
export interface Shape { long: boolean; beside: boolean }

/** `may`: nothing but Copy stands in its foot. */
interface Asked { report: HTMLElement; words: HTMLElement; may: boolean; tell: (now: Shape) => void; /** Asks for a pass. */ ask: () => void }

/**
 * The shapes for the sizes there are now, read from both ways the words can stand (taskReport.module.css, `data-beside`); none
 * where nothing is laid out. Copy beside the words makes them narrower, and so maybe longer than the fold. Judged from the one
 * way they are drawn in, that goes round without end (too long beside Copy, short without it, beside it again), and a memory
 * that stops it can keep a shape the sizes no longer ask for. So both are tried in one step, the drawn one is put back before
 * anything is painted, and the same sizes always give the same shape. The report's own height is held meanwhile: a log that
 * follows its end would be cut by the lower one and lose its place.
 */
export function measureAll(asked: Iterable<Asked>): void {
  const high = (el: HTMLElement) => el.getBoundingClientRect().height;
  // As they are drawn. (Reading only: one layout.)
  const all = [...asked].flatMap((a) => {
    const line = Number.parseFloat(getComputedStyle(a.words).lineHeight), now = high(a.words);
    // Hidden, it has no sizes: it keeps the shape it had.
    return line > 0 && now > 0 ? [{ ...a, most: (FOLD_LINES + 1) * line + 1, now, held: high(a.report), drawn: a.report.hasAttribute('data-beside'), long: false, beside: false }] : [];
  });
  const tried = all.filter((a) => a.may);
  for (const a of all) if (!a.may) a.long = a.now > a.most;
  try {
    for (const { report, held } of tried) {
      report.style.blockSize = `${held}px`;
      report.style.overflow = 'clip';
      report.toggleAttribute('data-beside', false);
    }
    for (const a of tried) a.long = high(a.words) > a.most;
    const short = tried.filter((a) => !a.long);
    for (const { report } of short) report.toggleAttribute('data-beside', true);
    for (const a of short) a.beside = high(a.words) <= a.most;
  } finally {
    for (const { report, drawn } of tried) {
      report.toggleAttribute('data-beside', drawn);
      report.style.removeProperty('block-size');
      report.style.removeProperty('overflow');
    }
  }
  for (const { tell, long, beside } of all) tell({ long, beside });
}

/** Every report on the page. */
const here = new Set<Asked>();
/** Those drawn just now: measured together in the pass the first of them asks for, before anything is painted. */
const fresh = new Set<Asked>();
/** The one that asked for that pass. */
let asker: Asked | null = null;
let sizes: ResizeObserver | null = null;
const owners = new Map<Element, Asked>();
const measureHere = () => measureAll(here);

function join(a: Asked, parts: readonly Element[]): () => void {
  if (here.size === 0) {
    // A font can change what fits beside Copy and leave every size as it is.
    (document.fonts as FontFaceSet | undefined)?.addEventListener?.('loadingdone', measureHere);
    sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver((changed?: readonly ResizeObserverEntry[]) => {
      measureAll(changed?.length ? new Set(changed.flatMap((c) => owners.get(c.target) ?? [])) : here);
    });
  }
  here.add(a);
  fresh.add(a);
  for (const el of parts) { owners.set(el, a); sizes?.observe(el); }
  return () => {
    here.delete(a);
    fresh.delete(a);
    // It goes before its pass: another one that waits asks for it.
    if (asker === a) { asker = [...fresh][0] ?? null; asker?.ask(); }
    for (const el of parts) { if (owners.get(el) === a) owners.delete(el); sizes?.unobserve(el); }
    if (here.size > 0) return;
    (document.fonts as FontFaceSet | undefined)?.removeEventListener?.('loadingdone', measureHere);
    sizes?.disconnect();
    sizes = null;
  };
}

/** The report's shape, measured again whenever a size it depends on changes: its width, its words' type, Copy. A guess from
 *  the text until something is laid out. */
export function useShape(refs: { report: RefObject<HTMLDivElement | null>; words: RefObject<HTMLDivElement | null>; foot: RefObject<HTMLDivElement | null> }, body: string, may: boolean): Shape {
  const { report, words, foot } = refs;
  const [seen, setSeen] = useState<(Shape & { body: string }) | null>(null);
  const [pass, setPass] = useState(0);
  const known = seen?.body === body ? seen : null;
  const long = known ? known.long : looksLong(body);
  useLayoutEffect(() => {
    const whole = report.current, text = words.current;
    if (!whole || !text) return undefined;
    const me: Asked = {
      report: whole, words: text, may,
      tell: (now) => setSeen((was) => (was && was.body === body && was.long === now.long && was.beside === now.beside ? was : { ...now, body })),
      ask: () => setPass((n) => n + 1),
    };
    // The others drawn in this step are not there yet: the pass comes right after them.
    if (!asker) { asker = me; me.ask(); }
    return join(me, [whole, text, foot.current].filter((el) => el !== null));
  }, [report, words, foot, body, may]);
  useLayoutEffect(() => {
    if (pass === 0) return;
    const now = [...fresh];
    fresh.clear();
    asker = null;
    measureAll(now);
  }, [pass]);
  return { long, beside: may && (known ? known.beside : !long) };
}
