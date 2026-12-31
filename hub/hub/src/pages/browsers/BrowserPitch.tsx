// Browsers for an account with no server: browsers as the wall shows them, each with the page that is open in it, and the way to a
// server (noserver ServerPitch).
import { useStrings } from '@kit';
import { Rows, ThingRow } from '@kit/look';
import type { ReactNode } from 'react';
import { ServerPitch } from '../noserver/links';
import s from './BrowserPitch.module.css';
import { SampleScreen } from './SampleScreen';
import strings from './pitch.strings.en.json';

export function BrowserPitch({ before }: { before: ReactNode }) {
  const t = useStrings(strings);
  const release = <ThingRow sign="window" name="github.com" line="web-app" state={{ tone: 'on', label: t('works') }} />;
  const asks = <ThingRow sign="window" name="status.example.org" line="web-app" state={{ tone: 'wait', label: t('waits') }} />;
  const docs = <ThingRow sign="window" name="docs.hoody.com" line="try-out" state={{ tone: 'off', label: t('free') }} />;
  const screen = (site: string) => <div className={s.screen}><SampleScreen captcha={false} site={site} /></div>;
  return (
    <ServerPitch
      title={t('title')}
      why={t('why')}
      fact="computers"
      now={['board', 'domain', 'mail', 'ready']}
      before={before}
      example={<><Rows label={t('list')}>{release}{asks}</Rows>{screen('github.com')}</>}
      wide={(
        <div className={s.wall}>
          <div className={s.tile}><Rows>{release}</Rows>{screen('github.com')}</div>
          <div className={s.tile}><Rows>{asks}</Rows>{screen('status.example.org')}</div>
          <div className={s.tile} data-third=""><Rows>{docs}</Rows>{screen('docs.hoody.com')}</div>
        </div>
      )}
    />
  );
}
