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
  { name: 'read-stopped', state: 'readStopped', path: '?computer=c-atlas' },
  { name: 'read-starting', state: 'readStarting' },
  { name: 'read-attention', state: 'readAttention' },
  { name: 'read-address', state: 'readAddress' },
  { name: 'read-signed-out', state: 'readSignedOut' },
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
  { name: 'row-menu', path: '', click: "role=button[name='Row actions'] >> nth=2" },
  // The Bot: header, waiting card, tabs
  { name: 'bot-waiting-approve', state: 'waitingApprove', path: bot() },
  { name: 'bot-waiting-answer', state: 'waitingAnswer', path: bot() },
  // The frame is the recovery prompt after the press, never the untouched card: it waits for the prompt.
  { name: 'bot-gate-recovery', state: 'gateRecovery', path: bot(), act: [{ click: 'role=button[name=/^Allow once/]' }, { waitFor: 'text=may have gone through' }] },
  { name: 'bot-idle', state: 'idle', path: bot() },
  { name: 'bot-working', state: 'working', path: bot() },
  { name: 'bot-paused', state: 'paused', path: bot() },
  { name: 'bot-needs-key', state: 'needsKey', path: bot() },
  { name: 'bot-auto-approve', state: 'autoApprove', path: bot() },
  // A Chief-like conversation in markdown (paragraphs, lists, code, a hidden key, HTML-looking text, Arabic).
  { name: 'bot-markdown', state: 'markdown', path: bot(), waitForText: 'Here is yesterday', act: [{ hover: 'text=Can you sum up' }] },
  // One busy turn as it is read: choices, a task update, a one-word reply, a report, a summary with headings and a table, a
  // chat app's message, and the next approval at the end. The column's one start edge and the space between turns.
  { name: 'bot-rhythm', state: 'rhythm', path: bot(), waitForText: 'Starting both now', extra: ['390-dark'] },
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
  { name: 'link-give', state: 'noLink', path: bot('&tab=link&drawer=link') },
  // A first link made now: the drawer gives way to the Link and keys tab, New key has the keyboard.
  { name: 'link-first-key', state: 'noKeys', path: bot('&drawer=link'), act: [{ click: 'role=button[name="Create link"]' }, { waitFor: 'css=[data-keys-block]' }] },
  { name: 'link-limits', state: 'idle', path: bot('&tab=link&drawer=linkset') },
  { name: 'link-repoint', state: 'idle', path: bot('&tab=link&drawer=repoint') },
  { name: 'key-new', state: 'idle', path: bot('&tab=link&drawer=key') },
  { name: 'key-new-myip', state: 'idle', path: bot('&tab=link&drawer=key'), act: [{ click: 'role=button[name="Add my IP"]' }, { waitFor: 'Added' }] },
  { name: 'key-edit', state: 'idle', path: bot('&tab=link&drawer=key:k1a2b3c4d5e6') },
  { name: 'key-secret', state: 'idle', path: bot('&tab=link&drawer=key'), click: 'Make key' },
  // Save as HTML with the new key, under its codes (web only: a terminal saves no file, so the hover makes it no terminal case).
  { name: 'key-save-html', state: 'idle', path: bot('&tab=link&drawer=key'), click: 'Make key', act: [{ hover: 'role=button[name="Save as HTML with this key"]' }], extra: ['390-dark'] },
  { name: 'link-panic', state: 'idle', path: bot('&tab=link'), act: [{ click: 'css=#bot-link-addresses >> role=button[name="More actions"]' }, { click: 'role=menuitem[name=/Panic: turn the link off/]' }] },
  { name: 'link-door', state: 'idle', path: bot('&tab=link'), act: [{ click: 'css=#bot-link-addresses >> role=row[name=/OpenAI-compatible/] >> role=button[name="Row actions"]' }, { click: 'role=menuitem[name=/How to use the OpenAI-compatible address/]' }] },
  { name: 'link-qr', state: 'idle', path: bot('&tab=link'), act: [{ click: 'css=#bot-link-addresses >> role=row[name=/Chat page/] >> role=button[name="Row actions"]' }, { click: 'role=menuitem[name=/How to use the Chat page address/]' }, { click: 'role=dialog >> role=button[name=/QR/i]' }] },
  // The chat page row's menu: Save as HTML right after Open the chat page (web only, as key-save-html).
  { name: 'link-save-html', state: 'idle', path: bot('&tab=link'), act: [{ click: 'css=#bot-link-addresses >> role=row[name=/Chat page/] >> role=button[name="Row actions"]' }, { hover: 'role=menuitem[name=/^Save as HTML/]' }], extra: ['390-dark'] },
  // Chat apps
  { name: 'apps', state: 'idle', path: bot('&tab=apps') },
  { name: 'apps-none', state: 'noChannels', path: bot('&tab=apps') },
  { name: 'apps-paused', state: 'channelsPaused', path: bot('&tab=apps') },
  { name: 'apps-add', state: 'idle', path: bot('&tab=apps&app=new') },
  // Invites allowed (pairing policy): the invite button is enabled, so this shot fails on the owner-only state.
  { name: 'apps-people', state: 'channelPairing', path: bot('&tab=apps&app=ch-tg'), act: [...appSection('People'), { waitFor: 'text=Ana' }, { waitFor: 'role=button[name="Create invite code"][disabled=false]' }] },
  { name: 'apps-people-add', state: 'idle', path: bot('&tab=apps&app=ch-tg'), act: [...appSection('People'), { click: 'role=button[name="Add a person"]' }, { waitFor: 'text=Add person' }] },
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
  { name: 'apps-home-missing-settings', state: 'channelHomeMissing', path: bot('&tab=apps&app=ch-tg'), act: [{ click: 'role=button[name="Settings"]' }, { waitFor: 'text=There is no home chat' }, { hover: 'text=There is no home chat' }] },
  // Work
  { name: 'work', state: 'working', path: bot('&tab=work') },
  // Settings
  { name: 'settings-model', state: 'idle', path: bot('&settings=model') },
  // The catalogue read is slow (20 s): the wait shows only the Agent's default and the held model, then the real list replaces it.
  { name: 'settings-model-loading', state: 'modelsSlow', path: bot('&settings=model'), waitForText: 'Checking models' },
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
  { name: 'file-document-chip', state: 'botFileDocument', path: bot(), act: [{ waitFor: 'role=button[name="Download orders.csv"]' }] },
  { name: 'file-expired-card', state: 'botFileExpired', path: bot(), waitForText: 'File expired' },
  // A conversation started before the lead had file tools: no attach, and the composer says a restart turns files on.
  { name: 'file-legacy-composer', state: 'botFilesLegacy', path: bot(), waitForText: 'Restarting the conversation turns them on' },
  // A file the Bot shared whose delivery could not be confirmed.
  { name: 'file-delivery-unconfirmed', state: 'botFileDeliveryUnknown', path: bot(), waitForText: 'File not confirmed' },
  { name: 'settings-files', state: 'botFiles', path: bot('&settings=files'), act: [{ waitFor: 'role=switch[name="Accept any file type from me"]' }] },
  { name: 'settings-voice', state: 'idle', path: bot('&settings=voice') },
  { name: 'settings-advanced', state: 'idle', path: bot('&settings=advanced') },
  // What each kind of helper runs on, Routing per task, the agents a task may name, Claude Code's model.
  { name: 'settings-helpers', state: 'workersRouting', path: bot('&settings=workers') },
  { name: 'settings-helpers-llm', state: 'idle', path: bot('&settings=workers') },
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
  { name: 'new-bot-done', path: NEW, click: LINK_ON, act: [{ click: 'Create Bot' }] },
  { name: 'new-bot-done-nolink', state: 'newBotNoLink', path: NEW, click: 'Create Bot' },
  { name: 'new-bot-key-lost', state: 'newBotKeyLost', path: NEW, click: LINK_ON, act: [{ click: 'Create Bot' }] },
  { name: 'new-bot-name-taken', state: 'newBotNameTaken', path: NEW, click: LINK_ON, act: [{ click: 'Create Bot' }] },
  { name: 'new-bot-failed', state: 'newBotFailed', path: NEW, click: 'Create Bot' },
] satisfies Shots;
