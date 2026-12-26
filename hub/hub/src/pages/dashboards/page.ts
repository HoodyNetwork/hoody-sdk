// Manifest of the Dashboards page: the person's own dashboards, each on a page of its own (/dashboards/<id>). It has no menu
// entry of its own: each kept dashboard is a row in the menu. Hidden while the theme designer is off (every build today).
import { definePage } from '@kit';
import { SCREENS } from './screens';
import strings from './strings.en.json';

export default definePage({
  id: 'dashboards',
  path: '/dashboards',
  title: 'title',
  description: 'Dashboards: your own pages of tiles with numbers, charts, tables and buttons, made by asking an agent.',
  layout: 'dashboard',
  // One that has nothing to show (not read yet, gone, without a tile) says so on a page of its own words.
  subLayouts: { one: 'detail' },
  screens: SCREENS,
  load: () => import('./view'),
  status: 'ready',
  ...(__HUB_DESIGNER__ ? {} : { status: 'hidden' as const }),
  sensitive: false,
  strings,
});
