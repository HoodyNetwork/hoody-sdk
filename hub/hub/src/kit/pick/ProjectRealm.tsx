// ProjectRealm: what a project is, what a realm is and when to use which, in one card. It is the only place in the Hub that says it:
// the sign beside Project (ProjectHelp) and the "?" beside Realms (RealmHelp) both open it, so the two words are always read together.
//   <SettingRow label={t('field.project')} info={<ProjectHelp />}>
import { IconButton } from '../controls/Button';
import { Stack } from '../layouts/Stack';
import { Popover } from '../overlays/Popover';
import { useStrings } from '../strings';
import { ProjectMark, ProjectRealmDrawing, RealmMark } from './ProjectRealmDrawing';
import s from './ProjectRealm.module.css';
import strings from './strings.en.json';

/** The two words side by side. The drawing's own marks stand before each word, so they are its legend. */
export function ProjectRealm() {
  const t = useStrings(strings);
  return (
    <Stack gap={3}>
      <ProjectRealmDrawing />
      <div className={s.word}>
        <ProjectMark />
        <div>
          <p><strong>{t('pr.project')}</strong></p>
          <p>{t('pr.projectIs')}</p>
        </div>
      </div>
      <div className={s.word}>
        <RealmMark />
        <div>
          <p><strong>{t('pr.realm')}</strong></p>
          <p>{t('pr.realmIs')}</p>
        </div>
      </div>
      <p>{t('pr.each')}</p>
    </Stack>
  );
}

/** Explain projects beside the field that chooses one. */
export function ProjectHelp() {
  const t = useStrings(strings);
  return (
    <Popover label={t('pr.help')} title={t('pr.title')} width="lg" placement="bottom start"
      trigger={<IconButton icon="info" size="xs" variant="ghost" label={t('pr.help')} />}>
      <ProjectRealm />
    </Popover>
  );
}
