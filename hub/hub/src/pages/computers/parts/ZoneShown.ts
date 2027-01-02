// The computer's time zone as a fact alone, for the terminal Hub: it is changed in the browser (Zone.tsx).
import { useNow, useStrings } from '@kit';
import { subjectOf } from '../data';
import { bucket, withoutKit } from '../logic';
import type { Computer } from '../types';
import { useZone, zoneClock, zoneName } from './Zone.pure';
import strings from './Zone.strings.en.json';

/** Null for a computer made without the programs that know it, and while nothing is known yet. */
export function useZoneShown(c: Computer, on: boolean): { label: string; value: string } | null {
  const t = useStrings(strings);
  const running = bucket(c.status) === 'running';
  const asked = on && !withoutKit(c);
  const now = useNow(asked, 10_000, true);
  const q = useZone(subjectOf(c), asked && running);
  if (!asked) return null;
  const value = !running ? t('zone.off') : q.isError ? t('zone.unread') : q.data ? t('zone.now', { zone: zoneName(q.data), time: zoneClock(q.data, now) }) : null;
  return value === null ? null : { label: t('zone.label'), value };
}
