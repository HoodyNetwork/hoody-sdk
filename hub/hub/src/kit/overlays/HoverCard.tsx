// HoverCard: a few facts about what its words name, for whoever stops there: a Bot at its message, a message's time, the server
// behind an address. Facts a person may want and can do without: they stand elsewhere too, or the control is described by them
// for a screen reader (the caller's part), so the card itself is hidden from one. A control's name or shortcut is a Tooltip, the
// meaning of a word is an InfoTip, and what must be read stands on the page.
//   One rule for every card:
//   - It opens when the pointer rests on the words, or the keyboard's focus stays on the link or button in them. A finger opens
//     none, and the words take no Tab stop for it.
//   - It stays while the pointer is on the words or in the card, or the focus is in them. Only one stands, and a pointer
//     passing over other words never takes away the card of what has the focus.
//   - It covers neither its words nor a control near them, and stays inside the box that scrolls them (hoverPlace.ts).
//   - It goes at the first scroll, Escape or press, when its words move or go, and when it grows and finds no place any more.
//     Until the pointer or the focus comes again it stays away. An open card takes its Escape for itself, also in a dialog or a
//     menu: the next one is theirs.
// `card` is called only while the card is open; null: the words have none now, and are the same elements all the while. HoverCardBody is the one look of a card: a name, its state, a line of what it
// is for and a few facts. It holds nothing to press.
import { type PointerEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getInteractionModality } from 'react-aria/private/interactions/useFocusVisible';
import { createPortal } from 'react-dom';
import { type Box, around, common, placeCard } from './hoverPlace';
import { useCloseOnContextEnd } from './shared';
import s from './HoverCard.module.css';

/** The pointer or the focus rests this long before a card opens. */
const REST_MS = 500;
/** A card waits this long after the pointer left: time enough to cross the gap into it. */
const LEAVE_MS = 250;
/** A tremble of the hand is no move. */
const STILL_PX = 3;
/** The room to the edge of the box that scrolls, in px. */
const EDGE = 4;
const CONTROLS = 'button, a[href], input, textarea, select, [role="button"], [role="link"], [role="tab"]';
/** A control in a row that is faded out or hidden blocks no card. Asked of what holds it: a checkbox's own input is always unseen,
 *  and the box drawn in its place is not. A holder without a box of its own (`display: contents`, the words of another card) can
 *  only answer "unseen", so the next one up is asked. */
const seen = (c: Element): boolean => {
  let holder = c.parentElement;
  while (holder && getComputedStyle(holder).display === 'contents') holder = holder.parentElement;
  return holder?.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) !== false;
};

export interface HoverCardProps {
  /** The card, a HoverCardBody. Called only while it is open. null: there is none now; what is certain can still come or go. */
  card: (() => ReactNode) | null;
  /** The words, or one link or button. */
  children: ReactNode;
  /** The id of a text that says the same facts: the link or button is described by it, from the start and not only while the
   *  card stands. */
  describedBy?: string;
}

/** The one card that stands, and whether the focus holds it. */
interface Standing { end: () => void; held: () => boolean }
const stage: { now: Standing | null } = { now: null };

/** The box of the words: each part by its own box, so a text only a screen reader gets (it stands inside a part, clipped to
 *  nothing) does not count. */
const boxOf = (el: Element): Box => {
  const parts = [...el.childNodes].map((part): Box & { width: number } => {
    if (part instanceof Element) return part.getBoundingClientRect();
    const range = document.createRange();
    range.selectNode(part);
    return range.getBoundingClientRect();
  }).filter((r) => r.width > 0);
  return parts.length > 0 ? parts.reduce<Box>(around, parts[0]!) : el.getBoundingClientRect();
};
/** The part of the page the words scroll in, as it is on screen: nothing outside it is ever covered. */
function areaOf(words: Element): { area: Box; scroller: Element } {
  const page: Box = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
  let box = words.parentElement;
  while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  const seen = box ? common(page, box.getBoundingClientRect()) : page;
  return { area: { left: seen.left + EDGE, top: seen.top + EDGE, right: seen.right - EDGE, bottom: seen.bottom - EDGE }, scroller: box ?? document.body };
}

