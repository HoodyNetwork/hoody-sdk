// Cards in the terminal: under each other, each as wide as the page. Nothing is measured, so a page that asks for the room gets
// none and leaves its columns out. The empty cards of a waiting page are a drawing of the web; here they are left out.
import { useRef } from 'react';
import type * as Web from './CardRows';

export type { CardRowsProps, Room } from './CardRows';

/** Terminal useRoom — never measured. */
export const useRoom: typeof Web.useRoom = <E extends HTMLElement>() => [useRef<E>(null), undefined];

/** Terminal CardRows — the page's own cards as one list. */
export const CardRows: typeof Web.CardRows = ({ label, waiting, children }) => (waiting ? <></> : <ul aria-label={label}>{children}</ul>);
