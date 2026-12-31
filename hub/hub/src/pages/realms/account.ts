// The realms page's one reading of the account: the realms by name, the computers in each, and what reaches it.
import { computerSel, computerShownState, realmLabel, useRealms, type RealmColor } from '@core';
import type { PickComputer } from '@kit/pick';
import { links as computers } from '../computers/links';
import { botsIn, useBotLists, type BotCount } from './bots';
import { useAllComputers, type Picker } from './data';
import { inRealm } from './links';
import type { PickRow } from './logic';
import { usageIn, useReach, useUsage, type Reach, type Usage } from './reach';

export interface Room {
  id: string;
  name: string;
  tint: RealmColor | '';
  /** Its computers; undefined while the list is not read. */
  computers: readonly PickRow[] | undefined;
  /** The keys limited to it (and maybe to others); undefined while not read or not readable. */
  keys: readonly Reach[] | undefined;
  /** Null while the counts are not read; an empty realm has zeros. */
  usage: Usage | null;
  /** Its Bots; undefined while nothing can be said. */
  bots: BotCount | undefined;
}
export interface RealmWorld {
  /** 'all' or the realm the top bar shows. */
  selected: string;
  rooms: readonly Room[] | null;
  picker: Picker;
  /** Every live key; undefined while not read. */
  reach: readonly Reach[] | undefined;
  reachError: unknown;
  /** The counts of what each realm holds could not be read. */
  usageError: unknown;
  again: () => void;
}

export const nameOf = (id: string): string => {
  const n = realmLabel(id);
  return n.kind === 'alias' || n.kind === 'short' ? n.text : '';
};
/** A computer's own page, inside a realm it is in. */
export const computerHref = (c: PickRow, realm?: string): string => {
  const to = computers.item(computerSel({ id: c.id, name: c.name }));
  return realm ? inRealm(to, realm) : to;
};

/** The computers as the Hub's own computer list draws them. */
export const pickable = (rows: readonly PickRow[]): PickComputer[] => rows.map((c) => {
  const shown = computerShownState({ status: c.status, server_expired: c.expired });
  return { id: c.id, name: c.name, place: c.server, shown, running: shown === 'running', ...(c.color ? { color: c.color } : {}), ...(c.country ? { country: c.country } : {}), ...(c.project ? { project: { name: c.project } } : {}) };
});

export function useRealmWorld(): RealmWorld {
  const { rows, selected } = useRealms();
  const picker = useAllComputers();
  const keys = useReach();
  const usage = useUsage();
  const botLists = useBotLists(picker.raw);
  const list = picker.rows;
  const whole = !picker.more && !picker.partial;
  const rooms = rows?.map((r): Room => {
    const own = list?.filter((c) => c.realms.includes(r.id));
    const bots = own && botsIn(r.id, own, botLists);
    return {
      id: r.id,
      name: nameOf(r.id),
      tint: r.tint,
      computers: own,
      keys: keys.data?.filter((k) => k.realms.includes(r.id)),
      usage: usageIn(usage.data, r.id),
      bots: whole ? bots : undefined,
    };
  }) ?? null;
  return { selected, rooms, picker, reach: keys.data, reachError: keys.isError ? keys.error : null, usageError: usage.isError ? usage.error : null, again: () => { picker.refetch(); void keys.refetch(); void usage.refetch(); } };
}
