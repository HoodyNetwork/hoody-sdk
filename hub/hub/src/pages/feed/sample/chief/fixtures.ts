// Fixture data only: the Bot Chief of the sample. It tells the story (story/fixtures.ts) in its order, keeps what was answered to each
// chapter, and holds the page as it is at the moment. sampleEngine.ts asks it for the next card. When the story is through, `more` goes
// on for somebody who answers, without an end, and never says the same twice.
import { CHAPTERS, COMMANDS, ask, small, type Reply, type Tale, type Work } from '../story/fixtures';
import { LINES, NPM, escaped, pageHtml, tabSvg, terminal, versionsHtml, type Page } from '../things/fixtures';

/** Something the Bot has made of an answer from the day before. Its card comes after so many others. */
export interface Before { after: number; question: string; value: string; work: Work }

/** What the Bot is making for so long that somebody can watch it, and what it is in the end. */
export interface Growing { title: string; what: string; show: { kind: 'page'; text: string }; work: Work }

/** An idea, or a question about one of a few topics. */
const about = ({ kind, topic }: Tale): string => (kind === 'idea' ? 'idea' : topic ?? '');
const lower = (v: string): string => v.charAt(0).toLowerCase() + v.slice(1);

export class Chief {
  private page: Page = { top: 'none', line: LINES[0], install: [NPM], copy: false, price: '9 €', demo: 'dark', words: '', look: 0 };
  /** The chapters that were told, and what was answered to them. */
  private readonly told = new Set<string>();
  private readonly answers = new Map<string, { question: string; reply: Reply }>();
  private count = 0;

  /** What was answered when the Feed was made, the day before the story begins. */
  readonly before: readonly Before[] = [
    { after: 5, question: 'What should stand in the browser tab?', value: 'A small picture', work: { ms: 0, done: 'The picture for the browser tab is drawn.', body: 'It can still be read at 16 pixels.', file: 'tab.svg', text: tabSvg() } },
    { after: 17, question: 'When should the tests run?', value: 'Every night', work: { ms: 0, done: 'The tests ran last night. All 41 passed.', body: 'It took them 38 seconds.', file: 'night.txt', text: '02:00   41 tests\n\ndeploy    12 passed\nlogin      6 passed\nlogs       5 passed\nothers    18 passed\n\n02:00   done, 38 seconds' } },
    { after: 28, question: 'What is still missing on the page?', value: 'All versions, in one place', work: { ms: 0, done: 'The page with all versions is up.', body: 'It grows by itself with each release.', file: 'versions.html', text: versionsHtml() } },
  ];

  /** A story with this one has an end: no card is made of an answer, and each finished thing has a card of its own. */
  readonly growing: Growing | null = null;
  /** What was finished before the story begins, for a Bot that keeps a list of it. */
  readonly ready: readonly Work[] = [];

  /** How many cards of each sort were ignored. Of one that was ignored twice the others come last. */
  private readonly ignored = new Map<string, number>();
  ignores(tale: Tale, by: 1 | -1): void {
    this.ignored.set(about(tale), (this.ignored.get(about(tale)) ?? 0) + by);
  }
  isUnwanted(tale: Tale): boolean {
    return about(tale) !== '' && (this.ignored.get(about(tale)) ?? 0) >= 2;
  }

  /** The next chapter that was not told yet. `mayGoOn`: when the story is through, one more card after it; null: none. */
  next(mayGoOn: boolean): Tale | null {
    const left = CHAPTERS.filter((c) => !c.isCalled && !this.told.has(c.id));
    const chapter = left.find((c) => !this.isUnwanted(this.retold(c.id)!)) ?? left[0];
    return chapter ? this.tell(chapter.id) : mayGoOn ? this.more(this.count++) : null;
  }
  /** A chapter that the Bot thinks of now; null: it was told already. */
  called(id: string): Tale | null {
    return this.told.has(id) ? null : this.tell(id);
  }
  private tell(id: string): Tale | null {
    this.told.add(id);
    return this.retold(id);
  }
  /** The chapter as it is told now, with what was answered since. */
  retold(id: string): Tale | null {
    const chapter = CHAPTERS.find((c) => c.id === id);
    return chapter ? { ...chapter.tell({ said: (x) => this.answers.get(x)?.reply, page: () => this.page, changed: (change, w) => this.changed(change, w) }), id } : null;
  }
  /** It comes once more, in its turn: what it goes on from was taken back. */
  untell(id: string): void {
    this.told.delete(id);
  }

  hears({ id, title }: Tale, reply: Reply): void {
    if (id) this.answers.set(id, { question: title, reply });
  }
  forgets(id: string): void {
    this.answers.delete(id);
  }
  /** The answer a card goes on from. */
  answerTo(id: string): { question: string; reply: Reply } | undefined {
    return this.answers.get(id);
  }

