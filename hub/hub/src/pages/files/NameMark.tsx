// The small sign before a file's or folder's name.
import { Icon, type IconName } from '@kit';
import type { ComponentProps } from 'react';

export function NameMark({ icon, tone, label }: { icon: IconName; tone: NonNullable<ComponentProps<typeof Icon>['tone']>; label: string; folder: boolean }) {
  return <Icon name={icon} tone={tone} label={label} />;
}
