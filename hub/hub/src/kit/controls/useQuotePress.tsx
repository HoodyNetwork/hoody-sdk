// A press agrees to the terms and price drawn when it began. A soft-disabled Button stops events
// before React Aria sees them, so watch its own events while it is off to explain a change on release.
import { useLayoutEffect, useRef, useState } from 'react';
import type { ButtonProps } from './Button';

/** `up`: its pointer was let go, wherever; `said`: the change was explained then. */
type Start = { terms: string; total?: number; off: boolean; ready: boolean; up?: boolean; said?: boolean };
type Change = { from: number; to: number };

export function useQuotePress(
  terms: string, total: number | undefined, off: boolean, armed: () => boolean, press: (maxCents?: number) => void,
  changed?: (previousTerms: string, price: Change | null) => void,
) {
  const started = useRef<Start | null>(null);
  const enter = useRef<{ first: Start | null; blocked: boolean } | null>(null);
  const [change, setChange] = useState<Change | 'terms' | null>(null);
  if (change && change !== 'terms' && change.to !== total) setChange(null);

  const snapshot = (): Start => ({ terms, total, off, ready: !off && armed() });
  // The line about the last change stays until a press goes through: taken away at the down, it moved the button from
  // under the pointer, and the press was lost.
  const start = () => { started.current = snapshot(); };
  const matches = (first: Pick<Start, 'terms' | 'total'>) => {
    if (first.total !== total || first.terms !== terms) {
      const price = first.total !== total && first.total !== undefined && total !== undefined ? { from: first.total, to: total } : null;
      if (changed) changed(first.terms, price);
      else setChange(price ?? 'terms');
      return false;
    }
    return true;
  };
  // A send that awaits a read can compare its accepted quote with the latest committed one.
  const latest = useRef(matches);
  useLayoutEffect(() => { latest.current = matches; });
  const recheck = () => latest.current({ terms, total });
  const finish = (first: Start | null, blocked = false) => {
    if (first && !matches(first)) return;
    if (blocked || (first && !first.ready)) return;
    if (off || !armed()) return;
    setChange(null);
    press(first ? first.total : total);
  };
  const release = () => {
    const first = started.current;
    started.current = null;
    if (!first?.said) finish(first);
  };

  // Each new down replaces an abandoned press, even if it ended outside the button.
  const ref = (node: HTMLButtonElement | null) => {
    if (!node) return;
    const down = (e: PointerEvent | KeyboardEvent) => {
      if ('key' in e ? e.repeat || (e.key !== ' ' && e.key !== 'Enter') : e.button !== 0) return;
      started.current = null;
      if (off) {
        if ('key' in e) e.preventDefault();
        start();
      }
    };
    const up = (e: PointerEvent | KeyboardEvent) => {
      if ('key' in e ? e.key !== ' ' && e.key !== 'Enter' : e.button !== 0) return;
      if (started.current && (started.current.off || off)) release();
    };
    // Another price can be wider or narrower and move the button from under a held pointer: let go beside it, the press
    // orders nothing, and still says why.
    const anywhere = (e: PointerEvent) => {
      const first = started.current;
      if (e.button !== 0 || !first || first.up) return;
      first.up = true;
      first.said = !latest.current(first);
    };
    const page = node.getRootNode() as Document;
    page.addEventListener('pointerup', anywhere, true);
    node.addEventListener('pointerdown', down, true);
    node.addEventListener('pointerup', up, true);
    node.addEventListener('keydown', down, true);
    node.addEventListener('keyup', up, true);
    return () => {
      page.removeEventListener('pointerup', anywhere, true);
      node.removeEventListener('pointerdown', down, true);
      node.removeEventListener('pointerup', up, true);
      node.removeEventListener('keydown', down, true);
      node.removeEventListener('keyup', up, true);
    };
  };
  const button: Pick<ButtonProps, 'ref' | 'onPressStart' | 'onPress'> = {
    ref,
    onPressStart: (e) => {
      if (!started.current || e.pointerType === 'virtual' || e.pointerType === 'keyboard') start();
    },
    onPress: (e) => {
      if (started.current || !e?.target) release();
    },
  };
  // Implicit submission happens on keydown. Keep the first quote through keyup even
  // when the first submit found the form off. The terminal form has no DOM events.
  const formRef = (node: HTMLFormElement | null) => {
    if (!node?.addEventListener) return;
    const down = (e: KeyboardEvent) => {
      if (e.key !== 'Enter') return;
      if (e.repeat) {
        e.preventDefault();
        const first = enter.current?.first ?? null;
        enter.current = { first, blocked: true };
        finish(first, true);
      } else enter.current = { first: snapshot(), blocked: false };
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Enter') enter.current = null;
    };
    node.addEventListener('keydown', down, true);
    node.addEventListener('keyup', up, true);
    return () => {
      node.removeEventListener('keydown', down, true);
      node.removeEventListener('keyup', up, true);
    };
  };
  const submit = () => {
    const key = enter.current;
    if (key?.blocked) return;
    if (key) key.blocked = true;
    finish(key?.first ?? null);
  };
  /** What the person changes by hand is their own choice: the line about an earlier change goes. */
  const forget = () => setChange(null);
  return { button, formRef, submit, change, forget, release, recheck };
}
