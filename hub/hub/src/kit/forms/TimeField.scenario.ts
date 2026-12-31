// Behaviour contract of TimeField, run on the web and in the terminal (src/term/scenario).
// Terminal: a plain textbox. Web: a button that says the time; its window has the hours, the minutes and a box to type in.
import { createElement as h } from 'react';
import { scenarios } from '../scenario-types';
import { TimeField } from './TimeField';

const TERM = { platform: 'term' as const, why: 'the terminal types into the field; the web field is a button that opens a clock (the web cases below)' };
const WEB = { platform: 'web' as const, why: 'the web field is a button that opens a clock; the terminal types into the field (the cases above)' };

/** Somewhere else to put the focus (leaving a field commits it). */
const withNext = (C: unknown, p: Record<string, unknown>, _s: unknown, html: (t: string, p: Record<string, unknown> | null, ...c: unknown[]) => unknown) =>
  html('div', null, h(C as never, p), html('button', { type: 'button' }, 'Next')) as never;
const NEXT = { role: 'button', name: 'Next' } as const;

const AT = { role: 'textbox', name: 'At' } as const;

/** The web field, named by what it shows and its label, and its window. */
const FIELD = { role: 'button', name: / At$/ } as const;
const WINDOW = { role: 'dialog', name: 'At' } as const;
const BOX = { role: 'textbox', name: 'Time' } as const;
const CLEAR = { role: 'button', name: 'Clear' } as const;

const tm = scenarios('TimeField', TimeField, {
  ignored: {},
  unsupported: {},
  cases: [
    {
      name: '930 becomes 09:30 on leaving',
      only: TERM,
      props: (s) => ({ label: 'At', value: '', onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      mount: withNext as never,
      steps: [{ type: [AT, '930'] }, { focus: NEXT }],
      expect: { calls: { onChange: [['9'], ['93'], ['930'], ['09:30']] }, nodes: [{ target: AT, value: '09:30' }] },
    },
    {
      name: '↑ steps by the step',
      only: TERM,
      props: (s) => ({ label: 'At', value: '09:30', step: 15, onChange: s.fn('onChange') }),
      steps: [{ focus: AT }, { key: 'up' }],
      expect: { calls: { onChange: [['09:45']] } },
    },
    {
      name: 'a non-time is invalid and says how to write one',
      only: TERM,
      props: { label: 'At', value: '99', onChange: () => {} },
      steps: [],
      expect: { nodes: [{ target: AT, states: { invalid: true }, description: 'Use a 24-hour time such as 09:30.' }] },
    },
    {
      name: 'the page error replaces the built-in one; required is a state',
      only: TERM,
      props: { label: 'At', value: '09:30', onChange: () => {}, errorMessage: 'Pick a time after now.', isRequired: true },
      steps: [],
      expect: { nodes: [{ target: AT, states: { invalid: true, required: true }, description: 'Pick a time after now.' }] },
    },
    {
      name: 'disabled: typing changes nothing',
      only: TERM,
      props: (s) => ({ label: 'At', value: '09:30', isDisabled: true, onChange: s.fn('onChange') }),
      steps: [{ type: [AT, '1'], force: true }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: AT, states: { disabled: true } }] },
    },
    {
      name: '930 typed in the window becomes 09:30 with Enter; the page hears only the whole time',
      only: WEB,
      props: (s) => ({ label: 'At', value: '', onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ press: { role: 'button', name: 'Pick a time At' } }, { type: [BOX, '930'] }, { expect: { calls: { onChange: 0 } } }, { key: 'enter' }],
      expect: { calls: { onChange: [['09:30']] }, nodes: [{ target: WINDOW, absent: true }, { target: FIELD, name: '09:30 At', states: { expanded: false } }] },
    },
    {
      name: '↑ in the box steps by the step, and counts at once',
      only: WEB,
      props: (s) => ({ label: 'At', value: '09:30', step: 15, onChange: s.fn('onChange') }),
      control: { value: 'value', onChange: 'onChange' },
      steps: [{ press: FIELD }, { click: BOX }, { key: 'up' }],
      expect: { calls: { onChange: [['09:45']] }, nodes: [{ target: BOX, value: '09:45' }] },
    },
    {
      name: 'a non-time is not taken: Enter says how to write one',
      only: WEB,
      props: (s) => ({ label: 'At', value: '09:30', onChange: s.fn('onChange') }),
      steps: [{ press: FIELD }, { setValue: [BOX, '99'] }, { expect: { nodes: [{ target: BOX, states: { invalid: false } }] } }, { key: 'enter' }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: BOX, value: '99', states: { invalid: true }, description: 'Use a 24-hour time such as 09:30.' }] },
    },
    {
      name: 'the page error describes the closed field; required: no Clear in the window',
      only: WEB,
      props: { label: 'At', value: '09:30', onChange: () => {}, errorMessage: 'Pick a time after now.', isRequired: true },
      steps: [{ expect: { nodes: [{ target: FIELD, description: 'Pick a time after now.' }, { target: { role: 'alert' } }] } }, { press: FIELD }],
      expect: { nodes: [{ target: BOX }, { target: CLEAR, absent: true }] },
    },
    {
      name: 'disabled: a press opens nothing',
      only: WEB,
      props: (s) => ({ label: 'At', value: '09:30', isDisabled: true, onChange: s.fn('onChange') }),
      steps: [{ click: FIELD, force: true }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: FIELD, states: { disabled: true } }, { target: WINDOW, absent: true }] },
    },
  ],
});

export default [tm];
