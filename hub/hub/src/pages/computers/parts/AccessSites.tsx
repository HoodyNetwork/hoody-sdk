// "Also open to everyone": the websites and ports that stay open beside a choice that closes the rest, as a short list under
// the choice (a computer's Permissions tab and a project's access rules), the panel that adds one, and the plain rows that
// say who can open what (WhoList), used for rules made elsewhere and for before and after.
//
// Nothing is sent from here: a change of the list is the page's own unsaved edit, and Save asks first like any other.
// "Add a website or port" offers what this computer has: its own web programs, and the ports its aliases and free
// addresses point to, by name; a port can always be typed. A project has no computer of its own, so there only a port is typed.
import { type AccessMode, type AccessRules, allFor, counted, getsIn, type Grant, isPlain, letsIn, matchesNobody, OTHER, otherAccounts, shownRange, sitesIn } from './access.logic';
import { KEY_PREFIX, PERSON_PREFIX, personName } from './access.picked';
import { coversSite, EVERYONE_RANGE, parsePort, type Site, type SiteInfo, siteInfo, siteKey, siteOffers, sitePorts, SITES_MAX, type SiteSources } from './access.sites';
import { aliasAtPort, portAddress, programName, routingNode, spanOf } from '@core';
import { AnatomySection, byLocale, Drawer, focusSection, type IconName, ItemList, type PixelSignName, RowNote, Stack, SubSection, TextButton, NumberTextField, useStrings } from '@kit';
import { useWindowRequest } from './DetailView.windows';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNamedAddresses } from '../../domains/links';
import { useAccessLock, useAccessSeen, useAliases, useRuntime } from '../data';
import { ACCESS_PROGRAMS, type AccessProgram, bucket, maskUrl, SLUG } from '../logic';
import type { Computer } from '../types';
import pageStrings from '../strings.en.json';
import { type WhoRow, WhoTable, type WhoThing } from './WhoTable';
import strings from './AccessDrawer.strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;

/** What the page knows of the websites of one computer. */
export interface SitesKnown {
  computerName?: string;
  sources: SiteSources;
  /** The address of a port nothing else names. */
  urlOf: (s: Site) => string;
  /** Some of it is still being read, or could not be read. */
  reading: boolean;
  unread: boolean;
  /** Nothing listens on the port: only once the computer's own list of ports was read, never a guess. */
  idle: (s: Site) => boolean;
}
const NOTHING: SiteSources = { listeners: [], aliases: [], addresses: [] };
/** A project: no computer to look at, so nothing is offered and nothing is named. */
export const NO_SITES_KNOWN: SitesKnown = { sources: NOTHING, urlOf: () => '', reading: false, unread: false, idle: () => false };

/** Reads what a computer has to offer: its programs with their ports (while it runs), its aliases and its free addresses. */
export function useSitesKnown(c: Computer, enabled: boolean): SitesKnown {
  const running = bucket(c.status) === 'running';
  const runtime = useRuntime(c.id, enabled && running);
  const aliases = useAliases(enabled ? c.id : undefined);
  const named = useNamedAddresses({ computer: c.id, project: c.project_id });
  const node = routingNode(c);
  const yours = runtime.data?.yours;
  const system = runtime.data?.system;
  const runtimeFailed = runtime.isError;
  const rows = aliases.data;
  return useMemo(() => ({
    computerName: c.name,
    sources: {
      listeners: yours ?? [],
      aliases: (rows ?? []).filter(aliasAtPort).map((a) => ({ name: a.name, url: a.url, port: a.port, program: a.program === 'https' ? 'https' as const : 'http' as const })),
      addresses: named.is === 'some' ? named.rows.flatMap((a) => (a.target.protocol === 'http' || a.target.protocol === 'https' ? [{ host: a.host, url: a.url, port: a.target.port, program: a.target.protocol }] : [])) : [],
    },
    urlOf: (s: Site) => (s.to === undefined ? portAddress({ id: c.project_id }, { id: c.id, server_name: node }, s.port, s.program) : ''),
    reading: enabled && ((running && runtime.isPending) || aliases.isPending || named.is === 'reading'),
    unread: (running && runtime.isError) || aliases.isError || named.is === 'unknown',
    idle: (s: Site) => yours !== undefined && system !== undefined && s.to === undefined && !runtimeFailed && !yours.some((l) => l.port === s.port) && !system.includes(s.port),
  }), [system, runtimeFailed, yours, rows, named, c.project_id, c.id, c.name, node, enabled, running, runtime.isPending, runtime.isError, aliases.isPending, aliases.isError]);
}

