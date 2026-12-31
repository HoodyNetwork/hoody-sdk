// What a notice is about, as our drawn sign. News comes from Hoody itself: it has Hoody's H, so it is told from the rest at a glance.
import type { PixelSignName } from '@kit';
import type { KindId } from './events';

export const SIGN: Readonly<Record<KindId, PixelSignName>> = {
  computers: 'computer', servers: 'server', billing: 'wallet', security: 'key', support: 'headset', projects: 'projects', account: 'account', news: 'hoody', other: 'signal',
};
