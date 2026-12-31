// Behaviour contract of the colour field (src/term/scenario): presets are radios named by colour, the
// hex field sends '#RRGGBB' for any hex spelling, text that is no colour is hinted.
// The hex field stands on the page in the terminal. On the web it is in the window behind "Any color", and what is typed
// there counts once it is a whole colour or Enter is pressed: those cases are written once for each.
import { scenarios } from '../scenario-types';
import { ColorPicker } from './ColorPicker';

const inWindow = { platform: 'web', why: 'the hex field is in the window behind "Any color"' } as const;
const onPage = { platform: 'term', why: 'the hex field stands on the page and reports each key' } as const;
const more = { role: 'button', name: 'Any color', exact: false } as const;
const hex = { role: 'textbox', name: 'Hex code' } as const;

const cp = scenarios('ColorPicker', ColorPicker, {
  ignored: { className: 'look only: CSS classes mean nothing in a terminal' },
  unsupported: {},
  cases: [
    {
      name: 'picking a preset sends its hex',
      props: (s) => ({ label: 'Colour', value: '', onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ press: { role: 'radio', name: 'Turquoise' } }],
      expect: { calls: { onChange: [['#4ECDC4']] }, nodes: [{ target: { role: 'radio', name: 'Turquoise' }, states: { checked: true } }] },
    },
    {
      name: 'a value that is a preset marks it; the picked one again is no change',
      props: (s) => ({ label: 'Colour', value: '#ff6b6b', onChange: s.fn('onChange') }),
      steps: [{ press: { role: 'radio', name: 'Coral' } }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: { role: 'radio', name: 'Coral' }, states: { checked: true } }, { target: { role: 'radio', name: 'Sage' }, states: { checked: false } }] },
    },
    {
      name: 'the hex field: a short hex goes out as #RRGGBB',
      only: onPage,
      props: (s) => ({ label: 'Colour', value: '', onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ type: [hex, '4cc'] }],
      expect: { calls: { onChange: [['4'], ['4c'], ['#44CCCC']] } },
    },
    {
      name: 'in the window: a short hex goes out as #RRGGBB with Enter, once',
      only: inWindow,
      props: (s) => ({ label: 'Colour', value: '', onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [
        { expect: { nodes: [{ target: hex, absent: true }] } },
        { press: more },
        { type: [hex, '4cc'] },
        { expect: { calls: { onChange: 0 } } },
        { key: 'enter' },
      ],
      expect: { calls: { onChange: [['#44CCCC']] }, nodes: [{ target: hex, absent: true }] },
    },
    {
      name: 'text that is no colour is hinted once the field is left',
      only: onPage,
      props: (s) => ({ label: 'Colour', value: '', onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ type: [hex, 'teal'] }, { key: 'tab' }],
      expect: { nodes: [{ target: hex, states: { invalid: true }, description: 'Use a hex code such as' }] },
    },
    {
      name: 'in the window: text that is no colour is hinted with Enter and never goes out',
      only: inWindow,
      props: (s) => ({ label: 'Colour', value: '', onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ press: more }, { type: [hex, 'teal'] }, { key: 'enter' }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: hex, states: { invalid: true } }, { target: { text: /Use a hex code such as/ } }] },
    },
    {
      name: 'accepts: text the caller takes is not hinted',
      only: onPage,
      props: (s) => ({ label: 'Colour', value: '', onChange: s.fn('onChange'), accepts: (x: string) => x === 'teal' }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ type: [hex, 'teal'] }, { key: 'tab' }],
      expect: { calls: { onChange: [['t'], ['te'], ['tea'], ['teal']] }, nodes: [{ target: hex, states: { invalid: false } }] },
    },
    {
      name: 'in the window: text the caller takes goes out as typed and is not hinted',
      only: inWindow,
      props: (s) => ({ label: 'Colour', value: '', onChange: s.fn('onChange'), accepts: (x: string) => x === 'teal' }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ press: more }, { type: [hex, 'teal'] }, { key: 'enter' }],
      expect: { calls: { onChange: [['teal']] }, nodes: [{ target: { text: /Use a hex code such as/ }, absent: true }] },
    },
    {
      name: 'a page error makes the hex field invalid and describes it',
      only: onPage,
      props: { label: 'Colour', value: '#FF6B6B', onChange: () => undefined, errorMessage: 'Pick another colour.' },
      steps: [],
      expect: { nodes: [{ target: hex, states: { invalid: true }, description: 'Pick another colour.' }] },
    },
    {
      name: 'a page error describes the button of the window',
      only: inWindow,
      props: { label: 'Colour', value: '#FF6B6B', onChange: () => undefined, errorMessage: 'Pick another colour.' },
      steps: [],
      expect: { nodes: [{ target: more, description: 'Pick another colour.' }] },
    },
    {
      name: 'disabled: presets and the hex field are inert',
      only: onPage,
      props: (s) => ({ label: 'Colour', value: '', onChange: s.fn('onChange'), isDisabled: true }),
      steps: [{ click: { role: 'radio', name: 'Coral' }, force: true }, { type: [hex, 'a'], force: true }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: { role: 'radio', name: 'Coral' }, states: { disabled: true } }, { target: hex, states: { disabled: true } }] },
    },
    {
      name: 'disabled: presets are inert and the window stays shut',
      only: inWindow,
      props: (s) => ({ label: 'Colour', value: '', onChange: s.fn('onChange'), isDisabled: true }),
      steps: [{ click: { role: 'radio', name: 'Coral' }, force: true }, { click: more, force: true }],
      expect: {
        calls: { onChange: 0 },
        nodes: [{ target: { role: 'radio', name: 'Coral' }, states: { disabled: true } }, { target: more, states: { disabled: true } }, { target: hex, absent: true }],
      },
    },
  ],
});

export default [cp];