/** One site inside a sentence: "release-notes (port 8080)". */
export function siteText(s: Site, from: SiteSources, t: T): string {
  const name = siteInfo(s, from).name ?? (s.program === 'https' ? s.program : null);
  return name ? t('acc.sites.named', { port: sitePorts(s), name }) : t('acc.sites.port', { port: sitePorts(s) });
}
/** Several of them, as one list in a sentence. */
export const sitesText = (sites: readonly Site[], from: SiteSources, t: T): string => sites.map((s) => siteText(s, from, t)).join(', ');

const listed = byLocale((locale) => new Intl.ListFormat(locale, { type: 'conjunction' }));
/** How many of them the page's top sentence names; a longer list names the first two and counts the others. */
const NAMED_MAX = 3;
/** The same for the page's top sentence: one with its port, several by name alone ("release-notes and my-app"). */
export function sitesShort(sites: readonly Site[], from: SiteSources, t: T): string {
  const first = sites[0];
  if (first && sites.length === 1) return siteText(first, from, t);
  const names = sites.map((s) => siteInfo(s, from).name ?? siteText(s, from, t));
  return listed().format(names.length > NAMED_MAX ? [...names.slice(0, 2), t('acc.sites.more', { n: names.length - 2 })] : names);
}

/** An entry's title, its port with the program, and its address. */
function wordsOf(i: SiteInfo, known: SitesKnown, t: T): { title: string; port: string; url: string } {
  const port = sitePorts(i.site);
  const by = [...(i.program && i.program !== i.name ? [i.program] : []), ...(i.site.program === 'https' ? [i.site.program] : [])].join(', ');
  return { title: i.name ?? t('acc.sites.row', { port }), port: by ? t('acc.sites.named', { port, name: by }) : t('acc.sites.port', { port }), url: i.url ?? known.urlOf(i.site) };
}
/** Its quiet line: the port, unless the title is the port already, then the address. */
function quietOf(i: SiteInfo, known: SitesKnown, t: T): readonly [string] | readonly [string, string] {
  const { port, url } = wordsOf(i, known, t);
  if (!url) return [port];
  return i.name || i.site.program === 'https' ? [port, maskUrl(url)] : [maskUrl(url)];
}

/** The list under the choice. `onChange` takes the whole new list; the page keeps it until Save. `now`: what the rules open
 *  now, so an entry not saved yet is marked. `asked`: the port a link names (links.openSites): the panel opens with it
 *  filled in, unless it is in the list; `onAsked` when that panel is done. */
