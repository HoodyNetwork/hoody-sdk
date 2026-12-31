// What the AI and the Bots page give the panel beside the talk (kit/chat/side/SidePanel.tsx): the Board's program frames, the Files page's reads and the doors to the
// same things at full size. The panel imports no page itself.
import { useMemo } from 'react';
import { useRealms, type Target } from '@core';
import { LinkButton, Button, useStrings } from '@kit';
import { terminalsAt, useInlineProgramUrls } from '../../board/links';
import { browserLink, useWorkers } from '../../browsers/links';
import { links as filesLinks } from '../../files/hrefs';
import type { Door } from '../crew/Shelf';
import type { SideHost } from '@kit/chat/side/SidePanel';
import { Files } from './Files';
import { Note, Page, Program } from './Program';
import strings from '@kit/chat/side/side.strings.en.json';

function NewTab({ program, target, n = 1 }: { program: 'terminal' | 'browser'; target: Target; n?: number }) {
  const t = useStrings(strings);
  const urls = useInlineProgramUrls(program, n, target);
  return urls && <LinkButton href={urls.shareUrl} size="sm" variant="ghost" iconEnd="external">{t('bench.newTab')}</LinkButton>;
}
function ToPage({ href, go }: { href: string; go: (href: string) => void }) {
  const t = useStrings(strings);
  return <Button size="sm" variant="ghost" icon="external" onPress={() => go(href)}>{t('bench.page')}</Button>;
}

/** `sid`: the agent's chat. The browser it was given on the Browsers page is the one shown; without one, the computer's first. */
export function useSideHost({ target, computer, handle, folder, doors, go, sid = '' }: { target: Target | null; computer: string; handle: string; folder: string; doors: readonly Door[]; go: (href: string) => void; sid?: string }): SideHost | null {
  const workers = useWorkers();
  const own = target && sid ? workers.ownOf(sid, target.container.id) : undefined;
  const n = own?.n ?? 1;
  const browserAt = own?.at ?? (handle ? `${handle}:1` : '');
  const realm = useRealms().selected;
  return useMemo(() => {
    if (!target) return null;
    const id = target.container.id;
    const outside: SideHost['outside'] = (v, at, which = 1) => {
      if (v === 'browser' && browserAt) return <><ToPage go={go} href={browserLink(browserAt)} /><NewTab program={v} target={target} n={n} /></>;
      if (v === 'terminal' || v === 'browser') return <NewTab program={v} target={target} n={v === 'terminal' ? which : 1} />;
      const door = doors.find((d) => d.id === v);
      if (!door) return null;
      return <ToPage go={go} href={v === 'files' && handle && at ? filesLinks.file(handle, at, id) : door.href} />;
    };
    return {
      program: (v, hidden, which = 1) => { const at = v === 'browser' ? n : v === 'terminal' ? which : 1; return <Program key={v + id + (v === 'desktop' ? '' : at)} program={v} n={at} target={target} computer={computer} hidden={hidden} />; },
      page: (url, hidden) => <Page url={url} hidden={hidden} />,
      note: (note, hidden) => <Note note={note} hidden={hidden} />,
      files: (p) => <Files target={target} folder={folder} outside={outside('files', p.at)} {...p} />,
      outside,
      terminals: {
        fresh: async (taken) => (await terminalsAt()).freshTerminal(target, realm, taken),
        running: async (signal) => (await terminalsAt()).runningTerminals(target, signal),
        end: async (which) => (await terminalsAt()).endTerminal(target, which),
      },
    };
  }, [target, computer, handle, folder, doors, go, n, browserAt, realm]);
}
