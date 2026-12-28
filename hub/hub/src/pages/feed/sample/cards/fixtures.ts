// Fixture data only: a small bicycle workshop and what its Bot makes for it on paper: a sign, a price list, a notice and a flyer. One
// question changes a sheet, one fills the gap in another, and while no card waits the flyer can be seen as it grows. `Workshop` tells it
// from the beginning to its end (state `cards`), and `cardsOf` holds each moment of it by itself. No Bot is asked.
import { Chief, type Growing } from '../chief/fixtures';
import { item, message, type Laid } from '../laid/fixtures';
import { NOTICE_GAP, notice, noticeWith, priceList, signHoursFirst, signPricesFirst, slip, slipFaulty, slipHalfDone } from '../sheets/fixtures';
import type { Tale, Work } from '../story/fixtures';

type Wire = Record<string, unknown>;

const LOOK = { title: 'Hours or prices first?', body: 'Your sign for the bakery is ready.', choices: ['Hours first', 'Prices first'] } as const;
const FILL = { title: 'How long is your guarantee?', body: 'It is the one thing missing on your notice.', choices: ['30 days', '3 months', 'No guarantee'] } as const;
const BACKUP = { title: 'Which night should the backup run?', body: 'It takes about an hour, and nobody can book a repair meanwhile.', choices: ['Sunday', 'Monday', 'Wednesday'] } as const;
export const REPLY = `Hello Ms Winter,

Thank you for your message. Your brakes are repaired, and your bicycle is ready. You can pick it up from Tuesday to Friday, between 9 and 6.

The repair costs 45 euros, as we agreed.

Kind regards
Your workshop`;
const SHORTER = 'Hello Ms Winter,\n\nYour brakes are repaired. Pick up your bicycle from Tuesday to Friday, between 9 and 6. It costs 45 euros.\n\nKind regards\nYour workshop';
const SEND = { title: 'Send this reply to the customer?', body: '', choices: ['Send it', 'Make it shorter'] } as const;
const SIGN = { a: { file: 'bakery-sign.html', text: signHoursFirst, done: 'Your hours come first now.' }, b: { file: 'bakery-sign.html', text: signPricesFirst, done: 'Your prices come first now.' } } as const;
const other = (id: 'a' | 'b'): 'a' | 'b' => (id === 'a' ? 'b' : 'a');
/** The sign in one of its two orders, and the other one to choose instead. */
const signOf = (id: 'a' | 'b'): Work => ({ ms: 3000, ...SIGN[id], body: '', name: 'Bakery sign', other: { choice: other(id), text: LOOK.choices[other(id) === 'a' ? 0 : 1] } });
const noticeOf = (answer: string): Work => ({ ms: 0, done: 'Your notice is complete.', body: '', file: 'notice.html', text: noticeWith(answer), name: 'Notice' });

const TALES: readonly Tale[] = [
  {
    id: 'sign', kind: 'question', title: LOOK.title, body: LOOK.body, topic: 'look', show: { kind: 'page', text: signHoursFirst }, choices: LOOK.choices.map((x) => [x]),
    starts: ({ id, text }) => (id === 'a' || id === 'b' ? signOf(id) : { ...signOf('b'), done: 'The sign is done again, with your words.', body: text, other: null }),
  },
  { id: 'guarantee', kind: 'question', title: FILL.title, body: FILL.body, topic: 'facts', show: { kind: 'page', text: notice, gap: NOTICE_GAP }, choices: FILL.choices.map((x) => [x]), fills: ({ text }) => noticeOf(text) },
  // Whoever goes on, or answers, meets something new: one with words only, and a letter that waits for a yes.
  { id: 'backup', kind: 'question', title: BACKUP.title, body: BACKUP.body, topic: 'facts', choices: BACKUP.choices.map((x) => [x]), starts: ({ text }) => ({ ms: 3000, done: 'The night for your backup is set.', body: text, file: '', text: '' }) },
  { id: 'send', kind: 'question', title: SEND.title, topic: 'words', show: { kind: 'text', text: REPLY }, choices: SEND.choices.map((x) => [x]), starts: ({ id }) => (id === 'b' ? { ms: 3000, done: 'The reply is shorter now.', body: 'Three sentences instead of five.', file: 'reply-to-a-customer.txt', text: SHORTER } : { ms: 3000, done: 'The reply is ready to go out.', body: 'Sending it needs your yes in the chat.', file: 'reply-to-a-customer.txt', text: REPLY }) },
];

