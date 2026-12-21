// A paste into the shell's own search lines (KD-M11): the palette and the realm menu's search edit their line key by
// key, and a bracketed paste reaches only the top layer's paste listeners (prim/Overlay.ts), of which they have none,
// as on the live Hub: the pasted query is lost. Taking a paste as one line is STRUCTURAL-TODO "keys/pointer"; input
// read at once with Enter is STRUCTURAL-TODO "burst class".
import { test } from 'bun:test';

test.todo('keys/pointer: palette: a pasted query is in the line, and filters');
test.todo('keys/pointer: realm menu: a pasted name filters the list');
test.todo('keys/pointer: realm menu: text with no match, then Esc clears it: the cursor is back and Enter picks');
test.todo('keys/pointer: a paste with line ends and control characters: one line of the printable text');
test.todo('keys/pointer: a 64 KiB paste is cut to a search line\'s length and takes well under a second');
test.todo('burst class: palette: a paste and Enter in one read open the pasted page, not the first row before it');
test.todo('burst class: palette: letters and Enter in one read open the typed page');
test.todo('burst class: realm menu: a paste and Enter in one read pick the pasted realm');
test.todo('burst class: realm menu: text with no match, then Ctrl+U, Down and Enter in one read pick the row after the start');
