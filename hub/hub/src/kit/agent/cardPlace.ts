// cardPlace: where a log puts a card that waits for the person, when the card arrives, when its page opens and when Show asks for
// it. What is asked is read before the buttons that answer it: a log at its end showed "Allow once" of a tall card with the command
// it allows above the edge. A card the log's end shows whole is not placed: the log follows its end as ever.
// Used by the agent transcript (SessionView.tsx, ConversationView.tsx) and the Bots page's thread (pages/bots/parts/activityScroll.ts).
// The rule itself is cardPlace.pure.ts; here stands what reads the page. The terminal has its own (cardPlace.term.ts).
import { cardPlace, type Span } from './cardPlace.pure';
import { takesText } from './takesText';

export { CARD_GAP, cardPlace } from './cardPlace.pure';

/** How long after a change of its width a log is still laid out anew.
 *  The AI chat takes back a wheel tick during this time, and the reader is free to scroll right after it. */
const SETTLE_MS = 300;

/** At a new width browsers cut the place to ends that are gone again before the log is told (Safari several in a row).
 *  Remember whether the log stood at its own place before the first cut, whichever comes first, scroll or resize. */
export function cardSettles() {
  let width = 0, until = 0, held = false;
  return (el: HTMLElement, stood: boolean) => {
    const next = el.clientWidth;
    if (next !== width) {
      until = width ? performance.now() + SETTLE_MS : 0;
      width = next;
      held = stood;
    }
    return held && performance.now() < until;
  };
}

/** Whether the person is writing on this card. */
export function writingInCard(card: HTMLElement): boolean {
  const field = card.ownerDocument.activeElement;
  if (!field || !card.contains(field)) return false;
  if (field.matches('select') || (field instanceof HTMLInputElement && ['range', 'color', 'file', 'reset', 'image'].includes(field.type))) return false;
  return field.matches('[role="textbox"]') || takesText(field);
}

interface CardControl { field: Element; top: number; inView: boolean; expanded: string | null; keep: boolean; behind: boolean }

// The first value can be a saved draft. Keep it through scrolls and changes of focus.
const firstValue = new WeakMap<Element, string>();

/** Pass null on focus or scroll to learn the reader's place. On a layout change keep it, within the room left. */
export function keepCardControl(log: HTMLElement, card: HTMLElement, was: CardControl | null, last: Element, answers: boolean, visible?: Span): CardControl | null {
  const active = card.ownerDocument.activeElement;
  // On arrival the card itself takes focus. Only a button or a writing field takes precedence over the answers.
  const button = active && card.contains(active) && active.matches('button, [role="button"]');
  const focused = button || writingInCard(card) ? active : null;
  const pair = !focused && answers ? answerButtons(card) : null;
  const field = focused ?? pair?.allow;
  if (!field) return null;
  const writing = !button && !pair;
  let typed = false;
  if (writing) {
    const value = field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement ? field.value : field.textContent ?? '';
    if (!firstValue.has(field)) firstValue.set(field, value);
    typed = value !== firstValue.get(field);
  }
  const box = log === log.ownerDocument.scrollingElement ? 0 : log.getBoundingClientRect().top + log.clientTop;
  const { top, bottom } = visible ?? { top: box, bottom: box + log.clientHeight };
  // Remember Allow once, but leave room for both buttons even if their edges differ.
  const bounds = () => {
    const r = field.getBoundingClientRect();
    const deny = pair?.deny.getBoundingClientRect();
    const row = deny ? answerSpan(r, deny) : r;
    const height = deny && (!r.height || !deny.height) ? 0 : row.bottom - row.top;
    return { top: row.top, bottom: row.bottom, height, at: r.top };
  };
  let r = bounds();
  if (pair && !r.height) return null;
  // Opening a fold moves its own button. Leave the newly revealed text in view.
  const expanded = field.getAttribute('aria-expanded');
  const previous = was?.field === field && was.expanded === expanded ? was : null;
  if (previous?.inView) {
    let shift = r.at - box - previous.top;
    if (r.height <= bottom - top) {
      // Round towards the inside at either edge.
      shift = Math.max(Math.ceil(r.bottom - bottom), Math.min(shift, Math.floor(r.top - top)));
    }
    if (shift) {
      log.scrollTop += shift;
      r = bounds();
    }
  }
  const inView = r.height > 0 && r.top >= top && (r.height > bottom - top ? writing && r.top < bottom : r.bottom <= bottom);
  if (pair && !inView) return null;
  // A question can give focus to its unseen answer. Only a changed answer holds the reader there.
  const keep = (previous?.inView ?? inView) || typed;
  let behind = false;
  for (let row = last.nextElementSibling; row; row = row.nextElementSibling) {
    // The Bot's status line has its own jump button when it has something to say.
    if (row.hasAttribute('data-line-slot')) continue;
    const b = row.getBoundingClientRect();
    if (b.height && b.bottom > bottom) { behind = true; break; }
  }
  return { field, top: r.at - box, inView, expanded, keep, behind };
}

