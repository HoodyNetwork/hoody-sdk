// A dashboard tile in the terminal: the same card with the same words (tile.read.ts, tile.words.ts), its figure as one
// bold line, its level as a bar across the card, its chart as block glyphs. A page of the person's computer is a line
// that says it opens in a browser. Every state is told by a word, so it reads without colour.
import { useState, type ReactNode } from 'react';
import type * as Web from './Tile';
import { Box, Text, TONE_MARK, type Colour } from '../../term/prim';
import { Button, LinkButton } from '../controls/Button';
import { Link } from '../controls/Link';
import { StatusPill } from '../data/Display';
import { StaticTable } from '../data/StaticTable';
import { formatRelative } from '../format';
import { Widget } from '../layouts/Layouts';
import type { MenuEntry } from '../overlays/Menu';
import { openOutside } from '../states/openOutside';
import { EmptyState, Skeleton } from '../states/States';
import { Chart } from '../widgets/Chart';
import { figure, figureInFull } from '../widgets/figures.pure';
import { WebFrame } from '../widgets/WebFrame';
import { Meter, Sparkline, WidgetList, WidgetRow } from '../widgets/Widgets';
import { shownOf } from './example.read';
import { Missing } from './Missing';
import { ownOf, pageOf, type Body, type Cell, type ComputerLine } from './tile.read';
import { buttonLines, cellTime, changeWords, footWords, lateWords, levelWords, rowNeed, shareWords, STATE_TONE, stateSays, troubleWords, useTileStrings, valueForm, type OnTileAct, type TileT } from './tile.words';

export type { TileAct, TileProps, TileSources } from './Tile';

/** One cell as words. A state keeps its mark (StatusPill). */
function cellOf(t: TileT, c: Cell): ReactNode {
  switch (c.as) {
    case 'text': return c.text;
    case 'figure': return c.look ? <Text colour="warn">{`${TONE_MARK.warn} ${figure(c.v, c.form)}`}</Text> : figure(c.v, c.form);
    case 'trouble': return troubleWords(t, c.why).title;
    case 'time': return cellTime(c);
    case 'state': return <StatusPill tone={c.tone ? STATE_TONE[c.tone] : 'neutral'}>{stateSays(t, c.tone, c)}</StatusPill>;
    case 'none': return t('cell.none');
  }
}

function BodyOf({ body, title, asTable, onAct, waitsFor }: { body: Body; title: string; asTable: boolean; onAct?: OnTileAct; waitsFor?: Web.TileProps['waitsFor'] }): ReactNode {
  const t = useTileStrings();
  switch (body.b) {
    case 'number': {
      const good = body.change?.good;
      const colour: Colour = good === true ? 'ok' : good === false ? 'danger' : 'muted';
      const line = body.line?.filter((v): v is number => v !== null) ?? [];
      return (
        <Box dir="column" shrink={0}>
          <Text colour={body.look ? 'warn' : 'ink'} bold>{body.look ? `${TONE_MARK.warn} ` : ''}{figure(body.v, valueForm(body))}</Text>
          {body.change && <Text colour={colour}>{body.change.by > 0 ? '▲ ' : body.change.by < 0 ? '▼ ' : ''}{changeWords(t, body)}</Text>}
          {line.length > 1 && <Sparkline points={line} label={t('line', { title })} />}
        </Box>
      );
    }
    case 'meter': {
      const most = figureInFull(body.most, body.form);
      const value = figureInFull(body.v, valueForm(body));
      const share = shareWords(t, body);
      return (
        <Box dir="column" shrink={0}>
          <Text><Text colour="ink" bold>{figure(body.v, valueForm(body))}</Text>{body.form.as !== 'percent' && <Text colour="muted"> {t('meter.of', { most })}</Text>}</Text>
          <Meter value={body.pct} tone={body.tone} size="fill" label={t('meter.label', { title, value, most })} words={levelWords(t, body)} />
          {share !== '' && <Text colour={body.tone === 'neutral' ? 'muted' : body.tone}>{body.tone === 'neutral' ? '' : `${TONE_MARK[body.tone]} `}{share}</Text>}
        </Box>
      );
    }
    case 'chart':
      return <Chart label={title} kind={body.kind} series={body.series.map((x) => ({ ...x, name: x.name || title }))} times={body.times} labels={body.labels} form={body.form} table={asTable} />;
    case 'table':
      return <StaticTable label={title} columns={body.columns.map((c) => ({ id: c.id, label: c.head }))} rows={body.rows.map((r, i) => ({ id: String(i), cells: r.map((c) => cellOf(t, c)) }))} />;
    case 'computers': {
      const restOf = (r: ComputerLine): ReactNode => {
        const n = rowNeed(t, r, body.rows, onAct !== undefined, waitsFor);
        if (!n) return t('read.wait');
        return (
          <>
            {n.words}{' '}
            {n.choose && <Button size="sm" variant="secondary" onPress={() => onAct?.({ act: 'choose', own: r.own })}>{n.choose}</Button>}
            {n.again && onAct && <Button size="sm" variant="secondary" onPress={() => onAct({ act: 'again', own: [r.own] })}>{t('again')}</Button>}
          </>
        );
      };
      return (
        <StaticTable
          label={title}
          columns={[{ id: 'name', label: t('read.name') }, ...body.reads.map((x) => ({ id: x, label: t(`read.${x}`) }))]}
          rows={body.rows.map((r) => {
            const late = 'cells' in r && r.late ? `: ${lateWords(t, r.at, r.late)}` : '';
            const name = onAct && r.to ? <><Link href={r.to}>{r.name}</Link>{late}</> : `${r.name}${late}`;
            return { id: r.id, cells: [name, ...('cells' in r ? r.cells.map((c) => cellOf(t, c)) : [])], ...('cells' in r ? {} : { rest: restOf(r) }) };
          })}
        />
      );
    }
    case 'list':
      return (
        <WidgetList label={title}>
          {body.rows.map((r) => {
            const beside = [r.small, r.web?.host, r.at !== undefined ? formatRelative(r.at) : '', stateSays(t, r.state, r)].filter(Boolean);
            return <WidgetRow key={r.id} label={r.name} href={r.to ?? r.web?.url} tone={r.state ? STATE_TONE[r.state] : undefined} meta={beside.length ? beside.join(' · ') : undefined} />;
          })}
        </WidgetList>
      );
    case 'state': {
      const tone = body.tone ? STATE_TONE[body.tone] : null;
      return (
        <Box dir="column" shrink={0}>
          <Text colour={tone ?? 'ink'} bold>{tone ? `${TONE_MARK[tone]} ` : ''}{stateSays(t, body.tone, body)}</Text>
          {body.says && <Text colour="muted">{body.says}</Text>}
        </Box>
      );
    }
    case 'note': return <Text colour="ink">{body.text}</Text>;
    case 'links':
      return <WidgetList label={title}>{body.links.map((l) => <WidgetRow key={l.id} label={l.name} href={l.to ?? l.web?.url} meta={l.web?.host} />)}</WidgetList>;
    case 'frame': return <WebFrame url={body.url} name={body.name || title} />;
    case 'buttons':
      return (
        <Box dir="column" shrink={0} sem={{ role: 'list' }}>
          {buttonLines(t, body.buttons, onAct !== undefined, waitsFor).map((x) => {
            if ('needs' in x) {
              const { choose } = x;
              return (
                <Box key={x.id} dir="row" gap={1} shrink={0}>
                  {choose && <Button size="sm" variant="secondary" onPress={() => onAct?.({ act: 'choose', own: choose.own })}>{choose.words}</Button>}
                  <Text colour="muted">{x.needs}</Text>
                </Box>
              );
            }
            const { b, words, settle } = x;
            const { to, url } = b.is;
            return (
              <Box key={x.id} dir="row" gap={1} shrink={0}>
                {to && onAct ? <LinkButton size="sm" variant="secondary" href={to}>{words}</LinkButton>
                  : <Button size="sm" variant="secondary" isDisabled={!onAct || (!url && x.off)} onPress={() => (url ? openOutside(url) : onAct?.({ act: 'do', own: b.own, do: b.act }))}>{words}</Button>}
                {x.beside ? <Text colour={x.bad ? 'danger' : 'muted'}>{x.beside}</Text> : null}
                {settle?.check && onAct && <Button size="sm" variant="secondary" onPress={() => onAct({ act: 'check', own: b.own, do: b.act })}>{t('held.check')}</Button>}
                {settle && onAct && <Button size="sm" variant="secondary" onPress={() => onAct({ act: 'forget', own: b.own, do: b.act, hold: settle.id })}>{t('held.forget')}</Button>}
              </Box>
            );
          })}
          {!onAct && <Text colour="muted">{t('last.preview')}</Text>}
        </Box>
      );
  }
}

