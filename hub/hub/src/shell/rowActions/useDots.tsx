// The three dots of a computer that heads a group (AreaGroup's `dots`): the same menu as on its row in Computers.
import { useSyncExternalStore, type ReactNode } from 'react';
import type { AreaGroupProps } from '@kit/layouts/AreaGroup';
import { quick } from '@kit/quick/ask';
import { useStrings } from '@kit/strings';
import areas from '../areas.strings.en.json';
import { HAS_MENU, HAS_SERVER_MENU, warmRowActions, warmServerActions } from './RowActions';

/** The same for a server, by the key its page is opened with and a computer on it; none where the list does not know it. */
export function useServerDots(id: string | undefined, holds: string | undefined, name: string, mark: ReactNode): AreaGroupProps['dots'] {
  const a = useStrings(areas);
  const open = useSyncExternalStore(quick.subscribe, () => !!id && quick.menu()?.of?.id === id, () => false);
  return HAS_SERVER_MENU && id ? { label: a('actionsOf', { name }), open, onNear: warmServerActions, onPress: (e) => quick.openMenu({ at: e.target, of: { kind: 'server', id, holds }, name, mark: <>{mark}</> }) } : undefined;
}

export function useDots(computer: string, name: string, mark: ReactNode): AreaGroupProps['dots'] {
  const a = useStrings(areas);
  const open = useSyncExternalStore(quick.subscribe, () => quick.menu()?.computer === computer, () => false);
  return HAS_MENU ? { label: a('actionsOf', { name }), open, onNear: warmRowActions, onPress: (e) => quick.openMenu({ at: e.target, computer, name, mark: <>{mark}</> }) } : undefined;
}
