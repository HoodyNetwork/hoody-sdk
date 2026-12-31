// Why a Bot's chat stands still, in the same note an agent's chat has (kit/chat StateNote).
//   - useFailedNote: its last run failed. It stands at the chat box in place of the failed row, and "Try again" is the box's own send.
//     A plan's limit has its own words and ways (PlanCard, `note`). Words that had files go back into the box only. What another sender wrote is never sent from here.
//   - AwayNote: its computer is off or does not answer, with Start or a new read.
import { hostEnv } from '@core';
import { Disclosure, scrubSecrets, TextButton, useStrings } from '@kit';
import { providerOf } from '@kit/chat/bot';
import { EmptyChat } from '@kit/chat/EmptyChat';
import { Face } from '@kit/chat/Face';
import { StateNote } from '@kit/chat/StateNote';
import { useState, type MutableRefObject, type ReactNode } from 'react';
import { useBotModelSpec, useStartComputer, type BotView, type Computer, type LogRow } from '../data';
import { HoodyOut } from '../../ai/parts/HoodyOut';
import { knownCauseOf, parseBotKey, unansweredOf } from '../logic';
import type { ChatBoxHandle } from './chatBox';
import strings from './BotStop.strings.en.json';

/** The note for the chat box, and the row it stands in place of. `skip`: something else says already why nothing goes on. */
export function useFailedNote(bot: BotView, rows: readonly LogRow[] | undefined, chatBox: MutableRefObject<ChatBoxHandle | null>, skip: boolean, onModel?: () => void): { note?: ReactNode; standsFor: number | null } {
  const t = useStrings(strings);
  const spec = useBotModelSpec(bot.key, bot);
  // The row whose words went again: the note is out of the way while they go, and back when they did not.
  const [went, setWent] = useState<number | null>(null);
  const last = skip || hostEnv().browserPage !== true ? null : unansweredOf(rows);
  // While it works, only the words sent from here keep their failed row away; any other failure stands in the talk.
  const failed = last && bot.turnRunning && went !== last.seq ? null : last;
  const row = failed && rows?.find((r) => r.seq === failed.seq);
  const cause = knownCauseOf(failed?.code);
  // A key that was refused and a conversation that is too long are not cured by trying again: their row says what to do. A plan's own
  // failures are PlanCard's, or say their next step in the row.
  if (!failed || !row || row.say || bot.lead?.backend === 'acp' || cause === 'auth' || cause === 'context_overflow') return { standsFor: null };
  // On its way again: neither the note nor the row it stands for.
  if (went === failed.seq) return { standsFor: failed.seq };
  const limit = cause === 'rate_limit';
  const words = failed.text;
  const again = () => {
    if (failed.files) { chatBox.current?.fill(words); chatBox.current?.focus(); return; }
    setWent(failed.seq);
    void (chatBox.current?.send(words) ?? Promise.resolve(false)).then((kept) => { if (!kept) setWent((x) => (x === failed.seq ? null : x)); });
  };
  const raw = row.raw ?? row.text;
  const more = raw ? <Disclosure heading={false} title={t('wrote')}><p><bdi>{scrubSecrets(raw)}</bdi></p></Disclosure> : undefined;
  const main = words.trim() ? { label: t(failed.files ? 'fill' : 'again'), onPress: again } : undefined;
  const note = (
    <StateNote
      kind={limit ? 'limit' : 'failed'} title={t(limit ? 'limit.title' : 'failed.title')} text={t(failed.foreign ? 'foreign' : limit ? 'limit.text' : 'failed.text')}
      main={main} other={onModel && <TextButton onPress={onModel}>{t('model')}</TextButton>} more={more}
    />
  );
  // On Hoody AI the note names the server and the time, where the account's own reading has them (ai/parts/HoodyOut).
  return { note: limit && spec && providerOf(spec) === 'hoody' ? <HoodyOut computer={parseBotKey(bot.key)?.computerId ?? ''} again={main} onModel={onModel} more={more} fallback={note} /> : note, standsFor: failed.seq };
}

/** Nothing said to it yet: what a Bot is good for, one press away from the chat box. */
export function BotEmpty({ name, chatBox }: { name: string; chatBox: MutableRefObject<ChatBoxHandle | null> }) {
  const t = useStrings(strings);
  return (
    <EmptyChat
      face={<Face kind="bot" name={name} size={96} />} title={name ? t('empty.title', { name }) : t('empty.titleNone')}
      starts={[t('empty.start.watch'), t('empty.start.daily'), t('empty.start.build')]}
      onPick={(words) => { chatBox.current?.fill(words); chatBox.current?.focus(); }}
    />
  );
}

/** `off`: it does not run, so it can be started; else it runs and does not answer. `of`: what stands around it, the chat, another
 *  page of the Bot, or nothing, as the Bot was not read here yet. */
export function AwayNote({ computer, off, of = 'chat', onRetry }: { computer: Computer; off: boolean; of?: 'chat' | 'page' | 'none'; onRetry: () => void }) {
  const t = useStrings(strings);
  const seen = t(of === 'chat' ? 'off.text' : of === 'page' ? 'off.page' : 'off.none');
  const start = useStartComputer();
  // What came of the press: it starts, or it did not. A start nobody knows the outcome of is held (`held`), and can be asked for again.
  const [came, setCame] = useState<'starting' | 'no' | null>(null);
  const held = start.heldComputer(computer.id);
  if (off && came === 'starting' && !held) return <StateNote kind="starting" title={t('off.starting', { computer: computer.name })} text={seen} />;
  if (off && held) return <StateNote kind="off" title={t('off.unsure', { computer: computer.name })} text={seen} main={{ label: t('off.check'), onPress: () => void start.readBack().then((ok) => { if (ok) setCame('starting'); }) }} />;
  if (!off) return <StateNote kind="unreachable" title={t('away.title', { computer: computer.name })} text={t('away.text')} main={{ label: t('again'), onPress: onRetry }} />;
  const paused = computer.shown === 'paused';
  return (
    <StateNote
      kind="off" title={t(paused ? 'off.paused' : 'off.title', { computer: computer.name })} text={came === 'no' ? t('off.failed') : seen}
      main={{
        label: t(paused ? 'off.resume' : 'off.start', { computer: computer.name }), busy: start.running, literal: true,
        onPress: () => { setCame(null); void start.run({ computerId: computer.id, paused }).then((r) => setCame(r.outcome === 'done' ? 'starting' : r.outcome === 'pending' ? null : 'no'), () => setCame('no')); },
      }}
    />
  );
}