/** Terminal Tile: draw one tile of a dashboard. */
export const Tile: typeof Web.Tile = ({ tile, sources, onAct: act, canAsk = false, waitsFor }) => {
  const t = useTileStrings();
  const [asTable, setAsTable] = useState(false);
  const { draw, example } = shownOf(tile, sources);
  // Nothing on an example can be pressed, and the Hub says what it is, from no word of the design.
  const onAct = example ? undefined : act;
  const label = example ? t('example.of', { title: tile.title }) : tile.title;
  const body = draw.s === 'draw' ? draw.body : null;
  const more = body && (body.b === 'table' || body.b === 'list') ? body.more : 0;
  const foot = draw.s === 'draw' && (draw.late || draw.also) ? draw : null;
  const menu: MenuEntry[] = [];
  if (body?.b === 'chart' && !example) menu.push({ id: 'view', label: t(asTable ? 'view.chart' : 'view.table'), onAction: () => setAsTable((v) => !v) });
  if (body?.b === 'frame') menu.push({ id: 'open', label: t('open.page'), onAction: () => openOutside(body.url) });
  const page = onAct ? pageOf(tile, sources) : null;
  return (
    <Widget title={tile.title} actions={example ? <Text colour="muted">{t('example')}</Text> : undefined} menu={menu.length ? menu : undefined} viewAll={page === null ? undefined : { href: page, label: t('open.hub'), end: true }}>
      <Box dir="column" shrink={0}>
        {draw.s === 'loading' && <Skeleton variant="widget" />}
        {draw.s === 'empty' && <EmptyState size="compact" title={t('empty')} />}
        {draw.s === 'no' && <Missing why={draw.why} tile={tile} small={false} canAsk={canAsk} onAct={onAct} waitsFor={waitsFor} />}
        {body && <BodyOf body={body} title={label} asTable={asTable && !example} onAct={onAct} waitsFor={waitsFor} />}
        {more > 0 && <Text colour="muted">{t('more', { count: more })}</Text>}
        {foot && (
          <Box dir="row" gap={1} shrink={0} sem={{ role: 'status' }}>
            <Text colour={foot.late || foot.also?.w !== 'part' ? 'warn' : 'muted'}>{footWords(t, foot)}</Text>
            {foot.late && onAct && <Button size="sm" variant="secondary" onPress={() => onAct({ act: 'again', own: ownOf(tile) })}>{t('again')}</Button>}
          </Box>
        )}
      </Box>
    </Widget>
  );
};
