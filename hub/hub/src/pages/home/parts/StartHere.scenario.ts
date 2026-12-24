// Home's "Start here" on both surfaces: the next step has the button, and Hide takes the card away.
import { scenarios } from '../../../kit/scenario-types';
import { StartHere } from './StartHere';

const claimCard = (press: () => void, isDisabled = false) => ({
  done: 0,
  items: [
    { id: 'server', state: 'now', title: 'Claim your server', text: 'Your free server is ready.', button: { label: 'Claim it', icon: 'arrow-right', primary: true, claim: { press, busy: false, isDisabled, trouble: false } } },
    { id: 'computer', state: 'later', title: 'Open your computer', text: 'After your server is there' },
    { id: 'bot', state: 'later', title: 'Make your first Bot', text: 'The last step' },
  ],
});

export default [
  scenarios('StartHere', StartHere, {
    unsupported: {},
    cases: [
      {
        name: 'all three steps are said, and the button of the next one claims the server',
        props: (s) => ({ card: claimCard(s.fn('claim')) }),
        steps: [{ press: { role: 'button', name: 'Claim it' } }],
        expect: { calls: { claim: 1 }, nodes: [{ target: { text: 'Open your computer' } }, { target: { text: 'Make your first Bot' } }, { target: { text: '0 of 3 done' } }] },
      },
      {
        name: 'a claim that cannot be made now takes no press',
        props: (s) => ({ card: claimCard(s.fn('claim'), true) }),
        steps: [{ press: { role: 'button', name: 'Claim it' }, force: true }],
        expect: { calls: { claim: 0 } },
      },
      {
        name: 'Hide, from the menu of the card',
        props: (s) => ({ card: claimCard(s.fn('claim')), onHide: s.fn('onHide') }),
        steps: [{ press: { role: 'button', name: /^More/ } }, { press: { role: 'menuitem', name: 'Hide Start here' } }],
        expect: { calls: { onHide: 1, claim: 0 } },
      },
    ],
  }),
];