function answerButtons(card: HTMLElement) {
  const allow = card.querySelector('button[aria-keyshortcuts="Y"]');
  const deny = card.querySelector('button[aria-keyshortcuts="N"]');
  return allow && deny ? { allow, deny } : null;
}

function answerSpan(y: DOMRect, n: DOMRect): Span {
  return { top: Math.min(y.top, n.top), bottom: Math.max(y.bottom, n.bottom) };
}

function answerRow(card: HTMLElement): Span | undefined {
  const pair = answerButtons(card);
  if (!pair || (pair.allow.closest('[data-ask-gate]') ?? card).clientWidth >= 600) return undefined;
  return answerSpan(pair.allow.getBoundingClientRect(), pair.deny.getBoundingClientRect());
}

/** Where "Allow once" and "Deny" end, from `top`, on a narrow card (a phone), where they share a row. Undefined on a wide one and for a
 *  question with choices, which has neither: those are placed without it. */
export function answerEdge(card: HTMLElement, top: number): number | undefined {
  const row = answerRow(card);
  return row && row.bottom - top;
}

/** A line of the card normally suffices. While writing or in a low window, Show stays until both phone answers are whole. */
export function answersSeen(card: HTMLElement, space: Span, writing: boolean, height: number): boolean {
  if (!writing && height >= 480) return true;
  const row = answerRow(card);
  return !row || (row.top >= space.top && row.bottom <= space.bottom);
}

/** A press can blur the message field before the button gets its click. Keep Show and the answers in place through that press. */
export function watchCardInput(measure: () => void, pressed: { current: boolean }): () => void {
  const field = (e: FocusEvent) => {
    if (e.target instanceof Element && e.target.closest('[data-composer-lane], [data-say-dock] textarea')) measure();
  };
  let frame = 0;
  const down = (e: PointerEvent) => {
    if (!e.isPrimary || !(e.target instanceof Element) || !e.target.closest('[data-ask-gate] button, [data-needs-bar] button')) return;
    if (frame) cancelAnimationFrame(frame);
    pressed.current = true;
  };
  const up = (e: PointerEvent) => {
    if (!e.isPrimary || !pressed.current) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      pressed.current = false;
      measure();
    });
  };
  document.addEventListener('focusin', field);
  document.addEventListener('focusout', field);
  document.addEventListener('pointerdown', down, true);
  document.addEventListener('pointerup', up, true);
  document.addEventListener('pointercancel', up, true);
  return () => {
    document.removeEventListener('focusin', field);
    document.removeEventListener('focusout', field);
    document.removeEventListener('pointerdown', down, true);
    document.removeEventListener('pointerup', up, true);
    document.removeEventListener('pointercancel', up, true);
    if (frame) cancelAnimationFrame(frame);
    pressed.current = false;
  };
}

/** cardPlace for a card drawn in a log that scrolls by itself. */
export function cardPlaceIn(log: HTMLElement, card: HTMLElement): number | null {
  const a = log.getBoundingClientRect();
  const b = card.getBoundingClientRect();
  const heading = card.querySelector('h3')?.getBoundingClientRect();
  return cardPlace({ top: b.top - a.top - log.clientTop + log.scrollTop, height: b.height, room: log.clientHeight, end: log.scrollHeight - log.clientHeight,
    answers: answerEdge(card, b.top), asked: heading && heading.top - b.top });
}

/** Show, from outside the log: cardPlace for a card taller than its log, else the nearest place that shows it whole. */
export function bringCard(log: HTMLElement | null, card: HTMLElement): void {
  const at = log && card.getBoundingClientRect().height > log.clientHeight ? cardPlaceIn(log, card) : null;
  if (log && at !== null) log.scrollTop = at;
  else card.scrollIntoView?.({ block: 'nearest' });
}
