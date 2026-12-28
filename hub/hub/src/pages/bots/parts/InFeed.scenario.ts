// Behaviour contract of the Feed at a Bot: the tab, the Feed beside the conversation with its button, the line over the chat box and
// the row in Details.
// Web: they need the page's data (the Bot's agent, its Feeds), so inFeed.test.tsx, besideFeed.test.tsx and the specs feedTab
// and besideFeed prove them on the page.
// Terminal: it has no Feed page, only the way to the browser (pages/feed/view.term.tsx), so the siblings draw nothing and read
// none of these props (InFeed.term.tsx). The cases pin that nothing is drawn and nothing is called.
import { scenarios } from '../../../kit/scenario-types';
import { FeedSide, FeedTab, FeedToggle, InFeedLine, InFeedRow } from './InFeed';
import strings from './InFeed.strings.en.json';

const NOT_DRAWN = 'the terminal draws no Feed at a Bot: its Feed page opens in the browser (InFeed.term.tsx)';
const TERM = { platform: 'term', why: 'the web needs the page\'s data and is proved on the page (besideFeed.test.tsx)' } as const;
const BOT = 'c0a7150000000000000000a1~f1f1f1f1f1f1f1f1f1f1f1f1~support-desk';
const NOTHING = [{ target: { text: /\S/ }, absent: true }, { target: { role: 'button' }, absent: true }] as const;

const line = scenarios('InFeedLine', InFeedLine, {
  ignored: { botKey: NOT_DRAWN, onOpen: NOT_DRAWN },
  unsupported: {},
  cases: [
    {
      name: 'the terminal draws no line over the chat box',
      only: TERM,
      props: (s) => ({ botKey: BOT, onOpen: s.fn('onOpen') }),
      steps: [],
      expect: { calls: { onOpen: 0 }, nodes: [...NOTHING] },
    },
  ],
});

const row = scenarios('InFeedRow', InFeedRow, {
  ignored: { botKey: NOT_DRAWN, visitors: NOT_DRAWN, onOpen: NOT_DRAWN },
  unsupported: {},
  cases: [
    {
      name: 'the terminal draws no row in Details, also for a Bot with visitors',
      only: TERM,
      props: (s) => ({ botKey: BOT, visitors: true, onOpen: s.fn('onOpen') }),
      steps: [],
      expect: { calls: { onOpen: 0 }, nodes: [...NOTHING], neverShown: [strings.row, strings.visitors] },
    },
  ],
});

const tab = scenarios('FeedTab', FeedTab, {
  ignored: { botKey: NOT_DRAWN, name: NOT_DRAWN, computer: NOT_DRAWN, realmName: NOT_DRAWN, visitors: NOT_DRAWN, feed: NOT_DRAWN, onFeed: NOT_DRAWN, onBeside: NOT_DRAWN, onOpenLink: NOT_DRAWN },
  unsupported: {},
  cases: [
    {
      name: 'the terminal draws no cards, and no way to begin a Feed',
      only: TERM,
      props: (s) => ({ botKey: BOT, name: 'Support desk', computer: undefined, realmName: 'Personal', visitors: false, feed: '', onFeed: s.fn('onFeed'), onBeside: s.fn('onBeside'), onOpenLink: s.fn('onOpenLink') }),
      steps: [],
      expect: { calls: { onFeed: 0, onBeside: 0, onOpenLink: 0 }, nodes: [...NOTHING], neverShown: ['Support desk', strings.begin, strings['side.show']] },
    },
  ],
});

const toggle = scenarios('FeedToggle', FeedToggle, {
  ignored: { isOpen: NOT_DRAWN, onPress: NOT_DRAWN },
  unsupported: {},
  cases: [
    {
      name: 'the terminal draws no button for the side',
      only: TERM,
      props: (s) => ({ isOpen: false, onPress: s.fn('onPress') }),
      steps: [],
      expect: { calls: { onPress: 0 }, nodes: [...NOTHING], neverShown: [strings.row] },
    },
  ],
});

const side = scenarios('FeedSide', FeedSide, {
  ignored: { botKey: NOT_DRAWN, feed: NOT_DRAWN, width: NOT_DRAWN, onFeed: NOT_DRAWN, onTab: NOT_DRAWN, onClose: NOT_DRAWN },
  unsupported: {},
  cases: [
    {
      name: 'the terminal draws no side',
      only: TERM,
      props: (s) => ({ botKey: BOT, feed: '', width: { value: 400, range: { min: 360, max: 640, def: 400 }, onChange: s.fn('onChange'), style: {} }, onFeed: s.fn('onFeed'), onTab: s.fn('onTab'), onClose: s.fn('onClose') }),
      steps: [],
      expect: { calls: { onFeed: 0, onTab: 0, onClose: 0 }, nodes: [...NOTHING], neverShown: [strings['side.tab']] },
    },
  ],
});

export default [line, row, tab, toggle, side];