export class Workshop extends Chief {
  override readonly before = [];
  override readonly growing: Growing = {
    title: 'Your flyer', what: 'a flyer for your customers', show: { kind: 'page', text: slipHalfDone },
    work: { ms: 0, done: 'Your flyer is ready.', body: 'Two fit on one page of your printer.', file: 'flyer.html', text: slip, name: 'Flyer' },
  };
  override readonly ready: readonly Work[] = [{ ms: 0, done: 'Your price list is ready.', body: '', file: 'price-list.html', text: priceList, name: 'Price list' }];
  private turn = 0;

  override next(): Tale | null {
    return TALES[this.turn++] ?? null;
  }
  override called(): null {
    return null;
  }
  override retold(id: string): Tale | null {
    return TALES.find((x) => x.id === id) ?? null;
  }
  override instead(choice: string): Work | null {
    return choice === 'a' || choice === 'b' ? signOf(choice) : null;
  }
  override again(was: Pick<Work, 'file' | 'text'>, words: string): Work {
    const name = [...this.ready, this.growing.work, noticeOf(''), signOf('a')].find((x) => x.file === was.file)?.name ?? '';
    return { ms: 4000, done: 'It is done again, with your words.', body: words, ...was, name };
  }
}

// ── each moment by itself ─────────────────────────────────────────────────────────
const page = (path: string): Wire => ({ path, change: 'new', kind: 'page', bytes: 4096, sum: `sum_${path}` });
const read = (path: string, content: string): Wire => ({ path, kind: 'page', encoding: 'utf-8', content, same: true });
const result = (point: number, question: string, value: string, { done, file, other: instead = null }: Work): Wire =>
  ({ point, state: 'done', question, value, title: done, text: '', needs: '', link: '', link_answers: '', reply: 214, files: [page(file)], files_more: 0, other: instead });
const sign = result(8, LOOK.title, LOOK.choices[1], signOf('b'));
const full = result(9, FILL.title, FILL.choices[1], noticeOf(FILL.choices[1]));
const list = result(6, 'What should the price list show?', 'Three prices', { ms: 0, done: 'Your price list is ready.', body: '', file: 'price-list.html', text: priceList });
const reply: Wire = {
  ...result(5, 'Shall I answer the customer about the brakes?', 'Yes', { ms: 0, done: 'Your reply to the customer is ready.', body: '', file: '', text: '' }),
  files: [{ ...page('reply-to-a-customer.txt'), kind: 'text' }],
};
/** The number of what is being made. */
const SLIP = 7;
const FILES = { '0/0': read('bakery-sign.html', signHoursFirst), [`making/${SLIP}`]: read('slip.html', slipHalfDone), '6/0': read('price-list.html', priceList), '8/0': read('bakery-sign.html', signPricesFirst), '9/0': read('notice.html', noticeWith(FILL.choices[1])), '5/0': { ...read('reply-to-a-customer.txt', REPLY), kind: 'text' } };
const READY: readonly Wire[] = [{ card: 'c51', name: 'Bakery sign', file: 0, ...sign }, { card: 'c49', name: 'Price list', file: 0, ...list }, { card: 'c53', name: 'Notice', file: 0, ...full }];

const MAKING: Wire = { title: 'Your flyer', what: 'a flyer for your customers', point: SLIP, show: { kind: 'page', text: slipHalfDone, sum: 'sum_slip_1' }, can: ['own'] };
const ask = (id: string, { title, body, choices }: { title: string; body: string; choices: readonly string[] }, show: Wire | null): Wire =>
  ({ id, kind: 'question', title, body, topic: 'look', place: `place_${id}`, choices: choices.map((text, i) => ({ id: 'abcd'[i], text, sub: '' })), can: ['choice', 'own', 'ignore', 'skip'], show });
const finished = (id: string, outcome: Wire): Wire => ({ id, kind: 'outcome', from: 'bot', title: outcome.title, can: ['good', 'not_for_me', 'skip'], outcomes: [outcome], answers_point: 0 });

