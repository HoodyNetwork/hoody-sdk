// The computer tabs' fact rows and row actions on both surfaces.
import { scenarios } from '../../../kit/scenario-types';
import { FactRow, RowActions } from './TabRows';

const row = { lead: '1.', name: 'SSH key', children: 'laptop', end: 'Change' };

const fact = scenarios('FactRow', FactRow, {
  ignored: { links: 'look only: more room between several links; the terminal draws the links themselves' },
  unsupported: {},
  cases: [
    {
      name: 'what leads the fact, its value and what stands at its end are said',
      props: row,
      mount: (C, p, _s, html) => html('dl', null, html(C as never, p)),
      steps: [],
      expect: { nodes: [{ target: { text: /^1\.$/ } }, { target: { text: 'laptop' } }, { target: { text: 'Change' } }] },
    },
    {
      name: 'the fact is a term with its name',
      props: row,
      mount: (C, p, _s, html) => html('dl', null, html(C as never, p)),
      only: { platform: 'term', why: 'the web finds a dt by its text (the next case): a term takes no name from its words there' },
      steps: [],
      expect: { nodes: [{ target: { role: 'term', name: 'SSH key' } }] },
    },
    {
      name: 'the fact is said',
      props: row,
      mount: (C, p, _s, html) => html('dl', null, html(C as never, p)),
      only: { platform: 'web', why: 'the terminal finds a term by its role (the case before)' },
      steps: [],
      expect: { nodes: [{ target: { text: 'SSH key' } }] },
    },
  ],
});

const actions = scenarios('RowActions', RowActions, {
  ignored: { at: 'where the web places a surface one of the actions opens; the terminal opens its own dialog' },
  unsupported: {},
  cases: [
    {
      name: 'the actions are a group with a name',
      props: { label: 'Actions for Files', children: 'Open' },
      steps: [],
      expect: { nodes: [{ target: { role: 'group', name: 'Actions for Files' } }, { target: { text: 'Open' } }] },
    },
  ],
});

export default [fact, actions];
