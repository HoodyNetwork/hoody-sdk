// "Get notified": what you get notified about, where you see it, browser alerts and phones. A SettingsPage so
// the four sections share the section rail; #kinds / #where / #browser / #phone deep-link (the hints on other
// pages and the bell point here). The browser card owns the permission state machine.
import { SECTIONS, hostEnv, isSectionId } from '@core';
import { Faq, FaqLink, Heading, Icon, Row, RowNote, SettingsPage, Skeleton, Stack, useLocationHash, useSearchParam, useStrings, type FaqItem, type IconName, type Translate } from '@kit';
import { useEffect, useRef, type ReactNode } from 'react';
import { useAccountId, useBrowserOverride, useUnreadCount } from '../data';
import { pageFaq } from '../faq';
import { GROUPS } from '../logic';
import strings from '../strings.en.json';
import { BrowserCard } from './BrowserCard';
import { KindLines } from './KindLines';
import { landOnSection } from './landSection';
import { usePageViews, useTabUnread } from './PageTabs';
import { Reach } from './Reach';
import s from './Learn.module.css';

/** Each kind of notice as a row: its whole sentence, and the short name the browser's table shows. A row list with literal
 *  keys, so the search index can read every label and name. */
const kindRows = (t: Translate<typeof strings>) => ({
  running: { label: t('h.item.running'), name: t('h.name.running') },
  expired: { label: t('h.item.expired'), name: t('h.name.expired') },
  rental: { label: t('h.item.rental'), name: t('h.name.rental') },
  order: { label: t('h.item.order'), name: t('h.name.order') },
  share: { label: t('h.item.share'), name: t('h.name.share') },
  renewed: { label: t('h.item.renewed'), name: t('h.name.renewed') },
  stopped: { label: t('h.item.stopped'), name: t('h.name.stopped') },
  deleted: { label: t('h.item.deleted'), name: t('h.name.deleted') },
  security: { label: t('h.item.security'), name: t('h.name.security') },
  keys: { label: t('h.item.keys'), name: t('h.name.keys') },
  payment: { label: t('h.item.payment'), name: t('h.name.payment') },
  domain: { label: t('h.item.domain'), name: t('h.name.domain') },
  support: { label: t('h.item.support'), name: t('h.name.support') },
  projects: { label: t('h.item.projects'), name: t('h.name.projects') },
  standing: { label: t('h.item.standing'), name: t('h.name.standing') },
  maintenance: { label: t('h.item.maintenance'), name: t('h.name.maintenance') },
  announce: { label: t('h.item.announce'), name: t('h.name.announce') },
});

/** One group of kinds under its title. On the web that line is quiet and also names the two tick columns. */
function KindGroup({ web, headId, title, children }: { web: boolean; headId: string; title: string; children: ReactNode }) {
  const t = useStrings(strings);
  if (!web) {
    return (
      <Stack gap={2}>
        <Heading id={headId}>{title}</Heading>
        {children}
      </Stack>
    );
  }
  return (
    <div role="group" aria-labelledby={headId} className={s.kindGroup}>
      <div className={s.kindHead}>
        <div id={headId} className={s.kindTitle}>
          <RowNote>{title}</RowNote>
        </div>
        <span className={s.goes} aria-hidden="true"><RowNote>{t('h.goes.hub')}</RowNote></span>
        <span className={s.goes} aria-hidden="true"><RowNote>{t('h.where.email.h')}</RowNote></span>
      </div>
      {children}
    </div>
  );
}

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
    <li className={s.way}>
      <span className={s.lead}><Icon name={icon} size="sm" tone="muted" /></span>
      <span className={s.words}>
        <bdi className={s.name}>{title}</bdi>
        <RowNote>{line}</RowNote>
      </span>
      <span className={s.wayMore}>
        <FaqLink item={item}>{more}</FaqLink>
      </span>
    </li>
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
  const isReady = !loading && account.data !== undefined;
  useEffect(() => {
    if (web && !isReady) return;
    const id = arrivedOn.current;
    const section = SECTIONS.find((x) => id === x || id.endsWith(`#${x}`));
    if (!section || !isSectionId(section)) return;
    landOnSection(section);
    arrivedOn.current = '';
  }, [web, isReady]);
  // `?section=` (the search's address): the terminal's SettingsPage follows it itself, the browser's Reach has none.
  const [asked] = useSearchParam('section');
  useEffect(() => {
    if (!web || !isReady) return;
    const section = SECTIONS.find((x) => x === asked);
    if (section && isSectionId(section)) landOnSection(section);
  }, [web, isReady, asked]);

  const groups = GROUPS.map(({ id, items: groupItems, mail }) => (
    <KindGroup key={id} web={web} headId={`kinds-${id}`} title={t(`h.group.${id}`)}>
      <KindLines label={t(`h.group.${id}`)} rows={groupItems.map((item) => ({ id: item, label: kinds[item].label, email: mail.includes(item) }))} />
    </KindGroup>
  ));
  const sections = [
    {
      id: 'kinds',
      title: t('h.kinds.h'),
      description: t('h.kinds.lead'),
      content: (
        <Stack gap={4}>
          {groups}
          <FaqLink item={byId.kinds}>{t('h.kinds.more')}</FaqLink>
        </Stack>
      ),
    },
    {
      id: 'where',
      title: t('h.where.h'),
      content: web ? (
        <div className={s.ways}>
          <ul className={s.wayList}>
            <Way web icon="bell" title={t('h.where.bell.h')} line={t('h.where.bell.short')} item={byId.bellInbox} more={t('h.where.bell.more')} />
            <Way web icon="inbox" title={t('h.where.inbox.h')} line={t('h.where.inbox.short')} item={byId.bellInbox} more={t('h.where.inbox.more')} />
            <Way web icon="pane-single" title={t('h.where.browser.h')} line={t('h.where.browser.short')} item={byId.browser} more={t('h.where.browser.more')} />
            <Way web icon="mail" title={t('h.where.email.h')} line={t('h.where.email.short')} item={byId.email} more={t('h.where.email.more')} />
          </ul>
        </div>
      ) : (
        <Stack gap={3}>
          <Way web={false} icon="bell" title={t('h.where.bell.h')} line={t('h.where.bell.short')} item={byId.bellInbox} more={t('h.where.bell.more')} />
          <Way web={false} icon="inbox" title={t('h.where.inbox.h')} line={t('h.where.inbox.short')} item={byId.bellInbox} more={t('h.where.inbox.more')} />
          <Way web={false} icon="pane-single" title={t('h.where.browser.h')} line={t('h.where.browser.short')} item={byId.browser} more={t('h.where.browser.more')} />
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

  if (web) return account.data && !loading ? <Reach key={`${account.data.id}:${override ? JSON.stringify(override) : 'real'}`} uid={account.data.id} override={override} faq={<Faq faq={{ items }} />} byId={byId} names={kinds} /> : <Skeleton variant="detail" />;
  return (
    <SettingsPage header={{ title: t('title'), subtitle: t('lead'), tabsFollow: true }} views={views} sections={sections} faq={{ items }} />
  );
}
