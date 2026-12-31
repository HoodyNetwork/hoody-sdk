// The message box of a folder: the one every chat has (kit/chat MessageBox), with files, "@", the model and what the agent may do. It starts
// nothing itself. What is set here is New chat's own: its files (new/filesKeep), the model and the approvals it remembers for this computer
// (new/logic PREF_KEY), so both pages always show the same. Start hands the message over and New chat sends it (new/goOn.ts).
import { attach as A } from '@ask/io';
import { plan, usePrefUpdate } from '@core';
import { ActionMenu, Button, choseModel, composerPlain, formatBytes, formatNumber, IconButton, modelName, useGo, useLastModel, useModelCatalogue, useStarter, useStrings, type StartAt, type ThinkingLevel } from '@kit';
import { MessageBox } from '@kit/chat';
import approvalModes from '@kit/agent/ApprovalMode.strings.en.json';
import type { MenuList } from '@kit/overlays/Menu.model';
import { useMemo, useRef, useState } from 'react';
import { StartModelBox } from '../../../../ask/panel/ModelBox';
import { useMentionHost, withMentions } from '../../../mention/links';
import crewStrings from '../../crew/crew.strings.en.json';
import { putDraft } from '../../links';
import { useClaude } from '../../new/data';
import { addFiles, dismissRefused, removeFile, useStartFiles } from '../../new/filesKeep';
import { sendInNewChat } from '../../new/goOn';
import { approvalsStart, defaultModel, FIRST, onComputer, parseRemembered, pickedLast, pickedOn, PREF_KEY, preselectOf, withPicks, type Approvals, type Remembered } from '../../new/logic';
import newStrings from '../../new/NewChat.strings.en.json';
import convStrings from '../../parts/Conversation.strings.en.json';
import type { FolderAt } from '../data';
import type { AccountComputer } from '../folder';
import { folderName } from '../key';
import { useNewChatIn } from './start';
import strings from './home.strings.en.json';

/** The most a first message may be, in code points, as in New chat's box on Home. */
const FIRST_MESSAGE = 4000;

