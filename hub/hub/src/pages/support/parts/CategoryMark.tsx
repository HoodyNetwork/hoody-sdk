// A support ticket's leading category tile (kit IconMark, optionally badged with an unread dot).
import { IconMark, type IconMarkProps, type IconName } from '@kit';
import type { ReactNode } from 'react';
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
  affiliates: 'board',
  security: 'key',
  bug: 'warn',
  other: 'message',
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

/** Leading icon tile for a support ticket category. */
export function CategoryMark({ category, unread }: { category: string; unread?: ReactNode }) {
  const kind = categoryKey(category).slice('category.'.length) as Category;
  return <IconMark icon={CATEGORY_ICON[kind]} tone={TONES[kind] ?? 'neutral'} badge={unread} />;
}
