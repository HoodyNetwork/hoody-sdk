// The quick checks a server may make in a day are used up: the Feed goes on without them. It is said once for all Feeds of the
// computer, until somebody has read it or the checks work again; Settings go on saying it (SettingsSheet ChecksRow). That it
// was read stays in this tab's memory only, and is gone with the account (data.ts dropDecks).
import { useNow, type useStrings } from '@kit';
import { useState } from 'react';
import type strings from './strings.en.json';
import type { Feed } from './types';
import { untilWhen } from './words';

type T = ReturnType<typeof useStrings<typeof strings>>;

const read = new Set<string>();
export const forgetRead = (): void => read.clear();

/** What is said about it, and what marks it as read; null while the checks work. The agent does not say by itself that the time
 *  it named is past. */
export function useChecksOut({ checksOut }: Feed, t: T): { text: string; isRead: boolean; done: () => void } | null {
  const [, setDone] = useState(0);
  const now = useNow(checksOut?.until != null, 30_000);
  if (!checksOut || (checksOut.until !== null && checksOut.until <= now)) return null;
  const { until } = checksOut;
  const key = until === null ? new Date(now).toDateString() : String(until);
  return {
    text: until === null ? t('checks.out') : t('checks.outUntil', { time: untilWhen(until, now) }),
    isRead: read.has(key),
    done: () => { read.add(key); setDone((n) => n + 1); },
  };
}
