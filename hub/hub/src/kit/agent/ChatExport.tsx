// ChatExport: "Export" for a chat, a Bot's chat, a task, or several chats at once, and the window behind it. The window first reads
// everything (also what the page has not loaded, the older saved parts and what every agent did), then says how much there is and
// what goes into the file. All of it is in from the start; each row changes one thing.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { alive, capture, localSetting, useCore, watchComputer, type Ctx } from '@core';
import { Button, IconButton } from '../controls/Button';
import { Dialog } from '../overlays/Dialog';
import { ErrorState } from '../states/States';
import { RowNote } from '../data/Display';
import { Stack } from '../layouts/Stack';
import { useContainerNarrow } from '../media';
import { useStrings } from '../strings';
import { dayOf } from '../forms/DateTimeField.pure';
import { readSelection, type ChatSelection } from './exportReads';
import { agentsOf, overview, safeTitle, type Batch, type Choice } from './exportOutput';
import { canSave, copyAll, copyLimit, download, writer } from './exportHost';
import { ExportRows } from './ExportRows';
import strings from './ChatExport.strings.en.json';

interface Props {
  chats: readonly ChatSelection[];
  bulk?: boolean;
  iconOnly?: boolean;
  size?: 'sm' | 'md';
  /** A quiet word with its sign, in a line of others like it (the line on top of a Bot's chat). */
  quiet?: boolean;
}

const keyOf = (core: ReturnType<typeof useCore>, chats: readonly ChatSelection[]) => JSON.stringify([core.account, core.gen, core.realm, core.target?.project.id, core.target?.container.id,
  chats.map(c => [c.target.project.id, c.target.container.id, c.realm, c.kind, c.id])]);

export function ChatExport(props: Props) {
  const core = useCore();
  return core.loggingOut || core.switching || !props.chats.length ? null : <Trigger key={keyOf(core, props.chats)} {...props} />;
}

interface Opening { chats: readonly ChatSelection[]; ctx: Ctx }

function Trigger({ chats, bulk = false, iconOnly, size = 'md', quiet = false }: Props) {
  const t = useStrings(strings);
  const narrow = useContainerNarrow(600);
  const button = useRef<HTMLButtonElement>(null);
  const { open, exportWindow } = useChatExport(chats, { bulk, returnFocus: () => button.current });
  return <>
    {quiet
      ? <Button ref={button} variant="ghost" size="sm" icon="download" onPress={open}>{t('open')}</Button>
      : (iconOnly ?? (!bulk && narrow))
        ? <IconButton ref={button} size={size} icon="download" label={t('open')} onPress={open} />
        : <Button ref={button} variant="secondary" size={size} chip={false} onPress={open}>{t('open')}</Button>}
    {exportWindow}
  </>;
}

type Opener = () => HTMLElement | null;

/** The window without a button of its own, for an entry of a menu. */
export function useChatExport(chats: readonly ChatSelection[], { bulk = false, returnFocus }: { bulk?: boolean; returnFocus: Opener }): { open: () => void; openFor: (chats: readonly ChatSelection[]) => void; label: string; exportWindow: ReactNode } {
  const t = useStrings(strings);
  const core = useCore();
  const [opened, set] = useState<Opening | null>(null);
  const gone = core.loggingOut || core.switching || !opened || !alive(opened.ctx);
  // `openFor`: for a list, whose menu says only when it is pressed which chat is meant.
  const openFor = useCallback((of: readonly ChatSelection[]) => { if (of.length) set({ chats: of, ctx: capture() }); }, []);
  return {
    open: () => openFor(chats),
    openFor,
    label: t('open'),
    exportWindow: gone ? null : <WindowBody {...opened} bulk={bulk} close={() => set(null)} returnFocus={returnFocus} />,
  };
}

function current(ctx: Ctx) {
  const now = capture();
  return alive(ctx) && ctx.realm === now.realm && ctx.account === now.account &&
    ctx.target?.container.id === now.target?.container.id && ctx.target?.project.id === now.target?.project.id;
}

function WindowBody({ chats, ctx, bulk, close, returnFocus }: Opening & { bulk: boolean; close: () => void; returnFocus: Opener }) {
  const t = useStrings(strings);
  const [attempt, retry] = useState(0);
  const [progress, report] = useState(0);
  const [batch, ready] = useState<Batch>();
  const [error, fail] = useState<unknown>();
  const active = useRef<AbortController | null>(null);
  const cancel = () => { active.current?.abort(); close(); };
  useLayoutEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    const unwatch = watchComputer(ctx.target?.container.id ?? '', cancel);
    void readSelection(chats, ctx, signal, n => {
      if (!signal.aborted && current(ctx)) report(n);
    }).then(result => {
      if (!signal.aborted && current(ctx)) ready(result);
    }, cause => {
      if (!signal.aborted && current(ctx)) fail(cause);
    });
    return () => { unwatch(); controller.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the opener captures one selection, cancel only closes it
  }, [ctx, chats, attempt]);
  const title = bulk ? t('many', { count: chats.length }) : t('title');
  const onOpenChange = (open: boolean) => { if (!open) cancel(); };
  if (!current(ctx)) return null;
  if (!batch) return <Dialog isOpen size="lg" title={title} onOpenChange={onOpenChange} returnFocus={returnFocus}>
    {error ? <ErrorState error={error} title={t(bulk ? 'failedBatch' : 'failed')} body={error instanceof Error && error.name === 'UnreadableAnswer' ? t('badAnswer') : undefined} onRetry={() => { fail(undefined); report(0); retry(n => n + 1); }} />
      : <RowNote>{t('reading', { count: progress })}</RowNote>}
  </Dialog>;
  // noDetails: the local response limit has no server error or useful retry.
  if (!batch.docs.length) return <Dialog isOpen size="lg" title={title} onOpenChange={onOpenChange} returnFocus={returnFocus}>
    <Stack gap={2}>
      {chats.length === 1 ? <RowNote>{t('tooLarge')}</RowNote>
        : overview(batch, t).failures.map((line, i) => <RowNote key={i}>{line}</RowNote>)}
      <RowNote>{t('shorter')}</RowNote>
    </Stack>
  </Dialog>;
  return <Options batch={batch} bulk={bulk} ctx={ctx} title={title} onOpenChange={onOpenChange} returnFocus={returnFocus} signal={active.current!.signal} />;
}

