// What a log row is about, as an icon at its start: the app a visit went to, else the row's own source. Decoration
// only: the row's words name the app and the source.
import type { IconName } from '@kit';
import { sourceOf, type DataItem } from '../logic';

/** The app of a visit, by the name the computer's proxy gives it. */
const APP_ICON: Readonly<Record<string, IconName>> = {
  agent: 'agent',
  app: 'apps',
  browser: 'browser',
  code: 'scripts',
  cron: 'schedules',
  daemon: 'programs',
  display: 'display',
  exec: 'scripts',
  files: 'files',
  notes: 'notes',
  notifications: 'bell',
  run: 'apps',
  sqlite: 'database',
  terminal: 'terminal',
};
const SOURCE_ICON: Readonly<Record<Exclude<ReturnType<typeof sourceOf>, 'visits'>, IconName>> = {
  bots: 'bot',
  decisions: 'lock',
  changes: 'pen',
  scripts: 'scripts',
  account: 'account',
  helper: 'sparkle',
};

/** The icon of one row: a visit to an app this list does not know, or to a website, is the web's. */
export function rowIcon(it: DataItem): IconName {
  const source = sourceOf(it);
  if (source !== 'visits') return SOURCE_ICON[source];
  const app = String((it.row as { serviceName?: unknown }).serviceName ?? '');
  return Object.hasOwn(APP_ICON, app) ? (APP_ICON[app] as IconName) : 'globe';
}
