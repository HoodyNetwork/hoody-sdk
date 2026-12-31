// Jump to's questions of the overview that the view does not draw now (manifest searchHide; the shell loads this, never
// the page). Without a server the page is the one about Bots, agents and the plans (view.tsx WithoutServer), which has no
// questions; neither has the overview in a terminal, but for the one a setup step links to by itself. The page and its
// commands stay. While the computers or the setup are read, or could not be read, nothing is left out on the web.
import { hostEnv, useCan, useSetupState, type SetupState } from '@core';
import { noServerYet, serverStep, useShellData, type SearchHide } from '@kit';

/** The setup says that the account has no server and none on its way. Most states do not say whether another realm holds a
 *  computer: the page asks the account's list for that, the search does not, and leaves the questions out. */
export function noServerIn(setup: SetupState | undefined): boolean {
  if (!setup || setup.accountComputers === true) return false;
  // A free server that can be claimed at once: the kit names no step for it.
  if (setup.kind === 'empty') return setup.freeSetup === true || setup.noServer === true;
  return noServerYet(serverStep(setup) ?? undefined);
}

/** What the overview leaves out; null: it draws every place. */
export function homeHide(s: { web: boolean; noServer: boolean }): SearchHide | null {
  return s.web && !s.noServer ? null : { hide: ['#faq-'] };
}

export default function useHomeSearchHide(): SearchHide | null {
  const { computers, computersRead } = useShellData();
  const empty = useCan('account') && !computersRead && !computers.length;
  const setup = useSetupState({ enabled: empty }).data;
  return homeHide({ web: hostEnv().browserPage === true, noServer: empty && noServerIn(setup) });
}
