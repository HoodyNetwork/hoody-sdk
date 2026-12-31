// The fields of an address, shared by Create and Change: which app or script it opens, and its name with "is it free".
import { EXEC_DEFAULT, computerRuntime, defineQuery, errorInfo, hostEnv, scriptListRoute, type Listener, type Target } from '@core';
import { Checkbox, IconButton, InfoTip, Select, NumberTextField, SuggestionActions, TextField, useStrings, type Option } from '@kit';
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { staticPath } from '../../scripts/links';
import { useNameCheck, useSuggestion } from './data';
import { appsOf, opensReading, pickIn, pickedOf, targetOfDraft, type OpensDraft } from './draft';
import { labelOk, pathOk, portReserved, targetReserved, type AddressDomain, type NameReason } from './logic';
import s from './Fields.module.css';
import strings from './strings.en.json';
import { at, type ComputerRow } from './words';

/** The scripts of the computer's first folder, only to offer their paths: a list that can't be read offers none. */
const scriptPaths = defineQuery<unknown, readonly string[], Target | null>(scriptListRoute, {
  input: (target) => ({ index: EXEC_DEFAULT, query: { recursive: true }, ...(target ? { target } : {}) }),
  select: (raw) => {
    const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const list = Array.isArray(raw) ? (raw as unknown[]) : (['scripts', 'entries', 'files', 'items'].map((k) => o[k]).find(Array.isArray) as unknown[] | undefined) ?? [];
    const out = new Set<string>();
    for (const r of list) {
      const p = (r as { path?: unknown } | null)?.path;
      if (typeof p !== 'string') continue;
      const path = staticPath(p.startsWith('default/') ? p : `default/1/${p.replace(/^\/+/, '')}`);
      if (path) out.add(path);
    }
    return [...out].sort();
  },
  staleTime: 30_000,
});
/** The kit holds at most eight suggestions. */
const SCRIPTS_SHOWN = 8;
/** A path as an example: the same in every language. */
const PATH_EXAMPLE = '/hello';

/** The apps that listen on a computer now (read while it runs), and what the draft makes of them. */
export function useApps(computer: ComputerRow | undefined): { apps: readonly Listener[]; reading: boolean } {
  const on = computer?.running === true;
  const q = computerRuntime.use(computer?.id ?? '', { enabled: on });
  const yours = q.data?.yours;
  return { apps: useMemo(() => (on ? appsOf(yours) : []), [on, yours]), reading: on && q.isPending };
}

/** The computer and what the address opens on it: on the web two fields on a line, below each other where there is no room. */
export function OpensPairs({ children }: { children: ReactNode }) {
  return hostEnv().browserPage === true ? <div className={s.pairs}>{children}</div> : <>{children}</>;
}

