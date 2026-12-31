// A server's country as its flag: the kit CountryFlag (the Hub's one flag size). With children it is the kit's flag
// beside its text (--gap-dot). Text that names the place leaves the flag decorative; beside another name, `place` makes
// the flag say it (kit placeLine). Its own part so the terminal (Flag.term.tsx) keeps its own row layout: a terminal
// draws flag emoji wide, in colour or not at all.
import type { ReactElement, ReactNode } from 'react';
import { CountryFlag } from '@kit';

// `| null`: the terminal sibling is typed by this function and draws nothing for a server with no country.
export function Flag({ cc, place, children }: { cc: string | undefined; place?: string | undefined; children?: ReactNode }): ReactElement | null {
  return children === undefined ? <CountryFlag code={cc} place={place} /> : <CountryFlag code={cc} place={place}>{children}</CountryFlag>;
}
