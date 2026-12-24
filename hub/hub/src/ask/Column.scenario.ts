// The Ask column's hooks card: hooks hold the agent until someone trusts them. The card says so and links to the AI
// settings where they are reviewed, inside the Hub: it offers no trust control, and nothing opens outside.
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
      name: 'the card says a hook holds the agent; its one link goes to the hooks in the AI settings, and nothing opens outside',
      props: { t },
      steps: [{ expect: { nodes: [{ target: { text: 'A hook is holding the agent' } }, { target: { role: 'button' }, absent: true }] } }, { press: { role: 'link', name: 'Open Hooks' } }],
      expect: { opened: 0, location: '/ai/rules' },
    },
  ],
});
