// Accepting the domain registration agreement, on both surfaces: only the person's own press ticks the box.
import { scenarios } from '../../../kit/scenario-types';
import { AgreementBox } from './agreement';

const BUY = /I accept the domain registration agreement/;

export default [
  scenarios('AgreementBox', AgreementBox, {
    unsupported: {},
    cases: [
      {
        name: 'the box starts empty; a press on it accepts, a second one takes it back',
        props: (s) => ({ who: 'buy', url: null, isSelected: false, onChange: s.fn('onChange') }),
        control: { value: 'isSelected', onChange: 'onChange' },
        steps: [
          { expect: { nodes: [{ target: { role: 'checkbox', name: BUY }, states: { checked: false } }] } },
          { press: { role: 'checkbox', name: BUY } },
          { expect: { nodes: [{ target: { role: 'checkbox', name: BUY }, states: { checked: true } }] } },
          { press: { role: 'checkbox', name: BUY } },
        ],
        expect: { calls: { onChange: [[true], [false]] } },
      },
      {
        name: 'a new legal owner accepts in their own words',
        props: (s) => ({ who: 'owner', url: null, isSelected: false, onChange: s.fn('onChange') }),
        steps: [],
        expect: { calls: { onChange: 0 }, nodes: [{ target: { role: 'checkbox', name: /The new owner accepts/ }, states: { checked: false } }] },
      },
      {
        name: 'with its address the agreement is a link, and the box stays as it was',
        props: (s) => ({ who: 'buy', url: 'https://example.com/agreement', isSelected: false, onChange: s.fn('onChange') }),
        steps: [],
        expect: { calls: { onChange: 0 }, nodes: [{ target: { role: 'link', name: /agreement/ } }, { target: { role: 'checkbox' }, states: { checked: false } }] },
      },
      {
        name: 'disabled: a press changes nothing',
        props: (s) => ({ who: 'buy', url: null, isSelected: false, isDisabled: true, onChange: s.fn('onChange') }),
        steps: [{ press: { role: 'checkbox', name: BUY }, force: true }],
        expect: { calls: { onChange: 0 }, nodes: [{ target: { role: 'checkbox', name: BUY }, states: { disabled: true } }] },
      },
    ],
  }),
];
