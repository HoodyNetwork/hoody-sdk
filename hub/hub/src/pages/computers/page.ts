// Manifest of the computers page (PageManifest, src/kit/page.ts). Discovered by glob: nothing
// else registers it. Status 'ready' (no hidden pages in this dev/test environment).
import { definePage } from '@kit';
import strings from './strings.en.json';

// All tools names this place from the manifest's strings, and the boot table keeps only the keys written here.
export const PLACE_WORDS = ['views.projects'] as const;
// The terminal Hub's search names its way to a terminal from the same strings (term/shell/Palette.tsx).
export const SEARCH_WORDS = ['menu.openTerminal'] as const;

export default definePage({
  id: 'computers',
  path: '/computers',
  title: 'title',
  art: 'computer',
  description: 'Your computers: start and stop them, open a terminal, run a command, see programs and ports, and manage SSH access.',
  nav: { group: 'main', order: 20, icon: 'hoody-virtual-server', label: 'nav' },
  layout: 'list-detail',
  wallpaper: 'clear',
  load: () => import('./view'),
  computerParams: ['sel'],
  status: 'ready',
  sensitive: false,
  strings,
  widgets: [{ id: 'your-computer', title: 'widget.title', size: 'm', order: 10, load: () => import('./widget') }],
  commands: [
    { id: 'open', label: 'cmd.open' },
    // The current computer's Storage & snapshots, where its disk is shown.
    { id: 'disk', label: 'cmd.disk', to: '/computers?snapshots=1', keywords: ['disk', 'space', 'storage', 'full'] },
    {
      id: 'snapshots',
      label: 'cmd.snapshots',
      to: '/computers?snapshots=1',
      // The tab was called Backups until December 2026: that word, in every language it was shown in, still finds it.
      keywords: ['backup', 'backups', 'restore', 'النسخ الاحتياطي', 'sicherung', 'sicherungen', 'copias de seguridad', 'sauvegarde', 'sauvegardes', 'cadangan', 'バックアップ', '백업', 'yedek', 'yedekler', '备份'],
    },
  ],
  guide: [{ id: 'agent-account', title: 'guide.agentAccount.title', body: 'guide.agentAccount.body' }],
});
