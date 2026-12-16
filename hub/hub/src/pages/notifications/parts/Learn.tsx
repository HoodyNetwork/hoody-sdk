// "Get notified": what you get notified about, where you see it, browser alerts and phones. A SettingsPage so
// the four sections share the section rail; #kinds / #where / #browser / #phone deep-link (the hints on other
// pages and the bell point here). The browser card owns the permission state machine.
import { SECTIONS, hostEnv, isSectionId } from '@core';
import { FaqLink, Heading, Icon, ItemList, Row, RowNote, SettingsPage, Stack, StatusPill, useLocationHash, useStrings, type FaqItem, type IconName, type Translate } from '@kit';
import { useEffect, useRef } from 'react';
import { useAccountId, useBrowserOverride, useUnreadCount } from '../data';
import { pageFaq } from '../faq';
import { GROUPS } from '../logic';
import strings from '../strings.en.json';
import { BrowserCard } from './BrowserCard';
import { landOnSection } from './landSection';
import { usePageViews, useTabUnread } from './PageTabs';
import s from './Learn.module.css';

/** Each kind of notice as a row. A row list with literal keys, so the search index can read every label. */
const kindRows = (t: Translate<typeof strings>) => ({
  failed: { label: t('h.item.failed') },
  running: { label: t('h.item.running') },
  expired: { label: t('h.item.expired') },
  rental: { label: t('h.item.rental') },
  order: { label: t('h.item.order') },
  share: { label: t('h.item.share') },
  reminder: { label: t('h.item.reminder') },
  renewed: { label: t('h.item.renewed') },
  stopped: { label: t('h.item.stopped') },
  deleted: { label: t('h.item.deleted') },
  security: { label: t('h.item.security') },
  keys: { label: t('h.item.keys') },
  payment: { label: t('h.item.payment') },
  projects: { label: t('h.item.projects') },
  standing: { label: t('h.item.standing') },
  maintenance: { label: t('h.item.maintenance') },
  announce: { label: t('h.item.announce') },
});

/** One way a notice reaches you: its name, one line, and a link to the answer that explains it. */
function Way({ icon, title, line, item, more, web }: { icon: IconName; title: string; line: string; item: FaqItem; more: string; web: boolean }) {
  if (!web) {
    return (
      <Stack gap={1}>
        <Row gap={2} align="center">
          <Icon name={icon} size="sm" />
          <Heading>{title}</Heading>
        </Row>
        <RowNote>{line}</RowNote>
        <FaqLink item={item}>{more}</FaqLink>
      </Stack>
    );
  }
  return (
    <div className={s.way}>
      <div className={s.wayTitle}>
        <Icon name={icon} size="sm" /> {title}
      </div>
      <RowNote>{line}</RowNote>
      <FaqLink item={item}>{more}</FaqLink>
    </div>
  );
}

