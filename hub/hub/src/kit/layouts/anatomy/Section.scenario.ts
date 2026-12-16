// Behaviour contract of AnatomySection (web and terminal): a titled section is a heading over its description and its
// body. Look-only props are `ignored` with their reason.
import { createElement as h } from 'react';
import { scenarios } from '../../scenario-types';
import { atRoute, loose } from '../scenarioRoute';
import { AnatomySection, SubSection } from './Section';

const section = scenarios('AnatomySection', loose(AnatomySection), {
  ignored: {
    id: 'read: the section anchor (deep links, focusSection); an anchor id is neither drawn nor spoken, so no case can observe it',
    headingStyle: 'look only: the web feature or group heading type and head band; the terminal draws the same title and description',
    headless: 'look only: the web hides the title the page already names (it stays the heading for assistive technology); the terminal draws the same title',
    notePlacement: 'look only: the web reads the note in the head band; the terminal draws the same note after the body (80x24)',
  },
  unsupported: {},
  cases: [
    {
      name: 'a ready section shows its title as a heading, its description and its body',
      props: { id: 'credit', title: 'Referral credit', description: 'What you have earned.', state: { kind: 'ready' }, headingStyle: 'feature' },
      mount: (C, p) => atRoute(() => h(C, p as never, 'Available 12.40')),
      covers: ['title', 'description', 'children'],
      steps: [],
      expect: { nodes: [{ target: { role: 'heading', name: 'Referral credit' } }, { target: { text: /What you have earned/ } }, { target: { text: /Available 12\.40/ } }] },
    },
    {
      name: 'while its read is loading the section keeps its heading and does not show the body',
      props: { id: 'credit', title: 'Referral credit', state: { kind: 'loading' } },
      mount: (C, p) => atRoute(() => h(C, p as never, 'Available 12.40')),
      covers: ['state'],
      steps: [],
      expect: { nodes: [{ target: { role: 'heading', name: 'Referral credit' } }, { target: { text: /Available 12\.40/ }, absent: true }] },
    },
  ],
});

const sub = scenarios('SubSection', loose(SubSection), {
  ignored: {
    id: 'read: the group anchor (deep links); an anchor id is neither drawn nor spoken, so no case can observe it',
    headingStyle: 'look only: the web eyebrow title (mono capitals); the terminal draws the same title',
    descriptionStyle: 'look only: the web outlined tag around the description; the terminal draws the same words',
  },
  unsupported: {},
  cases: [
    {
      name: 'a ready group shows its title as a heading, its description and its body',
      props: { title: 'Your own codes', description: '0 of 3 active', state: { kind: 'ready' }, headingStyle: 'eyebrow', descriptionStyle: 'tag' },
      mount: (C, p) => atRoute(() => h(C, p as never, 'New code')),
      covers: ['title', 'description', 'children', 'state'],
      steps: [],
      expect: { nodes: [{ target: { role: 'heading', name: 'Your own codes' } }, { target: { text: /0 of 3 active/ } }, { target: { text: /New code/ } }] },
    },
  ],
});

export default [section, sub];
