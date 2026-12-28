// "Also open to everyone": the websites and ports that stay open beside a choice that closes the rest, as a short list under
// the choice (a computer's Permissions tab and a project's access rules), the panel that adds one, and the plain rows that
// say who can open what (WhoList), used for rules made elsewhere and for before and after.
//
// Nothing is sent from here: a change of the list is the page's own unsaved edit, and Save asks first like any other.
// "Add a website or port" offers what this computer has: its own web programs, and the ports its aliases and free
// addresses point to, by name; a port can always be typed. A project has no computer of its own, so there only a port is typed.
import { type AccessMode, type AccessRules, type Grant, shownRange, sitesIn } from './access.logic';
import { coversSite, EVERYONE_RANGE, parsePort, type Site, type SiteInfo, siteInfo, siteKey, siteOffers, sitePorts, SITES_MAX, type SiteSources } from './access.sites';
import { aliasAtPort, portAddress, programName, routingNode } from '@core';
import { AnatomySection, byLocale, Drawer, ItemList, RowNote, Stack, SubSection, TextField, useStrings } from '@kit';
import { useEffect, useMemo, useState } from 'react';
import { useNamedAddresses } from '../../domains/links';
import { useAccessSeen, useAliases, useRuntime } from '../data';
import { ACCESS_PROGRAMS, type AccessProgram, bucket, maskUrl, SLUG } from '../logic';
import type { Computer } from '../types';
import strings from './AccessDrawer.strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;

/** What the page knows of the websites of one computer. */
export interface SitesKnown {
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
    sources: {
      listeners: yours ?? [],
      aliases: (rows ?? []).filter(aliasAtPort).map((a) => ({ name: a.name, url: a.url, port: a.port, program: a.program === 'https' ? 'https' as const : 'http' as const })),
      addresses: named.is === 'some' ? named.rows.flatMap((a) => (a.target.protocol === 'http' || a.target.protocol === 'https' ? [{ host: a.host, url: a.url, port: a.target.port, program: a.target.protocol }] : [])) : [],
    },
    urlOf: (s: Site) => (s.to === undefined ? portAddress({ id: c.project_id }, { id: c.id, server_name: node }, s.port, s.program) : ''),
    reading: enabled && ((running && runtime.isPending) || aliases.isPending || named.is === 'reading'),
    unread: (running && runtime.isError) || aliases.isError || named.is === 'unknown',
    idle: (s: Site) => yours !== undefined && system !== undefined && s.to === undefined && !runtimeFailed && !yours.some((l) => l.port === s.port) && !system.includes(s.port),
  }), [system, runtimeFailed, yours, rows, named, c.project_id, c.id, node, enabled, running, runtime.isPending, runtime.isError, aliases.isPending, aliases.isError]);
}

/** One site inside a sentence: "corner-bakery (port 8080)". */
export function siteText(s: Site, from: SiteSources, t: T): string {
  const name = siteInfo(s, from).name ?? (s.program === 'https' ? s.program : null);
  return name ? t('acc.sites.named', { port: sitePorts(s), name }) : t('acc.sites.port', { port: sitePorts(s) });
}
/** Several of them, as one list in a sentence. */
export const sitesText = (sites: readonly Site[], from: SiteSources, t: T): string => sites.map((s) => siteText(s, from, t)).join(', ');

const listed = byLocale((locale) => new Intl.ListFormat(locale, { type: 'conjunction' }));
/** How many of them the page's top sentence names; a longer list names the first two and counts the others. */
const NAMED_MAX = 3;
/** The same for the page's top sentence: one with its port, several by name alone ("corner-bakery and shop"). */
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
export function SitesPart({ sites, now, known, onComputer, isDisabled, onChange, asked = null, onAsked }: {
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
  const done = () => { setAdding(false); onAsked?.(); };
  const full = sites.length >= SITES_MAX;
  const off = full ? t('acc.sites.full', { max: SITES_MAX }) : undefined;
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
      <AddSite isOpen={adding && !isDisabled} onClose={done} sites={sites} now={now} known={known} onComputer={onComputer} start={asked === null ? '' : String(asked)} onAdd={(s) => { onChange([...sites, s]); done(); }} />
    </SubSection>
  );
}

/** Add one entry: what this computer has, by name, or a port number. One press adds and closes. What is open already says
 *  so in place of the button. `start`: the port the field holds when the panel opens. */
