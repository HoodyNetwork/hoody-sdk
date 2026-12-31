// A Bot in another page's tile (the bots page's tile view: a Bot on the Board). The host gives only
// the Bot's row key (`<computer>~<realm>~<id>`) and never imports this page.
//
// Contract, in plain words:
//   - It shows what the Bots page shows of one Bot without its settings: the name and status, and the Activity log.
//     Hiding task updates is the tile's own state, never the host page's URL.
//   - Nothing is decided in the tile. While a gate waits, a line in place of the card says what waits (what the Bot asks,
//     on which computer; the Bot is the tile's name) with ONE action, Open in Bots: the Bot on its own page, where its card
//     decides (the Bots page's own decision, proof and lock). A Bot of another realm than the one in view (not All realms,
//     not a Global Bot) is not opened from here: the line says which realm to switch to.
//   - A key that names no Bot of this account (deleted, its computer stopped, a key from another account's Board) says
//     the Bot isn't here any more, with Open Bots; it never guesses another Bot.
//   - Open in Bots goes to the Bot on its own page (the header's, or the waiting line's while a gate waits: one at a time).
//   - A refresh that fails keeps the last answer on screen with the load error and its retry above it.
//   - Everything the tile keeps (older log rows, hide tasks) belongs to one Bot: a new key starts the tile afresh, so
//     nothing of one Bot is shown as another's.
//   - A malformed key reads nothing (no computers list, no Bot lists).
import { realmLabel, useCore } from '@core';
import { Band, Button, CHAT_GROUND, EmptyState, ErrorState, Skeleton, StatusPill, TextButton, useGo, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import { LOG_POLL_MS, useComputers, useLoadOlder, useLog, type Gate, type LogRow } from './data';
import { links } from './links';
import { manageBotsHref } from './menu/manage';
import { parseBotKey, statusOf, withOlder } from './logic';
import { gateViewOf } from './model-adapters';
import { ActivityLog } from './parts/ActivityTab';
import { STATUS_TONE } from './parts/Bits';
import strings from './strings.en.json';
import s from './tile.module.css';
import { useScreenState, useTileBot } from './tileState';

export default function BotTile({ target }: { target: string }) {
  if (!parseBotKey(target)) return <Gone />;
  return <BotTileBody key={target} botKey={target} />;
}

function Gone() {
  const t = useStrings(strings);
  const go = useGo();
  return <EmptyState size="sm" icon="not-found" title={t('bot.gone')} body={t('tile.goneBody')} action={<Button onPress={() => go(manageBotsHref)}>{t('tile.openList')}</Button>} />;
}

function BotTileBody({ botKey: key }: { botKey: string }) {
  const box = useRef<HTMLDivElement>(null);
  const seen = useScreenState(box);
  // The tile's root fills the Board tile's body: a column of definite height, so the Bot's tile takes the
  // height the Board gives it and the log's box (.tileLog) the height left under the header and the card.
  return (
    <div ref={box} className={`${s.root} ${CHAT_GROUND}`} data-bot-tile-root="">
      <BotTileState botKey={key} onScreen={seen !== false} admitted={seen === true} />
    </div>
  );
}

function BotTileState({ botKey: key, onScreen, admitted }: { botKey: string; onScreen: boolean; admitted: boolean }) {
  const t = useStrings(strings);
  const go = useGo();
  const at = useTileBot(key, onScreen, admitted);
  // The log is read only once the Bot shows (not while it loads, failed or is gone), and polled only while the tile is on screen.
  const logQ = useLog(at.show === 'ready' ? key : undefined, { poll: onScreen });
  // Back on screen after its poll was off: the rows shown may be a while behind, so they are read at once (and stay shown
  // meanwhile) unless the last read is younger than one poll.
  const readLog = useRef({ logQ, ready: at.show === 'ready' });
  readLog.current = { logQ, ready: at.show === 'ready' };
  const wasOn = useRef(onScreen);
  useEffect(() => {
    const back = onScreen && !wasOn.current;
    wasOn.current = onScreen;
    const { logQ: q, ready } = readLog.current;
    // cancelRefetch false: a read still on its way (a quick return during a slow one) is joined, never cancelled and sent again.
    if (back && ready && Date.now() - q.dataUpdatedAt >= LOG_POLL_MS) void q.refetch({ cancelRefetch: false });
  }, [onScreen]);
  const loadOlder = useLoadOlder(key);
  const [older, setOlder] = useState<{ key: string; rows: LogRow[]; hasOlder: boolean } | null>(null);
  const [hideTasks, setHideTasks] = useState(false);
  const bot = at.bot;
  // Older rows belong to the conversation they were loaded in: after a restart none of them stands in the new one.
  const olderKey = `${bot?.uid ?? ''}|${bot?.sessionId ?? ''}`;

  if (at.show === 'loading') return <Skeleton variant="detail" rows={4} />;
  if (at.show === 'error') return <ErrorState size="compact" title={t('bot.loadError')} error={at.error} onRetry={at.retry} />;
  if (at.show === 'gone' || !bot) return <Gone />;

  const status = statusOf(bot);
  const page = logQ.page ? withOlder(logQ.page, older?.key === olderKey ? older : null) : undefined;
  return (
    <div className={s.tile} data-bot-tile={key}>
      <div className={s.tileHead}>
        <span className={s.tileName} dir="auto">
          {bot.name}
        </span>
        <StatusPill tone={STATUS_TONE[status]} dot>
          {t(`status.${status}`)}
        </StatusPill>
        {bot.gate == null && <TextButton onPress={() => go(links.item(key))}>{t('tile.open')}</TextButton>}
      </div>
      {at.refreshFailed && <ErrorState size="compact" title={t('bot.loadError')} error={at.error} onRetry={at.retry} />}
      {bot.gate != null && <WaitingLine botKey={key} gate={bot.gate} />}
      {/* The log scrolls in its own box: the tile's header and waiting card stay where they are while it follows its end. */}
      <div className={s.tileLog} data-tile-log="">
        <ActivityLog
          page={page}
          loading={logQ.isPending}
          error={logQ.isError}
          onRetry={() => void logQ.refetch()}
          loadingOlder={loadOlder.running}
          olderFailed={loadOlder.outcome === 'failed'}
          onLoadOlder={() => {
            const before = page?.rows[0]?.seq;
            if (before === undefined) return;
            void loadOlder.run({ before }).then((r) => {
              const got = r.data;
              if (r.outcome === 'done' && got) setOlder((cur) => ({ key: olderKey, rows: [...got.rows, ...(cur?.key === olderKey ? cur.rows : [])], hasOlder: got.hasOlder }));
            });
          }}
          hideTasks={hideTasks}
          onHideTasks={setHideTasks}
        />
      </div>
    </div>
  );
}

/** What waits in the tile, in place of the card: what the Bot asks (the card's own words) and on which computer, with Open
 *  in Bots, where its card decides. Never a decision control. `data-gate-wrap`: what the Board measures and brings into
 *  view (pages/board outOfView). A Bot of another realm than the one in view is not opened from here: the line names the
 *  realm to switch to (the Bots page decides in the realm in view). */
function WaitingLine({ botKey: key, gate }: { botKey: string; gate: Gate }) {
  const t = useStrings(strings);
  const go = useGo();
  const core = useCore();
  const computers = useComputers();
  const k = parseBotKey(key);
  const computer = computers.data?.find((c) => c.id === k?.computerId)?.name || k?.computerId || '';
  const view = gateViewOf(gate);
  const action = ((view.kind === 'question' ? view.question : view.detail) ?? '').trim();
  const away = !!k && k.realm !== 'global' && core.realm !== 'all' && k.realm !== core.realm;
  const named = k ? realmLabel(k.realm) : null;
  const realm = named && (named.kind === 'alias' || named.kind === 'short') ? named.text : (k?.realm ?? '');
  const text = away ? t('tile.waitingRealm', { realm }) : action ? t('tile.waiting', { computer, action }) : t('tile.waitingBare', { computer });
  // A band in the tile (kit Band: one sentence, its one action), never a live region: the Board says a waiting tile out
  // of sight in its own polite line.
  return (
    <div className={s.tileWaiting} data-gate-wrap="">
      <Band
        size="table"
        tone="accent"
        live="off"
        icon="clock"
        actions={
          away ? undefined : (
            <Button size="sm" variant="secondary" onPress={() => go(links.item(key))}>
              {t('tile.open')}
            </Button>
          )
        }
      >
        <span dir="auto">{text}</span>
      </Band>
    </div>
  );
}
