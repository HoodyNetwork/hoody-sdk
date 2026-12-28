// The AI chat's add menu and its dialogs: the shared part (pages/attach), with this page's menu words and its own limit for text files.
import { formatNumber, useStrings, type MenuAction } from '@kit';
import { attach as A } from '@ask/io';
import { useAttachSources as useSources, type AttachSourcesInput } from '../../attach/links';
import strings from './Conversation.strings.en.json';

export { AttachDialogs, type AttachDialogsShown } from '../../attach/links';

/** The add menu's items after Upload files…. */
export function useAttachSources(input: Omit<AttachSourcesInput, 'words' | 'notesRefused'>): { menu: MenuAction[] } {
  const t = useStrings(strings);
  return useSources({ ...input, words: strings, notesRefused: input.textRoom <= 0 ? t('conv.add.notes.full', { max: formatNumber(A.TXT_MAX) }) : '' });
}
