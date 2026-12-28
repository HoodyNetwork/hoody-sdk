// Beside the places list: why nothing may be put into a folder now, for what is confirmed in a dialog or goes on from a
// line on the page. The folder's own buttons go away with the same reasons (view.tsx Folder), and a change is asked once more right
// before it is sent (places/frame.ts WriteGuard). On the page before (?files=old) there is no such reason: the computer answers for itself.
import { useStrings } from '@kit';
import { stateOf, type FilesComputer } from '../data';
import strings from '../strings.en.json';
import { useInFrame, useReadOnly } from './frame';

export function useWriteOff(c: FilesComputer): (folder: string) => string | null {
  const t = useStrings(strings);
  const framed = useInFrame();
  const readOnly = useReadOnly();
  return (folder) => (!framed ? null : stateOf(c) !== 'running' ? t('changes.notRunning') : readOnly(c.id, folder) ? t('changes.folderReadOnly') : null);
}
