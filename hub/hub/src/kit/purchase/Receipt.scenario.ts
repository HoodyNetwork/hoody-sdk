// Behaviour contract of Receipt (web and terminal). PRESENTATIONAL: names and amounts as the caller gives them; the one thing
// to press is what the caller puts in it (a switch, a choice). The words and the amounts are pinned.
import { createElement as h } from 'react';
import { scenarios } from '../scenario-types';
import { Button } from '../controls/Button';
import { Receipt } from './Receipt';

const text = (t: string) => ({ target: { text: t } });

export default [
  scenarios('Receipt', Receipt, {
    ignored: { label: 'names the web <dl>, which no reader exposes as a role; the terminal draws the same name-amount lines' },
    unsupported: {},
    cases: [
      {
        name: 'what the sum is made of, what is paid today, what is missing, and what comes later',
        props: {
          label: 'Today',
          parts: [{ id: 'price', name: 'Price', value: '$300.00' }, { id: 'saving', name: 'You save', value: '−$30.00', tone: 'ok' }],
          total: { name: 'Today', amount: '$270.00' },
          wallet: [
            { id: 'wallet', name: 'In your wallet', value: '$265.20' },
            { id: 'missing', name: 'Missing', value: '$4.80', tone: 'short', note: 'The smallest payment is $5.00.' },
          ],
          terms: [{ id: 'until', name: 'Paid until', value: 'Dec 29, 2027' }],
          notes: [{ id: 'free', text: 'Your free server stays as it is.' }],
        },
        steps: [],
        expect: { nodes: ['$300.00', '−$30.00', '$270.00', '$265.20', '$4.80', 'The smallest payment is $5.00.', 'Dec 29, 2027', 'Your free server stays as it is.'].map(text) },
      },
      {
        name: 'what the caller puts in it presses itself',
        props: (s) => ({
          label: 'Today',
          parts: [],
          total: { name: 'Today', amount: '$10.00' },
          wallet: [],
          terms: [],
          choice: h(Button, { onPress: s.fn('choose') }, 'Renew by itself'),
          notes: [],
        }),
        steps: [{ press: { role: 'button', name: 'Renew by itself' } }],
        expect: { calls: { choose: 1 } },
      },
    ],
  }),
];
