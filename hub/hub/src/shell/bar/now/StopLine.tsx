// "Stop what Chief does now?" in the row itself: the question, its two answers, and then what became of it.
import { Button } from '@kit';
import { useStrings } from '@kit/strings';
import type { StopSays } from './parts';
import strings from './strings.en.json';
import s from './now.module.css';

export interface StopLineProps { name: string; says: StopSays; /** A press would stop the turn that is shown. */ can: boolean; onStop: () => void; onClose: () => void }

export function StopLine({ name, says, can, onStop, onClose }: StopLineProps) {
  const t = useStrings(strings);
  const asks = says === 'ask' || says === 'reading';
  return <div className={s.stopLine} role="group" aria-label={t('stopName', { name })}>
    <span role="status">{says === 'ask' ? t('stop.ask', { name }) : t(`stop.${says}`)}</span>
    {asks && <Button size="sm" variant="danger" icon="stop" isDisabled={!can} onPress={onStop}>{t('stop')}</Button>}
    {says !== 'sending' && <Button size="sm" variant="ghost" onPress={onClose}>{asks ? t('stop.keep') : 'OK'}</Button>}
  </div>;
}