export function SitesPart({ sites, now, known, onComputer, isDisabled, onChange, asked = null, onAsked, brief = false, only = false, waits }: {
  /** The browser's place Access: while nothing is in the list, only its button stands under the choices. */
  brief?: boolean;
  /** `brief`: the choices are closed and the table names the websites, so only the button shows. */
  only?: boolean;
  /** `brief`, while `isDisabled` is only for now: why that button is off. Without it the button is not there. */
  waits?: string | undefined;
  sites: readonly Site[];
  now: readonly Site[];
  known: SitesKnown;
  onComputer: boolean;
  isDisabled: boolean;
  onChange: (next: Site[]) => void;
  asked?: number | null;
  onAsked?: () => void;
}) {
  const t = useStrings(strings);
  const [adding, setAdding] = useState(false);
  const askedNew = asked !== null && !coversSite(sites, { program: 'http', port: asked });
  useEffect(() => {
    if (askedNew) setAdding(true);
  }, [asked, askedNew]);
  // The first entry takes the button that added it away with it: the focus goes on at the list that came in its place.
  const first = useRef(false);
  useEffect(() => {
    if (sites.length === 0 || !first.current) return;
    first.current = false;
    focusSection('acc-sites');
  }, [sites.length]);
  const done = () => { setAdding(false); onAsked?.(); };
  const full = sites.length >= SITES_MAX;
  useWindowRequest('public-', false, (request) => {
    if (request === 'site' && onComputer && !isDisabled && !full) setAdding(true);
  });
  const off = full ? t('acc.sites.full', { max: SITES_MAX }) : undefined;
  const add = <AddSite isOpen={adding && !isDisabled} onClose={done} sites={sites} now={now} known={known} onComputer={onComputer} start={asked === null ? '' : String(asked)} onAdd={(s) => { first.current = brief && (only || sites.length === 0); onChange([...sites, s]); done(); }} />;
  if (brief && (only || sites.length === 0)) {
    return (
      <>
        {isDisabled && !waits ? null : <div><TextButton onPress={() => setAdding(true)} {...(isDisabled || off ? { isDisabled: true, disabledReason: isDisabled ? waits : off } : {})}>{t('acc.sites.add')}</TextButton></div>}
        {add}
      </>
    );
  }
  return (
    <SubSection
      id="acc-sites"
      title={t('acc.sites.title')}
      description={t('acc.sites.help')}
      state={{ kind: 'ready' }}
      {...(isDisabled ? {} : { actions: { secondary: [{ id: 'add-site', label: t('acc.sites.add'), opens: 'dialog' as const, chipIcon: 'plus' as const, onPress: () => setAdding(true), ...(off ? { disabledReason: off } : {}) }] } })}
    >
      {sites.length === 0 ? <RowNote>{t('acc.sites.none')}</RowNote> : (
        <ItemList
          label={t('acc.sites.title')}
          items={sites.map((s) => {
            const info = siteInfo(s, known.sources);
            const { title, port, url } = wordsOf(info, known, t);
            const fresh = !coversSite(now, s);
            const remove = { id: 'remove', label: t('acc.p.removeGo'), name: t('acc.p.removeLabel', { name: title }), dismiss: true, onPress: () => onChange(sites.filter((x) => siteKey(x) !== siteKey(s))) };
            return {
              id: siteKey(s),
              leading: 'globe' as const,
              title,
              // An entry not saved yet says when it opens. Every one has its address in full under it, to copy: also, and most of
              // all, once it is open.
              ...(fresh ? {
                tag: { label: t('acc.sites.new') },
                meta: [known.idle(s) ? t('acc.sites.idle') : port, t('acc.sites.newHelp')] as const,
              // Without a name the title is the port already: never said twice.
              } : !url ? { meta: quietOf(info, known, t) } : info.name || s.program === 'https' ? { meta: [port] as const } : {}),
              ...(url ? { details: [{ label: t('acc.sites.address'), value: maskUrl(url), copy: url, wide: true }] } : {}),
              ...(isDisabled ? {} : { actions: { inline: [remove] as const } }),
            };
          })}
        />
      )}
      {add}
    </SubSection>
  );
}

/** Add one entry: what this computer has, by name, or a port number. One press adds and closes. What is open already says
 *  so in place of the button. `start`: the port the field holds when the panel opens. */
