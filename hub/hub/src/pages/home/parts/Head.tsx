// The head of the overview on a web page: the one head of the Hub. What the top bar says already (the
// realm, the computer) is not said again. The page's notices stand under it.
import { PageLead } from '@kit/look';
import type { ReactNode } from 'react';
import h from './home.module.css';

export function Head({ title, why, more, action, short, children }: { title: string; why?: ReactNode; more?: ReactNode; /** The one button of the page. */ action?: ReactNode; short?: string; children?: ReactNode }) {
  return (
    <div className={h.head}>
      <PageLead sign="bot" title={title} why={why} more={more} action={action} short={short} />
      {children}
    </div>
  );
}
