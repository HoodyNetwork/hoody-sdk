// Manifest of the home page (PageManifest, src/kit/page.ts). Discovered by glob: nothing
// else registers it. Status 'ready'.
import { definePage } from '@kit';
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
  id: 'home',
  path: '/home',
  title: 'title',
  description: 'Home: what needs you, your computer and its programs, your realms, shortcuts and widgets, and a quick ask for the agent. New accounts start with a welcome and first steps.',
  nav: { group: 'main', order: 0, icon: 'hoody-overview', label: 'nav' },
  layout: 'dashboard',
  wallpaper: 'clear',
  load: () => import('./view'),
  status: 'ready',
  sensitive: false,
  strings,
  commands: [
    { id: 'open', label: 'cmd.open' },
    { id: 'customize', label: 'cmd.customize', to: '/home?customize=1', keywords: ['widgets', 'cards', 'dashboard'] },
    { id: 'intro', label: 'cmd.intro', to: '/home?intro=1', keywords: ['welcome', 'tour', 'start', 'help', 'realms'] },
  ],
});
