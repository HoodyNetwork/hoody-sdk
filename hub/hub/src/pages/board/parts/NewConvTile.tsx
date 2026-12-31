// A new conversation tile's body: a composer that starts a chat with this computer's agent, the way the AI page's New chat
// does, then becomes that chat's conversation tile. The Board's Agent row makes it; nothing starts until the person sends.
//
// Contract, in plain words:
//   - The start is the kit's starter of the tile's computer and realm (useStarter, kind 'board'): the computer's General agent
//     on the chosen model, Default approvals, the home folder. Options, files and other agents stay in AI.
//   - The unknown-outcome rule, as New chat's: Send goes once; while the start is waiting or on its way the words stay and Send waits. `notSent`
//     (the agent made nothing) keeps the words with Send it now. A lost answer is `unknown`: never shown as made or as not
//     sent; Check again only reads (it never starts the chat again), Stop tracking frees Send and says where the chat shows
//     if it was made. Only `opened` changes the tile.
//   - `opened`: settled first (identity-checked: a phase that moved on does nothing), then the tile becomes the chat's
//     conversation tile (onOpened: same tile, same place), named after the first message. A start this tile did not send
//     (another tile of the same computer and realm, or a mount before a reload) is taken only while this tile holds no words.
//     A conversation link that cannot be built keeps the tile and says the chat shows in AI.
//   - The words are the tile's, not the box's (newConvKeep.ts): another Board, another page or a computer that stops brings them back. What was
//     written after Send goes into the box of the chat that opened.
//   - The body owns its keys (ChatTileRoot, as a conversation tile's); it is the tile's FrameHandle (focus() puts focus in the
//     box). Text only: no files. The box's placeholder names the computer.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useCore } from '@core';
import { CONV_MAX, TextButton, attemptTarget, composerCount, composerPlain, takeBackToDraft, StartModel, ThinkLevel, useStartModel, useStarter, type ComposerNote, type StartAt } from '@kit';
import { idTail } from '../../ai/links';
import { useSentOn } from '../../ai/parts/useSentOn';
import { StartModelPick } from '@kit/agent/StartModel';
import { askOwnWords } from '@kit/ask';
import { MessageBox } from '@kit/chat';
import { beside } from '@kit/chat/before/before.pure';
import type { BoardComputer } from '../computers';
import { NAME_MAX, type ConvRef } from '../model/boards';
import { ChatTileRoot } from './ConvTile';
import type { FrameHandle } from './Frame';
import { keepWords, typedElsewhere, wordsOf, wordsSince } from './newConvKeep';
import { useT } from './text';
import s from './ConvTile.module.css';

/** What a Board start asks for: the computer's General agent on the chosen model, Default approvals, the home folder. */
export const BOARD_START = { agent: 'general', strict: false } as const;

/** A tile name from the first message: spaces collapsed, control characters dropped, at most NAME_MAX characters (cut with
 *  "…", never inside a surrogate pair); '' when nothing is left. */
export function chatName(text: string): string {
  const plain = text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim();
  if (plain.length <= NAME_MAX) return plain;
  let out = '';
  for (const ch of plain) {
    if (out.length + ch.length > NAME_MAX - 1) break;
    out += ch;
  }
  return out.trimEnd() + '…';
}

export interface NewConvTileProps {
  modelWindow?: [boolean, (open: boolean) => void] | undefined;
  /** The tile's computer (tileInfo found it by the reference's handle). */
  computer: BoardComputer;
  /** The realm the chat starts in ('global' or a 24-hex id). */
  realm: string;
  /** The chat was made: the tile becomes its conversation tile. False: the tile is gone or could not be changed. */
  onOpened: (ref: ConvRef, name: string) => boolean;
  /** The tile's id, which its words are kept by (newConvKeep.ts); '' keeps nothing. */
  tile: string;
}

