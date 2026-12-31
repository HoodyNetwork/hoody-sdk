// Manifest of the Realms page (PageManifest, src/kit/page.ts): all realms, one of them, and New realm, a window over the
// list at /realms/new. No nav entry: the menu lists the realms themselves under Account & help.
import { definePage } from '@kit';
import { SCREENS } from './screens';
import strings from './strings.en.json';

export default definePage({
  id: 'realms',
  path: '/realms',
  title: 'all.title',
  description: 'All realms, what is in each and what reaches it; make one, move computers between them, remove one.',
  layout: 'dashboard',
  subLayouts: { one: 'detail' },
  screens: SCREENS,
  load: () => import('./view'),
  status: 'ready',
  sensitive: false,
  strings,
  // Jump to finds New realm by what it is for, not only by its title.
  commands: [{ id: 'new', label: 'cmd.new', to: '/realms/new', keywords: ['create', 'add', 'realm', 'separate', 'space', 'share'] }],
});
