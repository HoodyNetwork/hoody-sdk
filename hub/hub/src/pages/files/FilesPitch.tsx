// Files for an account with no server: a folder as the list shows it, and the way to a server (noserver ServerPitch).
import { formatBytes, useStrings } from '@kit';
import { Rows, ThingRow } from '@kit/look';
import type { ReactNode } from 'react';
import { ServerPitch } from '../noserver/links';
import { FilesPitchWide } from './FilesPitchWide';
import strings from './pitch.strings.en.json';
import { KindSign } from './places/KindSign';

export function FilesPitch({ before }: { before: ReactNode }) {
  const t = useStrings(strings);
  return (
    <ServerPitch
      title={t('title')}
      why={t('why')}
      fact="disk"
      now={['mail', 'vault', 'ready']}
      before={before}
      example={
        <Rows label={t('list')}>
          <ThingRow sign="folder" name="projects" line={t('folder')} />
          <ThingRow sign="folder" name="photos" line={t('folder')} />
          <ThingRow mark={<KindSign kind="image" label={t('image')} size={24} />} name="cover.jpg" line={t('image')} end={formatBytes(1_300_000)} />
          <ThingRow mark={<KindSign kind="pdf" label={t('pdf')} size={24} />} name="report.pdf" line={t('pdf')} end={formatBytes(482_000)} />
          <ThingRow mark={<KindSign kind="sheet" label={t('sheet')} size={24} />} name="budget.xlsx" line={t('sheet')} end={formatBytes(49_000)} />
        </Rows>
      }
      wide={<FilesPitchWide />}
    />
  );
}
