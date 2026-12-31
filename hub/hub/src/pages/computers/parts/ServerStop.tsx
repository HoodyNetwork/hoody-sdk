// A server that was not renewed and still runs for a day: one line that says when its computers stop, and beside it the one button
// that keeps it. The exact moment, what the button needs and the day it is deleted stand behind the info sign.
import { hubLocale, InfoTip, useStrings } from '@kit';
import { Lamp } from '@kit/chat/Lamp';
import type { ReactNode } from 'react';
import type { Subscription } from '../types';
import strings from './ServerDetail.strings.en.json';
import s from './ServerStop.module.css';

type T = ReturnType<typeof useStrings<typeof strings>>;

const midnight = (at: Date): number => new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();

/** The moment on the person's own clock: "tomorrow, 3:36 PM", or its date when it is further away. */
export function stopTime(iso: string, t: T, now = Date.now()): string {
  const at = new Date(iso);
  const time = at.toLocaleTimeString(hubLocale(), { hour: 'numeric', minute: '2-digit' });
  // Rounded: a day on which the clocks change is an hour shorter or longer.
  const days = Math.round((midnight(at) - midnight(new Date(now))) / 86_400_000);
  if (days === 0) return t('sd.stop.today', { time });
  if (days === 1) return t('sd.stop.tomorrow', { time });
  return t('sd.stop.on', { date: at.toLocaleDateString(hubLocale(), { month: 'short', day: 'numeric' }), time });
}

/** What stops: its one computer, its computers, or the server where none is on it. `count` undefined: not known. */
export function stopWords(count: number | undefined, when: string, t: T): string {
  return count === 0 ? t('sd.stop.none', { when }) : t(count === 1 ? 'sd.stop.one' : 'sd.stop.some', { when });
}

export function ServerStop({ sub, at, count, deleted, action }: {
  sub: Pick<Subscription, 'auto_renew'>;
  /** When its computers stop. */
  at: string;
  /** Every computer on it; undefined: not known. */
  count: number | undefined;
  /** The day it is deleted if nothing is done, in words. */
  deleted: string | null;
  /** The one button that keeps it; none for a session that may not pay. */
  action?: ReactNode;
}) {
  const t = useStrings(strings);
  const exact = new Date(at).toLocaleString(hubLocale(), { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <section className={s.stop} aria-label={t('sd.stop.label')}>
      <p>
        <Lamp state="needs" />
        <span>{stopWords(count, stopTime(at, t), t)}</span>
        <InfoTip
          subject={t('sd.stop.label')}
          text={[
            { label: t('sd.stop.exact'), value: exact },
            { label: t('sd.stop.keep'), value: t(sub.auto_renew === false ? 'sd.stop.keepOff' : 'sd.stop.keepFunds') },
            ...(deleted ? [{ label: t('sd.stop.else'), value: t('sd.stop.deleted', { date: deleted }) }] : []),
          ]}
        />
      </p>
      {action}
    </section>
  );
}
