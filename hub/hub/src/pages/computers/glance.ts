// What the window under the top bar's computer shows of one computer. The bar loads this file by itself (shell/bar/glance.tsx)
// and draws it only in the open window: closed, nothing is asked. Each figure is read once per opening, never on a timer.
import { computerPresentation, computersPage, useComputersAll } from '@core';
import { openOutside, useStrings } from '@kit';
import { usePrograms, useUsage } from './data';
import { links } from './links';
import { PROGRAMS, PROGRAM_ATTENTION, bucket, secondsSince, upText } from './logic';
import { programUrl } from './urls';
import strings from './strings.en.json';
import type { Computer, Usage } from './types';

export type Way = (typeof PROGRAMS)[number];
export interface GlanceNow {
  cores: number | null;
  memoryGb: number | null;
  /** Programs running now; undefined while not known. */
  programs?: number;
  /** The ones a person should look at. */
  look: readonly { id: string; name: string; state: string }[];
  usage?: Usage | null;
  up?: string;
  /** Still on its way: the places of the figures are held. */
  loading: boolean;
  failed: boolean;
  retry: () => void;
  ways: readonly { id: Way; open?: () => void }[];
  programsHref: (handle: string) => string;
}

/** undefined: still being read; null: the list does not have it, so no reading will come. */
export function useGlance(id: string): GlanceNow | null | undefined {
  const t = useStrings(strings);
  const list = computersPage.use(undefined);
  const near = list.data?.rows.find((x) => x.id === id);
  // Only one past the first page needs the later ones, which the shell has read by then.
  const all = useComputersAll({ enabled: !!list.data && !near, throughId: id });
  const c = (near ?? all.rows?.find((x) => x.id === id)) as Computer | undefined;
  const running = !!c && bucket(c.status) === 'running';
  const kit = running && c?.hoody_kit !== false;
  const programs = usePrograms(c, kit);
  const usage = useUsage(id, running);
  if (!c) return list.data ? (all.loading || all.more || all.refreshing ? undefined : null) : list.isError ? null : undefined;
  const { cpu, ram } = computerPresentation(c);
  const rows = programs.data;
  const longest = Math.max(0, ...(rows ?? []).map((p) => p.uptimeSeconds ?? 0));
  const seconds = secondsSince(usage.data?.started, Date.now()) ?? (longest || null);
  return {
    cores: cpu ?? null,
    memoryGb: ram ?? null,
    programs: rows?.filter((p) => p.state === 'running').length,
    look: (rows ?? []).filter((p) => PROGRAM_ATTENTION.has(p.state)).map(({ id: key, name, state }) => ({ id: key, name, state })),
    usage: usage.data,
    up: running && seconds ? upText(seconds, t) : undefined,
    loading: running && usage.isPending,
    failed: running && !usage.data && !!usage.error,
    retry: () => { void programs.refetch(); void usage.refetch(); },
    ways: PROGRAMS.map((way) => {
      const url = kit ? programUrl(c, way) : '';
      return { id: way, open: url ? () => { openOutside(url); } : undefined };
    }),
    programsHref: links.programs,
  };
}
