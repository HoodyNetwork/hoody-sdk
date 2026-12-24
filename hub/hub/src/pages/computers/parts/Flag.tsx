
// A server's country as its flag: the kit CountryFlag (the Hub's one flag size; named by the code when it stands
// alone). With children it is the kit's flag beside its text (CountryFlag with text: --gap-dot, the flag decorative,
// the text naming the place). Its own part so the terminal (Flag.term.tsx) keeps its own row layout: a terminal draws
// flag emoji wide, in colour or not at all.
import type { ReactElement, ReactNode } from 'react';
import { CountryFlag } from '@kit';

// `| null`: the terminal sibling is typed by this function and draws nothing for a server with no country.
export function Flag({ cc, children }: { cc: string | undefined; children?: ReactNode }): ReactElement | null {
  return children === undefined ? <CountryFlag code={cc} /> : <CountryFlag code={cc}>{children}</CountryFlag>;
}
