// The first sentence of AI usage, for the web and the terminal alike.
import type { useStrings } from '@kit';
import type { UsageRow } from '../logic';
import { backAt, firstOf } from './first.pure';
import type words from './strings.en.json';

type W = ReturnType<typeof useStrings<typeof words>>;

export interface FirstWords {
  sentence: string;
  /** When it drops back; null when there is nothing to wait for, or no time is known. */
  then: string | null;
  /** The server it is about, while an allowance is used up or runs low. */
  row: UsageRow | null;
  /** One's own AI plan carries on where this allowance ends: it pays for the models, not for search or speech. */
  own: boolean;
}

export function firstWords(w: W, rows: readonly UsageRow[]): FirstWords {
  const f = firstOf(rows);
  if (f.kind === 'unread') return { sentence: w('unread'), then: null, row: null, own: false };
  if (f.kind === 'room') return { sentence: f.all ? (f.servers === 1 ? w('roomOne', { server: f.name }) : w('room')) : w('roomRead'), then: null, row: null, own: false };
  const time = backAt(f.resets), lane = w(`lane.${f.lane}`), server = f.row.name;
  const many = f.kind === 'full' && f.count > 1;
  return {
    sentence: f.kind === 'high' ? w('high', { server, pct: f.pct, lane }) : w(many ? 'fullMany' : 'full', { server, count: f.count, lane }),
    then: time && w(many ? 'backFirst' : 'back', { time }),
    row: f.row,
    own: f.lane === 'chat',
  };
}
