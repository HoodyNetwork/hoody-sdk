// Setup and the API reference share one screen. The catalog remains its own lazy chunk.
import { definePage } from '@kit';
import strings from './strings.en.json';

export default definePage({
  id: 'api',
  path: '/api',
  title: 'title',
  art: 'disk',
  description: 'Connect agents and tools to Hoody and browse API examples and documentation.',
  // In the sidebar right after Keys, outside the Help foot; shell/nav.ts NAV_PLACE places it (this matches it).
  nav: { group: 'account', order: 35, icon: 'hoody-api', label: 'nav' },
  // Connect and the list-detail reference share /api. Search parameters choose the view and operation.
  layout: 'list-detail',
  subLayouts: { connect: 'detail' },
  screens: [{ id: 'connect', path: '' }],
  load: () => import('./view'),
  status: 'ready',
  sensitive: false,
  strings,
  commands: [
    { id: 'open', label: 'cmd.open', to: '/api?view=endpoints', keywords: ['api', 'endpoint', 'rest', 'http', 'curl', 'reference'] },
    { id: 'connect', label: 'title', keywords: ['api', 'skills', 'agent', 'connect', 'cli', 'sdk', 'mcp'] },
  ],
});
