// A card is one radio in a named group on both surfaces.
import { scenarios } from '../scenario-types';
import { ChoiceCards } from './ChoiceCards';

const choice = scenarios('ChoiceCards', ChoiceCards, {
  ignored: {},
  unsupported: {},
  cases: [
    {
      name: 'choosing a card reports its value and updates the selected radio',
      props: (s) => ({
        label: 'Size',
        options: [{ value: 'a', name: 'Small' }, { value: 'b', name: 'Large', detail: 'Four cores' }],
        value: 'a',
        onChange: s.fn('onChange'),
      }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ press: { role: 'radio', name: 'Large' } }],
      expect: {
        calls: { onChange: [['b']] },
        nodes: [
          { target: { role: 'radio', name: 'Small' }, states: { checked: false } },
          { target: { role: 'radio', name: 'Large' }, states: { checked: true } },
          { target: { text: 'Four cores' } },
        ],
      },
    },
  ],
});

export default [choice];
