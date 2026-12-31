// The pixel sign of an app by its name, the same one on the shelf and in the list of opened apps.
import type { PixelSignName } from '@kit';

const SIGNS: Readonly<Record<string, PixelSignName>> = {
  firefox: 'window', jupyterlab: 'book', vscodium: 'code', 'vs code': 'code', gimp: 'screen', htop: 'pulse', btop: 'pulse',
  ncdu: 'disk', pcmanfm: 'folder', 'shared folder': 'folder', miniserve: 'plug', 'sqlite-web': 'drive', 'open webui': 'chat',
  n8n: 'bolt', jellyfin: 'headset', excalidraw: 'map', immich: 'screen', comfyui: 'ai', grafana: 'pulse',
  vaultwarden: 'lock', 'stirling pdf': 'book', nextcloud: 'folder', ghost: 'sign', gitea: 'projects', memos: 'list',
};

export const signOfApp = (name: string): PixelSignName | undefined => SIGNS[name.toLowerCase()];