/** The "Get notified" tab of the notifications page. */
export function Learn() {
  const t = useStrings(strings);
  const web = hostEnv().browserPage === true;
  const unread = useTabUnread(useUnreadCount());
  const views = usePageViews('learn', unread);
  const account = useAccountId();
  const { loading, override } = useBrowserOverride();
  const { items, byId } = pageFaq(t);
  const kinds = kindRows(t);

  // The anchor this page was opened on ('/notifications/learn#kinds' gives 'kinds'), read once: the landing is on arrival.
  const anchor = useLocationHash();
  const arrivedOn = useRef(anchor);
  useEffect(() => {
    const id = arrivedOn.current;
    const section = SECTIONS.find((x) => id === x || id.endsWith(`#${x}`));
    if (!section || !isSectionId(section)) return;
    landOnSection(section);
  }, []);

  const sections = [
    {
      id: 'kinds',
      title: t('h.kinds.h'),
      description: t('h.kinds.lead'),
      content: (
        <Stack gap={4}>
          {/* One group per kind of notice: body-weight sentence with dot+word channel meta on the right. */}
          {GROUPS.map(({ id, items: groupItems, mail }) => {
            const headId = `kinds-${id}`;
            if (!web) {
              return (
                <Stack key={id} gap={2}>
                  <Heading id={headId}>{t(`h.group.${id}`)}</Heading>
                  <ItemList
                    label={t(`h.group.${id}`)}
                    items={groupItems.map((item) => {
                      const alsoEmail = mail.includes(item);
                      return {
                        id: item,
                        title: kinds[item].label,
                        status: { tone: alsoEmail ? 'ok' : 'neutral', label: t(alsoEmail ? 'h.goes.hubEmail' : 'h.goes.hub') },
                      };
                    })}
                  />
                </Stack>
              );
            }
            return (
              <div key={id} role="group" aria-labelledby={headId} className={s.kindGroup}>
                <Heading id={headId}>
                  {t(`h.group.${id}`)}
                </Heading>
                <ul className={s.kindList}>
                  {groupItems.map((item) => {
                    const row = kinds[item];
                    const alsoEmail = mail.includes(item);
                    return (
                      <li key={item} className={s.kindRow} data-kind-row={item}>
                        <bdi>{row.label}</bdi>
                        <StatusPill tone={alsoEmail ? 'ok' : 'neutral'} dot>
                          {t(alsoEmail ? 'h.goes.hubEmail' : 'h.goes.hub')}
                        </StatusPill>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
          <FaqLink item={byId.kinds}>{t('h.kinds.more')}</FaqLink>
        </Stack>
      ),
    },
    {
      id: 'where',
      title: t('h.where.h'),
      content: web ? (
        <div className={s.ways}>
          <Way web icon="bell" title={t('h.where.bell.h')} line={t('h.where.bell.short')} item={byId.bellInbox} more={t('h.where.bell.more')} />
          <Way web icon="board" title={t('h.where.inbox.h')} line={t('h.where.inbox.short')} item={byId.bellInbox} more={t('h.where.inbox.more')} />
          <Way web icon="browser" title={t('h.where.browser.h')} line={t('h.where.browser.short')} item={byId.browser} more={t('h.where.browser.more')} />
          <Way web icon="mail" title={t('h.where.email.h')} line={t('h.where.email.short')} item={byId.email} more={t('h.where.email.more')} />
        </div>
      ) : (
        <Stack gap={3}>
          <Way web={false} icon="bell" title={t('h.where.bell.h')} line={t('h.where.bell.short')} item={byId.bellInbox} more={t('h.where.bell.more')} />
          <Way web={false} icon="board" title={t('h.where.inbox.h')} line={t('h.where.inbox.short')} item={byId.bellInbox} more={t('h.where.inbox.more')} />
          <Way web={false} icon="browser" title={t('h.where.browser.h')} line={t('h.where.browser.short')} item={byId.browser} more={t('h.where.browser.more')} />
          <Way web={false} icon="mail" title={t('h.where.email.h')} line={t('h.where.email.short')} item={byId.email} more={t('h.where.email.more')} />
        </Stack>
      ),
    },
    {
      id: 'browser',
      title: t('h.browser.h'),
      description: t('h.browser.what'),
      // The choice is the shown account's (keyed by its uid): no card until that account is known, and a new
      // card (fresh state) for another one.
      content:
        loading || !account.data ? null : (
          <BrowserCard key={`${account.data.id}:${override ? JSON.stringify(override) : 'real'}`} uid={account.data.id} override={override} />
        ),
    },
    {
      id: 'phone',
      title: t('h.phone.h'),
      content: (
        <Stack gap={2}>
          <RowNote>{t('h.phone.open')}</RowNote>
          <RowNote>{t('h.phone.alerts')}</RowNote>
          <Row gap={2} wrap>
            <FaqLink item={byId.iphone}>{t('h.phone.ios.h')}</FaqLink>
            <FaqLink item={byId.android}>{t('h.phone.android.h')}</FaqLink>
          </Row>
        </Stack>
      ),
    },
  ];

  return (
    <SettingsPage header={{ title: t('title'), subtitle: t('lead'), tabsFollow: true }} views={views} sections={sections} faq={{ items }} />
  );
}
