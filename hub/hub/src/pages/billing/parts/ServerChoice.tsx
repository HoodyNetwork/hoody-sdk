// Which server an upgrade is for: the Hub's dropdown, with what is known of each server beside it. The terminal keeps the
// kit's Select (ServerChoice.term.tsx).
import { Pick } from '../../../kit/pick';
import type { T } from './Bits';

export interface ServerOption {
  id: string;
  name: string;
  /** The name and plan as one line of words. */
  words: string;
  plan: string;
  place: string | null;
  until: string | null;
  computers: number | null;
  /** What choosing it means. */
  note: string;
}

export interface ServerChoiceProps {
  t: T;
  servers: readonly ServerOption[];
  value: string | undefined;
  onChange: (id: string) => void;
}

export function ServerChoice({ t, servers, value, onChange }: ServerChoiceProps) {
  return (
    <Pick
      label={t('plans.pickServer')}
      placeholder={t('plans.pickServer')}
      rows={servers.map((x) => ({
        id: x.id, name: x.name, sign: 'server' as const,
        bits: [{ text: x.plan }],
        facts: [
          ...(x.computers ? [{ label: t('plans.cmp.computersPick'), value: t('story.capacity', { count: x.computers }) }] : []),
          ...(x.place ? [{ label: t('plans.pickPlace'), value: x.place }] : []),
          ...(x.until ? [{ label: t('plans.pickPaid'), value: x.until }] : []),
        ],
        note: x.note,
      }))}
      value={value}
      onChange={onChange}
    />
  );
}
