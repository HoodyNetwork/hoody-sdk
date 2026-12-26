// Fixture data only: the texts of the sample Feed about a candle shop. Nothing here is real.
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

const SHOP = 'The whole shop';
const REFILLS = 'Refills';
const HEARD = 'How people hear of it';
const WEEK = 'Your week';

const q = (place: string, area: string, asks: string, title: string, body: string, why: string, choices: [string, string?][], more: Partial<ScriptCard> = {}): ScriptCard => ({ kind: 'question', bot: 'support-desk', topic: 'offer', place, area, asks, title, body, why, choices, ...more });
const whole = (place: string, title: string, body: string, choices: [string, string?][], why = ''): ScriptCard => q(place, SHOP, title, title, body, why, choices, { topic: 'scope' });
const idea = (title: string, body: string, why: string): ScriptCard => ({ kind: 'idea', bot: 'release-notes', topic: 'other', title, body, why });

export const SCRIPT: readonly ScriptCard[] = [
  q('start', SHOP, 'Where we start', 'January is empty. Shall we start with refills?', 'Three people asked for a refill in December.', 'On Tuesday you wrote: “January is empty.”', [['Refills', 'three people asked'], ['Fewer parcel mails', '22 this month'], ['A new scent', 'nobody asked yet']], { suggest: ['a', 'Three people asked for a refill in December.'], topic: 'order' }),
  q('scent', REFILLS, 'First scent', 'Which scent gets the first refill?', 'The others can follow in spring.', 'orders.csv, 140 orders', [['Vanilla', '57 of 140 orders'], ['Lavender', '41'], ['Fig', '30'], ['Cedar', '12']], { small: true, suggest: ['a', '57 of your 140 candles are vanilla.'], topic: 'order' }),
  q('price', REFILLS, 'Price', 'What should it cost?', 'A new candle costs 14 €.', 'costs.csv', [['8 €'], ['9 €'], ['11 €']], { restsOn: ['scent'], suggest: ['b', 'Wax and wick cost you 3.40 €.'] }),
  q('pack', REFILLS, 'Wrapping', 'What does the refill come in?', 'It only has to survive the parcel.', 'your notes on parcels', [['A paper bag'], ['A tin'], ['A cotton pouch']], { small: true, suggest: ['a', 'You have 200 paper bags left.'], topic: 'look' }),
  q('photo', REFILLS, 'Photo', 'Which photo goes on top?', 'All three lie in your folder.', 'three photos of November', [['The burning candle'], ['The empty glass'], ['Your hands']], { small: true, suggest: ['a', 'Your best sellers all show a flame.'], topic: 'look', bot: 'release-notes' }),
  q('line', REFILLS, 'First line', 'Which first line sounds like you?', 'It stands right under the name.', 'your nine pages', [['Keep your glass. Fill it again.'], ['Your glass has a second evening.']], { topic: 'words', bot: 'release-notes', suggest: ['a', 'Your other pages start with short sentences.'] }),
  { kind: 'idea', bot: 'release-notes', topic: 'offer', title: 'Three refills in a set', body: 'For people who burn one a month.', why: 'Eleven customers bought three or more.' },
  q('who', SHOP, 'Who you make them for', 'Who do you make the candles for?', 'Your refill page speaks to them.', '', [['Regular customers'], ['People at the market'], ['People who look for a present']], { topic: 'scope' }),
  q('where', HEARD, 'Where they hear first', 'Where do people hear of it first?', 'One place is enough for the start.', '22 mails of December', [['A slip in the parcel'], ['A mail to the three who asked'], ['The shop page only']], { suggest: ['a', 'You send about 30 parcels a week.'], topic: 'order' }),
  q('days', WEEK, 'Packing days', 'On which days do you pack?', 'The page can say it, so fewer people ask.', 'dates of 60 parcels', [['Monday and Thursday'], ['Every day'], ['Only Fridays']], { small: true, suggest: ['a', '41 of 60 parcels left on these days.'], topic: 'facts' }),
  { kind: 'notice', bot: 'support-desk', topic: 'facts', title: 'Your order mail names a price that changed', body: 'It says 13 €, the shop says 14 €.', why: 'order-mail.md, read this morning', choices: [['Repair it', 'Change 13 € to 14 € in order-mail.md, and show me the line.'], ['Already done'], ['Not now'], ['Never tell me this']] },
  q('mails', WEEK, 'Parcel mails', 'What should the order mail answer first?', '17 of 22 mails asked where the parcel is.', '22 mails of December', [['When it leaves'], ['How long it takes'], ['Both, in two lines']], { suggest: ['c', '17 of 22 people asked exactly that.'], topic: 'words' }),
  whole('miss', 'If the shop closed for a month, who would miss it most?', 'Whoever comes to mind first is the one everything here is for.', [['Regular customers'], ['People at the market'], ['I would, mostly']]),
  idea('A refill as a present', 'A small card in the parcel: “The next one is on me.”', '23 of 58 orders in December had a gift note.'),
  q('fits', REFILLS, 'Which glasses', 'Which glasses does the refill fit?', 'You have made two sizes so far.', 'stock.csv', [['Both sizes'], ['Only the large one']], { small: true, suggest: ['a', 'Nine of ten glasses sold are one of these.'], topic: 'facts' }),
  q('light', 'Look and words', 'Light in the photos', 'Which light should the next photos have?', 'The page follows it.', 'your 40 photos', [['Morning'], ['Evening'], ['Candle light only']], { small: true, suggest: ['b', '26 of your 40 photos were taken in the evening.'], topic: 'look', bot: 'release-notes' }),
  whole('never', 'What would you never sell, even if it paid?', 'A clear no saves more time than ten plans.', [['Candles from elsewhere'], ['Room sprays'], ['Nothing is off limits']]),
  idea('Give the empty glass back for 1 €', 'You wash it and fill it again.', 'A new glass costs you 2.10 €.'),
  q('second', 'A second scent', 'Which one', 'Which scent follows in spring?', 'It gets the same page with other words.', 'orders.csv', [['Lavender'], ['Fig'], ['Cedar']], { small: true, suggest: ['a', '41 of 140 candles were lavender.'], topic: 'order', after: 'scent' }),
  whole('hand', 'If you could hand over one thing tomorrow?', 'Not for ever. For a month.', [['Packing'], ['Mails'], ['Photos']]),
  idea('A shelf for the crooked ones', 'For 10 €. You throw away about one in twelve.', 'stock.csv: 11 marked “broken”'),
  q('market', HEARD, 'Refill at the market', 'Shall people refill at the market too?', 'You stand there on most Saturdays.', 'two questions in December', [['Yes, from February'], ['Only online']], { topic: 'scope' }),
  whole('saturday', 'What is a good Saturday?', 'You stand at the market on most of them.', [['The market is full'], ['I am somewhere else'], ['Rain, and nobody comes']]),
  idea('Write the pouring date on the glass', 'A pencil is enough. It makes every single one a little different.', 'Nine pages say “made by hand”, none says when.'),
  whole('off', 'When do you take a week off?', 'The shop shows no holiday except the one now.', [['In summer'], ['When it is quiet'], ['I do not']]),
  q('max', SHOP, 'How many a week are enough', 'How many candles a week are enough?', 'Ideas for more than that stay out.', 'orders since October', [['Thirty'], ['Fifty'], ['As many as I can pour']], { topic: 'scope' }),
  whole('word', 'If people remember one word, which one?', 'It only decides between two texts.', [['Honest'], ['Quiet'], ['Beautiful']]),
  idea('A letter twice a year, on paper', 'To those who have ordered more than once.', '31 people came back.'),
];

