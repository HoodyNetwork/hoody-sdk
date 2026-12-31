// The place question on both surfaces: on the web one dropdown, in the terminal one radio row per place. On both Automatic
// comes first and says which place it means, a full place says so and can't be taken.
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

/** The web's closed field: named by what it shows and by the question. */
const FIELD = { role: 'button', name: /Where should it be\?$/ } as const;
const WEB = { platform: 'web', why: 'the web asks with one dropdown; the terminal shows every place as a radio row (the cases for the terminal below)' } as const;
const TERM = { platform: 'term', why: 'the terminal shows every place as a radio row; the web asks with one dropdown (the cases for the web above)' } as const;

const place = scenarios('PlaceChoice', PlaceChoice, {
  ignored: { fullWhy: 'said in the row of a full place; in the terminal such a place is off, with "Full" at the end of its line' },
  unsupported: {},
  cases: [
    {
      name: 'the dropdown says the choice; open, Automatic says which place it means, and choosing another reports it and closes',
      only: WEB,
      props: (s) => ({ ...BASE, onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [
        { expect: { nodes: [{ target: { text: 'It stays there.' } }, { target: FIELD, name: /^Automatic/, states: { expanded: false } }, { target: { role: 'option', name: /Automatic/ }, absent: true }] } },
        { press: FIELD },
        { expect: { nodes: [
          { target: { text: /Right now that is Frankfurt\./ } },
          { target: { role: 'option', name: /Automatic/ }, states: { selected: true } },
          { target: { role: 'option', name: /^Frankfurt/ }, states: { selected: false } },
        ] } },
        { click: { role: 'option', name: /Singapore/ }, force: true },
      ],
      expect: { calls: { onChange: [['sin']] }, nodes: [{ target: FIELD, name: /^Singapore/, states: { expanded: false } }] },
    },
    {
      name: 'in the dropdown a full place says so and cannot be taken',
      only: WEB,
      props: (s) => ({ ...BASE, onChange: s.fn('onChange') }),
      steps: [{ press: FIELD }, { click: { role: 'option', name: /New York/ }, force: true }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: { role: 'option', name: /New York\s*Full/ }, states: { disabled: true, selected: false } }] },
    },
    {
      name: 'locked, the dropdown does not open, and what the page has to say stays in view',
      only: WEB,
      props: (s) => ({ ...BASE, isDisabled: true, note: 'The list could not be read.', onChange: s.fn('onChange') }),
      steps: [{ click: FIELD, force: true }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: { text: 'The list could not be read.' } }, { target: FIELD, states: { disabled: true } }, { target: { role: 'option', name: /Singapore/ }, absent: true }] },
    },
    {
      name: 'every place is in view, Automatic is chosen and says which place it means, and choosing another reports it',
      only: TERM,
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
      only: TERM,
      props: (s) => ({ ...BASE, onChange: s.fn('onChange') }),
      steps: [{ click: { role: 'radio', name: /New York, United States/ }, force: true }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: { role: 'radio', name: /New York, United States/ }, states: { disabled: true, checked: false }, description: /Full/ }] },
    },
    {
      name: 'locked, no place can be taken, and what the page has to say stays in view',
      only: TERM,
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
