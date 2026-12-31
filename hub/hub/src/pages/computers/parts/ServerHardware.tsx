// What a server is made of, in the open in its window. A whole machine: its processor, memory, every drive and its network, in the
// words it was offered with (kit/purchase/hardware). A shared one: the share its plan gives it, never the host's own hardware.
import { AnatomySection, FactLines, formatMemory, formatStorage, useStrings, type FactLine } from '@kit';
import { hardwareRows, hardwareStrings, type HardwareFacts } from '@kit/purchase/hardware';
import type { ReactNode } from 'react';
import strings from './ServerDetail.strings.en.json';
import s from './ServerHardware.module.css';

export interface Share {
  /** "3 vCPU"; empty: not known. */
  cores: string;
  ramGb: number | null;
  diskGb: number | null;
  /** Mbit/s each way, as its plan says. */
  netMbps: number | null;
  /** The plan's name; empty: not known. */
  plan: string;
}

export interface ServerHardwareProps {
  /** A whole machine's own hardware. */
  machine?: HardwareFacts | undefined;
  /** A shared server's part of a larger one. */
  share?: Share | undefined;
  place: ReactNode;
  /** The info tip on how the drives are joined; none where nothing is to say. */
  raid?: ReactNode;
}

/** The names a server's parts have wherever one is offered or shown ("Processor", "Memory"). */
export const useHardwareWords = () => useStrings(hardwareStrings);

export function ServerHardware({ machine, share, place, raid }: ServerHardwareProps) {
  const t = useStrings(strings);
  const words = useHardwareWords();
  const rows: FactLine[] = machine ? hardwareRows(words, machine).map((r) => ({
    label: r.label,
    value: (
      <span className={s.lines}>
        {r.lines.map((line, i) => <span key={i}><bdi>{line}</bdi>{r.id === 'drives' && i === r.lines.length - 1 ? raid : null}</span>)}
        {r.id === 'drives' && raid ? <small>{t('sd.raid.warning')}</small> : null}
      </span>
    ),
  })) : [];
  if (share) {
    if (share.cores) rows.push({ label: words('processor'), value: share.cores });
    if (share.ramGb !== null) rows.push({ label: words('memory'), value: formatMemory(share.ramGb) });
    if (share.diskGb !== null) rows.push({ label: t('sd.limit.disk'), value: formatStorage(share.diskGb) });
    if (share.netMbps !== null) rows.push({ label: words('network'), value: t('sd.limit.netValue', { n: share.netMbps }) });
  }
  if (place) rows.push({ label: t('sd.location'), value: place });
  if (!rows.length) return null;
  return (
    <AnatomySection id="server-hardware" title={t('sd.hardware')} state={{ kind: 'ready' }}
      {...(share ? { note: share.plan ? t('sd.shareOf', { plan: share.plan }) : t('sd.share') } : {})}>
      <FactLines long items={rows} label={t('sd.hardware')} />
    </AnatomySection>
  );
}
