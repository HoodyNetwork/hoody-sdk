// The sign of each of Hoody's own programs.
import type { IconName, PixelSignName } from '@kit';
import type { KitProgramKey } from '../../../links';

/** The drawn sign of the ones with a page, the same as in the left menu. */
export const KIT_SIGN: Partial<Record<KitProgramKey, PixelSignName>> = {
  terminal: 'terminal', screen: 'screen', files: 'folder', browser: 'browser', code: 'code', notes: 'book', sqlite: 'archive', pipe: 'tunnel', notifications: 'bell',
};

export const KIT_ICON: Record<KitProgramKey, IconName> = {
  terminal: 'terminal', screen: 'display', files: 'kit-files', browser: 'browser', code: 'kit-code', notes: 'kit-notes', workspaces: 'apps', sqlite: 'kit-sqlite',
  pipe: 'kit-pipe', cron: 'kit-cron', notifications: 'kit-notifications', exec: 'kit-exec', curl: 'kit-curl', watch: 'kit-watch',
};
