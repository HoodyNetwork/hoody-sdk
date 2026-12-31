// Apps for an account with no server: six apps of the shelf with their own logos, and the way to a server (noserver ServerPitch).
import { useStrings } from '@kit';
import { ThingTiles } from '@kit/look';
import type { ReactNode } from 'react';
import { Desk, DeskWindow, ServerPitch, screens } from '../noserver/links';
import s from './AppPitch.module.css';
import strings from './pitch.strings.en.json';
import { AppLogo } from './shelf/AppLogo';

const APPS = [
  { id: 'claude', name: 'Claude Code', words: 'agent' },
  { id: 'codex', name: 'Codex CLI', words: 'agent' },
  { id: 'vscodium', name: 'VSCodium', words: 'editor' },
  { id: 'firefox', name: 'Firefox', words: 'browser' },
  { id: 'jupyterlab', name: 'JupyterLab', words: 'notebooks' },
  { id: 'gimp', name: 'GIMP', words: 'pictures' },
] as const;

export function AppPitch({ before }: { before: ReactNode }) {
  const t = useStrings(strings);
  const apps = <ThingTiles label={t('list')} items={APPS.map((x) => ({ id: x.id, name: x.name, words: t(x.words), mark: <AppLogo names={[x.id, x.name]} size={24} /> }))} />;
  return (
    <ServerPitch
      title={t('title')}
      why={t('why')}
      fact="ram"
      now={['ready', 'board', 'mail', 'vault']}
      before={before}
      example={apps}
      wide={(
        <div className={s.split}>
          <div className={s.apps}>{apps}</div>
          <Desk>
            <DeskWindow screen={screens.UPLOAD_CODE} />
            <DeskWindow screen={screens.RETRY_TEST} second />
          </Desk>
        </div>
      )}
    />
  );
}
