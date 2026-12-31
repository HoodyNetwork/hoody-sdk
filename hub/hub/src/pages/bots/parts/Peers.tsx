// Other Bots: one Bot's permissions to ask, and be asked by, the owner's other Bots (Bot-to-Bot messaging). Messaging on or
// off (on restarts the Bot's conversation, said before the press; the setting and the restart are two outcomes), this Bot's
// key fingerprint, and the permissions both ways with the actions each state allows. Every step of a pairing, and its
// reads, run in the SDK helper (peers.sdk.ts through peers.data.ts); this part only shows them. No key secret is ever drawn
// or kept here.
import {
  AnatomySection,
  Band,
  Code,
  CopyField,
  Drawing,
  ConfirmDialog,
  DataTable,
  EmptyState,
  OutcomeBanner,
  SettingGroup,
  SettingRow,
  SettingSwitch,
  Stack,
  StatusPill,
  TextButton,
  createColumnHelper,
  useStrings,
  useDrawerParam,
  type ActionSpec,
  type RowActionEntry,
  type SectionState,
  artBotHello,
} from '@kit';
import { useSignInWords } from '@app/AgentSignIn';
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { useBotLink, useBots, type BotRow, type BotView, type Computer } from '../data';
import {
  allowLock,
  botRefOf,
  checkPeerAttempt,
  cleanOldCopy,
  clearPeerAttempt,
  hubShows,
  linkWaitsOf,
  ownerGateOf,
  pairLock,
  peerCanRetryResume,
  peerCheckable,
  peerLocked,
  peerNeedsResumeSetup,
  peerResumeTarget,
  peerRestartReadPending,
  peerRowReadPending,
  receiptOf,
  refreshPeers,
  runPeerAttempt,
  recoverPeerResume,
  useFeatureOff,
  useHalfEnds,
  usePeerAttempts,
  usePeerHolds,
  usePeers,
  useQuickReads,
  watchPeerAttempts,
  type PeerAttempt,
  type PeerAttemptKind,
  type PeerEnd,
} from '../peers.data';
import { PEER_TONE, SIGNED_OUT_REASON, pausedReason, peerChoices, peerRows, rowsWithLinkWaits, rowsWithWork, unavailableReason, type LinkWait, type PeerDirection, type PeerFailure, type PeerRow, type PeerStep } from '../peers.logic';
import { formatBotFingerprint } from '../peers.sdk';
import type { SignInStop } from '../peers.signin';
import { plainLine, scrubSecrets } from '../logic';
import { TooOldLine } from './AgentTooOld';
import { PeerAllowDrawer } from './PeersAllow';
import strings from './Peers.strings.en.json';
import { FACTS_IN_CELL } from './RowFacts';
import l from './link.module.css';

type T = ReturnType<typeof useStrings<typeof strings>>;

const RECOVERY_BLOCK = {
  reading: 'peers.act.reading',
  readFailed: 'peers.readFailed',
  gone: 'peers.err.permissionGone',
  held: 'peers.err.keyHeld',
  messagingOff: 'peers.err.messagingOff',
  changed: 'peers.err.identity',
  missing: 'peers.err.contactMissing',
  staleKey: 'peers.err.keyChanged',
  pending: 'peers.end.next.finish',
  unreachable: 'peers.err.unreachable',
  agentUpdate: 'peers.err.agentUpdate',
} as const;

/** Which Bot cannot use messaging, said without naming the side (`peers.err.unavailable*`). */
const UNAVAILABLE_KEYS = {
  fusion: 'peers.err.unavailableFusion',
  noComputer: 'peers.err.unavailableNoComputer',
  ownerUnknown: 'peers.err.unavailableOwnerUnknown',
  unsupportedBuild: 'peers.err.unavailableUnsupportedBuild',
  computerMismatch: 'peers.err.unavailableComputerMismatch',
  other: 'peers.err.unavailable',
} as const;

/** A missing or refused two-factor code, with what to press: Try again after a create that stopped (nothing exists),
 *  Resume after a Resume, otherwise Finish setup (the pair is there, half set up). */
function verifyKey(f: PeerFailure, at: { kind?: PeerAttemptKind; end?: PeerEnd | null }): Parameters<T>[0] {
  const rejected = f.reason === 'code_rejected';
  if (at.kind === 'resume') return rejected ? 'peers.err.verifyRejectedResume' : 'peers.err.verifyMissingResume';
  if (at.kind === 'allow' && (at.end === 'stopped' || at.end === 'failed')) return rejected ? 'peers.err.verifyRejectedRetry' : 'peers.err.verifyMissingRetry';
  return rejected ? 'peers.err.verifyRejected' : 'peers.err.verifyMissing';
}

/** The helper's error code → the page's words (`peers.err.*`). `at`: the change it ended (for the words of what to
 *  press next, and whether an old copy is there to remove), when there is one. */
