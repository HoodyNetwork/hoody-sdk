import { FIRST_PAGE, firstPage, isBareBots, isOldHome } from '@kit/firstPage';
import type { PageManifest } from '@kit/page';
import { PLANS_PATH, plansAddress } from '@kit/plansAddress';

/** The page the hash address names (the router's splat routes: the page path itself or below it; `/`, the addresses of the former
 *  Home and the bare address of the Bots are the first page). */
export function pageOfHash(pages: readonly PageManifest[], hash: string): PageManifest | undefined {
  const [address = '', part = ''] = hash.split('#').slice(1);
  const [path = '', asked = ''] = address.split('?');
  if (!path || path === '/' || isOldHome(pages, path)) return firstPage(pages);
  const first = firstPage(pages);
  if (first?.id === FIRST_PAGE && isBareBots({ pathname: path, search: Object.fromEntries(new URLSearchParams(asked)), hash: part })) return first;
  const plans = plansAddress(address + (part ? '#' + part : '')) !== null ? pages.find((p) => p.path === PLANS_PATH) : undefined;
  if (plans) return plans;
  return pages.find((p) => path === p.path || path.startsWith(`${p.path}/`));
}
