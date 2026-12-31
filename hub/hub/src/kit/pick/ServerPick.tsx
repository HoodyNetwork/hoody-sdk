// ServerPick: where a computer runs. City and flag first; beside it cores, memory, disk, how many computers it holds and how many more
// fit, free or paid until when. Servers with room stand first, full ones after them with the reason. `add` is "Get a new server".
import type { ServerDisplay } from '@core';
import { formatDate, formatMemory, formatStorage } from '../format';
import type { PickerAdd } from '../pickers/AddRow';
import type { ListMore, ReadFailed } from '../pickers/pickerLogic';
import { useStrings, type Translate } from '../strings';
import { Pick } from './Pick';
import type { PickBit, PickFact, PickRow } from './pick.pure';
import strings from './strings.en.json';

/** A server as the Computers page reads it (pages/computers/types.ts Server goes in as it is). */
export interface PickServer {
  id: string;
  name: string;
  displayName?: string;
  planTitle?: string;
  shown?: ServerDisplay;
  /** "Amsterdam, Netherlands". */
  place: string;
  /** ISO country code. */
  cc?: string;
  cpu: number | null;
  ram: number | null;
  disk: number | null;
  free: boolean;
  /** Days left of what is paid. */
  days: number | null;
  status: string;
  cap: { used: number; max: number } | null;
  kind?: 'free' | 'subserver' | 'metal' | null;
}

export interface ServerPickProps {
  /** "Where it runs". */
  label: string;
  servers: readonly PickServer[] | undefined;
  value: string | undefined;
  onChange: (id: string) => void;
  /** The chosen server was pressed again (Pick.tsx). */
  onKeep?: ((id: string) => void) | undefined;
  /** All computers of the account: counts those of a server that names no limit. */
  computers?: readonly { server_id?: string }[] | undefined;
  /** Only a realm's computers are read: counts would be wrong, so none is said. */
  inRealm?: boolean;
  /** Why a server can't be chosen here ("Virtual machines need bare metal"); undefined: it can. */
  whyNot?: (server: PickServer) => string | undefined;
  /** Given only where they could not be read. */
  status?: ReadFailed | undefined;
  more?: ListMore | undefined;
  /** "Get a new server": { onPress }, or the whole line with its own words. */
  add?: (Omit<PickerAdd, 'label'> & { label?: string }) | undefined;
  recent?: readonly string[];
  placeholder?: string;
  isDisabled?: boolean;
  isInvalid?: boolean;
  'aria-describedby'?: string;
  className?: string;
}

const full = (x: PickServer) => !!x.cap && (x.cap.max <= 0 || x.cap.used >= x.cap.max);

function coresOf(x: PickServer, t: Translate<typeof strings>): string {
  const n = x.cpu ?? 0;
  if (x.free || x.kind === 'free' || x.kind === 'subserver') return t('vcpu', { n });
  return x.kind === 'metal' ? t('dedicated', { count: n }) : t('cores', { count: n });
}

export function serverRow(x: PickServer, t: Translate<typeof strings>, extra: { count?: number | undefined; inRealm?: boolean | undefined; why?: string | undefined } = {}): PickRow {
  const city = x.place.split(',')[0]?.trim() || t('server.unknown');
  // A label made of facts would say city and size twice: such a server goes by its plan, and by its id's end where two are alike.
  const named = x.shown ? (x.shown.named ? x.shown.label : [x.planTitle, x.shown.collision?.suffix].filter(Boolean).join(' ')) : x.displayName || x.planTitle || '';
  const left = x.cap && !extra.inRealm ? Math.max(0, x.cap.max - x.cap.used) : undefined;
  const why = extra.why ?? (full(x) ? t(x.cap && x.cap.max <= 0 ? 'server.paused' : 'server.fullWhy') : undefined);
  const bits: PickBit[] = [
    ...(named ? [{ text: named }] : x.cpu !== null ? [{ text: coresOf(x, t) }] : []),
    ...(left !== undefined ? [{ text: t('server.room', { count: left }), keep: true }] : []),
  ];
  const facts: PickFact[] = [
    ...(x.place ? [{ label: t('f.place'), value: x.place, ...(x.cc ? { flag: x.cc } : {}) }] : []),
    ...(x.cpu !== null ? [{ label: t('f.cores'), value: coresOf(x, t), big: true }] : []),
    ...(x.ram !== null ? [{ label: t('f.memory'), value: formatMemory(x.ram), big: true }] : []),
    ...(x.disk !== null ? [{ label: t('f.disk'), value: formatStorage(x.disk), big: true }] : []),
    ...(x.free || x.kind ? [{ label: t('f.hardware'), value: t(!x.free && x.kind === 'metal' ? 'metal' : 'shared'), tip: t('tip.hardware') }] : []),
    ...(x.cap && x.cap.max > 0 && !extra.inRealm ? [{ label: t('f.computers'), value: t('server.used', { used: x.cap.used, max: x.cap.max }), meter: x.cap }] : extra.count !== undefined ? [{ label: t('f.computers'), value: String(extra.count) }] : []),
    ...(left !== undefined ? [{ label: t('f.room'), value: left ? t('server.left', { count: left }) : t('server.none') }] : []),
    ...(x.free || x.days !== null ? [{ label: t('f.payment'), value: x.free ? t('server.free') : t('server.paidUntil', { date: formatDate(Date.now() + (x.days ?? 0) * 86_400_000) }) }] : []),
  ];
  return { id: x.id, name: city, ...(x.cc ? { flag: x.cc, place: x.cc } : {}), bits, flat: true, facts, sign: 'server', ...(named ? { title: named } : {}), ...(why ? { disabledReason: why } : {}) };
}

/** Choose the server a new computer runs on. */
export function ServerPick({ label, servers, computers, inRealm, whyNot, add, placeholder, ...rest }: ServerPickProps) {
  const t = useStrings(strings);
  const rows = servers
    ?.filter((x) => !x.status || x.status === 'active' || x.id === rest.value)
    .map((x) => {
      const why = whyNot?.(x);
      const row = serverRow(x, t, { inRealm, why, count: !x.cap && !x.free && !inRealm ? computers?.filter((c) => c.server_id === x.id).length : undefined });
      return add && !why && full(x) ? { ...row, way: { label: t('server.another'), onPress: add.onPress } } : row;
    });
  return (
    <Pick
      {...rest}
      label={label}
      rows={rows && [...rows.filter((r) => !r.disabledReason), ...rows.filter((r) => r.disabledReason)]}
      sign="server"
      memory="server"
      placeholder={placeholder ?? t('server.pick')}
      searchPlaceholder={t('server.search')}
      emptyText={t('server.empty')}
      loadingText={t('server.loading')}
      add={add && { ...add, label: add.label ?? t('server.new') }}
    />
  );
}
