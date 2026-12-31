// gateEnd: an answer that allows counts only with the end of what it allows in view. On the message box a question scrolls inside its
// dock and its answers stay in sight at the lower edge (GateDock.module.css), so the end can be hidden while Allow once is not; anywhere
// else the keyboard can stand on an answer that an opened command has pushed out of sight. Web only: in a terminal the answers follow
// the text, and the area keeps the focused one in view.

/** Rounding of a zoomed page. */
const SLACK_PX = 2;
/** How much of the text stays in sight over the card's last line when more follows the answers. */
const KEEP_PX = 48;

/** Brings the last line over the answers of this approval (`card`: the element around it) into view, in everything that scrolls around
 *  it. True when something had to move for that. False: it was in view or passed already, or nothing scrolls any further, so nobody
 *  can be held up here. */
export function gateToEnd(card: HTMLElement | null): boolean {
  const row = card?.querySelector('[data-gate-row]');
  const line = row?.previousElementSibling;
  if (!card || !row || !line) return false;
  let moved = false;
  for (let p = card.parentElement; p; p = p.parentElement) {
    if (p.scrollHeight - p.clientHeight <= SLACK_PX) continue;
    if (!p.matches('[data-gate-dock]') && !/auto|scroll/.test(getComputedStyle(p).overflowY)) continue;
    const view = p.getBoundingClientRect(), last = line.getBoundingClientRect(), answers = row.getBoundingClientRect();
    const bottom = Math.min(view.bottom, window.innerHeight);
    const under = last.bottom - Math.min(answers.top, bottom);
    if (under <= SLACK_PX) continue;
    // To the card's own end, but never past its last lines.
    const rest = Math.min(card.getBoundingClientRect().bottom - bottom, last.top - view.top - KEEP_PX);
    // On the map a card is drawn smaller than its own pixels.
    const scale = p.offsetHeight > 0 && view.height > 0 ? view.height / p.offsetHeight : 1;
    const was = p.scrollTop;
    p.scrollTop = was + Math.ceil(Math.max(under, answers.bottom - bottom, rest) / scale);
    if (p.scrollTop !== was) moved = true;
  }
  return moved;
}
