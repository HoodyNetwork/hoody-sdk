// The bell and its window: what needs the person, answered there (now/), then the new notifications. Their list is the Notifications
// page's own (pages/notifications/bell.tsx), loaded as it opens. On a phone the bell is the bar's only window, so what works and what
// finished stand in it too. `?win=bell` opens it.
import { useState, type ReactNode } from 'react';
import { Button } from 'react-aria-components';
import { Skeleton } from '@kit';
import { Icon } from '@kit/icons';
import { lazyPanel } from '@kit/lazyPanel';
import { useMedia } from '@kit/media';
import { useSearchParam } from '@kit/nav';
import { useStrings } from '@kit/strings';
import { unseenBots } from '@core';
import { CountMark } from '../CountMark';
import { bellAtLeast, bellCount, countText, useShellData } from '../context';
import { usePageLink } from '../pageLinks';
import shell from '../strings.en.json';
import { BarWindow } from './BarWindow';
import { NewFromBots } from './now/NewFromBots';
import { NowBody } from './now/NowBody';
import { useNow } from './now/useNow';
import { useOpenFrom } from './now/useOpenFrom';
import words from './now/strings.en.json';
import n from './now/now.module.css';
import strings from './strings.en.json';
import s from './bar.module.css';

type List = (p: { close: () => void; empty: string; onRows?: (rows: number) => void }) => ReactNode;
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
  const written = unseenBots(data.reports).length;
  const phone = useMedia('(width < 768px)');
  const [open, setOpen] = useOpenFrom(win === 'bell' || (phone && win === 'now'));
  // Several alike are one row: once the list is there it says how many rows it has, so a phone's window keeps no empty room for more.
  const [rows, setRows] = useState(6);
  if (!inbox) return null;
  const unread = bellCount(data);
  const atLeast = bellAtLeast(data);
  // The bell's number is all of it; what needs the person stands above, also the notices that do, so the list below counts the others only.
  const rest = unread === undefined ? 0 : Math.max(0, unread - needs.length - written);
  const fresh = rest ? countText(rest, data.unreadCapped) : undefined;
  // The mark stops at 99+; the name says the number itself, or that it is a lower bound.
  const label = unread ? h('top.notificationsCount', { count: `${unread}${atLeast ? '+' : ''}` }) : h('top.notifications');
  const trigger = <Button className={s.tool} aria-label={label}>
    <Icon name="bell" />
    {!!unread && <CountMark n={unread} capped={atLeast} tone="accent" className={s.bellCount} />}
  </Button>;
  return <BarWindow end wide trigger={trigger} label={h('top.notifications')} sign="bell" more={{ href: inbox.href, label: h('top.allNotifications') }} isOpen={open} onOpenChange={setOpen}>
    {(close) => <NowBody bots={{ rows: written, body: <NewFromBots close={close} /> }} needs={needs} works={phone ? works : undefined} news={Math.min(rest, rows)} close={close}>
      {BellList && <section className={n.group}>
        <h3>{w('new')}{fresh && <span>{fresh}</span>}</h3>
        <BellList close={close} empty={t('bell.empty')} onRows={setRows} />
      </section>}
    </NowBody>}
  </BarWindow>;
}
