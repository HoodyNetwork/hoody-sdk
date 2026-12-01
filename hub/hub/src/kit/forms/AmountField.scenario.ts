// Behaviour contract of AmountField, run on the web and in the terminal (src/term/scenario). The input is a plain
// textbox named by the label; the quick picks are toggle buttons in a group named by picksLabel. The typed text is the
// value (the sign and the code never enter it); a pick's press reports its value; the pick whose amount equals the typed
// one is pressed.
import { scenarios } from '../scenario-types';
import { AmountField } from './AmountField';

const AMOUNT = { role: 'textbox', name: 'Amount' } as const;
const TEN = { role: 'button', name: '$10' } as const;
const TWENTY = { role: 'button', name: '$20' } as const;
const PICKS = [
  { value: '10', label: '$10' },
  { value: '20', label: '$20' },
];

export default scenarios('AmountField', AmountField, {
  ignored: {},
  unsupported: {},
  cases: [
    {
      name: 'typing reports the typed text; the sign and the code stay out of it',
      props: (s) => ({ label: 'Amount', value: '', sign: '$', code: 'USD', onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ type: [AMOUNT, '7.5'] }],
      expect: { calls: { onChange: [['7'], ['7.'], ['7.5']] }, nodes: [{ target: AMOUNT, value: '7.5' }] },
    },
    {
      name: 'the sign is drawn before the amount and the code after it',
      props: { label: 'Amount', value: '12', sign: '€', code: 'EUR' },
      steps: [],
      expect: { nodes: [{ target: AMOUNT, value: '12' }, { target: { text: '€' } }, { target: { text: 'EUR' } }] },
    },
    {
      name: 'a pick fills the field and shows pressed; the others do not',
      props: (s) => ({ label: 'Amount', value: '', picks: PICKS, picksLabel: 'Quick amounts', onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ press: TWENTY }],
      expect: {
        calls: { onChange: [['20']] },
        nodes: [{ target: AMOUNT, value: '20' }, { target: TWENTY, states: { pressed: true } }, { target: TEN, states: { pressed: false } }],
      },
    },
    {
      name: '"10.00" is the amount of the "10" pick',
      props: { label: 'Amount', value: '10.00', picks: PICKS },
      steps: [],
      expect: { nodes: [{ target: TEN, states: { pressed: true } }, { target: TWENTY, states: { pressed: false } }] },
    },
    {
      name: 'an empty field presses no pick, not even one worth 0',
      props: { label: 'Amount', value: '', picks: [{ value: '0', label: '$0' }, ...PICKS] },
      steps: [],
      expect: { nodes: [{ target: { role: 'button', name: '$0' }, states: { pressed: false } }, { target: TEN, states: { pressed: false } }] },
    },
    {
      name: 'onPick takes a press instead of onChange',
      props: (s) => ({ label: 'Amount', value: '', picks: PICKS, onChange: s.fn('onChange'), onPick: s.fn('onPick') }),
      steps: [{ press: TEN }],
      expect: { calls: { onPick: [['10']], onChange: 0 } },
    },
    {
      name: 'the picks are a group named by picksLabel',
      props: { label: 'Amount', value: '', picks: PICKS, picksLabel: 'Quick amounts' },
      steps: [],
      expect: { nodes: [{ target: { role: 'group', name: 'Quick amounts' } }] },
    },
    {
      name: 'disabled: typing and a pick change nothing',
      props: (s) => ({ label: 'Amount', value: '5', picks: PICKS, isDisabled: true, onChange: s.fn('onChange'), onPick: s.fn('onPick') }),
      steps: [{ type: [AMOUNT, '1'], force: true }, { press: TEN, force: true }],
      expect: {
        calls: { onChange: 0, onPick: 0 },
        nodes: [{ target: AMOUNT, value: '5', states: { disabled: true } }, { target: TEN, states: { disabled: true } }],
      },
    },
    {
      name: 'the description describes the field',
      props: { label: 'Amount', value: '', description: 'From $5.00 to $2,000.00.' },
      steps: [],
      expect: { nodes: [{ target: AMOUNT, states: { invalid: false }, description: 'From $5.00 to $2,000.00.' }] },
    },
    {
      name: 'an error takes the description\'s place and makes the field invalid',
      props: { label: 'Amount', value: '3', description: 'From $5.00 to $2,000.00.', errorMessage: 'Enter at least $5.00.' },
      steps: [],
      expect: {
        nodes: [{ target: AMOUNT, states: { invalid: true }, description: 'Enter at least $5.00.' }],
        neverShown: ['From $5.00 to $2,000.00.'],
      },
    },
    {
      name: 'autoFocus takes the focus',
      props: { label: 'Amount', value: '', autoFocus: true },
      steps: [],
      expect: { focused: AMOUNT },
    },
  ],
});
