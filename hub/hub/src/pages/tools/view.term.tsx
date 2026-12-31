// All tools in the terminal: the same tools, areas, actions and search as on the web (catalogue.ts), as plain rows. A row's name opens
// it, and its actions stand in its menu. Pins and hidden rows belong to the web's left menu, so nothing about them is said here.
import { ActionMenu, Link, useGo, useSearchParam, useStrings, type SearchHide } from '@kit';
import { Box, Text, cellWidth } from '@term/prim';
import { useCallback, useState } from 'react';
import { Area, LookPage, PageLead } from '@kit/look';
import { AREAS } from '../../shell/areas';
import areaWords from '../../shell/areas.strings.en.json';
import { useServedPages } from '../../shell/pageLinks';
import { SearchHideProbes } from '../../shell/search/hide';
import { Question } from './Question';
import { useHits, useTools, type Hit, type Tool } from './catalogue';
import strings from './strings.en.json';
import type Web from './view';

const NONE: readonly [] = [];

/** One line a tool: the name, what it is for, and its places and actions behind the menu. */
function ToolRow({ tool, action, width }: { tool: Tool; action?: Hit['action']; width: number }) {
  const t = useStrings(strings);
  const go = useGo();
  // The terminal's menu runs the action of a row and knows no links.
  const items = action ? [] : tool.actions.map((x) => ({ id: x.id, label: x.label, onAction: () => go(x.to) }));
  const line = action ? tool.name : tool.line;
  return (
    <Box dir="row" gapX={2} shrink={0} sem={{ role: 'listitem' }}>
      <Box width={width} shrink={0}><Link variant="plain" href={action?.to ?? tool.href}>{action?.label ?? tool.name}</Link></Box>
      <Box grow={1} shrink={1} minWidth={0}>{line && <Text colour="muted">{line}</Text>}</Box>
      {items.length > 0 && <ActionMenu size="sm" label={t('more', { name: tool.name })} about={{ name: tool.name }} items={items} />}
    </Box>
  );
}

const widest = (names: readonly string[]) => Math.max(1, ...names.map(cellWidth));

const Tools: typeof Web = () => {
  const t = useStrings(strings);
  const a = useStrings(areaWords);
  const pages = useServedPages() ?? NONE;
  const [hides, setHides] = useState<Readonly<Record<string, SearchHide>>>({});
  const onHide = useCallback((page: string, hide: SearchHide | null) => {
    setHides((now) => {
      const { [page]: _old, ...rest } = now;
      return hide ? { ...rest, [page]: hide } : rest;
    });
  }, []);
  const tools = useTools(pages, hides);
  const [q = ''] = useSearchParam('q');
  const question = q.trim();
  const hits = useHits(tools, question);
  const areas = AREAS.map((area) => ({ id: area.id, title: a(area.id), own: tools.filter((x) => x.area === area.id) })).filter((x) => x.own.length > 0);
  // One column for all names, so the lines beside them start at the same place in every area.
  const width = widest(tools.map((x) => x.name));
  return (
    <LookPage>
      {/* Draws nothing: it reads what each page's view leaves out now. */}
      <SearchHideProbes pages={pages} onHide={onHide} />
      <PageLead title={t('title')}>
        <Question />
      </PageLead>
      {question ? (
        <Area title={t('found')} count={hits.length} mainList>
          {hits.length === 0 ? <Text colour="muted">{t('none')}</Text> : (
            <Box dir="column" shrink={0} sem={{ role: 'list', name: t('found') }}>
              {hits.map((h) => <ToolRow key={h.id} tool={h.tool} {...(h.action ? { action: h.action } : {})} width={widest(hits.map((x) => x.action?.label ?? x.tool.name))} />)}
            </Box>
          )}
        </Area>
      ) : areas.map(({ id, title, own }) => (
        <Area key={id} title={title}>
          <Box dir="column" shrink={0} sem={{ role: 'list', name: title }}>{own.map((x) => <ToolRow key={x.id} tool={x} width={width} />)}</Box>
        </Area>
      ))}
    </LookPage>
  );
};
export default Tools;
