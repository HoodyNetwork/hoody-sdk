// Vitest: a reply to a notice asks before the list's own address takes the notice away with what was typed; a notice only
// read goes at once.
import { afterEach, beforeEach } from 'vitest';
import { keepsWords, typed } from '@app/testing.kept';
import { cleanup } from '@app/testing';
import { resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { resetDraftsForTests } from './abuse';
import { NOTICE_PLAIN, resetAbuseFixtures } from './fixtures';
import page from './page';
import strings from './strings.en.json';

beforeEach(() => {
  resetAttempts();
  resetChanges();
  resetDraftsForTests();
  resetAbuseFixtures();
});
afterEach(() => cleanup());

const LIST = '/notifications/notices';

keepsWords(page, [
  { what: 'a reply to a notice', at: `${LIST}?sel=${NOTICE_PLAIN}`, without: LIST, title: /./, ...typed(strings['an.reply.label'], 'It was a test server.') },
]);
