// The agent on a tile of the wall: its task's name leads to the browser with its chat at the side.
import { TextButton, useGo, useStrings } from '@kit';
import { browserLink } from '../links';
import type { Item } from '../logic';
import strings from './strings.en.json';
import { useWorkers } from './workers';

export function useTileAgent(row: Item) {
  const t = useStrings(strings);
  const go = useGo();
  const worker = useWorkers().of(row);
  const session = row.entry?.session;
  // Someone the Hub does not know may be connected; then nothing is offered that would get in the way.
  const free = !worker && session?.state === 'running' && !session.handoff && (session.use?.agents ?? 0) === 0;
  return {
    /** Nobody works in it: an agent can be asked. */
    free,
    ask: t('askAgent'),
    name: worker ? <TextButton literal shrink onPress={() => go(browserLink(row.id))} aria-label={t('toChat', { name: worker.name })}>{worker.name}</TextButton> : null,
  };
}
