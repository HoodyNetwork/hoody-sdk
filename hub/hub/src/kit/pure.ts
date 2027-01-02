// @kit/pure: kit functions and constants whose whole import closure is free of CSS, React Aria,
// react-dom, the router and browser globals, so the terminal Hub can import them. A name joins only when
// kit/entries.closure.test.ts passes with it; its list there is the membership. Pages import it as '@kit/pure'.
export { makeT } from './strings';
export { hubDir, hubLocale } from './lang';
export { cityAndCountry, placeBeside, placeLine } from './purchase/placeWords';
export { bytesToGb, bytesToMemoryGb, countryFlag, formatAge, formatDate, formatDateTime, formatDateTimeUtc, formatDay, formatMemory, formatMoment, formatNumber, formatPercent, formatRelative, formatStorage, formatTime } from './format';
export { matchesSearch } from './data/DataTableViewLogic';
export { codeLangOfPath } from './data/codeLang';
export { maskId } from './data/Ids.pure';
export { agentLogin, agentSignedOut } from './agent';
// The chat title rule (kit/ask.pure.ts), for pages/ai/parts/chats.logic.ts: the AI list titles a chat as the Board's picker and Recent do.
export { chatTitle } from './ask.pure';
// The usage rollup parser (kit/agent/usage.ts, no imports), for pages/ai/logic.ts spendTable.
export { rollupOf } from './agent/usage';
export { ipDetailsFrom, type IpDetails } from './data/ipDetails';
export { platformHosts, platformText, type PlatformHosts } from './widgets/platformText';
export { normalizeHexColor } from './forms/hexColor';
// A Bot's block picture by its name (kit/botShape.ts, no imports): the Bots page and the Feed draw the same one.
export { botShape } from './botShape';
// The type-or-browse path rule: a page that maps PathField's text to a path reads "outside" the same way.
export { pathSplit } from './forms/pathPick';
// An agent's timer that runs once: what its entry and its own file say (Schedules, the approval card).
export { onceByClock, onceState, onceTime, onceTimer, type OnceState } from './onceTimer';
// A repeating one whose cron line can name more times than it has: what the agent or its own file says (Schedules, a computer's Overview).
export { lineHolds, ownRun, ruleOf, timerConfOf, timerFileAsk, timerSaysOf, unsureTimer, type TimerSays } from './repeatTimer';
// The cron preset model: the Schedules editor and a script's schedule read the same functions.
// A schedule in words, for every page: the rhythm, on the reader's clock.
export { cronText, type CronClock } from './cronWords';
export { cronFits } from './cron';
export { EVERY as CRON_EVERY, nextRuns as cronNextRuns, recognise as cronRecognise, toExpr as cronToExpr, type CronField, type Kit as CronKit, type Preset as CronPreset, type Preview as CronPreview } from './cron';
export { initial as voiceInitial, step as voiceStep, pendingOf as voicePendingOf, restorePending as voiceRestorePending, NOTE_TTL_MS as VOICE_NOTE_TTL_MS, NOTES_CAP as VOICE_NOTES_CAP, type Effect as VoiceEffect, type MaybeSent, type Mode as VoiceMode, type PendingIdentity, type VoiceEvent, type VoiceState } from './voice/machine';
// Bots voice: the voice socket's frame codec (kit/voice/wire.ts, no imports), for pages/bots/voice/session.ts.
export { connectQuery as voiceConnectQuery, decodeOutputAudio as voiceDecodeOutputAudio, encodeClientFrame as voiceEncodeClientFrame, encodeInputAudio as voiceEncodeInputAudio, parseServerFrame as voiceParseServerFrame } from './voice/wire';
// The API's text cleaning and its size rules on the stored text (kit/data/apiText.ts, no imports), for the Support
// message forms and the abuse notice reply: one copy of the rule the API applies to both.
export { cleanOnce, cleanText, cleanedBodySize, MAX_CLEAN_PASSES, textSize } from './data/apiText';
// The email address shape check, the address cut and the room left (kit/forms/AddressListField.pure.ts, no imports), for
// the mail page's logic: Send waits while any address is invalid, as AddressListField marks them.
export { addressRoom, isMailAddress, splitAddresses } from './forms/AddressListField.pure';
// Whether a two-key jump waits for its letter (kit/jumpWait.ts, no imports), for pages/files/folderKeys.ts.
export { jumpTakes } from './jumpWait';
// The address of the Logs page (kit/path/logs.pure.ts, no imports), for pages/logs/links.ts, which hands it on, and pages/home/logic.ts.
export { logsAddress, logsLinkFor, type LogsLinkOptions } from './path/logs.pure';
