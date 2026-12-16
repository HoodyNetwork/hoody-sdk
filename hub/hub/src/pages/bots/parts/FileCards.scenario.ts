// Behaviour contract of a message's files (web and terminal). It holds no callback: the web cards read, save and delete
// a file through the page's own data hooks, proved by the page's browser spec (files.spec.ts); the terminal draws each file
// as one text line and offers none of those, so it does not read `bot` (FileCards.term.tsx).
import { scenarios } from '../../../kit/scenario-types';
import type { BotFileRef } from '../files.logic';
import { FileCards } from './FileCards';
import strings from '../strings.en.json';

const ORDERS: BotFileRef = { id: 'bf_7KQ2M9T4XW1HB3ZD', ref: 'f1', name: 'orders.csv', kind: 'csv', media: 'text/csv', state: 'bound', size: 28 };

export default scenarios('FileCards', FileCards, {
  ignored: { bot: 'the terminal reads, saves and deletes no file, so it needs no Bot to act on (FileCards.term.tsx)' },
  cases: [
    {
      name: 'a file shows by its name',
      steps: [],
      props: { files: [ORDERS] },
      expect: { nodes: [{ target: { text: /orders\.csv/ } }] },
    },
    {
      name: 'unreadable file data says so instead of listing files',
      steps: [],
      props: { files: null },
      expect: { nodes: [{ target: { text: strings['files.unreadable'] } }] },
    },
  ],
});
