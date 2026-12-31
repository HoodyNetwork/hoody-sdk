import { useGo, useSearchParam, useStrings, type PageViews } from '@kit';
import { links } from '../links';
import pane from '../parts/Pane.strings.en.json';
import runs from './workflows/Runs.strings.en.json';

type Screen = 'workflows' | 'runs' | 'loops' | 'todos';

/** The two workflow views share filters and independent selections on the same route. */
export function useAutomationViews(value: Screen): PageViews<Screen> {
  const t = useStrings(pane);
  const tr = useStrings(runs);
  const go = useGo();
  const [, setView] = useSearchParam('view');
  return {
    label: t('auto.label'),
    value,
    items: [
      { id: 'workflows', label: tr('view.list') },
      { id: 'runs', label: tr('view.runs') },
      { id: 'loops', label: t('auto.loops') },
      { id: 'todos', label: t('auto.todos') },
    ],
    onChange: (id) => {
      if ((value === 'workflows' || value === 'runs') && (id === 'workflows' || id === 'runs')) {
        setView(id === 'runs' ? 'runs' : undefined);
      } else {
        go(id === 'runs' ? `${links.workflows}?view=runs` : links[id]);
      }
    },
  };
}
