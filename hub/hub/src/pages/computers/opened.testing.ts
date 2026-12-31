// For tests: the content of an opened computer, whichever of its places is open (Overview, Desktop, Access, ...). It is a region named
// after that place (parts/wall/Opened.tsx). A place may hold regions of its own, so the outer one is told by its mark.
import { screen, waitFor } from '@app/testing';

/** The open place's content now. `hidden`: also while a window over the page hides it from assistive technology. */
export function openedPlace(o: { hidden?: boolean } = {}): HTMLElement {
  const found = screen.queryAllByRole('region', o).find((x) => x.hasAttribute('data-head-main'));
  if (!found) throw new Error('no place of an opened computer is shown');
  return found;
}

/** The open place's content once it shows. A file's first render pays the page's cold start: give it 30 s. */
export const findOpenedPlace = (wait: { timeout: number } = { timeout: 8000 }): Promise<HTMLElement> => waitFor(() => openedPlace(), wait);
