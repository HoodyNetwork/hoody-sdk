// Desktop 1 of a computer in a place of another page (Home): the frame alone, with the address, the rights and the login door of
// the Desktop tab (DesktopFrame.tsx). The desktop address starts the desktop and goes on to its display. The page around it says
// how it is (`onState`) and has the ways out.
import { noteComputerOpened, useOwnProject, type Target } from '@core';
import { ProgramDoor } from '@kit';
import { useEffect, useRef } from 'react';
import { DESKTOP_FRAME_SANDBOX, DESKTOP_SLOW_MS, desktopFrameAllow } from '../desktop';
import type { Computer } from '../types';
import { desktopUrl, desktopViewerUrl } from '../urls';
import d from './Desktop.module.css';
import { SampleDesktop } from './inside/desktop/Sample';

export interface DesktopHereProps {
  /** Which desktop: the first one, unless said. */
  n?: number;
  target: Target;
  title: string;
  inTabOrder: boolean;
  onState: (s: 'loading' | 'loaded' | 'slow' | 'nowhere') => void;
}

/** What an address needs of a computer. */
const addressed = (t: Target): Computer => ({ id: t.container.id, name: '', status: 'running', project_id: t.project.id, ...(t.container.server_name ? { server_name: t.container.server_name } : {}) });

export function DesktopHere({ n = 1, target, title, inTabOrder, onState }: DesktopHereProps) {
  const own = useOwnProject(target.project.id) === true;
  const at = addressed(target);
  const url = desktopUrl(at, n);
  const say = useRef(onState);
  useEffect(() => { say.current = onState; });
  const seen = useRef(false);
  useEffect(() => {
    if (!url) { say.current('nowhere'); return undefined; }
    // Drawn anew (the computer restarted, another desktop): the page around it may still hold the last one's "loaded".
    if (!seen.current) say.current('loading');
    const id = setTimeout(() => { if (!seen.current) say.current('slow'); }, DESKTOP_SLOW_MS);
    return () => clearTimeout(id);
  }, [url]);
  if (!url) return null;
  const loaded = () => {
    seen.current = true;
    say.current('loaded');
  };
  return (
    <ProgramDoor href={url} onAsks={(asks) => { if (asks) loaded(); else if (!seen.current) say.current('loading'); }}>
      {/* A frame takes its rights when it loads: a changed right to the clipboard draws a new one. */}
      <iframe
        key={own ? 'own' : 'other'}
        className={d.frame}
        src={url}
        title={title}
        sandbox={DESKTOP_FRAME_SANDBOX}
        allow={desktopFrameAllow([url, desktopViewerUrl(at, n)], { clipboardRead: own })}
        referrerPolicy="no-referrer"
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- only the program in front is a tab stop
        tabIndex={inTabOrder ? 0 : -1}
        onLoad={() => { loaded(); noteComputerOpened(url); }}
      />
      {__HUB_FIXTURES__ ? <SampleDesktop url={url} /> : null}
    </ProgramDoor>
  );
}
