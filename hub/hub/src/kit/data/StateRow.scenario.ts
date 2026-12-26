// Behaviour contract of StateRow (web and terminal): the name, its state and its facts are read, an empty fact is not drawn,
// and what waits on the person is a sentence of its own.
import { scenarios } from '../scenario-types';
import { StateRow } from './StateRow';

export default [
  scenarios('StateRow', StateRow, {
    ignored: {},
    unsupported: {},
    cases: [
      {
        name: 'name, state, facts and what it waits on are all said',
        props: { icon: 'key', name: 'Website', state: 'Active', tone: 'ok', facts: ['From any address', '', null], why: ['It waits for your answer.'] },
        steps: [],
        expect: { nodes: [{ target: { text: /Website/ } }, { target: { text: /Active/ } }, { target: { text: /From any address/ } }, { target: { text: /It waits for your answer\./ } }] },
      },
      {
        name: 'its one action is a press that says what it does',
        props: (s) => ({ icon: 'key', name: 'Website', state: 'Waiting', tone: 'warn', action: { id: 'go', label: 'Review', onPress: s.fn('onPress') } }),
        steps: [{ press: { role: 'button', name: 'Review' } }],
        expect: { calls: { onPress: 1 } },
      },
      {
        name: 'without a state the facts stand alone',
        props: { icon: 'key', name: 'Website', facts: ['Takes a minute'] },
        steps: [],
        expect: { nodes: [{ target: { text: /Website/ } }, { target: { text: /Takes a minute/ } }] },
      },
    ],
  }),
];
