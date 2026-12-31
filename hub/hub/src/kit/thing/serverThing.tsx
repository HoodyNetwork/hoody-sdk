// What the Hub knows of a server, as a thing's card and as lines of text: its plan or "Bare metal", where it stands, its size, how
// full its disk is, and until when it is paid. All of it was read before by some part of the Hub (core serverFacts, core room),
// so naming a server never sends a request, and what is not known has no line. A plan that needs the person says so first.
import { useCallback, useMemo } from 'react';
import { listingRules, serverSize, useRooms, useServerFacts, useServerPlans, type PlanTrouble, type ServerFacts, type ServerPlan } from '@core';
import { useShellData, type ShellComputer } from '../../shell/context';
import { usePageLink } from '../../shell/pageLinks';
import { formatBinaryBytes, formatDate, formatMemory, formatStorage } from '../format';
import { useStrings } from '../strings';
import strings from './strings.en.json';
import { ThingFacts, type ThingCardProps, type ThingState } from './Thing';

const TONE: Readonly<Record<PlanTrouble, ThingState['tone']>> = { unpaid: 'needs', stops: 'needs', held: 'needs', start: 'needs', stopping: 'rest', resuming: 'rest', setup: 'rest', stuck: 'rest', ending: 'rest' };

export interface ServerWords {
  /** "Plus plan", "Bare metal", "Free server". */
  word: string;
  state?: ThingState | undefined;
  size?: { label: string; value: string } | undefined;
  /** Its disk as it was sold; how full it is stands on the card (ServerDisk). */
  disk?: { label: string; value: string; gb: number } | undefined;
  paid?: { label: string; value: string } | undefined;
}

/** "3 vCPU · 6 GB", of a whole machine with the speed of its network: "6 dedicated cores · 128 GB · 1 Gbit/s". A name made of
 *  facts ("Dedicated · Gravelines · 6 dedicated cores · 128 GB") that holds cores and memory leaves only what it does not say. */
export function sizeWords(f: ServerFacts, plan: ServerPlan | undefined, name: string): string {
  const { cores, ram } = serverSize(f, plan);
  const plain = (x: string) => x.replace(/\s/g, ' ');
  const facts = plain(name).split(' · '), parts = [cores, ram ? formatMemory(ram) : ''].filter(Boolean);
  const net = f.mbps && f.kind === 'dedicated' ? listingRules.bandwidthLine(f.mbps) : '';
  return [...(parts.every((x) => facts.includes(plain(x))) ? [] : parts), net].filter(Boolean).join(' · ');
}

/** A server's facts in words. `name`: what it is called; a size that name says already is not said again. */
export function useServerWords(): (f: ServerFacts, name: string) => ServerWords {
  const t = useStrings(strings);
  const planFor = useServerPlans();
  const own = useServerFacts();
  return useCallback((row, name) => {
    const f = own(row);
    const plan: ServerPlan | undefined = f.kind === 'free' ? undefined : planFor(f.id);
    const { disk } = serverSize(f, plan);
    const title = plan?.title;
    const size = sizeWords(f, plan, name);
    // Without the plan the row's own date counts: it says until when, not what happens then. So it does where the plan was read
    // before it renewed.
    const renewed = !plan?.trouble && plan?.date?.what === 'was' && !!f.until && Date.parse(f.until) > Date.parse(plan.date.at);
    const date = plan && !renewed ? plan.date : f.until ? { what: Date.parse(f.until) < Date.now() ? 'was' as const : 'until' as const, at: f.until, price: undefined } : undefined;
    return {
      word: title ? t('server.plan', { plan: title }) : t(`server.${f.kind}`),
      state: f.ended ? { tone: 'rest', label: t('trouble.ended') } : plan?.trouble ? { tone: TONE[plan.trouble], label: t(`trouble.${plan.trouble}`) } : undefined,
      size: size ? { label: t('fact.size'), value: size } : undefined,
      disk: disk ? { label: t('fact.serverDisk'), value: formatStorage(disk), gb: disk } : undefined,
      paid: date && { label: t(`paid.${date.what}`), value: [formatDate(date.at), date.price].filter(Boolean).join(' · ') },
    };
  }, [t, planFor, own]);
}

/** A reading of the disk that was sold: read in steps of 1000 or of 1024, less what its file system takes. Mirrored disks, or one
 *  part of them, hold much less than was sold: "used of" the size on the server's page would then be wrong. */
const sameDisk = (total: number, gb: number) => total >= gb * 0.9e9 && total <= gb * 1024 ** 3 * 1.02;

/** How large it is, in the words of the server's page, and how full, from what was read already. The sum of its computers is the
 *  least that is used, as the computer's own page says it; a figure with an old reading in it is left out. A whole machine whose size
 *  is not known yet has no line: a computer on it reads one part of the machine's disks, which is not the machine's size. */
export function useServerDisk(server: Pick<ServerFacts, 'id' | 'kind'> | undefined, sold: ServerWords['disk']): { label: string; value: string } | undefined {
  const t = useStrings(strings);
  const room = useRooms().find((r) => r.server === server?.id && r.old === undefined);
  if (!sold && server?.kind === 'dedicated') return undefined;
  if (!room || (sold && !sameDisk(room.total, sold.gb))) return sold && { label: sold.label, value: sold.value };
  return { label: t('fact.serverDisk'), value: t(room.exact ? 'disk.used' : 'disk.usedLeast', { used: formatBinaryBytes(room.used), total: sold?.value ?? formatBinaryBytes(room.total) }) };
}

/** Drawn only while the card is open. */
function ServerDisk({ server, sold }: { server: ServerFacts; sold: ServerWords['disk'] }) {
  const disk = useServerDisk(server, sold);
  return <ThingFacts facts={disk ? [{ ...disk, sign: 'disk' }] : []} />;
}

/** The card of the server a listed computer runs on; undefined where the list does not tell. */
export function useServerThing(): (c: ShellComputer | undefined) => ThingCardProps | undefined {
  const t = useStrings(strings);
  const words = useServerWords();
  const page = usePageLink('computers');
  return useCallback((c) => {
    const f = c?.serverFacts, name = c?.server?.name;
    if (!c || !f || !name || c.lifecycle === 'gone') return undefined;
    const { word, state, size, disk, paid } = words(f, name);
    const place = c.place ?? c.server?.city;
    return {
      kind: 'server', name, word, state, line: place, flag: place ? c.flag : undefined,
      facts: [size && { ...size, sign: 'pulse' }, paid && { ...paid, sign: 'wallet' }],
      extra: disk || f.id ? <ServerDisk server={f} sold={disk} /> : undefined,
      actions: page && f.id && !f.ended ? [{ label: t('openServer'), sign: 'server', href: `${page.href}/servers?server=${encodeURIComponent(f.id)}` }] : [],
    };
  }, [t, words, page]);
}

/** Finds a listed computer that stands on the server meant: by the computer's id, or by the server's own. */
export function useOnServer({ computer, server }: { computer?: string | undefined; server?: string | undefined }): ShellComputer | undefined {
  const { computers } = useShellData();
  return useMemo(() => {
    const on = computers.filter((c) => c.lifecycle !== 'gone' && !!c.serverFacts && !!c.server && (computer ? c.id === computer : !!server && c.server.id === server));
    return on.find((c) => !c.serverFacts?.ended) ?? on[0];
  }, [computers, computer, server]);
}
