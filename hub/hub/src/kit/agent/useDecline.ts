// The decline hook tracks the optional comment and the result of sending it.
import { useEffect, useRef, useState } from 'react';
import { interpolate } from '../strings';
import strings from './Conversation.strings.en.json';
import type { CardProps } from './GateCard';

/** Bot cards report outcomes through their host. Session cards also receive
 *  immediate refusals, including ones that never made an engine row. */
export function useDecline(unknown: boolean) {
  // The host owns the unknown attempt and its dismissal. Return to the
  // question when that hold clears without losing the selected answers.
  const [comment, setComment] = useState<string | null>(null);
  useEffect(() => { if (unknown) setComment(null); }, [unknown]);
  const sending = useRef(false);
  const [outcome, setOutcome] = useState<'sending' | 'refused' | null>(null);
  const send = async (onDecline: NonNullable<CardProps['onDecline']>) => {
    if (sending.current || comment === null) return;
    sending.current = true;
    setOutcome('sending');
    // Outgoing text is data. Display translations can insert direction marks.
    const text = comment.trim();
    try {
      const result = await onDecline(text ? interpolate(strings['agent.declineComment'], { comment: text }) : strings['agent.declineMessage']);
      setOutcome(result?.k === 'refused' ? 'refused' : null);
    } catch { setOutcome(null); }
    finally { sending.current = false; }
  };
  const toggle = () => { setOutcome(null); setComment(comment === null ? '' : null); };
  return { send, outcome, comment, setComment, toggle };
}
