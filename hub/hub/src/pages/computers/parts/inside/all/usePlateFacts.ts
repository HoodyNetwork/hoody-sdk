// What a server's block says of it, sorted by kind: what is wrong and the one step out of it, what it is made of, and until when it
// is paid. Everything comes from what the page has read already; what is not known is left out, never guessed.
import { formatBinaryBytes, formatMemory, formatStorage, formatTime, hubLocale, useStrings, type RowActionEntry } from '@kit';
import { commerceRules, listingRules, useRoomOf, useServerFacts } from '@core';
import type { SpecFact, SpecProblem } from '@kit/look/SpecSheet';
import { hardwareStrings } from '@kit/purchase/hardware';
import { links } from '../../../links';
import { coresText, renewsLine, selOf, subView } from '../../../logic';
import page from '../../../strings.en.json';
import type { ServerAi } from '../../../types';
import roomWords from '../../room/strings.en.json';
import stopStrings from '../../ServerDetail.strings.en.json';
import { stopTime } from '../../ServerStop';
import type { Rack } from './racks.pure';
import strings from './strings.en.json';

const day = (iso?: string | null) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(hubLocale(), { day: 'numeric', month: 'short' }) : null;
};
const hour = (iso?: string | null) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? formatTime(d) : null;
};

export interface PlateFacts {
  plan?: string | undefined;
  problems: SpecProblem[];
  /** What it has, then until when it is paid. */
  facts: SpecFact[];
  notes: string[];
}

/** The busiest of a server's AI allowances; null: none is used, or none was read. */
export function aiPeak(ai: ServerAi | string | undefined): { pct: number; back: string | null } | null {
  if (!ai || typeof ai === 'string') return null;
  const peak = ai.lanes.reduce<ServerAi['lanes'][number] | null>((high, l) => (!l.off && l.pct !== null && l.pct > (high?.pct ?? 0) ? l : high), null);
  return peak && peak.pct !== null ? { pct: peak.pct, back: hour(peak.resets) } : null;
}

export function usePlateFacts(rack: Rack, actions: readonly RowActionEntry[], ai: ServerAi | string | undefined): PlateFacts {
  const t = useStrings(strings);
  const tp = useStrings(page);
  const tr = useStrings(roomWords);
  const ts = useStrings(stopStrings);
  const th = useStrings(hardwareStrings);
  const own = useServerFacts();
  const room = useRoomOf(rack.computers);
  const { cpu, ram, disk } = rack.size;
  const e = rack.entry;
  const sub = e?.sub;
  const problems: SpecProblem[] = [];
  const out: PlateFacts = { problems, facts: [], notes: [] };
  let paid: SpecFact | undefined;

  if (e?.kind === 'free') out.plan = tp('srv.free');
  else if (e?.kind === 'metal') out.plan = tp('srv.group.metal');
  else if (sub?.plan?.title) out.plan = sub.plan.title;

  // What it costs and until when, or what is owed.
  const press = actions.find((a) => a !== '-');
  const step = press ? { label: press.label, onPress: press.onAction } : undefined;
  const state = sub && subView(sub);
  const until = day(sub?.paid_through);
  const ended = rack.past || (rack.computers.length > 0 && rack.computers.every((c) => c.server_expired));
  if (sub && state && state.tone !== 'ok') {
    const title = tp(`sub.${state.key}`, { date: day(sub.delete_at) ?? '' });
    if (state.tone === 'warn' || state.tone === 'danger') {
      const stop = commerceRules.stopAhead(sub);
      const owed = until ? renewsLine(sub, until) : null;
      const line = stop ? t(stop.deletes ? 'plate.deleted' : 'plate.stops', { when: stopTime(stop.at, ts) })
        : owed?.k === 'sub.unpaidSince' || owed?.k === 'sub.unpaidSincePrice' ? t(state.key === 'stPastDue' ? 'plate.since' : 'server.unpaid', { date: owed.v.date }) : undefined;
      problems.push({ id: 'pay', tone: stop?.deletes ? 'danger' : state.tone, title, line, step });
    } else out.notes.push(title);
  } else if (sub && until) {
    const r = sub.auto_renew === false ? null : sub.terms?.renewal;
    paid = { id: 'paid', own: true, label: t(sub.auto_renew === false ? 'plate.paidUntil' : 'plate.renews'), value: until, before: r ? t('server.price', { count: r.termMonths, price: commerceRules.centsText(r.chargeCents) }) : undefined };
  } else if (e?.server?.days != null && e.server.days > 0 && !e.server.free) out.notes.push(tp('srv.days', { count: e.server.days }));
  else if (ended) out.notes.push(t('server.ended'));

  const tight = room && room.level !== 'ok' ? room : undefined;
  if (tight) {
    const go = rack.computers.find((c) => c.id === tight.open);
    problems.push({
      id: 'disk', tone: tight.level === 'full' ? 'danger' : 'warn', title: tr(tight.level === 'full' ? 'full.title' : 'low.title'),
      line: t(tight.exact ? 'plate.left' : 'plate.leftAbout', { free: formatBinaryBytes(tight.free) }),
      // Only a computer's own page has the ways to make room.
      step: go ? { label: tr('clean'), href: links.item(selOf(go)) } : undefined,
    });
  }

  // How many computers it holds and takes, first: it says why there is a free place or none. Never a number that is not whole.
  const { used, max } = rack;
  const known = !!e && rack.counted;
  if (known && max !== null && max > 0) out.facts.push({ id: 'places', label: t('plate.computers'), value: t(used >= max ? 'plate.allOf' : 'plate.of', { used, max }), full: Math.min(100, (used / max) * 100) });
  else if (known && !rack.over) out.facts.push({ id: 'places', label: t('plate.computers'), value: rack.whole ? t('plate.asMany', { used }) : String(used) });
  if (cpu !== null) out.facts.push({ id: 'cpu', label: t('plate.cpu'), value: coresText(cpu, rack.cpuKind, tp) });
  if (ram !== null) out.facts.push({ id: 'ram', label: t('plate.ram'), value: formatMemory(ram) });
  // The bar only by a figure that is whole; a warning keeps its bar whatever it rests on.
  const read = room && room.total > 0 && (room.sure || room.exact || tight) ? Math.min(100, (room.used / room.total) * 100) : undefined;
  if (disk !== null) out.facts.push({ id: 'disk', label: t('plate.disk'), value: formatStorage(disk), full: read, spoken: read === undefined ? undefined : t('plate.used', { pct: Math.round(read) }) });
  // The speed of a whole machine's own network; a shared one's is its plan's.
  const mbps = rack.whole && rack.id ? own({ id: rack.id, kind: 'dedicated' }).mbps : undefined;
  if (mbps) out.facts.push({ id: 'net', label: th('network'), value: listingRules.bandwidthLine(mbps) });
  const peak = aiPeak(ai);
  if (peak) out.facts.push({ id: 'ai', label: t('plate.ai'), value: peak.pct < 100 ? t('plate.used', { pct: peak.pct }) : peak.back ? t('plate.aiBack', { time: peak.back }) : t('plate.aiFull'), full: peak.pct });
  if (paid) out.facts.push(paid);
  return out;
}
