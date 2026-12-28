// Fixture data only: the texts of the sample Feed about a command-line tool. Nothing here is real.
export interface ScriptCard {
  kind: 'question' | 'idea' | 'notice';
  bot: 'support-desk' | 'release-notes';
  title: string;
  body: string;
  why: string;
  topic: string;
  /** The entry on the Map a question asks for, its area and its short name there. */
  place?: string;
  area?: string;
  asks?: string;
  restsOn?: string[];
  /** Comes only once this place is decided (or after eight answers). */
  after?: string;
  small?: boolean;
  /** The answers: the text, and a few words under it. For a notice in the order repair, already, quiet, never. */
  choices?: [string, string?][];
  /** The suggested answer: its id and the reason. None: only the person can know. */
  suggest?: ['a' | 'b' | 'c' | 'd', string];
}

const WHOLE = 'The whole project';
const PAGE = 'Landing page';
const HEARD = 'How people hear of it';
const WEEK = 'Your week';

const q = (place: string, area: string, asks: string, title: string, body: string, why: string, choices: [string, string?][], more: Partial<ScriptCard> = {}): ScriptCard => ({ kind: 'question', bot: 'support-desk', topic: 'offer', place, area, asks, title, body, why, choices, ...more });
const whole = (place: string, title: string, body: string, choices: [string, string?][], why = ''): ScriptCard => q(place, WHOLE, title, title, body, why, choices, { topic: 'scope' });
const idea = (title: string, body: string, why: string): ScriptCard => ({ kind: 'idea', bot: 'release-notes', topic: 'other', title, body, why });

export const SCRIPT: readonly ScriptCard[] = [
  q('start', WHOLE, 'Where we start', 'Installs are flat. Start with a landing page?', 'Three people asked for one in December.', 'On Tuesday you wrote: “Installs are flat.”', [['Landing page', 'three people asked'], ['Fewer install issues', '22 this month'], ['A new command', 'nobody asked yet']], { suggest: ['a', 'Three people asked for one in December.'], topic: 'order' }),
  q('install', PAGE, 'Install command', 'Which install command goes first?', 'The others can follow further down.', 'installs.csv, 140 installs', [['npm', '57 of 140 installs'], ['Homebrew', '41'], ['curl', '30'], ['Docker', '12']], { small: true, suggest: ['a', '57 of your 140 installs came from npm.'], topic: 'order' }),
  q('price', PAGE, 'Price', 'What should the paid plan cost?', 'The free one stays as it is.', 'costs.csv', [['8 €'], ['9 €'], ['11 €']], { restsOn: ['install'], suggest: ['b', 'Hosting costs you 3.40 € a user.'] }),
  q('length', PAGE, 'Length', 'How long should the page be?', 'It only has to explain one tool.', 'your notes on the docs', [['One screen'], ['Three short parts'], ['Everything on it']], { small: true, suggest: ['a', 'Most people leave after 20 seconds.'], topic: 'look' }),
  q('demo', PAGE, 'Demo', 'Which demo goes on top?', 'All three lie in your folder.', 'three recordings of November', [['The first run'], ['A deploy in one line'], ['The config file']], { small: true, suggest: ['a', 'Most of your stars came after that one.'], topic: 'look', bot: 'release-notes' }),
  q('line', PAGE, 'First line', 'Which first line sounds like you?', 'It stands right under the name.', 'your README', [['One command. Your app is online.'], ['From your laptop to the web.']], { topic: 'words', bot: 'release-notes', suggest: ['a', 'Your README starts with short sentences.'] }),
  { kind: 'idea', bot: 'release-notes', topic: 'offer', title: 'A plan for small teams', body: 'For people who use it at work.', why: 'Eleven users invited a colleague.' },
  q('who', WHOLE, 'Who you make it for', 'Who do you make the tool for?', 'Your landing page speaks to them.', '', [['Solo developers'], ['Small teams'], ['People new to the terminal']], { topic: 'scope' }),
  q('where', HEARD, 'Where they hear first', 'Where do people hear of it first?', 'One place is enough for the start.', '22 issues of December', [['A line in the README'], ['A reply to the three who asked'], ['The landing page only']], { suggest: ['a', 'About 30 people a day read your README.'], topic: 'order' }),
  q('days', WEEK, 'Release days', 'On which days do you release?', 'The page can say it, so fewer people ask.', 'dates of 60 releases', [['Monday and Thursday'], ['Every day'], ['Only Fridays']], { small: true, suggest: ['a', '41 of 60 releases went out on these days.'], topic: 'facts' }),
  { kind: 'notice', bot: 'support-desk', topic: 'facts', title: 'Your README names a version that changed', body: 'It says Node 20, the code needs Node 22.', why: 'README.md, read this morning', choices: [['Repair it', 'Change Node 20 to Node 22 in README.md, and show me the line.'], ['Already done'], ['Never tell me this']] },
  q('issues', WEEK, 'Install issues', 'What should the README answer first?', '17 of 22 issues asked why the install fails.', '22 issues of December', [['Which Node it needs'], ['What the error means'], ['Both, in two lines']], { suggest: ['c', '17 of 22 people asked exactly that.'], topic: 'words' }),
  whole('miss', 'If the tool was gone for a month, who would miss it most?', 'Whoever comes to mind first is the one everything here is for.', [['Solo developers'], ['Small teams'], ['I would, mostly']]),
  idea('A badge for other READMEs', 'A small line others can put in theirs: “Deployed with my-cli.”', '23 of 58 projects already link to yours.'),
  q('systems', PAGE, 'Which systems', 'Which systems does it run on?', 'You have built it for two so far.', 'releases.csv', [['macOS and Linux'], ['Only Linux']], { small: true, suggest: ['a', 'Nine of ten downloads are for one of these.'], topic: 'facts' }),
  q('light', 'Look and words', 'Theme of the pictures', 'Which theme should the next screenshots have?', 'The page follows it.', 'your 40 screenshots', [['Light'], ['Dark'], ['Black and green only']], { small: true, suggest: ['b', '26 of your 40 screenshots are dark.'], topic: 'look', bot: 'release-notes' }),
  whole('never', 'What would you never build in, even if it paid?', 'A clear no saves more time than ten plans.', [['Ads'], ['Tracking'], ['Nothing is off limits']]),
  idea('Tab completion for every command', 'It can be written from the help texts you have.', 'Four issues ask for it.'),
  q('second', 'A second guide', 'Which one', 'Which install guide follows next?', 'It gets the same page with other words.', 'installs.csv', [['Homebrew'], ['curl'], ['Docker']], { small: true, suggest: ['a', '41 of 140 installs came from Homebrew.'], topic: 'order', after: 'install' }),
  whole('hand', 'If you could hand over one thing tomorrow?', 'Not for ever. For a month.', [['Releases'], ['Issues'], ['Docs']]),
  idea('A list of good first issues', 'For people who want to help. About one in twelve is small enough.', 'issues.csv: 11 marked “easy”'),
  q('windows', HEARD, 'On Windows too', 'Should it run on Windows too?', 'Your tests run there already.', 'two issues in December', [['Yes, from February'], ['Not this year']], { topic: 'scope' }),
  whole('release', 'What is a good release day?', 'You have about eight of them a month.', [['People write that they like it'], ['Nobody notices'], ['No new issue by the evening']]),
  idea('Show the version in every error', 'One line is enough. It saves a question in every issue.', 'Nine of 22 issues leave it out.'),
  whole('off', 'When do you take a week off?', 'The releases show no break except the one now.', [['In summer'], ['When it is quiet'], ['I do not']]),
  q('max', WHOLE, 'How many hours are enough', 'How many hours a week are enough?', 'Ideas for more than that stay out.', 'commits since October', [['Five'], ['Ten'], ['As many as it takes']], { topic: 'scope' }),
  whole('word', 'If people remember one word, which one?', 'It only decides between two texts.', [['Honest'], ['Fast'], ['Simple']]),
  idea('A changelog by email, twice a year', 'To those who ask for it.', '31 people watch the releases.'),
];

