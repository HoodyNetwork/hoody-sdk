// Under a folder's chats: what the reads leave open, in the chat list's own words (parts/ChatList.tsx), the next page, and more chats that
// wait. Nothing while there is none of it; Refresh stands in the head of Chats.
import { Button, Row, useStrings } from '@kit';
import { useGapShown } from '../../parts/ChatList';
import { coverage, settled } from '../../parts/coverage.logic';
import type { ChatsRead } from '../../parts/data';
import paneStrings from '../../parts/Pane.strings.en.json';
import s from './home.module.css';

/** `read`: what is read (computer, realm, folder), so another folder starts its own wait. */
export function Rest({ chats, read }: { chats: ChatsRead; read: string }) {
  const p = useStrings(paneStrings);
  const partial = useGapShown(!coverage(chats.sources), settled(chats.sources), read);
  const moreWaiting = chats.gatesError ? undefined : chats.gatesMore ? chats.moreGates : undefined;
  if (!partial && !chats.gatesError && !moreWaiting && !chats.loadMore) return null;
  return (
    <Row wrap>
      {(partial || chats.gatesError) && (
        <span className={s.quiet} role="status" /* reason: the list's one line on what could not be read */>
          {chats.gatesError ? p('group.needsUnknown') : null}{p('list.partial')}
        </span>
      )}
      {moreWaiting && <Button size="sm" variant="ghost" onPress={moreWaiting}>{p('group.needsMoreShow')}</Button>}
      {chats.loadMore && <Button size="sm" variant="ghost" busy={chats.loadingMore} onPress={chats.loadMore}>{p('all.showMore')}</Button>}
    </Row>
  );
}
