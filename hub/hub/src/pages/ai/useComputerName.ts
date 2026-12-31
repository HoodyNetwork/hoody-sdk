import { useShellData, useStrings } from '@kit';
import strings from './strings.en.json';

export function useComputerName(id: string | undefined): string {
  const t = useStrings(strings);
  const name = useShellData().computers.find((c) => c.id === id)?.name;
  return name?.trim() ? name : t('name.computer');
}