/** Facts about what the words name, on hover and on keyboard focus. */
export function HoverCard({ card, children, describedBy }: HoverCardProps) {
  const words = useRef<HTMLSpanElement>(null);
  const [phase, setPhase] = useState<'away' | 'rests' | 'open'>('away');
  const pop = useRef<HTMLDivElement>(null);
  const at = useRef<{ x: number; y: number } | null>(null);
  const resting = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const leaving = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** It went by itself or was sent away: this visit opens nothing more. */
  const done = useRef(false);
  /** The focus in the words came by the keyboard. A press focuses its button too, and holds no card. */
  const keyed = useRef(false);
  const held = () => keyed.current && words.current?.contains(document.activeElement) === true;
  const me = useRef<Standing>({ end: () => end(), held });

  const end = (visitOver = false) => {
    clearTimeout(resting.current);
    clearTimeout(leaving.current);
    if (stage.now === me.current) stage.now = null;
    done.current = !visitOver;
    setPhase('away');
  };
  const open = () => {
    const el = words.current;
    // Drawn again meanwhile, or the page moved under a pointer that lies still: nobody rests here any more.
    if (!el?.isConnected || !(held() || el.matches(':hover'))) return end();
    if (stage.now && stage.now !== me.current) {
      if (stage.now.held() && !held()) return end();
      stage.now.end();
    }
    stage.now = me.current;
    setPhase('open');
  };
  const rest = () => {
    clearTimeout(resting.current);
    resting.current = setTimeout(open, REST_MS);
    setPhase('rests');
  };

  // The words get a card or lose it while they stand: who is on them with the keyboard already waits for it from now on.
  const has = card !== null;
  useEffect(() => {
    if (!has) end(true);
    else if (held()) rest();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `end`, `held` and `rest` act on refs alone
  }, [has]);

  // Waiting or open, the first scroll, press or Escape ends it.
  useEffect(() => {
    if (phase === 'away') return;
    const inCard = (e: Event) => e.target instanceof Node && pop.current?.contains(e.target) === true;
    const gone = (e: Event) => { if (!inCard(e)) end(); };
    // The keyboard's focus brings its link into view: that scroll costs nothing, the rest is counted from its end.
    const scrolled = (e: Event) => { if (phase === 'rests' && held()) rest(); else gone(e); };
    const key = (e: KeyboardEvent) => {
      // A word is being composed: its keys are the composing's (229: the browser says only that much).
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter' || e.key === ' ') end();
      if (e.key !== 'Escape') return;
      end();
      // One Escape, one layer: the card is the top one.
      if (phase === 'open') e.stopPropagation();
    };
    window.addEventListener('scroll', scrolled, true);
    window.addEventListener('pointerdown', gone, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('scroll', scrolled, true);
      window.removeEventListener('pointerdown', gone, true);
      window.removeEventListener('keydown', key, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `end` acts on refs alone
  }, [phase]);

  // Placed before it is painted, and again when its size changes (a task arrives): with the controls near it as they stand then.
  // Words that move (a reply grows over them) or go take their card along.
  useLayoutEffect(() => {
    const el = words.current;
    const box = pop.current;
    if (phase !== 'open' || !el || !box) return;
    const thing = boxOf(el);
    let size = '';
    const put = (): boolean => {
      const now = { width: box.offsetWidth, height: box.offsetHeight };
      if (size === `${now.width} ${now.height}`) return true;
      size = `${now.width} ${now.height}`;
      const { area, scroller } = areaOf(el);
      const near = [...scroller.querySelectorAll(CONTROLS)].filter((c) => !el.contains(c) && seen(c)).map((c) => c.getBoundingClientRect()).filter((r) => r.width > 0);
      // The page's direction, not the words' own: a Latin name in an Arabic page still stands at the right.
      const place = placeCard(thing, now, area, near, getComputedStyle(scroller).direction === 'rtl');
      box.style.visibility = place ? 'visible' : 'hidden';
      if (!place) { end(); return false; }
      box.style.left = `${place.left}px`;
      box.style.top = `${place.top}px`;
      return true;
    };
    if (!put()) return;
    const grown = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { put(); });
    grown?.observe(box);
    let frame = requestAnimationFrame(function look() {
      const now = boxOf(el);
      if (!el.isConnected || Math.abs(now.top - thing.top) > 1 || Math.abs(now.left - thing.left) > 1) end();
      else frame = requestAnimationFrame(look);
    });
    return () => { cancelAnimationFrame(frame); grown?.disconnect(); };
  }, [phase]);

  // Written on the control itself: a link that hides a computer's address takes no attribute from its caller. After every
  // commit, since the control's own may have come since; taken off again with the text it names.
  const wrote = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    if (!describedBy && !wrote.current) return;
    const control = words.current?.querySelector(CONTROLS);
    const had = control?.getAttribute('aria-describedby')?.split(' ').filter(Boolean) ?? [];
    const ids = [...had.filter((id) => id !== wrote.current && id !== describedBy), ...(describedBy ? [describedBy] : [])];
    wrote.current = describedBy;
    if (!control || ids.join(' ') === had.join(' ')) return;
    if (ids.length > 0) control.setAttribute('aria-describedby', ids.join(' '));
    else control.removeAttribute('aria-describedby');
  });

  useCloseOnContextEnd(phase !== 'away', end);
  useEffect(() => () => {
    clearTimeout(resting.current);
    clearTimeout(leaving.current);
    if (stage.now === me.current) stage.now = null;
  }, []);

  // A new visit of the pointer, also where the focus still rests on a control whose card was sent away. Back in time, the card
  // that was about to go stays.
  const onPointerEnter = () => {
    clearTimeout(leaving.current);
    done.current = false;
  };
  const onPointerMove = (e: PointerEvent) => {
    clearTimeout(leaving.current);
    if (!has || e.pointerType === 'touch' || e.buttons !== 0 || done.current || phase === 'open') return;
    // The page scrolled under a pointer that lies still: nobody pointed here.
    if (e.isTrusted && e.movementX === 0 && e.movementY === 0) return;
    if (at.current && Math.hypot(e.clientX - at.current.x, e.clientY - at.current.y) <= STILL_PX) return;
    at.current = { x: e.clientX, y: e.clientY };
    rest();
  };
  const onPointerLeave = () => {
    at.current = null;
    if (held()) return;
    if (phase === 'open') leaving.current = setTimeout(() => end(true), LEAVE_MS);
    else end(true);
  };
  const onFocus = () => {
    keyed.current = getInteractionModality() === 'keyboard';
    if (has && phase === 'away' && keyed.current) rest();
  };
  const onBlur = () => {
    keyed.current = false;
    if (phase !== 'open' || !(words.current?.matches(':hover') || pop.current?.matches(':hover'))) end(true);
  };

  return (
    <>
      <span ref={words} className={s.words} onPointerEnter={onPointerEnter} onPointerMove={onPointerMove} onPointerLeave={onPointerLeave} onFocus={onFocus} onBlur={onBlur}>{children}</span>
      {phase === 'open' && card && createPortal(
        // The mark of a layer of its own: a press in the card is no press outside the drawer its words stand in.
        <div ref={pop} className={s.pop} aria-hidden="true" data-hover-card="" data-react-aria-top-layer="true" onPointerEnter={() => clearTimeout(leaving.current)} onPointerLeave={onPointerLeave}>{card()}</div>,
        document.body,
      )}
    </>
  );
}

