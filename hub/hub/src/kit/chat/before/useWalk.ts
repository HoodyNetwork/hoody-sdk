// Up in the empty box brings back the last message sent, Up again the one before, Down the way back, Escape the empty box. One hook for the
// browser's box and the terminal's; the box asks it after its own lists ("/" and "@") and only for a plain arrow or Escape.
import { useEffect, useState } from 'react';
import { askOwnWords } from '../../ask.pure';
import { beside, walkKey, type Walk } from './before.pure';
import type { SentHost } from './SentBefore';

export interface BoxWalk {
  /** true: the key was the walk's, the box does nothing with it. */
  onKey: (key: string) => boolean;
  /** A message sent before stands in the box, unchanged. */
  on: boolean;
  /** One chosen in the clock's list: words the person wrote stay above it, one that was only walked to does not. */
  take: (raw: string) => void;
}

export function useWalk(before: SentHost | null | undefined, draft: string, setDraft: (v: string) => void): BoxWalk {
  const [walk, setWalk] = useState<(Walk & { text: string }) | null>(null);
  const on = walk !== null && draft !== '' && draft === walk.text;
  // Sent, changed or another chat's box: it is over, and the same words written later are the person's own.
  useEffect(() => { if (walk && draft !== walk.text) setWalk(null); }, [draft, walk]);
  const put = (raw: string, standing: string) => { if (before?.put) before.put(raw, standing); else setDraft(beside(standing, askOwnWords(raw))); };
  return {
    on,
    take: (raw) => { setWalk(null); put(raw, on ? '' : draft); },
    onKey: (key) => {
      if (!before || (key !== 'ArrowUp' && key !== 'ArrowDown' && key !== 'Escape')) return false;
      // Nothing is read for a key that has nothing to do here.
      if (!on && (key !== 'ArrowUp' || draft !== '')) return false;
      // One of which only the beginning is known is not a message to send.
      const rows = (before.rows ?? []).filter((r) => !r.cut);
      if (rows.length === 0) before.onOpen?.();
      const step = walkKey(key, draft, walk, rows);
      if (!step) { setWalk(null); return false; }
      const row = step.walk && rows[step.walk.at];
      setWalk(step.walk && row ? { ...step.walk, text: row.text } : null);
      if (!row) setDraft(step.put);
      else if (row.text !== draft) put(row.sent ?? row.text, '');
      return true;
    },
  };
}