const preference = () => localSetting('hub.v3.pane.chat.export');

/** The person's day as a moment: its midnight on this device. */
const momentOf = (day: string) => dayOf(day)?.toISOString();

function Options({ batch, bulk, ctx, signal, title, onOpenChange, returnFocus }: {
  batch: Batch; bulk: boolean; ctx: Ctx; signal: AbortSignal; title: string; onOpenChange: (open: boolean) => void; returnFocus: Opener;
}) {
  const t = useStrings(strings);
  const agents = useMemo(() => agentsOf(batch), [batch]);
  // The format and the steps are kept for the next time. The agents, the day and the hiding start afresh: nobody should miss an
  // agent, or share a key, because of a choice made for another chat.
  const [choice, choose] = useState<Choice>(() => {
    const value = preference().get()?.split('/') ?? [];
    return { format: value[0] === 'json' ? 'json' : 'md', steps: !value.includes('said'), helpers: true, skip: [], hideKeys: true, bulk };
  });
  const [day, setDay] = useState('');
  const { hideKeys } = choice;
  const part = useMemo(() => ({ helpers: choice.helpers, skip: choice.skip ?? [], from: choice.from, steps: choice.steps }), [choice.helpers, choice.skip, choice.from, choice.steps]);
  const summary = useMemo(() => overview(batch, t, part), [batch, t, part]);
  const [found, counted] = useState<{ part: object; count: number } | null>(null);
  const [message, say] = useState('');
  const [working, busy] = useState(false);
  const write = useRef<ReturnType<typeof writer> | null>(null);
  const hidden = found?.part === part ? found.count : undefined;
  useEffect(() => {
    if (signal.aborted || !hideKeys || hidden !== undefined) return;
    let left = false;
    write.current ??= writer(batch, signal);
    void write.current({ count: part }).then(n => {
      if (!left && !signal.aborted && typeof n === 'number') counted({ part, count: n });
    }, () => { if (!left && !signal.aborted) say(t('writeFailed')); });
    return () => { left = true; };
  }, [batch, part, hidden, hideKeys, signal, t]);

  function change(patch: Partial<Choice>) {
    const next = { ...choice, ...patch };
    choose(next);
    say('');
    preference().set(next.format + (next.steps === false ? '/said' : ''));
  }
  async function send(copy: boolean) {
    if (working || signal.aborted || !current(ctx)) return;
    busy(true);
    say(t('working'));
    try {
      write.current ??= writer(batch, signal);
      const result = await write.current({ choice: copy ? { ...choice, format: 'md' } : choice, copy });
      if (typeof result === 'number' || signal.aborted || !current(ctx)) return;
      const { data, name } = result;
      if (!copy && canSave) {
        download(name, data);
        say(t('download', { name: safeTitle(name) }));
      } else if (typeof data === 'string') {
        if (new TextEncoder().encode(data).length > copyLimit) say(t(canSave ? 'large' : 'largeTerm'));
        else {
          const ok = await copyAll(data);
          if (!signal.aborted && current(ctx)) say(t(ok ? 'copied' : 'refused'));
        }
      }
    } catch {
      if (!signal.aborted && current(ctx)) say(t('writeFailed'));
    } finally {
      if (!signal.aborted) busy(false);
    }
  }
  const { gaps, failures } = summary;
  return <Dialog isOpen size="lg" title={title} onOpenChange={onOpenChange} returnFocus={returnFocus}
    primaryLabel={t(canSave ? 'save' : 'copy')} primaryDisabled={working} onPrimary={() => void send(!canSave)}
    footer={canSave && <Button variant="secondary" chip={false} isDisabled={working} onPress={() => void send(true)}>{t('copy')}</Button>}>
    <Stack gap={4}>
      <ExportRows t={t} agents={agents} choice={choice} change={change} working={working} count={summary.count} hidden={hidden} files={summary.files}
        masked={summary.masked} untimed={summary.untimed} day={day} onDay={next => { setDay(next); change({ from: momentOf(next) }); }} />
      {(failures.length > 0 || gaps.length > 0) && <Stack gap={1}>
        <strong>{t('missing')}</strong>
        {failures.length > 0 && <RowNote>{t('unread')}: {failures.join(', ')}</RowNote>}
        {gaps.slice(0, 3).map(gap => <RowNote key={gap}>{gap}</RowNote>)}
        {gaps.length > 3 && <RowNote>{t('more', { count: gaps.length - 3 })}</RowNote>}
      </Stack>}
      <div role="status"><RowNote>{message || t(!canSave ? 'terminal' : bulk ? 'batch' : summary.helpers > 0 ? 'zip' : 'one')}</RowNote></div>
    </Stack>
  </Dialog>;
}
