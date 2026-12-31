// The message box's one row of controls never wraps and never reaches past its edge, whatever the language, the model's name or the width:
// it is measured, not guessed from the window. What gives way, in this order: the words beside the smaller controls (`data-step` 1); the
// words of the thinking level and beside Send (2); then the smaller controls and the thinking level go into one menu (`packed`; the other
// time to send is in the one beside Send in every small box, MessageBox.tsx); and only then is the model's name shortened with dots (3),
// never gone: where not even its first letters have room, the messages sent before wait for an empty box (`data-least`). Each keeps its
// sign, and its whole words as its name and tooltip. Send is at the row's end all the while.
//   - What goes into the menu is marked `data-box-pack`, the menu's own button `data-box-menu`. One control alone never stays there: its
//     sign is as wide as the menu's button.
//   - While one of them is open or holds the keyboard, nothing moves in or out: its menu would close and the keyboard be nowhere. The name
//     gives way until then.
import { hostEnv } from '@core';
import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';

const SIGNS = 2, SHORT_NAME = 3;
const TIP = 'data-row-tip';
const IN_USE = ['aria-expanded', 'data-focus-visible'];

/** Attributes that make a control, or the whole row, wider or narrower. */
const SIZES = ['class', 'style', 'hidden', 'data-size', 'data-flush'];

/** Whether a change can alter the row: it is in it, or around it. The words being written are neither (React keeps a field's text as its
 *  child too), nor are the notes, files and menus over them. A style around it is the draft's height (kit/agent/growBox.ts): a new width
 *  is told by the box's own size. */
function ofRow(r: MutationRecord, root: HTMLElement): boolean {
  if (r.target === document.documentElement) return r.attributeName !== 'style';
  const row = root.querySelector('[data-deck-row]');
  return !row || row.contains(r.target) || (r.attributeName !== 'style' && r.target.contains(row));
}

