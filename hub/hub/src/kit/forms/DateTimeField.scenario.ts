// Behaviour contract of DateTimeField, run on the web and in the terminal (src/term/scenario).
// Terminal: a named group of two typed parts (date YYYY-MM-DD, time HH:MM); the value is epoch ms from the local calendar, or
// null while a part is empty or wrong. ↑/↓ step a day or `step` minutes; a part says it is wrong only once left; a
// value from outside replaces the parts; a page's errorMessage marks both parts invalid.
// The terminal's parts are found by position (date first): its TextField does not name a field by aria-label yet.
// Web: one button that says the day and the time; its window has the calendar and the time, and the page hears a moment only
// when both are right and set.
import { scenarios } from '../scenario-types';
import { DateTimeField } from './DateTimeField';

const TERM = { platform: 'term' as const, why: 'the terminal types into two parts; the web field is a button that opens a calendar with a time (the web cases below)' };
const WEB = { platform: 'web' as const, why: 'the web field is a button that opens a calendar with a time; the terminal types into two parts (the cases above)' };

const DATE = { role: 'textbox', nth: 0 } as const;
const TIME = { role: 'textbox', nth: 1 } as const;
const GROUP = { role: 'group', name: 'Around' } as const;
const at = (y: number, mo: number, d: number, h: number, mi: number): number => new Date(y, mo - 1, d, h, mi).getTime();

/** The web field, named by what it shows and its label, and its window. */
const FIELD = { role: 'button', name: / Around$/ } as const;
const WINDOW = { role: 'dialog', name: 'Around' } as const;
const CLOCK = { role: 'textbox', name: 'Time' } as const;
const SET = { role: 'button', name: 'Set time' } as const;
const CLEAR = { role: 'button', name: 'Clear' } as const;

