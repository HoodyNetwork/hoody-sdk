// HeardLine in the terminal: the same words, as plain text inside the line it stands in.
import type * as Web from './HeardLine';
import { useHeardWords } from './heardWords';

export const HeardLine: typeof Web.HeardLine = ({ heard, children }) => {
  const words = useHeardWords(heard);
  return <>{words === undefined ? children : words || ' '}</>;
};
