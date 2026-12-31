// The bell and its window: what needs the person, answered there (now/), then the new notifications. Their list is the Notifications
// page's own (pages/notifications/bell.tsx), loaded as it opens. On a phone the bell is the bar's only window, so what works and what
// finished stand in it too. `?win=bell` opens it.
import type { ReactNode } from 'react';
import { Button } from 'react-aria-components';
import { Skeleton } from '@kit';
import { Icon } from '@kit/icons';
import { lazyPanel } from '@kit/lazyPanel';
import { useMedia } from '@kit/media';
import { useSearchParam } from '@kit/nav';
import { useStrings } from '@kit/strings';
import { CountMark } from '../CountMark';
import { bellAtLeast, bellCount, countText, useShellData } from '../context';
import { usePageLink } from '../pageLinks';
import shell from '../strings.en.json';
import { BarWindow } from './BarWindow';
import { NowBody } from './now/NowBody';
import { useNow } from './now/useNow';
import { useOpenFrom } from './now/useOpenFrom';
import words from './now/strings.en.json';
import n from './now/now.module.css';
import strings from './strings.en.json';
import s from './bar.module.css';

type List = (p: { close: () => void; empty: string }) => ReactNode;
const load = Object.values(import.meta.glob<{ default: List }>('../../pages/notifications/bell.tsx'))[0];
const BellList = load && lazyPanel(load, 'default', { fallback: <Skeleton rows={3} /> });

export function BellPart() {
  const t = useStrings(strings);
  const h = useStrings(shell);
  const w = useStrings(words);
  const data = useShellData();
  const inbox = usePageLink('notifications');
  const { needs, works } = useNow();
  const [win] = useSearchParam('win');
  const phone = useMedia('(width < 768px)');
  const [open, setOpen] = useOpenFrom(win === 'bell' || (phone && win === 'now'));
  if (!inbox) return null;
  const unread = bellCount(data);
  const atLeast = bellAtLeast(data);
  // The bell's number is all of it; what needs the person stands above, also the notices that do, so the list below counts the others only.
  const rest = unread === undefined ? 0 : Math.max(0, unread - needs.length - (data.reports?.rows.length ?? 0));
  const fresh = rest ? countText(rest, data.unreadCapped) : undefined;
  // The mark stops at 99+; the name says the number itself, or that it is a lower bound.
  const label = unread ? h('top.notificationsCount', { count: `${unread}${atLeast ? '+' : ''}` }) : h('top.notifications');
  const trigger = <Button className={s.tool} aria-label={label}>
    <Icon name="bell" />
    {!!unread && <CountMark n={unread} capped={atLeast} tone="accent" className={s.bellCount} />}
  </Button>;
  return <BarWindow end wide trigger={trigger} label={h('top.notifications')} sign="bell" more={{ href: inbox.href, label: h('top.allNotifications') }} isOpen={open} onOpenChange={setOpen}>
    {(close) => <NowBody needs={needs} works={phone ? works : undefined} news={Math.min(rest, 6)} close={close}>
      {BellList && <section className={n.group}>
        <h3>{w('new')}{fresh && <span>{fresh}</span>}</h3>
        <BellList close={close} empty={t('bell.empty')} />
      </section>}
    </NowBody>}
  </BarWindow>;
}
