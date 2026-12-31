// Manifest of the Files page. Discovered by glob: nothing else registers it.
// Status 'ready' (no hidden pages).
import { definePage } from '@kit';
import strings from './strings.en.json';

export default definePage({
  id: 'files',
  path: '/files',
  title: 'title',
  art: 'folder',
  description: 'Files: the folders of every computer of the realm in two panes (browse, change, upload, copy, download from a link), and Transfers: what moves on each computer.',
  nav: { group: 'main', order: 25, icon: 'page-files', label: 'nav' },
  layout: 'table',
  load: () => import('./view'),
  searchHide: { load: () => import('./searchHide') },
  computerParams: [{ handle: 'a', id: 'acid' }, { handle: 'b', id: 'bcid' }, { handle: 'computer', id: 'cid' }],
  status: 'ready',
  sensitive: false,
  strings,
  commands: [{ id: 'open', label: 'cmd.open' }, { id: 'newFolder', label: 'action.newFolder', to: '/files?new=folder', icon: 'plus' }],
});
