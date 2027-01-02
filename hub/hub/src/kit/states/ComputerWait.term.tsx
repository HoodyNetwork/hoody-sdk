// A computer somebody waits for, in the terminal: what happens now, the three steps with a mark each, and the sentence under them. No
// picture and nothing that moves: a glyph that turns would keep an idle app drawing (as Spinner). It changes with each step.
import type * as Web from './ComputerWait';
import { Box, Text } from '@term/prim';
import { useStrings } from '../strings';
import restartStrings from './RestartComputer.strings.en.json';
import strings from './ComputerWait.strings.en.json';
import { lineOf, WAIT_LONG_S, WAIT_LONGER_S, WAIT_STEPS, waitGoesOn, waitPassed, type WaitStep } from './waiting.pure';
import { useEffect, useRef, useState } from 'react';

export type { ComputerWaitProps } from './ComputerWait';

export const useWaitWords: typeof Web.useWaitWords = (name) => {
  const t = useStrings(strings);
  const tr = useStrings(restartStrings);
  const title = (step: WaitStep, current = true, starts = false): string => {
    if (step === 'reach') return tr('title.waiting', { name });
    if (step === 'restart' && !starts) return tr('title.restarting', { name });
    if (step === 'restart' || step === 'programs') return tr('title.starting', { name });
    if (step === 'done') return t(current ? 'title.done' : 'title.back', { name });
    return t(step === 'slow' ? 'title.slow' : 'title.notRestarted', { name });
  };
  return { t, title };
};

export const ComputerWait: typeof Web.ComputerWait = ({ name, wait, action, leaving = false, onLeft }) => {
  const { t, title } = useWaitWords(name);
  const { step } = wait;
  const on = waitGoesOn(step), at = (WAIT_STEPS as readonly string[]).indexOf(step);
  const passed = waitPassed(wait);
  // No seconds here: it draws again only when the sentence changes, after 20 and after 60 of them.
  const [now, setNow] = useState(() => Date.now());
  const from = step === 'reach' ? wait.since : wait.sentAt;
  useEffect(() => {
    if (!on || from === null) return undefined;
    setNow(Date.now());
    const timers = [WAIT_LONG_S, WAIT_LONGER_S].map((s) => from + s * 1000 - Date.now()).filter((ms) => ms > 0).map((ms) => setTimeout(() => setNow(Date.now()), ms + 5));
    return () => { for (const t of timers) clearTimeout(t); };
  }, [on, from]);
  const gone = from === null ? null : Math.floor((now - from) / 1000);
  const left = useRef(onLeft);
  useEffect(() => { left.current = onLeft; });
  useEffect(() => { if (leaving) left.current?.(); }, [leaving]);
  // Behind it, in hand, where it ended, still to come.
  const markOf = (i: number): string => (i < passed ? '✓' : i === at ? '▪' : !on && i === passed ? '–' : '·');
  const stepOf = (k: (typeof WAIT_STEPS)[number], i: number): string => `${markOf(i)} ${t(`step.${k}`)}`;
  return (
    <Box dir="column">
      <Box dir="row" gap={2} wrap>
        <Text bold sem={{ role: 'status' }}>{title(step, wait.current, wait.starts)}</Text>
        {action}
      </Box>
      {!wait.starts && (
        <Box dir="row" gap={2} wrap>
          {WAIT_STEPS.map((k, i) => (
            <Text key={k} bold={i === at} colour={i === at ? 'ink' : 'muted'}>{stepOf(k, i)}</Text>
          ))}
        </Box>
      )}
      <Text colour="muted">{lineOf(wait, gone, gone, !!action, t)}</Text>
    </Box>
  );
};