function AddSite({ isOpen, onClose, sites, now, known, onComputer, start, onAdd }: { isOpen: boolean; onClose: () => void; sites: readonly Site[]; now: readonly Site[]; known: SitesKnown; onComputer: boolean; start: string; onAdd: (s: Site) => void }) {
  const t = useStrings(strings);
  const tp = useStrings(pageStrings);
  const runs = t('acc.sites.runs', { name: known.computerName || tp('computer.this') });
  const [edited, setTyped] = useState<string | null>(null);
  const typed = edited ?? start;
  const [tried, setTried] = useState(false);
  const offers = siteOffers(known.sources);
  const port = parsePort(typed);
  const site: Site | null = port === null ? null : { program: 'http', port };
  const there = site !== null && coversSite(sites, site);
  const problem = there ? t('acc.sites.there', { port: String(port) }) : typed.trim() !== '' && port === null && (tried || typed.trim().length > 4) ? t('acc.sites.bad') : tried && typed.trim() === '' ? t('acc.sites.bad') : undefined;
  const close = () => { setTyped(null); setTried(false); onClose(); };
  const add = (s: Site) => { setTyped(null); setTried(false); onAdd(s); };
  const submit = () => {
    if (site && !there) add(site);
    else setTried(true);
  };
  return (
    <Drawer sign="web"
      overlayId="computers-access-site"
      resizeKey="computers-access-site"
      isOpen={isOpen}
      onOpenChange={(o) => !o && close()}
      title={t('acc.sites.add')}
      subtitle={t('acc.sites.after')}
      size="sm"
      height="fit"
    >
      <Stack gap={4}>
        {onComputer ? (
          <AnatomySection headingStyle="group" id="acc-site-runs" title={runs} state={known.reading && offers.length === 0 ? { kind: 'loading', rows: 2 } : { kind: 'ready' }}>
            {offers.length > 0 ? (
              <ItemList
                label={runs}
                items={offers.map((o) => {
                  const { title } = wordsOf(o, known, t);
                  const row = { id: siteKey(o.site), leading: 'globe' as const, title, meta: quietOf(o, known, t) };
                  if (coversSite(sites, o.site)) return { ...row, status: { tone: 'neutral' as const, label: coversSite(now, o.site) ? t('acc.sites.openNow') : t('acc.sites.openSoon') } };
                  return { ...row, actions: { inline: [{ id: 'add', label: t('acc.p.confirmGo'), name: `${t('acc.p.confirmGo')} ${title}`, chipIcon: 'plus' as const, onPress: () => add(o.site) }] as const } };
                })}
              />
            ) : null}
            {known.reading ? null : known.unread ? <RowNote>{t('acc.sites.runsUnread')}</RowNote> : offers.length === 0 ? <RowNote>{t('acc.sites.runsNone')}</RowNote> : null}
          </AnatomySection>
        ) : null}
        <NumberTextField
          minValue={1}
          maxValue={65535}
          label={t('acc.sites.field')}
          description={site && !there && known.idle(site) ? t('acc.sites.idle') : t('acc.sites.fieldHelp')}
          value={typed}
          onChange={(v) => { setTyped(v); setTried(false); }}
          onEnter={submit}
          action={{ id: 'add-port', label: t('acc.p.confirmGo'), chipIcon: 'plus', onPress: submit }}
          {...(problem ? { errorMessage: problem } : {})}
        />
      </Stack>
    </Drawer>
  );
}

// ---- the state in one line (computer page, ports, list, padlock) ----

/** The choice a computer's rules read as and how many websites are open beside it. Null when the page has read nothing newer
 *  than the list's own word, or nothing is open beside the choice: the list's word stands. Null too while the padlock does not
 *  say what holds (data.ts useAccessLock): the choice read last may be the one from before a change. */
export function useOpenBeside(c: Computer): { kind: Exclude<AccessMode['kind'], 'advanced'>; count: number } | null {
  const lock = useAccessLock(c);
  const seen = useAccessSeen(c.id);
  const mode = lock.way || lock.computer.proxy_permissions_scope === 'unknown' ? undefined : seen.mode;
  const count = mode ? sitesIn(mode).length : 0;
  return !mode || mode.kind === 'advanced' || count === 0 ? null : { kind: mode.kind, count };
}
/** That as one line: "Only my IP, 1 website open to everyone". */
export function useAccessLine(c: Computer): string | null {
  const t = useStrings(strings);
  const on = useOpenBeside(c);
  return on ? t('acc.line.sites', { who: t(`acc.${on.kind}`), count: on.count }) : null;
}

// ---- who can open what, in plain rows ----

// A program's slug in a rule ("display") as the program's word ("Desktop"), its short name too (a rule may say `n` for
// Notifications: core programName); any other name as written.
const LINK_OF: Partial<Record<string, AccessProgram>> = Object.fromEntries(ACCESS_PROGRAMS.map((p) => [SLUG[p], p]));

