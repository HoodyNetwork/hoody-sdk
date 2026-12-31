import { createElement as h } from 'react';
import { scenarios } from '../scenario-types';
import { Button } from './Button';
import { OutLink } from './OutLink';

const url = 'https://example.org/authorize?state=abc#next';
const id = '0123456789abcdef01234567';
const hidden = `https://example.org/access/${id}`;
const copy = { role: 'button', name: 'Copy link' };

export default scenarios('OutLink', OutLink, {
  ignored: {},
  unsupported: {},
  cases: [
    {
      name: 'Open, Copy and the next action take focus in order and act independently',
      props: (s) => ({ url, children: 'Open page', more: h(Button, { onPress: s.fn('cancel') }, 'Cancel') }),
      steps: [
        { press: { role: 'link', name: 'Open page' } },
        { key: 'tab' },
        { expect: { focused: copy, opened: [url], copied: 0 } },
        { key: 'enter' },
        { key: 'tab' },
        { expect: { focused: { role: 'button', name: 'Cancel' } } },
        { key: 'enter' },
      ],
      expect: { nodes: [{ target: { text: 'example.org' } }], copied: [url], opened: [url], calls: { cancel: 1 } },
    },
    {
      name: 'an id hides the entire destination while Open and Copy keep it whole',
      props: { url: hidden, children: 'Open page', gives: 'Access to the page', size: 'sm', variant: 'secondary' },
      steps: [
        { focus: copy },
        { key: 'shift+tab' },
        { key: 'enter' },
        { expect: { opened: [hidden], copied: 0 } },
        { press: copy },
      ],
      expect: { nodes: [{ target: { text: 'Access to the page' } }], neverShown: ['example.org', id], copied: [hidden], opened: [hidden] },
    },
  ],
});
