// The ways into a computer from beside something that is on it: the places its hover card has (useComputerPlaces), and its programs.
// At most four, as on the card. The place the page is itself is left out, and so is one the theme does not show. What does not fit
// is one press further, on the computer's page and in its menu of actions.
import { computerHref, computerSel, type ComputerShownState } from '@core';
import { shownStateOf, useComputerLight, useShellData, type ShellComputer } from '../../shell/context';
import { usePageLink } from '../../shell/pageLinks';
import type { ComputerLight } from '../data/ComputerRow.pure';
import { placed } from '../layouts/annotate';
import { usePageArrangement } from '../layouts/composed/pageArrangement';
import { useStrings } from '../strings';
import { useComputerPlaces, type ComputerPlace } from './computerThing';
import type { ThingAction } from './Thing';
import strings from './ComputerSide.strings.en.json';

export interface ComputerWay extends ThingAction { id: ComputerPlace['id'] | 'programs' }

/** What the page itself read of a computer's state. */
export type PageState = ComputerShownState | 'attention';

/** The computer as the Hub's list has it, the state to say and the link to its page. The list holds the first hundred: of a later
 *  one the state is what the page read, and its link stands. One that is gone has neither. */
export function useSideComputer(id: string, name: string, read: PageState | undefined): { c: ShellComputer | undefined; state: ComputerLight | undefined; href: string | undefined } {
  const lightOf = useComputerLight();
  const listed = useShellData().computers.find((x) => x.id === id);
  const page = usePageLink('computers');
  const c = listed?.lifecycle === 'gone' ? undefined : listed;
  const known = c !== undefined || (listed === undefined && read !== undefined);
  return {
    c,
    state: lightOf(c ? shownStateOf(c) : known && read !== 'attention' ? read : undefined, id),
    href: known && page ? computerHref(computerSel(c ?? { id, name })) : undefined,
  };
}

const WAYS = 4;

export function useComputerWays(c: ShellComputer | undefined, here?: ComputerWay['id']): readonly ComputerWay[] {
  const t = useStrings(strings);
  const places = useComputerPlaces();
  const theme = usePageArrangement('computers').screen('computers', 'item')?.nested.detail;
  /** Programs took over two of the page's tabs: it stands while the theme names one of them. */
  const shown = (...tabs: string[]) => tabs.some((tab) => placed(theme, `computers.tab-${tab}`));
  if (!c) return [];
  const all: ComputerWay[] = [...places(c)];
  // One that does not run has no programs to show.
  if (all.some((w) => w.id === 'desktop') && shown('programs', 'ports')) all.splice(-1, 0, { id: 'programs', label: t('programs'), sign: 'program', href: `${computerHref(computerSel(c))}&tab=programs` });
  return all.filter((w) => w.id !== here && (w.id !== 'desktop' || shown('desktop'))).slice(0, WAYS);
}
