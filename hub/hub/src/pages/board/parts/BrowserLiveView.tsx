import { useOwnProject, useRealms } from '@core';
import { Button, EmptyState, Notice, cx } from '@kit';
import { useState } from 'react';
import { computersDomain, type BoardComputer } from '../computers';
import { CATALOG, startView } from '../embed/catalog';
import { Frame, type FrameState } from './Frame';
import { useHubScheme } from './scheme';
import { useT } from './text';
import { infoFor } from './tileInfo';
import live from './browserLive.module.css';
import s from './board.module.css';

interface BrowserLiveProps {
  computer: BoardComputer;
  index: number;
  title: string;
}

/** The caller supplies the selected computer in the current realm. Viewing never starts a session. */
export function BrowserLiveView({ computer, index, title }: BrowserLiveProps) {
  const t = useT();
  const scheme = useHubScheme();
  const realms = useRealms();
  const info = infoFor('browser', {
    computer: computer.id, project: computer.project_id, program: 'browser',
    session: index, view: startView(CATALOG, 'browser')!,
  }, {
    computers: [computer], failed: false, cat: CATALOG, domain: computersDomain(),
    origin: typeof window === 'undefined' ? '' : window.location.origin, scheme, t,
  }, realms);
  const own = useOwnProject(info.url ? computer.project_id : '');
  const [state, setState] = useState<FrameState>('loading');
  const [reload, setReload] = useState(0);

  if (info.state !== 'live') return <EmptyState title={t('browser.stoppedTitle')} body={t('browser.stopped', { computer: computer.name })} />;
  if (!info.url) return <EmptyState title={t('tile.noAddress')} />;
  return (
    <div className={cx(s.body, live.fill)}>
      {state === 'slow' && (
        <Notice block level="warn" title={t('tile.slow', { name: title })}>
          <Button onPress={() => setReload((n) => n + 1)}>{t('tile.reload')}</Button>
        </Notice>
      )}
      <Frame key={JSON.stringify([info.url, own === true, reload])} src={info.url} title={title}
        clipboardRead={own === true} inTabOrder onState={setState} register={() => undefined} />
    </div>
  );
}
