// Named screenshot states of the bots page (`bun run hub:shots --page bots`): the list in each
// state, the Bot page and each tab in each state, every drawer and the dialogs that guard a change.
import type { ActStep, Shots } from '@app/shots.types';

const SEL = '?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const bot = (extra = '') => `${SEL}${extra}`;
const NEW = '?drawer=new&initial=c-atlas';
// New Bot's Public link switch (its row names it).
export const LINK_ON = 'role=dialog[name="New Bot"] >> [data-sg-row]:has-text("Public link") >> span[aria-hidden="true"]';
// New Bot's model chooser, at Anthropic's setup step.
const NEW_BOT_ANTHROPIC: readonly ActStep[] = [
  { click: 'role=button[name="Change model"]' }, { click: 'role=button[name="Anthropic"]' },
  { click: 'role=button[name="Set up Anthropic"]' }, { waitFor: 'role=radio[name=/Use your Claude plan/]' },
];

// A section of a chat app's drawer. An 80-column terminal keeps the sections closed behind a button that names the current
// one (Setup), so that is pressed first; where the sections stand open it is the one shown already.
const appSection = (name: 'People' | 'Chats'): readonly ActStep[] => [
  { click: 'role=button[name="Setup"]' }, { click: `role=button[name="${name}"]` },
];

// The use of a link: segments on a wide page, a list on a phone. The browser's stands picked.
const USE_OPENAI: readonly ActStep[] = [
  { click: 'css=#bot-link-glance button[data-pick-field], #bot-link-glance [role="radio"]:has-text("OpenAI SDK")' },
  { click: 'css=[role="dialog"] button:has-text("OpenAI SDK"), #bot-link-glance [role="radio"]:has-text("OpenAI SDK")' },
];

// Add of a ready-made Bot on atlas: its questions answered, then Add pressed.
const ADD = '/ready/hoody/site-guard?drawer=add';
const added = (...then: readonly ActStep[]): readonly ActStep[] => [
  { fill: 'role=textbox[name=/^Which website/]', text: 'my-app.example' }, { click: 'role=dialog >> role=button[name="Add"]' }, ...then,
];

