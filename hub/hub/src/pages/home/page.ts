// Manifest of the first page, the overview of AI & Bots (PageManifest, src/kit/page.ts). Its id is still 'home' (kit/firstPage.ts).
// Discovered by glob: nothing else registers it. Status 'ready'.
import { definePage } from '@kit';
import { FIRST_PAGE } from '@kit/firstPage';
import { hostEnv, isStandalone } from '@core';
import strings from './strings.en.json';

// The browser can offer the app before Home or Account loads. Catch it at manifest discovery,
// keeping both the prompt and its lifetime independent of which page is open.
if (hostEnv().browserPage && !isStandalone()) {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    void import('@shell/install/browser').then(({ rememberPrompt }) => rememberPrompt(event));
  });
  window.addEventListener('appinstalled', () => {
    void import('@shell/install/browser').then(({ appInstalled }) => appInstalled());
  });
}

export default definePage({
  id: FIRST_PAGE,
  path: '/overview',
  title: 'title',
  description: 'The overview of AI & Bots, the first page of the Hub: what needs you, what your Bots and agents work on, what they finished, and your computers. New accounts follow the setup of their first computer here.',
  nav: { group: 'main', order: 0, icon: 'hoody-bots', label: 'nav' },
  layout: 'dashboard',
  wallpaper: 'clear',
  load: () => import('./view'),
  searchHide: { load: () => import('./searchHide') },
  status: 'ready',
  sensitive: false,
  strings,
  commands: [
    { id: 'open', label: 'cmd.open', keywords: ['home', 'start', 'overview'] },
    { id: 'customize', label: 'cmd.customize', to: '/overview?customize=1', keywords: ['widgets', 'cards', 'dashboard'] },
    { id: 'intro', label: 'cmd.intro', to: '/overview?intro=1', keywords: ['welcome', 'tour', 'start', 'help', 'realms'] },
  ],
});