const still = (card: Wire): Laid => ({ card, making: MAKING, ready: [], files: FILES, isStill: true });
const waits = (making: Wire, ready: readonly Wire[]): Laid => ({ making, ready, files: FILES, isStill: true });
const send = (id: string, sum: string): Wire => ({ ...ask(id, SEND, { kind: 'text', sum, point: 5, n: 0 }), from: 'bot' });
export const LONG_LETTER = ['Hello Ms Winter,', ...Array.from({ length: 40 }, (_, i) => `${i + 1}. This is one more thing about your bicycle. It is written out here, so that the letter is a long one.`), 'Kind regards\nYour workshop'].join('\n\n');
const fill = (id: string): Laid => still(ask(id, FILL, { kind: 'page', text: notice, gap: NOTICE_GAP }));
/** The flyer is finished, goes back because of its last line, and is finished again. */
const slipOf = (sum: string): Wire => {
  const outcome = result(SLIP, '', '', { ms: 0, done: 'Your flyer is ready.', body: '', file: 'flyer.html', text: slip });
  return { ...outcome, files: [{ ...page('flyer.html'), sum, measure: true, measured: '' }] };
};
const saysOf = (state: string, card = ''): Wire => ({
  work: { state: 'idle', bot: 'chief', sends_at: null, trouble: '', waiting: [], on_the_way: state === 'working' ? 1 : 0, sent: [message('answered', [item(SLIP, state, 'Shall I make a flyer for your customers?', 'Yes', card)], { reply: 214, text: 'It is on its way.' })], ...(state === 'working' ? { making: MAKING } : {}) },
  working: [], no_card: null,
});
const goesBack = (): Laid => ({
  making: MAKING, ready: [], files: FILES, isStill: true, over: saysOf('working'),
  steps: [
    { after: 1500, card: finished('c56', slipOf('sum_slip_2')), over: saysOf('done', 'c56'), files: { [`${SLIP}/0`]: read('slip.html', slipFaulty) } },
    { after: 'faulty', making: MAKING, over: saysOf('working') },
    { after: 3000, card: finished('c57', slipOf('sum_slip_3')), over: saysOf('done', 'c57'), files: { [`${SLIP}/0`]: read('slip.html', slip) } },
  ],
});
/** Somebody's own answer, 40 characters long: it has no room in the gap. */
export const LONG_ANSWER = 'Six months on parts, one month on labour';
export const cardsOf: Record<string, () => Laid> = {
  /** Only the sum of its sheet comes with the card, as from an agent that has the text read by itself. It belongs to no decision: 0. */
  cardLook: () => still(ask('c50', LOOK, { kind: 'page', sum: 'sum_sign_1', point: 0, n: 0 })),
  cardChanged: () => still(finished('c51', sign)),
  cardFill: () => fill('c52'),
  cardFilled: () => still(finished('c53', full)),
  /** The words stand in their field, and one press sends them. A card of its own: typed words belong to a card. */
  cardFillLong: () => ({ ...fill('c55'), typed: LONG_ANSWER }),
  /** The same here: the text of what is being made is read by itself. */
  cardWaits: () => waits({ ...MAKING, show: { kind: 'page', sum: 'sum_slip_1' } }, READY),
  cardWaitsNoSheet: () => waits({ ...MAKING, show: null }, READY),
  cardWaitsFirst: () => waits(MAKING, []),
  cardGoesBack: goesBack,
  /** As the agent sends it: nobody has said how far down its gap is. */
  cardFillAlone: () => still(ask('c58', FILL, { kind: 'page', text: notice })),
  /** There is nothing to show: a smaller card of words and answers. */
  cardWords: () => still(ask('c59', BACKUP, null)),
  /** What is finished is a short text: the text itself stands on the card. */
  cardText: () => still(finished('c60', reply)),
  /** A letter that is written and not sent: the Bot asks, and the letter stands on the question. It belongs to the answer 5. */
  cardSend: () => still(send('c61', 'sum_reply_1')),
  /** The same with a letter of 40 paragraphs: it is cut after a whole line, and a word says that more follows. */
  cardSendLong: () => ({ ...still(send('c62', 'sum_reply_2')), files: { '5/0': { ...FILES['5/0'], content: LONG_LETTER } } }),
  /** Its file is gone: the question alone. */
  cardSendGone: () => ({ ...still(send('c63', 'sum_reply_3')), files: {} }),
};
/** An agent from before finished cards: a question without "Ignore", and nothing about the Bot's work but that. */
export const olderCard = (): Laid => {
  const card = ask('c64', LOOK, { kind: 'page', text: signHoursFirst });
  return { card: { ...card, can: ['choice', 'own', 'skip'] }, isStill: true };
};
