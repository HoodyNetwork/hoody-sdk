// Under the accounts: the way to every other provider this computer knows. A few marks, all of them by number (the list is a page of the
// connect window, AllProviders below), and the person's own endpoint, which is always there, also while the list cannot be read.
import { Band, Button, EmptyState, Icon, ProviderMark, Skeleton, useStrings } from '@kit';
import chooserStrings from '@kit/pickers/ModelChooser.strings.en.json';
import { stateWords } from '@kit/pickers/ProviderDirectory';
import { ProviderFinder } from '@kit/pickers/ProviderFinder';
import finderStrings from '@kit/pickers/ProviderFinder.strings.en.json';
import { useId, useMemo, type ReactNode } from 'react';
import calmStrings from '../calm.strings.en.json';
import { tk } from '../logic';
import { useAi } from '../parts/ctx';
import { otherProviders } from './otherProviders';
import s from './more.module.css';

/** So many marks stand on the page. */
const SHOWN = 8;

export function MoreProviders() {
  const c = useStrings(calmStrings);
  const { m, connect } = useAi();
  const id = useId();
  const list = useMemo(() => otherProviders(m), [m]);
  const n = list?.all.length ?? 0;
  const few = list?.known.slice(0, SHOWN) ?? [];
  const pick = (key: string, mark: ReactNode, name: string, spoken: string, onPress: () => void) => (
    <li key={key}>
      <button type="button" className={s.pick} aria-label={spoken} onClick={onPress}>
        <span className={s.mark} aria-hidden="true">{mark}</span>
        <span className={s.name}>{name}</span>
      </button>
    </li>
  );
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className={s.title}>{c('more.title')}</h3>
      <ul className={s.picks} aria-labelledby={id}>
        {few.map((p) => {
          const name = p.label || tk('name.provider');
          return pick(p.id, <ProviderMark id={p.id} name={name} size="md" />, name, c('more.connect', { name }), () => connect(p.id));
        })}
        {/* Only where the list holds more than the marks beside it. */}
        {n > few.length && pick('all', <Icon name="search" />, c('more.all', { n }), c('more.allSpoken', { n }), () => connect(undefined, { all: true }))}
        {pick('endpoint', <Icon name="link" />, c('more.endpoint'), c('more.endpoint'), () => connect(undefined, { endpoint: true }))}
      </ul>
    </section>
  );
}

/** The list in the connect window: search, the connected ones on top, then the rest by name or by number of models. */
export function AllProviders({ query, onQuery, onPick, onEndpoint, loading, onRetry, claude, google }: { /** Claude and Google can be signed in to on this computer. */ claude: boolean; google: boolean; query: string; onQuery: (query: string) => void; onPick: (id: string) => void; onEndpoint: () => void; loading: boolean; onRetry: () => void }) {
  const c = useStrings(calmStrings);
  const t = useStrings(chooserStrings);
  const f = useStrings(finderStrings);
  const { m } = useAi();
  const list = useMemo(() => otherProviders(m), [m]);
  if (!list) return loading ? <Skeleton variant="rows" rows={6} /> : <EmptyState size="sm" icon="warn" title={f('unread')} action={<Button variant="secondary" onPress={onRetry}>{f('retry')}</Button>} />;
  return (
    <>
      {/* A failed refresh keeps the last answer, and says so. */}
      {m.bundle.refreshFailed && <Band tone="warn" size="table" actions={<Button variant="secondary" size="sm" onPress={onRetry}>{f('retry')}</Button>}>{c('list.old')}</Band>}
      <ProviderFinder list={list} query={query} onQuery={onQuery} how={(p) => stateWords(t, list.cat, p, claude, google)} providerWord={tk('name.provider')} idOf={(id) => `connect-all-${id}`} onPick={onPick} onEndpoint={onEndpoint} />
    </>
  );
}
