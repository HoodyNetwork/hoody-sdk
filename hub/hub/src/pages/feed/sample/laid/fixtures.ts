// Fixture data only: what the Bot can say about its work, one state each, in the wire's own names and laid out by hand. The project is
// the one of the told story (chief/fixtures.ts): a command-line tool and its page. No Bot is asked, and every key and sum is made up.
import { pageHtml } from '../things/fixtures';

type Wire = Record<string, unknown>;
/** `card`: the card on the screen; without one the first of the story stands there. `over`: what the Feed says of itself. `files`: by
 *  the number of the answer and the place in its list. `again`: what the Feed says after "Send again". `isStill`: no new card comes.
 *  `making`, `ready`: what the Bot is making, and what is finished. `typed`: words that stand in the field of the card already.
 *  `steps`: how it goes on, each after so many milliseconds, or once a sheet was looked over and is `faulty`. */
export interface Laid { card?: Wire; over?: Wire; making?: Wire; ready?: readonly Wire[]; files?: Record<string, Wire>; again?: Wire; isStill?: boolean; typed?: string; steps?: readonly Step[] }
/** `card`: the one card that waits from then on; without one none does. */
export interface Step extends Pick<Laid, 'card' | 'over' | 'making' | 'files'> { after: number | 'faulty' }

const PAGE = pageHtml({ top: 'demo', line: 'One command. Your app is online.', install: ['npm install -g my-cli'], copy: true, price: '$9', demo: 'dark', words: '', look: 0 });
const BADGE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 260"><rect width="640" height="260" fill="#fff"/><rect x="70" y="90" width="300" height="80" fill="#3a3f46"/><rect x="370" y="90" width="200" height="80" fill="#1f5fbf"/><g fill="#fff" font-family="ui-monospace,monospace" font-size="30"><text x="98" y="141">deployed with</text><text x="408" y="141">my-cli</text></g></svg>';
const CHANGES = '1.5.0\n\n+ Login stays valid for 30 days\n+ deploy starts twice as fast\n- A crash when the folder has a space in its name';

const file = (path: string, kind: string, sum = 'a1b2'): Wire => ({ path, change: 'changed', kind, bytes: 5120, sum });
const read = (path: string, kind: string, content: string, more: Wire = {}): Wire => ({ path, kind, encoding: 'utf-8', content, same: true, ...more });
const result = (point: number, state: string, question: string, value: string, title: string, text: string, more: Wire = {}): Wire =>
  ({ point, state, question, value, title, text, needs: '', link: '', link_answers: '', reply: 214, files: [], files_more: 0, ...more });
const finished = (...outcomes: Wire[]): Wire => ({ id: 'c51', kind: 'outcome', from: 'bot', title: outcomes[0]!.title, can: ['good', 'not_for_me', 'skip'], outcomes, answers_point: 0 });
export const item = (point: number, state: string, question: string, value: string, card = ''): Wire => ({ point, state, card, id: `place_${point}`, what: 'decided', question, value, before: '' });
/** One message in the Bot's chat. `ago`: how many seconds ago the Bot began with it. */
export const message = (state: string, items: Wire[], more: Wire = {}, ago = 20): Wire => {
  const at = (s: number): string => new Date(Date.now() - s * 1000).toISOString();
  return { id: 'd9', message: 'msg_88', at: at(ago + 2), began_at: at(ago), ended_at: null, state, turn: 'turn_44', reply: 0, text: '', helps: false, why: '', items, ...more };
};
const work = (onTheWay: number, ...sent: Wire[]): Wire => ({ work: { state: 'idle', bot: 'chief', sends_at: null, trouble: '', waiting: [], on_the_way: onTheWay, sent }, working: [], no_card: null });
const replied = (points: Wire[], text = 'I have put the demo at the top. Everything else moved one place down.'): Wire => work(0, message('answered', points, { reply: 214, text }));
const noCard = (code: string, words: string): Laid => ({ over: { ...work(0), no_card: { answers: ['key-1'], code, message: words, at: new Date().toISOString() } } });

const TOP: [string, string] = ['What should visitors see first?', 'The demo'];
const OTHERS: [string, string] = ['Should other projects show a badge?', 'Yes'];
const PLACE: [string, string] = ['Which address should the page have?', 'my-cli.dev'];
const RELEASE: [string, string] = ['Three changes wait. Make them 1.5.0?', 'Yes'];
const NIGHT: [string, string] = ['Should the tests run every night?', 'Yes'];
const NEXT: [string, string] = ['What should the next release be about?', 'Fewer errors'];
const demo = result(7, 'done', ...TOP, 'The demo is at the top now', 'Everything else moved one place down.', { files: [file('index.html', 'page')] });
const badge = result(8, 'done', ...OTHERS, 'The badge is ready', 'One line to paste.', { files: [file('badge.svg', 'picture')] });
const domain = result(9, 'not_done', ...PLACE, 'The page has no address of its own yet', 'I have no access to the place where your addresses are.', { needs: 'Where did you buy this web address?' });
const said = result(10, 'said', ...NEXT, NEXT[0], 'I looked at the 22 issues of December and');
const packed = result(7, 'done', ...RELEASE, 'The release is packed', 'All 41 tests pass.', { files: [file('changes.md', 'text')] });
const nights = result(7, 'done', ...NIGHT, 'The tests run every night now', 'The first time tonight at two.');
const PAGES = { '7/0': read('index.html', 'page', PAGE) };
const BADGES = { '8/0': read('badge.svg', 'picture', btoa(BADGE), { encoding: 'base64' }) };
const demoDone = replied([item(7, 'done', ...TOP, 'c51')]);
const lost = [item(7, 'over', ...TOP)];
/** The demo at an address instead of a file. */
const at = (link: string, answers: string): Laid => ({ card: finished({ ...demo, files: [], link, link_answers: answers }), over: demoDone });
const ask = (id: string, words: string, choices: readonly string[], more: Wire): Wire => ({ id, kind: 'question', title: words, choices: choices.map((x, i) => ({ id: 'abcd'[i], text: x, sub: '' })), can: ['choice', 'own', 'ignore', 'skip'], ...more });

