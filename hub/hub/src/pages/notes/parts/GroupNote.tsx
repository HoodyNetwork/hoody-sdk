// What a computer's group row says besides its name: the state of its Notes (dot + word on web; plain text in terminal)
// and one unified frameless action style on the right.
import type { ReactNode } from 'react';
import { buildPortUrl, computerSel, hostEnv, type Target } from '@core';
import { ActionMenu, SignText, useListPane, useMedia, type MenuAction } from '@kit';
import { Button, InfoTip, Link, Notice, RestartLine, Row, RowNote, Skeleton, StatusPill, TextButton, followPageLink, openOutside, useGo, usePageLink, useSignInAction, useStrings } from '@kit';
import { links as computersLinks } from '../../computers/links';
import { listNote } from '../logic';
import strings from '../strings.en.json';
import type { Computer, Loaded, NotesState } from '../types';
import { notesUrl } from './NewNote';
import { GROUP_ACTIONS_APART, GROUP_WARN_MARK, OPEN_MARKED } from './notesPlan';
import s from './parts.module.css';

const DOT = '·';
const NEW_TAB = '⇗';
const FAILED: ReadonlySet<NotesState> = new Set<NotesState>(['unreachable', 'cantTell', 'unexpected', 'busy']);

export interface GroupNoteProps {
  computer: Computer;
  load: Loaded | undefined;
  onRetry: () => void;
  onNew: (() => void) | null;
  count: number;
  /** 'text': what Notes said (the group header's `text`); 'actions': what the person can do (its `extra`); 'both'
   *  (default): the whole line, where it stands alone (the note pane). */
  part?: 'text' | 'actions' | 'both';
}

/** This computer as the restart sends to it; none while its server is not known. */
export const targetOf = (c: Computer): Target | null => (c.serverName ? { project: { id: c.projectId }, container: { id: c.id, server_name: c.serverName } } : null);

/** Keep the program links scoped to the computer that answered this group. */
function ComputerTools({ computer }: { computer: Computer }) {
  const t = useStrings(strings);
  const link = usePageLink('computers');
  const go = useGo();
  const { rail: slim } = useListPane();
  // A touch screen has no hover: one menu holds them there, as in the slim list.
  const touch = useMedia('(hover: none)');
  const rail = slim || touch;
  const target = targetOf(computer);
  const terminal = target && buildPortUrl(target.project, target.container, 'terminal', 1);
  const handle = computerSel(computer);
  const items: MenuAction[] = [];
  // In the slim list one menu holds every way of the computer, Open Notes first.
  const own = rail ? notesUrl(computer) : null;
  if (own) items.push({ id: 'notes', icon: 'hoody-notes', external: true, label: t('action.openNotes'), onAction: () => openOutside(own) });
  if (terminal) items.push({ id: 'terminal', icon: 'terminal', external: true, label: t('action.terminal'), onAction: () => openOutside(terminal) });
  if (link?.kind === 'hub') {
    items.push({ id: 'desktop', icon: 'display', label: t('action.desktop'), onAction: () => go(computersLinks.desktop(handle)) });
    items.push({ id: 'computer', icon: 'computer', label: t('action.openComputer'), onAction: () => go(computersLinks.item(handle)) });
  }
  if (!items.length) return null;
  if (rail) return <ActionMenu label={t('action.computerMenu', { computer: computer.name })} title={computer.name} titleIsData items={items} />;
  return <span className={s.onHover}>{items.map((item) => (
    <TextButton key={item.id} onPress={item.onAction}>
      <SignText sign={{ pixel: item.id === 'terminal' ? 'terminal' : item.id === 'desktop' ? 'screen' : 'computer' }}>{item.label}</SignText>
    </TextButton>
  ))}</span>;
}

