// Faq: a page's questions. Terminal: a named "Questions" region, closed to one row; opened, its questions fold open one by one.
// Web: a "?" in the page's head opens them in a panel at the side, the first one open.
import { createElement as h, Fragment } from 'react';
import { scenarios } from '../scenario-types';
import { atRoute, loose } from './scenarioRoute';
import { Faq } from './Faq';
import { PageHeader } from './PageHeader';

const TERM = { platform: 'term' as const, why: 'the terminal draws the questions as a section of the page; the web opens them in a panel (the web cases below)' };
const WEB = { platform: 'web' as const, why: 'the web opens the questions in a panel; the terminal draws them as a section of the page (the cases above)' };

const faq = { items: [{ id: 'what', q: 'What goes in the vault?', a: 'Tokens and passwords.' }, { id: 'copy', q: 'How do I copy a value?', a: 'Open it, then Copy.' }] };
const WHAT = { role: 'button', name: 'What goes in the vault?' } as const;
const COPY = { role: 'button', name: 'How do I copy a value?' } as const;

export default scenarios('Faq', loose(Faq), {
  ignored: {},
  unsupported: {},
  cases: [
    {
      name: 'a question opens to its answer and closes again; the other stays shut',
      only: TERM,
      props: () => ({ faq }),
      mount: (C, p) => atRoute(() => h(C, p as never)),
      covers: ['faq'],
      steps: [
        // The section starts closed: its own row opens it.
        { press: { role: 'button', name: 'Questions' } },
        { press: WHAT },
        {
          expect: { nodes: [
            { target: WHAT, states: { expanded: true } },
            { target: { text: 'Tokens and passwords.' } },
            { target: COPY, states: { expanded: false } },
          ] },
        },
        { press: WHAT },
      ],
      expect: { nodes: [{ target: WHAT, states: { expanded: false } }] },
    },
    {
      name: 'the section is headed "Questions" at the given level',
      only: TERM,
      props: () => ({ faq, titleLevel: 3 }),
      mount: (C, p) => atRoute(() => h(C, p as never)),
      covers: ['titleLevel'],
      steps: [],
      expect: { nodes: [{ target: { role: 'heading', name: 'Questions' }, states: {} }] },
    },
    {
      name: 'the "?" in the page\'s head opens the panel "Questions" with the first answer; another opens and closes beside it',
      only: WEB,
      props: () => ({ faq }),
      mount: (C, p) => atRoute(() => h(Fragment, null, h(PageHeader, { title: 'Vault' }), h(C, p as never))),
      covers: ['faq'],
      steps: [
        { press: { role: 'button', name: 'Questions' } },
        {
          expect: { nodes: [
            { target: { role: 'dialog', name: /^Questions/ } },
            { target: { role: 'heading', name: 'Questions' } },
            { target: WHAT, states: { expanded: true } },
            { target: { text: 'Tokens and passwords.' } },
            { target: COPY, states: { expanded: false } },
          ] },
        },
        { press: COPY },
        { expect: { nodes: [{ target: COPY, states: { expanded: true } }, { target: { text: 'Open it, then Copy.' } }, { target: WHAT, states: { expanded: true } }] } },
        { press: COPY },
      ],
      // A closed answer stays in the page (inert): the fold is checked by state.
      expect: { nodes: [{ target: COPY, states: { expanded: false } }] },
    },
  ],
});
