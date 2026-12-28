// Fixture data only: the story of the sample "chief", chapter after chapter. A developer's command-line tool gets a page, an install
// command, docs, a release and its next plans, and the Bot Chief asks, does and thinks ahead. Nothing here is real: no model is asked,
// nothing is sent, published or paid.
//
// A chapter is told with what was answered before: many go on from an earlier answer and say so, and each can also be told to somebody
// who has only gone past. An answer brings one new card that knows it (`heard`): another answer, another card.
import { LINES, NPM, THREE, demoOf, docsHtml, escaped, headOf, howSvg, pageHtml, shareSvg, statusHtml, terminal, text, type Look, type Page } from '../things/fixtures';

/** What the Bot does with an answer. */
export interface Work {
  ms: number;
  /** The finished thing: the title of its card, a sentence, and the thing itself (`file` '': nothing to show). The Bot's reply begins
   *  with the first two. */
  done: string;
  body: string;
  file: string;
  text: string;
  /** It could not be done: what the Bot needs. */
  needs?: string;
  /** The chapters the Bot thinks of next. */
  next?: string[];
  /** Its name among the finished things. */
  name?: string;
  /** The other answer to its question, where that had two. */
  other?: { choice: string; text: string } | null;
}
/** `own`: somebody's own words. `good`: to an idea. */
export interface Reply { id: 'a' | 'b' | 'c' | 'd' | 'own' | 'good'; text: string }

export interface Tale {
  /** The chapter it is of; none for a card that only follows an answer. */
  id?: string;
  kind: 'question' | 'idea';
  title: string;
  body?: string;
  why?: string;
  /** The chapter whose answer it goes on from. */
  from?: string;
  /** What it is about, in the agent's own words for it: a card without `show` gets its drawing by that. */
  topic?: 'scope' | 'order' | 'look' | 'words' | 'facts' | 'offer';
  show?: Look;
  /** The answer, a few words under it, and what it would look like. */
  choices?: [string, string?, Look?][];
  /** The answer the Bot has a reason to take; its reason is `why`. Most questions have none. */
  takes?: 'a' | 'b' | 'c' | 'd';
  /** What the Bot does with it; null: it is only good to know. */
  starts?: (r: Reply) => Work | null;
  /** The answer only fills a gap: the thing is finished at once, and the Bot only hears of it. */
  fills?: (r: Reply) => Work;
  /** The new card that knows this answer. null: the card that is due next is made anew and names it. */
  heard?: (r: Reply) => Tale | null;
}

export interface Teller {
  /** What was answered to a chapter; undefined: nothing yet. */
  said: (chapter: string) => Reply | undefined;
  page: () => Page;
  /** The page after a change, drawn when the work is done: two changes at once both stand on it. */
  changed: (change: Partial<Page>, w: Pick<Work, 'done' | 'body' | 'next'>) => Work;
}
/** `isCalled`: only told after what led to it. */
export interface Chapter { id: string; isCalled?: true; tell: (t: Teller) => Tale }

export const small = (v: string): string => (v.length <= 48 ? v : `${v.slice(0, 47).trimEnd()}…`);
export const ask = (title: string, choices: Tale['choices'], more: Partial<Tale> = {}): Tale => ({ kind: 'question', title, ...(choices ? { choices } : {}), ...more });
/** `from` only where that chapter was answered, for a card says what it goes on from. */
const after = ({ said }: Teller, chapter: string): Partial<Tale> => (said(chapter) ? { from: chapter } : {});
const file = (name: string, content: string, done: string, body: string, more: Partial<Work> = {}): Work => ({ ms: 5000, done, body, file: name, text: content, ...more });

const REPLY = ['Hi, and sorry for the trouble.', '', 'my-cli needs Node 22 or newer. You can see yours with:', '', '    node --version', '', 'With an older one the install stops with "unsupported engine".', 'After the update this works again:', '', `    ${NPM}`];
const CRASH = '- A crash when the folder has a space in its name';
const CHANGES = ['1.5.0', '', '+ Login stays valid for 30 days', '+ deploy starts twice as fast', CRASH];
/** Whoever wants only the crash out gets a small version, and everything after it speaks of that one. */
const isSmall = ({ said }: Teller): boolean => said('release')?.id === 'b';
export const COMMANDS = ['deploy', 'login', 'logs', 'init', 'env', 'rollback', 'domains', 'open', 'status', 'link', 'remove', 'scale', 'dev', 'whoami'] as const;
const STEPS = ['1  npm install -g my-cli', '2  my-cli login', '3  my-cli init', '4  my-cli deploy'];
const NO_NET = { short: terminal('error: no network', 'run: my-cli deploy, once you are online'), friendly: terminal('There is no network right now.', 'Nothing was changed. Try once more when you are online.') };

