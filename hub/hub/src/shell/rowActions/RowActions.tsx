// The one menu behind every "..." of the left lists. Its code and the computers' windows load with the first press, and stay: what
// was started there is told there, whatever page is open by then.
import { useEffect, useSyncExternalStore } from 'react';
import { useCore } from '@core';
import { showToast } from '@kit';
import { lazyPanel } from '@kit/lazyPanel';
import { canReload, reloadPage } from '@kit/lazyPanel.reload';
import { quick } from '@kit/quick/ask';
import { sshWindow } from '@kit/quick/ssh';
import { useStrings } from '@kit/strings';
import strings from './strings.en.json';

type Host = (p: { closed?: boolean }) => React.ReactNode;
// Code that did not arrive draws nothing. It is said, and what was asked is dropped (`lost`): the next press loads it again.
const quiet = { failed: 'nothing' as const, closed: (p: Readonly<Record<string, unknown>>) => p.closed === true };
const load = Object.values(import.meta.glob<{ QuickHost: Host }>('../../pages/computers/quick/Host.tsx'))[0];
const QuickHost = load && lazyPanel(load, 'QuickHost', quiet);

const loadServer = Object.values(import.meta.glob<{ ServerHost: Host }>('../../pages/billing/quick/Host.tsx'))[0];
const ServerHost = loadServer && lazyPanel(loadServer, 'ServerHost', quiet);

const loadSsh = Object.values(import.meta.glob<{ SshHost: Host }>('../../pages/board/quick/Host.tsx'))[0];
const SshHost = loadSsh && lazyPanel(loadSsh, 'SshHost', quiet);
/** Whether this Hub holds the window that connects to an SSH server. */
export const HAS_SSH_WINDOW = !!loadSsh;

/** Whether this Hub holds the menu of a computer, and of a server. Without it a row shows no dots. */
export const HAS_MENU = !!load;
export const HAS_SERVER_MENU = !!loadServer;
if (HAS_MENU) quick.hosted();

let asked = false, askedServer = false;
const read = () => (asked ||= (quick.menu() !== null && !quick.menu()?.of) || quick.todo().length > 0);
const readServer = () => (askedServer ||= quick.menu()?.of?.kind === 'server');

export function RowActions() {
  const on = useSyncExternalStore(quick.subscribe, read, () => false);
  const { account } = useCore();
  // What was asked for belongs to the account that asked, also while its window is still loading.
  useEffect(() => () => { quick.clear(); sshWindow.close(); }, [account]);
  const server = useSyncExternalStore(quick.subscribe, readServer, () => false);
  const t = useStrings(strings);
  const menu = useSyncExternalStore(quick.subscribe, quick.menu, quick.menu);
  const todo = useSyncExternalStore(quick.subscribe, quick.todo, quick.todo);
  const [ofServer, ofComputer] = [menu?.of !== undefined, (menu !== null && !menu.of) || todo.length > 0];
  const ssh = useSyncExternalStore(sshWindow.subscribe, () => sshWindow.asked() !== null, () => false);
  const lost = () => {
    quick.clear();
    sshWindow.close();
    showToast({ tone: 'error', title: t('lost'), body: t('lost.body'), ...(canReload() ? { action: { from: 'any' as const, label: t('lost.reload'), onAction: reloadPage } } : {}) });
  };
  useEffect(() => { if (ofComputer) load?.().catch(lost); }, [ofComputer]); // eslint-disable-line react-hooks/exhaustive-deps -- once for each time something is asked
  useEffect(() => { if (ofServer) loadServer?.().catch(lost); }, [ofServer]); // eslint-disable-line react-hooks/exhaustive-deps -- as above
  useEffect(() => { if (ssh) loadSsh?.().catch(lost); }, [ssh]); // eslint-disable-line react-hooks/exhaustive-deps -- as above
  return <>
    {ssh && SshHost && <SshHost key={'ssh' + (account ?? '')} />}
    {on && QuickHost && <QuickHost key={account ?? ''} closed={!ofComputer} />}
    {server && ServerHost && <ServerHost key={'server' + (account ?? '')} closed={!ofServer} />}
  </>;
}

/** The menu's code comes while the pointer is on a row, so the first press opens it at once. */
export const warmRowActions = () => { void load?.().catch(() => undefined); };
export const warmServerActions = () => { void loadServer?.().catch(() => undefined); };
