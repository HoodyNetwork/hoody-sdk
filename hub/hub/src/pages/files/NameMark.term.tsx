// Before a name in the terminal: a small square for a folder, nothing for a file. The icons are words here ("Folder"), of which
// the mark's two cells showed the first two letters against the name.
import { Text } from '@term/prim';
import type * as Web from './NameMark';

export const NameMark: typeof Web.NameMark = ({ label, folder }) => (
  <Text shrink={0} colour="acc" sem={{ role: 'img', name: label }}>{folder ? '▪' : ' '}</Text>
);
