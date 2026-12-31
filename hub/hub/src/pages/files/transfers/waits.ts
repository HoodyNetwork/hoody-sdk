// What the page around Transfers tells it. `waits`: files that wait to be uploaded are listed there already, so "Nothing is moving"
// would deny what stands over it. `files`: where the computer's files open, the way on from the empty state.
import { createContext } from 'react';

export const AroundTransfers = createContext<{ readonly waits: boolean; readonly files?: string }>({ waits: false });
