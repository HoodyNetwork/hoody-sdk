// Manifest of the programs page (PageManifest, src/kit/page.ts). Discovered by glob: nothing
// else registers it. Status 'ready'.
import { definePage } from '@kit';
import strings from './strings.en.json';

export default definePage({
  id: 'programs',
  path: '/programs',
  title: 'title',
  art: 'toolbox',
  description: 'Programs on the selected computer: start, stop and restart them, read their logs, open or share each address with its QR code, open an app from the Apps tab, and keep a program of your own running.',
  nav: { group: 'build', order: 10, icon: 'hoody-services', label: 'nav' },
  layout: 'list-detail',
  load: () => import('./view'),
  searchHide: { load: () => import('./searchHide') },
  status: 'ready',
  sensitive: false,
  needs: { computer: 'required' },
  strings,
  commands: [
    { id: 'open', label: 'cmd.open', keywords: ['background', 'services', 'processes', 'start', 'stop', 'restart'] },
    { id: 'openApp', label: 'cmd.openApp', to: '/programs?win=run', icon: 'apps', keywords: ['launch', 'install', 'app', 'open', 'github', 'docker', 'command'] },
    { id: 'keepProgram', label: 'way.keep', to: '/programs?win=keep', icon: 'programs', keywords: ['new program', 'background', 'service', 'script'] },
  ],
});
