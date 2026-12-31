// The computer's history: what happened to it, who did it and when, the newest first.
import { Skeleton, TextButton, When, useStrings } from '@kit';
import { Area } from '@kit/look';
import { useCore } from '@core';
import { useState } from 'react';
import type { Computer } from '../../../types';
import { useEvents, type ComputerEvent } from './events';
import s from './overview.module.css';
import strings from './strings.en.json';

/** Rows at first sight: as many as the facts beside them have. */
const FIRST = 5;

function Event({ e, me }: { e: ComputerEvent; me: string | null }) {
  const t = useStrings(strings);
  const by = e.by === 'check' ? t('events.by.check') : e.by === 'server' ? t('events.by.server') : e.by === null ? null : e.by.user === me ? t('events.by.you') : t('events.by.other');
  return (
    <li>
      <span><When at={e.at} live="past" /></span>
      <span><strong>{t(`events.${e.seen ? 'seen.' : ''}${e.kind}` as 'events.started')}</strong>{by ? <> {by}</> : null}</span>
    </li>
  );
}

export function History({ c }: { c: Computer }) {
  const t = useStrings(strings);
  const account = useCore().account;
  const { may, list, isPending, isError, error, refetch } = useEvents(c.id, String(c.status ?? ''));
  const [open, setOpen] = useState(false);
  // Only the project's owner may read them: for others there is no history, and nothing to explain.
  if (!may || (isError && error?.status === 403) || list?.length === 0) return null;
  const more = (list?.length ?? 0) - FIRST;
  return (
    <Area title={t('events.title')} className={s.now ?? ''} action={more > 0 ? <TextButton aria-expanded={open} onPress={() => setOpen(!open)}>{t(open ? 'now.fewer' : 'now.more')}</TextButton> : null}>
      {isPending ? <Skeleton variant="text" rows={FIRST} /> : isError || !list ? (
        <p className={s.none}>{t('events.unread')} <TextButton onPress={() => void refetch()}>{t('now.again')}</TextButton></p>
      ) : (
        <ul className={s.events} aria-label={t('events.title')}>{(open ? list : list.slice(0, FIRST)).map((e) => <Event key={e.id} e={e} me={account === null || account === undefined ? null : String(account)} />)}</ul>
      )}
    </Area>
  );
}
