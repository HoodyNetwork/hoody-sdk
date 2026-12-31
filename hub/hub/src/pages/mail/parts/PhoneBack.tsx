// The head of a mailbox's, domain's or webhook's own page on a phone: the arrow every other page of the Hub has, before the name, and
// no strip of Email's places above it. Opened straight from a link there is nowhere to go back to: then it leads to the list.
import { hostEnv } from '@core';
import { useGo, useMedia, type PageHeaderProps } from '@kit';
import { BackArrow } from '@kit/look';
import { PagePlacesContext, WayBackContext } from '@kit/look/places';
import { useContext, useLayoutEffect } from 'react';
import lane from './Lanes.module.css';

/** The head's way back: the trail as given, or on a phone the arrow to where one came from (else to `list`). */
export function useWayBackHead(trail: PageHeaderProps['breadcrumbs'], list: { name: string; href: string }): Pick<PageHeaderProps, 'breadcrumbs' | 'leading'> {
  const phone = useMedia('(width < 768px)') && hostEnv().browserPage === true;
  return phone ? { leading: <PhoneBack {...list} /> } : { breadcrumbs: trail };
}

function PhoneBack({ name, href }: { name: string; href: string }) {
  const go = useGo();
  const way = useContext(WayBackContext);
  const take = useContext(PagePlacesContext)?.take;
  useLayoutEffect(() => take?.(), [take]);
  return (
    <span className={lane.back}>
      <WayBackContext value={way ?? { name, back: () => go(href) }}><BackArrow /></WayBackContext>
    </span>
  );
}
