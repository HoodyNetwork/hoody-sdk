// The Stop of a Bot's turn outside its page (the top bar's window). It stops the one turn that was shown when the question opened: one
// that began since is never hit (../data useFrozenTurn, useStopTurn), and the Bot's own page says "Stopping" with it (markStop).
import { useBotView, useComputers, useFrozenTurn, useStopTurn } from '../data';
import { markStop } from '../stopMarks';

type Says = 'reading' | 'ask' | 'sending' | 'done' | 'ended' | 'failed' | 'unknown';

export interface StopHereProps {
  botKey: string;
  children: (says: Says, can: boolean, stop: () => void) => React.ReactNode;
}

export function StopHere({ botKey, children }: StopHereProps) {
  // The read of a Bot needs its computer's address, which this read gives it.
  useComputers();
  const { bot, isError } = useBotView(botKey);
  const change = useStopTurn({ botKey });
  const frozen = useFrozenTurn(true, botKey, bot == null ? undefined : (bot.turnId ?? null));
  const turn = frozen?.turn ?? null;
  const says: Says = change.running ? 'sending'
    : change.outcome === 'failed' ? 'failed'
      : change.outcome === 'pending' ? 'unknown'
        : change.outcome === 'done' ? (change.data?.matched === false ? 'ended' : 'done')
          : frozen === null ? (isError ? 'failed' : 'reading') : turn === null ? 'ended' : 'ask';
  const stop = () => {
    if (turn === null) return;
    const ended = markStop(botKey, turn);
    void change.run({ turnId: turn }).then((r) => ended(r.outcome === 'done' && r.data?.matched !== false));
  };
  return children(says, turn !== null && !change.running, stop);
}
