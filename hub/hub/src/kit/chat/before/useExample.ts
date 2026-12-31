// The gray words of an empty message box: first the box's own invitation, then one good example after the other, a few seconds each. They
// hold still while the pointer is on the box and in a tab nobody looks at; a written text ends them. With reduced motion or Performance
// mode the first example stands there and nothing changes.
// Nothing is sent: the box offers the shown one (Composer `suggest`), a press or Tab writes it there.
import { useEffect, useState, type RefObject } from 'react';
import { motionOff } from '../../perf';
import { EXAMPLE_MS, nextExample } from './before.pure';

/** `examples`: in the page's language, best first; another list begins anew. `off`: nothing is offered. null: the box's own words. */
export function useExample(examples: readonly string[], box: RefObject<HTMLElement | null>, off = false): string | null {
  const key = examples.join('\n');
  const [shown, setShown] = useState({ key, at: -1 });
  const at = shown.key === key ? shown.at : -1;
  const count = examples.length;
  useEffect(() => {
    if (off || count === 0) return;
    const id = setInterval(() => {
      const el = box.current;
      if (motionOff() || document.hidden || !el || el.matches(':hover')) return;
      setShown((was) => ({ key, at: nextExample(was.key === key ? was.at : -1, count) }));
    }, EXAMPLE_MS);
    return () => clearInterval(id);
  }, [box, count, key, off]);
  if (off) return null;
  return examples[at < 0 && motionOff() ? 0 : at] ?? null;
}
