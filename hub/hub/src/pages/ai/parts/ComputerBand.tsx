// ComputerBand: the open chat's one recovery band, under its header, when the chat's own computer cannot serve it now: the
// computer still being looked up (or not found, or the list unread), or found but stopped, on its way up, failed, or its agent
// not answering. One sentence and at most two ways forward, in this order: the one that resolves it as a small Button (Start
// it in place, Try again), then a TextButton (Open computer: its page on Computers; View computers when no one computer is
// named). Nothing here sends a message or changes the top bar; Start is the source's own (one start, a lost answer read
// back from the computer, the chat opens by itself once its agent answers).
// ComputerNotice: the same words and ways where a chat list stands empty for that reason.
import { hostEnv } from '@core';
import { Band, Button, Notice, Row, TextButton, followPageLink, useGo, usePageLink, useStrings, type IconName } from '@kit';
import { StateNote, type StateNoteKind } from '@kit/chat/StateNote';
import type { ReactNode } from 'react';
import { links as computerLinks } from '../../computers/links';
import strings from './Conversation.strings.en.json';

export type ComputerBandState =
  | { k: 'finding' }
  /** The browser is offline and the computers were not read: the chat opens by itself once back online, so nothing to press. */
  | { k: 'offline' }
  | { k: 'listFailed' | 'notYet'; retry: () => void }
  /** `realm`: the one realm shown (its name), null under All realms. */
  | { k: 'missing'; retry: () => void; realm: string | null }
  /** Two computers have the chat's name: renaming one tells them apart, and the chat list then names the chat's own (this address may
   *  name the other one). */
  | { k: 'ambiguous' }
  /** The chat's computer has another name now, so this address no longer names it: the chat list has the new one. */
  | { k: 'renamed' }
  /** The link names a realm this sign-in cannot act in (a sign-in bound to one other realm), or no realm it can read. */
  | { k: 'otherRealm' }
  /** `refused`: the last Start was refused (the computer stays stopped): said, in warn tone, with Start and Open computer kept.
   *  `expired`: its server ended, so no Start: said with why. */
  | { k: 'stopped'; computer: string; handle: string; start: (() => void) | null; starting: boolean; refused?: boolean; expired?: boolean }
  | { k: 'starting' | 'provisioning'; computer: string; handle: string }
  | { k: 'failed' | 'unreachable' | 'noSource'; computer: string; handle: string; retry: (() => void) | null };

interface Act { label: string; onPress: () => void; literal?: true; busy?: boolean }

/** What the state says, and its ways forward. */
function useWords(state: ComputerBandState) {
  const t = useStrings(strings);
  const go = useGo();
  const page = usePageLink('computers');
  const toPage = (href: string): (() => void) | null => (page ? () => (page.kind === 'hub' ? go(href) : followPageLink(page, go)) : null);
  const acts: Act[] = [];
  const add = (label: string, onPress: (() => void) | null, more: Partial<Act> = {}) => { if (onPress) acts.push({ label, onPress, ...more }); };
  const retry = 'retry' in state ? state.retry : null;
  const open = 'handle' in state ? toPage(computerLinks.item(state.handle)) : null;
  let text: string, tone: 'neutral' | 'warn' = 'warn', icon: IconName | undefined;
  switch (state.k) {
    case 'finding': text = t('conv.at.finding'); tone = 'neutral'; icon = 'hourglass'; break;
    case 'offline': text = t('conv.at.offline'); break;
    case 'listFailed': text = t('conv.at.listFailed'); add(t('conv.at.retry'), retry); break;
    case 'notYet': text = t('conv.at.notYet'); add(t('conv.at.retry'), retry); break;
    case 'missing':
      text = state.realm ? t('conv.at.missingRealm', { realm: state.realm }) : t('conv.at.missing');
      add(t('conv.at.retry'), retry);
      add(t('conv.at.list'), toPage(computerLinks.list));
      break;
    case 'ambiguous': case 'renamed': text = t(state.k === 'renamed' ? 'conv.at.renamed' : 'conv.at.ambiguous'); add(t('conv.at.list'), toPage(computerLinks.list)); break;
    case 'otherRealm': text = t('conv.at.otherRealm'); break;
    case 'stopped':
      // Its own icon (the computer), never the paused agents' band's.
      if (state.refused && !state.starting && !state.expired) text = t('conv.at.startFailed', { computer: state.computer });
      else { text = t(state.expired ? 'conv.at.expired' : 'conv.at.stopped', { computer: state.computer }); tone = 'neutral'; icon = 'computer'; }
      add(t('conv.at.start', { computer: state.computer }), state.start, { literal: true, busy: state.starting });
      add(t('conv.at.open'), open);
      break;
    case 'starting': case 'provisioning':
      text = t(state.k === 'starting' ? 'conv.at.starting' : 'conv.at.provisioning', { computer: state.computer }); tone = 'neutral'; icon = 'hourglass';
      add(t('conv.at.open'), open);
      break;
    case 'failed':
      text = t('conv.at.failed', { computer: state.computer });
      add(t('conv.at.open'), open);
      add(t('conv.at.retry'), retry);
      break;
    default:
      text = t(state.k === 'unreachable' ? 'conv.at.unreachable' : 'conv.at.noSource', { computer: state.computer });
      add(t('conv.at.retry'), retry);
      add(t('conv.at.open'), open);
  }
  const [first, ...rest] = acts;
  const actions = first ? (
    <>
      <Button size="sm" variant="secondary" {...(first.literal ? { literal: true } : {})} {...(first.busy ? { busy: true } : {})} onPress={first.onPress}>{first.label}</Button>
      {rest.map((a) => <TextButton key={a.label} {...(a.literal ? { literal: true } : {})} onPress={a.onPress}>{a.label}</TextButton>)}
    </>
  ) : undefined;
  return { text, tone, icon, actions, first, rest };
}

/** Which of the chat's states this is, for its sign. */
const NOTE: Partial<Record<ComputerBandState['k'], StateNoteKind>> = { stopped: 'off', starting: 'starting', provisioning: 'starting', finding: 'starting' };

/** In a browser the same note as every other reason a chat stands still (kit/chat StateNote); in the terminal a band. */
export function ComputerBand({ state }: { state: ComputerBandState }) {
  const { text, tone, icon, actions, first, rest } = useWords(state);
  if (hostEnv().browserPage === true) {
    return (
      <StateNote
        band={state.k} kind={NOTE[state.k] ?? 'unreachable'} title={text} main={first}
        other={rest.length > 0 ? rest.map((a) => <TextButton key={a.label} {...(a.literal ? { literal: true } : {})} onPress={a.onPress}>{a.label}</TextButton>) : undefined}
      />
    );
  }
  return (
    <Band size="table" tone={tone} /* noDetails: the source keeps the computer's state only (ComputerBandState), never a rejection */{...(icon ? { icon } : {})} {...(actions ? { actions } : {})}>
      <span data-computer-band={state.k}>{text}</span>
    </Band>
  );
}

/** In a list's empty place: the sentence, its ways forward and `more` under one another, all on the sentence's edge. */
export function ComputerNotice({ state, more }: { state: ComputerBandState; more?: ReactNode }) {
  const { text, tone, icon, actions } = useWords(state);
  return (
    <Notice block level={tone === 'warn' ? 'warn' : 'calm'} {...(icon ? { icon } : {})}>
      <span role="status" /* reason: the one sentence in the list's empty place; it is read out when the computer's state changes */ data-computer-band={state.k}>{text}</span>
      {actions && <Row gap={3} wrap>{actions}</Row>}
      {more && <Row>{more}</Row>}
    </Notice>
  );
}