export function StartBox({ at, computer }: { at: FolderAt; computer: AccountComputer }) {
  const t = useStrings(strings);
  const tn = useStrings(newStrings);
  const tm = useStrings(approvalModes);
  const tk = useStrings(crewStrings);
  const tc = useStrings(convStrings);
  const go = useGo();
  const fresh = useNewChatIn(at);
  const cid = computer.id, project = at.target.project.id, server = at.target.container.server_name ?? '';
  const [text, setText] = useState('');
  const input = useRef<HTMLTextAreaElement>(null);
  const { files, refused, reading } = useStartFiles();
  const mentions = useMentionHost({ realm: at.realm, draft: `folder|${cid}|${at.cwd}`, own: { id: cid, name: computer.name, project, server, folder: at.cwd } });

  // The model New chat starts on here: the one chosen last anywhere in the Hub (kit lastModel), else what New chat kept for this computer.
  const { value: all, update, status } = usePrefUpdate<Remembered>(PREF_KEY, parseRemembered);
  const last = useLastModel(cid);
  const kept = useMemo(() => (last ? pickedLast(cid, last) : pickedOn(all, cid)), [last, all, cid]);
  const saved = useMemo(() => onComputer(last && kept ? { ...all, on: [kept] } : all, cid), [last, kept, all, cid]);
  // Before the first pick the realm's own default decides, as in New chat; until it is read no name is said.
  const claude = useClaude(at.realm, at.target);
  const first = preselectOf(saved, claude.preferClaude, claude.preferAgy ?? null);
  const usualOf = (runsWith: Remembered['runsWith']) => (runsWith === 'claude' ? claude.claudeStart : claude.agyStart) || (runsWith === 'hoody' ? '' : plan.planSpec(runsWith, ''));
  const spec = first === 'hoody' ? kept?.model || defaultModel('hoody') : saved.model || usualOf(first);
  const read = claude.preferClaude !== null || claude.failed;
  const known = status !== 'loading' && (saved !== FIRST || read);
  const wanted = useMemo(() => [spec], [spec]);
  const list = useModelCatalogue(at.target, { wanted, claude: true, realm: at.realm });
  const name = known ? modelName(list.evidence, spec, tn('model.anyName')) : t('box.model');
  const row = useMemo(() => ({ id: cid, name: computer.name, row: { id: cid, project_id: project, ...(server ? { server_name: server } : {}) } }), [cid, computer.name, project, server]);
  const pickModel = (next: string, level: ThinkingLevel) => choseModel(next, level, modelName(list.evidence, next, ''));

  // What it may do: the two choices of New chat, in the words the chat itself uses.
  const startAt = useMemo<StartAt>(() => ({ computer: { project, id: cid, name: computer.name, server }, realm: at.realm }), [project, cid, computer.name, server, at.realm]);
  const { state } = useStarter(startAt);
  const open = status !== 'loading' && status !== 'locked';
  const now = open ? approvalsStart(all.approvals, state.auto) : 'unknown';
  const usual = open ? approvalsStart('default', state.auto) : 'unknown';
  const usualWords = usual === 'everything' ? tm('am.state.everything') : usual === 'asks' ? tm('am.state.default') : tn('approvals.default');
  const may = now === 'strict' ? tn('approvals.strict') : usualWords;
  const pickMay = (approvals: Approvals) => update((prev) => withPicks(prev, { approvals }, first));
  const choices: MenuList = [{
    id: 'approvals', select: 'one', current: open ? all.approvals : null, label: tn('approvals.legend'),
    items: [
      { id: 'default', label: usualWords, description: usual === 'unknown' ? tn('approvals.defaultUnknown', { computer: computer.name }) : tn('approvals.isDefault', { line: usual === 'everything' ? tn('approvals.defaultOn', { mode: tm('am.state.everything') }) : tn('approvals.defaultLine') }), onAction: () => pickMay('default') },
      { id: 'strict', label: tn('approvals.strict'), description: tn('approvals.strictShort'), onAction: () => pickMay('strict') },
    ],
  }];

  const words = composerPlain(text).trim();
  const packed = withMentions(words, mentions);
  const long = [...words].length > FIRST_MESSAGE;
  const attWhy = reading > 0 ? 'ask.attReading' : A.sendBlock(packed, files, 'create');
  // The reasons of @ask/io ("ask.attNotText") in the words every message box says them in (conv.att.notText).
  const attLine = (key: string, file = '', size?: number) => tc(`conv.att.${key.slice(7, 8).toLowerCase()}${key.slice(8)}` as 'conv.att.notText', { name: file, size: size === undefined ? '' : formatBytes(size) });
  const canSend = words !== '' && !long && !attWhy;
  const start = () => {
    putDraft(packed);
    sendInNewChat({ cid, realm: at.realm, folder: at.cwd }, words);
    fresh.before();
    go(fresh.href);
  };
  const hint = t('box.hint', { name: folderName(at.cwd) });
  return (
    <MessageBox
      flush
      draft={text}
      setDraft={setText}
      inputRef={input}
      placeholder={hint}
      label={hint}
      max={FIRST_MESSAGE}
      canSend={canSend}
      onSend={start}
      sendWhy={long ? t('box.long') : attWhy ? attLine(attWhy) : ''}
      model={<StartModelBox field={{ catalogue: list, computer: row, realm: at.realm, value: known ? spec : '', name, placeholder: name, level: (known ? kept?.level ?? '' : '') as ThinkingLevel, onPick: pickModel }} />}
      permissions={(quiet, least) => (
        <ActionMenu label={tk('kit.approvals')} items={choices}
          trigger={<Button variant="ghost" size="sm" icon={now === 'everything' ? 'warn' : 'lock'} literal shrink aria-label={`${tk('kit.approvals')}: ${may}`}>{now !== 'everything' && (quiet || least) ? null : may}</Button>} />
      )}
      notes={[
        ...(refused.length > 0 ? [{ key: 'attNotes', text: refused.map((r) => attLine(r.key, r.name, r.size)), warn: true, status: true, end: <IconButton icon="x" size="sm" label={tc('conv.att.dismiss')} onPress={dismissRefused} /> }] : []),
        ...(attWhy ? [{ key: 'attWhy', text: attLine(attWhy), warn: reading === 0, status: true }] : []),
      ]}
      attachments={files.map((x) => ({
        id: x.id, kind: x.kind, name: x.name, url: x.kind === 'image' ? x.url : null,
        meta: x.kind === 'text' ? tc('conv.att.lines', { count: x.lines, n: formatNumber(x.lines) })
          : x.resized ? tc('conv.att.resized', { from: formatBytes(x.resized.from), to: formatBytes(x.resized.to) }) : formatBytes(x.bytes),
      }))}
      onAddFiles={(f) => addFiles(f, () => composerPlain(input.current?.value ?? ''))}
      show={{ chat: `${cid}|${at.realm}`, room: A.IMG_MAX - files.filter((x) => x.kind === 'image').length }}
      onRemoveAttachment={removeFile}
      flash={false}
      onTyping={() => undefined}
      mentions={mentions}
    />
  );
}
