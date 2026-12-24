// A computer of the Bots page as a kit picker row: this page keeps its own facts of a computer (its state in four
// words, its country as a flag), so the kit's mapping takes them from here, the same way in every drawer.
import type { ComputerChoice, useComputerChoice } from '@kit';
import type { Computer } from '../data';

export function botComputerChoice(choice: ReturnType<typeof useComputerChoice>, c: Computer, extra?: Parameters<ReturnType<typeof useComputerChoice>>[1]): ComputerChoice {
  const row = choice({
    id: c.id,
    name: c.name,
    status: c.state,
    server_expired: c.shown === 'expired',
    server_name: c.server,
    ...(c.placement ? { placement: c.placement } : {}),
    ...(c.city ? { city: c.city } : {}),
    ...(c.color ? { color: c.color } : {}),
  }, extra);
  return { ...row, ...(c.shown ? { shown: c.shown } : {}), ...(c.flag ? { flag: c.flag } : {}) };
}
