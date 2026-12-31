// Behaviour contract of the Bare metal offer (web and terminal): one way to the machines, and a price only once
// the market is read.
import { makeT } from '../../../kit/strings';
import { scenarios } from '../../../kit/scenario-types';
import strings from '../strings.en.json';
import { BareBand } from './BareBand';

const t = makeT(strings);
const BROWSE = { role: 'button', name: strings['plans.browseMachines'] } as const;
const facts = { fromCents: 2990, cores: null, ramGb: null, diskGb: null, netMbps: null, countries: 1, countryCodes: ['FR'] };

export default scenarios('BareBand', BareBand, {
  ignored: { quiet: 'read: the main or the second button face; look only' },
  unsupported: {},
  cases: [
    {
      name: 'its button opens the machines, before the market is read too, and no price stands there yet',
      only: { platform: 'term', why: 'the terminal names the offer "Bare metal" and says "From" before its price; the web card has a title of its own (the next case)' },
      props: (s) => ({ t, open: s.fn('open'), facts: null }),
      steps: [{ press: BROWSE }],
      expect: {
        calls: { open: 1 },
        nodes: [{ target: { role: 'group', name: strings['plans.bareMetal'] } }, { target: { text: strings['bare.from'] }, absent: true }],
      },
    },
    {
      name: 'a card with its own title: its button opens the machines before the market is read, and no price stands there yet',
      only: { platform: 'web', why: 'the web card is titled by what one gets; the terminal names the offer "Bare metal" (the case before)' },
      props: (s) => ({ t, open: s.fn('open'), facts: null }),
      steps: [{ press: BROWSE }],
      expect: {
        calls: { open: 1 },
        nodes: [{ target: { role: 'region', name: strings['bare.title'] } }, { target: { text: strings['bare.n.lowest'] }, absent: true }, { target: { text: '$' }, absent: true }],
      },
    },
    {
      name: 'with the market read, the price stands beside the button',
      props: (s) => ({ t, open: s.fn('open'), facts, quiet: true }),
      steps: [],
      expect: { calls: { open: 0 }, nodes: [{ target: { text: '$29.90' } }, { target: BROWSE }] },
    },
  ],
});
