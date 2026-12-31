// Which of the two is open: the page Plans (what one can get), or the list of one's own servers under Computers.
import { usePathname } from '@kit/nav';
import { PLANS_PATH } from '@kit/plansAddress';

/** The list of one's own servers, a view of the page Computers. */
export const OWN_SERVERS = '/computers/servers';

export const isPlans = (path: string): boolean => path === PLANS_PATH || path.startsWith(`${PLANS_PATH}/`);
export const usePlansOpen = (): boolean => isPlans(usePathname());
