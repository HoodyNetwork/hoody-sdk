// The chrome around one contributed card: the kit Widget frame (title with count, then View all at the header's end in
// link blue), its own loading and error states. The card's content is the page's own component. No ⋯ menu:
// Hide is in Customize, and the error state has Try again.
import { ErrorState, SignText, Skeleton, Widget, WidgetTitle, useStrings } from '@kit';
import { Suspense } from 'react';
import strings from '../strings.en.json';
import type { Contribution } from './contributions';
import { ErrorBoundary } from './ErrorBoundary';

interface Props {
  item: Contribution;
  beside?: boolean;
}

/** What the card holds, with its own loading and error states and no frame. */
export function WidgetBody({ item }: { item: Contribution }) {
  const t = useStrings(strings);
  const { Component } = item;
  return (
    <ErrorBoundary fallback={(reset) => <ErrorState size="compact" title={t('widget.error', { title: item.title })} onRetry={reset} />}>
      <Suspense fallback={<Skeleton variant="widget" />}>
        <Component />
      </Suspense>
    </ErrorBoundary>
  );
}

export function WidgetFrame({ item, beside }: Props) {
  return (
    <Widget
      size={beside ? 's' : item.size}
      tall={beside}
      title={<WidgetTitle count={item.count}><SignText sign={item.pageId === 'bots' ? { pixel: 'bot' } : item.pageId === 'computers' ? { pixel: 'computer' } : item.pageId === 'mail' ? { pixel: 'mail' } : item.pageId === 'notifications' ? { pixel: 'signal' } : item.pageId === 'billing' ? { pixel: 'wallet' } : undefined}>{item.title}</SignText></WidgetTitle>}
      viewAll={{ href: item.href, label: item.viewLabel, end: true }}
    >
      <WidgetBody item={item} />
    </Widget>
  );
}