/** The marks of Hoody's own programs, as Programs & addresses shows them. */
const ICON_OF: Record<AccessProgram, IconName> = { agent: 'agent', terminal: 'terminal', screen: 'display', files: 'kit-files', browser: 'browser', scripts: 'kit-exec', sqlite: 'kit-sqlite', notifications: 'kit-notifications' };

/** One rule as what it names, each with its mark: the program, and which of it ("Terminal (1, 2)"), or its ports one by one
 *  ("port 8080 (release-notes)"). */
function thingsOf(p: Grant, from: SiteSources, t: T): WhoThing[] {
  if ((p.program === 'http' || p.program === 'https') && p.rule === 'some' && p.spec) {
    const program = p.program;
    return p.spec.split(', ').map((x) => {
      const n = parsePort(x);
      return { id: `${program}:${x}`, icon: 'globe', text: n === null ? siteWords(x, program, t) : siteText({ program, port: n }, from, t) };
    });
  }
  const link = LINK_OF[programName(p.program)];
  const word = p.program === '*' ? t('acc.adv.everyProgram') : p.program === 'logs' ? t('acc.p.prog.logs') : link ? t(`acc.p.prog.${link}`) : maskUrl(p.program);
  const text = p.rule === 'some' && p.spec ? `${word} (${p.spec})` : p.rule === 'some' || p.rule === 'unknown' ? t(`acc.adv.${p.rule}`, { program: word }) : word;
  return [{ id: p.program, icon: p.program === '*' ? 'apps' : p.program === 'logs' ? 'file' : link ? ICON_OF[link] : 'globe', text }];
}
const siteWords = (ports: string, program: 'http' | 'https', t: T): string => (program === 'https' ? t('acc.sites.named', { port: ports, name: program }) : t('acc.sites.port', { port: ports }));

/** A person added on this page: a password group under the page's own name for one. */
export const isPerson = (g: AccessRules['groups'][number]): boolean => g.kind === 'password' && g.name.startsWith(PERSON_PREFIX) && g.name.length > PERSON_PREFIX.length;

/** Who a group is, in words. `me`: the address the person uses now, when it is known. */
export function whoText(g: AccessRules['groups'][number], me: string | null, t: T): string {
  // Names are the author's text: masked like any id (a name may be a 24-hex id).
  const name = maskUrl(g.name);
  if (g.range === EVERYONE_RANGE) return t('acc.who.everyone');
  if (g.rangeHidden && onlyRanges(g)) return t('acc.who.project.ip');
  if (g.theirs === 'unnamed') return t(`acc.who.project.${g.kind}`);
  if (g.kind === 'ip') return g.range === undefined ? t('acc.who.ipNone', { name }) : me !== null && g.range === `${me}/32` ? t('acc.who.you', { ip: me }) : t('acc.who.ip', { range: shownRange(g.range) });
  // The page's own people and key links go by the name they were given.
  if (isPerson(g)) return personName(name);
  if (g.kind === 'token' && g.name.startsWith(KEY_PREFIX) && g.name.length > KEY_PREFIX.length) return t('acc.who.key', { name: name.slice(KEY_PREFIX.length) });
  // Where none of them matches an address, they are named all the same: the line under the row says it.
  if (g.rangeOnly) return t('acc.who.ip', { range: rangesIn(g) || rangeList(g.ranges ?? []) });
  if (g.anyAccount) return t(g.ways?.some((k) => k !== 'identity') ? 'acc.who.anyAccountOr' : 'acc.who.anyAccount', { name });
  return t(otherAccounts(g) ? 'acc.who.other' : `acc.who.${g.kind}`, { name });
}

/** Every range among a group's several ways in that can match an address; '' where there is none, or where everybody gets in. */
const rangesIn = (g: AccessRules['groups'][number]): string =>
  (g.range === EVERYONE_RANGE ? '' : rangeList((g.ranges ?? []).filter((r) => spanOf(r) !== null)));