function AddSite({ isOpen, onClose, sites, now, known, onComputer, start, onAdd }: { isOpen: boolean; onClose: () => void; sites: readonly Site[]; now: readonly Site[]; known: SitesKnown; onComputer: boolean; start: string; onAdd: (s: Site) => void }) {
  const t = useStrings(strings);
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
    <Drawer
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
          <AnatomySection headingStyle="group" id="acc-site-runs" title={t('acc.sites.runs')} state={known.reading && offers.length === 0 ? { kind: 'loading', rows: 2 } : { kind: 'ready' }}>
            {offers.length > 0 ? (
              <ItemList
                label={t('acc.sites.runs')}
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
        <TextField
          label={t('acc.sites.field')}
          description={site && !there && known.idle(site) ? t('acc.sites.idle') : t('acc.sites.fieldHelp')}
          inputMode="numeric"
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
 *  than the list's own word, or nothing is open beside the choice: the list's word stands. Asks for nothing. */
export function useOpenBeside(c: Pick<Computer, 'id'>): { kind: Exclude<AccessMode['kind'], 'advanced'>; count: number } | null {
  const { mode } = useAccessSeen(c.id);
  const count = mode ? sitesIn(mode).length : 0;
  return !mode || mode.kind === 'advanced' || count === 0 ? null : { kind: mode.kind, count };
}
/** That as one line: "Only my IP, 1 website open to everyone". */
export function useAccessLine(c: Pick<Computer, 'id'>): string | null {
  const t = useStrings(strings);
  const on = useOpenBeside(c);
  return on ? t('acc.line.sites', { who: t(`acc.${on.kind}`), count: on.count }) : null;
}

// ---- who can open what, in plain rows ----

// A program's slug in a rule ("display") as the program's word ("Desktop"), its short name too (a rule may say `n` for
// Notifications: core programName); any other name as written.
const LINK_OF: Partial<Record<string, AccessProgram>> = Object.fromEntries(ACCESS_PROGRAMS.map((p) => [SLUG[p], p]));

/** One rule in words: the program, and which of it ("terminal (1, 2)", "port 8080 (corner-bakery)"). */
function grantText(p: Grant, from: SiteSources, t: T): string {
  if ((p.program === 'http' || p.program === 'https') && p.rule === 'some' && p.spec) {
    const program = p.program;
    return p.spec.split(', ').map((x) => {
      const n = parsePort(x);
      return n === null ? siteWords(x, program, t) : siteText({ program, port: n }, from, t);
    }).join(', ');
  }
  const link = LINK_OF[programName(p.program)];
  const word = p.program === '*' ? t('acc.adv.everyProgram') : p.program === 'logs' ? t('acc.p.prog.logs') : link ? t(`acc.p.prog.${link}`) : maskUrl(p.program);
  if (p.rule === 'some' && p.spec) return `${word} (${p.spec})`;
  return p.rule === 'some' || p.rule === 'unknown' ? t(`acc.adv.${p.rule}`, { program: word }) : word;
}
const siteWords = (ports: string, program: 'http' | 'https', t: T): string => (program === 'https' ? t('acc.sites.named', { port: ports, name: program }) : t('acc.sites.port', { port: ports }));

/** Who a group is, in words. `me`: the address the person uses now, when it is known. */
export function whoText(g: AccessRules['groups'][number], me: string | null, t: T): string {
  // Names are the author's text: masked like any id (a name may be a 24-hex id).
  const name = maskUrl(g.name);
  if (g.range === EVERYONE_RANGE) return t('acc.who.everyone');
  if (g.kind === 'ip') return g.range === undefined ? t('acc.who.ipNone', { name }) : me !== null && g.range === `${me}/32` ? t('acc.who.you', { ip: me }) : t('acc.who.ip', { range: shownRange(g.range) });
  return t(`acc.who.${g.kind}`, { name });
}

/** A document as rows: each group as who it is, with the programs and ports it can open, then what holds for the rest.
 *  "Everyone" is said of a group of every address only; the last row speaks of what is not listed, never of who. `alone`:
 *  no other rules decide with these; when a project's may, there is no such row, since they can let more people in. */
export function WhoList({ rules, label, me = null, from = NOTHING, alone = true }: { rules: AccessRules; label: string; me?: string | null; from?: SiteSources; alone?: boolean }) {
  const t = useStrings(strings);
  const words = (ps: readonly Grant[]) => ps.map((p) => grantText(p, from, t)).join(', ');
  // What it can open, then what its own rules refuse it, when they refuse something.
  const opens = (all: readonly Grant[]): readonly [string] | readonly [string, string] => {
    const ps = all.filter((p) => p.rule !== 'none');
    const no = all.filter((p) => p.rule === 'none');
    const everything = ps.some((p) => p.program === '*' && p.rule === 'all') && ps.some((p) => p.program === 'logs' && p.rule === 'all') && all.every((p) => p.rule === 'all');
    const can = t('acc.who.opens', { what: ps.length === 0 ? t('acc.adv.nothing') : everything ? t('acc.who.everything') : words(ps) });
    return no.length ? [can, t('acc.who.not', { what: words(no) })] : [can];
  };
  const grantOf = new Map(rules.grants.map((p) => [p.group, p.programs]));
  const names = new Set(rules.groups.map((g) => g.name));
  // A document that inherits takes the project's default: with no project rules, that is open.
  const rest = rules.allowByDefault === true || rules.inherits ? 'restAllow' : rules.allowByDefault === false ? 'restDeny' : 'restUnknown';
  const plain = rules.groups.length === 0 && rules.grants.length === 0;
  if (plain && !alone) return null;
  return (
    <ItemList
      label={label}
      items={[
        ...rules.groups.map((g) => ({ id: `group:${g.name}`, title: whoText(g, me, t), meta: opens(grantOf.get(g.name) ?? []) })),
        ...rules.grants.filter((p) => !names.has(p.group)).map((p) => ({ id: `grant:${p.group}`, title: t('acc.who.missing', { name: maskUrl(p.group) }), meta: opens(p.programs) })),
        ...(alone ? [{ id: 'default', title: plain && rest === 'restAllow' ? t('sum.anyone') : plain && rest === 'restDeny' ? t('sum.nobody') : t(`acc.who.${rest}`) }] : []),
      ]}
    />
  );
}
