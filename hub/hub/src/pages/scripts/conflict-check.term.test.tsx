// Scripts at 80x24: a save retried over a conflict, held unknown ("may have gone through"), then proved written by Check
// again. The editor settles a conflict as live does; a settlement bound to the retry's own operation id (so a proof of an
// earlier Restore never clears a newer Save's conflict) is a structural change, not made here. The fixture state stays
// (conflictPending: its frames guard live's screen).
import { test } from 'bun:test';

test.todo('STRUCTURAL-TODO "Scripts editor conflict settlement bound to the retry\'s operation id": 80x24: a retried save held unknown, then proved written by Check again, settles the conflict');
