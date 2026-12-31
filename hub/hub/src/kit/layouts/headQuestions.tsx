// The place of the "?" in a page head. A head draws an empty QuestionsSlot; the page's questions (Faq) stand anywhere below
// it and lend it their button. So a page passes its questions as it always did and no head knows them.
// The nearest head wins: a pane's questions stand in the pane's head, the page's in the page's. Two that ask for one place
// (a list whose own head is away while a thing is open): the closer one has it.
import { type RefObject, useCallback, useId, useLayoutEffect, useSyncExternalStore } from 'react';
import { useHiddenNow } from '../navhold';
import s from './headQuestions.module.css';

interface Claim { home: HTMLElement; slot: HTMLElement | null; far: number }

const slots = new Set<HTMLElement>();
const heads = new Map<HTMLElement, (filled: boolean) => void>();
const claims = new Map<string, Claim>();
const told = new Set<() => void>();
const subscribe = (fn: () => void) => { told.add(fn); return () => void told.delete(fn); };

/** The page a place belongs to: a page at rest behind the shown one keeps its places, and they are never the shown page's. */
const pageOf = (el: HTMLElement) => el.closest('[data-hub-page]');

/** Every question's place, worked out anew: heads and questions can come and go in any order. */
function settle(): void {
  // A page that unloaded while at rest told nobody.
  for (const slot of slots) if (!slot.isConnected) { slots.delete(slot); heads.delete(slot); }
  for (const [id, claim] of claims) if (!claim.home.isConnected) claims.delete(id);
  const owner = new Map<HTMLElement, Claim>();
  let changed = false;
  for (const claim of claims.values()) {
    let slot: HTMLElement | undefined;
    let far = 0;
    const page = pageOf(claim.home);
    for (let up = claim.home.parentElement; up && !slot; up = up.parentElement, far += 1) {
      const here = [...slots].filter((x) => up!.contains(x) && pageOf(x) === page);
      slot = here.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))[0];
    }
    const had = slot && owner.get(slot);
    const next = slot && (!had || far < had.far) ? slot : null;
    if (next && had) { had.slot = null; changed = true; }
    if (next) owner.set(next, claim);
    if (claim.slot !== next) changed = true;
    claim.slot = next;
    claim.far = far;
  }
  for (const [slot, tell] of heads) tell(owner.has(slot));
  if (changed) for (const fn of [...told]) fn();
}

/** The empty place in a head. `about`: the page's sentence, which the panel then says in place of an info button. */
export function QuestionsSlot({ about, className, onFilled }: {
  about?: string;
  className?: string;
  /** Told whether questions stand here (a state setter). */
  onFilled?: (filled: boolean) => void;
}) {
  const hidden = useHiddenNow();
  const attach = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    slots.add(el);
    if (onFilled) heads.set(el, onFilled);
    settle();
    // At rest the head keeps its questions: it comes back whole, not with the button a moment later.
    return () => { if (hidden()) return; slots.delete(el); heads.delete(el); settle(); };
  }, [onFilled, hidden]);
  return <div ref={attach} className={className ? `${s.slot} ${className}` : s.slot} data-head-questions="" data-about={about} />;
}

/** The head's place for the questions that stand at `home`; null while there is none. */
export function useQuestionsSlot(home: RefObject<HTMLElement | null>): HTMLElement | null {
  const id = useId();
  const hidden = useHiddenNow();
  useLayoutEffect(() => {
    const el = home.current;
    if (!el) return;
    if (claims.get(id)?.home !== el) claims.set(id, { home: el, slot: null, far: 0 });
    settle();
    return () => { if (hidden()) return; claims.delete(id); settle(); };
  }, [id, home, hidden]);
  const read = () => claims.get(id)?.slot ?? null;
  return useSyncExternalStore(subscribe, read, () => null);
}
