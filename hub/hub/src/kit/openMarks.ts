// Marks the boxes that have something open in them, for styles that would otherwise ask `:has([aria-expanded='true'])`. One rule that asks
// so makes the browser style nearly the whole page anew whenever anything opens anywhere (app/conformance.hasmarks.test.ts).

/** `box`: what gets the `mark` while something that matches `open` stands in it (not the box itself). */
export interface OpenMark { box: string; open: string; mark: string }

/** Keeps the marks of all boxes under `root` true until the returned function is called, which takes them away. A mutation is told before
 *  the next drawing, so a mark is never a frame late. `names`: the attributes that `open` asks for. */
export function openMarks(root: Element, marks: readonly OpenMark[], names: readonly string[] = ['aria-expanded']): () => void {
  const ask = (box: Element, { open, mark }: OpenMark) => {
    const on = box.querySelector(open) !== null;
    if (box.hasAttribute(mark) !== on) box.toggleAttribute(mark, on);
  };
  const around = (el: Element | null | undefined, m: OpenMark) => {
    const box = el?.closest(m.box);
    if (box && root.contains(box)) ask(box, m);
  };
  const all = (from: ParentNode, m: OpenMark) => { for (const el of from.querySelectorAll(m.open)) around(el.parentElement, m); };
  for (const m of marks) all(root, m);
  const seen = new MutationObserver((changes) => {
    for (const m of marks) for (const { type, target, addedNodes, removedNodes } of changes) {
      if (type === 'attributes') { around(target.parentElement, m); continue; }
      for (const x of addedNodes) if (x instanceof Element) {
        if (x.matches(m.open)) around(x.parentElement, m);
        all(x, m);
      }
      // What was open can leave with its button: only a box that is marked has something to lose.
      if (removedNodes.length > 0 && target instanceof Element && target.closest(m.box)?.hasAttribute(m.mark)) around(target, m);
    }
  });
  seen.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: [...names] });
  return () => {
    seen.disconnect();
    for (const { mark } of marks) for (const box of root.querySelectorAll(`[${mark}]`)) box.removeAttribute(mark);
  };
}
