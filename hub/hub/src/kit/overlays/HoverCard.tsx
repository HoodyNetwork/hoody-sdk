// HoverCard: a few facts about what its words name, for whoever stops there: a Bot at its message, a message's time, the server
// behind an address. Facts a person may want and can do without: they stand elsewhere too, or the control is described by them
// for a screen reader (the caller's part), so the card itself is hidden from one. A control's name or shortcut is a Tooltip, the
// meaning of a word is an InfoTip, and what must be read stands on the page.
//   One rule for every card:
//   - It opens when the pointer rests on the words, or the keyboard's focus stays on the link or button in them. A finger opens
//     none, and the words take no Tab stop for it.
//   - It stays while the pointer is on the words or in the card, or the focus is in them. Only one stands, and a pointer
//     passing over other words never takes away the card of what has the focus.
//   - It covers neither its words nor a control near them, and stays inside the box that scrolls them (hoverPlace.ts). With
//     `over` it covers its words and their three dots alone not, and has the whole window. In a side panel (`data-card-panel`) it
//     stands beside the panel's line, on either side, before it covers the lines under it.
//   - It goes at the first scroll, Escape or press, when its words move or go, and when it grows and finds no place any more.
//     Until the pointer or the focus comes again it stays away. An open card takes its Escape for itself, also in a dialog or a
//     menu: the next one is theirs.
// `card` is called only while the card is open; null: the words have none now, and are the same elements all the while. HoverCardBody is the one look of a card: a head with the
// thing's own sign, its name and its state, then a line of what it is for and a few facts, each with its sign. Only a fact that
// names something with a page of its own is pressed (`href`): for the pointer alone, as the whole card; the keyboard has that way on the page.
// kit/thing's card, which has places to go to, takes the same head and facts (HoverCard.module.css).
import { type MouseEvent, type PointerEvent, type ReactElement, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getInteractionModality } from 'react-aria/private/interactions/useFocusVisible';
import { createPortal } from 'react-dom';
import { Link } from '../controls/Link';
import { hubFrame } from '../hubFrame';
import { PickFlag } from '../pick/PickFlag';
import { PixelSign, type PixelSignName } from '../PixelSign';
import { type Box, around, common, placeCard } from './hoverPlace';
import { standsOpen } from './openFrom';
import { useCloseOnContextEnd } from './shared';
import corner from './cutCorner.module.css';
import s from './HoverCard.module.css';

/** The pointer or the focus rests this long before a card opens. */
const REST_MS = 400;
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

/** Something of the words is drawn: a narrow list leaves them out, and then there is no place to put a card at. */
const drawn = (words: Element): boolean => (getComputedStyle(words).display !== 'contents' ? words.checkVisibility?.() !== false
  : [...words.childNodes].some((part) => (part instanceof Element ? drawn(part) : !!part.textContent?.trim() && seen(words))));

/** The control the words are a part of: the one around them (a link, a button, a table's row that opens), else the one laid over the whole tile they stand in (`data-front`). */
const controlAround = (words: Element | null): Element | null =>
  words?.parentElement?.closest(`${CONTROLS}, tr[tabindex]`) ?? words?.closest(':has(> [data-front])')?.querySelector(':scope > [data-front]') ?? null;

export interface HoverCardProps {
  /** The card, a HoverCardBody. Called only while it is open. null: there is none now; what is certain can still come or go. */
  card: ((end: () => void) => ReactNode) | null;
  /** The words, or one link or button. */
  children: ReactNode;
  /** The id of a text that says the same facts: the link or button is described by it, from the start and not only while the
   *  card stands. */
  describedBy?: string;
  /** The card may stand over the controls near its words: the name of a thing in a list full of links (kit/thing). */
  over?: boolean;
  /** The words are a part of a link or a button (a mailbox in the row of an email, the name on a tile): its keyboard focus opens the card, it is the one
   *  that `describedBy` describes, and a press in the card is no press on it. */
  within?: boolean;
  /** Under the words first, and beside them only where that has no room (hoverPlace.ts). */
  under?: boolean;
}

/** The one card that stands, and whether the focus holds it. */
interface Standing { end: () => void; held: () => boolean }
const stage: { now: Standing | null } = { now: null };
/** Those whose card stands or is about to. */
const coming = new Set<Standing>();
/** Sends away the card that stands and any that is about to come: a menu opens in its place. */
export const endHoverCard = (): void => { for (const x of [...coming]) x.end(); };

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
  const { left, right } = hubFrame();
  const page: Box = { left, top: 0, right, bottom: window.innerHeight };
  let box = words.parentElement;
  while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  const seen = box ? common(page, box.getBoundingClientRect()) : page;
  return { area: { left: seen.left + EDGE, top: seen.top + EDGE, right: seen.right - EDGE, bottom: seen.bottom - EDGE }, scroller: box ?? document.body };
}

