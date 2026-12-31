// Manifest of the bots page (PageManifest, src/kit/page.ts). Discovered by glob: nothing
// else registers it. Status 'ready' (no hidden pages in this dev/test environment).
import { definePage } from '@kit';
import { SCREENS } from './screens';
import strings from './strings.en.json';

export default definePage({
  id: 'bots',
  path: '/bots',
  title: 'title',
  art: 'bot',
  description: 'Your Bots: see what each one is doing, answer the ones that wait for you, and manage their link, keys and chat apps.',
  nav: { group: 'main', order: 30, icon: 'hoody-bots', label: 'nav' },
  layout: 'list-detail',
  screens: SCREENS,
  subLayouts: { ready: 'table', 'ready-bot': 'detail' },
  load: () => import('./view'),
  computerParams: ['sel', 'computer'],
  status: 'ready',
  sensitive: true,
  strings,
  widgets: [{ id: 'bots', title: 'widget.title', size: 's', order: 20, load: () => import('./widget') }],
  commands: [
    { id: 'new', label: 'cmd.new', to: '/bots?drawer=new', keywords: ['create', 'add', 'make', 'ready-made', 'assistant'] },
    { id: 'open', label: 'cmd.open', to: '/bots?view=all', keywords: ['status', 'state', 'list', 'all'] },
  ],
  // A Bot in another page's tile (the Board's Bots section); the target is the Bot's row key.
  tileViews: [{ id: 'bot', title: 'tile.title', load: () => import('./tile') }],
});
