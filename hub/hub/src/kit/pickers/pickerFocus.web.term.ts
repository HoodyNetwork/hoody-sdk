// The terminal sibling of pickerFocus.web.ts: the model pickers' focus moves without a document.
// - A kit Button passes its web `id` to the focus scope: `toId(id)` asks the scope for it (focusDomId), now or, for a
//   control of the view this commit shows, after this tick.
//   So does a listbox row (termStop.tsx).
// - A control that passes no id: `mark(id)` remembers the control that has the focus when the picker notes one it will
//   come back to (it was just pressed, so it is the focused one), and `toId(id)` gives the focus back to it while it is
//   still drawn.
// - A raw element of the picker (a rows box) is looked up by id among the picker root's elements.
// - Anything else answers false: the picker then falls back as it does on the web when a control is gone (its heading).
// - A heading with tabIndex -1 takes the focus as on the web (focus() reaches it, Tab does not). An element that takes
//   none gives it to what Tab from it would reach (the first control after it), so the focus is never nowhere.
// - A move to "the first control inside a box" waits one tick: the picker asks from a layout effect, before the new
//   view has been laid out, and the focus scope orders controls by where they are drawn. The newest ask wins.
import { useEffect, useMemo, useRef } from 'react';
import type * as Web from './pickerFocus.web';
import { useFocusControl, useKeys, type BoxRenderable, type FocusId } from '@term/kit';

export type { PickerFocus } from './pickerFocus.web';

/** What a compat element answers (src/term/jsx/element.ts), as far as this file asks. */
interface TermEl {
  id: string;
  isConnected: boolean;
  parentElement: TermEl | null;
  nextElementSibling: TermEl | null;
  dataset: Record<string, string | undefined>;
  children: TermEl[];
  focus(): void;
  contains(other: unknown): boolean;
  querySelector(selector: string): TermEl | null;
  querySelectorAll(selector: string): TermEl[];
  __node(): BoxRenderable | null;
}
const termEl = (x: unknown): TermEl | null =>
  typeof x === 'object' && x !== null && (x as { __termElement?: unknown }).__termElement === true ? (x as TermEl) : null;

const byId = (root: TermEl | null, id: string): TermEl | null => {
  if (!root) return null;
  if (root.id === id) return root;
  return root.querySelectorAll('[id]').find((e) => e.id === id) ?? null;
};

/** When a deferred move is tried, in ms after the ask and then after each failed try. */
const TRIES = [0, 40, 120] as const;

/** One count for every picker on screen (the chooser, its directory): a deferred move runs only while
 *  no later one was asked. */
let asked = 0;
/** The id toId could not find yet, and the ask count then: the toEl that follows at once tries it first. Forgotten when
 *  the work that asked ends: a later move to the heading must not land on that id's row. */
let owed: { id: string; at: number } | null = null;

export const usePickerFocus: typeof Web.usePickerFocus = (root) => {
  const focus = useFocusControl();
  const marks = useRef(new Map<string, FocusId>());
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return useMemo<Web.PickerFocus>(() => {
    const rootEl = () => termEl(root?.current);
    const firstIn = (el: TermEl | null): boolean => {
      const node = el?.__node() ?? null;
      return node ? focus.focusFirst(node, 'asked') : false;
    };
    /** Focuses the first control after `el` in the picker, in order. With `inOrder`, a box that is not laid out yet
     *  ends the walk (false: try again once it is) instead of being skipped for a later one. */
    const after = (el: TermEl, inOrder: boolean): boolean => {
      if (!el.isConnected) return true;
      const top = rootEl();
      for (let e: TermEl | null = el; e && e !== top; e = e.parentElement) {
        for (let s = e.nextElementSibling; s; s = s.nextElementSibling) {
          // Not laid out yet: the focus scope orders controls by where they are drawn, so "first" would be a guess.
          const n = s.__node();
          if (inOrder && (!n || n.width === 0 || n.height === 0)) return false;
          if (firstIn(s)) return true;
        }
      }
      return false;
    };
    /** Runs `move` after this tick, and again while it answers false (the new view is laid out a frame or two
     *  later), unless the picker went or something asked for the focus since. `last` runs when every try failed. */
    const defer = (move: () => boolean, last?: () => void): void => {
      const mine = ++asked;
      const go = (n: number): void => {
        setTimeout(() => {
          if (!alive.current || mine !== asked || move()) return;
          if (n + 1 < TRIES.length) go(n + 1);
          else last?.();
        }, TRIES[n]);
      };
      go(0);
    };
    return {
      mark: (id) => {
        const at = focus.current();
        if (id && at !== null) marks.current.set(id, at);
      },
      toEl: (x) => {
        const el = termEl(x);
        if (!el) return;
        // The id asked for just before (`if (!pf.toId(id)) pf.toEl(heading)`) comes first once its control is drawn.
        const id = owed !== null && owed.at === asked ? owed.id : null;
        owed = null;
        const own = (): boolean => {
          el.focus();
          const node = el.__node();
          return node !== null && focus.containsFocus(node);
        };
        asked += 1;
        if (id === null && own()) return;
        // A control registers with the focus scope after this commit's layout effects: try once it has. An element that
        // still takes no focus gives it to the first control after it inside the picker, else the picker's first.
        defer(
          () => !el.isConnected || (id !== null && focus.focusDomId(id)) || own() || after(el, true),
          () => {
            if (el.isConnected && !after(el, false)) firstIn(rootEl());
          },
        );
      },
      toId: (id) => {
        if (!id) return false;
        // A kit control that passes its web id on (a Button), as document.getElementById(id).focus().
        if (focus.focusDomId(id)) {
          asked += 1;
          return true;
        }
        const marked = marks.current.get(id);
        if (marked !== undefined) {
          focus.restore(marked);
          if (focus.current() === marked) {
            asked += 1;
            return true;
          }
          marks.current.delete(id);
        }
        const el = byId(rootEl(), id);
        if (el) {
          asked += 1;
          el.focus();
          return true;
        }
        // Not drawn yet (a control of the view this commit shows registers after its layout effects): asked again after
        // this tick. The answer is false, so a caller's fallback (toEl) still runs and takes this id with it.
        defer(() => focus.focusDomId(id));
        const mine = { id, at: asked };
        owed = mine;
        queueMicrotask(() => {
          if (owed === mine) owed = null;
        });
        return false;
      },
      toFirst: (box) => {
        const el = typeof box === 'string' ? byId(rootEl(), box) : termEl(box);
        if (!el) return false;
        defer(() => !el.isConnected || firstIn(el));
        return true;
      },
      fell: () => focus.current() === null,
      holds: (within, target) => termEl(within)?.contains(target) ?? false,
      later: (fn) => {
        setTimeout(() => {
          if (alive.current) fn();
        }, 0);
      },
    };
  }, [focus, root]);
};

/** In the terminal a key goes to the control with the focus and then to the shortcut handlers, newest first. This one is
 *  mounted with the picker, after the layer it stands in: it takes Escape before that layer closes. */
export const useBackKey: typeof Web.useBackKey = (back) => {
  useKeys((k) => {
    if (!back || k.name !== 'escape' || k.ctrl || k.meta) return false;
    back();
    return true;
  });
};
