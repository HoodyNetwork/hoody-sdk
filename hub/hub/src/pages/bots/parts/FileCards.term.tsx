// A message's files in the terminal: one text line per file (kind, name, size, state). The terminal draws no picture,
// saves no file and offers no delete; the web Hub's cards do those.
import { Band, formatBytes, useStrings } from '@kit';
import { Box, Text } from '@term/prim';
import { cardsOf, fileGone, type BotFileRef } from '../files.logic';
import strings from '../strings.en.json';
import type * as Web from './FileCards';

/** The composer's attachment marks (kit Composer.term): a picture, or any other file. */
const glyph = (picture: boolean): string => (picture ? '▣ ' : '▤ ');

function FileText({ file }: { file: BotFileRef }) {
  const t = useStrings(strings);
  const kind = t(`files.kind.${file.kind}`);
  const state = t(`files.state.${file.state}`);
  // A gone file's size is 0 on the wire: it says its state only.
  const meta = file.size === undefined || fileGone(file.state) ? t('files.metaState', { kind, state }) : t('files.metaFull', { kind, state, size: formatBytes(file.size) });
  return (
    <Box dir="row" gap={1} shrink={0}>
      <Text>{glyph(file.kind === 'image') + file.name}</Text>
      <Text colour="muted">{meta}</Text>
    </Box>
  );
}

export const FileCards: typeof Web.FileCards = ({ files }) => {
  const t = useStrings(strings);
  if (files === null) return <Band size="table" tone="warn" /* noDetails: no request failed, the row's file data was unreadable */>{t('files.unreadable')}</Band>;
  return (
    <Box dir="column" shrink={0} sem={{ role: 'list', name: t('files.attachments') }}>
      {cardsOf(files).map(({ file }) => <FileText key={file.id} file={file} />)}
    </Box>
  );
};

export const HeldFiles: typeof Web.HeldFiles = ({ files }) => {
  const t = useStrings(strings);
  return (
    <Box dir="column" shrink={0} sem={{ role: 'list', name: t('files.attachments') }}>
      {files.map((f, i) => (
        <Box key={i} dir="row" gap={1} shrink={0}>
          <Text>{glyph(f.image === true) + f.name}</Text>
          <Text colour="muted">{formatBytes(f.size)}</Text>
        </Box>
      ))}
    </Box>
  );
};
