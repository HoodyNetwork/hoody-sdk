// PickerPanel.term: the cursor and mark beside a long label, and a capped list with figures lines. Still to do; the
// cases are kept here as it.todo.
//
// Beside a long label "(•" and ")" break over two lines (the create drawer's region list at 80x24). A cursor and mark
// that never shrink leave the label the only part that gives way, which erased a computer's name at 80 columns; a
// label/aside rule must also keep two computers of one name in two realms apart. A capped list counts a row as one line
// while its figures take a second, and counting the figures line has to keep the cursor's row in view.
import { it } from 'bun:test';

const CW = 'STRUCTURAL-TODO "terminal cell width: one measure for menus and pickers"';
const CAP = 'STRUCTURAL-TODO "picker cap with figures lines"';
it.todo(`${CW}: a long label beside the cursor and mark: "(•)" stays whole on the row's line, the label is cut with "…"`);
it.todo(`${CW}: at 80 columns a computer row keeps cells of its name beside a long realm and place`);
it.todo(`${CW}: two computers of one name in two realms still read apart when the row is short`);
it.todo(`${CAP}: maxRows counts the figures line, so the first maxRows rows show whole and the next one does not`);
it.todo(`${CAP}: maxRows={1}, three rows with figures 1 GB to 3 GB, Tab, End, Space: row 3 is selected and shown, at 80x24 and 120x40`);
