// Start, in the line that says a file's computer does not run. A part of its own, so that only a box that shows it asks for the lifecycle
// change of a computer. What did not go through is said beside it: this line is where it was pressed.
import { Outcome, TextButton, useStrings } from '@kit';
import { useState } from 'react';
import { useStartComputer } from '../data';
import strings from '../strings.en.json';

export function StartHere({ computerId }: { computerId: string }) {
  const t = useStrings(strings);
  const start = useStartComputer();
  const [last, setLast] = useState<Awaited<ReturnType<typeof start.run>> | null>(null);
  return (
    <>
      <TextButton busy={start.running} isDisabled={start.heldComputer(computerId)} onPress={() => { setLast(null); void start.run({ computerId }).then(setLast); }}>{t('list.stoppedComputer.start')}</TextButton>
      {last && last.outcome !== 'done' && <Outcome outcome={last.outcome} error={last.error} />}
    </>
  );
}
