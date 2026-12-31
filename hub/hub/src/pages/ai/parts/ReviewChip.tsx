// ReviewChip: whether the open chat's work is reviewed automatically, said where the person types (beside the approval mode, kit
// ApprovalMode). It opens the chat menu's own Automatic review dialog (`onOpen`), which explains it, switches it and leads to
// Review now; it changes nothing itself. Only the full chat page draws it: a chat on the Board, in the dock or in a drawer has none.
//   - What it says is a read of THIS chat on its own computer (agent.chatStateOf, the read Details → Session makes), never a wish:
//     on, off, or on but unable to run (the agent's own refusal, in the dialog's words there). While nothing is known (being read,
//     a read that failed, a chat asleep or not reached on its computer, a change whose answer was lost) it is named without a state.
//   - It is read again when a reply starts or ends, when the chat wakes, falls asleep or is reached again, when Details closes or changes its tab
//     (the chat's agent and settings are changed on its Session tab, which says what holds itself), at the press that opens the dialog, and when a change of this setting ends,
//     whichever surface sent it (reviewAttempts.ts holds them all). What was read before that change is never shown again.
//   - Where the setting cannot be changed (a chat asleep or closed) the button says why, as the menu's item does; under
//     the computer's band it says nothing of its own, as Send: the band has said it.
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { agent, hostEnv, type Target } from '@core';
import { Button, useStrings, useWhy, type ConversationSource } from '@kit';
import { liveTarget } from '../liveTarget';
import { attemptKey } from './closeAttempts';
import { autoReviewAttempts, type AutoReviewAttempts } from './reviewAttempts';
import strings from './ConvMenu.strings.en.json';

export type ReviewState = 'on' | 'off' | 'blocked' | 'unknown';

export interface ReviewChipProps {
  source: ConversationSource;
  /** The chat's own computer, its session id and realm (the wire value). */
  target: Target;
  session: string;
  realm: string;
  /** Opens the Automatic review dialog. */
  onOpen: () => void;
  /** What Details shows beside the chat ('': it is closed): the chat is read again when that changes. */
  details?: string;
  /** The chat's computer band is drawn: it already says why nothing can be done here, so the button does not say it again (as Send). */
  banded?: boolean;
  /** Tests: the read and the records (default: the computer's, the tab's). */
  api?: Pick<agent.ParallelHelpersApi, 'state'>;
  attempts?: AutoReviewAttempts;
}

/** The state a read of the chat shows. */
export function reviewStateOf(s: agent.ChatSettingsState | null): ReviewState {
  if (!s?.live || !s.review) return 'unknown';
  if (!s.review.enabled) return 'off';
  return s.review.refusal ? 'blocked' : 'on';
}

const WORDS = { on: 'chip.on', off: 'chip.off', blocked: 'chip.blocked', unknown: 'chip.unknown' } as const;

/** Whether the chat's work is reviewed automatically. */
export function ReviewChip({ source, target, session, realm, onOpen, details = '', banded = false, api, attempts = autoReviewAttempts }: ReviewChipProps) {
  const t = useStrings(strings);
  const why = useWhy();
  useSyncExternalStore(attempts.subscribe, attempts.version, attempts.version);
  // One set of calls per computer (its ids): the live target follows it to another routing node.
  const pid = target.project.id, cid = target.container.id;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one set of calls per computer (the target object may be rebuilt)
  const calls = useMemo(() => api ?? agent.parallelHelpersApi(liveTarget(target)), [api, pid, cid]);
  const computer = 'sid' in source.ref ? source.ref.computer : '';
  const key = attemptKey({ computer, realm, sid: session, target: cid });
  const held = attempts.get(key);
  // What makes the last read old: a reply starts or ends, the chat wakes, sleeps, closes or opens.
  const readFacts = useCallback(() => {
    const f = source.snapshot().facts;
    return `${f.turn}|${f.asleep === true}|${f.state === 'closed'}`;
  }, [source]);
  const facts = useSyncExternalStore(source.subscribe, readFacts, readFacts);
  // Whether the chat is reached at all: a computer that is off, or a chat still opening, answers nothing about it.
  const readReached = useCallback(() => { const f = source.snapshot().facts; return f.reach === 'ok' && f.state !== 'loading'; }, [source]);
  const reached = useSyncExternalStore(source.subscribe, readReached, readReached);
  const [presses, setPresses] = useState(0);
  // The last read, with the chat it is of: another chat's is never shown.
  const [read, setRead] = useState<{ key: string; state: ReviewState } | null>(null);
  const nothing = held !== undefined || !reached;
  useEffect(() => {
    // A change is out, or its answer is lost: a read may show a state that does not hold, and an earlier read no longer counts.
    // It is read once that ends, or once the chat is reached again.
    if (nothing) { setRead(null); return; }
    let stale = false;
    void calls.state(session, realm).then((r) => { if (!stale) setRead({ key, state: reviewStateOf(agent.chatStateOf(r, session)) }); });
    return () => { stale = true; };
  }, [calls, session, realm, key, facts, nothing, details, presses]);

  const state: ReviewState = nothing || read?.key !== key ? 'unknown' : read.state;
  const cap = source.can('setAutoReview');
  const words = t(WORDS[state]);
  return (
    <Button
      // The tick stands for "on" alone: in the terminal it is the mark of a ticked box, and nothing stands for the rest. In a browser each
      // state has its sign, as a narrow message box shows that alone.
      variant="ghost" size="sm" {...(state === 'on' ? { icon: 'check-circle' as const } : hostEnv().browserPage ? { icon: state === 'off' ? 'eye-off' as const : 'eye' as const } : {})} literal shrink nameTooltip
      busy={held?.phase === 'sending'}
      isDisabled={!cap.ok} disabledReason={cap.ok || banded ? undefined : why(cap)}
      aria-label={t('chip.name', { state: words })}
      onPress={() => { setPresses((n) => n + 1); onOpen(); }}
      data-review-state={state}
    >
      {words}
    </Button>
  );
}
