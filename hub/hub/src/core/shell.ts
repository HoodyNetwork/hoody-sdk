// What the shell (and only the shell) imports from core: boot, sign-out, the realm and computer switchers,
// the notices it shows and the dev fixture mode. Pages import '@core' (index.ts) and never these.
export { initLive, bootLive, configureLifecycle, logout, onLifecycle, endTokenSession, signOutForgetting, signOutForgettingAsks, signOutHolds, type AsksDropped, type SignOutForget, type BootResult, type LifecycleEvent, type LifecycleConfig, type TokenPanel } from './lifecycle';
export type { HoldRef } from './change-store';
export { tokenInfo, checkTokenSession, type TokenInfo, type TokenNotice } from './token';
export {
  load as loadRealms, switchTo as switchRealm, beginSwitch, switchRevision, type SwitchOp, list as realmList, count as realmCount, displayName as realmName, tint as realmTint, setTint as setRealmTint,
  computerOutsideRealm, setAlias as setRealmAlias, shortId as realmShortId, onRealmNotice, onTeardown, PALETTE as REALM_PALETTE, type RealmNotice, type RealmColor,
} from './realm';
export { setTarget, setView, snapshot, subscribe, type Target, type CoreSnapshot } from './ctx';
export { setOtpPrompt, onPending, type OtpPrompt, type PendingNotice } from './api';
// Whether the change a lost answer's notice names is still open: the notice goes when it is settled.
export { changeOwner, isKeyOpen, subscribeChanges } from './changes';
export { useOtpPrompt, type OtpPromptState } from './otp';
export { startFixtureMode, FIXTURE_REALM, FIXTURE_TARGET } from './transport';
export { currentStage, type Stage, type StageClose } from './kit-io';
// The warned sign-out's script asks: what its warning lists, and a version to re-read on.
export { readScriptAsks, sameScriptAsk, useScriptAsksVersion, type ScriptAsk } from './script-asks';
// The bell: the notification summary poller and the bounded unread read behind browser alerts.
export { notificationSummary, onNotificationSummary, refreshNotificationSummary, readUnreadSince, type NotificationSummary, type NotificationRow, type UnreadSince } from './notifications';
// The announcement bars at the top of the shell: what to draw, closing one, and the views it counts.
export { announcements, announcementShown, announcementsSettled, closeAnnouncement, onAnnouncements, useAnnouncements, type Announcement, type AnnouncementLink, type BarKind, type CloseReason } from './announcements';
// Browser alerts and discovery hints: the notifications page and the shell's alert runner share one copy.
export {
  type AlertNotice, type BrowserEnv, type PlatformInfo, type WhyUnsupported, type AlertState, type AlertStatus, type HintKind, type SectionId, type Seen, type AlertPlan,
  type EnableResult, type AlertInfo, type ShowResult,
  platformOf, supportOf, alertStatus, firstHelp, TITLE_MAX, BODY_MAX, cleanAlertText, HINT_KINDS, SECTIONS, isHintKind, isSectionId, hintWanted, hintSection,
  MAX_SINGLE_ALERTS, SHOWN_RING, freshNotices, olderThanSeen, planAlerts, addShown,
  readEnv, getChoice, setChoice, readList, isBroken, flagBroken, clearBroken, currentStatus, enableAlerts, disableAlerts, showAlert, isAway,
} from './alerts';
export { containersRoute } from './computer';
// What a computer's own answers say about it: the shell has its list read again when the two disagree (shell/standingWatch.ts).
export { onComputerWord, type ComputerWord } from './computer-word';
// The passcode lock: the lock screen, the key gates, Lock now in the account menu and palette.
export { checkPasscode, isLocked, lockNow, lockSettings, lockView, useLocked, useLockVersion, MAX_TRIES, type CheckResult, type LockView } from './applock';
export { lockHost } from './applock-host';
export { forgetHere } from './lifecycle';
// The form for a computer that asks for a user name and password, and its quiet line (shell/ComputerLogin.tsx).
export { watchProgramLinks } from './login-door';
export { closeLogin, loginPutOff, putOffLogin, signIn as signInToComputer, useLoginPrompt, type LoginPrompt, type LoginTry } from './computer-login';
export { isOwnProjectNow, projectOwnerUnread } from './project-owner';
// The Bots badge: how many Bots of the shown realm wait for a person.
export { useBotsWaiting, useBotsWaitingRead, useBotsNeedingYou, useUnseenReports, type BotsWaitingRead } from './bots';
// The Bot alert: what waits on each computer's Bots, read on (slowly) while the page is hidden.
export { useBotWaits, AWAY_POLL_MS, type BotWaits } from './bots';
// The AI chats nobody is looking at: the observer the shell mounts once (chat-attention.ts).
export { useChatAttention } from './chat-attention';
// Whether this tab is shown: the watch on a starting computer asks nothing while it is hidden (shell/startingWatch.ts).
export { useVisible } from './chat-attention.web';
// A start that a page follows by itself waits while the person is busy: only the shell can tell (shell/personBusy.ts).
export { restartsWaitWhile } from './restart';
// The Hoody API's maintenance: the panel's one source (the status read), and the boot's wiring (web only).
export { checkMaintenance, maintenanceError, maintenanceSettled, maintenanceState, maintenanceTrigger, onMaintenance, setMaintenanceLift, useMaintenance, type MaintenanceState } from './maintenance';
export { setMaintenanceHandler } from './api';
// A person pressed or typed: what arrives in the next moments is drawn sooner than while nobody waits.
export { personActs, personCalls, personPresses } from './answersTogether';
// And so is what a computer's reads bring while it starts.
export { awaitComputers } from './server-refresh';
// The newer one-file Hub the standalone Hub's Hoody offers: the shell's notice reads it and drops it on Dismiss.
export { hubFileOffer, offerHubFile, type HubFileOffer } from './origin';
