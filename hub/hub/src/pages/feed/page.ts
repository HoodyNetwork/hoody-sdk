// Manifest of the Feed (PageManifest, src/kit/page.ts). Everybody sees it in the menu, right after Bots. Where a computer's
// agent has no Feeds yet, or they are switched off there, the page says so with a way on. The terminal's menu leaves it out:
// there the page can only say where to open it.
import { definePage } from '@kit';
import strings from './strings.en.json';

export default definePage({
  id: 'feed',
  path: '/feed',
  title: 'title',
  description: 'The Feed: small questions one after the other, answered by a press, and what the Bots make out of the answers.',
  layout: 'canvas',
  nav: { group: 'main', order: 32, icon: 'page-feed', label: 'title', tag: 'nav.tag', tagTip: 'nav.tagTip', webOnly: true },
  screens: [{ id: 'feed', path: '' }],
  load: () => import('./view'),
  status: 'ready',
  sensitive: false,
  strings,
  // The terminal Hub draws this page's title and this hand-off in place of the view (view.term.tsx).
  handoff: { reason: 'term.reason', what: 'term.what' },
  commands: [{ id: 'open', label: 'cmd.open', keywords: ['feed', 'questions', 'cards'] }, { id: 'new', label: 'top.newFeed', to: '/feed?begin=1', icon: 'plus' }],
  // One quiet row per started Feed on Home (home/parts/contributions.tsx draws it without a card's frame).
  widgets: [{ id: 'next', title: 'widget.title', size: 's', order: 5, load: () => import('./widget') }],
  // The Feed of one Bot, beside its conversation on the Bots page; the target is the Bot's row key.
  tileViews: [{ id: 'beside', title: 'title', load: () => import('./beside') }],
});
