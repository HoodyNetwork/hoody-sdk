// The terminal has its realm menu at the top and says there which realm is still to be picked: nothing stands above its message row.
import type { ReactElement } from 'react';
import type * as Web from './PanelRealm';

export type { RealmAsk } from './PanelRealm';

export const REALM_BLOCKS: typeof Web.REALM_BLOCKS = new Set<string>();

export function PanelRealm(_: Parameters<typeof Web.PanelRealm>[0]): ReactElement | null { return null; }
