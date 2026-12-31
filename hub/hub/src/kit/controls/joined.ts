// The classes of a row of tabs that is joined to its page (joined.module.css), for a row a page draws itself because the kit's Tabs
// does not fit it (links, a Bot's places). `host` holds the row and says the page's ground; `row` and `tab` are the row and one tab
// (open: aria-selected, aria-current or aria-pressed); `sheet` on an empty element after the row draws that ground. `over`: a row
// that stands on a card under it, and `corner`, on an empty element right after that row, at the card's upper start corner. `inCard`: a
// row inside a card, whose edge is the card's.
import s from './joined.module.css';

export const joinedTabs = { host: s.host ?? '', row: s.row ?? '', tab: s.tab ?? '', sheet: s.sheet ?? '', over: s.over ?? '', corner: s.corner ?? '', inCard: s.inCard ?? '' };
