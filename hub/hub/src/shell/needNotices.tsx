// What the Notifications page and Billing know of "Needs you", read once for the whole shell: the notices that need the person and a
// payment that is due. Both pages' own readers, loaded by themselves; a Hub without one of them has none of its rows. Mounted once
// (live.tsx), it draws nothing.
import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import type { NeedNotice } from '../pages/notifications/needs';
import { Money } from './bar/money';
import type { Due } from './needNotices.logic';

export type { Due };

/** null: they could not be read. */
type Rows = readonly NeedNotice[] | null;
interface Reader { useNeedNotices(): Rows | undefined }
interface Say<T> { on: (value: T) => void }

/** Says its value when it is another one. */
function Tell<T>({ value, on }: Say<T> & { value: T }) {
  const key = JSON.stringify(value);
  useEffect(() => { on(value); }, [key, on]); // eslint-disable-line react-hooks/exhaustive-deps -- `key` is all of `value`
  return null;
}

const load = Object.values(import.meta.glob<Reader>('../pages/notifications/needs.ts'))[0];
const Notices = load && lazy<(p: Say<Rows>) => ReactNode>(async () => {
  const reader = await load().catch(() => null);
  if (!reader) return { default: ({ on }) => <Tell value={null} on={on} /> };
  const { useNeedNotices } = reader;
  return { default: function Read({ on }) {
    const rows = useNeedNotices();
    return rows === undefined ? null : <Tell value={rows} on={on} />;
  } };
});

/** What Billing answered: `known` with no `due` is nothing due; not known (a read failed) keeps what was due before, if anything. */
export interface DueRead { due: Due | null; known: boolean }

/** `notices`: whether anything is unread, undefined while that is not known. With nothing unread the list is not read. */
export function NeedReaders({ notices, onNotices, onDue }: { notices: boolean | undefined; onNotices: (rows: Rows) => void; onDue: (read: DueRead) => void }) {
  return <>
    {notices && Notices ? <Suspense fallback={null}><Notices on={onNotices} /></Suspense> : notices !== undefined && <Tell value={[]} on={onNotices} />}
    <Money>{({ due, known, reading }) => (due || !reading ? <Tell value={{ due: due ?? null, known: !!known }} on={onDue} /> : null)}</Money>
  </>;
}
