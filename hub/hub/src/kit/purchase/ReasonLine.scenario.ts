// Why the purchase button waits, on both surfaces: the sentence is said, and where it leads somewhere a press goes there.
import { scenarios } from '../scenario-types';
import { ReasonLine } from './ReasonLine';

export default [
  scenarios('ReasonLine', ReasonLine, {
    ignored: {
      box: "the web's press brings the agreement's box into view and focuses it; in the terminal the sentence is no press: Tab reaches the box and the drawer follows the focus",
      id: 'read: it only ties the sentence to the button that waits; the words are the same',
    },
    unsupported: {},
    cases: [
      {
        name: 'a press on the sentence goes where it leads',
        props: (s) => ({ children: 'Your wallet is short by $4.00.', onPress: s.fn('onPress') }),
        steps: [{ press: { role: 'button', name: 'Your wallet is short by $4.00.' } }],
        expect: { calls: { onPress: 1 } },
      },
      {
        name: 'for the agreement the sentence is said',
        props: { children: 'Tick the box to agree to the terms first.', id: 'why' },
        steps: [],
        expect: { nodes: [{ target: { text: 'Tick the box to agree to the terms first.' } }] },
      },
    ],
  }),
];
