// What a log row is about, as one of our own signs at its start: the app a visit went to, else the row's own source.
// Decoration only: the row's words name the app and the source.
import type { PixelSignName } from '@kit';
import { sourceOf, type DataItem } from '../logic';

/** Our own signs, as the menu draws them: a program of ours by what it is, any other program by the sign of Programs. */
const APP_SIGN: Readonly<Record<string, PixelSignName>> = {
  agent: 'chat',
  browser: 'window',
  code: 'code',
  cron: 'schedule',
  display: 'screen',
  exec: 'scripts',
  files: 'folder',
  logs: 'logs',
  notes: 'notes',
  run: 'terminal',
  sqlite: 'disk',
  terminal: 'terminal',
  tunnel: 'tunnel',
  vm: 'vm',
};
const SOURCE_SIGN: Readonly<Record<Exclude<ReturnType<typeof sourceOf>, 'visits'>, PixelSignName>> = {
  bots: 'bot',
  decisions: 'lock',
  changes: 'computer',
  scripts: 'scripts',
  account: 'account',
  helper: 'chat',
};

/** The sign of one row. */
export function rowSign(it: DataItem): PixelSignName {
  const source = sourceOf(it);
  if (source !== 'visits') return SOURCE_SIGN[source];
  const app = String((it.row as { serviceName?: unknown }).serviceName ?? '');
  return Object.hasOwn(APP_SIGN, app) ? (APP_SIGN[app] as PixelSignName) : 'program';
}
