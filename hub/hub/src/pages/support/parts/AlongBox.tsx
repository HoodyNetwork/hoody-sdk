// What goes along with a new ticket, word for word and before anything is sent, with the switch that keeps it here.
import { RowNote, Stack, Switch, useStrings } from '@kit';
import { WindowTiles } from '../../../kit/overlays/WindowTiles';
import type { Along } from '../along.pure';
import strings from '../strings.en.json';

export function AlongBox({ along, on, onChange, isDisabled }: { along: readonly Along[]; on: boolean; onChange: (on: boolean) => void; isDisabled: boolean }) {
  const t = useStrings(strings);
  return (
    <Stack gap={1}>
      <WindowTiles
        title={t('along.title')}
        tiles={on ? along : []}
        aside={along.length > 0 ? <Switch label={t('along.switch')} labelHidden isSelected={on} onChange={onChange} isDisabled={isDisabled} /> : undefined}
      />
      {(!on || along.length === 0) && <RowNote>{t('along.none')}</RowNote>}
    </Stack>
  );
}
