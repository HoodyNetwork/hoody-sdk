// Scripts at 80x24: a save retried over a conflict, held unknown ("may have gone through"), then proved written by Check
// again. The fixture state is conflictPending.
import { test } from 'bun:test';

test.todo('80x24: a retried save held unknown, then proved written by Check again, settles the conflict');
