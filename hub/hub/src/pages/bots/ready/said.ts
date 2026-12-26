// What the catalogue says about a ready-made Bot, in the person's language: what it does, its job, the message it shows as
// an example, what it is told not to do and what it asks before. The catalogue itself is English and stays so: the CLI and
// the agents read it, and a Bot works by it. Its texts stand once more in Bots.strings.en.json, word for word, for their
// translations (said.test.ts holds the two together, and said.from.json which English each translation was made from). A Bot or a sentence without words of its own here is shown as the
// catalogue has it. Names are not translated: a Bot's picture and its files go by them.
import { makeT } from '@kit/pure';
import strings from './Bots.strings.en.json';
import { HOODYS, type ReadyBot } from './catalogue';
import { asLine, whole } from './words';

type Key = keyof typeof strings;
const t = makeT(strings);
const known = (key: string): key is Key => Object.hasOwn(strings, key);

/** The sentences several Bots share, by the catalogue's own words: a page in another language holds only its own. */
export const SENTENCES: Readonly<Record<string, Key>> = {
  'keeping the copy on the same computer as the folder': 'before.sameComputer',
  'delete a meeting': 'before.deleteMeeting',
  'delete something you kept': 'before.deleteKept',
  'every repair': 'before.repair',
  'publish your website or a change of it': 'before.publish',
  'send anything to anyone but you': 'not.send',
  'write on the other computer': 'not.otherComputer',
  'change or start your other Bots': 'not.yourBots',
  'look at anything but their last results': 'not.onlyResults',
  'send an invoice or a mail': 'not.sendInvoice',
  'guess a tax rate': 'not.taxRate',
  'change an invoice that is out': 'not.changeInvoice',
  'pay anything': 'not.pay',
  'send anything to the others or remind them': 'not.remindOthers',
  'listen to a recording': 'not.recording',
  'guess who is meant or what was decided': 'not.guessWho',
  'open anything other than your sources, your calendar and the weather service': 'not.sources',
  'buy or book anything': 'not.buy',
  'answer a letter or sign or pay anything': 'not.answerLetter',
  'name another child or repeat what is private': 'not.otherChild',
  'answer from anything but what you kept': 'not.onlyKept',
  'keep a password or a code': 'not.password',
  'change anything before your yes': 'not.beforeYes',
  'sign in or fill in a form on the website': 'not.signIn',
  'invent prices or hours or reviews': 'not.invent',
  'publish anything you have not said yes to': 'not.publish',
  'copy a website that is not yours': 'not.copySite',
};
const sentence = (text: string): string | undefined => {
  const key = Object.hasOwn(SENTENCES, text) ? SENTENCES[text] : undefined;
  return key && t(key);
};

const ofBot = (bot: ReadyBot, what: 'line' | 'role'): string => {
  const key = `${bot.slug}.${what}`;
  return known(key) ? t(key) : whole(bot[what]);
};
/** What it does, in one sentence. */
export const lineOf = (bot: ReadyBot): string => ofBot(bot, 'line');
/** Its job, as Details names it. The Bot itself gets the catalogue's words. */
export const roleOf = (bot: ReadyBot): string => ofBot(bot, 'role');

/** The message it shows as an example. A translated one has its line breaks already (words.ts messageLines). */
export function exampleOf(bot: ReadyBot): string {
  const key = `${bot.slug}.example`;
  return known(key) ? t(key) : bot.example;
}

/** One thing it is told not to do, as a line of its own. */
export function notToLine(what: string): string {
  const said = sentence(what);
  return said === undefined ? whole(asLine(what)) : asLine(said);
}
/** One thing it asks before, inside the page's sentence. */
export const asksBeforeOf = (what: string): string => sentence(what) ?? whole(what);

/** Job texts a ready-made Bot came with earlier, by its slug. When a job changes in the catalogue, its old text goes in
 *  here: the Bots people have keep it, and would be shown in English from then on. */
export const EARLIER_JOBS: Readonly<Record<string, string>> = {};

/** The job of a Bot the person has: in their language where it is still, word for word, one a ready-made Bot comes or came
 *  with. Whatever a person wrote is shown as written. */
export function jobShown(role: string): string {
  const slug = Object.hasOwn(EARLIER_JOBS, role) ? EARLIER_JOBS[role] : undefined;
  const made = HOODYS.find((b) => b.role === role || b.slug === slug);
  return made ? roleOf(made) : role;
}