export function peerErrorKey(f: PeerFailure, at: { kind?: PeerAttemptKind; end?: PeerEnd | null; next?: readonly string[] } = {}): Parameters<T>[0] {
  switch (f.code) {
    case 'AGENT_UPDATE_NEEDED':
      return 'peers.err.agentUpdate';
    case 'AGENT_UNREACHABLE':
      return f.reason === 'restriction_unknown' ? 'peers.err.restrictionUnknown' : 'peers.err.unreachable';
    case 'MESSAGING_OFF':
      return 'peers.err.messagingOff';
    case 'MESSAGING_UNAVAILABLE':
      return f.reason === SIGNED_OUT_REASON ? 'peers.err.unavailableSignedOut' : UNAVAILABLE_KEYS[unavailableReason(f.reason)];
    case 'PEER_CONFLICT':
      // An old copy of an earlier pair of the same Bots (no longer on the account): "Remove the old copy" cleans it.
      if (f.reason === 'other_pair' && at.next?.includes('cleanup')) return 'peers.err.conflictOld';
      return f.reason === 'other_pair' ? 'peers.err.conflictOther' : f.reason === 'full' ? 'peers.err.conflictFull' : f.reason === 'pair_mismatch' ? 'peers.err.conflictMismatch' : 'peers.err.changed';
    case 'BOT_NOT_FOUND':
    case 'BOT_CHANGED':
      return 'peers.err.botChanged';
    case 'IDENTITY_CHANGED':
      return 'peers.err.identity';
    case 'CONTACT_NOT_FOUND':
      return 'peers.err.contactMissing';
    case 'KEY_CHANGED':
      return 'peers.err.keyChanged';
    case 'SAME_COMPUTER':
    case 'SAME_BOT':
      return 'peers.err.sameComputer';
    case 'PAIR_EXISTS':
      return 'peers.err.exists';
    case 'PAIR_STATE':
      return f.reason === 'paused' ? 'peers.err.paused' : 'peers.err.changed';
    case 'PAIR_NOT_FOUND':
    case 'ACK_MISMATCH':
      return 'peers.err.changed';
    case 'OWNER_ONLY':
      return 'peers.err.notAllowed';
    case 'NOT_ALLOWED':
      return f.reason === 'bot_urls' ? 'peers.err.needLinkPermission' : f.reason === 'bot_peers' || f.reason === 'pair_or_link' ? 'peers.err.needPairPermission' : f.reason === 'agent' ? 'peers.err.agentRefused' : 'peers.err.notAllowed';
    case 'ACCOUNT_RESTRICTED':
      return 'peers.err.accountRestricted';
    case 'EMAIL_NOT_VERIFIED':
      return 'peers.err.emailNotVerified';
    case 'BOT_BUSY':
      return 'peers.err.botBusy';
    case 'SIGN_IN_AGAIN':
      return f.renewalUnanswered ? 'peers.err.renewalUnanswered' : 'peers.err.signIn';
    case 'UNSAFE_CLIENT':
      return 'peers.err.unsafe';
    case 'BOT_URL_UNUSABLE':
      if (f.reason === 'bot_url_off') return 'peers.err.answererLinkOff';
      return f.reason === 'asker' ? 'peers.err.askerLinkUnusable' : f.reason === 'answerer' ? 'peers.err.answererLinkUnusable' : 'peers.err.linkUnusable';
    case 'BOT_FROZEN':
      return 'peers.err.botFrozen';
    case 'COMPUTER_NOT_FOUND':
      return 'peers.err.computerNotFound';
    case 'COMPUTER_UNUSABLE':
      return f.reason === 'server_on_hold' ? 'peers.err.serverOnHold' : 'peers.err.computerUnusable';
    case 'BEING_DELETED':
      return 'peers.err.beingDeleted';
    case 'REALM_INVALID':
      return 'peers.err.realmInvalid';
    case 'PEER_LIMIT':
      return 'peers.err.limit';
    case 'LINK_LIMIT':
      return f.reason === 'hourly' ? 'peers.err.linkHourly' : 'peers.err.linkFull';
    case 'PAIR_THROTTLED':
      return 'peers.err.pairThrottled';
    case 'FEATURE_OFF':
      return 'peers.err.featureOff';
    case 'VERIFICATION_REQUIRED':
      return verifyKey(f, at);
    case 'RATE_LIMITED':
      return f.reason === 'two_factor' ? 'peers.err.twoFactorLimited' : 'peers.err.rateLimited';
    case 'REQUEST_FAILED':
      return f.reason === 'key_held' ? 'peers.err.keyHeld' : 'peers.err.failed';
    case 'INVALID_INPUT':
      // A Bot the Hoody API refused (create's answer keeps no field here): which Bot only when the helper knows.
      return f.reason === 'asker_link' ? 'peers.err.askerLink' : f.remoteCode === 'BOT_FIELD_INVALID' ? 'peers.err.checkBots' : 'peers.err.failed';
    default:
      return 'peers.err.failed';
  }
}

/** The error object the kit's outcome lines take: its Details name the code, never server text. */
export const peerError = (f: PeerFailure, kind: 'failed' | 'pending' = 'failed') => ({ outcome: kind, code: f.remoteCode ?? f.code, ...(f.status ? { status: f.status } : {}) });

/** A name from an agent or the list, drawn as outside text: scrubbed and cut to one line. */
export const shownName = (name: string): string => plainLine(scrubSecrets(name), 64);

/** A computer's name as shown, or the start of its id when the page does not list it. */
export const computerNameOf = (computers: readonly Computer[], id: string): string => shownName(computers.find((c) => c.id === id)?.name ?? '') || id.slice(0, 4);

interface Props {
  bot: BotView;
  botKey: string;
  /** Every Bot the page lists (the owner's Bots on the realm's running computers): the other side is picked from them. */
  bots: readonly BotRow[];
  computers: readonly Computer[];
}

const col = createColumnHelper<PeerRow>();

/** A row's first words: which way the permission goes, named by the other Bot. */
const whoOf = (t: T, r: PeerRow): string => t(r.direction === 'out' ? 'peers.dir.out' : 'peers.dir.in', { name: shownName(r.otherName) });

/** A row's second line: where a half-finished permission stopped, or the reason that goes with its state. */
function noteOf(t: T, r: PeerRow, botName: string): string {
  if (r.state === 'working') return r.step ? t('peers.working', { step: t(`peers.step.${r.step}`) }) : '';
  if (r.state === 'half_finished' && r.step) return t('peers.stoppedAt', { step: t(`peers.step.${r.step}`) });
  if (r.state === 'waiting_hosts' && !r.link) return t('peers.waitingHosts');
  if (r.reason === 'otherGone' || r.reason === 'otherOff') return t(`peers.reason.${r.reason}`, { name: shownName(r.otherName) });
  const reason = r.link ? t('peers.waitingLink') : r.reason ? t(`peers.reason.${r.reason}`) : '';
  const other = shownName(r.otherName);
  const pair = r.direction === 'out' ? { asker: botName, answerer: other } : { asker: other, answerer: botName };
  return [reason, sessionRestartWords(t, r.sessions, pair)].filter(Boolean).join(' ');
}

/** What may be done next, in words (the helper's own list). An old copy to remove, or a pause to resume, is said by the
 *  reason's own words. */
export const nextWords = (t: T, a: Pick<PeerAttempt, 'next'>): string =>
  a.next.includes('cleanup') || a.next.includes('resume') ? '' : a.next.includes('wait') ? t('peers.end.next.wait') : a.next.includes('finish') ? t('peers.end.next.finish') : '';

/** A finished pairing's heading, accounting for the link and the Bots' running conversations. */
export function pairedWords(t: T, a: Pick<PeerAttempt, 'sessions' | 'answererLinkOff'>, pair: { asker: string; answerer: string }): string {
  if (a.answererLinkOff) return t('peers.end.linkOffDone');
  const s = a.sessions;
  if (!s || (s.asker && s.answerer)) return t('peers.end.done', pair);
  if (!s.asker && !s.answerer) return t('peers.end.doneRestartBoth', pair);
  return t('peers.end.doneRestart', { ...pair, name: s.asker ? pair.answerer : pair.asker });
}

function sessionRestartWords(t: T, s: PeerAttempt['sessions'] | undefined, pair: { asker: string; answerer: string }): string {
  if (!s || (s.asker && s.answerer)) return '';
  return !s.asker && !s.answerer
    ? t('peers.end.linkOffRestartBoth')
    : t('peers.end.linkOffRestart', { name: s.asker ? pair.answerer : pair.asker });
}

