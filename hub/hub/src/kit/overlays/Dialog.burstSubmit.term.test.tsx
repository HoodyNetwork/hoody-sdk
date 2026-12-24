// A dialog's primary acts on the fields exactly as they were at its Enter (or click), keys of the same terminal read
// included and keys after it excluded.
// Every case below: Create pull request's shape (Title, a multiline Body, Base branch; Enter in a one-line field presses
// Create) plus a checkbox (as Draft), the stubbed sender counted; "a click" is a mouse press and release in the same read
// as the keys.
import { test } from 'bun:test';

test.todo('one read: a paste and Enter in the focused Base branch field: the send carries the pasted branch, not ""');
test.todo('one read: typed text and Enter in a one-line field: the send carries every key typed before Enter');
test.todo('one read: Tab from Body, a paste into Base branch, Enter: the send carries the pasted branch');
test.todo('one read: two Enters on a dialog whose action sets busy: one send');
test.todo('one read: Enter in a one-line field, then a click on the checkbox: one send, carrying the checkbox as it was at Enter');
test.todo('one read: a paste into the focused Base branch, then a click on Create: one send, carrying the pasted branch');
test.todo('one read: a click on the scrim, then Enter: the dialog closes, nothing is sent');
test.todo('one read: Tab from Body to Base branch, Enter, then a click on the checkbox: one send, carrying the checkbox as it was at Enter');
test.todo('one read: Tab from Body to Base branch, a paste, then a click on Create: one send, carrying the pasted branch');
test.todo('one read: Tab from Body, a click on the scrim, then Enter: the dialog closes, nothing is sent');
test.todo('one read: Tab from Body to Base branch, then two Enters: at most one send');
test.todo('one read: Enter in an empty Title, then "Fix": nothing is sent (keys after Enter are not its)');
test.todo('one read: Enter in a one-line field drawn "F", then Backspace: the send carries "F"');