export const CHAPTERS: readonly Chapter[] = [
  // ── the page ────────────────────────────────────────────────────────────────────
  {
    id: 'top', tell: ({ page, changed }) => ask('Your page is up. What should visitors see first?', [['The demo'], ['The price'], ['One sentence about what it does']], {
      show: { kind: 'page', text: pageHtml(page()) },
      starts: (r) => (r.id === 'own'
        ? changed({ words: escaped(r.text), top: 'line' }, { done: 'The page is changed the way you said.', body: 'Your words stand at the top.', next: ['install'] })
        : changed({ top: r.id === 'a' ? 'demo' : r.id === 'b' ? 'price' : 'line' }, { done: r.id === 'a' ? 'The demo is at the top now.' : r.id === 'b' ? 'The price is at the top now.' : 'The sentence is at the top now.', body: 'Everything else moved one place down.', next: ['install'] })),
      heard: (r) => (r.id === 'a' ? ask('The demo comes first, and it takes 11 seconds. Is that right for the top?', [['Yes'], ['Shorter, 5 seconds'], ['Let it run again and again']], { topic: 'look' })
        : r.id === 'b' ? ask('With the price first, visitors ask what is free. Say it right beside it?', [['Yes, in three words'], ['No, further down']], { topic: 'offer' })
        : r.id === 'c' ? ask('One sentence comes first. Should it say what the tool does, or what one has in the end?', [['What it does'], ['What one has in the end']], { topic: 'words' }) : null),
    }),
  },
  {
    id: 'line', tell: ({ changed }) => ask('Two first lines for it. Which one sounds like you?', LINES.map((l, i): [string, string, Look] => [l, i === 0 ? 'short, a little loud' : 'calm', headOf(l)]), {
      why: 'your README',
      starts: (r) => changed({ line: escaped(r.text) }, { done: 'Your first line is on the page.', body: 'It is the title in search results too.' }),
      heard: (r) => (r.id === 'a' ? ask('“One command.” is a promise. Should the docs keep to one command as well?', [['Yes, one on each page'], ['No, there all of them']], { topic: 'words' })
        : r.id === 'b' ? ask('“From your laptop to the web.” is calm. Should the error texts sound as calm?', [['Yes, all 23'], ['No, short is better there']], { topic: 'words' }) : null),
    }),
  },
  {
    id: 'reply', tell: () => ({
      kind: 'idea', title: '17 people asked why the install fails. One reply would fit all of them.', body: 'I write it, and you read it before anybody gets it.', why: '22 issues of December',
      show: terminal('$ npm install -g my-cli', 'npm error code EBADENGINE', 'npm error Unsupported engine: needs node 22'),
      starts: (r) => file('reply.md', (r.id === 'own' ? [r.text, '', ...REPLY] : REPLY).join('\n'), 'The reply is written. Nobody has it yet.', 'Sending it to the 17 needs your yes in the chat.', { ms: 6000, next: ['others'] }),
      heard: (r) => (r.id === 'good' ? ask('The reply to the 17: only the way out, or the reason too?', [['Only the way out', 'two lines'], ['The reason too', 'ten lines']], { topic: 'words' }) : null),
    }),
  },
  {
    id: 'node', tell: () => ask('The README says Node 20, the code needs Node 22. Which one is right?', [['Node 22', 'I change one line in the README'], ['Node 20', 'I make the code run on it']], {
      why: 'README.md, read this morning', show: text('README.md, line 14', '', '- You need Node 20 or newer.', '+ You need Node 22 or newer.'), takes: 'a',
      starts: (r) => (r.id === 'b'
        ? file('tests.txt', 'Node 20   41 passed\nNode 22   41 passed', 'It runs on Node 20 too.', 'Two calls were too new. All 41 tests pass on both.', { ms: 6500 })
        : file('readme.txt', '- You need Node 20 or newer.\n+ You need Node 22 or newer.', 'The README says Node 22 now.', 'One line, nothing else.')),
      heard: (r) => (r.id === 'a' ? ask('So Node 22 it is. Should the tool say so by itself when it meets an older one?', [['Yes, with the way to update'], ['No, the README is enough']], { topic: 'facts' })
        : r.id === 'b' ? ask('If Node 20 is right: how long do you want to keep it?', [['Until spring'], ['As long as it is in use']], { topic: 'facts' }) : null),
    }),
  },
  {
    id: 'docs', tell: () => ask('There are no docs yet. Where should they begin?', [['With the first deploy', 'three minutes to read'], ['With a list of all commands', '14 of them'], ['With the config file']], {
      topic: 'words',
      starts: (r) => file('docs-1.md', r.id === 'b' ? `# All commands\n\n${COMMANDS.map((c) => `- my-cli ${c}`).join('\n')}` : `# ${r.id === 'c' ? 'The config file' : 'Your first deploy'}\n\n1. Install it:\n\n    ${NPM}\n\n2. In the folder of your app:\n\n    my-cli deploy\n\n3. Open the address it prints. That is all.`, 'The docs have a first page.', 'I followed it word by word on an empty computer.', { ms: 6500, next: ['second'] }),
      heard: (r) => (r.id === 'a' ? ask('The first deploy: with the reader’s own app, or with a small one to try?', [['Their own'], ['A small one to try']], { topic: 'scope' })
        : r.id === 'b' ? ask('A list of 14 commands: by name, or by how often they are used?', [['By name'], ['By how often']], { topic: 'order' })
        : r.id === 'c' ? ask('The config file has 22 settings. Explain all, or the five that are ever changed?', [['All 22'], ['The five']], { topic: 'order' }) : null),
    }),
  },
  {
    id: 'demo', tell: ({ changed }) => ask('The demo can be dark or light. Which one fits?', [['Dark', 'like most terminals', demoOf('dark')], ['Light', 'easier to read outside', demoOf('light')]], {
      why: '26 of your 40 screenshots are dark', takes: 'a',
      starts: (r) => changed({ demo: r.id === 'b' ? 'light' : 'dark' }, { done: 'The demo is recorded again.', body: 'Eleven seconds, without a sound.' }),
      heard: (r) => (r.id === 'a' ? ask('A dark demo stands on a white page. Should the page be dark as well?', [['Yes, where the system is'], ['No, white']], { topic: 'look' })
        : r.id === 'b' ? ask('With a light demo, 26 dark screenshots do not fit any more. Take new ones?', [['Yes, light ones'], ['Leave them']], { topic: 'look' }) : null),
    }),
  },
  {
    id: 'install', tell: (t) => ask('People will now want to know how to install it. One command, or three options?', [['One command', '57 of 140 installs use it', terminal(`$ ${NPM}`)], ['Three options', 'npm, Homebrew and curl', terminal(...THREE.map((c) => `$ ${c}`))]], {
      why: 'installs.csv: 140 installs', ...after(t, 'top'),
      starts: (r) => t.changed({ install: r.id === 'b' ? THREE : [NPM], ...(r.id === 'own' ? { words: escaped(r.text) } : {}) }, { done: r.id === 'b' ? 'All three ways to install are on the page.' : 'The install command is on the page.', body: 'I ran it on a fresh computer first. It works.', next: ['copy'] }),
      heard: (r) => (r.id === 'a' ? ask('Only npm on the page. Where do the 41 installs with Homebrew find theirs?', [['One line in the docs'], ['A link below the command'], ['They manage']], { topic: 'facts', why: 'installs.csv: 41 of 140 use Homebrew' })
        : r.id === 'b' ? ask('Three ways to install: which one stands first?', [['npm', '57 installs'], ['Homebrew', '41'], ['curl', '30']], { topic: 'order' }) : null),
    }),
  },
  {
    id: 'share', tell: (t) => {
      const line = t.said('line')?.text ?? t.page().line;
      const card = (isTerminal: boolean): Look => ({ kind: 'page', text: `<title>my-cli</title><style>body{margin:0;background:#eef0f3;display:grid;align-content:center;min-height:100vh}svg{width:100%;display:block}</style>${shareSvg(line, isTerminal)}` });
      return ask('In a chat, a link to your page comes without a picture. Which one should stand beside it?', [['Your first line', '', card(false)], ['The terminal', '', card(true)]], {
        ...after(t, 'line'),
        starts: (r) => file('share.svg', shareSvg(line, r.id === 'b'), 'A link to your page shows a picture now.', 'Tried in four chat apps.'),
        heard: (r) => (r.id === 'a' ? ask('The picture shows your first line. Put the install command under it?', [['Yes'], ['No, the line is enough']], { topic: 'look' })
          : r.id === 'b' ? ask('A terminal is small in a chat. Is its last line enough?', [['Yes, only the address'], ['No, all three']], { topic: 'look' }) : null),
      });
    },
  },
  {
    id: 'copy', tell: (t) => ({
      kind: 'idea', title: 'One press could copy the install command.', body: 'On a phone it is sent on to the computer that way.', why: 'a third of the visits come from a phone', ...after(t, 'install'),
      show: { kind: 'terminal', text: `$ ${NPM}          Copy` },
      starts: () => t.changed({ copy: true }, { done: 'The command has a copy button.', body: 'It says “Copied” for two seconds.' }),
    }),
  },
  {
    id: 'phone', tell: (t) => ask('On a phone the demo is cut off at the right. What should give way?', [['Smaller letters'], ['The lines may break'], ['Shorter words in it']], {
      why: 'your page at 390 pixels', show: terminal('$ my-cli deploy', 'Looking at your project ... a No', 'Building ... 4 s', 'Online: https://my-app.exam'), ...after(t, 'demo'),
      starts: () => t.changed({}, { done: 'The whole demo fits on a phone now.', body: 'Tried from 360 pixels on.' }),
      heard: (r) => (r.id === 'a' ? ask('Smaller letters in the demo: on phones only, or everywhere?', [['Only on phones'], ['Everywhere, for one look']], { topic: 'look' })
        : r.id === 'c' ? ask('Shorter words in the demo: may it leave out “Looking at your project”?', [['Yes'], ['No, it shows that it thinks']], { topic: 'words' }) : null),
    }),
  },
  // ── getting started ─────────────────────────────────────────────────────────────
  {
    id: 'release', tell: () => ask('Three changes wait since November. Make them 1.5.0?', [['Yes, all three'], ['Only the crash', 'as 1.4.3'], ['Wait for the docs']], {
      show: text(...CHANGES),
      starts: (r) => (r.id === 'c' ? null : file('changes.md', (r.id === 'b' ? ['1.4.3', '', CRASH] : CHANGES).join('\n'), 'The release is packed. All 41 tests pass.', 'Publishing it needs your yes in the chat.', { ms: 6500, next: ['changes'] })),
      heard: (r) => (r.id === 'a' ? ask('All three in one release: which one is read first?', [['Login stays valid'], ['deploy is faster'], ['The crash is gone']], { topic: 'order' })
        : r.id === 'b' ? ask('The crash alone: today, or on your next release day?', [['Today'], ['On the release day']], { topic: 'facts' })
        : r.id === 'c' ? ask('The docs go first. How many pages are enough for 1.5.0?', [['One'], ['Three'], ['You tell me']], { topic: 'words' }) : null),
    }),
  },
  {
    id: 'login', tell: () => ask('Two ways to say that the login is missing. Which one helps more?', [['The short one', 'one line and the way out', terminal('error: not logged in', 'run: my-cli login')], ['The friendly one', 'a whole sentence', terminal('You are not logged in yet.', 'Type my-cli login, then try once more.')]], {
      why: '6 issues of December',
      starts: (r) => file('errors.txt', r.id === 'b' ? 'You are not logged in yet.\nType my-cli login, then try once more.\n\nThis folder holds no app.\nType my-cli init to make one.' : 'error: not logged in\nrun: my-cli login\n\nerror: no app in this folder\nrun: my-cli init', 'All 23 errors speak that way now.', 'Each one says what to do next.'),
      heard: (r) => (r.id === 'a' ? ask('Short errors are hard to search for. Give each one a number?', [['Yes'], ['No, they are clear']], { topic: 'facts' })
        : r.id === 'b' ? ask('Friendly errors: may they say sorry?', [['Only when it is our fault'], ['Never']], { topic: 'words' }) : null),
    }),
  },
  {
    id: 'second', tell: (t) => ask(t.said('docs') ? 'Whoever finished that page will break something next. Which page follows?' : 'The docs will need a second page too. Which one?', [['How to go back a version', '9 issues'], ['What the errors mean', '7 issues'], ['How to log in on a server', '6 issues']], {
      topic: 'words', why: '22 issues of December', ...after(t, 'docs'),
      starts: (r) => file('docs-2.md', `# ${r.text}\n\n1. Look at what is online:\n\n    my-cli status\n\n2. Choose what you want back:\n\n    my-cli rollback\n\nIt takes about four seconds.`, `The page “${small(r.text)}” is written.`, 'Every command in it was run once.', { ms: 6000 }),
      heard: (r) => (r.id === 'own' ? null : ask(`“${small(r.text)}”: for somebody in a hurry, or for somebody who wants to understand?`, [['In a hurry: only the commands'], ['With a sentence at each step']], { topic: 'words' })),
    }),
  },
  {
    id: 'tab', tell: () => ({
      kind: 'idea', title: 'The Tab key could finish every command.', body: 'Four people asked for it. I can write it from the help texts.', show: terminal('$ my-cli de', '  deploy   dev', '$ my-cli deploy', 'Looking at your project ... a Node app', 'Online: https://my-app.example'),
      starts: () => file('tab.txt', '$ my-cli ro\n$ my-cli rollback', 'Tab finishes all 14 commands.', 'In bash, zsh and fish.', { ms: 6000 }),
      heard: (r) => (r.id === 'good' ? ask('Tab for all 14 commands: switched on by itself, or when somebody asks for it?', [['By itself'], ['When asked for']], { topic: 'facts' }) : null),
    }),
  },
  {
    id: 'steps', tell: () => ask('From the install to the first deploy it takes four steps. Which one could go?', [['The login, until it is needed'], ['init, where the folder is clear'], ['None, four are fine']], {
      show: text(...STEPS),
      starts: (r) => (r.id === 'c' ? null : file('steps.txt', (r.id === 'b' ? [STEPS[0]!, STEPS[1]!, '3  my-cli deploy'] : [STEPS[0]!, '2  my-cli init', '3  my-cli deploy']).join('\n'), 'It takes three steps now.', 'Tried in an empty folder, twice.')),
      heard: (r) => (r.id === 'a' ? ask('Without a login at first: when should it ask for one?', [['At the second deploy'], ['For an address of one’s own']], { topic: 'order' })
        : r.id === 'b' ? ask('Without init: what is the app called?', [['Like its folder'], ['It asks for a name once']], { topic: 'words' }) : null),
    }),
  },
  {
    id: 'wait', tell: () => ask('deploy says nothing for nine seconds while it builds. What should stand there?', [['The seconds', 'one line that counts', terminal('$ my-cli deploy', 'Building ... 6 s')], ['Each step', 'three short lines', terminal('$ my-cli deploy', 'Reading 84 files', 'Installing', 'Building')]], {
      starts: (r) => file('deploy.txt', r.id === 'b' ? '$ my-cli deploy\nReading 84 files\nInstalling\nBuilding\nOnline: https://my-app.example' : '$ my-cli deploy\nBuilding ... 9 s\nOnline: https://my-app.example', 'deploy talks while it builds.', 'In scripts it stays quiet.'),
      heard: (r) => (r.id === 'a' ? ask('It counts the seconds. Say beside them how long it took last time?', [['Yes'], ['No, only what is true now']], { topic: 'facts' })
        : r.id === 'b' ? ask('Each step has its line. Do they stay when it is done?', [['They stay'], ['Only the address stays']], { topic: 'look' }) : null),
    }),
  },
  {
    id: 'who', tell: () => ask('Who do you make it for, most of all?', [['People who work alone'], ['Small teams'], ['People new to the terminal']], {
      topic: 'scope', body: 'The next texts speak to them.',
      heard: (r) => (r.id === 'a' ? ask('For people who work alone: should “free” stand in the first line?', [['Yes'], ['No, further down']], { topic: 'offer' })
        : r.id === 'b' ? ask('For small teams: should the page show how two share a project?', [['Yes, in a picture'], ['One sentence is enough']], { topic: 'scope' })
        : r.id === 'c' ? ask('For people new to the terminal: should the page show where to find it?', [['Yes, for Mac and Windows'], ['No, only a link']], { topic: 'look' }) : null),
    }),
  },
  {
    id: 'weight', tell: (t) => ask('Your page takes 2.1 seconds to open, and the demo is most of it. What helps?', [['Load it when somebody gets there'], ['Half the size'], ['A still picture first']], {
      topic: 'look', why: 'ten tries on a slow line', ...after(t, 'demo'),
      starts: () => file('speed.txt', 'the page   2.1 s  ->  0.6 s\nthe demo   1.9 MB ->  0.4 MB', 'The page opens in 0.6 seconds.', 'Ten tries again, on the same slow line.'),
      heard: (r) => (r.id === 'a' ? ask('Until the demo is there: an empty box, or its first line?', [['Its first line'], ['An empty box']], { topic: 'look' })
        : r.id === 'c' ? ask('A still picture first: which moment of the demo?', [['The finished address'], ['The typed command']], { topic: 'look' }) : null),
    }),
  },
  {
    id: 'days', tell: () => ask('On which days do you release?', [['Monday and Thursday', '41 of 60 so far'], ['Any day'], ['Only Fridays']], {
      topic: 'facts', body: 'Written in the README, fewer people ask.', why: 'dates of 60 releases',
      starts: (r) => file('days.txt', `+ New versions come out: ${r.text}.`, 'The README names your release days.', 'One line under “Install”.'),
      heard: (r) => ask(r.id === 'b' ? 'Releases on any day: at most how many a week?' : `“${small(r.text)}”: and when one is not ready that day?`, r.id === 'b' ? [['One'], ['Three'], ['As many as there are']] : [['It waits for the next one'], ['It comes a day later']], { topic: 'facts' }),
    }),
  },
  // ── the release, and the docs ───────────────────────────────────────────────────
  {
    id: 'changes', tell: (t) => ask(isSmall(t) ? '1.4.3 needs a word on what it brings. How should it read?' : 'The new version needs a list of changes. How should it read?', isSmall(t)
      ? [['One short line', 'what changed', text('1.4.3', '', CRASH)], ['For readers', 'what they get', text('Your folder may have a space', 'in its name now.')]]
      : [['Short lines', 'what changed', text('1.5.0', '', '+ Login stays valid for 30 days', '+ deploy starts twice as fast')], ['For readers', 'what they get', text('You log in once a month now.', '', 'deploy starts in half the time.')]], {
      ...after(t, 'release'),
      starts: (r) => file('list.md', isSmall(t) ? (r.id === 'b' ? 'Your folder may have a space in its name now.' : `1.4.3\n\n${CRASH}`) : r.id === 'b' ? 'You log in once a month now.\n\ndeploy starts in half the time.\n\nA folder may have a space in its name.' : CHANGES.join('\n'), 'The list of changes is written.', 'It goes out with the version, not before.', { next: ['tell'] }),
      heard: (r) => (r.id === 'a' ? ask('Short lines: with a link to each issue?', [['Yes'], ['No, too many signs']], { topic: 'words' })
        : r.id === 'b' ? ask('Written for readers. Where do the details go?', [['Behind a link at the end'], ['Nowhere, that is all']], { topic: 'words' }) : null),
    }),
  },
  {
    id: 'push', tell: () => ({
      kind: 'idea', title: 'The docs say “deploy”, and 9 of 22 issues say “push”. Both could work.', show: terminal('$ my-cli push', 'The same as: my-cli deploy', 'Online: https://my-app.example'),
      starts: () => file('push.txt', '$ my-cli push\nThe same as: my-cli deploy\nOnline: https://my-app.example', '“push” works as well.', 'It says once what its real name is.'),
      heard: (r) => (r.id === 'good' ? ask('“push” works too. Should the docs name it?', [['Once, beside deploy'], ['No, one word is clearer']], { topic: 'words' }) : null),
    }),
  },
  {
    id: 'readme', tell: (t) => {
      const mine = t.said('line');
      return ask('Your README begins with nine small signs. What should stand there instead?', [[small(mine?.text ?? LINES[0]), mine ? 'the line you chose for the page' : 'the first line of the page'], ['The install command'], ['The demo']], {
        show: text('[build] [tests] [npm] [size] [license]', '[chat] [docs] [node] [stars]', '', '# my-cli'), ...after(t, 'line'),
        starts: (r) => file('README.md', `# my-cli\n\n${r.id === 'b' ? `    ${NPM}` : r.id === 'c' ? '    $ my-cli deploy\n    Online: https://my-app.example' : r.text}\n\n## Install\n\n    ${NPM}`, 'The README has a new beginning.', 'The nine signs stand at its end.'),
      });
    },
  },
  {
    id: 'tell', tell: (t) => ask(`Once ${isSmall(t) ? '1.4.3' : '1.5.0'} is out: where should the news stand first?`, [['With the 31 who watch the releases'], ['In the three issues that asked for it'], ['Nowhere, it speaks for itself']], {
      topic: 'scope', why: '31 watch the releases', ...after(t, 'release'),
      starts: (r) => (r.id === 'c' ? null : file('news.md', [`my-cli ${isSmall(t) ? '1.4.3' : '1.5.0'} is out.`, '', ...(isSmall(t) ? [] : ['You stay logged in for 30 days, and deploy starts twice as fast.']), 'The crash with spaces in folder names is gone.', '', `    ${NPM}`].join('\n'), 'The news is written. Nobody has it yet.', 'A few lines, and the command to update.')),
    }),
  },
  {
    id: 'windows', tell: (t) => ask('On Windows the line of deploy shows strange signs. What should it use?', [['Plain signs everywhere'], ['Plain signs on Windows only']], {
      show: terminal('C:\\my-app> my-cli deploy', 'Building [?][?][?] 6 s'), ...after(t, 'wait'),
      starts: () => file('windows.txt', 'C:\\my-app> my-cli deploy\nBuilding ... 6 s\nOnline: https://my-app.example', 'The line is clean on Windows.', 'In both terminals that come with it.'),
      heard: (r) => (r.id === 'b' ? ask('Two kinds of signs now. Should the tests look at both?', [['Yes, each night'], ['Once is enough']], { topic: 'facts' }) : null),
    }),
  },
  {
    id: 'badge', tell: () => ({
      kind: 'idea', topic: 'look', title: 'Other projects could show a small badge: “Deployed with my-cli”.', why: '23 of 58 projects already link to yours',
      starts: () => file('badge.txt', '[ deployed with | my-cli ]', 'The badge is ready.', 'One line to paste.'),
      heard: (r) => (r.id === 'good' ? ask('The badge: where does somebody find it?', [['In the README'], ['After the first deploy']], { topic: 'look' }) : null),
    }),
  },
  {
    id: 'address', tell: () => ask('my-cli.dev is free. Is that the address for the page?', [['Yes'], ['A shorter one'], ['It stays where it is']], {
      topic: 'offer',
      starts: (r) => (r.id === 'c' ? null : r.id === 'a' ? { ms: 4000, done: 'my-cli.dev is not bought yet.', body: 'It costs 12 € a year, and I spend no money by myself.', file: '', text: '', needs: 'your yes in the chat' }
        : file('names.txt', 'Free today, each with .dev:\n\nmycli\ngetcli\nputcli', 'Three shorter names are free.', 'None of them is bought.')),
      heard: (r) => (r.id === 'a' ? ask('Once my-cli.dev is yours: what should the old address do?', [['Lead to the new one', 'old links keep working'], ['Stay as it is']], { topic: 'facts' })
        : r.id === 'c' ? ask('No new address for now. Is it the name, or is it only too early?', [['The name'], ['Too early']], { topic: 'offer' }) : null),
    }),
  },
  {
    id: 'remove', tell: () => ask('“my-cli remove” takes an app offline at once. What should it do first?', [['Nothing, but undo works for an hour'], ['Ask for the name of the app'], ['Ask yes or no']], {
      show: terminal('$ my-cli remove shop', 'shop is offline.'),
      starts: (r) => file('remove.txt', r.id === 'a' ? '$ my-cli remove shop\nshop is offline.\nUndo within an hour: my-cli open shop' : r.id === 'b' ? '$ my-cli remove shop\nType its name to go on: shop' : '$ my-cli remove shop\nTake shop offline? (yes/no)', '“remove” is careful now.', 'The tests try it on an app of their own.'),
      heard: (r) => (r.id === 'a' ? ask('An hour to undo: should the logs say it too?', [['Yes, with the command'], ['No, once is enough']], { topic: 'facts' })
        : r.id === 'b' ? ask('It asks for the name, and a script cannot type. What then?', [['A word for it: --yes'], ['Scripts may not remove']], { topic: 'facts' }) : null),
    }),
  },
  {
    id: 'old', tell: () => ask('Five issues are older than a year. What should happen to them?', [['Answer each one'], ['Close them with a kind word'], ['Leave them']], {
      topic: 'order',
      starts: (r) => (r.id === 'c' ? null : file('answers.md', '#12  Solved in 1.2. Thank you for waiting.\n#19  Solved in 1.3.\n#23  Can you still see it with 1.5?\n#31  Not planned, and here is why.\n#40  Good idea. It is on the list.', 'Five answers are written. Nobody has them yet.', 'Two of the five are solved since spring.')),
      heard: (r) => (r.id === 'a' ? ask('Five answers to old issues: in your voice, or as the project?', [['In mine'], ['As the project']], { topic: 'words' })
        : r.id === 'b' ? ask('Closing five old issues: may they be opened again?', [['Yes, say so in the text'], ['No, better a new one']], { topic: 'words' })
        : r.id === 'c' ? ask('The five old issues stay. Mark them, so that they stand last?', [['Yes, “old”'], ['No']], { topic: 'order' }) : null),
    }),
  },
  // ── in use ──────────────────────────────────────────────────────────────────────
  {
    id: 'ci', tell: () => ({
      kind: 'idea', title: 'my-cli could run by itself with every change on GitHub.', body: 'Six lines, copied once.', show: text('on: push', 'jobs:', '  online:', '    steps:', '      - run: npm install -g my-cli', '      - run: my-cli deploy'),
      starts: () => file('deploy.yml', 'on: push\njobs:\n  online:\n    steps:\n      - run: npm install -g my-cli\n      - run: my-cli deploy', 'The six lines are in the docs.', 'Tried in a project of my own: 41 seconds.'),
      heard: (r) => (r.id === 'good' ? ask('With every change: each branch at an address of its own?', [['Yes'], ['Only the main branch']], { topic: 'facts' }) : null),
    }),
  },
  {
    id: 'offline', tell: (t) => {
      const tone = t.said('login')?.id;
      return ask(tone === 'a' ? 'Without a network deploy ends in red text. Short, like your other errors?' : tone === 'b' ? 'Without a network deploy ends in red text. Friendly, like your other errors?' : 'Without a network deploy ends in twelve lines of red text. Which is better?', tone === 'a' || tone === 'b'
        ? [['Yes, like that', '', tone === 'a' ? NO_NET.short : NO_NET.friendly], ['Say it the other way here', '', tone === 'a' ? NO_NET.friendly : NO_NET.short]]
        : [['The short one', '', NO_NET.short], ['The friendly one', '', NO_NET.friendly]], {
        ...after(t, 'login'),
        starts: (r) => file('offline.txt', ((r.id === 'a') === (tone !== 'b') ? NO_NET.short : NO_NET.friendly).text, 'Without a network it says so, in two lines.', 'I pulled the plug to try it.'),
      });
    },
  },
  {
    id: 'status', tell: () => ({
      kind: 'idea', title: 'One page could show everything of yours that is online.', body: 'Each app, its address, and when it was changed last.', show: { kind: 'page', text: statusHtml() },
      starts: () => file('status.html', statusHtml(), 'The page with everything online is ready.', '“my-cli status” leads to it.', { ms: 6000 }),
      heard: (r) => (r.id === 'good' ? ask('Everything online on one page: who may see it?', [['Only you'], ['Whoever has the link']], { topic: 'scope' }) : null),
    }),
  },
  {
    id: 'search', tell: (t) => {
      const first = t.said('docs')?.id === 'b' ? 'All commands' : t.said('docs')?.id === 'c' ? 'The config file' : 'Your first deploy';
      return ask('The docs grow: six pages are planned. How does somebody find the right one?', [['A search', '', { kind: 'page', text: docsHtml(first, 'search') }], ['A list at the side', '', { kind: 'page', text: docsHtml(first, 'list') }]], {
        ...after(t, 'docs'),
        starts: (r) => file('docs.html', docsHtml(first, r.id === 'a' ? 'search' : r.id === 'b' ? 'list' : 'both'), r.id === 'a' ? 'The docs have a search.' : 'The docs have a list at the side.', 'It works on a phone as well.', { ms: 6000 }),
        heard: (r) => (r.id === 'a' ? ask('The search finds nothing for “push”. What then?', [['Show what is close'], ['Say so, and show the list']], { topic: 'words' })
          : r.id === 'b' ? ask('A list at the side: in the order one needs them, or by name?', [['As one needs them'], ['By name']], { topic: 'order' }) : null),
      });
    },
  },
  {
    id: 'guide', tell: () => ask('A guide from 2024 still comes first in the search engines, and half of it is wrong. What happens to it?', [['It leads to the new docs'], ['It stays, marked as old'], ['It goes']], {
      topic: 'facts',
      starts: (r) => file('guide.txt', r.id === 'b' ? 'This guide is from 2024. The new one: Your first deploy.' : '/guide  ->  /docs/first-deploy', r.id === 'b' ? 'The old guide says that it is old.' : 'The old guide leads to the new docs.', 'Search engines need some days for it.'),
    }),
  },
  {
    id: 'how', tell: () => ask('Nobody sees what deploy does with their code. A picture could say it. Where should it stand?', [['On the first page of the docs'], ['On the page, below the demo']], {
      topic: 'look', why: '4 issues ask where the code goes',
      starts: () => file('how.svg', howSvg(), 'There is a picture of what deploy does.', 'Three boxes and two arrows.', { ms: 6000 }),
      heard: (r) => (r.id === 'own' ? null : ask('Three boxes: your folder, the build, online. Is something missing in the picture?', [['Where it is stored'], ['How long it takes'], ['Nothing']], { topic: 'look' })),
    }),
  },
  {
    id: 'sample', tell: (t) => ask('The docs need one real app to walk through. Which kind?', [['A small web page'], ['An API'], ['An app with a database']], {
      topic: 'scope', ...after(t, 'who'),
      starts: (r) => file('sample.txt', `$ my-cli init --sample\nWhich one?  ${r.text}\nReading 11 files\n$ my-cli deploy\nOnline: https://sample.example`, 'The app to walk through is there.', 'Eleven files, and each one is explained.', { ms: 6000 }),
      heard: (r) => (r.id === 'own' ? null : ask(`“${small(r.text)}” to walk through: in JavaScript or in TypeScript?`, [['JavaScript'], ['TypeScript']], { topic: 'facts' })),
    }),
  },
  {
    id: 'assistants', tell: () => ({
      kind: 'idea', title: 'All of the docs in one text file, for the assistants that help people code.', body: 'They guess less then. It is written anew with each page.', show: text('# my-cli', '', '> Puts an app online with one command.', '', '- Your first deploy', '- Go back a version', '- All commands'),
      starts: () => file('llms.txt', '# my-cli\n\n> Puts an app online with one command.\n\n- Your first deploy\n- Go back a version\n- All commands', 'The docs stand in one text file as well.', 'It is written anew with each page.'),
      heard: (r) => (r.id === 'good' ? ask('One file for assistants: should it warn of the old commands?', [['Yes, in three lines'], ['No, only what is true now']], { topic: 'words' }) : null),
    }),
  },
  {
    id: 'end', tell: (t) => ask('Your page just stops at its end. What should be the last thing on it?', [['The install command, once more'], ['The way to the docs'], ['Nothing']], {
      topic: 'order', ...after(t, 'install'),
      starts: (r) => (r.id === 'c' ? null : t.changed({ end: r.id === 'b' ? 'docs' : 'install' }, { done: 'The page has an end now.', body: r.id === 'b' ? 'It leads into the docs.' : 'The command stands there once more.' })),
    }),
  },
  {
    id: 'back', tell: () => ({
      kind: 'idea', title: 'After each deploy, one line could say how to get the last version back.', show: terminal('$ my-cli deploy', 'Online: https://my-app.example', 'Not right? my-cli rollback'),
      starts: () => file('back.txt', '$ my-cli deploy\nOnline: https://my-app.example\nNot right? my-cli rollback', 'deploy says how to go back.', 'From the second deploy on.'),
    }),
  },
  // ── what comes next ─────────────────────────────────────────────────────────────
  {
    id: 'count', tell: () => ask('Which number tells you that it goes well?', [['Installs', '140 in December'], ['First deploys that worked'], ['Issues that were solved', '17 of 39']], {
      topic: 'facts', body: 'I look at it every Monday.',
      starts: (r) => file('monday.txt', `Every Monday\n\n${r.text}\nand what changed since the week before`, 'You get that number every Monday.', 'The first one comes tomorrow.'),
    }),
  },
  {
    id: 'systems', tell: (t) => ask('The tests run on Linux only. Where else?', [['Mac and Windows'], ['Windows first'], ['Linux is enough']], {
      topic: 'facts', ...after(t, 'windows'),
      starts: (r) => (r.id === 'c' ? null : file('systems.txt', `Linux     41 passed\nWindows   41 passed${r.id === 'b' ? '' : '\nMac       41 passed'}`, 'The tests run on more than Linux.', 'Two needed another way to write a path.')),
      heard: (r) => (r.id === 'c' ? ask('Linux only. Should the README say that the others are not tried?', [['Yes'], ['No']], { topic: 'words' }) : null),
    }),
  },
  {
    id: 'early', tell: (t) => ask('Should a new version be there a week earlier for whoever wants to try it?', [['Yes, under the name “next”'], ['No, one version for all']], {
      topic: 'order', ...after(t, 'days'),
      starts: (r) => (r.id === 'b' ? null : file('next.txt', `$ ${NPM}@next\nmy-cli 1.6.0-1`, '“next” is prepared.', 'Nothing is in it yet.')),
      heard: (r) => (r.id === 'a' ? ask('With “next”: how does somebody get back to the normal one?', [['By the install command'], ['my-cli leaves “next” by itself']], { topic: 'facts' }) : null),
    }),
  },
  {
    id: 'six', tell: (t) => ask('1.6 comes next. Three wishes stand in the issues again and again. Which one first?', [['Several apps at once', '6 issues'], ['Secrets for each app', '5 issues'], ['A dry run', '4 issues']], {
      topic: 'order', ...after(t, 'release'),
      starts: (r) => file('plan-1.6.md', `# 1.6\n\n1. ${r.text}\n2. The rest waits for 1.7\n\nThree weeks, two parts.`, 'There is a plan for 1.6.', 'One page, two parts.'),
      heard: (r) => (r.id === 'a' ? ask('Several apps at once: what if one of three fails?', [['The other two go online'], ['None goes online']], { topic: 'facts' })
        : r.id === 'b' ? ask('Secrets: may “my-cli env” show them again later?', [['Never'], ['The last four signs']], { topic: 'facts' })
        : r.id === 'c' ? ask('A dry run: what should it show?', [['What would change'], ['The whole log']], { topic: 'facts' }) : null),
    }),
  },
  {
    id: 'goal', tell: (t) => {
      const top = t.said('top');
      return ask('The page, the docs, a release: “More people use my-cli” is under way. What now?', [['More of the same'], ['Now for teams'], ['A new goal']], {
        topic: 'scope', ...(top ? { body: `It began with “${small(top.text)}” at the top of the page.`, from: 'top' } : {}),
        heard: (r) => (r.id === 'b' ? ask('Now for teams: what do two people need first?', [['One project, two logins'], ['To see who changed what']], { topic: 'scope' })
          : r.id === 'c' ? ask('A new goal. Which one is closer to what you want?', [['Fewer questions in the issues'], ['A tool that others build on']], { topic: 'scope' }) : null),
      });
    },
  },
  // ── only after what led to them ─────────────────────────────────────────────────
  { id: 'others', isCalled: true, tell: () => ask('While the 17 replies wait for your yes in the chat: may I write the next ones the same way?', [['Yes, and show me each one'], ['No, ask me first']], { topic: 'words', from: 'reply' }) },
];
