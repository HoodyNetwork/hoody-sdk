// "Use with your agent": the trigger opens the drawer. Web and terminal. What the drawer holds is the widget's own
// tests' matter.
import { createElement as h } from 'react';
import { scenarios } from '../scenario-types';
import { atRoute, loose } from '../layouts/scenarioRoute';
import { AgentHint } from './AgentHint';
import strings from './AgentHint.strings.en.json';

export default scenarios('AgentHint', loose(AgentHint), {
  ignored: {
    size: 'control height (32 px / default): a terminal row is one cell high',
    isOpen: 'the web Files page opens the drawer from its own menu; the terminal draws the button on every page',
    onOpenChange: 'as isOpen',
  },
  unsupported: {},
  cases: [
    {
      name: 'the trigger opens the drawer',
      props: { page: 'keys', facts: { realm: null, computer: null } },
      mount: (C, p) => atRoute(() => h(C, p as never)),
      steps: [{ press: { role: 'button', name: strings['hint.label'] } }],
      expect: { nodes: [{ target: { role: 'dialog', name: strings['hint.title'] } }] },
    },
  ],
});
