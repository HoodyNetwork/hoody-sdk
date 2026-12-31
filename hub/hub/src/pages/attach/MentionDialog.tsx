// Mention a file… of the AI chat's add menu: a file on any computer of the shown realm, named in the message and never attached. Its path
// is written into the message as the agent's "@" mention, followed by the computer's name when it is not the chat's own (the agent reads
// its own computer's files only).
import { FileChooser, fileReferenceText, useStrings, type ChooserResult } from '@kit';
import { useAttachComputers, type AttachPlace } from './attachComputers';
import strings from './Attach.strings.en.json';

export interface MentionDialogProps {
  at: AttachPlace;
  /** Writes the reference into the message. */
  onInsert: (text: string) => void;
  onClose: () => void;
}

export function MentionDialog({ at, onInsert, onClose }: MentionDialogProps) {
  const t = useStrings(strings);
  const { current, reads, computers, computersStatus, places, start, elsewhere, recents } = useAttachComputers(at, undefined);
  const choose = ([one]: readonly ChooserResult[]) => {
    if (one) onInsert(fileReferenceText(one, current ?? null));
    onClose();
  };
  return (
    <FileChooser
      reads={reads}
      computers={computers}
      computersStatus={computersStatus}
      current={current}
      rootLabel="/"
      start={start}
      elsewhere={elsewhere}
      places={places}
      recents={recents}
      isOpen
      onClose={onClose}
      onChoose={choose}
      overlayId="ai-mention-computer"
      mode="file"
      title={t('conv.add.mention.title')}
      primaryLabel={t('conv.add.mention.do')}
      limits={{ note: t('conv.add.mention.note') }}
    />
  );
}
