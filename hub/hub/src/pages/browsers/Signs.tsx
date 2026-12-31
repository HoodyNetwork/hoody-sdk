// What kind of browser it is, at the end of its title's line, on every place alike: its maker's sign, a key where its sign-ins are
// kept, how many tabs, and the proxy it goes through. Only what the browser itself has said, and nothing where there is nothing to
// say. How it looks and opens is the kit's (SignLine).
import { useStrings, formatDateTime, formatElapsed, ComputerMark, CountryFlag, SignLine, useShellData, type HoverFact, type HoverState } from '@kit';
import { usePagesOf } from '@kit/pick';
import chromium from './art/chromium.svg';
import firefox from './art/firefox.svg';
import { useDoing, useTitle } from './farm';
import { doingOf, proxyOf, type Address, type Doing, type Item } from './logic';
import { useVia } from './Via';
import strings from './strings.en.json';

const MARKS = { chromium, firefox } as const;

const TONE: Readonly<Record<Doing, HoverState['tone']>> = { waits: 'wait', failed: 'bad', works: 'on', free: 'off', off: 'off' };

type Seen = Address & Pick<Item, 'available' | 'entry'>;

/** Everything known about one running browser, the most useful first. */
function useFacts() {
  const t = useStrings(strings);
  const { computers } = useShellData();
  const pages = usePagesOf();
  return (row: Seen): (HoverFact | null)[] => {
    const { entry } = row, session = entry?.session;
    if (!entry || !session) return [];
    const proxy = proxyOf(row);
    const engine = session.engine && t(session.engine);
    const on = computers.find((c) => c.id === row.computer.id);
    return [
      engine ? { label: t('fact.browser'), value: entry.version ? `${engine} ${entry.version}` : engine, sign: 'web' } : null,
      { label: t('fact.proxy'), value: proxy === null ? t('fact.noProxy') : proxy === undefined ? t('fact.unknown') : proxy.at || t('fact.hidden'), sign: 'tunnel', isAddress: !!proxy?.at },
      { label: t('computer'), value: <CountryFlag code={on?.flag}>{row.computer.name}</CountryFlag>, href: pages.computer(row.computer), sign: on?.color ? <ComputerMark color={on.color} /> : 'computer' },
      entry.checkpoint === undefined ? null : { label: t('signinsTile'), value: t(entry.checkpoint ? 'savedShort' : 'temporaryShort'), sign: 'key' },
      { label: t('tabs'), value: session.count, sign: 'window' },
      session.seconds === null || !entry.checked ? null : { label: t('fact.since'), value: formatDateTime(entry.checked - session.seconds * 1000), note: formatElapsed(session.seconds), sign: 'clock' },
    ];
  };
}

/** `slim`: the maker's sign and the proxy's alone (a small tile, a narrow head); the words are on the card. `row`: all in one line,
 *  where they stand under a title instead of beside it. */
export function Signs({ at, slim = false, row = false }: { at: Seen; slim?: boolean; row?: boolean }) {
  const t = useStrings(strings);
  const via = useVia()(at);
  const facts = useFacts();
  const doing = useDoing();
  const name = useTitle()(at);
  const { entry } = at, session = entry?.session;
  if (!at.available || !entry || entry.error || entry.hold || session?.state !== 'running' || !session.engine) return null;
  const engine = session.engine;
  const tabs = t('tabCount', { count: session.count });
  // Said in full for a reader: the signs have no words of their own.
  const words = [t(engine), via?.words, tabs, entry.checkpoint && t('savedShort')].filter(Boolean).join(', ');
  return <SignLine title={name} label={t('fact.about', { name })} valueLabel={words} rows={() => facts(at)} state={{ tone: TONE[doingOf(at)], label: doing(at).words }} icon={MARKS[engine]}
    meta={session.count > 1 && tabs} hasKey={!!entry.checkpoint} wayLabel={via?.short} isWayKnown={!!via?.known} isSlim={slim} isRow={row} />;
}
