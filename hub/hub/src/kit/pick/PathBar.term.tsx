// PathBar in the terminal: the computer, then every folder of the path as a press. There is no list behind a piece and nothing is typed
// here: the terminal's own lists show the folders, and its path fields take a typed path (forms/PathField.term.tsx).
import { Box, Text } from '../../term/prim';
import { TextButton } from '../controls/Link';
import type * as Web from './PathBar';
import { piecesOf } from './pathBar.pure';

export type { PathBarProps, PathPlace, PathReads } from './PathBar';

const asIs = (name: string) => name;

/** Terminal PathTrack: "/ home / ada / logs", each folder a press; the last, in bold, is where one is. "/" is its own slash. */
export const PathTrack: typeof Web.PathTrack = ({ path, onGo, show = asIs }) => {
  const pieces = piecesOf(path);
  return (
    <Box dir="row" wrap gapX={1}>
      {pieces.map((x, i) => (
        <Box key={x.path} dir="row" gap={1} shrink={0}>
          {i > 1 || (i === 1 && show('/') !== '/') ? <Text colour="faint" sem={{ hidden: true }}>/</Text> : null}
          {i === pieces.length - 1 ? <Text bold sem={{ current: 'location' }}>{show(x.name)}</Text> : <TextButton literal onPress={() => onGo(x.path)}>{show(x.name)}</TextButton>}
        </Box>
      ))}
    </Box>
  );
};

/** Terminal PathBar — the computer and its path. */
export const PathBar: typeof Web.PathBar = ({ computer, path, reads, onGo, full, show }) => (
  <Box dir="row" gap={2}>
    {computer}
    <PathTrack path={path} reads={reads} onGo={onGo} full={full} show={show} />
  </Box>
);
