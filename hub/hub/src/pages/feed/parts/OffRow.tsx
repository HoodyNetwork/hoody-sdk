// Switches Feeds off for the whole computer. It is about every Feed on it, not the one whose settings are open, so it asks first
// and says so. Afterwards the page itself says that Feeds are off and has the way back.
import { ConfirmDialog, SettingRow, TextButton, useShellData, useStrings, useWindow } from '@kit';
import { changes, isAt, spotOf, useChange, type At } from '../data';
import strings from '../strings.en.json';
import { ChangeOutcome } from './ChangeOutcome';

export function OffRow({ at }: { at: At }) {
  const t = useStrings(strings);
  const name = useShellData().computers.find((c) => c.id === at.target.container.id)?.name || t('computer.this');
  const [asks, setAsks] = useWindow(`feeds-off.${spotOf(at)}`);
  const change = useChange(changes.enable);
  return (
    <SettingRow label={t('set.off', { name })} help={`${t('set.offHelp')} ${t('set.guests')}`} wide>
      <TextButton onPress={() => setAsks(true)}>{t('set.offPress')}</TextButton>
      {asks && (
        <ConfirmDialog
          sign="feed"
          isOpen
          onOpenChange={(o) => { if (!o) setAsks(false); }}
          overlayId="feeds-off"
          title={t('set.offTitle', { name })}
          body={t('set.offBody')}
          confirmLabel={t('set.offDo')}
          confirmDisabled={change.outcome === 'pending'}
          busy={change.running}
          onConfirm={() => { if (isAt(at)) void change.run(false).then((took) => { if (took !== null) setAsks(false); }); }}
        >
          {change.outcome && <ChangeOutcome change={change} />}
        </ConfirmDialog>
      )}
    </SettingRow>
  );
}
