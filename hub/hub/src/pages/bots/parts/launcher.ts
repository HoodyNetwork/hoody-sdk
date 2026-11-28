// Save as HTML for a Bot's chat page: the file launcher.pure.ts builds (the chat page's own), saved through core's save, the
// Hub's one way to save a file: a Blob behind an object URL and a hidden link with `download`, the URL revoked a moment
// later; never a navigation, nothing stored. The file is made only at the press, so a key in it lives only in that call and
// the Blob. Only a web page saves files (hostEnv().browserPage; the one-file Hub too, from https or as a file): a terminal
// cannot, so there `launcherSaveOrigin` is null and every Save as HTML action is left out.
import { hostEnv, save } from '@core';
import { BOT_KEY_RE, launcherFile, launcherOrigin } from './launcher.pure';

/** The most a saved file may hold: several times the largest one the chat page can make (a 253-character host with a
 *  key, about 1.4 KB; ../savehtml.link.test.tsx measures it). */
export const LAUNCHER_MAX_BYTES = 8192;

/**
 * The origin to offer Save as HTML for: the chat page's origin (from the address the Hub shows it at) when this host can
 * save files and the file can be made (with `key`, a Bot key of the chat page's shape; null for the file without a key);
 * else null, and the action is left out.
 */
export function launcherSaveOrigin(address: string | null | undefined, key: string | null): string | null {
  if (hostEnv().browserPage !== true) return null;
  if (key !== null && !BOT_KEY_RE.test(key)) return null;
  return launcherOrigin(address);
}

/** Saves the chat page's file for `origin` (from launcherSaveOrigin), with `key` in it or none. True once the download
 *  started; false if core refused it (it cannot where the action is offered: a web page, and far below the size cap). */
export function saveLauncher(origin: string, key: string | null): boolean {
  const file = launcherFile(origin, key);
  return 'ok' in save(file.name, [file.html], { maxBytes: LAUNCHER_MAX_BYTES, type: 'text/html' });
}
