// portal.term: a terminal page has no element to draw into, and its folder is given no header slot: the node stays where it is called.
import type { ReactNode, ReactPortal } from 'react';
import type * as Web from './portal';

export const portal: typeof Web.portal = (children: ReactNode): ReactPortal => children as ReactPortal;
