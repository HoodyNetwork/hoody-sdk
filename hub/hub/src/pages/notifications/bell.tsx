// The top bar's list of new notifications (shell/bar/Bell.tsx loads it when the bell opens). The same reads and the same
// changes as the Inbox: a mark whose answer was lost is never sent again here, the page has the way out.
import { Button, ErrorState, IconButton, Link, PixelSign, Skeleton, formatRelative, useStrings } from '@kit';
import { useState } from 'react';
import { useMarkAllRead, useMarkRead, useNotices, usePendingReadAll, usePendingReads, type Severity } from './data';
import { readAllShown } from './logic';
import { links } from './links';
import { AskReadAll } from './parts/AskReadAll';
import strings from './strings.en.json';
import s from './bell.module.css';

const SHOWN = 6;
const TONE: Record<Severity, string | undefined> = { INFO: undefined, SUCCESS: undefined, WARNING: s.warn, ERROR: s.danger };

/** "Mark read" for one notice, in its row under "Needs you" (shell/bar/now/Lists.tsx takes it from here by this name). What became of a
 *  press that did not work stands beside it. */
export function ReadNotice({ id }: { id: string }) {
  const t = useStrings(strings);
  const title = useNotices('unread').data?.rows.find((n) => n.id === id)?.title;
  const one = useMarkRead();
  const held = usePendingReads().includes(id);
  const heldAll = usePendingReadAll();
  const [failed, setFailed] = useState(false);
  const read = async () => {
    setFailed(false);
    const { outcome } = await one.run(id);
    setFailed(outcome === 'failed' || outcome === 'not_sent');
  };
  return <>
    {(failed || held) && <span className={s.said} role="status">{t(held ? 'widget.markPending' : 'widget.markFailed')}</span>}
    <IconButton icon="check" size="sm" label={title ? `${t('read')}: ${title}` : t('read')} isDisabled={one.running || heldAll || held} onPress={() => void read()} />
  </>;
}

export default function BellList({ close, empty }: { close: () => void; empty: string }) {
  const t = useStrings(strings);
  const unread = useNotices('unread');
  const one = useMarkRead();
  const all = useMarkAllRead();
  const held = usePendingReads();
  const heldAll = usePendingReadAll();
  const [ask, setAsk] = useState(false);
  const [failed, setFailed] = useState(false);
  if (unread.isPending) return <div className={s.pad}><Skeleton rows={3} /></div>;
  const refused = unread.error?.code === 'TOKEN_SESSION_REFUSED' || unread.error?.code === 'TOKEN_LACKS';
  if (!unread.data) return <div className={s.pad}><ErrorState size="compact" title={t(refused ? 'token.title' : 'widget.error')} onRetry={refused ? undefined : () => void unread.refetch()} /></div>;
  const rows = unread.data.rows.slice(0, SHOWN);
  if (!rows.length) return <div className={s.empty}><PixelSign name="bell" size={32} /><p>{empty}</p></div>;
  const readAll = async () => {
    setFailed(false);
    setFailed(readAllShown(await all.run()) === 'failed');
  };
  return <>
    <ul className={s.list}>
      {rows.map((n) => <li key={n.id} className={s.row}>
        <Link href={links.item(n.id)} variant="plain" className={s.link} onPress={close}>
          <span className={`${s.dot} ${TONE[n.severity] ?? ''}`} aria-hidden="true" />
          <span className={s.words}><span>{n.title}</span>{n.at && <small>{formatRelative(n.at)}</small>}</span>
        </Link>
        <IconButton icon="check" size="sm" label={t('read')} isDisabled={one.running || heldAll || held.includes(n.id)} onPress={() => void one.run(n.id)} />
      </li>)}
    </ul>
    <div className={s.foot}>
      <Button size="sm" variant="ghost" isDisabled={all.running || heldAll} onPress={() => setAsk(true)}>{t('readAll')}</Button>
      {(failed || heldAll) && <span className={s.said} role="status">{t(heldAll ? 'widget.markPending' : 'widget.markFailed')}</span>}
    </div>
    <AskReadAll isOpen={ask} onClose={() => setAsk(false)} onYes={() => void readAll()} overlayId="bell-read-all" />
  </>;
}
