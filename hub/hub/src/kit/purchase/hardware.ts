// What a whole machine is made of, in the same four rows wherever it is shown: on offer, in its own window, on a card. The words of
// each fact are core's (listingRules), so a rented machine reads as it did when it was picked. A fact that is not given has no line.
import { listingRules, type commerceRules } from '@core';
import { formatNumber, keepUnits } from '../format';
import { makeT } from '../strings';
import strings from './hardware.strings.en.json';

export { strings as hardwareStrings };
export type HardwareWords = ReturnType<typeof makeT<typeof strings>>;

export interface HardwareFacts {
  cpuModel: string;
  cores: number | null;
  threads: number | null;
  ramGb: number | null;
  ramType: string;
  ramMhz: number | null;
  disks: ReturnType<typeof commerceRules.disksOf>;
  diskSummary: string;
  diskGb: number | null;
  bandwidthMbps: number | null;
  trafficTb: number | null;
  trafficUnlimited: boolean;
  ipv4Count: number | null;
}

export interface HardwareRow {
  id: 'processor' | 'memory' | 'drives' | 'network';
  label: string;
  /** The first line is the fact, the others add to it; every drive group has a line of its own. */
  lines: readonly string[];
}

export function hardwareRows(t: HardwareWords, f: HardwareFacts): HardwareRow[] {
  const disks = { disks: f.disks, diskSummary: f.diskSummary || null, diskGb: f.diskGb };
  // Cores alone need their word: beside the threads core says both.
  const cores = f.threads === null && f.cores !== null ? keepUnits(t('processor.cores', { count: f.cores })) : listingRules.coresLine(f);
  const memory = listingRules.ramLine({ ramGb: f.ramGb, ramType: f.ramType || null });
  const rows: [HardwareRow['id'], string[]][] = [
    ['processor', [f.cpuModel, cores]],
    ['memory', [memory && f.ramMhz ? keepUnits(t('memory.speed', { memory, mhz: formatNumber(f.ramMhz) })) : memory]],
    ['drives', f.disks.length ? f.disks.map((g) => listingRules.diskGroupLine(g, disks, true)) : [listingRules.disksLine(disks)]],
    ['network', [
      f.bandwidthMbps ? listingRules.bandwidthLine(f.bandwidthMbps) : '',
      f.trafficUnlimited ? t('network.unlimited') : f.trafficTb ? keepUnits(t('network.traffic', { n: formatNumber(f.trafficTb) })) : '',
      f.ipv4Count ? t('network.ipv4', { count: f.ipv4Count }) : '',
    ]],
  ];
  return rows.map(([id, lines]) => ({ id, label: t(id), lines: lines.filter(Boolean) })).filter((r) => r.lines.length > 0);
}
