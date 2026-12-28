// The pane's band of unconfirmed forks: this computer and realm's fork records that no chat has replaced yet, with Check again and Hide, hidden ones
// included (labelled), and one line for each other computer and realm of the account that has some. It reads the stored records through kit/agent/forkList
// (no chat's engine), so a fork whose parent is gone, or whose record cannot be read, is still seen and checked here. Nothing is drawn when nothing is pending.
// Each row links the question about unconfirmed forks, as the chat's own band does (ask/forkBand.tsx): it stands on no screen ('link' in faq.ts).
import { useEffect, useRef } from 'react';
import { ForkPending, useForkList, useGo, usePathname, useStrings } from '@kit';
import { pageFaq } from '../faq';
import { chatLink } from '../links';
import strings from '../strings.en.json';
import type { ChatsAt } from './data';

const RE24 = /^[0-9a-f]{24}$/;

export function ForkList({ at, handle, computerName }: { at: ChatsAt; handle: string; computerName: string }) {
  const go = useGo();
  // The chat shown now, null once the page is left: a Check opens what it found only over the chat it was pressed beside.
  const pathname = usePathname();
  const shownNow = useRef<string | null>(pathname);
  useEffect(() => {
    shownNow.current = pathname;
    return () => { shownNow.current = null; };
  }, [pathname]);
  const { byId } = pageFaq(useStrings(strings));
  const one = at.realm === 'global' || RE24.test(at.realm);
  const view = useForkList(handle && one ? { computer: handle, realm: at.realm } : null, handle ? { project: at.target.project.id, id: at.target.container.id, name: computerName, server: at.target.container.server_name } : null);
  if (!view) return null;
  return (
    <ForkPending
      rows={view.rows}
      check={view.check}
      hide={view.hide}
      hidden="label"
      elsewhere={view.elsewhere}
      faqItem={byId.forkUnconfirmed}
      onOpened={(sid) => {
        const href = chatLink({ computer: handle, realm: at.realm, sid, id: at.target.container.id });
        if (!href || shownNow.current !== pathname) return false;
        go(href);
        return true;
      }}
    />
  );
}
