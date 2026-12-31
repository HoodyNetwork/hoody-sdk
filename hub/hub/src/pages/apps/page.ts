// Manifest of the Apps page (PageManifest, src/kit/page.ts). Discovered by glob: nothing else registers it. The page is
// the shelf (view.tsx); the list of all opened apps stays in the Apps tab of Programs (launch/). Its menu
// row stands under Programs. Jump to finds the computer's apps by name through searchFind.
import { definePage } from '@kit';
import strings from './strings.en.json';

export default definePage({
  id: 'apps',
  path: '/apps',
  title: 'title',
  description: 'Apps to open on the computer: the ready ones, coding agents, a search in every place and programs from GitHub; one app\'s own view with its state.',
  layout: 'custom',
  nav: { group: 'build', order: 11, icon: 'hoody-overview', label: 'title' },
  load: () => import('./view'),
  searchFind: { load: () => import('./searchFind') },
  status: 'ready',
  sensitive: false,
  needs: { computer: 'required' },
  strings,
});
