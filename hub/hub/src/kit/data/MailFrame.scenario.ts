// Behaviour contract of MailFrame (web and terminal). The web draws the email's formatted view in a locked frame with
// "Open in a new tab"; the terminal draws its text part and a hand-off to the web. The frame, its link and its states
// are pinned in MailFrame.test.tsx; the terminal's drawing in MailFrame.term.test.tsx.
import { createElement as h } from 'react';
import { atRoute, loose } from '../layouts/scenarioRoute';
import { scenarios } from '../scenario-types';
import { MailFrame } from './MailFrame';

const TERM = { platform: 'term' as const, why: 'a terminal draws no frame: the text part and a hand-off stand in its place' };
const WEB = { platform: 'web' as const, why: 'the formatted view is a frame, which only the web draws' };
const mint = () => Promise.resolve('https://api.example.test/mail/render/1');

export default scenarios('MailFrame', loose(MailFrame), {
  ignored: {
    mint: 'a terminal makes no link: the formatted view opens on the web through the hand-off',
    title: "the frame's name for assistive tech; a terminal draws no frame",
    onOpenTab: 'never passed: the kit opens the new tab itself',
  },
  unsupported: {},
  cases: [
    {
      name: 'terminal: the text part, then the hand-off to the formatted view',
      only: TERM,
      props: { mint, title: 'Your order', text: 'Hello Ada, your order has shipped.' },
      mount: (C, p) => atRoute(() => h(C, p as never)),
      covers: ['text'],
      steps: [],
      expect: { nodes: [{ target: { text: /Hello Ada, your order has shipped\./ } }, { target: { text: /needs a browser/ } }] },
    },
    {
      name: 'terminal: no text part says so',
      only: TERM,
      props: { mint, title: 'Your order' },
      mount: (C, p) => atRoute(() => h(C, p as never)),
      steps: [],
      expect: { nodes: [{ target: { text: /no plain text version/ } }] },
    },
    {
      name: 'a text-only email: its words, no frame and no hand-off',
      props: { mint, title: 'Your order', text: 'Hello Ada, plain words.', plain: true },
      mount: (C, p) => atRoute(() => h(C, p as never)),
      covers: ['plain'],
      steps: [],
      expect: { nodes: [{ target: { text: /Hello Ada, plain words\./ } }, { target: { role: 'button', name: 'Open in a new tab' }, absent: true }, { target: { text: /needs a browser/ }, absent: true }] },
    },
    {
      name: 'web: the frame and Open in a new tab',
      only: WEB,
      props: { mint, title: 'Your order', text: 'Hello Ada' },
      steps: [],
      expect: { nodes: [{ target: { role: 'button', name: 'Open in a new tab' } }, { target: { text: /Hello Ada/ }, absent: true }] },
    },
  ],
});
