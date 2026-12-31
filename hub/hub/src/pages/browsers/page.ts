import { definePage } from '@kit';
import strings from './strings.en.json';

export default definePage({
  id: 'browsers',
  path: '/browsers',
  title: 'title',
  description: 'Check and control remote browsers on your computers and put them on a Board.',
  nav: { group: 'main', order: 51, icon: 'browser', label: 'title' },
  layout: 'list-detail',
  screens: [{ id: 'list', path: '' }],
  load: () => import('./view'),
  sensitive: true,
  status: 'ready',
  strings,
  commands: [{ id: 'open', label: 'open' }, { id: 'new', label: 'start', to: '/browsers?win=start', icon: 'plus' }],
});
