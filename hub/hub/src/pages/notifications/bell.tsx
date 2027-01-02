// The top bar's list of new notifications (shell/bar/Bell.tsx loads it when the bell opens). The same reads and the same
// changes as the Inbox: a mark whose answer was lost is never sent again here, the page has the way out. Its signs (sign.ts) and
// its folds (feed.ts) are the page's too: several alike are one row, and the row's tick marks every one of them.
import { alive, capture, identityEpoch } from '@core';
import { Button, ErrorState, IconButton, Link, MessageLineFit, PixelSign, Skeleton, Tag, When, formatAge, useIsPhone, useStrings } from '@kit';
import { Lamp, type LampState } from '@kit/chat/Lamp';
import { idsCut } from '@kit/controls/Link.pure';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMarkAllRead, useMarkRead, useNotices, usePendingReadAll, usePendingReads, type Notice, type Severity } from './data';
import { eventOf } from './events';
import { buildFeed } from './feed';
import { readAllShown } from './logic';
import { links } from './links';
import { AskReadAll } from './parts/AskReadAll';
import { rowDetail } from './rowDetail';
import { SIGN } from './sign';
import strings from './strings.en.json';
import s from './bell.module.css';

const SHOWN = 6;
const LAMP: Partial<Record<Severity, LampState>> = { WARNING: 'needs', ERROR: 'failed' };
/** The lamp on the corner of a row's sign. */
const lampOn = (state: LampState): ReactNode => <span className={s.lamp}><Lamp state={state} size={12} /></span>;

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
    <IconButton icon="check" size="sm" label={title ? t('read.which', { act: t('read'), title: idsCut(title) }) : t('read')} isDisabled={one.running || heldAll || held} onPress={() => void read()} />
  </>;
}

/** One row: the sign of its kind, its title (with how many it stands for), which one it is about, where from, and when. */
function Row({ members, close, children }: { members: readonly [Notice, ...Notice[]]; close: () => void; children: ReactNode }) {
  const t = useStrings(strings);
  const [n] = members;
  const { what, where } = rowDetail(members);
  const lamp = LAMP[n.severity];
  // The same number, short ("26m"): the line is for what the notice is about.
  const phone = useIsPhone();
  return <li className={s.row}>
    <Link href={links.item(n.id)} variant="plain" className={s.link} onPress={close}>
      <span className={s.face} aria-hidden="true">
        <PixelSign name={SIGN[eventOf(n).kind]} size={24} />
        {lamp && lampOn(lamp)}
      </span>
      <span className={s.words}>
        <span><span>{idsCut(n.title)}</span>{members.length > 1 && <> <Tag>{t('fold.count', { n: members.length })}</Tag></>}</span>
        <small>
          {/* The name gives way, the place stays whole. The name carries its own spaces: the link also reads the row's texts without the
              ones between them, and hides the row where a name of hex letters and the letters beside it then look like an id. */}
          {(what || where) && <>{' '}<MessageLineFit gives={what && ` ${what} `} keeps={where && <>{what && '· '}<bdi>{where}</bdi></>} />{' '}</>}
          {n.at && <span className={s.when}>{phone ? <When at={n.at} text={formatAge(n.at)} /> : <When at={n.at} />}</span>}
        </small>
      </span>
    </Link>
    {children}
  </li>;
}

export default function BellList({ close, empty, onRows }: { close: () => void; empty: string; onRows?: (rows: number) => void }) {
  const t = useStrings(strings);
  const unread = useNotices('unread');
  const one = useMarkRead();
  const all = useMarkAllRead();
  const held = usePendingReads();
  const heldAll = usePendingReadAll();
  const [ask, setAsk] = useState(false);
  /** What became of the last press: 'wait': the API takes so many changes a minute, and this row had more. 'held': no answer came; it is said
   *  also where the notice has left the rows that stand here. */
  const [failed, setFailed] = useState<'failed' | 'wait' | 'held' | null>(null);
  // While a row's notices are marked one by one, the rows stay as they were at the press: a fold would else fall apart under the finger.
  const [during, setDuring] = useState<readonly Notice[] | null>(null);
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const list = unread.data?.rows;
  const feed = useMemo(() => buildFeed(during ?? (list ?? []).filter((n) => !done.has(n.id)), Date.now(), () => true, () => true), [list, during, done]);
  const rows = feed.rows.slice(0, SHOWN);
  const count = rows.length;
  useEffect(() => { if (count) onRows?.(count); }, [count, onRows]);
  if (unread.isPending) return <div className={s.pad}><Skeleton rows={3} /></div>;
  const refused = unread.error?.code === 'TOKEN_SESSION_REFUSED' || unread.error?.code === 'TOKEN_LACKS';
  if (!list) return <div className={s.pad}><ErrorState size="compact" title={t(refused ? 'token.title' : 'widget.error')} onRetry={refused ? undefined : () => void unread.refetch()} /></div>;
  if (!rows.length) return <div className={s.empty}><PixelSign name="bell" size={32} /><p>{empty}</p></div>;
  const readAll = async () => {
    setFailed(null);
    setFailed(readAllShown(await all.run()) === 'failed' ? 'failed' : null);
  };
  /** One request each, in order. It stops at the first one that did not go through, and when another account is shown. */
  const read = async (members: readonly Notice[]) => {
    const ctx = capture();
    const epoch = identityEpoch();
    const went = new Set<string>();
    setFailed(null);
    setDuring(feed.rows.flatMap((n) => feed.folds.get(n.id)?.members ?? [n]));
    try {
      for (const n of members) {
        if (held.includes(n.id)) continue;
        const { outcome, limited } = await one.run(n.id);
        if (!alive(ctx) || epoch !== identityEpoch()) return;
        if (outcome !== 'done') {
          setFailed(limited ? 'wait' : outcome === 'failed' || outcome === 'not_sent' ? 'failed' : 'held');
          return;
        }
        went.add(n.id);
      }
    } finally {
      setDone((was) => new Set([...was, ...went]));
      setDuring(null);
    }
  };
  const busy = during !== null || one.running;
  const refusal = failed === 'held' ? null : failed;
  const unsure = heldAll || (failed === 'held' && held.length > 0) || rows.some((n) => (feed.folds.get(n.id)?.members ?? [n]).some((m) => held.includes(m.id)));
  return <>
    <ul className={s.list}>
      {rows.map((n) => {
        const members = feed.folds.get(n.id)?.members ?? [n];
        // What a press marks: a notice whose last mark has no answer yet is not sent again.
        const marks = busy ? members.length : members.filter((m) => !held.includes(m.id)).length;
        return <Row key={n.id} members={[n, ...members.slice(1)]} close={close}>
          <IconButton icon="check" size="sm" label={t('read.which', { act: marks > 1 ? t('fold.read', { n: marks }) : t('read'), title: idsCut(n.title) })} isDisabled={busy || heldAll || members.every((m) => held.includes(m.id))} onPress={() => void read(members)} />
        </Row>;
      })}
    </ul>
    <div className={s.foot}>
      <Button size="sm" variant="ghost" isDisabled={busy || all.running || heldAll} onPress={() => setAsk(true)}>{t('readAll')}</Button>
      {/* The last press's refusal first: an older mark without an answer would else hide it. */}
      {(refusal || unsure) && <span className={s.said} role="status">{t(refusal === 'wait' ? 'readAllStopped.wait' : refusal ? 'widget.markFailed' : 'widget.markPending')}</span>}
    </div>
    <AskReadAll isOpen={ask} onClose={() => setAsk(false)} onYes={() => void readAll()} overlayId="bell-read-all" />
  </>;
}
