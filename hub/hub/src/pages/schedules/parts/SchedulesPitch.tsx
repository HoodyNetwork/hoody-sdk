// Schedules for an account with no server: what runs next, as the page lists it, and the way to a server (noserver ServerPitch).
import { useStrings } from '@kit';
import { Rows, ThingRow } from '@kit/look';
import type { ReactNode } from 'react';
import { ServerPitch } from '../../noserver/links';
import { SchedulesPitchWide } from './SchedulesPitchWide';
import strings from './pitch.strings.en.json';

export function SchedulesPitch({ before }: { before: ReactNode }) {
  const t = useStrings(strings);
  return (
    <ServerPitch
      title={t('title')}
      why={t('why')}
      fact="computers"
      now={['ready', 'mail', 'vault']}
      before={before}
      example={
        <Rows label={t('list')}>
          {/* The time is the row's state: on a phone it stands under the name and leaves the name its room. */}
          <ThingRow sign="terminal" name={t('one')} line={t('one.line')} state={{ tone: 'soon', label: t('one.next') }} />
          <ThingRow sign="web" name={t('two')} line={t('two.line')} state={{ tone: 'soon', label: t('two.next') }} />
          <ThingRow sign="ai" name={t('three')} line={t('three.line')} state={{ tone: 'soon', label: t('three.next') }} />
        </Rows>
      }
      wide={<SchedulesPitchWide />}
    />
  );
}
