// What the designer does with a parsed reply, by its stop reason. Only end_turn and stop_sequence with
// text are read; a cut reply (max_tokens with text) gets one repair with a fixed placeholder in place of its text
// (the placeholder always wins over echoing); everything else ends the message with a fixed text.
import type { Parsed } from './result';

export type EndKey = 'blank' | 'usedUp' | 'tooLong' | 'stoppedEarly' | 'refused';
export type Verdict = { k: 'read'; text: string } | { k: 'repair-truncated' } | { k: 'end'; key: EndKey };

const blank = (s: string): boolean => s.trim() === '';

export function classify(p: Parsed): Verdict {
  switch (p.stop) {
    case 'end_turn':
    case 'stop_sequence':
      return blank(p.text) ? { k: 'end', key: 'blank' } : { k: 'read', text: p.text };
    case 'max_tokens':
      return blank(p.text) ? { k: 'end', key: 'usedUp' } : { k: 'repair-truncated' };
    case 'model_context_window_exceeded':
      return { k: 'end', key: 'tooLong' };
    case 'pause_turn':
    case 'other':
      return { k: 'end', key: 'stoppedEarly' };
    case 'refusal':
    case 'content_filter':
      return { k: 'end', key: 'refused' };
  }
}
