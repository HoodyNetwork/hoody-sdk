// "Stop everything" (?win=menu-stop-agents): one window for every place that offers it. It names what it stops, by computer, with the
// same number as the bar ("6 working"), and afterwards what could not be reached or may still work, each with Try again.
import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { agent, queryClient, routingOf } from '@core';
import { Button, Dialog, Stack } from '@kit';
import { useShutComputers, useShutTitle } from '@kit/data/ShutOut';
import { Rows, ThingRow, type ThingState } from '@kit/look';
import { useStrings } from '@kit/strings';
import { useNow } from '../bar/now/useNow';
import { shownStateOf, useShellData } from '../context';
import { useSilentComputers } from '../menuWork';
import { planOf, type StopPlace } from './plan';
import { createSweep, type PlaceState, type Sweep } from './sweep';
import strings from './strings.en.json';

/** So many names of what may still work; the rest is a number. */
const NAMES_MAX = 2;
/** So many computers where nothing showed as working are named; the rest is a number. */
const IDLE_MAX = 4;
const KINDS = { session: 'kind.session', task: 'kind.task', workflow_run: 'kind.workflow_run', todo_run: 'kind.todo_run', bash_job: 'kind.bash_job', remote_bash_job: 'kind.remote_bash_job', loop: 'kind.loop', gateway_job: 'kind.gateway_job' } as const;

/** On the computer's own server, read again at each call: it can move while the window is open. */
function apiOf(p: StopPlace): agent.StopApi | null {
  const node = () => routingOf(p.id) || p.node;
  if (!node()) return null;
  return agent.stopApi({ project: { id: p.project }, container: { id: p.id, get server_name() { return node(); } } });
}

/** The line of a computer that did not let the Hub in: why, and what follows from it. `plain`: while the reason is not known. */
function KeptOut({ id, name, before, follows, plain }: { id: string; name: string; before: string; follows: string; plain: string }) {
  const title = useShutTitle([{ computer: id, name }]);
  return <>{[before, title ? `${title} ${follows}` : plain].filter(Boolean).join(' · ')}</>;
}

export interface StopEverythingProps {
  onClose: () => void;
  /** Tests give their own. */
  make?: () => Sweep;
}