/** What the sample engine itself says, as the agent does. */
export const SAYS = {
  cards: 'New questions',
  page: 'Your landing page',
  quick: 'Your quick start',
  take: 'Three small questions are open. Take the suggested answers?',
  forYou: 'Five answers for you.',
  stopped: 'The agent stopped writing.',
};

interface Part { what: string; title: string; count: number }
interface Said { said: string; led: Part | null; led_all: Part[]; note: null }
/** What a press set going or took away; `taken` are the answers of "Take all". `bot`: the Feed's Bot does the work, so the Feed
 *  begins no draft of its own. */
export interface After { taken: string[]; begun: string; fell: number; stale: string[]; bot?: boolean }

/** What a press led to, word for word as the agent says it: everything in one sentence, and the same in parts. */
export function saidOf(kind: string, card: string, answer: string, { taken, begun, fell, stale, bot }: After): Said {
  const say = (said: string, ...all: Part[]): Said => ({ said, led: all[0] ?? null, led_all: all, note: null });
  const part = (what: string, title = '', count = 0): Part => ({ what, title, count });
  if (kind === 'skip') {
    if (card === 'result') return say('Skipped, it stays a draft.', part('draft'));
    if (card === 'idea') return say('Skipped, nothing is made of it.', part('nothing'));
    if (card === 'take') return say('Skipped, all three are still open on the Map.', part('skipped'));
    if (card === 'for_you') return say('Skipped. Nothing more is answered for you until you have looked.', part('skipped'));
    return say('Skipped, still open on the Map.', part('skipped'));
  }
  if (kind === 'one_by_one') return say('The three questions come back one by one.');
  if (kind === 'all_fine') return say('Good. They stay marked as answered for you.', part('for_you'));
  if (bot && kind === 'good' && card === 'idea') return say('Good. Your Bot hears of it.', part('bot'));
  // The contract has no words for a finished thing of the Bot.
  if (bot && card === 'outcome') return say('');
  if (kind === 'good') return card === 'result' ? say('Good. It stays a draft until you put it in.', part('draft')) : say(`Good. ${begun} is being written.`, part('started', begun));
  if (kind === 'not_for_me') return card === 'idea' ? say('Not for you. Nothing is made of it.', part('nothing')) : say('Not for you. A new version is being written.', part('started', begun));
  if (kind !== 'choice' && kind !== 'own' && kind !== 'take_all') return say('');
  const inside = (v: string): string => v.replace(/[. ]+$/u, '');
  const whole = (v: string): string => (/[.?!]$/u.test(v) ? v : `${v}.`);
  const all: Part[] = [];
  const text: string[] = [];
  if (kind === 'take_all') text.push(whole(taken.map(inside).join('; ')), taken.length === 3 ? 'All three are on the Map now.' : 'They are on the Map now.');
  else text.push(answer.length <= 80 ? whole(inside(answer)) : `${answer.slice(0, 81).replace(/\s+\S*$/u, '').replace(/[.!? ]+$/u, '')}…`);
  if (begun) {
    all.push(part('started', begun));
    text.push(`${begun} is being written for it.`);
  }
  if (fell > 0) {
    all.push(part('fell_away', '', fell));
    text.push(fell === 1 ? 'One question fell away with it.' : `${fell} questions fell away with it.`);
  }
  if (stale.length > 0) {
    all.push(part('out_of_date', stale.length === 1 ? stale[0] : '', stale.length));
    text.push(stale.length === 1 ? `${stale[0]} is out of date now.` : `${stale.length} drafts are out of date now.`);
  }
  if (all.length > 0) return say(text.join(' '), ...all);
  if (kind !== 'take_all') text.push('It is on the Map now.');
  return say(text.join(' '), part('on_map'));
}

