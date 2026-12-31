// One row each for SSH, the internet, the firewall and the project: the name, what holds now, and a press opens its part
// right under it. Read from the same queries as the parts (one key each, no second fetch). Anything not read whole says
// "Can't tell".
import { useCan } from '@core';
import { Icon, PixelSign, useStrings, type PixelSignName } from '@kit';
import { StateWord } from '@kit/look';
import { useEffect, type ReactNode } from 'react';
import { useFirewall, useNetworkSetting } from '../../../firewall.data';
import { hasSshKey } from '../../../logic';
import type { Computer } from '../../../types';
import { permissionsFrozen } from '../../AccessDrawer';
import { useExitGlance } from '../../ExitIp';
import { accessPill } from '../../Firewall';
import type { FwList } from '../../Firewall.logic';
import fwStrings from '../../Firewall.strings.en.json';
import netStrings from '../../Network.strings.en.json';
import { shownAccess } from '../../NetworkSetting.logic';
import { noInternetState } from '../../NoInternet.logic';
import s from './calm.module.css';
import strings from './strings.en.json';

export type PartId = 'ssh' | 'out' | 'fw' | 'project';
export const partOf = (id: PartId): string => `access-part-${id}`;

/** The rules in force that turn traffic away, in and out: as many as the list under the row shows. Null: one could not be read. */
export const blockingRules = (l: FwList): number | null =>
  l.unreadable > 0 ? null : [...l.ingress, ...l.egress].filter((r) => r.action !== 'allow' && r.state === 'enabled').length;

export interface FactsProps {
  c: Computer;
  project: string | undefined;
  isOpen: (id: PartId) => boolean;
  onPress: (id: PartId) => void;
  onSettled: (id: string) => void;
}

/** Draws the row of a part, wherever the place puts it. */
export function useFactRow({ c, project, isOpen, onPress, onSettled }: FactsProps): (id: PartId) => ReactNode {
  const t = useStrings(strings);
  const tn = useStrings(netStrings);
  const tf = useStrings(fwStrings);
  const gone = permissionsFrozen(c) !== undefined;
  // Read only where it can be answered: not for a computer on no server, nor with a sign-in that may not read firewalls.
  const on = useCan('resources.firewalls') && !gone && !!c.id;
  const q = useFirewall(c.id, on);
  const exit = useExitGlance(c);
  const { setting } = useNetworkSetting(c.id, on);
  const reading = on && q.isPending && q.fetchStatus !== 'paused';
  const busy = (on && (q.isPending || setting === 'reading')) || exit?.kind === 'reading';
  useEffect(() => {
    if (!busy) onSettled(c.id);
  }, [c.id, busy, onSettled]);
  // A failed or paused read proves nothing: what is cached may be old.
  const l = !on || q.isError || q.fetchStatus === 'paused' ? undefined : q.data;
  const wait = tn('glance.reading');
  const unknown = tn('glance.cantTell');

  const out = !on ? 'unknown' : reading ? 'reading' : shownAccess(noInternetState(l), setting);
  const outWord = out === 'reading' ? wait : out === 'unknown' && !l ? unknown : tf(accessPill(out).key);
  // Another exit is worth a word here; its own address is the usual.
  const via = exit?.kind === 'via' && out !== 'on'
    ? (!exit.label ? tn('glance.exit.unnamed') : exit.down ? tn('glance.exit.down', { proxy: exit.label }) : exit.unsure ? tn('glance.exit.unsure', { proxy: exit.label }) : exit.label)
    : undefined;
  const outText = via ? t('out.via', { word: outWord, via }) : outWord;
  const blocking = l ? blockingRules(l) : null;
  const fwWord = reading ? wait : blocking === null ? unknown : blocking === 0 ? t('fw.off') : t('fw.short', { count: blocking });

  const rows: Record<PartId, { sign: PixelSignName; name: string; value: ReactNode }> = {
    // Opened, the part under it says so itself.
    ssh: { sign: 'terminal', name: t('row.ssh'), value: isOpen('ssh') ? null : t(hasSshKey(c) ? 'ssh.key' : 'ssh.none') },
    // No sign for what is normal. Blocked is somebody's choice (off); half blocked waits for the person to finish it.
    out: { sign: 'web', name: t('row.out'), value: gone ? t('gone') : out === 'on' ? <StateWord tone="off" label={outText} /> : out === 'partial' ? <StateWord tone="wait" label={outText} /> : outText },
    fw: { sign: 'shield', name: t('row.fw'), value: gone ? t('gone') : fwWord },
    project: { sign: 'projects', name: t('row.project'), value: project ?? unknown },
  };
  return (id) => {
    const { sign, name, value } = rows[id];
    const open = isOpen(id);
    return (
      <h3 className={s.rowHead}>
        <button type="button" className={s.row} aria-expanded={open} aria-controls={partOf(id)} onClick={() => onPress(id)}>
          <PixelSign name={sign} size={24} />
          <span className={s.name}>{name}</span>
          <span className={s.value}>{value}</span>
          <span className={s.turn} aria-hidden="true"><Icon name="chevron-down" size="sm" /></span>
        </button>
      </h3>
    );
  };
}
