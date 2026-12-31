// The message box for a thing on the computer in use (a VM, a program): the pages of these things only say what the thing is and what
// fits to ask now. While the list of computers has not told which computer this is, nothing is drawn, so nothing jumps to another realm.
import { computersPage, useCurrentComputer, type ComputerRow } from '@core';
import { AnatomySection, askOn, useShellData, useStrings } from '@kit';
import { AskHere, type AskedThing } from './AskHere';
import strings from './strings.en.json';

export function AskOnCurrent({ about, examples }: { about: AskedThing; examples: readonly string[] }) {
  const t = useStrings(strings);
  const id = useCurrentComputer()?.container.id;
  const row = computersPage.use(undefined).data?.rows.find((c): c is ComputerRow => (c as Partial<ComputerRow> | null)?.id === id);
  const shown = useShellData().computers.find((c) => c.id === id);
  if (!askOn() || !row || !shown || shown.running === false) return null;
  return (
    <AnatomySection id="ask-here" title={t('box', { name: about.name })}>
      <AskHere key={`${id}|${about.id}`} about={about} computer={{ ...row, name: shown.name }} source={about.name} examples={examples} />
    </AnatomySection>
  );
}
