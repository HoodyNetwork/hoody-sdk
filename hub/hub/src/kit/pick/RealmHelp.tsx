// RealmHelp: the "?" beside the word Realms, the same wherever a realm is chosen. It opens the card that tells a project from a
// realm (ProjectRealm), then what choosing one does there, and what happens with none chosen.
//   <SettingRow label={t('realms')} info={<RealmHelp about="computer" none="" />}>
//   <PickField label={t('realm')} help={<RealmHelp />}>
import { IconButton } from '../controls/Button';
import { Stack } from '../layouts/Stack';
import { Popover } from '../overlays/Popover';
import { useStrings } from '../strings';
import { ProjectRealm } from './ProjectRealm';
import strings from './strings.en.json';

export interface RealmHelpProps {
  /** What gets the realms, when choosing one does something worth saying. */
  about?: 'computer' | 'key';
  /** A computer may be left without a choice: the name of the realm it lands in then, '' when it is in none. */
  none?: string;
}

/** Explain realms beside the field that chooses them. */
export function RealmHelp({ about, none }: RealmHelpProps) {
  const t = useStrings(strings);
  return (
    <Popover label={t('realm.help')} title={t('pr.title')} width="lg" placement="bottom start"
      trigger={<IconButton icon="help" size="xs" variant="ghost" label={t('realm.help')} />}>
      <Stack gap={3}>
        <ProjectRealm />
        {about ? <p>{t(about === 'key' ? 'realm.forKey' : 'realm.forComputer')}</p> : null}
        {none === undefined ? null : <p>{none ? t('realm.noneIn', { realm: none }) : t('realm.noneAll')}</p>}
      </Stack>
    </Popover>
  );
}