const rangeList = (ranges: readonly string[]): string => [...new Set(ranges.map((r) => shownRange(r.trim())))].join(', ');
/** Whether an address is the only way in, one range or several, told or not. */
const onlyRanges = (g: AccessRules['groups'][number]): boolean => (g.ways ?? [g.kind]).join() === 'ip';
/** What changes who a row is, in sight under it. `programs`: what the group's own rule says. */
function lineOf(g: AccessRules['groups'][number], programs: readonly Grant[], t: T): Pick<WhoRow, 'line' | 'also'> {
  if (g.range === EVERYONE_RANGE) return {};
  const ranges = rangesIn(g), opens = programs.some((p) => !isShut(p));
  if (matchesNobody(g) || (g.rangeOnly && !ranges)) return { line: t('acc.who.rangeBad') };
  // A row of nothing but addresses has said it. Under one that speaks of sign-ins: the address alone is enough. "Connections from"
  // would read there as one more condition; but where the rule opens nothing, "No sign-in needed" would read as if they got in.
  const byAddress = onlyRanges(g) ? undefined
    : ranges ? t(opens ? 'acc.who.ipToo' : 'acc.who.ip', { range: ranges })
      : g.rangeHidden && opens ? t('acc.say.hidden') : undefined;
  // The project's group: that Hoody accounts are among its ways in, and whose is not told, its row doesn't say.
  const accounts = g.kind === 'mixed' && g.theirs && g.untold ? t('acc.who.project.identity') : undefined;
  return byAddress === undefined ? { line: accounts } : { line: byAddress, also: accounts };
}
/** A program named without a value is not opened, by the rule for every program neither. */
const isShut = (p: Grant): boolean => p.rule === 'none' || !!p.unset;

/** What explains who a row is, behind its "i". */
function tipOf(g: AccessRules['groups'][number], me: string | null, t: T): string | undefined {
  if (g.range === EVERYONE_RANGE) return t('acc.who.everyoneLine');
  if (g.rangeHidden) return t('acc.who.rangeHidden');
  if (g.theirs) return t('acc.who.fromProject');
  if (g.kind === 'ip') return me !== null && g.range === `${me}/32` ? t('acc.who.youLine') : undefined;
  if (isPerson(g)) return t('acc.who.personLine');
  return g.kind === 'token' ? t('acc.who.keyLine') : undefined;
}
const signOf = (g: AccessRules['groups'][number], me: string | null): PixelSignName =>
  g.range === EVERYONE_RANGE ? 'web' : g.kind === 'ip' ? (me !== null && g.range === `${me}/32` ? 'home' : 'list')
    : isPerson(g) ? 'account' : onlyRanges(g) ? 'list' : 'key';

/** Whether rules of the project decide too: 'no'; 'may' (it has some, or nobody can tell); 'own': these are the project's
 *  rules themselves, and what holds for everybody else is said by the computer; 'inherits': the project's rules, for a
 *  computer that has rules of its own and leaves everybody else to the project. */
export type Beside = 'no' | 'may' | 'own' | 'inherits';

/** A document as rows: each group as who it is, with the programs and ports it can open, then everybody else. "Everybody"
 *  is said of a group of every address, and of the default. Only rules this page makes itself (isPlain), with nothing beside
 *  them, are worked out to what somebody gets in the end; any others are shown as they stand. */
