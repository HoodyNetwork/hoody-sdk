// Behaviour contract of "Open on <computer>" (web and terminal): on a stopped computer a use starts it, or is off when it
// cannot be started. What the uses of a running one do is shared code (openUses.ts), held by the page tests.
import { scenarios } from '../../../kit/scenario-types';
import type { Computer } from '../types';
import { OpenOn } from './OpenOn';

const running = { id: 'c'.repeat(24), name: 'atlas', status: 'running', project_id: 'p'.repeat(24), server_id: 's'.repeat(24), server_name: 'n12' } as Computer;
const stopped = { ...running, status: 'stopped' } as Computer;
// The web's row is named "Terminal Start", the terminal's link "Terminal: Start".
const TERMINAL = { role: 'button', name: /^Terminal/ } as const;

export default scenarios('OpenOn', OpenOn, {
  ignored: { current: 'read by the Agent use of a running computer only, which leaves the page: overview.agent.test.tsx, overview.agent.term.test.tsx' },
  unsupported: {},
  cases: [
    {
      name: 'a stopped computer: a press on a use starts it',
      covers: ['onStart'],
      props: (s) => ({ c: stopped, current: true, canStart: true, onStart: s.fn('onStart') }),
      steps: [{ press: TERMINAL }],
      expect: { calls: { onStart: 1 } },
    },
    {
      name: 'a stopped computer that cannot be started: the use is off',
      covers: ['canStart'],
      props: (s) => ({ c: stopped, current: true, canStart: false, onStart: s.fn('onStart') }),
      steps: [],
      expect: { calls: { onStart: 0 }, nodes: [{ target: TERMINAL, states: { disabled: true } }] },
    },
  ],
});
