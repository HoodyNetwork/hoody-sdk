// Vitest: "Report" over an open email asks before an address of the Inbox without that email takes the note that was typed;
// an untouched one goes at once. The forms in the address: forms.words-kept.test.tsx and compose.words-kept.test.tsx.
import { afterEach } from 'vitest';
import { keepsWords, press, typed } from '@app/testing.kept';
import { cleanup } from '@app/testing';
import { MB_MAIN } from './fixtures';
import { mailMenu, replyButton } from './list.testkit';
import page from './page';
import strings from './strings.en.json';

afterEach(() => cleanup());

keepsWords(page, [
  {
    what: 'a report', at: `/mail?sel=${MB_MAIN}%2Ft0001`, without: '/mail', title: strings['report.title'], role: 'alertdialog',
    enter: async () => {
      await replyButton();
      await mailMenu();
      await press('menuitem', new RegExp(strings['report.title']));
    },
    ...typed(strings['report.note'], 'It asks for my password'),
  },
]);
