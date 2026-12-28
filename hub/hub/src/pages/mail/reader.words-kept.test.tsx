// Vitest: "Report" over an open email asks before an address of the Inbox without that email takes the note that was typed;
// an untouched one goes at once. The forms in the address: forms.words-kept.test.tsx and compose.words-kept.test.tsx.
import { afterEach } from 'vitest';
import { keepsWords, press, typed, WAIT } from '@app/testing.kept';
import { cleanup, screen } from '@app/testing';
import { MB_MAIN } from './fixtures';
import page from './page';
import strings from './strings.en.json';

afterEach(() => cleanup());

/** The pane's own header: the nearest one outside the conversation (each email has its own inside it). */
async function readerHeader(): Promise<HTMLElement> {
  const list = await screen.findByRole('list', { name: strings['reader.thread'] }, WAIT);
  let head: HTMLElement | undefined;
  for (let p = list.parentElement; p && !head; p = p.parentElement) head = [...p.querySelectorAll('header')].find((h) => !list.contains(h));
  if (!head) throw new Error('no header over the conversation');
  return head;
}

keepsWords(page, [
  {
    what: 'a report', at: `/mail?sel=${MB_MAIN}%2Ft0001`, without: '/mail', title: strings['report.title'], role: 'alertdialog',
    enter: async () => {
      await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
      await press('button', /more|actions|⋯/i, await readerHeader());
      await press('menuitem', new RegExp(strings['report.title']));
    },
    ...typed(strings['report.note'], 'It asks for my password'),
  },
]);
