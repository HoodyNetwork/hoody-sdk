// heldQuestion.ts: a message must not skip a question the person has not seen. In a chat with the agent a message never declines an
// approval (the agent reads it after the answer), but it can skip the main agent's question; a helper's card is never touched. This
// names that question to the message box, whose one rule for every chat (gateSend.ts) holds the first send back when the question
// arrived while the person was writing, and it gives the host the line that says so, in place of its standing note.
import { useCallback, useState } from 'react';
import { useStrings } from '../strings';
import type { ComposerNote } from './Composer';
import strings from './Conversation.strings.en.json';
import type { ConvSnapshot } from './source';

/** The question a message sent now would skip, or null: the main agent's own, and only while the agent takes a message in its place. */
export function skippedQuestion(snap: ConvSnapshot): string | null {
  if (!snap.facts.skipQuestion) return null;
  const g = snap.gates.find((x) => !x.helper && x.gate.kind === 'question');
  return g ? `${g.ref.id}~${g.ref.generation}` : null;
}

export interface HeldQuestion {
  /** For the message box. */
  gateId: string | null;
  onGateHeld: (gateId: string) => void;
  /** The line to show in place of the standing note while a send was held back for this question. */
  note: ComposerNote | null;
  /** A send goes out: the line is over, whatever becomes of the message. */
  sent: () => void;
}

/** `chat`: the chat the box writes to. One box serves chat after chat and their questions can carry the same id, so what was seen or told
 *  in one never counts in another; the box itself is not made anew, which would take the keyboard from it.
 *  `question`: the one a send would skip (skippedQuestion), null while a send skips nothing. */
export function useHeldQuestion(chat: string, question: string | null): HeldQuestion {
  const t = useStrings(strings);
  const id = question === null ? null : `${chat}|${question}`;
  const [heldFor, setHeldFor] = useState<string | null>(null);
  const sent = useCallback(() => setHeldFor(null), []);
  return {
    gateId: id,
    onGateHeld: setHeldFor,
    note: id !== null && heldFor === id ? { key: 'heldQuestion', text: t('agent.heldQuestion'), warn: true, status: true, describes: true, consequence: true } : null,
    sent,
  };
}
