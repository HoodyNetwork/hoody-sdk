// The Ask column's hooks card: hooks hold the agent until someone trusts them. The card only says so: it offers no
// link and no trust control, and nothing opens.
import strings from './strings.en.json';
import { scenarios } from '../kit/scenario-types';
import { HooksHeld } from './Column';

const table = strings as Record<string, string>;
const t = ((k: string, o?: Record<string, unknown>) => (table[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(o?.[x] ?? ''))) as never;

export default scenarios('HooksHeld', HooksHeld, {
  ignored: {},
  unsupported: {},
  cases: [
    {
      name: 'the card says a hook holds the agent and offers no link; nothing opens',
      props: { t },
      steps: [],
      expect: { opened: 0, nodes: [{ target: { text: 'A hook is holding the agent' } }, { target: { role: 'link' }, absent: true }, { target: { role: 'button' }, absent: true }] },
    },
  ],
});
