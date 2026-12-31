// The picture of every empty place: one of the Hub's illustrations (kit/illus). A page says what is missing with the state's `icon`, and
// the illustration for it is chosen here; a page that names its own (`picture={<Drawing art={artKey} />}`) gets that one.
import type { IconName } from '../icons';
import { Illustration, type IllusName } from '../illus/Illustration';

// `computer` is one that runs: its screen is lit. One that does not says so with its icon: `stop` (off), `pause`, `warn`, `not-found` (gone).
const SHOWS: Partial<Record<IconName, IllusName>> = {
  computer: 'computer', stop: 'computeroff', pause: 'computerpaused', 'hoody-canvas': 'board', board: 'board',
  'not-found': 'search', search: 'search', filter: 'search',
  link: 'web', globe: 'web', dns: 'web', share: 'web',
  files: 'files', file: 'files', trash: 'files', 'file-archive': 'files',
  lock: 'vault', 'eye-off': 'vault', shield: 'shield', key: 'key',
  market: 'server', server: 'server', database: 'storage', 'hoody-services': 'server',
  programs: 'apps', apps: 'apps', 'hoody-kit': 'apps', scripts: 'script', terminal: 'script', play: 'script',
  calendar: 'schedule', schedules: 'schedule', history: 'schedule', clock: 'schedule',
  hourglass: 'waiting',
  wallet: 'wallet', 'hoody-balance': 'wallet',
  mail: 'mail', inbox: 'mail', forward: 'mail',
  notes: 'notes', 'kit-notes': 'notes', info: 'notes', skill: 'skills', logs: 'logs',
  port: 'tunnel', 'hoody-network': 'tunnel',
  warn: 'attention', error: 'attention',
  check: 'done', 'check-circle': 'done',
  bell: 'bell', camera: 'snapshot', workflow: 'workflow', github: 'code',
  account: 'people', realm: 'people', 'page-feed': 'feed', ai: 'agent', 'hoody-ai-agent': 'agent', 'hoody-ai': 'agent', 'hoody-bots': 'newbot',
};

/** `md` 96 px high, `sm` 64 px. `name`: the page's own choice instead of the one for its `icon`. */
export function EmptyPicture({ icon, size, name }: { icon: IconName; size: 'sm' | 'md'; name?: IllusName }) {
  return <Illustration name={name ?? SHOWS[icon] ?? 'newbot'} px={size === 'md' ? 96 : 64} empty />;
}
