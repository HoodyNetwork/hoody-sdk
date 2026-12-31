// A Bot log row of a Bot-to-Bot exchange (its peer mark, peers.logic.ts peerMarkOf): labelled with which Bot asked, and
// marked as coming from a Bot, never a person. Rows without the mark never reach this file.
import { SignText, Tag, useStrings } from '@kit';
import type { LogRow } from '../data';
import { peerRowLabel, type PeerMark } from '../peers.logic';
import { plainLine, scrubSecrets } from '../logic';
import strings from './Peers.strings.en.json';

/** The row's label in words: "Question from Sales", "Answer to Sales", "Another Bot asked this Bot", "Bot exchange", …
 *  The name is outside text: scrubbed and kept to one line. */
export function usePeerLabel(): (kind: 'user' | 'bot' | 'runtime', mark: PeerMark) => string {
  const t = useStrings(strings);
  return (kind, mark) => {
    // A name that cleaning leaves empty (only characters plainLine drops) is no name: the label without one.
    const name = mark.name !== null ? plainLine(scrubSecrets(mark.name), 40) : '';
    return t(`peers.log.${peerRowLabel(kind, name === '' ? { ...mark, name: null } : mark)}`, { name });
  };
}

/** What a peer message bubble's sender line says (ActivityTab's SenderLine holds it): the Bot mark, the label, and
 *  "From a Bot" on any row that is not this Bot's own reply. Kit parts only, so the terminal draws it as it is. */
export function PeerLine({ row }: { row: LogRow & { peer: PeerMark } }) {
  const t = useStrings(strings);
  const label = usePeerLabel();
  const kind = row.kind === 'bot' ? 'bot' : 'user';
  return (
    <>
      <SignText sign={{ icon: 'link' }}>{label(kind, row.peer)}</SignText>
      {kind === 'user' && (
        <>
          {' '}
          <Tag>{t('peers.log.mark')}</Tag>
        </>
      )}
    </>
  );
}
