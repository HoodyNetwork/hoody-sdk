// Several computers named in one sentence ("cedar, ember and fjord"), each name a ComputerLink. The words between them are the
// language's own. For a sentence of the string table: useStringParts, with this as the part.
import { hubLocale } from '../lang';
import { sentence, startsAs } from '../signGap';
import { ComputerLink, type ComputerLinkProps } from './ComputerLink';

export interface ComputerNamesProps extends Pick<ComputerLinkProps, 'variant' | 'underlined'> {
  computers: readonly { id: string; name: string }[];
  /** Stands as the last of the list for those left out: "3 more". */
  more?: string | undefined;
}

export function ComputerNames({ computers, more, ...look }: ComputerNamesProps) {
  let i = 0;
  // The list is made of places, not of names: two computers can have the same name, and a name can hold a comma.
  const places = [...computers.map((_, n) => String(n)), ...(more ? ['more'] : [])];
  const parts = new Intl.ListFormat(hubLocale(), { type: 'conjunction' }).formatToParts(places);
  return sentence(...parts.map((p) => {
    const c = p.type === 'element' ? computers[i++] : undefined;
    return c ? <ComputerLink key={c.id} name={c.name} id={c.id} dots={false} {...look} /> : p.type === 'element' ? more ?? '' : p.value;
  }));
}
startsAs.set(ComputerNames, ComputerLink);