/** Facts about what the words name, on hover and on keyboard focus. */
export function HoverCard({ card, children, describedBy, over = false, within = false, under = false }: HoverCardProps) {
  const words = useRef<HTMLSpanElement>(null);
  const [phase, setPhase] = useState<'away' | 'rests' | 'open'>('away');
  const pop = useRef<HTMLDivElement>(null);
  const at = useRef<{ x: number; y: number } | null>(null);
  /** Where the pointer was last seen on the words: a leave is told from there. */
  const last = useRef<{ x: number; y: number } | null>(null);
  const resting = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const leaving = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** It went by itself or was sent away: this visit opens nothing more. */
  const done = useRef(false);
  /** The focus in the words came by the keyboard. A press focuses its button too, and holds no card. */
  const keyed = useRef(false);
  /** What takes the focus: the words with their link, or the link they are a part of. */
  const holder = (): Element | null => (within ? controlAround(words.current) : words.current);
  const held = () => keyed.current && holder()?.contains(document.activeElement) === true;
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
    if (!el?.isConnected || !(held() || el.matches(':hover')) || !drawn(el)) return end();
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

  useEffect(() => {
    const own = me.current;
    if (phase === 'away') return;
    coming.add(own);
    return () => { coming.delete(own); };
  }, [phase]);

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
    // The three dots right behind a name (kit/thing) belong to it: the card stands past them.
    const dots = el.nextElementSibling?.matches('[data-thing-dots]') ? el.nextElementSibling.getBoundingClientRect() : null;
    const own = dots && dots.width > 0 ? around(thing, dots) : thing;
    // In a list marked `data-card-beside` (figures in rows) the card stands beside the whole list, never over its next row.
    const list = el.closest('[data-card-beside]')?.getBoundingClientRect();
    const whole = list ? { ...own, left: Math.min(own.left, list.left), right: Math.max(own.right, list.right) } : own;
    let size = '';
    const put = (): boolean => {
      const now = { width: box.offsetWidth, height: box.offsetHeight };
      if (size === `${now.width} ${now.height}`) return true;
      size = `${now.width} ${now.height}`;
      const { area: inside, scroller } = areaOf(el);
      // A table's box is as low as its rows: a card that may stand over them has the window to stand in.
      const hub = hubFrame();
      const area = over ? { left: hub.left + EDGE, top: EDGE, right: hub.right - EDGE, bottom: window.innerHeight - EDGE } : inside;
      const near = over ? [] : [...scroller.querySelectorAll(CONTROLS)].filter((c) => !el.contains(c) && seen(c)).map((c) => c.getBoundingClientRect()).filter((r) => r.width > 0);
      // The page's direction, not the words' own: a Latin name in an Arabic page still stands at the right.
      const place = placeCard(whole, now, area, near, getComputedStyle(scroller).direction === 'rtl', under, el.closest('[data-card-panel]') !== null);
      box.style.visibility = place ? 'visible' : 'hidden';
      if (!place) { end(); return false; }
      box.style.left = `${place.left}px`;
      box.style.top = `${place.top}px`;
      // Which side the thing is on, and where on that edge: the step that points at it stands there (tipStyle.css).
      const side = place.left >= whole.right ? 'right' : place.left + now.width <= whole.left ? 'left' : place.top >= whole.bottom ? 'bottom' : 'top';
      const on = (from: number, to: number, start: number, length: number) => Math.round(Math.max(18, Math.min((from + to) / 2 - start, length - 18)));
      const across = on(thing.left, thing.right, place.left, now.width), down = on(thing.top, thing.bottom, place.top, now.height);
      box.dataset.placement = side;
      box.style.setProperty('--trigger-anchor-point', side === 'right' ? `0px ${down}px` : side === 'left' ? `${now.width}px ${down}px` : `${across}px ${side === 'top' ? now.height : 0}px`);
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
  const wroteOn = useRef<Element | null | undefined>(undefined);
  // The control around the words outlives them (a row without its mailbox): it is not described by a text that is gone.
  useLayoutEffect(() => () => {
    const ids = wroteOn.current?.getAttribute('aria-describedby')?.split(' ').filter((id) => id && id !== wrote.current) ?? [];
    if (ids.length > 0) wroteOn.current?.setAttribute('aria-describedby', ids.join(' '));
    else wroteOn.current?.removeAttribute('aria-describedby');
  }, []);
  useLayoutEffect(() => {
    if (!describedBy && !wrote.current) return;
    const control = within ? holder() : words.current?.querySelector(CONTROLS);
    wroteOn.current = control;
    const had = control?.getAttribute('aria-describedby')?.split(' ').filter(Boolean) ?? [];
    const ids = [...had.filter((id) => id !== wrote.current && id !== describedBy), ...(describedBy ? [describedBy] : [])];
    wrote.current = describedBy;
    if (!control || ids.join(' ') === had.join(' ')) return;
    if (ids.length > 0) control.setAttribute('aria-describedby', ids.join(' '));
    else control.removeAttribute('aria-describedby');
  });

  // A card of a row in the folded left menu's panel: the panel waits for the pointer that is in it.
  useEffect(() => (phase === 'open' ? standsOpen({ kind: 'card', close: () => me.current.end(), box: () => pop.current }, words.current) : undefined), [phase]);
  useCloseOnContextEnd(phase !== 'away', end);
  useEffect(() => () => {
    clearTimeout(resting.current);
    clearTimeout(leaving.current);
    if (stage.now === me.current) stage.now = null;
    // Left with its card open: the page comes back without it.
    setPhase('away');
  }, []);

  // A new visit of the pointer, also where the focus still rests on a control whose card was sent away. Back in time, the card
  // that was about to go stays.
  const onPointerEnter = () => {
    clearTimeout(leaving.current);
    done.current = false;
  };
  const onPointerMove = (e: PointerEvent) => {
    clearTimeout(leaving.current);
    last.current = { x: e.clientX, y: e.clientY };
    if (!has || e.pointerType === 'touch' || e.buttons !== 0 || done.current || phase === 'open') return;
    // The page scrolled under a pointer that lies still: nobody pointed here.
    if (e.isTrusted && e.movementX === 0 && e.movementY === 0) return;
    if (at.current && Math.hypot(e.clientX - at.current.x, e.clientY - at.current.y) <= STILL_PX) return;
    at.current = { x: e.clientX, y: e.clientY };
    rest();
  };
  /** Beside a list (`data-card-beside`) the card stands over what is read next: it waits only for a pointer on its way to it. */
  const goesOn = (e: PointerEvent): boolean => {
    if (!words.current?.closest('[data-card-beside]')) return true;
    const box = pop.current?.getBoundingClientRect();
    const from = last.current;
    if (!box || !from || e.currentTarget !== words.current) return false;
    // Measured by hand: a leave carries no movement of its own in every browser.
    const towards = box.left >= from.x ? e.clientX - from.x : box.right <= from.x ? from.x - e.clientX : 0;
    return towards > 0 && towards * 2 >= Math.abs(e.clientY - from.y);
  };
  const onPointerLeave = (e: PointerEvent) => {
    at.current = null;
    if (held()) return;
    if (phase === 'open' && goesOn(e)) leaving.current = setTimeout(() => end(true), LEAVE_MS);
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
  // The focus of what the words are a part of never comes by the words themselves.
  const focus = useRef({ onFocus, onBlur });
  useLayoutEffect(() => { focus.current = { onFocus, onBlur }; });
  useEffect(() => {
    const el = within ? controlAround(words.current) : null;
    if (!el) return;
    const came = () => focus.current.onFocus();
    const went = () => focus.current.onBlur();
    el.addEventListener('focus', came);
    el.addEventListener('blur', went);
    return () => { el.removeEventListener('focus', came); el.removeEventListener('blur', went); };
  }, [within]);

  return (
    <>
      <span ref={words} className={s.words} onPointerEnter={onPointerEnter} onPointerMove={onPointerMove} onPointerLeave={onPointerLeave} onFocus={onFocus} onBlur={onBlur}>{children}</span>
      {phase === 'open' && card && createPortal(
        // The mark of a layer of its own: a press in the card is no press outside the drawer its words stand in.
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- nothing is pressed here: the row the words are a part of must not hear a press on the card
        <div ref={pop} className={`${s.pop} ${corner.cut}`} aria-hidden="true" data-hover-card="" data-react-aria-top-layer="true" {...(within ? { onClick: (e: MouseEvent) => e.stopPropagation() } : {})} onPointerEnter={() => clearTimeout(leaving.current)} onPointerLeave={onPointerLeave}><div className={s.frame}><div className={s.inside}>{card(() => end())}</div></div></div>,
        document.body,
      )}
    </>
  );
}

/** A sign of the Hub by its name, or the thing's own (a computer in its colour, a maker's mark). */
export type HoverSign = PixelSignName | ReactElement;
/** One fact: its sign, its name, small, and what is known. `isAddress`: read letter by letter, left to right in every language. */
export interface HoverFact { label: string; value: ReactNode; note?: string; sign?: HoverSign | undefined; isAddress?: boolean | undefined; /** The exact form of the value, under the pointer only. */ hint?: string | undefined; /** The page of what `value` names (kit/pick usePagesOf): a link to it. */ href?: string | undefined; /** The page of what `note` names. */ noteHref?: string | undefined }
/** Its state in the usual words, with the usual dot. */
export interface HoverState { tone: 'on' | 'wait' | 'bad' | 'off' | 'soon' | 'unsure'; label: string }

export interface HoverCardBodyProps {
  /** The object's name, a date, an address in words: the first line. */
  title: string;
  /** What it is, before its name: 32 px. */
  sign?: HoverSign | undefined;
  /** Its state, under its name. */
  state?: HoverState | undefined;
  /** Its state as a pill, where the page draws it as one. */
  status?: ReactNode;
  /** One quiet line under the title: what it is for. Two lines at most are drawn. */
  about?: string;
  /** What it does at this moment, one line. */
  now?: string;
  /** The most useful first. What is not known is left out (null). */
  facts?: readonly (HoverFact | null)[];
}

const signed = (sign: HoverSign | undefined, size: number): ReactNode => (typeof sign === 'string' ? <PixelSign name={sign} size={size} /> : sign);

/** Words of a card that lead to the page of what they name; the card goes with the press. */
const Way = ({ href, children }: { href: string | undefined; children: ReactNode }) => (href ? <Link variant="nav" href={href} excludeFromTabOrder onPress={endHoverCard}>{children}</Link> : children);

/** The facts of a card: sign, name and value, each in one column. */
export function HoverFacts({ facts }: { facts: readonly HoverFact[] }) {
  if (facts.length === 0) return null;
  const signs = facts.some((f) => f.sign);
  return (
    <dl className={s.facts} data-signs={signs || undefined}>
      {facts.map((f) => (
        <div key={f.label} className={s.fact}>
          <dt className={s.label}>{signs && <span className={s.small}>{signed(f.sign, 16)}</span>}<span>{f.label}</span></dt>
          <dd className={s.value}>
            <bdi title={f.hint} {...(f.isAddress ? { dir: 'ltr' as const, className: s.address } : {})}><Way href={f.href}>{f.value}</Way></bdi>
            {f.note && <span className={s.note}><bdi><Way href={f.noteHref}>{f.note}</Way></bdi></span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export interface HoverFigureProps {
  figure: string;
  /** Where it is slow. */
  tone?: 'slow' | 'worst' | undefined;
  /** What it lies between, in order: words, and places with their country's flag. */
  line?: readonly (string | { place: string; country: string | undefined })[];
  text: string;
  /** At most one way on. */
  way?: { label: string; href: string } | undefined;
}

/** A card's words for a screen reader: `describedBy` names this `id`. */
export const HoverWords = ({ id, text }: { id: string; text: string }) => <span hidden id={id}>{text}</span>;

/** A card about one figure: the figure large, what it lies between and a sentence. */
export function HoverFigure({ figure, tone, line = [], text, way }: HoverFigureProps) {
  return (
    <div className={s.reading}>
      <p className={s.figure} data-tone={tone}><bdi>{figure}</bdi></p>
      {line.length > 0 && <p className={s.now}>{line.map((x, i) => (typeof x === 'string' ? x : <span key={i} className={s.place}><PickFlag code={x.country} /><bdi>{x.place}</bdi></span>))}</p>}
      <p className={s.says}>{text}</p>
      {way && <p className={s.says}><Way href={way.href}>{way.label}</Way></p>}
    </div>
  );
}

/** The one look of a hover card. */
export function HoverCardBody({ title, sign, state, status, about, now, facts = [] }: HoverCardBodyProps) {
  const known = facts.filter((f): f is HoverFact => f !== null);
  return (
    <>
      <div className={s.head}>
        {sign && <span className={s.sign}>{signed(sign, 28)}</span>}
        <div className={s.who}>
          <p className={s.title}><bdi>{title}</bdi></p>
          {state && <p className={s.state}><span className={s.dot} data-tone={state.tone} />{state.label}</p>}
          {status}
        </div>
      </div>
      {about && <p className={s.about} dir="auto">{about}</p>}
      {now && <p className={s.now}>{now}</p>}
      <HoverFacts facts={known} />
    </>
  );
}
