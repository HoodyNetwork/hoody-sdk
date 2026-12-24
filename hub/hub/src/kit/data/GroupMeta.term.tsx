// A group's quiet metadata line in the terminal: grey words, and it tells the group's note box to draw no frame around it
// (states/flushHost.ts), as the web's `.groupNote:not(:has(> [data-group-meta]))` leaves the frame out.
import { useContext, useEffect } from 'react';
import type * as Web from './GroupMeta';
import { Text } from '../../term/prim';
import { FlushHostCtx } from '../states/flushHost';

/** Terminal GroupMeta — one quiet line of group metadata, with no frame. */
export const GroupMeta: typeof Web.GroupMeta = ({ text }) => {
  const host = useContext(FlushHostCtx);
  useEffect(() => {
    if (!host) return undefined;
    host(1);
    return () => host(-1);
  }, [host]);
  return <Text colour="muted">{text}</Text>;
};