export function StopEverything({ onClose, make }: StopEverythingProps) {
  const t = useStrings(strings);
  const data = useShellData();
  const { works, needs, counting } = useNow();
  const silent = useSilentComputers();
  const realm = data.realmId || 'all';
  const now = planOf({ hosts: data.chatHosts ?? [], realm, works, needs, silent, here: data.computerId });
  const sweep = useRef<Sweep>(undefined as never);
  sweep.current ??= make ? make() : createSweep(apiOf);
  const said = useSyncExternalStore(sweep.current.subscribe, sweep.current.view);
  // What was pressed for stays what the window tells of; until then it follows what works now.
  const [pressed, setPressed] = useState<{ places: readonly StopPlace[]; realm: string; off: readonly string[] } | null>(null);
  // Neither running nor known to stand still: no agent there can be asked, so nobody can say that nothing works on it.
  const offNow = data.computers.filter((c) => { const s = shownStateOf(c); return s === 'starting' || s === 'failed' || s === 'unknown'; }).map((c) => c.name);
  const off = pressed?.off ?? offNow;
  const places = pressed?.places ?? now;
  const inOne = pressed?.realm ?? realm;
  const realmName = data.realms.find((r) => r.id === inOne)?.name ?? '';
  const count = places.reduce((n, p) => n + p.working.length, 0);
  const shut = useShutComputers(places.map((p) => p.id));

  const states = places.map((p) => said.get(p.id));
  const going = states.some((s) => s?.is === 'stopping');
  const failed = places.filter((p) => { const s = said.get(p.id); return s && s.is !== 'stopping' && s.is !== 'stopped'; });
  const stop = (which: readonly StopPlace[]) => {
    if (!pressed) setPressed({ places: now, realm, off: offNow });
    // The lists tell what works now at once, not at their next turn.
    void sweep.current.run(which).then(() => queryClient.invalidateQueries({ predicate: (q) => { const k = JSON.stringify(q.queryKey); return which.some((p) => k.includes(p.id)); } }));
  };

  const before = (p: StopPlace): ReactNode => {
    const known = [
      ...(p.working.length ? [t('works', { count: p.working.length })] : []),
      ...(p.waiting.length ? [t('waits', { count: p.waiting.length })] : []),
    ].join(' · ');
    if (p.silent && shut.includes(p.id)) return <KeptOut id={p.id} name={p.name} before={known} follows={t('silent.shut')} plain={t('silent')} />;
    return p.silent ? [known, t('silent')].filter(Boolean).join(' · ') : known;
  };
  const leftOf = (s: Extract<PlaceState, { is: 'left' }>) => {
    if (s.more || !s.left.length) return t('left.more');
    const names = [...new Set(s.left.map((x) => (Object.hasOwn(KINDS, x.kind) ? t(KINDS[x.kind as keyof typeof KINDS]) : x.kind)))].slice(0, NAMES_MAX);
    const more = s.left.length - names.length;
    return more > 0 ? t('left.many', { names: names.join(', '), count: more }) : t('left.one', { names: names.join(', ') });
  };
  const after = (p: StopPlace, s: PlaceState): { line: ReactNode; state?: ThingState } => {
    if (s.is === 'stopping') return { line: t('stopping'), state: { tone: 'soon', label: t('stopping') } };
    const n = s.stopped > 0 ? t('stopped', { count: s.stopped }) : '';
    if (s.is === 'stopped') return { line: n || t('stopped.none') };
    const why = s.is === 'silent' ? t('noAnswer') : s.is === 'refused' ? (s.code ? t('refused', { code: s.code }) : t('refusedNoCode')) : leftOf(s);
    // The refusal came from the computer's address, before its agent was asked.
    if (s.is === 'refused' && s.code.startsWith('ACCESS_DENIED') && shut.includes(p.id)) return { line: <KeptOut id={p.id} name={p.name} before={n} follows={t('noAnswer.shut')} plain={why} /> };
    return { line: n ? `${n} · ${why}` : why };
  };

  // A computer where nothing showed as working gets a row only once it has something to say: something did run, or it did not stop.
  const quiet = (p: StopPlace) => { const s = said.get(p.id); return p.idle && (!s || s.is === 'stopping' || (s.is === 'stopped' && s.stopped === 0)); };
  const shown = places.filter((p) => !quiet(p));
  const idle = places.filter((p) => quiet(p) && (!pressed || said.get(p.id)?.is === 'stopped')).map((p) => p.name);
  const idleNames = idle.slice(0, IDLE_MAX).join(', '), idleMore = idle.length - IDLE_MAX;
  const idleLine = !idle.length ? '' : idleMore > 0
    ? t(pressed ? 'idle.doneMore' : 'idle.more', { names: idleNames, count: idleMore }) : t(pressed ? 'idle.done' : 'idle', { names: idleNames });
  const offNames = off.slice(0, IDLE_MAX).join(', '), offMore = off.length - IDLE_MAX;

  const rows = shown.length > 0 && <Rows label={t('computers')}>
    {shown.map((p) => {
      const s = said.get(p.id);
      const says = s ? after(p, s) :{ line: before(p) };
      const bad = failed.includes(p);
      return <ThingRow key={p.id} name={p.name} colour={data.computers.find((c) => c.id === p.id)?.color ?? null}
        line={<span role={s ? 'status' : undefined} data-outcome={s?.is === 'silent' ? 'pending' : undefined}>{says.line}</span>}
        actions={bad ? <Button size="sm" variant="secondary" aria-label={t('againName', { computer: p.name })} onPress={() => stop([p])}>{t('again')}</Button> : undefined} />;
    })}
  </Rows>;

  const nothing = !pressed && places.every((p) => p.idle);
  const asks = !pressed && !nothing;
  return (
    <Dialog isOpen onOpenChange={(open) => { if (!open) onClose(); }} size="lg" tone={asks ? 'danger' : 'default'}
      title={!asks ? t('titleDone') : inOne === 'all' ? t('title') : t('titleRealm', { realm: realmName })}
      busy={going} cancelLabel={asks ? undefined : t('close')}
      {...(asks || going ? { primaryLabel: t('go'), onPrimary: () => stop(now) } : {})}>
      <Stack>
        {/* data-outcome, here and in a silent row: a lost answer is said in this window, so the shell shows no notice for each realm (notices.tsx). */}
        <p role={pressed && !going ? 'status' : undefined} data-outcome={going ? 'pending' : undefined}>
          {pressed ? (going ? t('stopping') : failed.length ? t('partly') : t(off.length ? 'doneAsked' : 'done'))
            : nothing ? t(counting ? 'looking' : 'none')
              : `${count > 0 ? `${t('sum', { count })} ` : ''}${inOne === 'all' ? t('all') : t('realm')}`}
        </p>
        {rows}
        {idleLine && !nothing && <p>{idleLine}</p>}
        {off.length > 0 && <p>{offMore > 0 ? t('off.more', { names: offNames, count: offMore }) : t('off', { names: offNames })}</p>}
        {asks && <p>{t('also')}</p>}
      </Stack>
    </Dialog>
  );
}
