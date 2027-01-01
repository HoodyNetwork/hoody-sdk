// The head of a page that the kit's own layouts draw (TablePage, DetailPage, a link's computer). On a phone every page has the one
// head of 52 px (PageLead), and so has the waiting page: a title and a sentence alone are drawn with it, so nothing jumps while a
// page reads something first. A head that says more (a way of crumbs, a state, buttons) keeps its own.
import { hostEnv } from '@core';
import { PageLead, usePhoneHead } from '../look/parts';
import { PageHeader, type PageHeaderProps } from './PageHeader';

export function FrameHead(props: PageHeaderProps) {
  const phone = usePhoneHead();
  const { title, subtitle, leading, ...rest } = props;
  const plain = typeof title === 'string' && (subtitle === undefined || typeof subtitle === 'string') && Object.values(rest).every((v) => v === undefined || v === false);
  if (!phone || !plain || hostEnv().browserPage !== true) return <PageHeader {...props} />;
  return <PageLead title={title} why={subtitle} {...(leading ? { mark: leading } : {})} />;
}
