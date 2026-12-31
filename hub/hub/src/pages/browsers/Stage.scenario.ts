// Behaviour contract of one opened browser. The web shows its picture and needs the page's data (page.test.ts, agent/Control.test.tsx);
// the terminal's own cases on the page are in list.term.test.tsx.
import { createElement as h } from 'react';
import { atRoute, loose } from '@kit/layouts/scenarioRoute';
import { scenarios } from '@kit/scenario-types';
import { About, Inside, Say, Stage } from './Stage';
import strings from './strings.en.json';

const TERM = { platform: 'term' as const, why: 'the web draws the picture of a browser and is proved on the page (page.test.ts)' };
const ON_THE_WEB = 'files, sign-ins, history and the console stand with the picture on the web: the terminal leads there';
const mount = ((C: unknown, p: Record<string, unknown>) => atRoute(() => h(C as never, p), '/browsers')) as never;
const AT = { id: 'atlas.a1:1', index: 1, computer: { id: 'a1', project_id: 'p1', name: 'atlas', server_name: 'one', status: 'running' }, host: { name: 'atlas' }, available: true };

export default [
  scenarios('Stage', loose(Stage), {
    ignored: {},
    unsupported: {},
    cases: [
      {
        name: 'a browser that is not there says so, and nothing can be pressed',
        only: TERM,
        props: (s) => ({ at: undefined, missing: true, openWindow: s.fn('openWindow'), start: s.fn('start') }),
        mount,
        steps: [],
        expect: { calls: { openWindow: 0, start: 0 }, nodes: [{ target: { text: strings.missingTitle } }, { target: { role: 'button' }, absent: true }] },
      },
    ],
  }),
  scenarios('Say', loose(Say), {
    ignored: { picture: 'a small picture beside the words: a terminal draws none' },
    unsupported: {},
    cases: [
      {
        name: 'says what is the matter and why',
        props: { title: strings.stopped, why: strings.stoppedHelp },
        steps: [],
        expect: { nodes: [{ target: { text: strings.stoppedHelp } }] },
      },
    ],
  }),
  scenarios('About', loose(About), {
    ignored: {},
    unsupported: {},
    cases: [
      {
        name: 'one way to the settings of its computer',
        only: TERM,
        props: { at: AT },
        mount,
        steps: [],
        expect: { neverShown: [strings.console] },
      },
    ],
  }),
  scenarios('Inside', loose(Inside), {
    ignored: { at: ON_THE_WEB, openWindow: ON_THE_WEB },
    unsupported: {},
    cases: [
      {
        name: 'the terminal draws none of it',
        only: TERM,
        props: (s) => ({ at: AT, openWindow: s.fn('openWindow') }),
        steps: [],
        expect: { calls: { openWindow: 0 }, nodes: [{ target: { role: 'button' }, absent: true }] },
      },
    ],
  }),
];
