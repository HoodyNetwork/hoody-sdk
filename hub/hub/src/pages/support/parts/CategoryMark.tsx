// A support ticket's leading category sign. Unread is the row's own dot beside it (messageColumns).
import { hostEnv } from '@core';
import { IconMark, PixelSign, type IconMarkProps, type IconName, type PixelSignName } from '@kit';
import { categoryKey, type Category } from '../logic';

/** Kit icon for each support ticket category, shared by row marks and New ticket category buttons. */
export const CATEGORY_ICON: Record<Category, IconName> = {
  account: 'account',
  billing: 'wallet',
  servers: 'server',
  sales: 'market',
  computers: 'computer',
  files: 'files',
  networking: 'globe',
  ai: 'sparkle',
  bots: 'bot',
  affiliates: 'gift',
  security: 'key',
  bug: 'bug',
  other: 'message',
};

const SIGNS: Record<Category, PixelSignName> = {
  account: 'account', billing: 'wallet', servers: 'server', sales: 'office', computers: 'computer',
  files: 'folder', networking: 'web', ai: 'ai', bots: 'bot', affiliates: 'referrals', security: 'shield',
  bug: 'pulse', other: 'headset',
};

const TONES: Partial<Record<Category, NonNullable<IconMarkProps['tone']>>> = {
  computers: 'ok',
  servers: 'ok',
  networking: 'ok',
  billing: 'warn',
  sales: 'warn',
  affiliates: 'warn',
  bug: 'danger',
  security: 'danger',
};

/** Leading icon tile for a support ticket category. `label`: the category's name, where the row does not say it. */
export function CategoryMark({ category, label }: { category: string; label?: string }) {
  const kind = categoryKey(category).slice('category.'.length) as Category;
  if (hostEnv().browserPage === true) {
    const sign = <PixelSign name={SIGNS[kind]} />;
    return label ? <span role="img" aria-label={label} title={label}>{sign}</span> : sign;
  }
  return <IconMark icon={CATEGORY_ICON[kind]} tone={TONES[kind] ?? 'neutral'} label={label} />;
}
