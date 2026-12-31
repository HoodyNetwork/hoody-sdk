// The head of every Email screen on the web: the Hub's one page head (kit/look PageLead), given what a kit header takes.
// A terminal keeps the kit's own header.
import { hostEnv } from '@core';
import { Button, TablePage, type PageHeaderProps, type PageViews } from '@kit';
import { LookPage, PageLead, type PageLeadProps } from '@kit/look';
import { ViewStrip } from '@kit/layouts/views';
import { useStrings } from '@kit/strings';
import type { ReactNode } from 'react';
import lanes from './Lanes.strings.en.json';
import s from './MailLead.module.css';

export type MailHeader = Pick<PageHeaderProps, 'subtitle' | 'context' | 'actions' | 'menu' | 'primary' | 'primaryQuiet' | 'primaryAsFab'> & { title: string; sign?: PageLeadProps['sign']; /** The button's one word where a phone has no room for all of them. */ short?: string };

export function MailLead({ title, sign = 'mail', subtitle, context, actions, menu, primary, primaryQuiet, short }: MailHeader) {
  const tl = useStrings(lanes);
  return (
    <div className={s.head}>
      <PageLead sign={sign} title={title} why={subtitle} short={primary ? short ?? tl('short.new') : undefined}
        more={actions || menu ? <>{menu}{actions}</> : undefined}
        action={primary && (
          <Button variant={primaryQuiet ? 'secondary' : 'primary'} icon={primary.icon} onPress={primary.onPress} isDisabled={primary.isDisabled} disabledReason={primary.disabledReason}>{primary.label}</Button>
        )} />
      {context}
    </div>
  );
}

/** Where a list page puts its head: above the list on the web, in the kit's header in a terminal. */
export function headOf({ sign, short, ...header }: MailHeader, below?: ReactNode): { header?: Omit<MailHeader, 'sign' | 'short'>; toolbar?: ReactNode } {
  return hostEnv().browserPage === true ? { toolbar: <><MailLead {...header} sign={sign} short={short} />{below}</> } : { header, ...(below ? { toolbar: below } : {}) };
}

/** A settings screen: the head, its views, its notices, then one list that fills the height. */
export function LeadPage<K extends string = string>({ header: { sign, short, ...header }, first, views, notice, stats, children }: { header: MailHeader; /** What waits for an answer: over the views, on the web. */ first?: ReactNode; views?: PageViews<K>; notice?: ReactNode; stats?: ReactNode; children: ReactNode }) {
  if (hostEnv().browserPage !== true) return <TablePage header={header} views={views} notice={notice} stats={stats}>{children}</TablePage>;
  return (
    <LookPage className={s.page!}>
      <MailLead {...header} sign={sign} short={short} />
      {first}
      {views && <ViewStrip views={views} />}
      {notice && <div className={s.notices}>{notice}</div>}
      {stats}
      <div className={s.body} data-head-main="" data-section-gap="">{children}</div>
    </LookPage>
  );
}
