// The Ask dock when the agent cannot take the conversation (an Agent too old, another account's Agent): the band says
// so and offers no way out of the Hub; nothing opens.
import strings from './strings.en.json';
import { scenarios } from '../kit/scenario-types';
import { Blocked } from './AskPanel';

const table = strings as Record<string, string>;
const t = ((k: string, o?: Record<string, unknown>) => (table[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(o?.[x] ?? ''))) as never;

// The engine is read only by the retry and gone views, not by this one.
const eng = {} as never;
const b = { key: 'ask.unsupported', act: 'agent' as const, tone: 'warn' as const, agent: true };

export default scenarios('Blocked', Blocked, {
  ignored: {},
  unsupported: { eng: 'read only by the retry and gone views (Retry, New conversation): the engine\'s own tests' },
  cases: [
    {
      name: 'an Agent that cannot take the conversation: no Agent app action, nothing opens',
      props: { b, eng, computer: 'atlas', t },
      steps: [],
      expect: { opened: 0, nodes: [{ target: { text: /Agent app/ }, absent: true }] },
    },
  ],
});
