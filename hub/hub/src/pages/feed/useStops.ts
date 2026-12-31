// The scroll area of the cards. The browser scrolls and brings each card to rest (scroll-snap, parts/Run.module.css): a finger, the
// scrollbar and a screen reader need nothing from here. This only says where it stands, and moves it by one card for a key, for a
// notch of a mouse wheel, for a swipe on a touchpad (swipe.ts) and after an answer. A soft swipe is far less than half a card, and the
// browser would only go back after it; a strong one would rush past ten.
//
// A card is as high as what it holds. One that is higher than the room (a phone held sideways, an open keyboard) can rest anywhere
// between its top and its end, and a key, a notch or a swipe goes through it before it goes on.
//
// It never moves the page while a finger is on it, and never once somebody has begun to scroll by themselves.
import { motionOff } from '@kit';
import { hostEnv } from '@core';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { Line } from './line';
import { createSwipes, dirOf, isNotch, type Dir } from './swipe';

/** How long an answered card stands with its answer before the next one comes in. For the eye only: the answer is on its way already. */
export const SHOWN_MS = 500;
/** Without a scroll for so long it has come to rest (for a browser that does not say so itself, `scrollend`). */
const QUIET_MS = 140;
/** A movement of ours that has not gone on for so long will not arrive by itself any more. */
const STUCK_MS = 400;
/** So long after the page was opened a finished thing may still take the first place: the computer is only being asked what is new. */
const FRESH_MS = 800;
/** So long a card is the nearest one before it takes a press. */
const STANDS_MS = 250;
/** So long after a change of the address the router may still move the scroll area. */
const OURS_MS = 500;
/** So near its place a card stands on it. */
const NEAR_PX = 2;
/** So much of the room one step goes on inside a card that is higher than it. */
const STEP = 0.8;

export interface Stops {
  /** The card nearest to its place now, also while it moves. */
  near: number;
  /** Brings a card to its place. */
  go: (to: number) => void;
  /** The next or the last card, from where the scroll is heading. */
  by: (step: 1 | -1, isRepeat?: boolean) => void;
  /** The card at `from` was answered: the next one comes by itself, unless somebody scrolls. */
  answered: (from: number) => void;
  /** Whether this card takes a press now: it is the one on the screen, and has been for a moment. Its answers stand where those of
   *  the last card stood, so the second half of a double click would otherwise answer a question nobody has read. */
  stands: (place: number) => boolean;
  /** For each place of the area: a change of its height moves nothing on the screen. */
  watch: (slot: HTMLElement | null) => (() => void) | undefined;
  /** How high the card with this key was when it was drawn last. */
  heightOf: (key: string) => CardHeight | undefined;
}
/** In px, or as high as the room. */
type CardHeight = number | '100%';

// ── where the places stand ────────────────────────────────────────────────────────
const slotOf = (el: HTMLElement, place: number): HTMLElement => el.children[Math.max(0, Math.min(place, el.children.length - 1))] as HTMLElement;
/** Nothing is laid out in a test. */
const isLaidOut = (el: HTMLElement | null): el is HTMLElement => el?.firstElementChild instanceof HTMLElement && el.firstElementChild.offsetHeight > 0;
/** Where the scroll stands when this card begins at the top of the room, and where its end is at the lower edge: the same, for one
 *  that is no higher than the room. */
const topOf = (el: HTMLElement, place: number): number => slotOf(el, place).offsetTop - slotOf(el, 0).offsetTop;
const endOf = (el: HTMLElement, place: number): number => topOf(el, place) + Math.max(0, slotOf(el, place).offsetHeight - el.clientHeight);
/** How far this place is from where the scroll stands. */
const offBy = (el: HTMLElement, place: number): number => Math.max(0, topOf(el, place) - el.scrollTop, el.scrollTop - endOf(el, place));
/** The nearest place, looked for from the one that was. */
function nearest(el: HTMLElement, from: number): number {
  let at = Math.max(0, Math.min(from, el.children.length - 1));
  while (at + 1 < el.children.length && offBy(el, at + 1) < offBy(el, at)) at++;
  while (at > 0 && offBy(el, at - 1) < offBy(el, at)) at--;
  return at;
}
/** The last place more than the edge of which was seen: the one on the screen at rest, the next one as soon as it moves. */
function seenTo(el: HTMLElement, near: number): number {
  let at = near;
  while (at + 1 < el.children.length && endOf(el, at) < el.scrollTop - NEAR_PX) at++;
  return at;
}
/** What scrolls in itself on a card: the field somebody writes in, and a long question on a phone (useQuestionRoom.ts). */
const scrollerOf = (at: EventTarget | null): HTMLElement | null => (at instanceof HTMLTextAreaElement ? at : at instanceof Element ? at.closest<HTMLElement>('[data-scrolls]') : null);
/** Whether it can be scrolled further that way. */
const hasMore = (field: HTMLElement, dir: Dir): boolean => (dir > 0 ? field.scrollTop + field.clientHeight < field.scrollHeight - 1 : field.scrollTop > 0);
/** Somebody writes on it: the field and the button that sends the words stand at its end. */
const isWritten = (slot: HTMLElement): boolean => slot.querySelector('[data-writing]') !== null;

