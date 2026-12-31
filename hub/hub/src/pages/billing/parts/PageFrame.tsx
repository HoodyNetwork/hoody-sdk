// The page's frame on the web: the one head, the money notices under it, then the areas. The views stand in the menu.
import { ActionMenu, Faq, Skeleton, type DetailPageProps, type PixelSignName } from '@kit';
import { Area, Areas, LookPage, PageLead } from '@kit/look';
import type { ReactNode } from 'react';

export interface LeadProps {
  /** The open view's name. */
  title: string;
  sign: PixelSignName;
  why?: ReactNode;
  menu?: DetailPageProps['menu'];
  /** The one main button, then the quiet ones. The terminal keeps its header's own. */
  action?: ReactNode;
  /** One word for `action` where a phone has no room for its own words. */
  short?: string;
  more?: ReactNode;
}

export interface PageFrameProps extends Omit<LeadProps, 'why'>, Pick<DetailPageProps, 'header' | 'views' | 'banner' | 'state' | 'faq' | 'onSelectQuestions'> {
  /** The names of the first view's areas, while the page decides which view to open. */
  waiting: readonly [string, string];
  children: ReactNode;
}

export function BillingLead({ title, sign, why, menu, action, short, more }: LeadProps) {
  return (
    <PageLead
      title={title}
      why={why}
      scene="billing"
      sign={sign}
      action={action}
      {...(short ? { short } : {})}
      more={<>{menu?.length ? <ActionMenu items={menu} /> : null}{more}</>}
    />
  );
}

export function PageFrame({ title, sign, header, menu, banner, state, faq, onSelectQuestions, action, short, more, waiting, children }: PageFrameProps) {
  const ids = faq && onSelectQuestions ? onSelectQuestions(faq.items.map((i) => i.id)) : null;
  // In the order the view asks them: choosing comes first on Plans, paying first on the wallet.
  const items = faq && ids ? ids.flatMap((id) => faq.items.find((i) => i.id === id) ?? []) : (faq?.items ?? []);
  return (
    <LookPage>
      <BillingLead title={title} sign={sign} why={header.subtitle} menu={menu} action={action} {...(short ? { short } : {})} more={more} />
      {banner}
      {state?.kind === 'loading' ? (
        <div aria-busy="true">
          <Areas split="2-1">
            <Area sign="server" title={waiting[0]}><Skeleton variant="detail" rows={8} /></Area>
            <Area sign="wallet" title={waiting[1]}><Skeleton variant="detail" rows={4} /></Area>
          </Areas>
        </div>
      ) : children}
      {faq && items.length > 0 && <Faq faq={{ ...faq, items }} titleLevel={2} />}
    </LookPage>
  );
}
