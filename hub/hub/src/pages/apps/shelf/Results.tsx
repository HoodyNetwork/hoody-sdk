// What the words in the field found: the agents and apps by name, the programs of every place the computer looks in, and
// the GitHub library beside them. A pasted GitHub address is its own answer. Nothing opens from here: a row leads to the
// app's view, where the one button is.
import { Button, LinkButton, useGo, useStrings, matchesSearch } from '@kit';
import { Area, Areas, Rows, StateWord, ThingRow } from '@kit/look';
import { useEffect, useMemo, useState } from 'react';
import { links } from '../links.pure';
import { useCatalog, useFind } from '../data';
import { readInput, searchLibrary } from '../github/library';
import type { LibraryState } from '../github/Library.pure';
import { keyFor } from '../github/ready';
import { findOutcome } from '../launch/findOutcome';
import { openable } from '../launch/pick';
import { FIND_MIN, findView, type FindSource, type Item } from '../logic';
import { sourceWord } from '../parts/words';
import appStrings from '../strings.en.json';
import { AppLogo } from './AppLogo';
import strings from './strings.en.json';
import { appHref, isWorded, type Thing } from './things';
import s from './shelf.module.css';

const PAUSE_MS = 300;
const FIRST = 10;

/** The results pressed in this visit, by name: an address names only the app, never what a search answered. */
const kept = new Map<string, Item>();
export const keptResult = (name: string): Item | undefined => kept.get(name);

