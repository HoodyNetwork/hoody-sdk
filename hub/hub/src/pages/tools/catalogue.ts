// What the page lists: the pages this load serves, in the areas of the left menu, each with its places and actions. Nothing
// is listed by hand that a page already says itself: names and actions come from the manifests, the areas from the menu.
import { hidesTail, useStrings, type PageManifest, type PixelSignName, type SearchHide } from '@kit';
import { FIRST_PAGE } from '@kit/firstPage';
import { makeT } from '@kit/strings';
import { useMemo } from 'react';
import { AREAS, SERVERS, areaOf, type AreaId } from '../../shell/areas';
import areaWords from '../../shell/areas.strings.en.json';
import { pageSign } from '../../shell/nav';
import { servesPath } from '../../shell/pageLinks';
import { prepare, search, type Prepared, type Searchable } from '../../shell/search/match';
import strings from './strings.en.json';

export interface Action {
  readonly id: string;
  readonly label: string;
  readonly to: string;
  readonly keywords: string;
}
export interface Tool {
  readonly id: string;
  readonly area: AreaId;
  readonly name: string;
  readonly line?: string;
  readonly href: string;
  readonly sign: PixelSignName;
  readonly actions: readonly Action[];
  /** More words the search finds it by; else its id. */
  readonly words?: string;
}

/** Pages that stand under another one: an old address, a first visit, a page that only makes something. */
const UNDER: Readonly<Record<string, string>> = { dashboards: 'home', onboarding: 'home', realms: 'account', market: SERVERS };
const SELF = 'tools';

export function useTools(pages: readonly PageManifest[], hides: Readonly<Record<string, SearchHide>>): readonly Tool[] {
  const t = useStrings(strings);
  const a = useStrings(areaWords);
  return useMemo(() => {
    const byId = new Map(pages.map((p) => [p.id, p]));
    const line = (id: string) => (Object.hasOwn(strings, `line.${id}`) ? (makeT(strings as Record<string, string>)(`line.${id}`)) : undefined);
    const actionsOf = (p: PageManifest): Action[] => {
      const pt = makeT(p.strings);
      return (p.commands ?? [])
        .filter((c) => c.to !== undefined && c.to !== p.path && servesPath(pages, c.to) && !hides[p.id]?.commands?.includes(c.id))
        .map((c) => ({ id: c.id, label: pt(c.label), to: c.to ?? p.path, keywords: (c.keywords ?? []).join(' ') }));
    };
    const places = (id: string, p: PageManifest): Action[] => {
      const at = (tail: string, label: string): Action[] => (hidesTail(hides[p.id], tail) ? [] : [{ id: `at${tail}`, label, to: p.path + tail, keywords: '' }]);
      const page = (other: string, label: string, tail = ''): Action[] => {
        const q = byId.get(other);
        return q ? [{ id: `page-${other}`, label, to: q.path + tail, keywords: other }] : [];
      };
      switch (id) {
        case 'home': return page('dashboards', t('place.dashboards'));
        case 'ai': return [...at('/agents', t('place.agents')), ...at('/auto/workflows', t('place.automations')), ...at('/knowledge/skills', t('place.knowledge'))];
        case 'files': return [...at('?tab=transfers', t('place.transfers')), ...at('?tab=pc', t('place.pc')), ...at('?tab=storage', t('place.storage'))];
        case 'computers': return at('/projects', t('place.projects'));
        case 'account': return page('realms', t('place.realm'), '/new');
        case SERVERS: return page('market', t('place.rent'));
        default: return [];
      }
    };
    const tool = (id: string, area: AreaId): Tool[] => {
      const own = id === SERVERS;
      const p = byId.get(own ? 'billing' : id);
      if (!p || (!own && !p.nav)) return [];
      return [{
        id,
        area,
        name: own ? t('servers') : makeT(p.strings)(p.nav?.label ?? p.title),
        line: line(id),
        href: p.path + (own ? '?view=servers' : ''),
        sign: pageSign[id] ?? 'hub',
        actions: [...places(id, p), ...(own ? [] : actionsOf(p))],
      }];
    };
    const named = AREAS.flatMap((a) => [...(a.own ?? []), ...a.groups.flatMap((g) => g.ids)].flatMap((id) => tool(id, a.id)));
    // A page the menu's table does not name yet still gets its place.
    const known = new Set([...named.map((x) => x.id), ...Object.keys(UNDER), SELF]);
    const all = [...named, ...pages.filter((p) => !known.has(p.id)).flatMap((p) => tool(p.id, areaOf(p)))];
    // A page that stands in two panels of the menu is listed once, in the later one.
    return joined(all.filter((x, i) => all.findLastIndex((y) => y.id === x.id) === i), a('work'), t('line.work'))
      .map((x) => (x.id === 'vault' ? { ...x, name: a('passwords') } : x));
  }, [pages, hides, t, a]);
}

/** AI and Bots are one entry of the menu, and the first page is its overview: one tool, which opens that page, with the places and
 *  actions of all of them. */
function joined(tools: readonly Tool[], name: string, line: string): readonly Tool[] {
  const parts = tools.filter((x) => x.id === FIRST_PAGE || x.id === 'ai' || x.id === 'bots');
  const [first] = parts;
  if (!first || parts.length < 2) return tools;
  const one: Tool = { ...first, name, line, sign: 'bot', words: 'ai bots', actions: parts.flatMap((x) => x.actions.map((y) => ({ ...y, id: `${x.id}-${y.id}` }))) };
  return tools.flatMap((x) => (x === first ? [one] : parts.includes(x) ? [] : [x]));
}

export interface Hit {
  readonly id: string;
  readonly tool: Tool;
  readonly action?: Action;
}

interface Entry extends Searchable {
  readonly hit: Hit;
}

/** Tools and actions for the typed words, best first: the matcher of Jump to, so both find the same way. */
export function useHits(tools: readonly Tool[], question: string): readonly Hit[] {
  const all = useMemo(() => tools.flatMap((x): Prepared<Entry>[] => [
    prepare<Entry>({ kind: 'page', label: x.name, keywords: x.words ?? x.id, body: x.line, hit: { id: x.id, tool: x } }),
    ...x.actions.map((a) => prepare<Entry>({ kind: 'command', label: a.label, keywords: a.keywords, under: x.name, hit: { id: `${x.id}:${a.id}`, tool: x, action: a } })),
  ]), [tools]);
  return useMemo(() => (question === '' ? [] : search(all, question).map((x) => x.hit)), [all, question]);
}