export const NewConvTile = forwardRef<FrameHandle, NewConvTileProps>(function NewConvTile({ modelWindow, computer, realm, onOpened, tile }, ref) {
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const server = computer.server_name || undefined;
  const at = useMemo<StartAt>(() => ({ computer: { project: computer.project_id, id: computer.id, name: computer.name, ...(server ? { server } : {}) }, realm }), [computer.project_id, computer.id, computer.name, server, realm]);
  const { starter, state } = useStarter(at, 'board');
  const phase = state.phase;
  const account = useCore().account ?? '';
  // What this tile's box held before (newConvKeep.ts): the words, and the ones a start of its own took.
  const [draft, setText] = useState(() => wordsOf(tile, computer.id).draft);
  // The words a start of this tile carried (its name once opened); null: no start of this tile's own is on its way.
  const sent = useRef<string | null>(wordsOf(tile, computer.id).sent);
  // The words as they are now, for a start that ends in the same moment as a key is pressed.
  const now = useRef(draft);
  const keep = useCallback((text: string, took: string | null) => {
    sent.current = took;
    now.current = text;
    keepWords(tile, computer.id, { draft: text, sent: took });
    setText(text);
  }, [tile, computer.id]);
  const setDraft = useCallback((text: string) => keep(text, sent.current), [keep]);
  const [note, setNote] = useState<'none' | 'refused' | 'untracked' | 'unlinked'>('none');
  // This tile's words were typed for another computer: said until something is typed here.
  const [lost, setLost] = useState(() => typedElsewhere(tile, computer.id));
  useEffect(() => { if (draft !== '') setLost(false); }, [draft]);
  // A start from before this box showed again that has ended meanwhile (its chat was taken elsewhere), or one stopped in another window:
  // nothing of it is on its way.
  const before = useRef(sent.current !== null);
  useEffect(() => {
    if (!starter) return;
    if (phase.k === 'notSent' || (phase.k === 'none' && (before.current || phase.stopped))) keep(now.current, null);
    before.current = false;
  }, [starter, phase, keep]);
  useEffect(() => {
    if (!starter || phase.k !== 'opened') return;
    const mine = sent.current;
    // Another tile's start (or one made before a reload) is taken only by a tile that holds no words.
    if (mine === null && draft.trim() !== '') return;
    if (!starter.settle(phase)) return;
    const name = chatName(mine ?? '') || t('picker.convUntitled');
    // What was written after Send was not sent: it goes on in the chat's own box, or stays here when no tile could be made of the chat.
    const more = mine === null ? '' : wordsSince(mine, composerPlain(now.current));
    keep(more, null);
    // The chat's tile names this computer for certain (idEnd), so it never opens on a second one with its handle.
    if (!onOpened({ ...phase.ref, idEnd: idTail(computer.id) }, name)) { setNote('unlinked'); return; }
    if (more) takeBackToDraft(attemptTarget(account, computer.id, phase.ref.realm, phase.ref.sid), more);
    keepWords(tile, computer.id, { draft: '', sent: null });
  }, [starter, phase, draft, onOpened, t, computer.id, tile, account, keep]);
  useImperativeHandle(ref, () => ({
    focus: () => {
      const r = root.current;
      if (!r || r.contains(r.ownerDocument.activeElement)) return;
      (inputRef.current ?? r).focus({ preventScroll: true });
    },
    element: () => root.current,
  }), []);

  const busy = phase.k === 'waiting' || phase.k === 'starting' || phase.k === 'unknown';
  const model = useStartModel(at, { place: 'board', busy });
  // A model picked inside the kit can close the drawer itself. A link only opens
  // the list, never a pending Send or a sign-in step.
  const previous = useRef({ address: false, open: false });
  useEffect(() => {
    if (!modelWindow) return;
    const [address, setAddress] = modelWindow;
    const { isOpen: open, onOpenChange } = model.controls.list;
    const last = previous.current;
    previous.current = { address, open };
    if (address !== last.address) {
      if (address !== open) onOpenChange(address);
    } else if (open !== last.open && open !== address) setAddress(open);
  }, [modelWindow, model.controls.list]);
  const plain = composerPlain(draft);
  const sendWhy = !starter ? t('newConv.unavailable')
    : !state.door.ok ? state.door.why || t('newConv.unavailable')
      : busy ? t('newConv.busy') : '';
  const canSend = sendWhy === '' && plain.trim() !== '' && composerCount(plain) <= CONV_MAX;
  const send = () => {
    if (!starter || !canSend) return;
    model.request((choice) => {
      setNote('none');
      // The choice may first wait for a sign-in or a list: what was typed on since the press stays.
      if (starter.start(plain, { ...BOARD_START, ...choice.opts })) keep(now.current, plain);
      else setNote('refused');
    });
  };
  const clock = useSentOn({ project: computer.project_id, computer: computer.id, server, realm }, {
    words: draft, isFree: sendWhy === '', put: (raw, standing) => setDraft(beside(standing, askOwnWords(raw))), send,
  });
  const vars = { computer: computer.name };
  const notes: ComposerNote[] = [];
  if (phase.k === 'waiting') notes.push({ key: 'start', text: t('newConv.waiting', vars), status: true, busy: true });
  if (phase.k === 'starting') notes.push({ key: 'start', text: t('newConv.starting', vars), status: true, busy: true });
  if (phase.k === 'notSent') {
    notes.push({ key: 'start', text: phase.why ? t('newConv.notSentWhy', { why: phase.why }) : t('newConv.notSent'), warn: true, status: true, ...(phase.pick ? { pick: computer.id } : {}), sends: { label: t('newConv.again'), onPress: send, isDisabled: !canSend } });
  }
  if (phase.k === 'unknown') {
    notes.push({
      key: 'start',
      text: phase.taken ? `${t('newConv.unknown', vars)} ${t('newConv.unknownNoText')}` : t('newConv.unknown', vars),
      warn: true,
      status: true,
      end: (
        <>
          <TextButton onPress={() => starter?.check()}>{t('newConv.check')}</TextButton>
          <TextButton onPress={() => { if (starter?.settle(phase)) { keep(now.current, null); setNote('untracked'); } }}>{t('newConv.untrack')}</TextButton>
        </>
      ),
    });
  }
  if (phase.k === 'none' && note === 'none' && lost) notes.push({ key: 'lost', text: t('newConv.lost'), status: true });
  if (phase.k === 'none' && note === 'refused') notes.push({ key: 'start', text: t('newConv.notSent'), warn: true, status: true });
  if (phase.k === 'none' && (note === 'untracked' || (note === 'none' && !lost && phase.stopped))) notes.push({ key: 'start', text: t('newConv.untracked'), status: true });
  if (phase.k === 'none' && note === 'unlinked') notes.push({ key: 'start', text: t('newConv.unlinked'), status: true });
  return (
    // The tile's own key owner (ChatTileRoot): the shell's and the Board's keys stand aside for anything typed in here.
    <ChatTileRoot ref={root} kind="new">
      <div className={s.view} />
      <div className={s.composer}>
        <MessageBox
          flush
          draft={draft}
          setDraft={setDraft}
          inputRef={inputRef}
          placeholder={t('newConv.placeholder', vars)}
          max={CONV_MAX}
          canSend={canSend}
          onSend={send}
          sendWhy={sendWhy || (plain.trim() === '' ? t('newConv.empty') : '')}
          sendQuiet={sendWhy !== ''}
          notes={notes}
          attachments={NO_ATT}
          onRemoveAttachment={noop}
          flash={false}
          onTyping={noop}
          before={clock}
          model={<StartModelPick field={model.controls.field} size="toolbar" levelBeside />}
          think={<ThinkLevel {...model.controls.think} />}
        />
        <StartModel inBox state={model.controls} />
      </div>
    </ChatTileRoot>
  );
});

const NO_ATT: readonly never[] = [];
const noop = () => {};
