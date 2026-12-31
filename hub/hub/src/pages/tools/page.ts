// Manifest of the page "All tools" (discovered by glob). It has no nav entry: the left menu's last row opens it.
import { definePage } from '@kit';
import strings from './strings.en.json';

export default definePage({
  id: 'tools',
  path: '/tools',
  title: 'title',
  description: 'Every tool of the Hub with what it is for, its places and actions, a search over all of them, and what stands in the left menu.',
  layout: 'custom',
  screens: [{ id: 'tools', path: '' }],
  load: () => import('./view'),
  status: 'ready',
  sensitive: false,
  strings,
  commands: [{ id: 'open', label: 'cmd.open', keywords: ['features', 'functions', 'everything', 'menu', 'pin', 'hide'] }],
});
