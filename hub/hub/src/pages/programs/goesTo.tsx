// Where a short address goes, for other pages: its code loads only when one shows.
import { lazy, Suspense } from 'react';
import type { GoesToProps } from './parts/GoesTo';

const Words = lazy(() => import('./parts/GoesTo').then((m) => ({ default: m.GoesTo })));

export type { GoesToProps };

export function GoesTo(props: GoesToProps) {
  return <Suspense fallback={null}><Words {...props} /></Suspense>;
}
