// A title that is data (a path, a file name, a stored name) beside text of the page. In a right-to-left page its neutral
// signs would take the page's direction: "/srv/data (old)" with its first slash at the far end. There it stands in an
// element of its own: a path always reads from its first slash on, a name goes by its first letter. An element, not marks in
// the text, so a copied path holds nothing a shell does not know. A left-to-right page draws the title as it is.
import type { ReactNode } from 'react';
import { hubDir } from '../lang';

/** What a path starts with ("/srv/data", "~/x", ".env", "../up"). */
const PATH_START = /^[/~.]/;

/** `children`: how the text is drawn when that is more than its letters (its line breaks, a link in it). A text without a
 *  letter (the timer "0 2 * * *") reads from the left. */
export function OwnDirection({ text, children = text }: { text: string; children?: ReactNode }) {
  if (hubDir() !== 'rtl') return <>{children}</>;
  return <bdi dir={PATH_START.test(text) ? 'ltr' : 'auto'}>{children}</bdi>;
}
