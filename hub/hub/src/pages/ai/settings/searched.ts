// A short list is drawn as plain lines, without a search field. An address with a search in it (a bookmark, a shared
// link) still shows what it asks for: the table with its field.
import { useState } from 'react';

/** True once a search was on, also after it was emptied: a field never leaves while a person types in it. */
export function useSearched(q: string): boolean {
  const [on, setOn] = useState(q !== '');
  if (q !== '' && !on) setOn(true);
  return on || q !== '';
}