export default scenarios('DateTimeField', DateTimeField, {
  ignored: {
    minValue: 'bounds the calendar only (the typed parts are never refused for it); the terminal has no calendar',
    maxValue: 'bounds the calendar only (the typed parts are never refused for it); the terminal has no calendar',
    className: 'no CSS classes in a terminal',
  },
  unsupported: {},
  cases: [
    {
      name: 'a value shows as its two parts',
      only: TERM,
      props: { label: 'Around', value: at(2026, 10, 23, 9, 30), onChange: () => {} },
      steps: [],
      expect: { nodes: [{ target: DATE, value: '2026-10-23' }, { target: TIME, value: '09:30' }] },
    },
    {
      name: 'typing both parts reports the moment; leaving the time completes it',
      only: TERM,
      props: (s) => ({ label: 'Around', value: null, onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ type: [DATE, '2026-10-23'] }, { type: [TIME, '930'] }, { focus: DATE }],
      expect: { nodes: [{ target: DATE, value: '2026-10-23' }, { target: TIME, value: '09:30', states: { invalid: false } }] },
    },
    {
      name: '↑ on the date steps a day',
      only: TERM,
      props: (s) => ({ label: 'Around', value: at(2026, 10, 23, 9, 30), onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ focus: DATE }, { key: 'up' }],
      expect: { calls: { onChange: [[at(2026, 10, 24, 9, 30)]] }, nodes: [{ target: DATE, value: '2026-10-24' }] },
    },
    {
      name: '↓ on the time steps `step` minutes',
      only: TERM,
      props: (s) => ({ label: 'Around', value: at(2026, 10, 23, 9, 30), step: 5, onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ focus: TIME }, { key: 'down' }],
      expect: { calls: { onChange: [[at(2026, 10, 23, 9, 25)]] }, nodes: [{ target: TIME, value: '09:25' }] },
    },
    {
      name: 'a wrong time is not an error while typed, is one once left, and the value is null',
      only: TERM,
      props: (s) => ({ label: 'Around', value: at(2026, 10, 23, 9, 30), onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [
        { clear: TIME },
        { type: [TIME, '99'] },
        { expect: { nodes: [{ target: TIME, states: { invalid: false } }] } },
        { focus: DATE },
      ],
      expect: { nodes: [{ target: TIME, value: '99', states: { invalid: true }, description: 'Use a 24-hour time such as 09:30.' }] },
    },
    {
      name: 'a value from outside replaces the parts',
      only: TERM,
      props: { label: 'Around', value: at(2026, 10, 23, 9, 30), onChange: () => {} },
      steps: [{ rerender: { value: at(2026, 1, 2, 18, 5) } }],
      expect: { nodes: [{ target: DATE, value: '2026-01-02' }, { target: TIME, value: '18:05' }] },
    },
    {
      name: "a page's error marks both parts and shows",
      only: TERM,
      props: { label: 'Around', value: at(2026, 10, 23, 9, 30), onChange: () => {}, errorMessage: 'That is in the future.' },
      steps: [],
      expect: { nodes: [{ target: DATE, states: { invalid: true } }, { target: TIME, states: { invalid: true } }, { target: { text: /That is in the future\./ } }] },
    },
    {
      name: 'the group is named by the label and described by the description',
      only: TERM,
      props: { label: 'Around', value: null, onChange: () => {}, description: 'In your time zone.' },
      steps: [],
      expect: { nodes: [{ target: GROUP, description: 'In your time zone.' }] },
    },
    {
      name: 'disabled: both parts are inert',
      only: TERM,
      props: (s) => ({ label: 'Around', value: at(2026, 10, 23, 9, 30), onChange: s.fn('onChange'), isDisabled: true }),
      steps: [{ type: [DATE, '9'], force: true }, { type: [TIME, '9'], force: true }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: DATE, value: '2026-10-23', states: { disabled: true } }, { target: TIME, states: { disabled: true } }] },
    },
    {
      name: 'required: both parts read as required',
      only: TERM,
      props: { label: 'Around', value: null, onChange: () => {}, isRequired: true },
      steps: [],
      expect: { nodes: [{ target: DATE, states: { required: true } }, { target: TIME, states: { required: true } }] },
    },
    {
      name: 'the field says the day and the time; a value from outside replaces them',
      only: WEB,
      props: { label: 'Around', value: at(2026, 10, 23, 9, 30), onChange: () => {} },
      steps: [
        { expect: { nodes: [{ target: FIELD, name: 'Fri, Oct 23, 2026 09:30 Around', states: { expanded: false } }] } },
        { rerender: { value: at(2026, 1, 2, 18, 5) } },
      ],
      expect: { nodes: [{ target: FIELD, name: 'Fri, Jan 2, 2026 18:05 Around' }] },
    },
    {
      name: 'a compact time typed in the window reports the moment once, with Enter',
      only: WEB,
      props: (s) => ({ label: 'Around', value: at(2026, 10, 23, 9, 30), onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ press: FIELD }, { setValue: [CLOCK, '1430'] }, { expect: { calls: { onChange: 0 } } }, { key: 'enter' }],
      expect: { calls: { onChange: [[at(2026, 10, 23, 14, 30)]] }, nodes: [{ target: WINDOW, absent: true }, { target: FIELD, name: 'Fri, Oct 23, 2026 14:30 Around' }] },
    },
    {
      name: '↓ on the time steps `step` minutes, and Set time takes it',
      only: WEB,
      props: (s) => ({ label: 'Around', value: at(2026, 10, 23, 9, 30), step: 5, onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ press: FIELD }, { click: CLOCK }, { key: 'down' }, { expect: { calls: { onChange: 0 }, nodes: [{ target: CLOCK, value: '09:25' }] } }, { press: SET }],
      expect: { calls: { onChange: [[at(2026, 10, 23, 9, 25)]] } },
    },
    {
      name: 'a wrong time cannot be set, and says how to write one once it is left',
      only: WEB,
      props: (s) => ({ label: 'Around', value: at(2026, 10, 23, 9, 30), onChange: s.fn('onChange') }),
      steps: [{ press: FIELD }, { setValue: [CLOCK, '99'] }, { expect: { nodes: [{ target: { text: 'Use a 24-hour time' }, absent: true }] } }, { key: 'tab' }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: CLOCK, value: '99', states: { invalid: true }, description: /Use a 24-hour time such as 09:30\./ }, { target: SET, states: { disabled: true } }] },
    },
    {
      name: 'without a day nothing can be set',
      only: WEB,
      props: (s) => ({ label: 'Around', value: null, onChange: s.fn('onChange') }),
      steps: [{ press: { role: 'button', name: 'Pick a day and a time Around' } }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: SET, states: { disabled: true } }] },
    },
    {
      name: "the description and a page's error both describe the closed field",
      only: WEB,
      props: { label: 'Around', value: at(2026, 10, 23, 9, 30), onChange: () => {}, description: 'In your time zone.', errorMessage: 'That is in the future.' },
      steps: [],
      expect: { nodes: [{ target: FIELD, description: 'In your time zone. That is in the future.' }, { target: { role: 'alert' } }] },
    },
    {
      name: 'disabled: a press opens nothing',
      only: WEB,
      props: (s) => ({ label: 'Around', value: at(2026, 10, 23, 9, 30), onChange: s.fn('onChange'), isDisabled: true }),
      steps: [{ click: FIELD, force: true }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: FIELD, states: { disabled: true } }, { target: WINDOW, absent: true }] },
    },
    {
      name: 'Clear takes the moment away',
      only: WEB,
      props: (s) => ({ label: 'Around', value: at(2026, 10, 23, 9, 30), onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ press: FIELD }, { press: CLEAR }],
      expect: { calls: { onChange: [[null]] }, nodes: [{ target: FIELD, name: 'Pick a day and a time Around' }] },
    },
    {
      name: 'required: the moment can be changed, not taken away',
      only: WEB,
      props: { label: 'Around', value: at(2026, 10, 23, 9, 30), onChange: () => {}, isRequired: true },
      steps: [{ press: FIELD }],
      expect: { nodes: [{ target: SET }, { target: CLEAR, absent: true }] },
    },
  ],
});
