// CutFrame in the terminal: one bordered box in the panel line (the Card's), the content inside it with one cell of
// padding. A cell grid has no slanted corner, so `cut` is ignored, and nothing is measured: the web's ResizeObserver
// only sized the SVG edge, which the border replaces (the web one crashed Billing under strict globals). The frame is
// a prim box, so the caller's classes (className, innerClassName) and inline style are not drawn; its name and role
// (aria-label, role; an article/section tag as the role when none is given) go to the semantics tree. A ticket draws as
// the same box: its stub (`footer`) follows the content, and the notches, perforation and tickets behind are web only.
import type * as Web from './CutFrame';
import { Box } from '../../term/prim';
import type { Role } from '../../term/prim/semantics';

export type { CutFrameProps, FrameOf, TicketKind, TicketSeam, TicketSpec } from './CutFrame';

/** The web outline formula, kept for callers that import it (CardEdge); the terminal draws no path. */
export const cutFramePath: typeof Web.cutFramePath = (w, h, cut) => {
  const r = w - 0.5;
  const b = h - 0.5;
  return `M0.5 0.5H${r}V${b - cut}L${r - cut} ${b}H0.5Z`;
};

/** The ticket geometry of the web frame, kept for callers that import it; the terminal draws a plain box. */
export const TICKET_NOTCH: typeof Web.TICKET_NOTCH = { half: 10, depth: 11, dash: 3, gap: 4, inset: 17 };
export const ticketPoints: typeof Web.ticketPoints = (w, h, cut) => [[0, 0], [w, 0], [w, h - cut], [w - cut, h], [0, h]];
export const pointsPath: typeof Web.pointsPath = (pts) => pts.map(([x, y], k) => `${k === 0 ? 'M' : 'L'}${x} ${y}`).join('') + 'Z';

/** No frame is measured in a terminal: the size only feeds the SVG line of the web's slanted corner, which a cell grid
 *  does not draw. A caller (CardEdge) gets null, its "not measured yet" answer, and draws no path. */
export const useFrameSize: typeof Web.useFrameSize = () => null;

/** A terminal reads no look from a page element and rounds no corner: a card edge keeps the kit's own cut, square
 *  (CardEdge, whose path a terminal never draws: useFrameSize answers null). */
export const useFrameCorner: typeof Web.useFrameCorner = (_ref, _of, _mark, cut) => ({ cut, round: 0, lookRound: 0 });

const TAG_ROLE: Partial<Record<string, Role>> = { article: 'article', section: 'region' };

/** Terminal CutFrame — frame a surface with the shared cut corner. */
export const CutFrame: typeof Web.CutFrame = (p) => {
  const role = (p.role as Role | undefined) ?? TAG_ROLE[p.as ?? 'div'];
  const name = p['aria-label'];
  return (
    <Box dir="column" border borderColour="line" padX={1} grow={1} shrink={0} sem={role || name ? { ...(role ? { role } : { role: 'group' }), ...(name ? { name } : {}) } : undefined}>
      {p.children}
      {p.footer}
    </Box>
  );
};