/** Each is made when it is asked for, so that "a moment ago" is one. */
export const laidOf: Record<string, () => Laid> = {
  outPage: () => ({ card: finished(demo), files: PAGES, over: demoDone }),
  outPicture: () => ({ card: finished(badge), files: BADGES, over: replied([item(8, 'done', ...OTHERS, 'c51')]) }),
  outText: () => ({ card: finished(packed), files: { '7/0': read('changes.md', 'text', CHANGES) }, over: replied([item(7, 'done', ...RELEASE, 'c51')]) }),
  outNothing: () => ({ card: finished(nights), over: replied([item(7, 'done', ...NIGHT, 'c51')]) }),
  outNotDone: () => ({ card: finished(domain), over: replied([item(9, 'not_done', ...PLACE, 'c51')]) }),
  outSaid: () => ({ card: finished(said), over: replied([item(10, 'said', ...NEXT, 'c51')], 'I looked at the 22 issues of December and nine of them are about the login.') }),
  outThree: () => ({ card: finished(demo, badge, domain), files: { ...PAGES, ...BADGES }, over: replied([item(7, 'done', ...TOP, 'c51'), item(8, 'done', ...OTHERS, 'c51'), item(9, 'not_done', ...PLACE, 'c51')]) }),
  outChanged: () => ({ card: finished(demo), files: { '7/0': read('index.html', 'page', PAGE, { same: false }) }, over: demoDone }),
  /** The file is gone, or cannot be shown: a smaller card, and no empty frame. */
  outGone: () => ({ card: finished(demo), over: demoDone }),
  /** The page at its own address, in a frame: the one address of the web that is there for examples. */
  outFrame: () => at('https://example.com/', 'yes'),
  outLink: () => at('https://example.computers.hoody.com/demo', 'not_checked'),
  outNoAnswer: () => at('https://example.computers.hoody.com/demo', 'no'),
  outAsks: () => ({
    card: ask('c52', 'Which address is yours?', ['my-cli.dev', 'mycli.dev'], { from: 'bot', body: 'I found two with this name.', can: ['choice', 'own', 'ignore', 'skip', 'unsure'], answers_point: 9, place: 'address' }),
    over: replied([item(9, 'question', ...PLACE, 'c52')]),
  }),
  outWorks: () => ({ over: work(1, message('working', [item(7, 'done', ...TOP), item(8, 'working', ...OTHERS)])) }),
  outStill: () => ({ over: work(1, message('working', [item(7, 'working', ...TOP)], {}, 190)) }),
  outHelps: () => ({ over: work(1, message('working', [item(7, 'working', ...TOP)], { helps: true, reply: 214, text: 'A helper is on it.' })) }),
  /** A helper of the Bot waits for the person's yes, while the Feed's own words still say what is being made. */
  outPermit: () => ({
    card: { id: 'c53', kind: 'approval', from: 'made', title: 'Your Bot needs your yes.', body: 'wants to change the file index.html', can: ['skip'], approval: { session_id: 'helper-1', gate_id: 'gate-9', question: false, helper: 'A new top for my-cli', tool: 'write_file', summary: 'Change the file index.html', cut: true, state: 'open', outcome: '' } },
    making: { title: 'A new top for my-cli', what: 'a small page', point: 7, show: null, can: ['own'] },
    over: work(1, message('working', [item(7, 'working', ...TOP)])),
  }),
  outStopped: () => ({ over: work(0, message('over', lost)) }),
  outSignedOut: () => ({ over: work(0, message('over', lost, { why: 'signed_out' })), again: work(1, message('sent', [item(7, 'sent', ...TOP)], { began_at: null }, 0)) }),
  outLimit: () => ({ over: work(0, message('over', lost, { why: 'limit' })) }),
  outFailed: () => ({ over: work(0, message('over', lost, { why: 'failed' })) }),
  noCardFell: () => noCard('fell', 'No card fitted your last answer.'),
  noCardNothing: () => noCard('nothing_new', 'There is nothing more to ask right now.'),
  noCardFailed: () => noCard('failed', 'The model gave no usable answer.'),
  /** One card and no other: whoever answers it sees the place of the next one. */
  coming: () => ({ card: ask('c60', 'Which blue should the links have?', ['The dark one', 'The light one'], { place: 'links' }), isStill: true }),
  goesOn: () => ({ card: ask('c61', 'The demo takes 11 seconds. Is that right for the top?', ['Yes', 'Shorter, 5 seconds'], { place: 'seconds', recommended: 'b', goes_on_from: { what: 'answer', place: 'top', question: TOP[0], value: TOP[1] } }) }),
};
