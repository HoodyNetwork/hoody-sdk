// The places of this page, for the left menu: it lists them below its row Notifications. The Inbox has that row's own number
// (shell/context.tsx bellCount), since all it counts stands there: unread notices, what needs the person, the Bots' new reports.
import { usePathname } from '@kit/nav';
import { useShellData, useStrings } from '@kit';
import { links } from './links';
import strings from './strings.en.json';

export function useNotificationRows() {
  const t = useStrings(strings);
  const path = usePathname();
  const { unread, waitingChats, reports, botsWaiting, needsBeside, counting, bellCounting } = useShellData();
  const inbox = counting || bellCounting ? 0 : (unread ?? 0) + (waitingChats?.length ?? 0) + (reports?.rows.length ?? 0) + (botsWaiting ?? 0) + (needsBeside ?? 0);
  return [
    { key: 'inbox', name: t('h.tab.inbox'), href: links.inbox, current: path === links.inbox, ...(inbox ? { count: inbox } : {}) },
    { key: 'notices', name: t('h.tab.notices'), href: links.notices, current: path === links.notices },
    { key: 'learn', name: t('h.tab.learn'), href: links.learn, current: path === links.learn },
  ];
}
