import type { Target } from '@core';
import { useShellData, useStrings } from '@kit';
import strings from './strings.en.json';

export function useTargetName(target: Target): string {
  const t = useStrings(strings);
  return useShellData().computers.find((c) => c.id === target.container.id)?.name.trim() || t('name.computer');
}
