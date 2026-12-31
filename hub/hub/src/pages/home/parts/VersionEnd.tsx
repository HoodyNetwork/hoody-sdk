// What a line "Restart atlas to update it" has at its end: the restart with its question, or for several the window where they are ticked,
// and Later. The same on the overview, on the other screens of Home and in the terminal.
import { Button, LinkButton, RowNote, useRestartComputer, useStrings, type RestartSays } from '@kit';
import { laterVersion } from '@core';
import strings from '@kit/states/RestartComputer.strings.en.json';
import spoken from './versionEnd.strings.en.json';
import type { NewVersion } from '../logic';
import { usePageTarget } from './usePageTarget';

/** The Computers page with its window for several restarts open (pages/computers/parts/VersionUpdates.tsx). */
const WINDOW = '/computers?win=version-restart';

/** The restart of one of them, as its line says and offers it. */
export function useVersionRestart(v: NewVersion): RestartSays {
  return useRestartComputer({ computer: v, target: v.target, look: 'line', ...(v.fact.programs ? { newest: v.fact.programs.newest } : {}) });
}

export function Later({ of, name }: { of: readonly NewVersion[]; /** The line it belongs to, for who hears the page. */ name: string }) {
  const t = useStrings(strings);
  const say = useStrings(spoken);
  return <Button variant="ghost" size="xs" aria-label={say('later', { name })} onPress={() => { for (const v of of) laterVersion(v.fact); }}>{t('version.later')}</Button>;
}

export function VersionsEnd({ of, name }: { of: readonly NewVersion[]; name: string }) {
  const t = useStrings(strings);
  const say = useStrings(spoken);
  const window = usePageTarget('computers', WINDOW);
  return <><Later of={of} name={name} />{window && <LinkButton variant="secondary" size="xs" href={window.href} aria-label={say('restart', { name })}>{t('ask.go')}</LinkButton>}</>;
}

function OneEnd({ of, name }: { of: NewVersion; name: string }) {
  const says = useVersionRestart(of);
  // Why it waits, or how it ended: beside Cancel or Check again there are no other words for it here.
  const why = says.cancels ? says.before : says.at === 'ended' ? says.line : null;
  return <>{says.at === 'ask' && <Later of={[of]} name={name} />}{why && <RowNote>{why}</RowNote>}{says.action}</>;
}

export function VersionEnd({ of, name }: { of: readonly NewVersion[]; name: string }) {
  const [one, two] = of;
  return one && !two ? <OneEnd key={one.id} of={one} name={name} /> : <VersionsEnd of={of} name={name} />;
}
