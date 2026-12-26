// Named screenshot states of the Referrals page (`bun run hub:shots --page referrals`): one per page state, each its
// own case, the credit card's own cases (no due day, the largest amounts, a level not known, the Creator's Withdraw…
// explainer), and the writes: each confirm, and what a lost answer or a refusal leaves (pending states act and end on
// the kit's Outcome line).
import type { Shots } from '@app/shots.types';

const dark = ['390-dark'] as const;
// Retire is in the code row's ⋯ menu on desktop and phone.
const RELEASE = 'role=button[name="Actions for maya-builds"]';
const RELEASE_ITEM = 'css=[role=menuitem]:has-text("Retire")';
// Withdraw… sits in the credit card body (frameless action), so it is one button at every width.
const WITHDRAW = 'css=#referral-credit >> role=button[name="Withdraw…"]';

export default [
  { name: 'member', extra: dark },
  { name: 'tip-release', scrolled: true, act: [{ click: RELEASE }, { waitFor: RELEASE_ITEM }] },
  { name: 'questions', act: [{ click: 'css=[data-faq-title]' }, { click: 'When can I use my credit?' }], extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'loading', state: 'loading' },
  { name: 'error', state: 'error' },
  { name: 'token', state: 'token' },
  { name: 'not-eligible', state: 'notEligible', extra: dark },
  { name: 'paused', state: 'paused' },
  { name: 'can-join', state: 'canJoin' },
  { name: 'earning-paused', state: 'earningPaused', extra: dark },
  { name: 'removed', state: 'removed' },
  { name: 'blocked', state: 'blocked' },
  // Bring the code list and disabled form into view on a phone.
  { name: 'no-custom-codes', state: 'noCustomCodes', act: [{ hover: 'css=#referral-custom' }] },
  { name: 'owed', state: 'owed', act: [{ hover: 'css=#referral-credit' }] },
  { name: 'no-monthly', state: 'noMonthly', act: [{ hover: 'css=#referral-monthly' }] },
  // The custom code list and both creation limits.
  { name: 'wallet-empty', state: 'walletEmpty', act: [{ hover: 'css=#referral-custom' }], extra: ['390-dark', '1350-light', '1350-dark'] },
  { name: 'wallet-two-active', state: 'walletTwoActive' },
  { name: 'wallet-full', state: 'walletFull', act: [{ hover: 'css=#referral-custom' }], extra: dark },
  { name: 'wallet-lifetime', state: 'walletLifetime', act: [{ hover: 'css=#referral-custom' }], extra: dark },
  // Bring the whole path into view on a phone, including missing thresholds.
  { name: 'no-threshold', state: 'noThreshold', act: [{ hover: 'css=#referral-levels' }] },
  { name: 'creator', state: 'creator', act: [{ hover: 'css=#referral-levels' }] },
  { name: 'odd-money', state: 'oddMoney', act: [{ hover: 'css=#referral-credit' }] },
  // Referral credit: On hold with no due day; usdText's largest amounts whole inside the card; a level the API did not name.
  { name: 'held-no-date', state: 'heldNoDate', act: [{ hover: 'css=#referral-credit' }] },
  { name: 'big-credit', state: 'bigCredit', act: [{ hover: 'css=#referral-credit' }], extra: dark },
  { name: 'level-not-known', state: 'unknownLevel', act: [{ hover: "text=Creators only. Your level isn't known right now." }] },
  // A Creator's Withdraw… opens the explainer, which sends nothing.
  { name: 'withdraw-info', state: 'creator', act: [{ click: WITHDRAW }, { waitFor: "text=You're a Creator this month, so you can ask" }] },
  { name: 'check-500', state: 'check500', act: [{ fill: 'New code', text: 'fresh-one' }, { waitFor: "text=Couldn't check this code." }, { hover: "text=Couldn't check this code." }] },
  { name: 'join-confirm', state: 'canJoin', act: [{ click: 'Join…' }, { waitFor: 'text=Join the referral program?' }], extra: dark },
  { name: 'join-confirm-no-rate', state: 'canJoinNoRate', act: [{ click: 'Join…' }, { waitFor: 'text=Join the referral program?' }] },
  { name: 'join-pending', state: 'joinPending', act: [{ click: 'Join…' }, { click: 'role=alertdialog >> role=button[name="Join"]' }, { waitFor: 'text=Your join may have gone through' }], extra: dark },
  { name: 'release-confirm', act: [{ click: RELEASE }, { click: RELEASE_ITEM }, { waitFor: 'text=Retire maya-builds?' }] },
  { name: 'release-pending', state: 'releasePending', act: [{ click: RELEASE }, { click: RELEASE_ITEM }, { click: 'role=alertdialog >> role=button[name="Retire code"]' }, { waitFor: 'text=Retiring maya-builds may have gone through' }] },
  { name: 'code-available', act: [{ fill: 'New code', text: 'fresh-one' }, { waitFor: 'text=Available ✓' }, { hover: 'text=Available ✓' }], extra: dark },
  { name: 'create-pending', state: 'createPending', waitForText: 'Your own codes', act: [{ fill: 'New code', text: 'fresh-one' }, { click: 'Create' }, { waitFor: 'text=Creating fresh-one may have gone through' }] },
  { name: 'create-taken', state: 'createTaken', act: [{ fill: 'New code', text: 'fresh-one' }, { click: 'Create' }, { waitFor: 'text=That code is taken or was used before.' }] },
  { name: 'create-issuance-blocked', state: 'createIssuanceBlocked', act: [{ fill: 'New code', text: 'fresh-one' }, { click: 'Create' }, { waitFor: 'text=This didn\'t go through' }] },
  { name: 'check-429', state: 'check429', act: [{ fill: 'New code', text: 'fresh-one' }, { waitFor: 'text=Checking too fast. Try again in a moment.' }, { hover: 'text=Checking too fast. Try again in a moment.' }] },
  { name: 'check-gone', state: 'checkGone', waitForText: 'Your own codes', act: [{ fill: 'New code', text: 'fresh-one' }, { waitFor: 'text=This didn\'t go through' }] },
  { name: 'release-not-removable', state: 'releaseNotRemovable', act: [{ click: RELEASE }, { click: RELEASE_ITEM }, { click: 'role=alertdialog >> role=button[name="Retire code"]' }, { waitFor: 'text=Only an active code of your own can be retired.' }] },
] satisfies Shots;
