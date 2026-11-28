// What a chat start's phase says, in New chat's meanings: one band for every AI-tab form that starts a chat with an agent
// (Rules & safety's hook ask, settings/rules/HookAsk.tsx; Automations' New workflow ask, auto/workflows/NewAsk.tsx). The start
// follows the unknown-outcome rule: waiting, on its way, not sent (Send it now), unknown (Check again reads, Stop tracking lets it go), and the notes a
// start leaves behind. A caller names its words from its own strings table (each keeps its translations) and, where its
// chat can open later, its ready line with Open it.
import { Band, TextButton, type StartPhase } from '@kit';

/** How a start ended without leaving: refused before anything left, tracking stopped, or a chat with no address here. */
export type StarterNote = 'none' | 'untracked' | 'unlinked' | 'refused';

export interface StarterWords {
  waiting: string;
  starting: string;
  notSent: string;
  notSentWhy: (why: string) => string;
  again: string;
  unknown: string;
  unknownNoText: string;
  untracked: string;
  unlinked: string;
  check: string;
  stop: string;
}

export interface StarterBandProps {
  phase: StartPhase;
  note: StarterNote;
  /** Why the start can't be sent now, in words; '' when it can (Send it now is off otherwise). */
  why: string;
  words: StarterWords;
  onPress: () => void;
  onCheck: () => void;
  onStop: () => void;
  /** A chat an earlier start made that is ready to open, after the phases and before the notes; null when none. */
  ready?: { text: string; open: string; onOpen: () => void } | null;
}

export function StarterBand({ phase, note, why, words, onPress, onCheck, onStop, ready = null }: StarterBandProps) {
  if (phase.k === 'waiting') return <Band tone="neutral" size="table" /* noDetails: nothing has left yet */>{words.waiting}</Band>;
  if (phase.k === 'starting') return <Band tone="neutral" size="table" /* noDetails: on its way, nothing came back */>{words.starting}</Band>;
  if (phase.k === 'notSent') {
    return (
      <Band tone="warn" size="table" /* noDetails: the agent's words are the sentence */ actions={<TextButton isDisabled={why !== ''} onPress={onPress}>{words.again}</TextButton>}>
        {phase.why ? words.notSentWhy(phase.why) : words.notSent}
      </Band>
    );
  }
  if (phase.k === 'unknown') {
    return (
      <Band
        tone="warn"
        size="table"
        // noDetails: the answer was lost, so nothing came back to show; Check again reads, it never sends
        actions={<>
          <TextButton onPress={onCheck}>{words.check}</TextButton>
          <TextButton onPress={onStop}>{words.stop}</TextButton>
        </>}
      >
        {phase.taken ? `${words.unknown} ${words.unknownNoText}` : words.unknown}
      </Band>
    );
  }
  if (ready) {
    return (
      <Band tone="neutral" size="table" /* noDetails: the chat was made; Open it goes there, asking first */ actions={<TextButton onPress={ready.onOpen}>{ready.open}</TextButton>}>
        {ready.text}
      </Band>
    );
  }
  if (note === 'refused') return <Band tone="warn" size="table" /* noDetails: the starter refused before anything left */>{words.notSent}</Band>;
  if (note === 'untracked') return <Band tone="neutral" size="table" /* noDetails: the person stopped tracking; nothing came back */>{words.untracked}</Band>;
  if (note === 'unlinked') return <Band tone="neutral" size="table" /* noDetails: the chat exists; it has no address this page can open */>{words.unlinked}</Band>;
  return null;
}