export default [
  { name: 'buyer', state: 'buyer', realm: 'all', computer: false, extra: ['390-dark'] },
  { name: 'eligible', state: 'eligible', realm: 'all', computer: false, extra: ['390-dark'] },
  { name: 'availability-unread', state: 'availabilityUnread', realm: 'all', computer: false, extra: ['390-dark'] },
  { name: 'buyer-new', state: 'buyer', realm: 'all', computer: false, path: '?drawer=new' },
  { name: 'eligible-new', state: 'eligible', realm: 'all', computer: false, path: '?drawer=new' },
  { name: 'availability-unread-new', state: 'availabilityUnread', realm: 'all', computer: false, path: '?drawer=new' },
  // List
  { name: 'list-many', extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'agent-hint', act: [{ click: 'role=button[name="Use with your agent"]' }] },
  { name: 'list-filtered', path: '?status=working' },
  { name: 'list-no-match', path: '?status=paused&computer=c-atlas', waitForText: 'Nothing matches these filters' },
  { name: 'list-empty', state: 'empty' },
  { name: 'list-no-computer', state: 'noComputer', waitForText: 'Bots run on a computer' },
  { name: 'list-none-running', state: 'noRunning', waitForText: 'None of your computers is running' },
  { name: 'start-unknown', state: 'startUnknown', act: [{ click: 'role=button[name="Start atlas"]' }, { waitFor: 'text=may have gone through' }] },
  { name: 'start-pending', state: 'startUnknown', act: [{ click: 'role=button[name="Start atlas"]' }, { waitFor: 'text=may have gone through' }, { click: 'role=button[name=/Check again/] >> visible=true' }, { waitFor: 'text=may have gone through' }] },
  { name: 'start-dismiss-confirm', state: 'startUnknown', act: [{ click: 'role=button[name="Start atlas"]' }, { waitFor: 'text=may have gone through' }, { click: 'role=button[name=/^Stop tracking/]' }, { waitFor: 'text=Stop tracking the change to atlas' }] },
  { name: 'list-partial', state: 'partial' },
  // Scheduled runs that ended while nobody looked: the mark at each Bot, as cards and beside an open Bot (a terminal of 80 columns
  // draws no list beside an open Bot, so the second names no text).
  { name: 'list-reports', state: 'unseenReports', waitForText: 'Run failed', extra: ['1350-light', '390-dark'] },
  { name: 'rail-reports', state: 'unseenReports', path: SEL },
  { name: 'read-stopped', state: 'readStopped', path: '?computer=c-atlas' },
  { name: 'read-starting', state: 'readStarting' },
  { name: 'read-attention', state: 'readAttention' },
  { name: 'read-address', state: 'readAddress' },
  { name: 'read-signed-out', state: 'readSignedOut' },
  { name: 'list-agent-out', state: 'agentSignInEnded', waitForText: 'Sign the agent in', extra: ['390-dark'] },
  // The same agent on a Bot's own page (once, not a second time above it), on another computer's Bot, and in New Bot.
  { name: 'bot-agent-out', state: 'agentSignInEnded', path: bot(), waitForText: 'Sign the agent in', extra: ['390-dark'] },
  { name: 'bot-agent-out-other', state: 'agentSignInEnded', path: '?sel=c-cinder~global~relay', waitForText: 'Sign the agent in', extra: ['390-dark'] },
  { name: 'new-bot-agent-out', state: 'agentSignInEnded', path: NEW, waitForText: 'Sign the agent in', extra: ['390-dark'] },
  { name: 'read-password', state: 'readPassword' },
  { name: 'read-locked', state: 'readLocked' },
  { name: 'read-realm', state: 'readRealm' },
  { name: 'read-choose-realm', state: 'readChooseRealm' },
  { name: 'read-access', state: 'readAccess' },
  { name: 'read-permission', state: 'readPermission' },
  { name: 'read-paused', state: 'readPaused' },
  { name: 'read-update', state: 'readUpdate' },
  { name: 'read-timeout', state: 'readTimeout' },
  { name: 'read-unreachable', state: 'readUnreachable' },
  { name: 'read-service', state: 'readService' },
  { name: 'read-rate', state: 'readRate' },
  { name: 'read-unexplained', state: 'readUnknown' },
  { name: 'read-stopped-many', state: 'readStoppedMany', act: [{ click: 'role=button[name=/6 computers are stopped/]' }] },
  { name: 'read-outage', state: 'readOutage', extra: ['390-dark'] },
  { name: 'read-outage-open', state: 'readOutage', act: [{ click: 'role=button[name=/^\\d+ computer/]' }] },
  { name: 'read-services-open', state: 'readServices', act: [{ click: 'role=button[name=/^\\d+ computer/]' }] },
  { name: 'read-rights-open', state: 'readRights', act: [{ click: 'role=button[name=/^\\d+ computer/]' }] },
  { name: 'read-account-open', state: 'readAccount', act: [{ click: 'role=button[name=/^\\d+ computer/]' }] },
  { name: 'read-mixed-open', state: 'readMixed', act: [{ click: 'role=button[name=/^\\d+ computer/]' }] },

  // A Bot whose Telegram app has privacy on, and groups waiting: the list's warn tags and the privacy tip.
  { name: 'list-privacy', state: 'chatsWaiting', extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'list-error', state: 'error' },
  { name: 'list-loading', state: 'pending' },
  { name: 'row-menu', path: '', click: "role=button[name='Row actions'] >> nth=1" },
  // The Bot: header, waiting card, tabs
  { name: 'bot-waiting-approve', state: 'waitingApprove', path: bot() },
  // A message waits behind the approval: the card and the Bot's row say so.
  { name: 'bot-waiting-approve-message', state: 'waitingApproveMessage', path: bot(), extra: ['390-dark'] },
  { name: 'list-message-waits', state: 'waitingApproveMessage' },
  // A command longer than the one line the Bot's own read has: whole on the card; and the card when it could not be read.
  { name: 'bot-waiting-approve-long', state: 'waitingApproveLong', path: bot(), waitForText: 'mkdir -p site/part-08', extra: ['390-dark'] },
  { name: 'bot-waiting-approve-unread', state: 'waitingApproveUnread', path: bot(), waitForText: 'only the beginning of the command' },
  { name: 'bot-waiting-approve-begins', state: 'waitingApproveBegins', path: bot(), waitForText: 'only the beginning of the command', extra: ['390-dark'] },
  { name: 'bot-waiting-answer', state: 'waitingAnswer', path: bot() },
  // The same question, answered somewhere else a moment before: what stands there once the answer was sent.
  { name: 'bot-answer-not-used', state: 'answerNotUsed', path: bot(), act: [{ fill: 'role=textbox[name="Your answer"s]', text: 'release' }, { click: 'role=button[name="Send answer"]' }, { waitFor: 'text=Your answer was not used' }] },
  // After the decision, in the card's place: the decision and what the Bot does next.
  { name: 'bot-approve-allowed', state: 'waitingApprove', path: bot(), act: [{ click: 'role=button[name=/^Allow once/]' }, { waitFor: 'text=The Bot goes on with this step' }], extra: ['390-dark'] },
  { name: 'bot-approve-denied', state: 'waitingApprove', path: bot(), act: [{ click: 'role=button[name=/^Deny/]' }, { waitFor: 'text=is told so' }] },
  // The frame is the recovery prompt after the press, never the untouched card: it waits for the prompt.
  { name: 'bot-gate-recovery', state: 'gateRecovery', path: bot(), act: [{ click: 'role=button[name=/^Allow once/]' }, { waitFor: 'text=may have gone through' }] },
  { name: 'bot-idle', state: 'idle', path: bot() },
  { name: 'bot-working', state: 'working', path: bot() },
  { name: 'bot-paused', state: 'paused', path: bot() },
  { name: 'bot-day-limit', state: 'dayLimit', path: bot() },
  { name: 'bot-needs-key', state: 'needsKey', path: bot() },
  { name: 'bot-auto-approve', state: 'autoApprove', path: bot() },
  // A Chief-like conversation in markdown (paragraphs, lists, code, a hidden key, HTML-looking text, Arabic).
  { name: 'bot-markdown', state: 'markdown', path: bot(), waitForText: 'Here is yesterday', act: [{ hover: 'text=Can you sum up' }] },
  // One busy turn as it is read: choices, a task update, a one-word reply, a report, a summary with headings and a table, a
  // chat app's message, and the next approval at the end. The column's one start edge and the space between turns.
  { name: 'bot-rhythm', state: 'rhythm', path: bot(), waitForText: 'Starting both now', extra: ['390-dark'] },
  // Task reports as they are read: folded to a few lines, and the long one opened in its place (web only: a terminal of 120
  // columns folds nothing here).
  { name: 'bot-task-report', state: 'taskReport', path: bot(), waitForText: 'The token works, and the deploy stopped', extra: ['390-dark'] },
  { name: 'bot-task-report-open', state: 'taskReport', path: bot(), waitForText: 'The token works, and the deploy stopped', act: [{ click: 'role=button[name="Show all: Check the deploy token"] >> visible=true' }], extra: ['390-dark'] },
  // A reply with a six-column table: on a phone it scrolls in its own region, every word whole; wide, it fits.
  { name: 'bot-wide-table', state: 'wideTable', path: bot(), waitForText: 'The worker keeps restarting', extra: ['390-dark'] },
  { name: 'bot-no-expect', state: 'noExpect', path: bot() },
  // After the agent restarted: a long thread, three messages queued, the reply cut short and three ended tasks. The pane opens
  // as tall as its box: header and tabs on screen, the thread's end above the chat box, no blank screen under it. Where the
  // list stands beside the Bot (1100 and wider), its group bands and rows reach its edge, and the page header keeps a quiet
  // New Bot.
  { name: 'bot-queued-gone', state: 'queuedGone', path: bot(), waitForText: 'could not be re-attached' },
  { name: 'bot-gone', path: '?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~nobody' },
  { name: 'bot-menu', state: 'idle', path: bot(), click: 'More actions' },
  // Where the Bot lives (its server and realm) is behind the meta's "+N".
  { name: 'bot-hosting', state: 'idle', path: bot(), click: 'role=button[name=/^\\+\\d+ more/]' },
  // A chat app needs the person, so the header's Fix says why beside it.
  { name: 'bot-fix-why', state: 'chatAppAttention', path: bot() },
  { name: 'bot-reset-confirm', state: 'idle', path: bot('&do=reset') },
  { name: 'bot-delete-confirm', state: 'idle', path: bot('&do=delete') },
  { name: 'bot-stop-confirm', state: 'working', path: bot('&do=stop') },
  // Activity
  { name: 'activity-reconnecting', state: 'reconnecting', path: bot() },
  { name: 'activity-no-stream', state: 'noStream', path: bot() },
  { name: 'activity-empty', state: 'logEmpty', path: bot() },
  { name: 'activity-error', state: 'logError', path: bot() },
  // A chat app's rows in the log ([channel]): an audit row as a note; updates not sent (no home chat, home gone) said in the page's
  // words under the chat app's own kind, as warnings; one stopped by a setting after it was queued, calm.
  { name: 'activity-channel-row', state: 'logChannel', path: bot(), waitForText: 'this chat app has no home chat' },
  // Link and keys
  { name: 'link', state: 'idle', path: bot('&tab=link') },
  { name: 'link-none', state: 'noLink', path: bot('&tab=link') },
  { name: 'link-propagating', state: 'linkPropagating', path: bot('&tab=link') },
  // The API's address check of a link (a read, not an action's outcome): working, still spreading, then blocked (needs support).
  { name: 'link-address-working', state: 'linkAddressWorking', path: bot('&tab=link'), waitForText: 'Online' },
  { name: 'link-address-preparing', state: 'linkAddressPending', path: bot('&tab=link'), waitForText: 'Getting ready' },
  { name: 'link-address-blocked', state: 'linkAddressFailed', path: bot('&tab=link'), waitForText: "couldn't be set up" },
  { name: 'link-address-stalled', state: 'linkAddressStalled', path: bot('&tab=link'), waitForText: 'Contact support' },
  { name: 'link-frozen', state: 'linkFrozen', path: bot('&tab=link') },
  { name: 'link-off', state: 'linkOff', path: bot('&tab=link') },
  { name: 'link-no-zone', state: 'linkNoZone', path: bot('&tab=link') },
  { name: 'keys-full', state: 'keysFull', path: bot('&tab=link') },
  { name: 'link-give', state: 'noLink', path: bot('&tab=link&drawer=link'), extra: ['390-dark'] },
  // "Suggest another name" pressed: the field and the address hold the new one (the page itself reads the offer twice).
  { name: 'link-give-other', state: 'noLinkNames', path: bot('&tab=link&drawer=link'), act: [{ click: 'role=button[name="Suggest another name"]' }, { waitFor: 'text=https://sleek-teal-otter-9gcu2.hoody.bot' }], extra: ['390-dark'] },
  // A first link made now: the drawer gives way to the Link and keys tab, New key has the keyboard.
  { name: 'link-first-key', state: 'noKeys', path: bot('&drawer=link'), act: [{ click: 'role=button[name="Create link"]' }, { waitFor: 'css=[data-keys-block]' }] },
  { name: 'link-limits', state: 'idle', path: bot('&tab=link&drawer=linkset') },
  { name: 'link-repoint', state: 'idle', path: bot('&tab=link&drawer=repoint') },
  { name: 'key-new', state: 'idle', path: bot('&tab=link&drawer=key') },
  { name: 'key-new-no-choice', state: 'keyNoChoice', path: bot('&tab=link&drawer=key'), waitForText: 'Full access: whoever holds this key', extra: ['390-dark'] },
  { name: 'key-new-myip', state: 'idle', path: bot('&tab=link&drawer=key'), act: [{ click: 'role=button[name="Add my IP"]' }, { waitFor: 'Added' }] },
  { name: 'key-edit', state: 'idle', path: bot('&tab=link&drawer=key:k1a2b3c4d5e6') },
  { name: 'key-secret', state: 'idle', path: bot('&tab=link&drawer=key'), click: 'Make key' },
  // Save as HTML with the new key, under its codes (web only: a terminal saves no file, so the hover makes it no terminal case).
  { name: 'key-save-html', state: 'idle', path: bot('&tab=link&drawer=key'), click: 'Make key', act: [{ hover: 'role=button[name="Save as HTML with this key"]' }], extra: ['390-dark'] },
  { name: 'link-panic', state: 'idle', path: bot('&tab=link'), act: [{ click: 'css=#bot-link-glance >> role=button[name="More actions"]' }, { click: 'role=menuitem[name=/Panic: turn the link off/]' }] },
  { name: 'link-door', state: 'idle', path: bot('&tab=link'), act: [...USE_OPENAI, { click: 'css=[data-door="openai"] button[aria-label^="How to use"]' }] },
  { name: 'link-qr', state: 'idle', path: bot('&tab=link'), act: [{ click: 'css=[data-door="chat"] button[aria-label^="How to use"]' },{ click: 'role=dialog >> role=button[name=/QR/i]' }] },
  // Under the chat page's address: Save as HTML right after Open (web only, as key-save-html).
  { name: 'link-save-html', state: 'idle', path: bot('&tab=link'), act: [{ hover: 'css=[data-door="chat"] button:has-text("Save as HTML")' }], extra: ['390-dark'] },
  // Chat apps
  { name: 'apps', state: 'idle', path: bot('&tab=apps') },
  { name: 'apps-none', state: 'noChannels', path: bot('&tab=apps') },
  { name: 'apps-paused', state: 'channelsPaused', path: bot('&tab=apps') },
  { name: 'apps-add', state: 'idle', path: bot('&tab=apps&app=new') },
  // Invites allowed (pairing policy): the invite button is enabled, so this shot fails on the owner-only state.
  { name: 'apps-people', state: 'channelPairing', path: bot('&tab=apps&app=ch-tg'), act: [...appSection('People'), { waitFor: 'text=Ana' }, { waitFor: 'role=button[name="Create invite code"][disabled=false]' }] },
  { name: 'apps-people-add', state: 'idle', path: bot('&tab=apps&app=ch-tg'), act: [...appSection('People'), { click: 'role=button[name="Add a person"]' }, { waitFor: 'text=Add person' }] },
  { name: 'apps-people-gates', state: 'idle', path: bot('&tab=apps&app=ch-tg'), act: [...appSection('People'), { click: 'role=button[name="Add a person"]' }, { click: 'role=radio[name=/^Can steer/]' }, { waitFor: 'text=Let this person decide approvals?' }], extra: ['390-dark'] },
  { name: 'apps-people-nopairing', state: 'idle', path: bot('&tab=apps&app=ch-tg'), act: [{ click: 'role=button[name="People"]' }, { hover: 'text=Invite codes work only' }, { waitFor: 'text=Invite codes work only' }] }, // the hover scrolls the note into view, and fails without it
  { name: 'apps-people-invite', state: 'channelPairing', path: bot('&tab=apps&app=ch-tg'), act: [...appSection('People'), { click: 'role=button[name="Create invite code"]' }, { waitFor: 'text=Send this code' }] },
  { name: 'apps-chats', state: 'idle', path: bot('&tab=apps&app=ch-tg'), act: [...appSection('Chats'), { waitFor: 'text=Direct message' }] },
  { name: 'apps-chats-approve', state: 'channelGroupAsks', path: bot('&tab=apps&app=ch-tg'), act: [...appSection('Chats'), { click: 'role=button[name="Approve"]' }, { waitFor: 'text=Approve group' }] },
  { name: 'apps-settings', state: 'idle', path: bot('&tab=apps&app=ch-tg'), act: [{ click: 'role=button[name="Settings"]' }, { waitFor: 'role=textbox[name="Name in this Hub"]' }] },
  { name: 'apps-settings-all', state: 'idle', path: bot('&tab=apps&app=ch-tg'), act: [{ click: 'role=button[name="Settings"]' }, { click: 'role=button[name=/All settings/]' }, { waitFor: 'text=Who can talk' }] },
  { name: 'apps-chat-settings', state: 'idle', path: bot('&tab=apps&app=ch-tg'), act: [{ click: 'role=button[name="Chats"]' }, { click: 'role=button[name="Chat settings"] >> nth=0' }, { waitFor: 'text=Message formatting' }] },
  { name: 'apps-webhook', state: 'channelWebhook', path: bot('&tab=apps&app=ch-tg'), act: [{ waitFor: 'text=Remove the webhook' }] },
  { name: 'apps-copied', state: 'channelCopied', path: bot('&tab=apps&app=ch-tg'), act: [{ waitFor: 'role=button[name="Turn on here"]' }], extra: ['390-dark'] },
  // @BotFather as a link: the Setup privacy step, and the group steps in Chats.
  { name: 'apps-setup-privacy', state: 'channelGroupAsks', path: bot('&tab=apps&app=ch-tg'), act: [{ waitFor: 'role=link[name="@BotFather"] >> nth=0' }, { hover: 'role=link[name="@BotFather"] >> nth=0' }], extra: ['390-dark'] },
  { name: 'apps-chats-group-steps', state: 'channelGroupAsks', path: bot('&tab=apps&app=ch-tg'), act: [{ click: 'role=button[name="Chats"]' }, { click: 'role=button[name="Add the Bot to a group"]' }, { hover: 'text=/setprivacy >> nth=0' }] },
  { name: 'apps-manage', state: 'idle', path: bot('&tab=apps'), click: 'Manage' },
  // The home chat: the automatic one (the owner's direct message) in Chats, Settings and Setup; none while updates need one (the
  // apps list's wait, Setup's verdict, Chats' hint with Choose a home chat, or Make Ana the home chat when she is the only choice).
  // The automatic home's row in Chats with the group steps closed, so the row is on screen at 80x24 too (the terminal's list
  // row says the home chat on its line 2: HomeField.term).
  { name: 'apps-home-auto-row', state: 'channelHomeAuto', path: bot('&tab=apps&app=ch-tg'), act: [{ click: 'role=button[name="Chats"]' }, { click: 'role=button[name="Add the Bot to a group"]' }, { waitFor: 'text=Home chat' }] },
  { name: 'apps-home-auto', state: 'channelHomeAuto', path: bot('&tab=apps&app=ch-tg'), act: [{ click: 'role=button[name="Chats"]' }, { waitFor: 'text=/Chosen automatically|Home chat \\(automatic\\)/' }], extra: ['390-dark'] }, // the web's note under the Home chat tag, or the terminal's fact on line 2 (HomeField.term)
  { name: 'apps-home-auto-settings', state: 'channelHomeAuto', path: bot('&tab=apps&app=ch-tg'), act: [{ click: 'role=button[name="Settings"]' }, { waitFor: 'text=No home chat is chosen' }, { hover: 'text=No home chat is chosen' }] },
  { name: 'apps-home-auto-setup', state: 'channelHomeAuto', path: bot('&tab=apps&app=ch-tg'), act: [{ waitFor: 'text=Ana (automatic)' }] },
  { name: 'apps-home-missing-list', state: 'channelHomeMissing', path: bot('&tab=apps'), waitForText: 'Choose a home chat' },
  { name: 'apps-home-missing-setup', state: 'channelHomeMissing', path: bot('&tab=apps&app=ch-tg'), act: [{ waitFor: 'text=its updates are not sent' }] },
  { name: 'apps-home-missing', state: 'channelHomeMissing', path: bot('&tab=apps&app=ch-tg'), act: [{ click: 'role=button[name="Chats"]' }, { waitFor: 'role=button[name="Choose a home chat"]' }], extra: ['390-dark'] },
  { name: 'apps-home-missing-one', state: 'channelHomeMissingOne', path: bot('&tab=apps&app=ch-tg'), act: [{ click: 'role=button[name="Chats"]' }, { waitFor: 'role=button[name="Make Ana the home chat"]' }] },
  { name: 'apps-result-lost', state: 'channelResultLost', path: bot('&tab=apps&app=ch-tg'), act: [{ click: 'role=button[name="Chats"]' }, { waitFor: 'text=A result was not sent' }], extra: ['390-dark'] },
  { name: 'apps-home-missing-settings', state: 'channelHomeMissing', path: bot('&tab=apps&app=ch-tg'), act: [{ click: 'role=button[name="Settings"]' }, { waitFor: 'text=There is no home chat' }, { hover: 'text=There is no home chat' }] },
  // Work
  { name: 'work', state: 'working', path: bot('&tab=work') },
  // Settings
  { name: 'settings-model', state: 'idle', path: bot('&settings=model') },
  // The catalogue read is slow (20 s): the wait shows only the Agent's default and the held model, then the real list replaces it.
  { name: 'settings-model-loading', state: 'modelsSlow', path: bot('&settings=model'), waitForText: 'What your Bot thinks with' },
  // A pick made while that read runs waits for it and saves by itself once it settles.
  { name: 'settings-model-loading-pick', state: 'modelsSlow', path: bot('&settings=model'), act: [{ click: 'role=option[name=/Agent.s default/]' }, { waitFor: 'text=Your choice is saved as soon as' }] },
  { name: 'settings-model-loading-search', state: 'modelsSlow', path: bot('&settings=model'), act: [{ fill: 'role=searchbox[name="Search models and providers"]', text: 'zzz' }], waitForText: 'Checking models' },
  { name: 'settings-model-settled', state: 'modelsSoon', path: bot('&settings=model'), act: [{ waitFor: 'role=heading[name="Ready to use"]' }] },
  // The kit ModelChooser in Settings: a search, and the agent's default saved.
  { name: 'settings-model-search', state: 'idle', path: bot('&settings=model'), act: [{ fill: 'role=searchbox[name="Search models and providers"]', text: 'gemini' }, { waitFor: 'role=option[name=/Gemini 3 Pro/]' }] },
  { name: 'settings-model-inherit', state: 'idle', path: bot('&settings=model'), act: [{ waitFor: 'role=heading[name="Ready to use"]' }, { click: 'role=option[name=/Agent.s default/]' }, { waitFor: "text=Saved. It uses the agent's configured model." }] },
  { name: 'settings-behaviour', state: 'idle', path: bot('&settings=behaviour') },
  { name: 'settings-guardrails', state: 'idle', path: bot('&settings=guardrails') },
  { name: 'file-picture-card', state: 'botFilePicture', path: bot(), act: [{ waitFor: 'role=button[name="Open chart.png larger"]' }] },
  { name: 'file-document-chip', state: 'botFileDocument', path: bot(), act: [{ waitFor: 'role=button[name="Download errors.csv"]' }] },
  { name: 'file-expired-card', state: 'botFileExpired', path: bot(), waitForText: 'File expired' },
  // A conversation started before the lead had file tools: no attach, and the composer says a restart turns files on.
  { name: 'file-legacy-composer', state: 'botFilesLegacy', path: bot(), waitForText: 'Restarting the conversation turns them on' },
  // A file the Bot shared whose delivery could not be confirmed.
  { name: 'file-delivery-unconfirmed', state: 'botFileDeliveryUnknown', path: bot(), waitForText: 'File not confirmed' },
  { name: 'settings-files', state: 'botFiles', path: bot('&settings=files'), act: [{ waitFor: 'role=switch[name="Accept any file type from me"]' }] },
  // The Files tab: what a Bot shared, sixty of it, by task, none yet, copies kept no longer, its computer stopped, an old agent.
  { name: 'files-tab', state: 'shared', path: bot('&tab=files'), waitForText: 'banner.png' },
  { name: 'files-tab-many', state: 'sharedMany', path: bot('&tab=files'), waitForText: 'start-page-12.png' },
  { name: 'files-tab-none', state: 'sharedNone', path: bot('&tab=files'), waitForText: 'Ask for a first page' },
  { name: 'files-tab-lost', state: 'sharedLost', path: bot('&tab=files'), waitForText: 'old-banner.png' },
  { name: 'files-tab-stopped', state: 'sharedStopped', path: bot('&tab=files'), waitForText: 'banner.png' },
  { name: 'files-tab-old', state: 'sharedOld', path: bot('&tab=files'), waitForText: 'too old' },
  { name: 'settings-voice', state: 'idle', path: bot('&settings=voice') },
  // Behaviour, at the old address of Advanced: the settings for programs are unfolded.
  { name: 'settings-advanced', state: 'idle', path: bot('&settings=advanced') },
  // Helpers: as a new Bot has it (they use the Bot's model), with a model of their own, with a plan's model, and with a model per task.
  { name: 'settings-helpers', state: 'idle', path: bot('&settings=workers'), extra: ['390-dark'] },
  { name: 'settings-helpers-own', state: 'workersOwn', path: bot('&settings=workers'), extra: ['390-dark'] },
  { name: 'settings-helpers-plan', state: 'workersClaude', path: bot('&settings=workers') },
  { name: 'settings-helpers-combined', state: 'workersCombined', path: bot('&settings=workers') },
  { name: 'settings-helpers-experts', state: 'workersRouting', path: bot('&settings=workers'), act: [{ waitFor: 'role=combobox[name=/^Model for easy tasks/]' }] },
  // Runs on: a Bot on Claude Code (haiku); one saved back to Hoody AI models whose conversation still runs on Claude Code; an agent too old to offer it;
  // the choice made on a Bot on Hoody AI models (the model field and what Claude Code needs there); a refused save.
  { name: 'settings-runs-claude', state: 'runsClaude', path: bot('&settings=runs'), extra: ['390-dark'] },
  { name: 'settings-runs-waiting', state: 'runsWaiting', path: bot('&settings=runs'), extra: ['390-dark'] },
  { name: 'settings-runs-old', state: 'runsOld', path: bot('&settings=runs') },
  { name: 'settings-runs-choose', state: 'idle', path: bot('&settings=runs'), act: [{ click: 'role=radio[name="Claude Code"]' }, { waitFor: 'text=must be installed and logged in' }], extra: ['390-dark'] },
  { name: 'settings-runs-refused', state: 'runsRefused', path: bot('&settings=runs'), act: [{ click: 'role=button[name=/Claude model/]' }, { click: 'role=option[name="sonnet"]' }, { click: 'role=button[name=/^Save/]' }, { waitFor: 'text=did not take this change' }] },
  { name: 'settings-model-on-claude', state: 'runsClaude', path: bot('&settings=model') },
  // The header and log of a Bot on Claude Code: what it runs on now and what waits for a restart, a compaction note and Claude Code causes in the Hub's words.
  { name: 'bot-runs-claude', state: 'runsClaude', path: bot(), extra: ['1350-dark', '390-dark'] },
  { name: 'bot-runs-waiting', state: 'runsWaiting', path: bot() },
  { name: 'bot-runs-claude-details', state: 'runsClaude', path: bot('&details=1') },
  { name: 'settings-no-expect', state: 'noExpect', path: bot('&settings=guardrails') },
  // New Bot
  { name: 'new-bot', path: NEW },
  // Opened from the list with no computer named: it starts on the computer the top bar shows.
  { name: 'new-bot-shown-computer', path: '?drawer=new', act: [{ waitFor: 'text=Included' }] },
  // No computer runs: the Computer row says so, and the model cannot be changed yet.
  { name: 'new-bot-none-running', state: 'noRunning', path: '?drawer=new' },
  // Change model swaps the drawer's body for the model chooser; a pick returns to the form, whose Model row names it.
  { name: 'new-bot-model-chooser', path: NEW, act: [{ click: 'role=button[name="Change model"]' }, { waitFor: 'role=option[name=/Hoody Free/]' }] },
  { name: 'new-bot-model-changed', path: NEW, act: [{ click: 'role=button[name="Change model"]' }, { click: 'role=option[name=/Agent.s default/]' }, { waitFor: 'role=button[name="Create Bot"]' }] },
  { name: 'new-bot-claude-code', path: NEW, act: [{ click: 'role=dialog[name="New Bot"] >> role=radio[name="Claude Code"]' }, { waitFor: 'text=must be installed and logged in' }], extra: ['390-dark'] },
  { name: 'new-bot-claude-old', state: 'runsOld', path: NEW, act: [{ waitFor: 'text=too old to run a Bot on Claude Code' }] },
  // "Or use your own Claude, OpenAI or Google account" opens the chooser at the three account cards.
  { name: 'new-bot-own-account', path: NEW, act: [{ click: 'role=button[name=/^Or use your own/]' }, { waitFor: 'role=radio[name=/OpenAI account/]' }], extra: ['390-dark'] },
  // The chooser's setup step for Anthropic on a computer whose agent lists Claude Code: "Use your Claude plan" beside the API
  // key. A Bot's own model needs the key; the plan way says the Bot's helpers can use the plan. These shots load the
  // Bots page alone, so the way to the setup is in words; with the AI page in the Hub it is the "Set up your Claude plan" button
  // (newbot.claudeplan.test.tsx).
  { name: 'new-bot-claude-plan', state: 'claudePlan', path: NEW, act: [...NEW_BOT_ANTHROPIC], extra: ['390-dark'] },
  { name: 'new-bot-claude-plan-helpers', state: 'claudePlan', path: NEW, act: [...NEW_BOT_ANTHROPIC, { click: 'role=dialog >> text=Use your Claude plan' }, { waitFor: 'text=Its helpers can use your Claude plan' }], extra: ['390-dark'] },
  { name: 'new-bot-many-models', state: 'manyModels', path: NEW, act: [{ click: 'role=button[name="Change model"]' }, { waitFor: 'role=option[name=/Hoody Free/]' }] },
  // Create pressed while the computer's models are still being read (a computer just made): Create shows it is busy, the Model
  // row says what it waits on, and the Bot is created by itself once the read settles.
  { name: 'new-bot-model-waiting', state: 'modelsSlow', path: NEW, act: [{ click: 'role=button[name="Create Bot"]' }, { waitFor: 'text=Your Bot is created as soon as' }], extra: ['390-dark'] },
  // The computer's model read failed: Create says the check failed, with its details, Try again and Use it anyway.
  { name: 'new-bot-model-cant-check', state: 'modelsDown', path: NEW, act: [{ waitFor: "text=Can't tell" }, { click: 'role=button[name="Create Bot"]' }, { waitFor: "text=Couldn't check which models" }], extra: ['390-dark'] },
  // The starting model is gone from the computer, so Create names it and asks for another.
  { name: 'new-bot-model-gone', state: 'noModels', path: NEW, act: [{ click: 'role=button[name="Create Bot"]' }, { waitFor: 'text=is no longer on' }] },
  // The kit ComputerPicker open (place city · server, realm chip, search).
  { name: 'new-bot-picker', path: NEW, act: [{ click: 'role=dialog[name="New Bot"] >> role=button[name=/Computer/]' }, { waitFor: 'role=searchbox[name="Find a computer"]' }] },
  { name: 'new-bot-link', path: `${NEW}`, click: LINK_ON },
  { name: 'new-bot-maybe', state: 'newBotUnknown', path: NEW, click: 'Create Bot' },
  // The agent mints a link and its secret only when one is asked for (POST /bots link): the done screen with one, and without.
  // Public link on, "Suggest another address" pressed: the line holds the new one.
  { name: 'new-bot-link-other', state: 'noLinkNames', path: NEW, click: LINK_ON, act: [{ click: 'role=button[name="Suggest another address"]' }, { waitFor: 'text=sleek-teal-otter-9gcu2' }], extra: ['390-dark'] },
  { name: 'new-bot-done', path: NEW, click: LINK_ON, act: [{ click: 'Create Bot' }] },
  { name: 'new-bot-done-nolink', state: 'newBotNoLink', path: NEW, click: 'Create Bot' },
  { name: 'new-bot-key-lost', state: 'newBotKeyLost', path: NEW, click: LINK_ON, act: [{ click: 'Create Bot' }] },
  { name: 'new-bot-name-taken', state: 'newBotNameTaken', path: NEW, click: LINK_ON, act: [{ click: 'Create Bot' }] },
  { name: 'new-bot-failed', state: 'newBotFailed', path: NEW, click: 'Create Bot' },
  // The ready-made Bots: the list, found and not found, one kind, and as it is on live while none is measured.
  { name: 'ready-list', path: '/ready', waitForText: 'Finished Bots by Hoody', extra: ['390-dark'] },
  { name: 'ready-search', path: '/ready?q=invoice' },
  { name: 'ready-search-none', path: '/ready?q=dishwasher', waitForText: 'No ready-made Bot fits' },
  { name: 'ready-kind', path: '/ready?kind=office_and_papers' },
  { name: 'ready-nothing', state: 'readyNothing', path: '/ready', waitForText: 'No ready-made Bots yet' },
  // One of them: a question, none and asks before repairs, two computers, takes any file, and one that is not there.
  { name: 'ready-site-guard', path: '/ready/hoody/site-guard', extra: ['390-dark'] },
  { name: 'ready-server-caretaker', path: '/ready/hoody/server-caretaker' },
  { name: 'ready-backup-keeper', path: '/ready/hoody/backup-keeper' },
  { name: 'ready-paper-clerk', path: '/ready/hoody/paper-clerk' },
  { name: 'ready-details', path: '/ready/hoody/site-guard', act: [{ click: 'role=button[name="Instructions"]' }, { waitFor: 'text=You are Site Guard' }] },
  { name: 'ready-not-there', path: '/ready/hoody/nobody', waitForText: 'does not exist' },
  // Add: the form, then every way it can end.
  { name: 'ready-add', path: ADD, act: [{ waitFor: 'role=button[name="Change model"]' }], extra: ['390-dark'] },
  { name: 'ready-add-proposed', state: 'readyProposed', path: ADD, act: [{ waitFor: 'text=The model proposed for this Bot' }] },
  { name: 'ready-add-two-computers', path: '/ready/hoody/backup-keeper?drawer=add', act: [{ waitFor: 'text=It needs 2 computers.' }] },
  { name: 'ready-add-alone', state: 'readyAlone', path: '/ready/hoody/backup-keeper?drawer=add', act: [{ waitFor: 'text=It needs a second computer' }], extra: ['390-dark'] },
  { name: 'ready-add-field-error', path: ADD, act: [{ fill: 'role=textbox[name=/^Which website/]', text: 'my app' }, { click: 'role=dialog >> role=button[name="Add"]' }, { waitFor: 'text=Enter a full web address' }] },
  { name: 'ready-add-working', state: 'readyWorking', path: ADD, act: added({ waitFor: 'text=Make the Bot' }) },
  { name: 'ready-add-unsure', state: 'readyUnsure', path: ADD, act: added({ waitFor: 'text=One step got no answer' }) },
  { name: 'ready-add-refused', state: 'readyRefused', path: ADD, act: added({ waitFor: 'text=Enter a full web address' }) },
  { name: 'ready-add-folder', state: 'readyFolder', path: ADD, act: added({ waitFor: 'text=A folder of this name is there already' }) },
  { name: 'ready-add-agent-old', state: 'readyAgentOld', path: ADD, act: added({ waitFor: 'text=is too old for this' }) },
  { name: 'ready-add-signed-out', state: 'readySignedOut', path: ADD, act: added({ waitFor: 'text=Sign in to your agent first' }), extra: ['390-dark'] },
  { name: 'ready-add-no-bot', state: 'readyNoBot', path: ADD, act: added({ waitFor: 'text=the Bot is not made yet' }) },
  { name: 'ready-add-half', state: 'readyHalf', path: ADD, act: added({ waitFor: 'text=Still missing' }) },
  { name: 'ready-add-unchecked', state: 'readyUnchecked', path: ADD, act: added({ waitFor: 'text=The computer did not answer at the end' }) },
  { name: 'ready-add-message-not-sent', state: 'readyNotSent', path: ADD, act: added({ waitFor: 'text=Still missing: the first message' }) },
  { name: 'ready-add-message-maybe', state: 'readyMaybeSent', path: ADD, act: added({ waitFor: 'text=It is not certain that its first message arrived' }) },
  { name: 'ready-add-message-look', state: 'readyMaybeStill', path: ADD, act: added({ click: 'role=button[name="Go on"]' }, { waitFor: 'text=Look into the chat' }) },
  { name: 'ready-add-resting', state: 'readyResting', path: ADD, act: added({ waitFor: 'text=A Bot of another account already has this name' }) },
  { name: 'ready-add-done', path: ADD, act: added({ waitFor: 'text=Site Guard is ready' }) },
  { name: 'ready-add-no-program', state: 'readyNoProgram', path: ADD, act: added({ waitFor: 'text=does not have: pdftotext' }) },
] satisfies Shots;
