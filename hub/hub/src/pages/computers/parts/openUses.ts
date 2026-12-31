// What "Open on <computer>" offers, one entry a use, for both ways it is drawn: the web's rows (OpenOn.tsx) and the
// terminal's lines (OpenOn.term.tsx). Its words, what a press does, and the program address its actions act on.
import { followPageLink, openOutside, qrReachOf, useGo, usePageLink, useShutOut, useStrings, type QrReachKind } from '@kit';
import { chooseComputer } from '@core';
import { links as aiLinks } from '../../ai/links';
import { desktopDisplay } from '../desktop';
import { links } from '../links';
import { SLUG, bucket, readinessOf, selOf, usesOf, type ProgramLink, type UseId } from '../logic';
import strings from '../strings.en.json';
import { useElsewhere } from './elsewhere';
import { useRestartOff } from './restarting';
import type { Computer } from '../types';
import { desktopUrl, programUrl } from '../urls';

const USE_PROGRAM: Partial<Record<UseId, ProgramLink>> = {
  terminal: 'terminal',
  screen: 'screen',
  files: 'files',
  browser: 'browser',
};

export interface OpenOnProps {
  c: Computer;
  /** This computer is the top bar's: following a page that acts on the current computer changes nothing first. */
  current: boolean;
  canStart: boolean;
  onStart: () => void;
}

/** A program's address, and what its QR code and its Board tile need to know. */
export interface UseAddress {
  url: string;
  program: ProgramLink;
  /** The Board's session of the program: the desktop's display, else the first one. */
  session: number;
  reach: QrReachKind;
}

export interface OpenUse {
  id: UseId;
  /** A program of the computer, which opens outside the Hub; else a use that leads on inside it. */
  isProgram: boolean;
  name: string;
  /** What it is for, in a sentence. */
  body: string;
  /** What a press does, in a word or two. */
  word: string;
  /** Where the press leads: outside the Hub, or on to another place of it. Null where it starts the computer. */
  mark: 'external' | 'chevron-right' | null;
  isDisabled: boolean;
  /** Why it is off, where the computer's own state does not say it. */
  why?: string;
  onPress: () => void;
  /** The address to copy, show as a QR code or put on the Board. Null while the program is off, or where there is none. */
  at: UseAddress | null;
}

/** The uses of a computer in order: its programs, a conversation with its agent, a website, SSH. Made without the Hoody
 *  Kit it has the last two only. */
export function useOpenUses({ c, current, canStart, onStart }: OpenOnProps): OpenUse[] {
  const t = useStrings(strings);
  const go = useGo();
  const handle = selOf(c);
  // The Agent use starts a conversation in the Hub's own AI page, which talks to the current computer's agent: this one
  // is made current first when it is not. No AI page served = no Agent use.
  const aiLink = usePageLink('ai');
  // Outside the realm chosen at the top it can't become the current one: the chat would open with another computer's agent.
  const elsewhere = useElsewhere(c);
  const why = elsewhere && !current ? t('goto.elsewhere', { name: c.name }) : undefined;
  // Down for a restart: its programs and its agent wait; its Website and SSH pages are in the Hub and stay open to a press.
  const down = useRestartOff(c.id) !== null;
  const address = (use: UseId): string => {
    if (use === 'screen') return desktopUrl(c, 1);
    const program = USE_PROGRAM[use];
    return program ? programUrl(c, program) : '';
  };
  const open = (use: UseId) => {
    const prog = USE_PROGRAM[use];
    if (prog) {
      const u = address(use);
      if (u) openOutside(u);
    } else if (use === 'agent') {
      if (!aiLink || why) return;
      if (!current) chooseComputer(c);
      if (aiLink.kind === 'hub') go(aiLinks.newChat); else followPageLink(aiLink, go);
    } else if (use === 'ssh') go(links.connect(handle));
    else go(links.ports(handle));
  };
  // While the access rules keep this Hub out, only what doesn't go through them is offered (the page says why, above).
  const shut = useShutOut(c.id);
  return usesOf(c).filter((u) => (u === 'agent' ? Boolean(aiLink) && !shut : !shut || USE_PROGRAM[u] === undefined)).map((u): OpenUse => {
    const st = readinessOf(u, c);
    const program = USE_PROGRAM[u];
    const url = st === 'ready' ? address(u) : '';
    return {
      id: u,
      isProgram: program !== undefined,
      name: t(`use.${u}.name`),
      body: t(`use.${u}.body`, { name: c.name || t('computer.this') }),
      // What pressing does: a program opens in a new browser tab; Website and SSH go to a tab of this page; Agent to a
      // new conversation.
      // An expired computer can never start again (409 COMPUTER_EXPIRED): its rows say so, never Start. A paused one
      // resumes, the word its title line's button has.
      word: st === 'ready' ? (program ? t('use.newTab') : t(`use.${u}.action`)) : st === 'start' ? (c.server_expired ? t('use.expired') : t(bucket(c.status) === 'paused' ? 'menu.resume' : 'menu.start')) : t('use.ssh.setup'),
      mark: st === 'ready' ? (program ? 'external' : 'chevron-right') : st === 'key' ? 'chevron-right' : null,
      isDisabled: (st === 'start' && !canStart) || (down && (program !== undefined || u === 'agent')) || (st === 'ready' && u === 'agent' && !!why),
      ...(st === 'ready' && u === 'agent' && !down && why ? { why } : {}),
      onPress: st === 'ready' ? () => open(u) : st === 'start' ? onStart : () => open('ssh'),
      at: url && program ? { url, program, session: u === 'screen' ? desktopDisplay(1) : 1, reach: qrReachOf(u === 'screen' ? 'desktop' : SLUG[program]) } : null,
    };
  });
}
