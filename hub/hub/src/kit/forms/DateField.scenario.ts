// Behaviour contract of DateField, run on the web and in the terminal (src/term/scenario).
// Terminal: the value is the typed text. Blur completes a compact or short date, ↑/↓ step a day, text being typed is not an
// error until the field is left. Web: the field is a button that says the day; its window has the calendar and a box to type
// in, and the page only ever gets a whole day. On both a page's errorMessage shows at once.
import { createElement as h, Fragment } from 'react';
import { scenarios, type Html } from '../scenario-types';
import { DateField } from './DateField';

const TERM = { platform: 'term' as const, why: 'the terminal types into the field; the web field is a button that opens a calendar (the web cases below)' };
const WEB = { platform: 'web' as const, why: 'the web field is a button that opens a calendar; the terminal types into the field (the cases above)' };

const START = { role: 'textbox', name: 'Start' } as const;
/** Something to Tab to, so leaving the field is a real blur. */
const withNext = (C: unknown, p: Record<string, unknown>, _s: unknown, html: Html) => h(Fragment, null, h(C as never, p), html('button', null, 'Next'));

/** The web field, named by what it shows and its label, and its window. */
const FIELD = { role: 'button', name: / Start$/ } as const;
const WINDOW = { role: 'dialog', name: 'Start' } as const;
const BOX = { role: 'textbox', name: 'Date' } as const;
const CLEAR = { role: 'button', name: 'Clear' } as const;

export default scenarios('DateField', DateField, {
  ignored: {
    minValue: 'bounds the calendar only (typed text is never refused for it); the terminal has no calendar',
    maxValue: 'bounds the calendar only (typed text is never refused for it); the terminal has no calendar',
    className: 'no CSS classes in a terminal',
  },
  unsupported: {},
  cases: [
    {
      name: 'leaving completes a compact date',
      only: TERM,
      props: (s) => ({ label: 'Start', value: '', onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      mount: withNext,
      steps: [{ type: [START, '20261023'] }, { key: 'tab' }],
      expect: { nodes: [{ target: START, value: '2026-10-23', states: { invalid: false } }] },
    },
    {
      name: '↑ steps a day and reports it',
      only: TERM,
      props: (s) => ({ label: 'Start', value: '2026-10-23', onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ focus: START }, { key: 'up' }],
      expect: { calls: { onChange: [['2026-10-24']] }, nodes: [{ target: START, value: '2026-10-24' }] },
    },
    {
      name: 'unfinished text is not an error while typed, is one once left',
      only: TERM,
      props: (s) => ({ label: 'Start', value: '', onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      mount: withNext,
      steps: [
        { type: [START, '2026-1'] },
        { expect: { nodes: [{ target: START, states: { invalid: false } }] } },
        { key: 'tab' },
      ],
      expect: { nodes: [{ target: START, value: '2026-1', states: { invalid: true }, description: 'Use a date such as 2026-10-23.' }] },
    },
    {
      name: "a page's error shows at once",
      only: TERM,
      props: { label: 'Start', value: '2026-10-23', onChange: () => {}, errorMessage: 'Pick a day after today.' },
      steps: [],
      expect: { nodes: [{ target: START, states: { invalid: true }, description: 'Pick a day after today.' }] },
    },
    {
      name: 'its description describes it',
      only: TERM,
      props: { label: 'Start', value: '', onChange: () => {}, description: 'The first day it runs.' },
      steps: [],
      expect: { nodes: [{ target: START, description: 'The first day it runs.' }] },
    },
    {
      name: 'disabled: typing changes nothing',
      only: TERM,
      props: (s) => ({ label: 'Start', value: '2026-10-23', onChange: s.fn('onChange'), isDisabled: true }),
      steps: [{ type: [START, '9'], force: true }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: START, value: '2026-10-23', states: { disabled: true } }] },
    },
    {
      name: 'required reads as required',
      only: TERM,
      props: { label: 'Start', value: '', onChange: () => {}, isRequired: true },
      steps: [],
      expect: { nodes: [{ target: START, states: { required: true } }] },
    },
    {
      name: 'the field says the day in words; a compact date typed in its window is taken with Enter, once and whole',
      only: WEB,
      props: (s) => ({ label: 'Start', value: '2026-10-22', onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [
        { expect: { nodes: [{ target: FIELD, name: 'Thu, Oct 22, 2026 Start', states: { expanded: false } }] } },
        { press: FIELD },
        { setValue: [BOX, '20261023'] },
        { expect: { calls: { onChange: 0 } } },
        { key: 'enter' },
      ],
      expect: { calls: { onChange: [['2026-10-23']] }, nodes: [{ target: WINDOW, absent: true }, { target: FIELD, name: 'Fri, Oct 23, 2026 Start' }] },
    },
    {
      name: '↓ on the closed field opens the calendar and changes nothing',
      only: WEB,
      props: (s) => ({ label: 'Start', value: '2026-10-23', onChange: s.fn('onChange') }),
      steps: [{ focus: FIELD }, { key: 'down' }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: WINDOW }, { target: BOX, value: '2026-10-23' }] },
    },
    {
      name: 'an unfinished date is not an error while typed; Enter says how to write one, and the page hears nothing',
      only: WEB,
      props: (s) => ({ label: 'Start', value: '', onChange: s.fn('onChange') }),
      steps: [
        { press: FIELD },
        { type: [BOX, '2026-1'] },
        { expect: { nodes: [{ target: BOX, states: { invalid: false } }] } },
        { key: 'enter' },
      ],
      expect: { calls: { onChange: 0 }, nodes: [{ target: BOX, value: '2026-1', states: { invalid: true }, description: 'Use a date such as 2026-10-23.' }] },
    },
    {
      name: "a page's error and the description both describe the closed field",
      only: WEB,
      props: { label: 'Start', value: '2026-10-23', onChange: () => {}, description: 'The first day it runs.', errorMessage: 'Pick a day after today.' },
      steps: [],
      expect: { nodes: [{ target: FIELD, description: 'The first day it runs. Pick a day after today.' }, { target: { role: 'alert' } }] },
    },
    {
      name: 'disabled: a press opens nothing',
      only: WEB,
      props: (s) => ({ label: 'Start', value: '2026-10-23', onChange: s.fn('onChange'), isDisabled: true }),
      steps: [{ click: FIELD, force: true }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: FIELD, states: { disabled: true } }, { target: WINDOW, absent: true }] },
    },
    {
      name: 'Clear takes the day away',
      only: WEB,
      props: (s) => ({ label: 'Start', value: '2026-10-23', onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ press: FIELD }, { press: CLEAR }],
      expect: { calls: { onChange: [['']] }, nodes: [{ target: FIELD, name: 'Pick a day Start' }] },
    },
    {
      name: 'required: the day can be changed, not taken away',
      only: WEB,
      props: { label: 'Start', value: '2026-10-23', onChange: () => {}, isRequired: true },
      steps: [{ press: FIELD }],
      expect: { nodes: [{ target: BOX }, { target: CLEAR, absent: true }] },
    },
  ],
});
