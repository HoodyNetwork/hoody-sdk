// Behaviour contract of what stands beside an opened browser: the agent that works in it. With no browser it leaves the page as it is.
// The agent's own chat needs the page's data (web: Control.test.tsx, realm.test.tsx).
import { createElement as h } from 'react';
import { atRoute, loose } from '@kit/layouts/scenarioRoute';
import { scenarios } from '@kit/scenario-types';
import { Beside } from './Beside';

export default scenarios('Beside', loose(Beside), {
  ignored: {},
  unsupported: {},
  cases: [
    {
      name: 'no browser: only what stands in it, and no way to a chat',
      props: { at: undefined, children: 'The browser' },
      mount: ((C: unknown, p: Record<string, unknown>) => atRoute(() => h(C as never, p), '/browsers')) as never,
      steps: [],
      expect: { nodes: [{ target: { text: 'The browser' } }, { target: { role: 'button' }, absent: true }] },
    },
  ],
});
