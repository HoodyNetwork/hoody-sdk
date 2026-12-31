import { lazy } from 'react';

export type { BotMenuActionsProps } from './BotMenuActions';
export { useBotPins } from './places';

/** The frame mounts this under Suspense on demand, beside the row's own trigger. */
export const BotMenuActions = lazy(() => import('./BotMenuActions').then((m) => ({ default: m.BotMenuActions })));
export { manageBotsHref } from './manage';
