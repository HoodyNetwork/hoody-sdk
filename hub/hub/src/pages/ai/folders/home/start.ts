// "New chat" of a folder: New chat with this folder chosen, on the computer the folder is on. New chat works on the top bar's computer,
// so that one is chosen first where another one stands there; the address names the computer too, so the folder is never taken for another.
import { useShellData } from '@kit/hooks';
import { useAiRealm } from '../../aiRealm';
import { links } from '../../links';
import type { FolderAt } from '../data';

const RE24 = /^[0-9a-f]{24}$/;

/** An AI page's address that shows the folder's realm: as it is where that page shows this realm already, else with the realm to
 *  switch to. Undefined where no link leads: a page of one realm is never switched to Global. */
export function useInRealm(at: FolderAt): (href: string) => string | undefined {
  const { realm } = useAiRealm();
  return (href) => (realm === at.realm ? href : RE24.test(at.realm) ? `${href}${href.includes('?') ? '&' : '?'}open_realm=${at.realm}` : undefined);
}

/** The address of New chat for the folder, and what has to be done before one goes there. */
export function useNewChatIn(at: FolderAt): { href: string; before: () => void } {
  const { computerId, realmId, setComputer } = useShellData();
  const id = at.target.container.id;
  const q = new URLSearchParams({ folder: at.cwd, on: id.slice(-12) });
  // Another realm stands in the top bar than the folder's: the shell switches to it.
  if (RE24.test(at.realm) && realmId !== 'all' && realmId !== at.realm) q.set('open_realm', at.realm);
  // All realms stay in the top bar; the folder's own is the one that stands chosen for the chat.
  if (RE24.test(at.realm) && realmId === 'all') q.set('in', at.realm);
  return { href: `${links.newChat}?${q.toString()}`, before: () => { if (computerId !== id) setComputer?.(id); } };
}
