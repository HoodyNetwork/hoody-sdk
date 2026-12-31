// Manifest of the Dashboards page: the person's own dashboards, each on a page of its own (/dashboards/<id>). It has no menu
// entry of its own: each kept dashboard is a row in the menu. Hidden while the theme designer is off (every build today).
import { definePage } from '@kit';
import { hostEnv } from '@core';
import { SCREENS } from './screens';
import strings from './strings.en.json';

/** With sample data only: a load that opens this page's own address shows it, so it can be looked at. No menu, All tools or
 *  search of any other load knows it. The live Hub never takes this way, and neither does a terminal: it has no address. */
const asked = __HUB_FIXTURES__ && hostEnv().browserPage === true &&/^#\/dashboards(?:[/?]|$)/.test(window.location.hash);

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
  status: 'hidden',
  ...(__HUB_DESIGNER__ || asked ? {} : { status: 'hidden' as const }),
  sensitive: false,
  strings,
});