export function linkOffWords(t: T, a: Pick<PeerAttempt, 'sessions'>, pair: { asker: string; answerer: string }): string {
  return [t('peers.end.answererLinkOff', { answerer: pair.answerer }), sessionRestartWords(t, a.sessions, pair)].filter(Boolean).join(' ');
}

/** A permission that is on, whose answering link does not work yet: being made ready, longer than usual, or failed. */
export const linkWaitWords = (t: T, a: Pick<PeerAttempt, 'linkWait'>, pair: { asker: string; answerer: string }): string =>
  t(a.linkWait === 'failed' ? 'peers.end.linkFailed' : a.linkWait === 'late' ? 'peers.end.linkLate' : 'peers.end.linkWaiting', pair);

/** Why turning messaging on stopped before anything was sent for it, with the way out. */
function signInStopWords(t: T, words: ReturnType<typeof useSignInWords>, why: SignInStop, computer: string): string {
  switch (why.kind) {
    case 'moved':
      return t('peers.msg.moved');
    case 'late':
      return t('peers.msg.readyLate', { computer });
    case 'unread':
      return t('peers.msg.agentUnread', { computer });
    case 'notAsked':
      return words('notSignedIn', computer);
    default:
      return words(why, computer);
  }
}

/** The words of a change that ended applied. */
function doneWords(t: T, a: PeerAttempt, pair: { asker: string; answerer: string }, botName: string): string {
  switch (a.kind) {
    case 'pause':
      return t('peers.end.paused', pair);
    case 'resume':
      if (!a.sessions) return t('peers.end.resumedNeedsRestart');
      if (a.answererLinkOff) return pairedWords(t, a, pair);
      const restart = sessionRestartWords(t, a.sessions, pair);
      return restart ? `${t('peers.end.resumedNeedsRestart')} ${restart}` : t('peers.end.resumed', pair);
    case 'remove':
      return t('peers.end.removed', pair);
    case 'messagingOff':
      return t('peers.msg.turnedOff', { name: botName });
    default:
      return pairedWords(t, a, pair);
  }
}

/** `restart`, `turnOn`: the question behind Restart now and Turn on messaging, while this Bot can take it. */
interface NoticeProps { t: T; botKey: string; botName: string; computer: string; featureOff: boolean; restart: NoticeStep | null; turnOn: NoticeStep | null }
interface NoticeStep { onPress: () => void; blocked: string | undefined }

/** One change's notice, on the page of every Bot it touches, until it is closed: what it did, what may have gone through
 *  (Check again reads it), what is still being applied, and what a remove left on a Bot's computer (Retry cleanup). */
