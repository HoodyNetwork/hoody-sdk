// Asking about the opened computer: one field and three requests that fit what the computer shows now. The title says who is asked, and
// is where that is changed: the computer's agent, or one of its Bots. An agent's chat opens at the side, a Bot's own chat opens itself.
import { Button, PixelSign, useGo, usePageLink, useShellData, useStrings } from '@kit';
import { Face } from '@kit/chat';
import { Pick, type PickRow } from '@kit/pick';
import { computerHandle, useCore, useRoomOf } from '@core';
import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { AskBot, AskHere } from '../../../../askhere/links';
import { links as botLinks } from '../../../../bots/links';
import { subjectOf, usePrograms } from '../../../data';
import type { Computer } from '../../../types';
import { useAsCurrent } from '../../elsewhere';
import s from './overview.module.css';
import strings from './strings.en.json';
import { useBotsHere, useWhoAsked, type BotHere } from './whoAsks';

const AGENT = 'agent';

/** Requests that fit now: what is wrong first, then what runs. Never more than three. */
export function useAskExamples(c: Computer, on: boolean): string[] {
  const t = useStrings(strings);
  const room = useRoomOf([c]);
  const mine = usePrograms(c, on).data?.filter((p) => !p.system) ?? [];
  if (!on) return [];
  const failed = mine.find((p) => p.state === 'failed' || p.state === 'ended');
  const runs = mine.find((p) => p.state === 'running');
  return [
    ...(room && room.level !== 'ok' ? [t('ask.try.disk')] : []),
    ...(failed ? [t('ask.try.failed', { program: failed.name })] : []),
    ...(runs ? [t('ask.try.runs', { program: runs.name })] : []),
    ...(mine.length === 0 ? [t('ask.try.first')] : []),
    t('ask.try.what'),
    t('ask.try.updates'),
  ].slice(0, 3);
}

/** Why no agent can be asked here now, and the way to change it; undefined when one can. `running`: it is up. */
export function useAskOff(c: Computer, running: boolean): { why: string; action?: ReactNode } | undefined {
  const t = useStrings(strings);
  const { why } = useAsCurrent(c);
  const { setRealm } = useShellData();
  // The computer's screen has the button that starts it, for who may.
  if (!running) return { why: t(c.server_expired ? 'ask.expired' : 'ask.off', { name: c.name }) };
  if (!why) return undefined;
  if (!setRealm) return { why: t('ask.pinned', { name: c.name }) };
  // One in no realm stands only under All realms.
  const realm = c.realm_ids?.[0];
  return {
    why: t(realm ? 'ask.elsewhere' : 'ask.nowhere', { name: c.name }),
    action: <Button onPress={() => setRealm(realm ?? 'all')}>{t(realm ? 'ask.switch' : 'ask.all')}</Button>,
  };
}

/** Who is asked here, and the others that can be. */
export interface AskedOne {
  /** The Bot that is asked; null with a `name`: it was chosen, and the list of Bots is not read. */
  bot: BotHere | null;
  /** '' = the agent. */
  name: string;
  bots: readonly BotHere[];
  choose: (id: string) => void;
  /** When the last choice was made: the box takes the keyboard after one. */
  grab: RefObject<number>;
  /** The kept choice is not read yet. */
  waits: boolean;
}

/** `running`: the computer is up. Where nobody can be asked there is nobody to choose either. */
export function useAskedOne(c: Computer, running: boolean): AskedOne {
  const served = usePageLink('bots')?.kind === 'hub';
  const read = useBotsHere(c);
  const { realm: shown } = useCore();
  const { kept, ready, keep } = useWhoAsked(c);
  const grab = useRef(0);
  const [, again] = useState(0);
  const on = useAskOff(c, running) === undefined && served;
  const bots = on && read ? read : [];
  // A Bot made later under the same name is another one.
  const bot = bots.find((b) => b.key === kept?.bot && (kept.uid === '' || b.uid === '' || b.uid === kept.uid)) ?? null;
  // A Bot that is missing in a list that was read is gone: the agent is asked, and the title says so.
  const name = bot?.name ?? (on && kept && read === undefined && (shown === 'all' || shown === kept.realm) ? kept.name : '');
  return { bot, name, bots, grab, waits: on && !ready, choose: (id) => { grab.current = Date.now(); keep(bots.find((b) => b.key === id) ?? null); again((n) => n + 1); } };
}

const WHO = '\u0001';

/** Without a Bot there is nothing to choose: the title is words. */
export const hasChoice = (who: AskedOne): boolean => who.bots.length > 0 || who.name !== '';

/** "Ask [an agent] about atlas": the words in the middle are the choice. */
export function AskTitle({ c, who }: { c: Computer; who: AskedOne }) {
  const t = useStrings(strings);
  const go = useGo();
  const [before = '', after = ''] = t('ask.titleWho', { who: WHO, name: c.name }).split(WHO);
  const rows: PickRow[] = [
    { id: AGENT, name: t('ask.agent'), mark: <PixelSign name="ai" size={20} />, sign: 'ai' },
    ...who.bots.map((b): PickRow => ({
      id: b.key, name: b.name, mark: <Face kind="bot" name={b.name} />, sign: 'bot',
      ...(b.asks ? { bits: [{ text: t('ask.needsYou'), tone: 'wait' as const }] } : b.working ? { bits: [{ text: t('ask.working'), tone: 'ok' as const }] } : {}),
    })),
  ];
  return (
    <>
      {before}
      <Pick
        label={t('ask.who')} size="toolbar" plain className={s.who} rows={rows} recent={[]} value={who.bot?.key ?? (who.name === '' ? AGENT : undefined)} onChange={who.choose} onKeep={who.choose}
        placeholder={who.name}
        // In the title the agent has the form its sentence asks for, and no sign: the words read on.
        {...(who.name === '' ? { fieldRow: { id: AGENT, name: t('ask.anAgent') } } : {})}
        add={{ label: t('ask.newBot'), onPress: () => go(botLinks.newBot(computerHandle(c))) }}
      />
      {after}
    </>
  );
}

export function Asking({ c, running, who }: { c: Computer; running: boolean; who: AskedOne }) {
  const t = useStrings(strings);
  const off = useAskOff(c, running);
  const examples = useAskExamples(c, running && !off);
  const { server } = subjectOf(c);
  const about = { kind: 'computer', kindShown: t('ask.kind'), name: c.name, id: c.id };
  if (!off && who.name !== '') return <AskBot about={about} computer={{ id: c.id, name: c.name, project: c.project_id ?? '', server: server ?? '' }} examples={examples} bot={who.bot} name={who.name} grab={who.grab} />;
  return <AskHere about={about} computer={{ ...c, ...(server ? { server_name: server } : {}) }} source={c.name} examples={examples} off={off} grab={who.grab} waits={who.waits} />;
}
