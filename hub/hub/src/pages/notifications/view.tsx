// The notifications page: the Inbox (/notifications), the Notices about your servers (/notifications/notices) and the
// Get notified guide (/notifications/learn). The Inbox is the page's own chunk; Notices (with its conversation drawer)
// and the guide arrive the first time their tab is opened.
import { lazyPanel, matchScreen, Skeleton, useSubPath } from '@kit';
import { Inbox } from './parts/Inbox';
import { SCREENS } from './screens';

const WAIT = { fallback: <Skeleton variant="detail" /> };
const Learn = lazyPanel(() => import('./parts/Learn'), 'Learn', WAIT);
const Notices = lazyPanel(() => import('./parts/Notices'), 'Notices', WAIT);

export default function NotificationsPage() {
  const tab = matchScreen(useSubPath('/notifications'), SCREENS)?.id ?? 'inbox';
  if (tab === 'inbox') return <Inbox />;
  return tab === 'learn' ? <Learn /> : <Notices />;
}
