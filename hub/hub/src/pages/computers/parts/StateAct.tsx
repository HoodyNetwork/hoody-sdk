// THE state of a computer and the one press that fits it, for every list of computers: Start, Resume, Restart when it failed,
// Stop while it runs. While a change is out the state says it and there is no button; the older state never comes back meanwhile
// (the page's `ops` hold the change until the computer's own answer).
//   <State c op />     the words with their lamp        <StateAct c op caps onAction />     the button
import { Button, useStrings } from '@kit';
import { allowedOps, bucket } from '../logic';
import strings from '../strings.en.json';
import { Revive, State, type TileProps } from './inside/all/Tile';

export { State };

type ActProps = Pick<TileProps, 'c' | 'op' | 'caps' | 'onAction'>;

/** The change the button makes now, so a menu beside it can leave that one out; null: no button. */
export function actOf({ c, op, caps }: Omit<ActProps, 'onAction'>): 'start' | 'resume' | 'restart' | 'stop' | null {
  const b = bucket(c.status);
  if (op?.kind === 'busy' || op?.kind === 'pending' || b === 'starting') return null;
  const can = allowedOps(c, caps);
  if (b === 'running') return can.includes('stop') ? 'stop' : null;
  return can.find((o) => o === 'start' || o === 'resume' || (b === 'failed' && o === 'restart')) as 'start' | 'resume' | 'restart' | undefined ?? null;
}

export function StateAct(p: ActProps) {
  const t = useStrings(strings);
  if (actOf(p) === 'stop') return <Button size="sm" variant="secondary" chip={false} icon="stop" aria-label={`${t('menu.stop')} ${p.c.name}`} onPress={() => p.onAction(p.c, 'stop')}>{t('menu.stop')}</Button>;
  return <Revive {...p} />;
}