export function whoRows(stored: AccessRules, { me, from, beside, t }: { me: string | null; from: SiteSources; beside: Beside; t: T }): WhoRow[] {
  const rules = counted(stored);
  const things = (ps: readonly Grant[]) => ps.flatMap((p) => thingsOf(p, from, t));
  const cantTell = { is: 'unknown' as const, text: t('acc.who.cantTell') };
  const nothing = { is: 'none' as const, text: t('acc.adv.nothing') };
  const everything = { is: 'all' as const, text: t('acc.who.everything') };
  const ruleOf = (g: AccessRules['groups'][number]) => rules.grants.find((p) => p.group === g.name)?.programs ?? [];
  if (beside !== 'no' || !isPlain(rules)) return asWritten();
  // Rules this page doesn't make itself, or not all of them: each group with what its own rule opens and refuses, as it
  // stands. What they come to together is not worked out, so nobody is said to get nothing.
  function asWritten(): WhoRow[] {
    const opens = (all: readonly Grant[]): Pick<WhoRow, 'can' | 'not'> => {
      const ps = all.filter((p) => !isShut(p));
      const whole = ps.some((p) => p.program === '*' && p.rule === 'all') && ps.some((p) => p.program === 'logs' && p.rule === 'all') && all.every((p) => p.rule === 'all');
      return { can: ps.length === 0 ? { is: 'unknown', text: t('acc.who.raw.none') } : whole ? everything : { is: 'some', things: things(ps) }, not: things(all.filter((p) => isShut(p) && !(p.unset && p.program === '*'))) };
    };
    const names = new Set(rules.groups.map((g) => g.name));
    const open = rules.allowByDefault === true || (beside === 'no' && !!rules.inherits);
    const rest: WhoRow = {
      id: 'default', sign: 'web', who: t(open ? 'acc.anyone' : 'acc.who.else'), not: [],
      tip: beside === 'may' ? t(open ? 'acc.who.openProject' : 'acc.who.elseProject') : beside === 'inherits' ? t('acc.who.inheritsLine') : undefined,
      can: open ? { is: 'some', things: [{ id: 'other', icon: 'apps', text: t('acc.who.raw.open') }] }
        : beside === 'may' ? cantTell : { is: 'unknown', text: t(rules.allowByDefault === false ? 'acc.who.raw.shut' : 'acc.who.restUnknown') },
    };
    return [
      // Everybody stands last, whatever the order in the document.
      ...[...rules.groups.filter((g) => g.range !== EVERYONE_RANGE), ...rules.groups.filter((g) => g.range === EVERYONE_RANGE)].map((g) => ({
        id: `group:${g.name}`, sign: signOf(g, me), who: whoText(g, me, t), ...lineOf(g, ruleOf(g), t), tip: tipOf(g, me, t),
        ...opens(ruleOf(g)),
      })),
      // A rule for a group these rules don't hold: the project may have it, and then it counts.
      // One of the project's without a name and without a way in is nobody, and there is nothing to call it by.
      ...rules.grants.filter((p) => !names.has(p.group) && !p.group.startsWith('\u0000')).map((p) => ({
        id: `grant:${p.group}`, sign: 'key' as const, who: t(beside === 'no' ? 'acc.who.missing' : 'acc.who.elsewhere', { name: maskUrl(p.group) }),
        line: beside === 'no' ? undefined : t(beside === 'may' ? 'acc.who.elsewhereProject' : 'acc.who.elsewhereComputer'), ...opens(p.programs),
      })),
      // Beside a group of every address nobody else is left to be let in.
      ...(beside === 'own' || (!open && rules.groups.some((g) => g.range === EVERYONE_RANGE)) ? [] : [rest]),
    ];
  }
  // A desktop or a browser refused by its name still answers at its port, where ports are open.
  const refused = (programs: readonly string[], ports: boolean): WhoThing[] => things(programs.map((program): Grant => ({ program, rule: 'none' })))
    .map((x) => (ports && (x.id === 'display' || x.id === 'browser') ? { ...x, text: t('acc.who.portOpen', { program: x.text }) } : x));
  // All the rules are here: what somebody gets by every one of them, as the proxy decides it. `asked`: beside that, another
  // group's password opens more.
  const one = beside === 'no' && rules.inherits ? { ...rules, allowByDefault: true } : rules;
  const gets = (who: string | null): Pick<WhoRow, 'can' | 'not'> & { asked: boolean } => {
    const a = allFor(one, who);
    const each = [...a.named, { program: 'logs', v: a.logs }];
    const asked = a.other.is === 'asks' || each.some((x) => x.v.is === 'asks');
    if (a.other.is === 'unsaid' && !getsIn(a)) return { can: cantTell, not: [], asked };
    if (a.other.is === 'all' && each.every((x) => x.v.is === 'all' || (who === null && x.v.is === 'asks'))) return { can: everything, not: [], asked };
    // Every program alike is one word; else each that a rule names, then every other.
    const alike = a.other.is === 'all' && a.named.every((x) => x.v.is === 'all');
    const list = things((alike ? [] : a.named).flatMap((x): Grant[] => (x.v.is === 'some' ? x.v.some : x.v.is === 'all' ? [{ program: x.program, rule: 'all' }] : [])));
    const logs = things(a.logs.is === 'all' ? [{ program: 'logs', rule: 'all' }] : []);
    const rest: WhoThing[] = a.other.is === 'some' ? things(a.other.some) : alike ? things([{ program: OTHER, rule: 'all' }])
      : a.other.is === 'all' ? [{ id: 'other', icon: 'apps', text: t('acc.who.otherPrograms') }] : [];
    // What is refused (or asks for another group's password) is named where every other program is open, and where a rule of
    // their own says it; elsewhere the list itself says it.
    const no = a.named.filter((x) => (x.v.is === 'none' || x.v.is === 'asks') && (a.other.is === 'all' || grantOf.get(who ?? '')?.some((p) => p.program === x.program)));
    // Two groups can open two parts of one program: both are said, the same words once.
    const can = [...list, ...rest, ...logs].filter((x, i, all) => all.findIndex((y) => y.text === x.text) === i).map((x, i, all) => (all.findIndex((y) => y.id === x.id) === i ? x : { ...x, id: `${x.id}#${i}` }));
    const ports = letsIn(one, who, 'http').is;
    return { can: can.length ? { is: 'some', things: can } : nothing, not: refused(no.map((x) => x.program), ports === 'all' || ports === 'some'), asked };
  };
  const grantOf = new Map(rules.grants.map((p) => [p.group, p.programs]));
  const plain = rules.groups.length === 0 && rules.grants.length === 0;
  // A group of every address is everybody already: there is nobody left to speak of.
  const everybody = rules.groups.some((g) => g.range === EVERYONE_RANGE);
  const { asked, ...anybody } = gets(null);
  const open = anybody.can.is === 'all' || anybody.can.is === 'some';
  const free = t(asked && anybody.can.is === 'all' ? 'acc.who.openAsks' : 'acc.who.openLine');
  // "Everything, except where a password is asked" stays in sight: without it "Everything" would be too much.
  const said = asked ? { line: free } : { tip: free };
  const rest: WhoRow | null = everybody ? null : open ? { id: 'default', sign: 'web', who: t('acc.anyone'), ...said, ...anybody }
    : { id: 'default', sign: 'lock', who: t(plain ? 'acc.who.nobody' : 'acc.who.else'), ...anybody };
  return [
    // Everybody stands last, whatever the order in the document.
    ...[...rules.groups.filter((g) => g.range !== EVERYONE_RANGE), ...rules.groups.filter((g) => g.range === EVERYONE_RANGE)]
      .map((g) => {
        const { asked: _, ...row } = gets(g.name);
        return { id: `group:${g.name}`, sign: signOf(g, me), who: whoText(g, me, t), ...(open && g.range === EVERYONE_RANGE ? said : { ...lineOf(g, ruleOf(g), t), tip: tipOf(g, me, t) }), ...row };
      }),
    ...(rest ? [rest] : []),
  ];
}

/** The rows as one table. `when`: over the second column, where these rules don't hold yet (or any more). `scripts`: how many run
 *  on each visit, where `rules` don't say (an answer that joins them with the project's names none). */
export function WhoList({ rules, label, me = null, from = NOTHING, beside = 'no', when = 'now', scripts = rules.hooks }: { rules: AccessRules; label: string; me?: string | null; from?: SiteSources; beside?: Beside; when?: 'now' | 'soon' | 'off'; scripts?: number }) {
  const t = useStrings(strings);
  const rows = whoRows(rules, { me, from, beside, t });
  if (rows.length === 0) return null;
  // Rules shown as they stand are not worked out to who gets in, and a script on each visit can decide otherwise: no row of
  // them has a sign for it.
  const plain = beside === 'no' && isPlain(counted(rules));
  return <WhoTable label={label} settled={plain && scripts === 0} head={{ who: t('acc.who.head'), can: t(`acc.who.head.${when}`) }} words={{ can: t('acc.who.can'), not: t(plain ? 'acc.who.not' : 'acc.who.raw.not') }} rows={rows} />;
}