/** A landing page as a Bot makes one, with the look of the other pages of my-cli (things/fixtures.ts). */
const LANDING = `<!doctype html><html lang="en"><head><title>my-cli</title><style>
*{box-sizing:border-box;margin:0}html{scroll-behavior:smooth}body{font:17px/1.5 system-ui,sans-serif;color:#15181c;background:#fff}
nav{display:flex;flex-wrap:wrap;gap:8px 24px;padding:18px 6vw;background:#0f2f66;font-size:15px}nav a{color:#cfe0ff;text-decoration:none}nav a:hover{text-decoration:underline}
header{padding:36px 6vw 44px;background:linear-gradient(160deg,#0f2f66,#1f5fbf);color:#fff}h1{font-size:clamp(40px,6vw,60px);line-height:1.05;letter-spacing:-1.5px}
header p{margin:12px 0 24px;font-size:clamp(19px,2.6vw,25px);color:#dbe8ff}.get{display:inline-block;padding:12px 20px;border-radius:10px;background:#ffd84d;color:#15181c;font-weight:700}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:24px;padding:36px 6vw}section{padding:24px;border:1px solid #d9dee6;border-radius:14px}
h2{margin-bottom:6px;font-size:15px;color:#1f5fbf}b{display:block;font-size:40px;line-height:1.15;letter-spacing:-1px}section p{color:#5b636e}
pre{overflow:auto;padding:24px;border-radius:14px;background:#15181c;color:#e8eaed;font:15px/1.7 ui-monospace,monospace}footer{padding:0 6vw 32px;color:#5b636e;font-size:14px}
</style></head><body><nav><a href="/">Home</a> <a href="/about/">About</a> <a href="#price">Price</a> <a href="https://github.com/">GitHub</a></nav>
<header><h1>my-cli</h1><p>{line}</p><span class="get">Install with: {install}</span></header>
<main><section id="price"><h2>Price</h2><b>{price}</b><p>a month for teams. Free for one person.</p></section>
<pre>$ my-cli deploy
Building ... 4 s
Online: https://my-app.example</pre></main>
<footer>Demo: {demo}. Length: {length}.</footer></body></html>`;

/** What the drafts say. {place} is filled with what was decided, or with "still open". */
export const MADE_TEXTS: Record<string, string> = {
  'landing.html': LANDING,
  'quick-start.md': '# Quick start\n\n1. Install my-cli.\n2. Run my-cli login.\n3. Run my-cli deploy in your project.\n4. Open the address it prints.\n',
  'installs.csv': 'Command,Installs\nnpm,57\nHomebrew,41\ncurl,30\nDocker,12\n',
  'idea.md': '# First thoughts\n\nThis is a short plan. The price is {price}.\n',
};