/** One fact: its name, small, and what is known. */
export interface HoverFact { label: string; value: ReactNode; note?: string }

export interface HoverCardBodyProps {
  /** The object's name, a date, an address in words: the first line. */
  title: string;
  /** Its state, at the end of the first line. */
  status?: ReactNode;
  /** One quiet line under the title: what it is for. Two lines at most are drawn. */
  about?: string;
  /** What it does at this moment, one line. */
  now?: string;
  /** The most useful first. What is not known is left out (null). */
  facts?: readonly (HoverFact | null)[];
}

/** The one look of a hover card. */
export function HoverCardBody({ title, status, about, now, facts = [] }: HoverCardBodyProps) {
  const known = facts.filter((f): f is HoverFact => f !== null);
  return (
    <>
      <div className={s.head}>
        <p className={s.title}><bdi>{title}</bdi></p>
        {status}
      </div>
      {about && <p className={s.about} dir="auto">{about}</p>}
      {now && <p className={s.now}>{now}</p>}
      {known.length > 0 && (
        <dl className={s.facts}>
          {known.map((f) => (
            <div key={f.label} className={s.fact}>
              <dt className={s.label}>{f.label}</dt>
              <dd className={s.value}>
                <bdi>{f.value}</bdi>
                {f.note && <span className={s.note}><bdi>{f.note}</bdi></span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}
