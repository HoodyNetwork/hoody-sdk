// Notes for an account with no server: three notes as a list shows them, and the way to a server (noserver ServerPitch).
import { useStrings } from '@kit';
import { Rows, ThingRow } from '@kit/look';
import type { ReactNode } from 'react';
import { ServerPitch } from '../../noserver/links';
import { NotesPitchWide } from './NotesPitchWide';
import strings from './pitch.strings.en.json';

export function NotesPitch({ before }: { before: ReactNode }) {
  const t = useStrings(strings);
  return (
    <ServerPitch
      title={t('title')}
      why={t('why')}
      now={['mail', 'vault', 'ready']}
      before={before}
      example={
        <Rows label={t('list')}>
          <ThingRow sign="notes" name={t('one')} line={t('one.line')} />
          <ThingRow sign="notes" name={t('two')} line={t('two.line')} />
          <ThingRow sign="notes" name={t('three')} line={t('three.line')} />
        </Rows>
      }
      wide={<NotesPitchWide />}
    />
  );
}
