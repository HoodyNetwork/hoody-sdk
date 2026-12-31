// Fixture data only: four Bots in one Feed. Chief asks about the page of my-cli and changes it with each answer, Support asks two
// questions of its own, Ledger has a price table from an answer, Notes has nothing to ask. Nothing here is real, nothing is sent.
import { Chief, type Growing } from '../chief/fixtures';
import type { Tale, Work } from '../story/fixtures';
import { LINES, NPM, pageHtml } from '../things/fixtures';

const work = (file: string, name: string, done: string, body: string, text: string): Work => ({ ms: 0, file, name, done, body, text });

/** The answers of the hours before, with what each became: the newest last. */
export const BEFORE = [
  { bot: 'chief', question: 'Which demo goes on top?', value: 'A deploy in one line', work: work('demo.txt', 'Demo for the top', 'The demo is recorded.', 'It takes eleven seconds.', '$ my-cli deploy\nBuilding ... 4 s\nOnline: https://my-app.example\nDone in 11 seconds') },
  { bot: 'ledger', question: 'What should the paid plan cost?', value: '$9', work: work('prices.md', 'Price table', 'The price table is ready.', 'Free, $9 and $24.', '# Prices\n\nSolo    $0\nPro     $9\nTeam   $24\n') },
  { bot: 'chief', question: 'Which install command goes first?', value: 'npm', work: work('index.html', 'Landing page', 'The page has its install line.', 'It stands right under the name.', pageHtml({ top: 'line', line: LINES[0], install: [NPM], copy: false, price: '$9', demo: 'dark', words: '', look: 0 })) },
] as const;

export class Team extends Chief {
  override readonly before = [];
  override readonly growing: Growing = {
    title: 'Your release notes', what: 'the release notes', show: { kind: 'page', text: pageHtml({ top: 'none', line: '1.5.0', install: [NPM], copy: false, price: '', demo: 'light', words: '', look: 0 }) },
    work: work('release-notes.md', 'Release notes', 'The release notes are written.', 'Three changes, one line each.', '# 1.5.0\n\n+ Login stays valid for 30 days\n+ deploy starts twice as fast\n- A crash with spaces in a folder name\n'),
  };
  override readonly ready = BEFORE.map((x) => x.work);
  private asked = 0;

  /** The first five of the story, and then an end: with it one sees what the page says when all is answered. */
  override next(): Tale | null {
    return this.asked++ < 5 ? super.next(false) : null;
  }
  override called(): null {
    return null;
  }

  /** What is done to the page goes by its name among the finished things. */
  override retold(id: string): Tale | null {
    const tale = super.retold(id);
    const starts = tale?.starts;
    return tale && starts ? { ...tale, starts: (r) => { const w = starts(r); return w && w.file === 'index.html' ? { ms: 3000, done: w.done, body: w.body, file: w.file, name: 'Landing page', get text() { return w.text; }, ...(w.next ? { next: w.next } : {}) } : w; } } : tale;
  }
}
