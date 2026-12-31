// Where the two steps to more room lead: the "Get a server" window on the larger plan, and Plans for another server.
import { openHref } from '../../getserver/offers.pure';
import { links } from '../../links';

export const largerHref = (sub: string, plan: string, _view: 'plans' | 'wallet', from: string): string => openHref({ kind: 'up', sub, plan }, { from });
export const anotherHref = (from: string): string => links.getServer('room', { from });