export function OpensFields({ computer, apps, reading, draft, onChange, shown, isDisabled = false }: {
  computer: ComputerRow | undefined; apps: readonly Listener[]; reading: boolean; draft: OpensDraft; onChange: (d: OpensDraft) => void;
  /** Create or Save was pressed: an empty field says what it needs. */
  shown: boolean;
  isDisabled?: boolean;
}) {
  const t = useStrings(strings);
  const web = hostEnv().browserPage === true;
  const Https = web ? 'div' : Fragment;
  const picked = pickedOf(draft, apps);
  const target: Target | null = computer?.running && computer.project ? { project: { id: computer.project }, container: { id: computer.id, ...(computer.server ? { server_name: computer.server } : {}) } } : null;
  const scripts = scriptPaths.use(target, { enabled: picked === 'script' && target !== null });
  const options: Option[] = [
    ...apps.map((l) => ({
      value: String(l.port), label: l.program ? t('opens.app', { app: l.program, port: l.port }) : t('opens.port', { port: l.port }), group: t('f.running'),
      // Listed with why, not left out: the person sees their app running and has to move it to another port.
      ...(portReserved(l.port) ? { isDisabled: true, description: t('f.portReserved') } : {}),
    })),
    { value: 'port', label: t('f.byPort'), group: t('f.else') },
    { value: 'script', label: t('f.script'), group: t('f.else') },
  ];
  // While the computer's apps are read, a port that may be one of them is not called a typed one yet.
  const waiting = opensReading(draft, reading);
  const opens = targetOfDraft(draft, apps);
  const bad = opens === null;
  const reserved = targetReserved(opens) ? t('refusal.ADDRESS_PORT_RESERVED') : undefined;
  return (
    <>
      <Select
        label={t('f.opens')}
        options={options}
        value={waiting ? undefined : picked}
        onChange={(pick) => onChange(pickIn(draft, pick))}
        isDisabled={isDisabled || waiting}
        errorMessage={waiting || picked === 'port' ? undefined : reserved}
      />
      {picked === 'port' && !waiting ? (
        <NumberTextField
          label={t('f.port')}
          isDisabled={isDisabled}
          minValue={1}
          maxValue={65535}
          value={draft.port}
          onChange={(v) => onChange({ ...draft, pick: 'port', port: v })}
          errorMessage={bad && (draft.port !== '' || shown) ? t('f.portRule') : reserved}
        />
      ) : null}
      {picked === 'script' ? (
        <>
          <TextField
            label={t('f.path')}
            placeholder={PATH_EXAMPLE}
            mono
            isDisabled={isDisabled}
            value={draft.path}
            onChange={(v) => onChange({ ...draft, path: v.trim() })}
            errorMessage={bad && (draft.path !== '' || shown) ? t('f.pathRule') : undefined}
          />
          <SuggestionActions label={t('f.scripts', { name: computer?.name || t('computer.this') })} actions={(isDisabled ? [] : scripts.data ?? []).filter(pathOk).slice(0, SCRIPTS_SHOWN).map((p) => ({ id: `script-${p}`, label: p, literal: true, onPress: () => onChange({ ...draft, path: p }) }))} />
        </>
      ) : (
        <Https {...(web ? { className: s.https } : {})}>
          <Checkbox label={t('f.https')} isDisabled={isDisabled} isSelected={draft.https} onChange={(https) => onChange({ ...draft, https })} />
          {web ? <InfoTip text={t('f.httpsTip')} subject={t('f.https')} /> : null}
        </Https>
      )}
    </>
  );
}

/** Where a name stands: nothing or too little typed yet, being checked, not checked (the read failed), wrong in its shape,
 *  refused by the check, free, free as one taken back, a new name while none is left, or no new name on this domain for now
 *  (the check or Random name was refused). */
export type NameStands = 'empty' | 'checking' | 'unread' | 'shape' | 'refused' | 'free' | 'back' | 'noNew' | 'closed';
/** The refusals of a check or a random name that say more than "couldn't check it" (each has a refusal.<CODE> sentence). */
const CLOSED = ['ADDRESS_DOMAIN_FULL', 'ADDRESS_DOMAIN_UNAVAILABLE', 'ADDRESS_NAME_GENERATION_FAILED'] as const;
type Closed = (typeof CLOSED)[number];
const closedBy = (error: unknown): Closed | null => (error ? CLOSED.find((c) => c === errorInfo(error).code) ?? null : null);
export interface NameState {
  readonly domain: string;
  readonly label: string;
  /** Still the suggested name: nothing typed. */
  readonly untouched: boolean;
  readonly stands: NameStands;
  readonly reason: NameReason | 'other' | null;
  /** When a new name is possible again (stands noNew). */
  readonly nameAt: string | null;
  /** What was refused (stands closed). */
  readonly closed: Closed | null;
  setLabel(v: string): void;
  setDomain(v: string): void;
  another(): void;
}
const SENDABLE: ReadonlySet<NameStands> = new Set(['free', 'back', 'unread']);
export const nameReady = (n: NameState): boolean => SENDABLE.has(n.stands);

/** The delay between the last key and the check: the API takes a few checks a minute. */
const TYPING_MS = 500;