/** What the sample engine itself says, as the agent does. */
export const SAYS = {
  cards: 'New questions',
  page: 'Your refill page',
  clean: 'How to clean the glass',
  take: 'Three small questions are open. Take the suggested answers?',
  forYou: 'Five answers for you.',
  stopped: 'The agent stopped writing.',
};

interface Part { what: string; title: string; count: number }
interface Said { said: string; led: Part | null; led_all: Part[]; note: null }
/** What a press set going or took away; `taken` are the answers of "Take all". */
export interface After { taken: string[]; begun: string; fell: number; stale: string[] }

/** What a press led to, word for word as the agent says it: everything in one sentence, and the same in parts. */
export function saidOf(kind: string, card: string, answer: string, { taken, begun, fell, stale }: After): Said {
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

/** What the drafts say. {place} is filled with what was decided, or with "still open". */
export const MADE_TEXTS: Record<string, string> = {
  'refills.html': '<!doctype html><html><head><title>Refill</title><style>body{font-family:serif;margin:2rem;color:#222;background:#fff}h1{font-size:2rem}b{font-size:1.4rem}</style></head><body><h1>Refill {scent}</h1><p>{line}</p><p><b>{price}</b></p><p>Photo: {photo}</p><p>Comes in: {pack}</p></body></html>',
  'clean-the-glass.md': '# How to clean the glass\n\n1. Fill it with hot water.\n2. Wait ten minutes.\n3. Lift out the ring of wax.\n4. Wipe it dry.\n',
  'orders.csv': 'Scent,Orders\nVanilla,57\nLavender,41\nFig,30\nCedar,12\n',
  'idea.md': '# First thoughts\n\nThis is a short plan. The price is {price}.\n',
};
