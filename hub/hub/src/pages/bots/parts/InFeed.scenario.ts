// Behaviour contract of the Feed at a Bot: the line over its chat box, the row in Details, the header's button and the panel.
// Web: they need the page's data (the Bot's agent, its Feeds), so inFeed.test.tsx, besideFeed.test.tsx and besideFeed.spec.ts
// prove them on the page.
// Terminal: it has no Feed page, only the way to the browser (pages/feed/view.term.tsx), so the siblings draw nothing and read
// none of these props (InFeed.term.tsx). The cases pin that nothing is drawn and nothing is called.
import { scenarios } from '../../../kit/scenario-types';
import { FeedPanel, FeedToggle, InFeedLine, InFeedRow } from './InFeed';
import strings from './InFeed.strings.en.json';

const NOT_DRAWN = 'the terminal draws no Feed beside a Bot: its Feed page opens in the browser (InFeed.term.tsx)';
const TERM = { platform: 'term', why: 'the web needs the page\'s data and is proved on the page (besideFeed.test.tsx)' } as const;
const BOT = 'c0a7150000000000000000a1~f1f1f1f1f1f1f1f1f1f1f1f1~support-desk';
const NOTHING = [{ target: { text: /\S/ }, absent: true }, { target: { role: 'button' }, absent: true }] as const;

const line = scenarios('InFeedLine', InFeedLine, {
  ignored: { botKey: NOT_DRAWN, onBeside: NOT_DRAWN },
  unsupported: {},
  cases: [
    {
      name: 'the terminal draws no line over the chat box',
      only: TERM,
      props: (s) => ({ botKey: BOT, onBeside: s.fn('onBeside') }),
      steps: [],
      expect: { calls: { onBeside: 0 }, nodes: [...NOTHING] },
    },
  ],
});

const row = scenarios('InFeedRow', InFeedRow, {
  ignored: { botKey: NOT_DRAWN, visitors: NOT_DRAWN, onBeside: NOT_DRAWN },
  unsupported: {},
  cases: [
    {
      name: 'the terminal draws no row in Details, also for a Bot with visitors',
      only: TERM,
      props: (s) => ({ botKey: BOT, visitors: true, onBeside: s.fn('onBeside') }),
      steps: [],
      expect: { calls: { onBeside: 0 }, nodes: [...NOTHING], neverShown: [strings.row, strings.visitors] },
    },
  ],
});

const toggle = scenarios('FeedToggle', FeedToggle, {
  ignored: { botKey: NOT_DRAWN, isOpen: NOT_DRAWN, asIcon: NOT_DRAWN, onPress: NOT_DRAWN },
  unsupported: {},
  cases: [
    {
      name: 'the terminal draws no button for the panel',
      only: TERM,
      props: (s) => ({ botKey: BOT, isOpen: false, asIcon: false, onPress: s.fn('onPress') }),
      steps: [],
      expect: { calls: { onPress: 0 }, nodes: [...NOTHING], neverShown: [strings.beside] },
    },
  ],
});

const panel = scenarios('FeedPanel', FeedPanel, {
  ignored: { botKey: NOT_DRAWN, name: NOT_DRAWN, feed: NOT_DRAWN, sheet: NOT_DRAWN, onFeed: NOT_DRAWN, onClose: NOT_DRAWN },
  unsupported: {},
  cases: [
    {
      name: 'the terminal draws no panel',
      only: TERM,
      props: (s) => ({ botKey: BOT, name: 'Support desk', feed: '', sheet: false, onFeed: s.fn('onFeed'), onClose: s.fn('onClose') }),
      steps: [],
      expect: { calls: { onFeed: 0, onClose: 0 }, nodes: [...NOTHING], neverShown: ['Support desk', strings.close] },
    },
  ],
});

export default [line, row, toggle, panel];
