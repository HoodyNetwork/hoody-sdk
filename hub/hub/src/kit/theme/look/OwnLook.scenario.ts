// Behaviour contract of the box with a document's own look (web and terminal): its content is there, whatever the look is.
import { createElement as h } from 'react';
import { loose } from '../../layouts/scenarioRoute';
import { scenarios } from '../../scenario-types';
import { OwnLook } from './OwnLook';

export default scenarios('OwnLook', loose(OwnLook), {
  ignored: { look: 'a terminal keeps its own colours, so a document\'s look is not drawn there' },
  unsupported: {},
  cases: [
    {
      name: 'the content is drawn',
      props: { look: 'account' },
      mount: (C, p, _s, html) => h(C, { ...(p as Record<string, unknown>), children: (html as typeof h)('p', null, 'Sign-ups today') } as never),
      steps: [],
      expect: { nodes: [{ target: { text: 'Sign-ups today' } }] },
    },
  ],
});