function AttemptNotice({ t, a, botKey, botName, computer, restart, turnOn, featureOff }: NoticeProps & { a: PeerAttempt }) {
  const resumeDescription = useId();
  const signInWords = useSignInWords();
  if (a.running) {
    // Turning messaging on can take a minute here, so it says what it is doing.
    const at = a.signIn?.phase;
    return at === 'signingIn' || at === 'readying' ? (
      <Band size="table" /* noDetails: under way, not a failure */ tone="neutral">{t(at === 'signingIn' ? 'peers.msg.signingIn' : 'peers.msg.readying', { computer })}</Band>
    ) : null;
  }
  const pair = { asker: shownName(a.askerName), answerer: shownName(a.answererName) };
  const dismiss = () => clearPeerAttempt(a.id);
  const check = () => void checkPeerAttempt(a.id, botKey);
  const checkButton = (label: 'peers.act.check' | 'peers.act.retryCleanup' = 'peers.act.check') => (
    <TextButton busy={a.checking} onPress={check}>
      {t(label)}
    </TextButton>
  );
  const step = a.step ? t(`peers.step.${a.step}`) : '';
  const m = a.messaging;
  const outgoing = (a.asker?.key ?? a.origin) === botKey;
  const resumeFor = a.kind === 'resume'
    ? t(outgoing ? 'peers.end.resumeFor.out' : 'peers.end.resumeFor.in', { name: outgoing ? pair.answerer : pair.asker })
    : '';
  const named = (words: string) => resumeFor ? `${resumeFor} ${words}` : words;
  const changing = peerLocked(a.lock) || (a.asker !== null && a.answerer !== null && peerLocked(allowLock(a.asker.key, a.answerer.key)));
  const reading = a.pairId !== null && peerRowReadPending(botKey, a.pairId);
  const recovery = peerCanRetryResume(a) ? 'resume' : peerNeedsResumeSetup(a) ? 'finish' : null;
  const target = recovery ? peerResumeTarget(a, botKey, recovery) : undefined;
  const block = target && 'blocked' in target ? target : undefined;
  let blockWords: string | undefined;
  if (block && block.blocked !== 'done') {
    if (block.blocked === 'paused') {
      const pause = t(`peers.reason.${pausedReason(block.view.pair.paused_reason)}`);
      blockWords = recovery === 'finish' && block.view.actions.includes('resume') ? `${pause} ${t('peers.end.next.resume')}` : pause;
    } else if (block.blocked === 'botGone') {
      const self = outgoing ? 'asker' : 'answerer';
      blockWords = block.view[self].contact === 'bot_gone'
        ? t('peers.reason.thisGone')
        : t('peers.reason.otherGone', { name: outgoing ? pair.answerer : pair.asker });
    } else {
      blockWords = t(RECOVERY_BLOCK[block.blocked]);
    }
  }
  const recoveryWhy = featureOff ? t('peers.act.notYet') : changing ? t('peers.act.wait')
    : a.checking || (reading && block?.blocked !== 'readFailed') ? t('peers.act.reading')
    : blockWords;
  const recoveryButton = recovery && (reading || block?.blocked !== 'done') ? (
    <TextButton aria-describedby={resumeDescription} onPress={() => recoverPeerResume(a.id, botKey, recovery)}
      {...(recoveryWhy ? { isDisabled: true, disabledReason: recoveryWhy } : {})}>{t(`peers.act.${recovery}`)}</TextButton>
  ) : undefined;
  const recoveryActions = <>
    {a.kind === 'resume' && (a.checking || peerCheckable(a, botKey)) ? checkButton() : null}
    {recoveryButton}
  </>;

  // Signed in by this change, and messaging still off: both are said, and only what is left is offered.
  const onlyOn = a.signedIn && turnOn !== null ? (
    <TextButton onPress={turnOn.onPress} {...(turnOn.blocked ? { isDisabled: true, disabledReason: turnOn.blocked } : {})}>
      {t('peers.msg.onlyOn')}
    </TextButton>
  ) : undefined;

  let main: ReactNode = null;
  if (a.signIn?.phase === 'stopped') {
    const why = a.signIn.why;
    main = <OutcomeBanner kind={why.kind === 'refused' && why.reason === 'cancelled' ? 'not_sent' : 'failed'} title={t(a.signedIn ? 'peers.msg.signedInNotOn' : 'peers.msg.notOn')} body={signInStopWords(t, signInWords, why, computer)} /* noDetails: the sign-in resolves a fixed result, never a rejection */ attempt={a} actions={onlyOn} onDismiss={dismiss} />;
  } else if (a.end === 'unknown') {
    const known = m?.setting === 'done' ? t('peers.msg.restartMaybe', { name: botName }) : step ? t('peers.maybe.knownAt', { step }) : t('peers.maybe.known');
    main = (
      <OutcomeBanner
        kind="pending"
        known={named(known)}
        checkLine={t(a.kind === 'remove' ? 'peers.maybe.checkRemove' : 'peers.maybe.check')}
        stopLine={t('peers.maybe.stop')}
        attempt={a}
        error={a.failure ? peerError(a.failure, 'pending') : { outcome: 'pending' }}
        checking={a.checking}
        onCheck={check}
        onDismiss={dismiss}
      />
    );
  } else if (m?.setting === 'done' && (a.kind === 'messagingOn' || a.kind === 'restart')) {
    // The setting took; the restart is its own outcome.
    const words = m.restart === 'done' ? t('peers.msg.restarted', { name: botName }) : m.restart === 'none' ? t('peers.msg.helpOn') : t('peers.msg.restartFailed', { name: botName });
    main = (
      <Band
        size="table"
        /* noDetails: the setting took; a restart that did not is said in words, with Restart now */
        tone="neutral"
        onDismiss={dismiss}
        actions={
          m.restart === 'done' || m.restart === 'none' || restart === null ? undefined : (
            <TextButton onPress={restart.onPress} {...(restart.blocked ? { isDisabled: true, disabledReason: restart.blocked } : {})}>
              {t('peers.msg.restartNow')}
            </TextButton>
          )
        }
      >
        {words}
      </Band>
    );
  } else if (a.end === 'done') {
    main = (
      <Band size="table" /* noDetails: what the change did, in words */ tone="neutral" onDismiss={dismiss}>
        {named(doneWords(t, a, pair, botName))}
        {a.answererLinkOff ? ` ${linkOffWords(t, a, pair)}` : null}
      </Band>
    );
  } else if (a.end === 'applying') {
    main = (
      <Band size="table" /* noDetails: applied on the account, still reaching Hoody's servers; not a failure */ tone="neutral" actions={checkButton()} onDismiss={dismiss}>
        {t(a.kind === 'remove' ? 'peers.end.removeApplying' : 'peers.end.pauseApplying', pair)}
      </Band>
    );
  } else if (a.end === 'linking') {
    main = (
      <Band size="table" /* noDetails: the link's address state, said in words; not a failed request */ tone={a.linkWait === 'pending' ? 'neutral' : 'warn'} actions={checkButton()} onDismiss={dismiss}>
        {linkWaitWords(t, a, pair)}
      </Band>
    );
  } else if (a.end === 'waiting') {
    const words = a.kind === 'resume'
      ? named(t(a.failure?.reason === 'key_held' ? 'peers.err.keyHeld' : 'peers.end.waitHosts'))
      : [t('peers.end.waitHosts'), t('peers.end.next.wait')].join(' ');
    main = (
      <Band size="table" /* noDetails: switched on or temporarily held while waiting for hosts */ tone="neutral" actions={checkButton()} onDismiss={dismiss}>
        {words}
      </Band>
    );
  } else if (a.end === 'half') {
    const reason = a.failure && a.side && a.kind === 'resume' && a.failure.code === 'BOT_NOT_FOUND'
      ? t('peers.reason.otherGone', { name: pair[a.side] })
      : a.failure && a.side && a.kind === 'resume' && a.failure.code === 'MESSAGING_OFF'
        ? t('peers.otherOff', { name: pair[a.side] })
        : a.failure ? t(peerErrorKey(a.failure, a)) : '';
    const next = a.kind === 'resume'
      ? recovery === 'resume' && !recoveryWhy ? t('peers.end.next.resume') : ''
      : nextWords(t, a);
    const words = [t('peers.end.half', { step: step || t('peers.step.activate_pair') }), reason, a.oldCopyGone ? t('peers.end.oldCopyGone') : '', next].filter(Boolean).join(' ');
    main = (
      <Band
        size="table"
        tone="warn"
        error={a.failure ? peerError(a.failure) : undefined}
        /* noDetails: a read found it half set up; no refusal came with it */ onDismiss={dismiss}
        actions={a.oldCopy ? <CleanOldCopy t={t} a={a} /> : a.kind === 'resume' ? recoveryActions : undefined}
      >
        {named(words)}
      </Band>
    );
  } else if (a.end === 'stopped') {
    const title = named(t(a.kind === 'allow' ? 'peers.end.stopped' : 'peers.end.nothingChanged'));
    const body = a.failure ? [t(peerErrorKey(a.failure, a)), step ? t('peers.end.at', { step }) : ''].filter((w) => w !== '').join(' ') : null;
    main = <OutcomeBanner kind="failed" title={title} body={body} error={a.failure ? peerError(a.failure) : undefined} /* noDetails: a fresh read showed nothing changed */ attempt={a} actions={a.kind === 'resume' ? recoveryActions : undefined} onDismiss={dismiss} />;
  } else if (a.end === 'failed') {
    const body = a.failure && a.failure.status !== 0 ? t(peerErrorKey(a.failure, a)) : t('peers.notApplied');
    main = <OutcomeBanner kind="failed" {...(a.signedIn ? { title: t('peers.msg.signedInNotOn') } : {})} body={named(body)} error={a.failure ? peerError(a.failure) : undefined} /* noDetails: a fresh read showed it did not apply */ attempt={a} actions={onlyOn} onDismiss={dismiss} />;
  }

  // A remove's cleanup: each Bot whose computer did not confirm its copy is gone, by name, with Retry cleanup.
  const c = a.kind === 'remove' ? a.cleanup : null;
  const left = c ? ([c.asker === 'left' ? pair.asker : null, c.answerer === 'left' ? pair.answerer : null].filter((n): n is string => n !== null)) : [];
  return (
    <>
      {recoveryButton ? <span id={resumeDescription} hidden>{resumeFor}</span> : null}
      {main}
      {left.map((name) => (
        <Band key={name} size="table" /* noDetails: the permission is removed; a computer that did not answer is said in words */ tone="neutral" actions={peerCheckable(a) ? checkButton('peers.act.retryCleanup') : undefined}>
          {t('peers.cleanup.left', { name })}
        </Band>
      ))}
    </>
  );
}

/** Remove the old copy: cleans an old pair's contacts that stopped a pairing (then Finish setup sets it up). */
export const CleanOldCopy = ({ t, a }: { t: T; a: PeerAttempt }) => (
  <TextButton busy={a.checking} onPress={() => void cleanOldCopy(a.id)}>
    {t('peers.act.removeOldCopy')}
  </TextButton>
);

