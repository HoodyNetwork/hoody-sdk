// The notifications page: the Inbox (/notifications), the Notices about your servers (/notifications/notices) and the
// Get notified guide (/notifications/learn). The Inbox is the page's own chunk; Notices (with its conversation drawer)
// and the guide arrive the first time their tab is opened.
import { matchScreen, Skeleton, useSubPath } from '@kit';
import { lazy, Suspense } from 'react';
import { Inbox } from './parts/Inbox';
import { SCREENS } from './screens';

const Learn = lazy(() => import('./parts/Learn').then((m) => ({ default: m.Learn })));
const Notices = lazy(() => import('./parts/Notices').then((m) => ({ default: m.Notices })));

export default function NotificationsPage() {
  const tab = matchScreen(useSubPath('/notifications'), SCREENS)?.id ?? 'inbox';
  if (tab === 'inbox') return <Inbox />;
  return <Suspense fallback={<Skeleton variant="detail" />}>{tab === 'learn' ? <Learn /> : <Notices />}</Suspense>;
}
