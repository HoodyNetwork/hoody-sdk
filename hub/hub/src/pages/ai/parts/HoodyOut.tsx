// HoodyOut: a chat on Hoody AI failed while the Hoody AI of its server is used up. Hoody AI belongs to each server, so the note names
// the server, says until when, and offers more of it. All three only from the account's own reading of that server (data.ts useAllowance):
// a server that reading does not name is not the person's to upgrade, or could not be read, and then the chat's own words stand
// (`fallback`), with no offer. A failure read back from the saved chat does not say that it was a limit, so every failed one is checked.
// Closed once it stays away until the limit is met anew. Nothing is bought here: the link opens "Get a server" on Billing.
import { IconButton, UpgradeLink, useShellData, useStrings } from '@kit';
import { rateLimitResetText } from '@kit/agent/RateLimitChip';
import { StateNote, type StateNoteAct } from '@kit/chat/StateNote';
import { useState, type ReactNode } from 'react';
import { links as billing } from '../../billing/links';
import { useAllowance } from '../data';
import strings from './ChatStop.strings.en.json';

/** Until when the Hoody AI for chats of this computer's server is used up ('' when the reading names no time); null: it is not, or
 *  nobody can tell. The server is found by its id: most have no name of their own, and two may share one. `computer`: its id, ''
 *  for none; `on` false asks nothing. */
export function useHoodyOut(computer: string, on: boolean): string | null {
  const server = useServerOf(computer)?.id;
  const ask = on && !!server;
  const read = useAllowance(ask);
  if (!ask) return null;
  const chat = read.data?.servers.find((x) => x.ok && x.id === server)?.lanes.find((l) => l.lane === 'chat');
  if (!chat || chat.off || chat.pct === null || chat.pct < 100) return null;
  const ends = chat.resets ? Date.parse(chat.resets) : null, now = Date.now();
  if (ends === null) return '';
  return ends <= now ? null : rateLimitResetText(ends / 1000, now);
}

const useServerOf = (computer: string) => useShellData().computers.find((c) => c.id === computer)?.server;

/** The notes closed in this load: the server and the time its limit ends. */
const closed = new Set<string>();

export interface HoodyOutProps {
  /** The chat's computer, by its id. */
  computer: string;
  again: StateNoteAct | undefined;
  onModel?: (() => void) | undefined;
  /** Folded under it (StateNote `more`). */
  more?: ReactNode;
  fallback: ReactNode;
}

export function HoodyOut({ computer, again, onModel, more, fallback }: HoodyOutProps) {
  const t = useStrings(strings);
  const until = useHoodyOut(computer, true);
  const on = useServerOf(computer);
  const server = on?.name ?? '';
  const [, redraw] = useState(0);
  if (until === null) return <>{fallback}</>;
  const key = `${on?.id ?? ''}|${until}`;
  if (closed.has(key)) return null;
  return (
    <StateNote
      kind="limit" title={until ? t('hoody.until', { server, at: until }) : t('hoody.out', { server })}
      // Trying again on this model cannot help before its time; another one lets the chat go on now.
      main={onModel ? { label: t('model'), onPress: onModel } : again} more={more}
      other={(
        <>
          <UpgradeLink available="plan" href={billing.getServer('ai')} label={t('hoody.more')} />
          <IconButton icon="x" size="sm" label={t('hoody.close')} onPress={() => { closed.add(key); redraw((n) => n + 1); }} />
        </>
      )}
    />
  );
}
