// A paste into the shell's own search lines (the palette and the realm menu's search), which edit their line key by key.
import { test } from 'bun:test';

test.todo('palette: a pasted query is in the line, and filters');
test.todo('realm menu: a pasted name filters the list');
test.todo('realm menu: text with no match, then Esc clears it: the cursor is back and Enter picks');
test.todo('a paste with line ends and control characters: one line of the printable text');
test.todo('a 64 KiB paste is cut to a search line\'s length and takes well under a second');
test.todo('palette: a paste and Enter in one read open the pasted page, not the first row before it');
test.todo('palette: letters and Enter in one read open the typed page');
test.todo('realm menu: a paste and Enter in one read pick the pasted realm');
test.todo('realm menu: text with no match, then Ctrl+U, Down and Enter in one read pick the row after the start');
