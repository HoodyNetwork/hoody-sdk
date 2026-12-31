// All tools: every tool of the Hub in the areas of the left menu, with what it is for. Its places, its actions and its place
// in the menu (pin, hide) stand behind the three dots; the search finds each of them by name. ?q= is the typed text.
import { useCore } from '@core';
import { ActionMenu, askOn, useAskDock, useSearchParam, useStrings, type MenuEntry, type SearchHide } from '@kit';
import { useCallback, useState } from 'react';
import { Area, LookPage, PageLead, Rows, ThingRow } from '@kit/look';
import { AREAS, PINS_MAX } from '../../shell/areas';
import areaWords from '../../shell/areas.strings.en.json';
import { useServedPages } from '../../shell/pageLinks';
import { useShellPrefs } from '../../shell/prefs';
import { SearchHideProbes } from '../../shell/search/hide';
import { Question } from './Question';
import { useHits, useTools, type Tool } from './catalogue';
import strings from './strings.en.json';
import s from './tools.module.css';

const NONE: readonly [] = [];

export default function ToolsPage() {
  const t = useStrings(strings);
  const a = useStrings(areaWords);
  const dock = useAskDock();
  const pages = useServedPages() ?? NONE;
  const [hides, setHides] = useState<Readonly<Record<string, SearchHide>>>({});
  const onHide = useCallback((page: string, hide: SearchHide | null) => {
    setHides((now) => {
      const { [page]: _old, ...rest } = now;
      return hide ? { ...rest, [page]: hide } : rest;
    });
  }, []);
  const tools = useTools(pages, hides);
  // The menu's order and names.
  const all = AREAS.map((area) => ({ id: area.id, first: area.own?.[0], sign: area.sign, title: a(area.id), own: tools.filter((x) => x.area === area.id) }))
    .filter((x) => x.own.length > 0);
  // Consecutive singletons share a card but keep their individual menu signs.
  const runs = all.reduce<(typeof all)[]>((done, x) => {
    const last = done.at(-1);
    return x.own.length === 1 && last?.[0]?.own.length === 1 ? [...done.slice(0, -1), [...last, x]] : [...done, [x]];
  }, []);
  const shown = runs.flatMap((run) => (run.length === 1 ? run : [{
    id: run[0]!.id, first: undefined, sign: run[0]!.sign, title: t('everyday'),
    own: run.flatMap((x) => x.own.map((tool) => ({ ...tool, sign: x.sign }))),
  }]));
  const [q = ''] = useSearchParam('q');
  const question = q.trim();
  const hits = useHits(tools, question);
  return (
    <LookPage className={s.page}>
      <SearchHideProbes pages={pages} onHide={onHide} />
      <PageLead sign="hub" title={t('title')} why={t('why')}>
        <Question />
      </PageLead>
      {question ? (
        <Area sign="lens" title={t('found')} count={hits.length}>
          <div aria-live="polite">
            <Rows label={t('found')}>
              {hits.map((h) => (
                <ThingRow key={h.id} sign={h.tool.sign} name={h.action?.label ?? h.tool.name} line={h.action ? h.tool.name : h.tool.line} href={h.action?.to ?? h.tool.href} actions={h.action ? undefined : <ToolMenu tool={h.tool} />} />
              ))}
              {askOn() && <ThingRow sign="ai" name={question} line={t('ask')} onPress={() => void dock.open({ text: question, source: 'tools' })} />}
            </Rows>
            {hits.length === 0 && <p className={s.none}>{t('none')}</p>}
          </div>
        </Area>
      ) : (
        <div className={s.areas}>
          {shown.map(({ id, first, sign, title, own }) => (
            <div key={id}>
              {own[0] && own[0].id === first ? (
                <ToolCard tool={own[0]} rest={own.slice(1)} />
              ) : (
                <Area sign={sign} title={title} count={own.length}>
                  <Rows label={title}>{own.map((x) => <ToolRow key={x.id} tool={x} />)}</Rows>
                </Area>
              )}
            </div>
          ))}
        </div>
      )}
    </LookPage>
  );
}

/** Only a page with a row of its own in the menu can be hidden there: the areas' own pages stand in the strip. */
const canHide = (id: string) => AREAS.some((area) => area.groups.some((g) => g.ids.includes(id)));
/** The Board has its fixed place beside the logo: a pin would show nothing and use up one of the places. */
const canPin = (id: string) => id !== 'board';

function useMenuPlace(id: string) {
  const owner = useCore().account ?? '';
  const prefs = useShellPrefs();
  const flags = prefs.branches?.[owner] ?? [];
  return {
    pinned: canPin(id) && flags.includes(`pin:${id}`),
    hidden: canHide(id) && flags.includes(`hide:${id}`),
    full: flags.filter((f) => f.startsWith('pin:') && f !== 'pin:board').length >= PINS_MAX,
    toggle: (what: 'pin' | 'hide') => prefs.toggleBranch(owner, `${what}:${id}`),
  };
}

function ToolCard({ tool, rest }: { tool: Tool; rest: readonly Tool[] }) {
  const t = useStrings(strings);
  const { pinned, hidden } = useMenuPlace(tool.id);
  return (
    <Area
      title={tool.name}
      href={tool.href}
      sign={tool.sign}
      count={<>{rest.length + 1}{(pinned || hidden) && <span className={s.flag}>{t(pinned ? 'pinned' : 'hidden')}</span>}</>}
      note={tool.line}
      action={<ToolMenu tool={tool} />}
    >
      {rest.length > 0 && <Rows label={tool.name}>{rest.map((x) => <ToolRow key={x.id} tool={x} />)}</Rows>}
    </Area>
  );
}

function ToolRow({ tool }: { tool: Tool }) {
  const t = useStrings(strings);
  const { pinned, hidden } = useMenuPlace(tool.id);
  return <ThingRow sign={tool.sign} name={tool.name} line={tool.line} href={tool.href} end={pinned ? t('pinned') : hidden ? t('hidden') : undefined} actions={<ToolMenu tool={tool} />} />;
}

function ToolMenu({ tool }: { tool: Tool }) {
  const t = useStrings(strings);
  const { pinned, hidden, full, toggle } = useMenuPlace(tool.id);
  const blocked = full && !pinned;
  const own: MenuEntry[] = [
    ...(canPin(tool.id) ? [{ id: 'pin', label: t(pinned ? 'unpin' : 'pin'), isDisabled: blocked, disabledReason: blocked ? t('pinFull') : undefined, onAction: () => toggle('pin') }] : []),
    ...(canHide(tool.id) ? [{ id: 'hide', label: t(hidden ? 'show' : 'hide'), onAction: () => toggle('hide') }] : []),
  ];
  const items: MenuEntry[] = [
    ...tool.actions.map((x) => ({ id: x.id, label: x.label, href: x.to, onAction: () => undefined })),
    ...(tool.actions.length > 0 && own.length > 0 ? ['-' as const] : []),
    ...own,
  ];
  if (items.length === 0) return null;
  return <ActionMenu size="sm" label={t('more', { name: tool.name })} about={{ name: tool.name }} items={items} />;
}