export function Results({ q, things, library, computer }: { q: string; things: readonly Thing[]; library: LibraryState; computer: string }) {
  const t = useStrings(strings);
  const ta = useStrings(appStrings);
  const go = useGo();
  const [sent, setSent] = useState(q);
  const [all, setAll] = useState(false);
  const [cap, setCap] = useState(FIRST);
  useEffect(() => { setCap(FIRST); const id = setTimeout(() => setSent(q), PAUSE_MS); return () => clearTimeout(id); }, [q]);
  const input = readInput(q);
  const typed = input.kind === 'words' ? input.q : '';
  const words = input.kind === 'words' ? sent : '';
  const catalog = useCatalog(words);
  const { find, retry } = useFind(words);
  const fv = useMemo(() => findView(typed, catalog.data ?? [], find ?? {}, { all, pending: catalog.isPending }), [typed, catalog.data, catalog.isPending, find, all]);
  const lib = library.kind === 'ready' ? library.lib : null;
  const programs = useMemo(() => (lib && typed ? searchLibrary(lib, typed).slice(0, 8) : []), [lib, typed]);
  const agents = typed ? things.filter((x) => x.agent && matchesSearch([x.name, x.agent.exe], typed)) : [];
  const names = (kinds: readonly FindSource[]) => kinds.map((k) => (k === 'system' ? computer : sourceWord(ta, k, computer))).join(', ');

  if (input.kind === 'badAddress') return <Area title={t('found.badTitle')} sign="lens"><p className={s.quiet}>{t('found.badWhy')}</p></Area>;
  if (input.kind === 'address') {
    const key = keyFor(input.repo, lib);
    const known = lib?.programs.find((p) => p.id === key);
    return (
      <Area title={t('found.repo')} sign="lens">
        <Rows>
          <ThingRow name={known?.name ?? `${input.repo.owner}/${input.repo.name}`} line={known?.tagline ?? t('found.repoLine')} mark={<AppLogo names={known ? [known.id, known.name] : ['github', input.repo.name]} size={24} />} href={appHref.github(key)} />
        </Rows>
      </Area>
    );
  }

  const outcome = findOutcome({ q, sent, searched: !!find, catalog: { failed: !!catalog.error, pending: catalog.isPending }, sources: fv.statuses });
  const looking = outcome === 'looking';
  const quiet = fv.statuses.filter((x) => x.state === 'failed').map((x) => x.source);
  const still = fv.statuses.filter((x) => x.state === 'searching').map((x) => x.source);
  const slow = fv.statuses.filter((x) => x.state === 'warming').map((x) => x.source);
  const list = fv.list;
  const nothing = list.length + agents.length === 0;
  const press = (i: Item) => {
    if (i.type === 'starter') return go(appHref.thing({ key: i.id }));
    kept.set(i.name, i);
    go(appHref.found(i.name));
  };
  const state = (i: Item) =>
    !i.runnable ? { tone: 'off' as const, label: t('found.notApp') }
      : i.unsure ? { tone: 'off' as const, label: t('found.maybe') }
        : i.installed ? { tone: 'on' as const, label: t('found.here') }
          : !i.ready && i.type === 'starter' ? { tone: 'off' as const, label: t('unavailable', { computer: computer || t('computer.this') }) } : undefined;
  const foot = (
    <>
      <span role="status" /* reason: the search's own progress, one line */>
        {outcome === 'short' ? t('found.short')
          : looking && still.length === 0 ? t('found.looking', { computer })
            : still.length ? (still.length > 2 ? t('found.stillMany', { count: still.length }) : t('found.still', { places: names(still) }))
              : quiet.length ? t('found.quiet', { places: names(quiet), count: quiet.length })
                : slow.length ? t('found.slow', { places: names(slow) }) : t('found.done', { computer })}
      </span>
      {quiet.length || slow.length ? <Button size="sm" chip={false} onPress={() => retry(quiet.length ? quiet : slow)}>{t('found.again')}</Button> : null}
      {catalog.error ? <Button size="sm" chip={false} onPress={() => void catalog.refetch()}>{t('found.again')}</Button> : null}
      {fv.hidden > 0 || all ? <Button size="sm" variant="ghost" onPress={() => setAll(!all)}>{all ? t('found.hide') : t('found.showHidden', { count: fv.hidden })}</Button> : null}
    </>
  );
  return (
    <Areas split="2-1">
      <Area title={t('found')} sign="lens" count={nothing ? null : list.length + agents.length} foot={foot}>
        {nothing ? (looking ? <div className={s.waiting}><i /><i /><i /></div> : (
          <div className={s.nothing}>
            <h3>{t('found.none', { q: typed })}</h3>
            <p>{outcome === 'short' ? t('found.short') : t('found.noneWhy')}</p>
            <p className={s.quiet}>{t('command')} <LinkButton size="sm" href={links.run('command')}>{t('command.go')}</LinkButton></p>
          </div>
        )) : (
          <>
            <Rows label={t('found')}>
              {agents.map((x) => <ThingRow key={x.key} name={x.name} line={t('what.agent')} mark={<AppLogo names={[x.agent?.id]} size={24} />} href={appHref.thing(x)} />)}
              {list.slice(0, cap).map((i) => {
                const st = state(i);
                return (
                  <ThingRow key={`${i.type}:${i.id}`} name={i.name} mark={<AppLogo names={[i.type === 'starter' ? i.id : undefined, i.name]} size={24} />}
                    line={i.type === 'starter' && isWorded(i.id) ? t(`what.${i.id}`) : i.description || i.detail || undefined}
                    end={st ? <StateWord {...st} label={<span className={s.resultState}>{st.label}</span>} /> : <span className={s.from}>{i.type === 'starter' ? t('found.tested') : sourceWord(ta, i.provider, computer)}</span>}
                    {...(openable(i) || i.type === 'starter' ? { onPress: () => press(i) } : {})} />
                );
              })}
            </Rows>
            {list.length > cap ? <div><Button size="sm" chip={false} onPress={() => setCap(cap + 40)}>{t('found.more', { count: Math.min(40, list.length - cap) })}</Button></div> : null}
          </>
        )}
      </Area>
      <Area title={t('found.github')} sign="terminal" count={programs.length || null}>
        {programs.length ? (
          <Rows label={t('found.github')}>
            {programs.map((p) => <ThingRow key={p.id} name={p.name} line={p.tagline} mark={<AppLogo names={[p.id, p.name]} size={24} />} href={appHref.github(p.id)} />)}
          </Rows>
        ) : <p className={s.quiet}>{typed.length < FIND_MIN ? t('found.short') : t('found.githubNone')}</p>}
      </Area>
    </Areas>
  );
}