  /** The same thing done in another way, after a "Not like this" with its reason. */
  again(was: Pick<Work, 'file' | 'text'>, words: string): Work {
    if (was.file === '') return { ms: 4000, done: 'Now it is done.', body: 'With what you told me.', file: '', text: '' };
    if (was.file === 'index.html') return this.changed({ look: this.page.look + 1, words: escaped(words) }, { done: 'The page is done again, with your words.', body: 'The one before is kept.' });
    const isText = !/\.(html|svg)$/.test(was.file);
    return { ms: 5000, done: 'It is done again, with your words.', body: isText ? 'It is shorter now. The one before is kept.' : 'The one before is kept.', file: was.file, text: isText ? [words, '', ...was.text.split('\n').slice(0, 6)].join('\n') : was.text };
  }

  /** The same thing after another answer to its question. null: it names none. */
  instead(_choice: string): Work | null {
    return null;
  }

  /** "Not like this" without a reason: the Bot asks back, and the answer is the reason. */
  different(title: string, was: Pick<Work, 'file' | 'text'>): Tale {
    return ask(`What should be different about “${small(title.replace(/\.$/, ''))}”?`, [['Shorter'], ['Calmer'], ['Something else in it']], { topic: 'look', starts: (r) => this.again(was, r.text) });
  }

  /** The page after a change. It is drawn when the work is done, so two changes at once both stand on it. */
  private changed(change: Partial<Page>, w: Pick<Work, 'done' | 'body' | 'next'>): Work {
    const draw = (): string => {
      this.page = { ...this.page, ...change };
      return pageHtml(this.page);
    };
    let html: string | null = null;
    return { ms: 5000, ...w, file: 'index.html', get text() { return (html ??= draw()); } };
  }

  /** After the story: four kinds of cards about 14 commands, then one release after the other. No two are the same. */
  private more(n: number): Tale {
    const round = Math.floor(n / 4);
    const c = COMMANDS[(round + (n % 4) * 4) % COMMANDS.length]!;
    if (round < COMMANDS.length) {
      const help = `Usage: my-cli ${c} [folder]`;
      return ([
        {
          kind: 'question', topic: 'words', title: `What should the docs of “${c}” show first?`, choices: [['An example'], ['All its options'], ['What can go wrong']],
          starts: (r) => ({ ms: 5000, done: `The page about “${c}” is written.`, body: 'Its example was run once.', file: `docs-${c}.md`, text: `# ${c}\n\n${r.text}:\n\n    my-cli ${c}` }),
          heard: (r) => (r.id === 'a' ? ask(`The docs of “${c}” begin with an example. A short one, or one from real life?`, [['Short'], ['From real life']], { topic: 'words' })
            : r.id === 'b' ? ask(`“${c}” has nine options. All of them on the page, or only the usual ones?`, [['All nine'], ['The usual ones']], { topic: 'order' })
            : r.id === 'c' ? ask(`What goes wrong with “${c}” most of the time: the network, or the login?`, [['The network'], ['The login'], ['Look it up in the issues']], { topic: 'facts' }) : null),
        },
        {
          kind: 'question', title: `Two help texts for “${c}”. Which one is clearer?`, choices: [['The short one', '', terminal(help)], ['The one with an example', '', terminal(help, `Try:   my-cli ${c} ./my-app`)]],
          starts: () => ({ ms: 4500, done: `“${c}” has its new help text.`, body: 'The other commands keep theirs.', file: `help-${c}.txt`, text: help }),
        },
        {
          kind: 'idea', title: `“${c}” could say at its end what to do next.`, body: 'One line. It saves a look at the docs.', show: terminal(`$ my-cli ${c}`, 'Done.', `Next: my-cli ${COMMANDS[(COMMANDS.indexOf(c) + 1) % COMMANDS.length]!}`),
          starts: () => ({ ms: 4500, done: `“${c}” says what to do next.`, body: 'Only when a person reads along, not in scripts.', file: `next-${c}.txt`, text: `$ my-cli ${c}\nDone.` }),
        },
        {
          kind: 'question', title: `How much should “${c}” print while it works?`, choices: [['One line'], ['Every step'], ['Only errors']],
          starts: (r) => ({ ms: 4500, done: `“${c}” prints ${lower(r.text)} now.`, body: 'All 41 tests pass.', file: `prints-${c}.txt`, text: `$ my-cli ${c}\nDone in 4 s.` }),
          heard: (r) => (r.id === 'own' ? null : ask(`“${c}” prints ${lower(r.text)}. And in scripts, where nobody reads along?`, [['The same'], ['Nothing at all']], { topic: 'facts' })),
        },
      ] satisfies Tale[])[n % 4]!;
    }
    const version = `1.${7 + (n - 4 * COMMANDS.length)}.0`;
    return {
      kind: 'question', topic: 'order', title: `What should ${version} be about?`, body: 'I collect what fits, and leave the rest for the one after.', choices: [['Fewer errors'], ['More speed'], ['One new command']],
      starts: (r) => ({ ms: 5000, done: `The list for ${version} is written.`, body: 'Four small things, one of them for beginners.', file: `plan-${version}.md`, text: `# ${version}\n\n${r.text}. Four things fit.` }),
      heard: (r) => (r.id === 'own' ? null : ask(`${version} is about “${lower(r.text)}”. In January, or when it is ready?`, [['In January'], ['When it is ready']], { topic: 'facts' })),
    };
  }
}
