// Who can open a link into a computer, from the computer's own access rules. Every link stays under them: a program's address,
// a short or custom address, a script's link, a shared folder, a broadcast. Only a Bot's own address does not (pages/bots).
// Loaded when a sentence is wanted (index.ts): what it needs of access.logic.ts is large.
import { modeOf, sitesIn, type AccessMode } from '../parts/access.logic';

export { modeOf };

export type LinkCan = 'anyone' | 'some' | 'own' | 'nobody';

/** What a link opens: `kit`, one of Hoody's own programs (Files, a script, a broadcast ...); a number, an app on that port
 *  (`https`: one that speaks https itself, which has rules of its own); null, an app whose port is not known here. Single
 *  ports can stay open beside a choice that closes the rest. */
export type LinkTo = 'kit' | number | { readonly https: number } | null;

export function linkCan(m: AccessMode, to: LinkTo): LinkCan {
  const sites = sitesIn(m);
  if (to !== null && to !== 'kit') {
    const [program, port] = typeof to === 'number' ? ['http', to] as const : ['https', to.https] as const;
    if (sites.some((x) => x.program === program && port >= x.port && port <= (x.to ?? x.port))) return 'anyone';
  }
  if (m.kind === 'anyone') return 'anyone';
  // `open`: people were added, and everybody else is still let in.
  if (m.kind === 'people' && m.open) return 'anyone';
  // Rules this page cannot sum up, or a port that may be one of the open ones: no promise either way.
  if (m.kind === 'advanced' || (to === null && sites.length > 0)) return 'own';
  return m.kind === 'private' ? 'nobody' : 'some';
}
