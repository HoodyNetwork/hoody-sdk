// Schedules on a wide page without a server: what runs next, and what two of them wrote the last time.
import { useStrings } from '@kit';
import { Rows, ThingRow } from '@kit/look';
import { Cut, CutPane, Desk, DeskWindow, screens } from '../../noserver/links';
import strings from './pitch.strings.en.json';

export function SchedulesPitchWide() {
  const t = useStrings(strings);
  return (
    <Cut
      list={(
        <Rows label={t('list')}>
          <ThingRow sign="terminal" name={t('one')} line={t('one.line')} state={{ tone: 'soon', label: t('one.next') }} selected />
          <ThingRow sign="web" name={t('two')} line={t('two.line')} state={{ tone: 'soon', label: t('two.next') }} />
          <ThingRow sign="ai" name={t('three')} line={t('three.line')} state={{ tone: 'soon', label: t('three.next') }} />
        </Rows>
      )}
    >
      <CutPane name={t('one')} end={t('one.line')} flush><Desk sky><DeskWindow screen={screens.BACKUP_RUN} /></Desk></CutPane>
      <CutPane name={t('three')} end={t('three.line')} flush third><Desk sky><DeskWindow screen={screens.ISSUE_FIXED} /></Desk></CutPane>
    </Cut>
  );
}
