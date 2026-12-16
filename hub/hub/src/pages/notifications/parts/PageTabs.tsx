// The views of the page: Inbox (/notifications), Notices (/notifications/notices) and Get notified
// (/notifications/learn), drawn through each layout's view switch (`views`) as route links so Back walks between them.
import { countText, useGo, useShellData, useStrings, type PageViews } from '@kit';
import { links } from '../links';
import type { TabId } from '../screens';
import strings from '../strings.en.json';

export type { TabId };

/** The Inbox tab's count: the unread list's own total, and the shell's count (the one beside Notifications in the
 *  sidebar) while the list has none yet, or did not load. The tab and the sidebar never say two things. */
export function useTabUnread(listTotal: number | undefined): number | undefined {
  const summary = useShellData().unread;
  return listTotal ?? summary;
}

const hrefFor = (id: TabId): string => (id === 'inbox' ? links.inbox : id === 'notices' ? links.notices : links.learn);

/** The view switch of a notifications view, drawn through its layout (`views`) with route links. */
export function usePageViews(current: TabId, unread: number | undefined): PageViews<TabId> {
  const t = useStrings(strings);
  // The page reads the exact total; the shell's summary says when the server capped it (same text as the bell).
  const capped = useShellData().unreadCapped ?? false;
  const go = useGo();
  return {
    label: t('h.tabs.label'),
    value: current,
    onChange: (id) => go(hrefFor(id)),
    hrefOf: hrefFor,
    items: [
      { id: 'inbox', label: t('h.tab.inbox'), badge: unread && unread > 0 ? countText(unread, capped) : undefined },
      { id: 'notices', label: t('h.tab.notices') },
      { id: 'learn', label: t('h.tab.learn') },
    ],
  };
}