/** Computer group header state and actions for the Notes list. */
export function GroupNote({ computer, load, onRetry, onNew, count, part = 'both' }: GroupNoteProps) {
  const t = useStrings(strings);
  const url = notesUrl(computer);
  const go = useGo();
  const computersLink = usePageLink('computers');
  // Notes behind the computer's own login: the Hub's form, not a sign-in in the Notes tab. The two parts of one row are
  // two of these; only the one with the actions reads again.
  const { rail } = useListPane();
  const signIn = useSignInAction(computer.state === 'running' && load?.state === 'protected' ? `${computer.id}/notes-1` : undefined, part === 'text' ? undefined : onRetry);
  const open = url ? (
    OPEN_MARKED ? (
      <>
        <Link href={url} variant="inline" iconEnd="external">
          {t('action.openNotes')}
        </Link>
        <span>{NEW_TAB}</span>
      </>
    ) : (
      <Button variant="ghost" size="sm" icon="external" nameTooltip aria-label={t('action.openNotes')} onPress={() => openOutside(url)}>
        {t('action.openNotes')}
      </Button>
    )
  ) : null;
  const sep = GROUP_ACTIONS_APART ? <span>{DOT}</span> : null;
  const pick = (text: ReactNode, lead: ReactNode, trail: ReactNode) => {
    if (part === 'text') return text;
    if (part === 'both')
      return (
        <span className={s.extra}>
          <span className={s.lead}>
            {text}
            {lead}
          </span>
          {trail ? <span className={s.trail}>{trail}</span> : null}
        </span>
      );
    if (!lead && !trail) return null;
    return (
      <span className={s.actions}>
        {lead}
        {lead && trail ? sep : null}
        {trail ? <span className={s.trail}>{trail}</span> : null}
      </span>
    );
  };

  // The way at the row's end has the size of Open Notes, so the words of every group end on one edge.
  const way = (label: string, onPress: () => void, icon?: 'reload') =>
    GROUP_WARN_MARK ? <TextButton {...(icon ? { icon } : {})} onPress={onPress}>{label}</TextButton> : <Button size="sm" variant="ghost" {...(icon ? { icon } : {})} onPress={onPress}>{label}</Button>;

  if (computer.state !== 'running') {
    const key = computer.state === 'starting' ? 'state.starting' : computer.state === 'attention' ? 'state.attention' : computersLink ? 'state.stoppedHere' : 'state.stopped';
    const shortKey = computer.state === 'starting' ? 'stateShort.starting' : computer.state === 'attention' ? 'stateShort.attention' : 'stateShort.stopped';
    return pick(
      GROUP_WARN_MARK ? (
        <RowNote>{t(key)}</RowNote>
      ) : (
        <Row gap={1} align="center">
          <StatusPill tone={computer.state === 'attention' ? 'warn' : 'neutral'}>{t(shortKey)}</StatusPill>
          <InfoTip text={t(key)} subject={computer.name} />
        </Row>
      ),
      null,
      computersLink && way(t(GROUP_WARN_MARK ? 'action.computers' : 'action.openComputers'), () => (computersLink.kind === 'hub' ? go(computersLinks.list) : followPageLink(computersLink, go))),
    );
  }
  if (!load || load.state === 'loading') return part === 'actions' ? null : <Skeleton variant="rows" rows={1} />;
  if (load.state !== 'ok') {
    const state = load.state;
    const shortKey = `stateShort.${state}` as 'stateShort.busy';
    const said = GROUP_WARN_MARK ? (
      FAILED.has(state) ? (
        <Notice level="warn" inline>
          {t(`state.${state}`)}
        </Notice>
      ) : (
        <RowNote>{signIn ? t('state.login') : t(`state.${state}`)}</RowNote>
      )
    ) : (
      <Row gap={1} align="center">
        <StatusPill tone={FAILED.has(state) ? 'warn' : 'neutral'}>{t(shortKey)}</StatusPill>
        <InfoTip text={signIn ? t('state.login') : t(`state.${state}`)} subject={computer.name} />
      </Row>
    );
    // Notes that are too old for the list: the restart of this group's computer brings the new ones. How far it is stands in the
    // state's place, which has room for a sentence on a phone too; the actions keep the button, and read again after it.
    const at = { computer, target: targetOf(computer) };
    return pick(
      state === 'older' ? <RestartLine only="words" {...at}>{said}</RestartLine> : said,
      signIn ? <TextButton onPress={signIn.press}>{signIn.label}</TextButton> : state === 'protected' || state === 'older' ? open : null,
      state === 'notOwner' || state === 'noAccess' || state === 'protected' ? null
        : state === 'older' ? <RestartLine only="button" {...at} onReady={onRetry} />
        : way(t('action.tryAgain'), onRetry, 'reload'),
    );
  }
  const note = listNote(count, load.recent.partial);
  const noPlace = !load.recent.create;
  // The slim list: a computer that runs and answered says nothing; its ways are in one menu at the line's end.
  const slim = rail && hostEnv().browserPage && part !== 'both';
  const status = note === 'partial' && GROUP_WARN_MARK ? (
    <Notice level="warn" inline>
      {t('state.partial')}
    </Notice>
  ) : note ? (
    <RowNote>{t(`state.${note}`)}</RowNote>
  ) : noPlace ? (
    <RowNote>{t('state.noPlace')}</RowNote>
  ) : null;
  if (slim) return part === 'text' ? status : <ComputerTools computer={computer} />;
  const quiet = hostEnv().browserPage && part === 'actions' && open ? <span className={s.onHover}>{open}</span> : open;
  return pick(
    hostEnv().browserPage && part === 'text' ? (
      <Row wrap>
        {/* It runs and answered: nothing to say. Its ways come with the pointer or the keyboard. */}
        {status}
        <ComputerTools computer={computer} />
      </Row>
    ) : status,
    quiet,
    onNew ? (
      <TextButton icon="plus" onPress={onNew}>
        {t('action.newHere')}
      </TextButton>
    ) : null,
  );
}