/** The name inside a label cuts itself, so the label alone does not tell. */
const isCut = (label: HTMLElement): boolean => [label, ...label.querySelectorAll<HTMLElement>('*')].some((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1);

/** The words of a control whose label is not drawn, or not whole. */
function tips(row: HTMLElement): void {
  for (const b of row.querySelectorAll<HTMLElement>('button')) {
    const label = b.querySelector<HTMLElement>('[data-btn-label], [data-field-name]');
    const hidden = !!label && (getComputedStyle(label).position === 'absolute' || isCut(label));
    if (hidden && (!b.title || b.hasAttribute(TIP))) {
      b.title = (label.textContent ?? '').trim();
      b.setAttribute(TIP, '');
    } else if (!hidden && b.hasAttribute(TIP)) {
      b.removeAttribute('title');
      b.removeAttribute(TIP);
    }
  }
}

function drawn(e: Element, row: Element): boolean {
  for (let n: Element | null = e; n && n !== row; n = n.parentElement) if (getComputedStyle(n).display === 'none') return false;
  return true;
}
/** More than one of the controls that may go into the menu is really there: a part may draw nothing. */
const worthIt = (of: Element, controls: string): boolean => [...of.querySelectorAll(controls)].filter((b) => drawn(b, of)).length > 1;
const inUse = (row: HTMLElement, parts: string): boolean => row.querySelector(`:is(${parts}) :is([aria-expanded="true"], [data-focus-visible])`) !== null;

/** The width that the add button, the controls and the buttons at the end leave free; less than nothing where they need more than there is. */
function spare(row: HTMLElement): number {
  const [all, tools, end] = [row, row.querySelector('[data-deck-tools]'), row.querySelector('[data-box-end]')].map((e) => e?.getBoundingClientRect());
  if (!all || !tools || !end) return 0;
  return (getComputedStyle(row).direction === 'rtl' ? tools.left - all.left : all.right - tools.right) - end.width;
}

/** What is in the open menu (`parts`): `few` says that it is one control or none, also once the menu has closed. */
export function useFew(parts: RefObject<HTMLElement | null>, few: RefObject<boolean>): void {
  useLayoutEffect(() => {
    const el = hostEnv().browserPage === true ? parts.current : null;
    if (!el) return undefined;
    const look = () => { few.current = !worthIt(el, 'button'); };
    look();
    const seen = new MutationObserver(look);
    seen.observe(el, { childList: true, subtree: true });
    return () => { seen.disconnect(); };
  }, [parts, few]);
}

/** Fits the row marked `data-deck-row` inside `box`. `canPack`: the box was given controls that can go into a menu; `few`: useFew. */
export function useRowFit(box: RefObject<HTMLElement | null>, canPack: boolean, few: RefObject<boolean>): boolean {
  const [packed, setPacked] = useState(false);
  /** How much wider the row is with the controls in it than with their menu: what was missing (`over`), and what was free once they had gone. */
  const needs = useRef<{ over: number; more: number | null; model: string }>({ over: 0, more: null, model: '' });
  const isPacked = packed && canPack;
  const fit = useCallback(() => {
    // (A terminal lays its row out itself: there is nothing to measure.)
    const root = hostEnv().browserPage === true ? box.current : null, row = root?.querySelector<HTMLElement>('[data-deck-row]');
    if (!root || !row || row.clientWidth === 0) return;
    const model = row.querySelector<HTMLElement>('[data-box-model] button');
    const named = model?.textContent ?? '';
    const stays = inUse(row, '[data-box-pack], [data-box-menu]');
    root.removeAttribute('data-least');
    if (isPacked) {
      // Room again, whatever made it: a wider box or fewer buttons at its end. It is reckoned, not tried out: a control that comes back into
      // the row reads anew what it shows. Only another model may have other controls, and the menu may be left with one or none.
      root.setAttribute('data-step', String(SIGNS));
      const free = spare(row);
      needs.current.more ??= needs.current.over + free;
      if (!stays && (free >= needs.current.more || few.current || named !== needs.current.model)) { few.current = false; return setPacked(false); }
    }
    const packs = canPack && !isPacked && !stays && worthIt(row, '[data-box-pack] button');
    const last = packs ? SIGNS : SHORT_NAME;
    for (let step = isPacked ? 1 : 0; ; step += 1) {
      root.setAttribute('data-step', String(step));
      if (step === last || row.scrollWidth <= row.clientWidth) break;
    }
    if (packs && row.scrollWidth > row.clientWidth) {
      needs.current = { over: row.scrollWidth - row.clientWidth, more: null, model: named };
      setPacked(true);
    }
    // The name's first letters reach out of the model's button: it stands over its neighbour.
    if (last === SHORT_NAME && !inUse(row, '[data-box-before]') && model && model.scrollWidth > model.clientWidth + 1) root.setAttribute('data-least', '');
    tips(row);
  }, [box, canPack, few, isPacked]);
  // The box draws itself at every letter and at every piece of an answer, and measuring makes the browser lay the page out there and then:
  // so it measures only when something the row stands on has changed. What was drawn just now is asked here, before the paint, so that no
  // frame shows a row that does not fit; asking measures nothing.
  const changed = useRef<(() => boolean) | null>(null);
  useLayoutEffect(() => { if (changed.current?.()) fit(); });
  useLayoutEffect(() => {
    const root = hostEnv().browserPage === true ? box.current : null;
    if (!root) return undefined;
    let width = -1;
    const words = new MutationObserver((seen) => { if (seen.some((r) => ofRow(r, root))) fit(); });
    const rest = (): boolean => words.takeRecords().some((r) => ofRow(r, root));
    // Taller with each line that is written: only another width counts.
    const size = new ResizeObserver(([entry]) => {
      const now = entry?.contentRect.width ?? -1, same = now === width;
      width = now;
      if (rest() || !same) fit();
    });
    size.observe(root);
    // A control draws itself again without the box: another model, another language, or it was closed or left.
    words.observe(root, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: [...IN_USE, ...SIZES] });
    // Another look or size of letters, chosen while the box stands there.
    words.observe(document.documentElement, { attributes: true });
    const fonts: FontFaceSet | undefined = document.fonts;
    fonts?.addEventListener?.('loadingdone', fit);
    changed.current = rest;
    fit();
    return () => { changed.current = null; fonts?.removeEventListener?.('loadingdone', fit); size.disconnect(); words.disconnect(); };
  }, [box, fit]);
  return isPacked;
}
