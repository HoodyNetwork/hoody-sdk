// What a free server holds: three lines on the Free card, in the words of Plus and Pro.
import { InfoTip, PixelSign, formatMemory, formatNumber, formatStorage, useStrings, type PixelSignName } from '@kit';
import type { ReactNode } from 'react';
import lineup from '../lineup/strings.en.json';
import { FREE } from './free.pure';
import strings from './strings.en.json';
import s from './free.module.css';

const Line = ({ sign, children }: { sign: PixelSignName; children: ReactNode }) => <li><PixelSign name={sign} size={16} /><span>{children}</span></li>;

/** A word of the line with what it means, as on Plus and Pro. */
const Said = ({ term, tip }: { term: string; tip: string }) => <InfoTip text={tip} subject={term}>{term}</InfoTip>;

export function FreeFacts() {
  const t = useStrings(strings);
  const w = useStrings(lineup);
  return (
    <ul className={s.facts}>
      <Line sign="computer"><b>{FREE.computers}</b> {t('computers', { count: FREE.computers })}</Line>
      <Line sign="web">{t('speed', { n: formatNumber(FREE.mbits) })}</Line>
      <Line sign="bolt"><b>{FREE.cores}</b> <Said term={w('line.vcpu')} tip={w('line.vcpu.tip')} /> · <b>{formatMemory(FREE.ramGb)}</b> <Said term={w('line.ram')} tip={w('line.ram.tip')} /> · <b>{formatStorage(FREE.diskGb)}</b> <Said term={w('line.storage')} tip={w('line.storage.tip')} /></Line>
    </ul>
  );
}
