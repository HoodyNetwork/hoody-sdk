// Where, on the AI way: the time the person wrote on the step before is read once per description, by the model they chose, and set
// as the schedule. What they set here themselves always stands, and so does what a restored build was asked with.
import { plan } from '@core';
import { useEffect, useRef } from 'react';
import { useReadTime } from '../data';
import type { Draft } from './draft';
import { READ_MAX_TEXT, timeIn } from './readTime';

/** What the step says about it: being read, asked for, or read from these words. Null: nothing to say. */
export type TimeSaid = { k: 'reading' } | { k: 'ask'; words: string | null } | { k: 'read'; words: string } | null;

export function timeSaid(d: Draft): TimeSaid {
  if (d.way !== 'ai' || d.restored || d.timeSet || (d.attempt > 0 && !d.timeRead)) return null;
  if (d.timeRead?.text !== d.description.trim()) return { k: 'reading' };
  const { got } = d.timeRead;
  return got.k === 'none' ? null : got.k === 'ask' ? got : { k: 'read', words: got.words };
}

/** Reads it while the step is shown (`active`). */
export function useTimeRead(d: Draft, active: boolean, model: string, patch: (x: Partial<Draft>) => void): void {
  const read = useReadTime();
  const text = d.description.trim();
  const due = active && timeSaid(d)?.k === 'reading';
  const now = useRef({ read, patch });
  now.current = { read, patch };
  useEffect(() => {
    if (!due) return;
    const stop = new AbortController();
    const done = (answer: string | null) => {
      if (stop.signal.aborted) return;
      const got = timeIn(answer, text, -new Date().getTimezoneOffset());
      now.current.patch({ timeRead: { text, got }, schedule: got.k === 'rule' ? got.cron : null });
    };
    // A plan's model writes in a chat only: it has no single answer, so the person is asked.
    if (plan.planModelOf(model) !== null || text.length > READ_MAX_TEXT) done(null);
    else void now.current.read(model, text, stop.signal).then(done);
    return () => stop.abort();
  }, [due, text, model]);
}
