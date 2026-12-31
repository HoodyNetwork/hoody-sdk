// The running browsers in the terminal: a list instead of the wall of pictures, what waits for the person first. A row says what is
// open, what the browser does and on which computer, and has its address and Stop. Its name opens it.
//
// The order, the words and the calls are the page's own (view.tsx, farm.ts, data.ts); this only draws them. A picture is never asked
// for here: taking one counts as use and would keep an unused browser running.
import { ActionMenu, Button, ConfirmDialog, CopyButton, SegmentedControl, Skeleton, TextButton, showErrorToast, showToast, useGo, useSearchParam, useStrings } from '@kit';
import { Box, Text, cellWidth } from '@term/prim';
import { useState } from 'react';
import { Area, StateWord } from '@kit/look';
import { stopAll } from './data';
import { addressesOf, useDoing, useTitle } from './farm';
import { browserLink } from './links';
import { doingOf, isIdle, type Doing, type Item } from './logic';
import { openedWord } from './openedWord';
import type * as Web from './Wall';
import strings from './strings.en.json';

const KINDS = ['all', 'waits', 'works', 'free'] as const;
const NAME_MOST = 36;

/** Stops browsers after one question that names them. Giving them to an agent stays with the web. */
export const useBulk: typeof Web.useBulk = (stopped) => {
  const t = useStrings(strings);
  const title = useTitle();
  const [stopping, setStopping] = useState<readonly Item[]>();
  const [busy, setBusy] = useState(false);
  const stop = async () => {
    const rows = stopping ?? [];
    setBusy(true);
    const done = await stopAll(rows.flatMap((row) => row.entry ?? []));
    setBusy(false);
    setStopping(undefined);
    if (done === rows.length) stopped();
    showToast({ tone: done === rows.length ? 'ok' : 'warn', title: done === rows.length ? t('stoppedN', { count: done }) : t('stoppedSome', { done, of: rows.length }) });
  };
  const dialog = stopping && (
    <ConfirmDialog isOpen onOpenChange={(open) => { if (!open && !busy) setStopping(undefined); }} overlayId="browsers-stop-many" sign="web"
      title={t('stopN', { count: stopping.length })} confirmLabel={t('stopN', { count: stopping.length })} tone="danger" busy={busy}
      body={(
        <Box dir="column" shrink={0}>
          {stopping.map((row) => <Text key={row.id}>{[title(row), t('address', { computer: row.host.name, n: row.index })].join('  ')}</Text>)}
          <Text colour="muted">{t('whyStopMany', { count: stopping.length })}</Text>
        </Box>
      )}
      onConfirm={() => { void stop().catch((error: unknown) => showErrorToast(t('changeError'), error)); }} />
  );
  return { hand: () => undefined, askStop: setStopping, dialog };
};

/** Choosing several is for the web's wall: here each row has its Stop, and the menu stops the unused ones together. */
export const Picked: typeof Web.Picked = () => <></>;

export const FarmMenu: typeof Web.FarmMenu = ({ rows, bulk, lookup, reload }) => {
  const t = useStrings(strings);
  const idle = rows.filter(isIdle);
  return <ActionMenu label={t('more')} title={t('title')} size="sm" items={[
    { id: 'idle', label: t('stopIdle', { count: idle.length }), icon: 'stop', isDisabled: !idle.length, disabledReason: t('noIdle'), onAction: () => bulk.askStop(idle) },
    { id: 'number', label: t('number'), icon: 'search', onAction: lookup },
    { id: 'reload', label: t('refresh'), icon: 'reload', onAction: reload },
  ]} />;
};

/** A tile is a picture; the list has rows. */
export const Tile: typeof Web.Tile = () => <></>;

function BrowserRow({ row, nameWidth, wordsWidth, placeWidth, stop }: { row: Item; nameWidth: number; wordsWidth: number; placeWidth: number; stop: () => void }) {
  const t = useStrings(strings);
  const go = useGo();
  const name = useTitle()(row);
  const { doing, words } = useDoing()(row);
  const { entry } = row;
  const cdp = entry?.session?.cdp;
  const locked = !entry || !!entry.busy || !!entry.reading || !!entry.hold || !!entry.error;
  return (
    <Box dir="row" wrap gapX={2} shrink={0} sem={{ role: 'listitem' }}>
      <Box width={nameWidth} shrink={0}><TextButton onPress={() => go(browserLink(row.id))}>{name}</TextButton></Box>
      <Box width={wordsWidth} shrink={0}><StateWord tone={openedWord(doing)} label={words} /></Box>
      <Box width={placeWidth} shrink={0}><Text colour="muted">{placeOf(row)}</Text></Box>
      <Box dir="row" gapX={2} shrink={0}>
        <Button size="sm" isDisabled={locked} onPress={stop}>{t('stopPicked')}</Button>
        {cdp && <CopyButton secret withLabel label={t('cdp')} getValue={() => cdp} />}
      </Box>
    </Box>
  );
}

/** The computer, and the browser's number from the second on, as on the web. */
const placeOf = (row: Item): string => (row.index > 1 ? `${row.host.name} · ${row.index}` : row.host.name);

export const Wall: typeof Web.Wall = ({ rows, reading, lookup, reload }) => {
  const t = useStrings(strings);
  const title = useTitle();
  const says = useDoing();
  const [kindParam] = useSearchParam('show');
  const kind = KINDS.find((id) => id === kindParam) ?? 'all';
  const bulk = useBulk(() => undefined);
  const count = (id: Doing) => rows.filter((row) => doingOf(row) === id).length;
  const shown = rows.filter((row) => kind === 'all' || doingOf(row) === kind);
  const most = (words: readonly string[]) => Math.max(1, ...words.map(cellWidth));
  const all = addressesOf(shown);
  const nameWidth = Math.min(NAME_MOST, most(shown.map(title)));
  // The state's own sign and the cell after it.
  const wordsWidth = most(shown.map((row) => says(row).words)) + 2;
  const placeWidth = most(shown.map(placeOf));
  return (
    <Area title={t('wall')} sign="web" count={rows.length || undefined} mainList
      action={<>
        <CopyButton secret withLabel label={t('copyAll')} isDisabled={!all} getValue={() => all} />
        <FarmMenu rows={rows} bulk={bulk} lookup={lookup} reload={reload} />
      </>}>
      {rows.length > 0 && <SegmentedControl label={t('show')} param="show" items={KINDS.map((id) => ({ id, label: t(`show.${id}`), count: id === 'all' ? rows.length : count(id) }))} />}
      {!rows.length && reading && <Skeleton rows={4} />}
      {!shown.length && !(reading && !rows.length) && (
        <Box dir="column" shrink={0}>
          <Text bold>{t(rows.length ? 'noneShown' : 'noneRun')}</Text>
          {!rows.length && <Text colour="muted">{t('noneRunWhy')}</Text>}
        </Box>
      )}
      {shown.length > 0 && (
        <Box dir="column" shrink={0} sem={{ role: 'list', name: t('wall') }}>
          {shown.map((row) => (
            <BrowserRow key={row.id} row={row} stop={() => bulk.askStop([row])} nameWidth={nameWidth} wordsWidth={wordsWidth} placeWidth={placeWidth} />
          ))}
        </Box>
      )}
      {bulk.dialog}
    </Area>
  );
};