/** Every change's notice, oldest first. */
function AttemptNotices({ attempts, ...rest }: NoticeProps & { attempts: readonly PeerAttempt[] }) {
  return (
    <>
      {attempts.map((a) => (
        <AttemptNotice key={a.id} a={a} {...rest} />
      ))}
    </>
  );
}

/** The section as the Bot's page mounts it: the page's own list of Bots (every running computer of the realm) is the
 *  choice of the other side. */
export function BotPeers({ bot, botKey, computers }: Omit<Props, 'bots'>) {
  const botsQ = useBots();
  // Per Bot: a window opened for one never stays open on another's page.
  return <PeersSection key={botKey} bot={bot} botKey={botKey} bots={botsQ.data ?? NO_BOTS} computers={computers} />;
}

const NO_BOTS: readonly BotRow[] = [];

/** `signIn`: the Bot's agent does not know its owner; true when this question says that the press signs it in, `shows` when
 *  it also says that the Hub then shows that computer. */
type Confirm = null | { kind: 'on'; uid: string; signIn?: boolean; shows?: boolean } | { kind: 'off' | 'restart'; uid: string } | { kind: 'remove'; row: PeerRow };

/** A messaging or restart confirmation that no longer fits: another Bot (uid) now, the setting already as asked, or
 *  messaging not available. */
function messagingConfirmStale(c: Confirm, m: { botUid: string; enabled: boolean } | null, unavailable: boolean, needsRestart: boolean): boolean {
  if (c === null || c.kind === 'remove') return false;
  if (unavailable || !m || m.botUid !== c.uid) return true;
  if (c.kind === 'on') return m.enabled;
  if (c.kind === 'off') return !m.enabled;
  return !needsRestart;
}

/** The pairs being set up now, with the step under way: by an Allow or a Finish that runs, or one that went through while the
 *  list on screen is still the one from before it (`unread`). The newest change of a pair counts. */
function workOf(attempts: readonly PeerAttempt[], rows: readonly PeerRow[], unread: (pairId: string) => boolean): Map<string, PeerStep | null> {
  const out = new Map<string, PeerStep | null>();
  for (const r of rows) {
    const a = attempts.findLast((x) => x.pairId === r.id || (x.kind === 'allow' && x.lock === allowLock(r.asker.key, r.answerer.key)));
    if (!a || (a.kind !== 'allow' && a.kind !== 'finish')) continue;
    if (a.running) out.set(r.id, a.current);
    else if ((a.end === 'done' || a.end === 'waiting' || a.end === 'linking') && unread(r.id)) out.set(r.id, null);
  }
  return out;
}

