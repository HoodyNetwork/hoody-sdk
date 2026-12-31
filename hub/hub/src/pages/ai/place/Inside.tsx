// The screens inside Automations (Workflows, All runs, Loops, TODOs) and Knowledge (Skills, Instructions, Memory) as links under the
// page's title, where the Hub's menu does not list them: on a phone and with a folded menu. Agents is one screen and has none.
import { useIsPhone, usePathname, useSearch, useStrings } from '@kit';
import { hostEnv } from '@core';
import { links } from '../links';
import { usePlacesInMenu } from '../menu/shown';
import { GROUPS, screenOf } from '../parts/Pane.pure';
import pane from '../parts/Pane.strings.en.json';
import runsStrings from '../auto/workflows/Runs.strings.en.json';
import { LinkRow } from './LinkRow';

const placeOf = (path: string) => (path.startsWith('/ai/auto/') ? 'auto' : path.startsWith('/ai/knowledge/') ? 'knowledge' : null);

/** Whether the head has the row: the place that is open has more than one screen, and no menu beside the page lists them. A phone has
 *  no such menu; it says so itself, because usePlacesInMenu takes the menu to be there until it is drawn. */
export function useHasInside(): boolean {
  const inMenu = usePlacesInMenu();
  const phone = useIsPhone();
  // A terminal has no menu that lists them either.
  return placeOf(usePathname()) !== null && (phone || !inMenu || hostEnv().browserPage !== true);
}

export function Inside() {
  const t = useStrings(pane);
  const tr = useStrings(runsStrings);
  const path = usePathname();
  const runs = useSearch().view === 'runs';
  const place = placeOf(path);
  if (!place) return null;
  const open = screenOf(place, path);
  const screens = place === 'knowledge'
    ? GROUPS.knowledge.map((k) => ({ id: k.id as string, href: k.href, label: t(`knowledge.${k.id}` as 'knowledge.skills'), current: open === k.id }))
    : GROUPS.auto.flatMap((k) => {
      const one = { id: k.id as string, href: k.href, label: t(`auto.${k.id}` as 'auto.loops'), current: open === k.id };
      return k.id === 'workflows'
        ? [{ ...one, current: one.current && !runs }, { id: 'runs', href: `${links.workflows}?view=runs`, label: tr('view.runs'), current: one.current && runs }]
        : [one];
    });
  return <LinkRow label={t(`${place}.label` as 'auto.label')} screens={screens} />;
}
