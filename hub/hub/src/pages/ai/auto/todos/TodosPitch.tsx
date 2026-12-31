// To-dos for an account with no server: three of them in their states, and the way to a server (noserver ServerPitch).
import { useStrings } from '@kit';
import { Rows, ThingRow } from '@kit/look';
import type { ReactNode } from 'react';
import { ServerPitch } from '../../../noserver/links';
import { TodosPitchWide } from './TodosPitchWide';
import strings from './pitch.strings.en.json';

export function TodosPitch({ before }: { before: ReactNode }) {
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
          <ThingRow sign="todo" name={t('one')} line={t('one.line')} state={{ tone: 'wait', label: t('waits') }} />
          <ThingRow sign="todo" name={t('two')} line={t('two.line')} state={{ tone: 'on', label: t('works') }} />
          <ThingRow sign="todo" name={t('three')} line={t('three.line')} state={{ tone: 'off', label: t('done') }} />
        </Rows>
      }
      wide={<TodosPitchWide />}
    />
  );
}
