// The window of "Stop everything", opened by its address from the menu's foot, on a phone too. Loaded only when it is asked for.
import { useWindow } from '@kit';
import { lazyPanel } from '@kit/lazyPanel';

const Window = lazyPanel(() => import('./StopEverything'), 'StopEverything');

export function StopSlot() {
  const [open, setOpen] = useWindow('menu-stop-agents');
  return open ? <Window onClose={() => setOpen(false)} /> : null;
}