/** The heights of the cards, by their key. They are there again after a look at another page. */
const known = new WeakMap<Line, Map<string, CardHeight>>();

/** `address`: what stands in the page's address and changes while the page stays (the open sheet). */
export function useStops(box: RefObject<HTMLDivElement | null>, line: Line, count: number, address: string): Stops {
  const [near, setNear] = useState(line.state().at);
  /** `ours`: until when the place is this page's. After each change of the address the router puts every scroll area back to where
   *  it stood at that address before (app/pageRouter.tsx); here the line says where one is, until somebody scrolls. */
  const now = useRef({ near, since: 0, count, aim: null as number | null, moved: 0, held: false, ours: 0, answered: 0 });
  now.current.count = count;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Where a movement of ours goes; null: none is under way, and the browser snaps by itself. While one is, it must not: a card
   *  that is drawn on the way would make it snap back to where it came from. */
  const aimAt = useCallback((place: number | null): void => {
    now.current.aim = place;
    now.current.moved = Date.now();
    box.current?.toggleAttribute('data-moving', place !== null);
  }, [box]);

  const heights = useMemo(() => {
    const all = known.get(line) ?? new Map<string, CardHeight>();
    known.set(line, all);
    return all;
  }, [line]);
  /** Before the place changes: some of the cards that are drawn now are not any more then. One that is just as high as the room stays
   *  so when the room gets another height for the card on the screen (useCardRoom.ts). */
  const remember = useCallback((el: HTMLElement): void => {
    for (const slot of el.querySelectorAll<HTMLElement>(':scope > [data-feed-drawn]')) {
      const { height } = slot.getBoundingClientRect();
      heights.set(slot.dataset.feedKey ?? '', Math.abs(height - el.clientHeight) <= 1 ? '100%' : height);
    }
  }, [heights]);
  const heightOf = useCallback((key: string) => heights.get(key), [heights]);

  const arrive = useCallback((place: number): void => {
    const el = box.current;
    now.current.near = place;
    now.current.since = Date.now();
    if (el && el.children.length > 0) {
      // A focused button disappears when its card becomes a row. Move focus to the persistent article before that happens.
      const focused = hostEnv().browserPage === true ? document.activeElement : null;
      const next = slotOf(el, place);
      if (focused && focused !== el && el.contains(focused) && !next.contains(focused)) next.focus({ preventScroll: true });
      if (isLaidOut(el)) remember(el);
    }
    setNear(place);
  }, [box, remember]);

  // Jumping over a row turns it into a full card above the destination. Read the destination's top only after that render.
  const jump = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (jump.current !== near) return;
    jump.current = null;
    const el = box.current;
    if (isLaidOut(el) && now.current.aim === near) el.scrollTo({ top: topOf(el, near), behavior: 'instant' });
  }, [box, near]);

  const go = useCallback((to: number): void => {
    // Whoever goes somewhere, back to an answer they took back for one, is not brought on after it.
    clearTimeout(timer.current);
    now.current.answered = 0;
    const el = box.current;
    const place = Math.max(0, Math.min(to, now.current.count));
    if (!isLaidOut(el)) {
      // It is there at once.
      arrive(place);
      line.sees(place);
      line.rests(place);
      return;
    }
    if (place > now.current.near + 1) {
      aimAt(place);
      jump.current = place;
      line.sees(place);
      arrive(place);
      return;
    }
    const top = topOf(el, place);
    if (Math.abs(el.scrollTop - top) < 1) {
      // It stands there already, so nothing scrolls and nothing says that it has come to rest. A movement that has only just begun ends here.
      if (now.current.aim !== null) el.scrollTo({ top, behavior: 'instant' });
      aimAt(null);
      if (place !== now.current.near) arrive(place);
      line.rests(place);
      return;
    }
    aimAt(place);
    // Far away it is there at once: nobody wants to see twenty cards rush by.
    const isFar = Math.abs(place - now.current.near) > 3;
    el.scrollTo({ top, behavior: isFar || motionOff() ? 'instant' : 'smooth' });
  }, [box, line, aimAt, arrive]);

  const by = useCallback((dir: 1 | -1, isRepeat = false): void => {
    const { aim, near: at } = now.current;
    // A key that is held down waits for each card, so none rushes by.
    if (isRepeat && aim !== null) return;
    const el = box.current;
    if (aim === null && isLaidOut(el)) {
      // Through a question that scrolls in itself, before anything else moves.
      const words = slotOf(el, at).querySelector<HTMLElement>('[data-scrolls]');
      if (words && hasMore(words, dir)) {
        words.scrollBy({ top: dir * words.clientHeight * STEP, behavior: motionOff() ? 'instant' : 'smooth' });
        return;
      }
      // Through a card that is higher than the room, before it goes on.
      const to = dir > 0 ? Math.min(endOf(el, at), el.scrollTop + el.clientHeight * STEP) : Math.max(topOf(el, at), el.scrollTop - el.clientHeight * STEP);
      if ((to - el.scrollTop) * dir > NEAR_PX) {
        el.scrollTo({ top: to, behavior: motionOff() ? 'instant' : 'smooth' });
        return;
      }
    }
    go((aim ?? at) + dir);
  }, [box, go]);

  const answered = useCallback((from: number): void => {
    clearTimeout(timer.current);
    now.current.answered = Date.now();
    timer.current = setTimeout(() => {
      const { held, near: at, aim } = now.current;
      now.current.answered = 0;
      // Pressed while the card was still coming in: its own way does not hold the next one back.
      if (!held && at === from && (aim === null || aim === from)) go(from + 1);
    }, SHOWN_MS);
  }, [go]);
  useEffect(() => () => clearTimeout(timer.current), []);

  /** The heights have changed (the window, the keyboard of a phone, a picture that has come): the card on the screen stays there. */
  const settle = useCallback((): void => {
    const el = box.current;
    if (!isLaidOut(el) || now.current.aim !== null || now.current.held) return;
    const { near: at } = now.current;
    const top = topOf(el, at);
    const end = endOf(el, at);
    const to = isWritten(slotOf(el, at)) ? end : Math.max(top, Math.min(end, el.scrollTop));
    if (Math.abs(el.scrollTop - to) > 0.5) el.scrollTo({ top: to, behavior: 'instant' });
  }, [box]);

  const sizes = useRef<ResizeObserver | null>(null);
  const watch = useCallback((slot: HTMLElement | null) => {
    if (!slot || typeof ResizeObserver === 'undefined') return undefined;
    sizes.current ??= new ResizeObserver(settle);
    const watching = sizes.current;
    watching.observe(slot);
    return () => watching.unobserve(slot);
  }, [settle]);
  useLayoutEffect(() => { now.current.ours = Date.now() + OURS_MS; }, [address]);
  // It opens where one left it, before anything is drawn.
  useLayoutEffect(() => {
    line.open();
    const { at } = line.state();
    now.current.near = at;
    setNear(at);
    line.sees(at);
    const el = box.current;
    if (isLaidOut(el)) el.scrollTo({ top: topOf(el, at), behavior: 'instant' });
    const settles = setTimeout(line.settles, FRESH_MS);
    return () => clearTimeout(settles);
  }, [box, line]);

  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    let isMended = false;
    const rest = (): void => {
      clearTimeout(quiet);
      if (!isLaidOut(el)) return;
      const place = nearest(el, now.current.near);
      const { aim } = now.current;
      if (aim !== null && aim !== place && !isMended) {
        // It has only just begun, and this is the end of the movement before it.
        if (Date.now() - now.current.moved < STUCK_MS) {
          quiet = setTimeout(rest, QUIET_MS);
          return;
        }
        // Nobody stopped it (that takes the aim away), and still it did not arrive: it is brought there, once.
        isMended = true;
        el.scrollTo({ top: topOf(el, aim), behavior: 'instant' });
        quiet = setTimeout(rest, QUIET_MS);
        return;
      }
      // A finger still holds it, or it is still on the way to its place.
      if (now.current.held || offBy(el, place) > NEAR_PX) {
        // The browser did not bring it there: a card has changed its height on the way.
        if (!now.current.held && Date.now() - now.current.moved > STUCK_MS) el.scrollTo({ top: topOf(el, place), behavior: 'instant' });
        quiet = setTimeout(rest, QUIET_MS);
        return;
      }
      isMended = false;
      aimAt(null);
      remember(el);
      line.rests(place);
    };
    const onScroll = (): void => {
      if (!isLaidOut(el)) return;
      now.current.moved = Date.now();
      const { aim, held, ours, near: here } = now.current;
      if (aim === null && !held && Date.now() < ours) {
        if (offBy(el, here) > NEAR_PX) el.scrollTo({ top: topOf(el, here), behavior: 'instant' });
        return;
      }
      const place = nearest(el, here);
      line.sees(seenTo(el, place));
      if (place !== now.current.near) {
        arrive(place);
        // The agent hears of what was gone past while the scroll still goes on, so new cards are there in time.
        line.passes(place - 1);
      }
      clearTimeout(quiet);
      quiet = setTimeout(rest, QUIET_MS);
    };
    const onDown = (): void => {
      now.current.held = true;
      now.current.ours = 0;
      aimAt(null);
    };
    const onUp = (): void => { now.current.held = false; };
    /** A press on a row or a screen reader moving focus to its article brings it to the top. */
    const onCome = (e: Event): void => {
      const at = e.target instanceof Element ? [...el.children].findIndex((x) => x.contains(e.target as Element)) : -1;
      // Another press on the card with a fresh answer: go on at once. The second half of a double click says nothing.
      const { answered: since } = now.current;
      if (e.type === 'click' && at === now.current.near && since > 0 && Date.now() - since > STANDS_MS) {
        go(at + 1);
        return;
      }
      if (at < 0 || at === now.current.near || now.current.aim !== null) return;
      if (e.type === 'click' || (e.target as Element).matches(':focus-visible')) go(at);
    };
    /** On the scroll area itself and not on a card: that is its scrollbar. */
    const onPointer = (e: PointerEvent): void => { if (e.target === el && e.pointerType === 'mouse') onDown(); };
    /** Whether one more step may begin. Rolled fast: the next one counts once the card of the last one is the nearest. */
    const isFree = (): boolean => {
      const { aim, near: at } = now.current;
      return isLaidOut(el) && (aim === null || nearest(el, at) === aim);
    };
    const swipes = createSwipes();
    const onWheel = (e: WheelEvent): void => {
      if (e.ctrlKey || e.shiftKey || e.defaultPrevented || (e.deltaX === 0 && e.deltaY === 0)) return;
      // Long words in their field or in the question: the wheel goes through them, and what glides on at their end moves no card.
      const words = scrollerOf(e.target);
      if (e.deltaY !== 0 && words && hasMore(words, dirOf(e))) {
        swipes.spends(e);
        return;
      }
      // A strong swipe holds events that look like a notch.
      if (isNotch(e) && !swipes.goesOn(e)) {
        now.current.ours = 0;
        e.preventDefault();
        if (!isFree()) return;
        swipes.spends(e);
        by(dirOf(e));
        return;
      }
      const { isOurs, step } = swipes.takes(e, isFree);
      if (!isOurs) return;
      now.current.ours = 0;
      e.preventDefault();
      if (step !== 0) by(step);
    };
    // The window or the keyboard of a phone changes the room.
    const room = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(settle);
    room?.observe(el);
    const passive = { passive: true };
    el.addEventListener('scroll', onScroll, passive);
    el.addEventListener('scrollend', rest);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onDown, passive);
    el.addEventListener('pointerdown', onPointer);
    for (const come of ['click', 'focusin'] as const) el.addEventListener(come, onCome);
    for (const up of ['touchend', 'touchcancel'] as const) el.addEventListener(up, onUp, passive);
    window.addEventListener('pointerup', onUp);
    return () => {
      clearTimeout(quiet);
      room?.disconnect();
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('scrollend', rest);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onDown);
      el.removeEventListener('pointerdown', onPointer);
      for (const come of ['click', 'focusin'] as const) el.removeEventListener(come, onCome);
      for (const up of ['touchend', 'touchcancel'] as const) el.removeEventListener(up, onUp);
      window.removeEventListener('pointerup', onUp);
    };
  }, [box, line, settle, remember, go, by, aimAt, arrive]);

  const stands = useCallback((place: number): boolean => !isLaidOut(box.current) || (place === now.current.near && Date.now() - now.current.since >= STANDS_MS), [box]);
  return { near, go, by, answered, stands, watch, heightOf };
}
