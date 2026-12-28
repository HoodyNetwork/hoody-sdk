// Every state of the Feed, for hub:shots --page feed. The runner has no 320 x 568 size: that picture is made by hand.
import type { ActStep, Shots } from '@app/shots.types';

const DARK = { extra: ['390-dark'] } as const;
const FIRST = 'Installs are flat. Start with a landing page?';
/** A question before the start takes a press only once it has stood still for a moment (still.ts). */
const STANDS: ActStep = { waitFor: 'css=[data-feed-place]:not([data-early])' };
/** The first card of the sample is there, and its first answer. */
const PAGE: ActStep = { click: 'role=button[name=/^Landing page/]' };
const NEXT = 'text=Which install command goes first?';

const shots: Shots = [
  { name: 'question', state: 'running', waitForText: FIRST, ...DARK },
  { name: 'eight', state: 'eight' },
  { name: 'from-bot', state: 'fromBot' },
  { name: 'own-words', state: 'running', waitForText: FIRST, act: [{ click: 'In my words' }, { waitFor: 'text=Send these words' }] },
  { name: 'after-a-press', state: 'running', waitForText: FIRST, act: [PAGE, { waitFor: NEXT }] },
  { name: 'card-before', state: 'running', waitForText: FIRST, act: [PAGE, { waitFor: NEXT }, { press: 'ArrowUp' }] },
  { name: 'card-gone-past', state: 'running', waitForText: FIRST, act: [{ press: 'ArrowDown' }, { waitFor: NEXT }, { press: 'ArrowUp' }] },
  { name: 'draft-card', state: 'draftCard', waitForText: 'What it is made from' },
  { name: 'idea', state: 'idea', waitForText: 'Good idea' },
  { name: 'take', state: 'take', waitForText: 'One by one' },
  { name: 'for-you', state: 'forYou', waitForText: 'All fine' },
  { name: 'notice', state: 'notice', waitForText: 'Repair it' },
  { name: 'writing', state: 'writing' },
  { name: 'needs', state: 'needs', waitForText: 'waits for your yes.', ...DARK },
  { name: 'needs-many', state: 'needsMany', waitForText: '4 need you', act: [{ click: '4 need you' }] },
  { name: 'needs-not-read', state: 'needsUnread', waitForText: FIRST, act: [{ click: 'More' }, { waitFor: 'text=See your Bots' }] },
  { name: 'used-up', state: 'usedUp', waitForText: 'is used up until', ...DARK },
  { name: 'daily-limit', state: 'dailyLimit', waitForText: 'Go on today' },
  { name: 'signed-out', state: 'signedOut', waitForText: 'is not connected' },
  { name: 'signed-in-again', state: 'signedIn', waitForText: 'is connected again' },
  { name: 'model-missing', state: 'modelMissing', waitForText: 'Choose a model' },
  { name: 'paused', state: 'paused', waitForText: 'Paused.' },
  { name: 'busy', state: 'busy', waitForText: 'The Feed asks again by itself.' },
  { name: 'ask-failed', state: 'askFailed', waitForText: 'No new question came back.', noOutcome: 'the agent could not think of the first questions; nothing is pressed to see it' },
  { name: 'nothing-new', state: 'nothingNew', waitForText: 'Nothing new to ask right now' },
  { name: 'map-full', state: 'tooMany', waitForText: 'The Map is full' },
  { name: 'offline', state: 'offline', waitForText: 'No connection.' },
  { name: 'waiting', state: 'waiting', waitForText: FIRST, act: [PAGE, { waitFor: NEXT }] },
  { name: 'refusing', state: 'refusing', waitForText: FIRST, act: [PAGE, { waitFor: NEXT }] },
  // Views only the web draws (the terminal says where to open the Feed): the wait is a step, which the terminal skips.
  { name: 'map', state: 'played', path: '?sheet=map', act: [{ waitFor: 'text=still open' }] },
  { name: 'made', state: 'played', path: '?sheet=made', act: [{ waitFor: 'text=Your landing page' }] },
  { name: 'draft', state: 'played', path: '?sheet=made', act: [{ click: 'Open Your landing page' }, { waitFor: 'text=Goes to' }] },
  { name: 'draft-rejected', state: 'rejected', path: '?sheet=made', act: [{ click: 'Open Your landing page' }, { waitFor: 'text=You said Not for me' }] },
  { name: 'draft-stale', state: 'stale', path: '?sheet=made', act: [{ click: 'Open Your landing page' }, { waitFor: 'text=Make it again' }] },
  { name: 'draft-tried-again', state: 'draftFailed', path: '?sheet=made', act: [{ waitFor: 'text=Your landing page' }] },
  { name: 'draft-clash', state: 'clash', path: '?sheet=made', act: [{ click: 'Open Your landing page' }, { click: 'Put in' }, { waitFor: 'text=The file in the folder' }] },
  { name: 'draft-older-in', state: 'newer', path: '?sheet=made', act: [{ click: 'Open Your landing page' }, { waitFor: 'text=An older version is in the folder.' }] },
  { name: 'ten-wishes', state: 'tenWishes', path: '?sheet=improve', act: [{ waitFor: 'text=There are ten wishes already.' }] },
  { name: 'learned', state: 'tenWishes', path: '?sheet=learned', act: [{ waitFor: 'text=You can remove any line.' }] },
  { name: 'improve', state: 'running', path: '?sheet=improve', act: [{ waitFor: 'text=Bigger questions' }] },
  { name: 'settings', state: 'days', path: '?sheet=settings', act: [{ waitFor: 'text=Questions a day' }] },
  { name: 'settings-money', state: 'keyAndPlan', path: '?sheet=settings', act: [{ waitFor: 'text=Paid with your own key today' }] },
  { name: 'menu', state: 'two', waitForText: FIRST, act: [{ click: 'More' }, { waitFor: 'text=Improve this Feed' }] },
  { name: 'earlier', state: 'running', waitForText: FIRST, act: [PAGE, { waitFor: NEXT }, { click: 'More' }, { click: 'Earlier cards' }, { waitFor: 'text=Landing page' }] },
  { name: 'only-the-card', state: 'running', path: '?view=card', act: [{ waitFor: 'text=Back to the Hub' }] },
  { name: 'begin-no-model', state: 'noModel', act: [{ waitFor: 'text=Your AI service is not connected.' }] },
  { name: 'price-not-known', state: 'noPrice', act: [{ waitFor: 'text=Stopped: no price.' }] },
  { name: 'begin', state: 'none', waitForText: 'Which of these should get better?', ...DARK },
  { name: 'begin-words', state: 'none', waitForText: 'Which of these should get better?', act: [STANDS, { click: 'In my words' }, { waitFor: 'text=Say it in a few words' }] },
  { name: 'begin-second', state: 'none', waitForText: 'Which of these should get better?', act: [STANDS, { click: 'role=button[name=/^my-cli/]' }, { waitFor: 'text=Question 2 of 3' }] },
  { name: 'begin-empty', state: 'firstEmpty', waitForText: 'Which of these would help you?', ...DARK },
  { name: 'start', state: 'new', waitForText: 'Costs nothing until you press.', ...DARK },
  { name: 'start-visitors', state: 'visitors', waitForText: 'Costs nothing until you press.' },
  { name: 'off', state: 'off', waitForText: 'The Feed is switched off on this computer.' },
  { name: 'settings-unread', state: 'unread', waitForText: 'settings on this computer cannot be read' },
  { name: 'too-old', state: 'old', waitForText: 'is too old for the Feed' },
  { name: 'not-read', state: 'failed', waitForText: 'The Feed could not be read' },
  { name: 'agent-out', state: 'agentOut', waitForText: 'Sign the agent in', ...DARK },
  { name: 'all-realms', state: 'running', realm: 'all', act: [{ waitFor: 'text=Pick a realm' }] },
];

export default shots;
