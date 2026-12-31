// The page's three places as tabs in the head of each, at every width: the left menu has one row for the page.
import { Tabs, useGo, useStrings } from '@kit';
import { links } from '../links';
import type { TabId } from '../screens';
import strings from '../strings.en.json';

const HREF: Readonly<Record<TabId, string>> = { inbox: links.inbox, notices: links.notices, learn: links.learn };

export function PlaceLinks({ current }: { current: TabId }) {
  const t = useStrings(strings);
  const go = useGo();
  return (
    <Tabs<TabId>
      label={t('h.tabs.label')}
      items={[
        { id: 'inbox', label: t('h.tab.inbox') },
        { id: 'notices', label: t('h.tab.notices') },
        { id: 'learn', label: t('h.tab.learn') },
      ]}
      value={current}
      onChange={(id) => { if (id !== current) go(HREF[id]); }}
      shown={3}
    />
  );
}
