// Behaviour contract of a web page inside a card: the web shows the page in a frame, the terminal says that it opens in a browser.
import { scenarios } from '../scenario-types';
import { WebFrame } from './WebFrame';

export default scenarios('WebFrame', WebFrame, {
  ignored: { fill: 'look only: the height of the frame; the terminal draws one line in its place' },
  unsupported: {},
  cases: [
    {
      name: 'the line is named after the page',
      props: { url: 'https://example.com/', name: 'Shop floor' },
      steps: [],
      expect: { nodes: [{ target: { role: 'region', name: /Shop floor/ } }] },
      only: { platform: 'term', why: 'the web draws the page itself in a frame, which its test DOM does not load' },
    },
  ],
});
