// A dialog's primary acts on the fields exactly as they were at its Enter (or click), keys of the same terminal read
// included and keys after it excluded. Today it does not (the terminal burst class): onPrimary runs with the last
// render's values, so the keys of the read before Enter are missing. Create pull request's shape (Title, a multiline Body,
// Base branch; Enter in a one-line field presses Create) shows it:
//   - Base branch focused and drawn, one read `\x1b[200~release\x1b[201~\r`: the field shows "release", the send has base "";
//   - Base branch focused and drawn, one read `release\r`: the same;
//   - Title drawn "Fix", Body focused and drawn, one read `\t\x1b[200~release\x1b[201~\r`: the paste never reaches Base
//     branch and nothing is sent.
// Two partial fixes do not hold. An engine focus kept in step with the store makes the third case the first (base ""), and
// with Tab first makes a scrim click then Enter close AND send, and two Enters send twice. A press deferred to the commit
// takes in keys after Enter (Enter on an empty title then "Fix" sends "Fix"; Enter on "F" then Backspace sends nothing),
// lets a click in the same read change the values, and runs after a close. The fix is an ordered input model for keys,
// pastes and clicks, with state updated inside the dispatch.
// Every case below: Create pull request's shape plus a checkbox (as Draft), the stubbed sender counted; "a click" is a
// mouse press and release in the same read as the keys.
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
