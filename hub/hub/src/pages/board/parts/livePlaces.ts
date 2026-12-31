// Where the tiles and the dividers stand while a divider is dragged: written straight onto the elements, so the Board is not
// drawn again for every move.
//
// Contract, in plain words:
//   - putPlace(el, box) writes a box, putDivider(el, box, percent) also what the divider tells a screen reader.
//   - Nothing is remembered here. The Board writes the dragged places after each of its own draws while the divider is held,
//     and its own places once when it is let go (BoardView.tsx): React writes only what differs from its last draw, so what
//     was written here has to be written back.
import type { Box } from '../model/geom';

const SIDES = ['left', 'top', 'width', 'height'] as const;

export function putPlace(el: HTMLElement | null | undefined, box: Box | null | undefined): void {
  if (!el || !box) return;
  for (const side of SIDES) el.style[side] = `${box[side]}px`;
}

export function putDivider(el: HTMLElement | null | undefined, box: Box, percent: number): void {
  putPlace(el, box);
  const line = el?.querySelector('[role="separator"]');
  line?.setAttribute('aria-valuenow', String(percent));
  line?.setAttribute('aria-valuetext', `${percent} %`);
}
