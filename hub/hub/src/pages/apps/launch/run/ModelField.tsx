// "AI that installs it": the Hub's one model list over the kit's own start (useStartModel), as a field as large as Computer.
import { Beside, ChatModelDrawer, RowNote, Stack, TextButton, useStrings, type useStartModel } from '@kit';
import { StartModelPick } from '@kit/agent/StartModel';
import strings from './strings.en.json';

export function ModelField({ state, label }: { state: ReturnType<typeof useStartModel>['controls']; label: string }) {
  const t = useStrings(strings);
  const again = state.late ? <TextButton busy={state.late.busy} onPress={state.late.retry}>{t('run.again')}</TextButton> : null;
  return (
    <Stack gap={1}>
      <StartModelPick field={state.field} label={label} />
      {state.list.isOpen ? null : again}
      {state.why || state.lacking ? <RowNote><span role="status">{state.why || state.lacking}</span></RowNote> : null}
      <Beside><ChatModelDrawer resizeKey="start-model" {...state.list} after={(value) => <>{again}{state.list.after?.(value)}</>} /></Beside>
    </Stack>
  );
}
