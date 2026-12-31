// The window of a link to one file, mounted once for the web and the terminal. It draws nothing until a menu asks for it
// (kit/path/oneFileAsk.ts), and its code is loaded only then.
import { useWipeOn } from '@kit/forms/wipe';
import { lazyPanel } from '@kit/lazyPanel';
import { closeOneFile, useOneFileAsk } from '@kit/path/oneFileAsk';

const OneFileWindow = lazyPanel(() => import('../pages/files/oneFile/OneFileWindow'), 'OneFileWindow');

export function OneFileSlot() {
  const ask = useOneFileAsk();
  // Another page, realm or account, and the lock: the window belongs to none of them.
  useWipeOn(closeOneFile);
  return ask && <OneFileWindow key={`${ask.target.container.id}:${ask.path}`} ask={ask} onClose={closeOneFile} />;
}
