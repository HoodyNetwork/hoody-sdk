// One short sentence for a screen reader when a computer that was starting runs: the page that waited for it changes by
// itself then, and nothing else would say why. Nothing is drawn. The terminal's sibling says nothing (StartedSay.term.tsx).
// The sentence is taken away once it had its time: left standing it would be found later, when the computer may be stopped,
// and the next computer of the same name would change nothing here, so it would go unsaid.
import { useEffect, useState } from 'react';
import { SR_ONLY } from '@kit/controls/SrOnly';
import { useStrings } from '@kit/strings';
import strings from './strings.en.json';

/** How long the sentence stands. */
const SAY_MS = 4_000;

/** Says that these computers run now, once per new `started` list. */
export function StartedSay({ started }: { started: readonly { readonly name?: unknown }[] }) {
  const t = useStrings(strings);
  const [over, setOver] = useState<typeof started | null>(null);
  useEffect(() => {
    if (started.length === 0) return undefined;
    const id = setTimeout(() => setOver(started), SAY_MS);
    return () => clearTimeout(id);
  }, [started]);
  return (
    <span className={SR_ONLY} role="status" aria-live="polite" data-hub-started-say="">
      {over === started ? '' : started.map((c) => t('cr.running.say', { name: typeof c.name === 'string' && c.name ? c.name : t('top.computerUnnamed') })).join(' ')}
    </span>
  );
}