/** A name to create: a random one to start with, checked at once as it is typed. */
export function useName(domains: readonly AddressDomain[], nameAt: string | null): NameState {
  const usable = domains.filter((d) => d.usable);
  const [pickedDomain, setDomain] = useState<string | null>(null);
  const domain = usable.some((d) => d.name === pickedDomain) ? pickedDomain! : usable[0]?.name ?? '';
  const [turn, setTurn] = useState(0);
  // null: the suggested name stands.
  const [typed, setTyped] = useState<string | null>(null);
  // Core keeps suggestions between openings: the first of this form is always a new one.
  const [opened] = useState(() => Date.now());
  const suggestion = useSuggestion(domain && typed === null ? { domain, turn: opened + turn } : null);
  const suggested = typed === null && suggestion.data?.domain === domain ? suggestion.data.label : '';
  const label = typed ?? suggested;
  // Checked once the person stops typing.
  const [asked, setAsked] = useState('');
  useEffect(() => {
    if (typed === null || !labelOk(typed)) return undefined;
    const timer = setTimeout(() => setAsked(typed), TYPING_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  const wants = typed !== null && labelOk(typed) && domain !== '';
  const check = useNameCheck(wants && asked === typed ? { label: typed, domain } : null);
  const got = wants && asked === typed && check.data?.label === typed && check.data.domain === domain ? check.data : undefined;
  const free = nameAt ? 'noNew' : 'free';
  // No suggestion, whatever the reason, is said: the field would only be empty. A typed name leaves this.
  const closed = typed === null ? (suggested === '' && !suggestion.isFetching && suggestion.error ? closedBy(suggestion.error) ?? 'ADDRESS_NAME_GENERATION_FAILED' : null) :wants && asked === typed && !got ? closedBy(check.error) : null;
  const stands = ((): NameStands => {
    if (closed) return 'closed';
    if (typed === null) return suggestion.isFetching ? 'checking' : suggested === '' ? 'empty' : free;
    // A name still being typed is not wrong yet.
    if (typed === '' || (typed.length < 6 && /^[a-z][a-z0-9-]*$/.test(typed))) return 'empty';
    if (!labelOk(typed)) return 'shape';
    // Without a domain that takes it there is nothing to ask: the form says elsewhere why none can be made.
    if (domain === '') return 'empty';
    if (!got) return check.isError ? 'unread' : 'checking';
    if (!got.available) return got.reason === 'invalid' ? 'shape' : 'refused';
    return got.reason === 'yours_deleted' ? 'back' : free;
  })();
  return {
    domain, label, untouched: typed === null, stands, reason: got?.reason ?? null, nameAt, closed,
    setLabel: (v) => setTyped(v.trim().toLowerCase()),
    setDomain,
    another: () => { setTyped(null); setTurn((n) => n + 1); },
  };
}

export function NameFields({ name, domains, shown }: { name: NameState; domains: readonly AddressDomain[]; shown: boolean }) {
  const t = useStrings(strings);
  const usable = domains.filter((d) => d.usable);
  const host = `${name.label}.${name.domain}`;
  const { stands, reason } = name;
  // On the web a name and its domain share one line, read together as the address.
  const pair = usable.length > 1 && hostEnv().browserPage === true;
  const Line = pair ? 'div' : Fragment;
  return (
    <Line {...(pair ? { className: s.pair } : {})}>
      <TextField
        label={t('f.name')}
        value={name.label}
        onChange={name.setLabel}
        autoComplete="off"
        spellCheck="false"
        // One line under the field in every state (an error takes the description's place), so the form never jumps.
        description={stands === 'shape' || stands === 'noNew' || stands === 'closed' || stands === 'refused' || (stands === 'empty' && shown) ? undefined : stands === 'checking' ? t('name.checking') : stands === 'free' ? t('name.free', { host }) : stands === 'back' ? t('name.back', { host }) : stands === 'unread' ? t('name.unread') : t('f.nameRule')}
        errorMessage={
          stands === 'shape' || (stands === 'empty' && shown) ? t('f.nameRule')
            : stands === 'noNew' ? t('limit.noNames', { at: at(name.nameAt ?? '') })
              : stands === 'closed' && name.closed ? t(`refusal.${name.closed}`)
                : stands !== 'refused' ? undefined
                  : t(reason === 'taken' || reason === 'yours' || reason === 'frozen' ? `name.${reason}` : 'name.reserved')
        }
        suffix={<IconButton icon="reload" size="sm" variant="ghost" label={t('f.random')} onPress={name.another} />}
      />
      {usable.length > 1 ? <Select label={t('f.domain')} options={usable.map((d) => ({ value: d.name, label: d.name }))} value={name.domain} onChange={name.setDomain} /> : null}
    </Line>
  );
}
