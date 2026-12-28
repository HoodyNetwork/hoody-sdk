// Vitest: a new schedule asks before an address of this page without it takes what was typed, a command and the words
// for the AI; an untouched one goes at once.
import { afterEach, beforeEach } from 'vitest';
import { keepsWords, typed, type Filled } from '@app/testing.kept';
import { cleanup } from '@app/testing';
import { setAskForFixtures } from '@kit';
import page from './page';
import strings from './strings.en.json';
import { pickKind } from './testNew';

beforeEach(() => setAskForFixtures(true));
afterEach(() => { cleanup(); setAskForFixtures(false); });

/** A command: its kind first, then `words` typed in its field. */
const command = (words: Filled): Filled => ({
  fill: async (d) => {
    await pickKind(d, 'command');
    await words.fill(d);
  },
  holds: words.holds,
});

keepsWords(page, [
  { what: 'a command on a schedule', at: '/schedules?edit=new', without: '/schedules', title: strings['new.title'], ...command(typed(strings['nw.cmd'], 'rm -rf /tmp/cache')) },
  { what: 'words for the AI', at: '/schedules?edit=new', without: '/schedules', title: strings['new.title'], ...typed(strings['nw.ai.what'], 'every night') },
]);
