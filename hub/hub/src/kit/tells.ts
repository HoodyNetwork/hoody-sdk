// What a box holds, written on the box as `data-<name>`, for CSS that would ask `.box:has(…)`: with such rules the browser works out the
// style of the whole page anew for every part that comes or goes. The mark is written before the browser draws, and nothing is drawn
// again for it. Where the component that draws the box knows the answer itself, it writes the attribute and needs none of this.
//   const tellsFiles = tells('data-with-files', `.${s.card}`);        once, outside the component; then on the PART:
//   <div ref={tellsFiles} …>                                          or ref={cond ? tellsFiles : undefined}
//   const holdsTable = holds('data-with-table', 'table');             for parts that others draw; on the BOX:
//   <div ref={holdsTable} …>
type Mark = `data-${string}`;
type Tell = (el: Element | null) => (() => void) | undefined;

const told = new WeakMap<Element, Map<string, number>>();

function count(box: Element, mark: string, by: 1 | -1): void {
  const marks = told.get(box) ?? new Map<string, number>();
  told.set(box, marks);
  const n = (marks.get(mark) ?? 0) + by;
  marks.set(mark, n);
  box.toggleAttribute(mark, n > 0);
}

/** The box around a part carries the mark exactly while the part is there. `box`: how many levels up it stands (1: the parent), or its
 *  selector: the nearest one around the part. */
export function tells(mark: Mark, box: number | string = 1): Tell {
  return (part) => {
    let at = part?.parentElement;
    if (typeof box === 'string') at = at?.closest(box);
    else for (let up = 1; up < box; up++) at = at?.parentElement;
    if (!at) return undefined;
    const found = at;
    count(found, mark, 1);
    return () => { count(found, mark, -1); };
  };
}

/** A part that scrolls by itself inside the page: the content area leaves the room for the bar to it (shell/AppShell.module.css). A page
 *  in a tile tells its tile, never the Board around it. A function of its own: loading this file calls nothing. */
export function tellsPageScrolls(part: Element | null): (() => void) | undefined {
  return tells('data-page-scrolls', '[data-page-tile], #hub-main')(part);
}

/** The box carries the mark exactly while it holds `what` (a selector, or a question about the box). Watched: parts that come and go
 *  anywhere in it, and the attributes named. For a small box, or one of a page: never for each row of a list. */
export function holds(mark: Mark, what: string | ((box: Element) => boolean), attributes?: readonly string[]): Tell {
  return (box) => {
    if (!box) return undefined;
    const say = () => { box.toggleAttribute(mark, typeof what === 'string' ? box.querySelector(what) !== null : what(box)); };
    const watch = new MutationObserver(say);
    watch.observe(box, { subtree: true, childList: true, ...(attributes ? { attributeFilter: [...attributes] } : {}) });
    say();
    return () => { watch.disconnect(); };
  };
}

/** Each direct part of the box that fits `part` carries the mark exactly while neither it is nor holds what the two say: `is`, a
 *  selector for the part itself, `what`, one for anything in it. For parts that others draw; watched and meant as `holds`.
 *  A watched box is never itself a direct part of another box watched for the same mark. */
export function lacks(mark: Mark, part: string, is: string, what: string, attributes: readonly string[]): Tell {
  return holds(mark, (box) => {
    for (const el of box.children) if (el.matches(part)) el.toggleAttribute(mark, !el.matches(is) && el.querySelector(what) === null);
    return false;
  }, attributes);
}
