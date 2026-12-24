// The place question on both surfaces: every place is one radio in view, a full one says so and can't be taken.
import { scenarios } from '../scenario-types';
import { PlaceChoice, PlaceFact } from './PlaceChoice';

const BASE = {
  question: 'Where should it be?',
  hint: 'It stays there.',
  auto: { value: 'auto', name: 'Automatic', line: 'Right now that is Frankfurt.' },
  places: [
    { value: 'fra', code: 'DE', name: 'Frankfurt', country: 'Germany' },
    { value: 'nyc', code: 'US', name: 'New York', country: 'United States', full: true },
    { value: 'sin', code: 'SG', name: 'Singapore' },
  ],
  value: 'auto',
  fullLabel: 'Full',
};

const place = scenarios('PlaceChoice', PlaceChoice, {
  ignored: { fullWhy: 'said after a press on a full place; in the terminal such a place is off, with "Full" at the end of its line, and takes no press' },
  unsupported: {},
  cases: [
    {
      name: 'every place is in view, Automatic is chosen and says which place it means, and choosing another reports it',
      props: (s) => ({ ...BASE, onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [
        { expect: { nodes: [
          { target: { text: 'Where should it be?' } },
          { target: { text: 'It stays there.' } },
          { target: { text: /Right now that is Frankfurt\./ } },
          { target: { role: 'radio', name: /Automatic/ }, states: { checked: true } },
          { target: { role: 'radio', name: /Frankfurt, Germany/ }, states: { checked: false } },
        ] } },
        { press: { role: 'radio', name: /Singapore/ } },
      ],
      expect: {
        calls: { onChange: [['sin']] },
        nodes: [
          { target: { role: 'radio', name: /Singapore/ }, states: { checked: true } },
          { target: { role: 'radio', name: /Automatic/ }, states: { checked: false } },
        ],
      },
    },
    {
      name: 'a full place says so and cannot be taken',
      props: (s) => ({ ...BASE, onChange: s.fn('onChange') }),
      steps: [{ click: { role: 'radio', name: /New York, United States/ }, force: true }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: { role: 'radio', name: /New York, United States/ }, states: { disabled: true, checked: false }, description: /Full/ }] },
    },
    {
      name: 'locked, no place can be taken, and what the page has to say stays in view',
      props: (s) => ({ ...BASE, isDisabled: true, note: 'The list could not be read.', onChange: s.fn('onChange') }),
      steps: [{ click: { role: 'radio', name: /Singapore/ }, force: true }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: { text: 'The list could not be read.' } }, { target: { role: 'radio', name: /Singapore/ }, states: { disabled: true } }] },
    },
  ],
});

const fact = scenarios('PlaceFact', PlaceFact, {
  ignored: {},
  unsupported: {},
  cases: [
    {
      name: 'the one place is said with its country, and nothing is asked',
      props: () => ({ title: 'Its place', hint: 'It stays there.', place: { value: 'sin', code: 'SG', name: 'Singapore' }, fullLabel: 'Full' }),
      steps: [],
      expect: { nodes: [{ target: { text: 'Its place' } }, { target: { text: 'It stays there.' } }, { target: { text: /Singapore/ } }] },
    },
  ],
});

export default [place, fact];