export function PeersSection({ bot, botKey, bots, computers }: Props) {
  const t = useStrings(strings);
  const signInWords = useSignInWords();
  const read = usePeers(botKey);
  const attempts = usePeerAttempts(botKey);
  const halfEnds = useHalfEnds();
  const featureOff = useFeatureOff();
  // This Bot's link with visitors off (a link pairing made for it starts that way): only the owner's Bots can ask it.
  const linkPrivate = useBotLink(botKey).link?.visitors === false;
  const [pairWindow, openPair, closePair] = useDrawerParam('win');
  const [question, freeze] = useState<{ address: string; value: NonNullable<Confirm> } | null>(null);
  const confirm = question && question.address === pairWindow ? question.value : null;
  if (question && question.address !== pairWindow) freeze(null);
  const setConfirm = (value: Confirm) => {
    if (!value) closePair();
    else openPair(value.kind === 'remove' ? `bot-peer-remove:${value.row.id}` : `bot-peer-${value.kind}`);
  };
  const direction: PeerDirection | null = pairWindow === 'bot-ask-in' ? 'in' : pairWindow === 'bot-ask-out' ? 'out' : null;

  const names = useMemo(() => new Map(bots.filter((b) => b.uid !== '').map((b) => [b.uid, b.name])), [bots]);
  const m = read.messaging;
  const uid = m?.botUid || bot.uid;
  const idMismatch = !!(bot.uid && m?.botUid && bot.uid !== m.botUid);
  // The waits and the work under way as text, so the rows stay the same objects while nothing about them changed.
  const linkWaits = JSON.stringify([...linkWaitsOf(attempts)]);
  const pairs = useMemo(() => rowsWithLinkWaits(peerRows(read.views ?? [], uid, names, halfEnds), new Map(JSON.parse(linkWaits) as [string, LinkWait][])), [read.views, uid, names, halfEnds, linkWaits]);
  const work = JSON.stringify([...workOf(attempts, pairs, (id) => peerRowReadPending(botKey, id))]);
  const rows = useMemo(() => rowsWithWork(pairs, new Map(JSON.parse(work) as [string, PeerStep | null][])), [pairs, work]);
  const holds = usePeerHolds(botKey, confirm?.kind === 'remove' ? confirm.row.id : null, read.views === null ? null : rows);
  const botBusy = holds.bot;
  const mErr = read.messagingError;
  const messagingReadFailed = m === null && mErr !== null && mErr.code !== 'MESSAGING_UNAVAILABLE' && mErr.code !== 'MESSAGING_OFF' && mErr.code !== 'FEATURE_OFF';
  const lErr = read.listError;
  // Messaging this Bot cannot use: refused with the reason, or reported by the agent's read (`unavailable`).
  const unavailableWhy = mErr?.code === 'MESSAGING_UNAVAILABLE' ? (mErr.reason ?? 'other') : (m?.unavailable ?? null);
  const self = botRefOf(botKey);
  const computer = computerNameOf(computers, self?.computerId ?? '');
  // An agent that does not know its owner: turning messaging on signs it in, or waits for it, so the switch stays usable.
  const gate = ownerGateOf(read);
  const canTurnOn = gate === 'signIn' || gate === 'getting';
  const unavailable = unavailableWhy === null || canTurnOn ? null
    : gate === 'shared' ? `${signInWords('notSignedIn', computer)} ${signInWords('shared', computer)}`
    : gate === 'account' ? signInWords('otherAccount', computer)
    : t(`peers.msg.unavailable.${unavailableReason(unavailableWhy)}`);
  const turningOn = attempts.some((a) => a.running && a.kind === 'messagingOn');
  // What the newest change of the switch has done already, while the read on screen is still the one from before it: what that
  // read says about the sign-in and the switch is over, and never comes back for a moment.
  const last = attempts.findLast((a) => a.origin === botKey && (a.kind === 'messagingOn' || a.kind === 'messagingOff'));
  const unread = last !== undefined && (last.running || peerRestartReadPending(botKey));
  const justOn = unread && last.kind === 'messagingOn' && last.messaging?.setting === 'done';
  const justOff = unread && last.kind === 'messagingOff' && last.end === 'done';
  const justSignedIn = unread && last.signedIn;
  const gateHelp = turningOn || justOn || justSignedIn || !canTurnOn ? null : t(gate === 'signIn' ? 'peers.msg.signedOut' : 'peers.msg.gettingReady', { computer });
  useQuickReads(gate === 'getting' && !botBusy, () => void refreshPeers(botKey));
  // What needs messaging on (Allow, the list, Restart now) waits for the read that says so; the switch says it at once.
  const on = m?.enabled === true && !justOff;
  const needsRestart = on && m?.active === false && bot.sessionId !== null;
  const startsLater = justOn ? last.messaging?.restart !== 'done' && last.messaging?.restart !== 'none' : needsRestart;

  // A confirmation is bound to what it was opened for: a Remove to its permission (gone from a fresh read: it closes and
  // sends nothing), a messaging or restart question to the Bot uid it was shown for and the setting it would change.
  const removeGone = holds.pairGone;
  const msgStale = messagingConfirmStale(confirm, m, (unavailableWhy !== null && !canTurnOn) || idMismatch, needsRestart);
  useEffect(() => {
    if (removeGone || msgStale) closePair();
  }, [removeGone, msgStale, closePair]);
  useEffect(() => {
    if (idMismatch && direction) closePair();
  }, [idMismatch, direction, closePair]);

  // Keep reading a change that is still reaching the servers, a Resume still waiting for its key, or a permission whose
  // answering link does not work yet.
  const watching = attempts.filter((a) => !a.running && (a.end === 'applying' || a.end === 'waiting' || a.end === 'linking') && a.kind !== 'remove').map((a) => a.id);
  const watchKey = watching.join(',');
  useEffect(() => (watchKey === '' ? undefined : watchPeerAttempts(watchKey.split(',').map(Number))), [watchKey]);

  const botName = shownName(bot.name);

  // ── What the section can show at all ──
  const unavailableNote =
    mErr?.code === 'AGENT_UPDATE_NEEDED' ? t('peers.capOff')
    : (lErr?.code === 'FEATURE_OFF' || mErr?.code === 'FEATURE_OFF') && !read.views?.length ? t('peers.featureOff')
    : mErr?.code === 'INVALID_INPUT' ? t('peers.msg.unavailable.other')
    : null;
  let state: SectionState = { kind: 'ready' };
  if (read.at === 0 && read.loading) state = { kind: 'loading', rows: 3 };
  else if (unavailableNote === null && messagingReadFailed && !read.views) state = { kind: 'failed', error: peerError(mErr), onRetry: () => void read.refetch(), busy: read.loading };
  const ready = state.kind === 'ready' && unavailableNote === null;
  const fp = m?.keys ? formatBotFingerprint(m.keys.fingerprint) : '';
  const fullFp = m?.keys?.fingerprint ?? '';
  const off = featureOff || lErr?.code === 'FEATURE_OFF' || mErr?.code === 'FEATURE_OFF';

  // ── Allow, both ways ──
  const changedWhy = idMismatch ? t('peers.msg.botChanged') : undefined;
  // Off by the person's own switch: that switch is the way, so nothing that needs it is drawn. Any other reason is said on them.
  // A server that only answers "off" (MESSAGING_OFF, no setting read) leaves the switch without a use, so they stay, with why.
  const blocked = off ? t('peers.act.notYet')
    : changedWhy ?? unavailable ?? (mErr?.code === 'MESSAGING_OFF' ? t('peers.thisOff') : m?.enabled !== false && !justOff && (messagingReadFailed || lErr) ? t('peers.readFailed') : undefined);
  const canAllow = ready && (on || blocked !== undefined);
  const allow = canAllow && !blocked ? direction : null;
  const allowIn: ActionSpec = { id: 'peers-allow-in', label: t('peers.allowIn'), icon: 'plus', opens: 'dialog', onPress: () => openPair('bot-ask-in'), ...(blocked ? { disabledReason: blocked } : {}) };
  const allowOut: ActionSpec = { id: 'peers-allow-out', label: t('peers.allowOut'), icon: 'plus', opens: 'dialog', onPress: () => openPair('bot-ask-out'), ...(blocked ? { disabledReason: blocked } : {}) };

  /** Names as the row shows them, asker first. */
  const pairNames = (r: PeerRow) => (r.direction === 'out' ? { askerName: botName, answererName: shownName(r.otherName) } : { askerName: shownName(r.otherName), answererName: botName });

  const press = (kind: 'finish' | 'resume' | 'pause' | 'remove', r: PeerRow) => {
    if (peerRowReadPending(botKey, r.id)) return;
    void runPeerAttempt({
      kind,
      origin: botKey,
      pairId: r.id,
      asker: r.asker,
      answerer: r.answerer,
      ...pairNames(r),
      ...(kind === 'finish' ? { keyBefore: r.keyId } : {}),
      ...(kind === 'remove' ? { cleanup: { receipt: receiptOf(r.id, r.asker, r.answerer), asker: 'none' as const, answerer: 'none' as const } } : {}),
    });
  };
  const pressMessaging = (kind: 'messagingOn' | 'messagingOff' | 'restart', expectUid: string, signIn?: boolean) =>
    void runPeerAttempt({ kind, origin: botKey, expectUid, askerName: botName, answererName: botName, ...(signIn === undefined ? {} : { signIn }) });
  /** The question before messaging is turned on, with what this press does about the agent's sign-in. */
  const turnOnQuestion = (forUid: string): NonNullable<Confirm> =>
    ({ kind: 'on', uid: forUid, ...(canTurnOn ? { signIn: gate === 'signIn', shows: gate === 'signIn' && !hubShows(self?.computerId ?? '') } : {}) });
  const askOn = (forUid: string) => setConfirm(turnOnQuestion(forUid));

  const entries = (r: PeerRow): RowActionEntry[] => {
    const changing = peerLocked(pairLock(r.id)) || peerLocked(allowLock(r.asker.key, r.answerer.key));
    const disabledReason = changing ? t('peers.act.wait') : peerRowReadPending(botKey, r.id) ? t('peers.act.reading') : undefined;
    const wait = disabledReason ? { isDisabled: true, disabledReason } : {};
    // Bot-to-Bot not available yet on this Hoody: Pause and Remove still work; setting up and resuming wait.
    const notYet = off ? { isDisabled: true, disabledReason: t('peers.act.notYet') } : wait;
    const out: RowActionEntry[] = [];
    const resume = attempts.find((a) => a.pairId === r.id && a.kind === 'resume' && !a.running && a.end !== 'done'
      && (a.next.length > 0 || a.failure !== null));
    const resumeTarget = resume && peerCanRetryResume(resume) && peerResumeTarget(resume, botKey, 'resume');
    const finishTarget = resume && peerNeedsResumeSetup(resume) && peerResumeTarget(resume, botKey, 'finish');
    const retryResume = !!resumeTarget && !('blocked' in resumeTarget);
    const resumeSetup = !!finishTarget && !('blocked' in finishTarget);
    const pausedSetup = !!finishTarget && 'blocked' in finishTarget && finishTarget.blocked === 'paused';
    const finishAfterMessaging = r.state === 'messaging_off' && attempts.some((a) => a.pairId === r.id && a.end === 'half'
      && (a.kind === 'allow' || a.kind === 'finish') && a.failure?.code === 'MESSAGING_OFF' && a.next.includes('finish'));
    // While it is being set up there is nothing to finish.
    const canFinish = r.state !== 'working' && (resumeSetup || (!retryResume && resume?.end !== 'waiting' && (r.actions.includes('finish') || finishAfterMessaging)));
    if (canFinish) out.push({ id: 'finish', label: t('peers.act.finish'), icon: 'reload', inline: true, ...notYet, onAction: () => press('finish', r) });
    if (retryResume || ((!resume || pausedSetup) && r.actions.includes('resume'))) {
      out.push({
        id: 'resume', label: t('peers.act.resume'), icon: 'play', inline: !canFinish, ...notYet,
        ...(resume?.checking && !notYet.isDisabled ? { isDisabled: true, disabledReason: t('peers.act.reading') } : {}),
        onAction: () => retryResume ? recoverPeerResume(resume.id, botKey, 'resume') : press('resume', r),
      });
    }
    if (r.actions.includes('pause')) out.push({ id: 'pause', label: t('peers.act.pause'), icon: 'pause', ...wait, onAction: () => press('pause', r) });
    if (r.actions.includes('remove')) {
      if (out.length > 0) out.push('-');
      out.push({ id: 'remove', label: t('peers.act.remove'), icon: 'trash', tone: 'danger', opens: true, ...wait, onAction: () => setConfirm({ kind: 'remove', row: r }) });
    }
    return out;
  };

  const columns = useMemo(
    () => [
      col.display({
        id: 'who',
        header: t('peers.col.who'),
        meta: { pinned: true, size: 'fit', minWidth: 200, wraps: true, fitText: (r: PeerRow) => whoOf(t, r) },
        cell: (c) => whoOf(t, c.row.original),
      }),
      col.accessor('state', {
        header: t('peers.col.state'),
        meta: { size: 'fit', fitText: (r: PeerRow) => t(`peers.state.${r.state}`) },
        cell: (c) => (
          <StatusPill tone={PEER_TONE[c.getValue()]} {...(PEER_TONE[c.getValue()] === 'warn' || PEER_TONE[c.getValue()] === 'danger' ? { icon: 'warn' as const } : { dot: true })}>
            {t(`peers.state.${c.getValue()}`)}
          </StatusPill>
        ),
      }),
      col.display({ id: 'note', header: '', meta: { size: 'fill', priority: 2, wraps: true }, cell: (c) => noteOf(t, c.row.original, botName) }),
      col.accessor('otherFingerprint', { header: t('peers.col.fp'), meta: { size: 'fit', priority: 3, mono: true } }),
    ],
    [t, botName],
  );

  // Restart now: offered while messaging is on and not working yet, unless a messaging notice of this Bot offers it.
  const restartWhy = changedWhy ?? unavailable ?? (botBusy ? t('peers.act.wait') : peerRestartReadPending(botKey) ? t('peers.act.reading') : undefined);
  const askRestart = () => needsRestart && m && !restartWhy && setConfirm({ kind: 'restart', uid: m.botUid });
  // Resolve a direct opening against the same availability as the switch or the row.
  // Later reads can invalidate the question but never change the uid it captured.
  // Remove needs the listed permission only: it stays possible where messaging itself cannot be used (an agent too old).
  if (!question && pairWindow?.startsWith('bot-peer-') && (ready || (state.kind === 'ready' && pairWindow.startsWith('bot-peer-remove:'))) && !idMismatch) {
    const hold = (value: NonNullable<Confirm>) => freeze({ address: pairWindow, value });
    if (pairWindow.startsWith('bot-peer-remove:')) {
      const row = rows.find((r) => pairWindow === `bot-peer-remove:${r.id}`);
      if (row?.actions.includes('remove') && !peerLocked(pairLock(row.id)) && !peerLocked(allowLock(row.asker.key, row.answerer.key)) && !peerRowReadPending(botKey, row.id)) hold({ kind: 'remove', row });
    } else if (m && !unavailable && !botBusy) {
      if (pairWindow === 'bot-peer-restart' && needsRestart && !restartWhy) hold({ kind: 'restart', uid: m.botUid });
      if (!justOn && !justOff) {
        if (pairWindow === 'bot-peer-on' && !on) hold(turnOnQuestion(m.botUid));
        if (pairWindow === 'bot-peer-off' && on) hold({ kind: 'off', uid: m.botUid });
      }
    }
  }
  const msgNotice = attempts.some((a) => a.origin === botKey && (a.kind === 'messagingOn' || a.kind === 'restart'));
  const restartBand = ready && needsRestart && !msgNotice;
  const offWithList = off && (read.views?.length ?? 0) > 0;
  const shown = attempts.filter((a) => !a.noticeHidden && !(allow !== null && a.kind === 'allow'));
  const notices = (
    <>
      {unavailable !== null ? <Band size="table" /* noDetails: the agent's reason for this Bot kind, said in words; not a failed request */>{unavailable}</Band> : null}
      {offWithList ? <Band size="table" /* noDetails: not available yet on this Hoody, said in words */>{t('peers.featureOffList')}</Band> : null}
      {linkPrivate ? <Band size="table" /* noDetails: the link's own visitors setting, said in words; not a failed request */ tone="neutral">{t('peers.private')}</Band> : null}
      {ready && lErr !== null && lErr.code !== 'FEATURE_OFF' && <OutcomeBanner kind="failed" title={t('peers.readFailed')} body={t(peerErrorKey(lErr))} error={peerError(lErr)} />}
      {ready && messagingReadFailed && read.views !== null && (
        <OutcomeBanner kind="failed" title={t('peers.readFailed')} body={t(peerErrorKey(mErr))} error={peerError(mErr)} />
      )}
      {restartBand ? (
        <Band
          size="table"
          /* noDetails: messaging is on and starts with the next conversation; said in words, with Restart now */ tone="neutral"
          actions={
            <TextButton onPress={askRestart} {...(restartWhy ? { isDisabled: true, disabledReason: restartWhy } : {})}>
              {t('peers.msg.restartNow')}
            </TextButton>
          }
        >
          {t('peers.msg.onNext', { name: botName })}
        </Band>
      ) : null}
      <AttemptNotices t={t} attempts={shown} botKey={botKey} botName={botName} computer={computer} featureOff={off} restart={needsRestart ? { onPress: askRestart, blocked: restartWhy } : null}
        turnOn={ready && m && !m.enabled && !justOn && gate !== 'signIn' ? { onPress: () => askOn(m.botUid), blocked: changedWhy ?? unavailable ?? (botBusy ? t('peers.act.wait') : undefined) } : null} />
    </>
  );

  const confirmUid = confirm && confirm.kind !== 'remove' ? confirm.uid : '';
  // Permissions made before stay in sight in every state (messaging off, signed out, an agent too old): they can still be removed.
  const listed = read.views !== null && rows.length > 0;
  const noteLine = mErr?.code === 'AGENT_UPDATE_NEEDED' ? <TooOldLine computerId={self?.computerId ?? ''} name={computer} onReady={read.refetch}>{unavailableNote}</TooOldLine> : unavailableNote;
  return (
    <>
      <AnatomySection id="bot-peers" title={t('peers.title')} description={unavailableNote === null ? t('peers.desc') : undefined} actions={canAllow ? { secondary: [allowIn, allowOut] } : undefined} notices={notices} state={state} flush={unavailableNote === null || listed}>
        {unavailableNote !== null ? (
          listed ? <Band size="table" /* noDetails: why nothing can be set up here, said in words */>{noteLine}</Band> : <p>{noteLine}</p>
        ) : (
          <SettingGroup label={t('peers.title')} className={l.peerRows}>
            <SettingSwitch
              label={t('peers.msg.label')}
              help={unavailable ?? gateHelp ?? (messagingReadFailed ? t('peers.readFailed') : on || justOn ? (startsLater ? t('peers.msg.helpRestart') : t('peers.msg.helpOn')) : t('peers.msg.helpOff'))}
              isSelected={on || justOn}
              // The messaging read names another Bot than the page (replaced at the same id): no change until both agree.
              // A change that just went through: the next one waits for the read of it.
              isDisabled={!m || unavailable !== null || botBusy || idMismatch || justOn || justOff}
              onChange={(next) => m && (next ? askOn(m.botUid) : setConfirm({ kind: 'off', uid: m.botUid }))}
            />
            {(on || fp !== '') && (FACTS_IN_CELL && fp ? (
              <SettingRow className={l.printRow} label={t('peers.fp.label')} help={t('peers.fp.help')}><CopyField published value={fp} copyName={t('peers.fp.copy')} /></SettingRow>
            ) : (
              <SettingRow fact label={t('peers.fp.label')} help={t('peers.fp.help')}>{fp ? <Code>{fp}</Code> : t('peers.fp.none')}</SettingRow>
            ))}
          </SettingGroup>
        )}
        {(listed || (on && read.views !== null)) && (
          <DataTable
            bare
            fill={false}
            label={t('peers.list.label')}
            data={rows}
            columns={columns}
            getRowId={(r) => r.id}
            noViewMenu
            sortParam={false}
            onRowAction={false}
            empty={<EmptyState size="sm" icon="bot" picture={<Drawing art={artBotHello} />} title={t('peers.empty')} body={t('peers.emptyBody')} />}
            actions={entries}
          />
        )}
      </AnatomySection>

      <ConfirmDialog sign="bot"
        overlayId="bots-peers-messaging-on"
        isOpen={confirm?.kind === 'on'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={t('peers.msg.onTitle', { name: botName })}
        body={
          confirm?.kind === 'on' && confirm.signIn ? (
            <Stack gap={2}>
              <p>{t('peers.msg.onBody', { name: botName })}</p>
              <p>{[t('peers.msg.signInBody', { computer }), confirm.shows ? t('peers.msg.signInShows', { computer }) : ''].filter(Boolean).join(' ')}</p>
            </Stack>
          ) : t('peers.msg.onBody', { name: botName })
        }
        confirmLabel={confirm?.kind === 'on' && confirm.signIn ? t('peers.msg.signInGo') : t('peers.msg.onGo')}
        confirmDisabled={holds.bot}
        onConfirm={() => {
          if (confirm?.kind !== 'on' || msgStale) return;
          setConfirm(null);
          pressMessaging('messagingOn', confirmUid, confirm.signIn);
        }}
      />
      <ConfirmDialog sign="bot"
        overlayId="bots-peers-messaging-off"
        isOpen={confirm?.kind === 'off'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={t('peers.msg.offTitle', { name: botName })}
        body={t('peers.msg.offBody', { name: botName })}
        confirmLabel={t('peers.msg.offGo')}
        confirmDisabled={holds.bot}
        onConfirm={() => {
          if (confirm?.kind !== 'off' || msgStale) return;
          setConfirm(null);
          pressMessaging('messagingOff', confirmUid);
        }}
      />
      <ConfirmDialog sign="bot"
        overlayId="bots-peers-restart"
        isOpen={confirm?.kind === 'restart'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={t('peers.msg.restartTitle', { name: botName })}
        body={t('peers.msg.restartBody')}
        confirmLabel={t('peers.msg.restartGo')}
        confirmDisabled={!!restartWhy || m?.active !== false}
        onConfirm={() => {
          if (confirm?.kind !== 'restart' || msgStale || restartWhy || m?.active !== false) return;
          setConfirm(null);
          pressMessaging('restart', confirmUid);
        }}
      />
      <ConfirmDialog sign="shield"
        overlayId="bots-peers-remove"
        isOpen={confirm?.kind === 'remove'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={t('peers.removeTitle')}
        body={confirm?.kind === 'remove' ? t('peers.removeBody', (({ askerName, answererName }) => ({ asker: askerName, answerer: answererName }))(pairNames(confirm.row))) : undefined}
        confirmLabel={t('peers.removeGo')}
        tone="danger"
        confirmDisabled={holds.pairGone || holds.pair}
        onConfirm={() => {
          if (confirm?.kind !== 'remove' || removeGone) return;
          const row = confirm.row;
          setConfirm(null);
          press('remove', row);
        }}
      />
      <PeerAllowDrawer
        open={allow !== null && !idMismatch}
        direction={allow ?? 'in'}
        onClose={closePair}
        self={{ key: botKey, name: botName, computerId: self?.computerId ?? '', realm: self?.realm ?? 'global', botId: self?.botId ?? '', uid, fingerprint: fp, fullFingerprint: fullFp }}
        choices={allow === null ? [] : peerChoices({ key: botKey, computerId: self?.computerId ?? '', uid }, bots, rows, allow, (other) => (allow === 'out' ? peerLocked(allowLock(botKey, other)) : peerLocked(allowLock(other, botKey))))}
        computers={computers}
      />
    </>
  );
}
