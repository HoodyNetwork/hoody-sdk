// The person's own terminals in the panel beside a chat: the shared row (MoreRow.tsx) with the words of a terminal, what the page gives for
// them (SideHost.terminals) and what is kept of them (useOwn.ts).
import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../../../overlays/Overlays';
import { showToast } from '../../../states/Toast';
import { useStrings } from '../../../strings';
import { MoreRow, type MoreRowProps, type RunningOne } from './MoreRow';
import { FIRST, useOwn } from './useOwn';
import strings from './more.strings.en.json';

/** A terminal that runs on the computer: its number and what is known of it. */
export interface RunningTerminal { readonly n: number; readonly shell: string | null; readonly cwd: string | null; readonly ssh: string | null }
interface Given {
  fresh: (taken: readonly number[]) => Promise<number | null>;
  running: (signal: AbortSignal) => Promise<readonly RunningTerminal[]>;
  end: (n: number) => Promise<void>;
}

const STAYS_MS = 6000;

/** `hasFirst`: the row begins with what the agent ran. `seen`: the Terminal tab is in front. */
export function useOwnTerminals(chat: string, hasFirst: boolean, seen: boolean, given: Given | undefined, computer: string) {
  const kept = useOwn(`${chat}|terminal`);
  // The last one can be closed only beside what the agent ran; without that the first terminal stands there again.
  const own = kept.tabs.length || hasFirst ? kept : { ...kept, tabs: FIRST.tabs };
  // A person who works in their terminal keeps it when the agent runs its first command. Only after a while: a chat that still opens has no
  // commands yet either.
  const [stays, setStays] = useState('');
  const alone = seen && !hasFirst && !own.front;
  useEffect(() => {
    if (!alone) return undefined;
    const id = setTimeout(() => setStays(chat), STAYS_MS);
    return () => clearTimeout(id);
  }, [alone, chat]);
  const front = own.front || (hasFirst && stays !== chat ? undefined : own.tabs[0]?.n);
  // One that was in front stays drawn while another one is, so what it shows is there at once.
  const [was, setWas] = useState<{ chat: string; ns: readonly number[] }>({ chat, ns: [] });
  const ns = was.chat === chat ? was.ns : [];
  if (seen && front !== undefined && !ns.includes(front)) setWas({ chat, ns: [...ns, front] });
  const pick = (n: number) => { setStays(''); own.pick(n); };
  // Where terminal 1 only stands in for an empty row, a second one comes beside it, not in its place.
  const open = (n: number, at?: number) => { if (own !== kept) own.open(1); own.open(n, at); };
  return { ...own, pick, open, front, drawn: ns.filter((n) => own.tabs.some((x) => x.n === n)), given, computer };
}
export type OwnTerminals = ReturnType<typeof useOwnTerminals>;

export function TerminalRow({ own, has, label, first }: { own: OwnTerminals; /** Its computer answers here. */ has: boolean; label: string; first: MoreRowProps['first'] }) {
  const t = useStrings(strings);
  const { given, computer } = own;
  const nameOf = (n: number) => t('terminal.name', { n });
  const tabs = has ? own.tabs.map((x) => ({ n: x.n, name: x.name ?? nameOf(x.n), short: x.name ? undefined : String(x.n) })) : [];
  const busy = useRef(false);
  const add = () => {
    if (busy.current || !given) return;
    busy.current = true;
    void given.fresh(own.tabs.map((x) => x.n)).then((n) => {
      if (n === null) showToast({ title: t('terminal.noNew', { computer }), tone: 'warn' });
      else own.open(n);
    }, () => showToast({ title: t('terminal.failed'), tone: 'warn' })).finally(() => { busy.current = false; });
  };
  const close = (n: number) => {
    const at = own.tabs.findIndex((x) => x.n === n), gone = own.tabs[at];
    if (!gone) return;
    own.close(n);
    showToast({ title: t('terminal.closed', { name: gone.name ?? nameOf(n), computer }), action: { label: t('undo'), onAction: () => { own.open(n, at); if (gone.name) own.rename(n, gone.name); } } });
  };
  // The one place that really ends a terminal: the one in front, so what stops is in sight, and only after the question.
  const [ending, setEnding] = useState<{ n: number; name: string } | null>(null);
  const [end, setEnd] = useState<'ask' | 'busy' | 'failed'>('ask');
  const ahead = tabs.find((x) => x.n === own.front);
  const last = !first && tabs.length < 2;
  const endIt = () => {
    if (!ending || !given || end === 'busy') return;
    setEnd('busy');
    given.end(ending.n).then(() => { own.close(ending.n); setEnding(null); setEnd('ask'); }, () => setEnd('failed'));
  };
  const factOf =(x: RunningTerminal): RunningOne => ({ n: x.n, fact: x.ssh ? t('ssh', { host: x.ssh }) : x.shell && x.cwd ? t('in', { shell: x.shell, folder: x.cwd }) : (x.cwd ?? x.shell ?? undefined) });
  return (
    <>
      <MoreRow label={label} first={first} tabs={tabs} front={own.front} nameOf={nameOf}
        onPick={own.pick} onRename={own.rename} onOpen={own.open}
        onClose={last ? undefined : close}
        {...(has && given ? { more: {
          onNew: add, running: async (signal: AbortSignal) => (await given.running(signal)).map(factOf),
          end: ahead && !last ? { label: t('terminal.end', { name: ahead.name }), onEnd: () => { setEnd('ask'); setEnding({ n: ahead.n, name: ahead.name }); } } : undefined,
        } } : {})}
        words={{ add: t('terminal.new'), running: t('terminal.running', { computer }), none: t('terminal.none'), reading: t('terminal.reading'), failed: t('terminal.failed') }} />
      <ConfirmDialog overlayId="chat-terminal-end" isOpen={ending !== null} onOpenChange={(o) => { if (!o && end !== 'busy') setEnding(null); }} tone="danger" sign="terminal"
        title={t('terminal.endTitle', { name: ending?.name ?? '' })} body={t('terminal.endBody')} confirmLabel={t('terminal.endGo')} confirmIcon="stop"
        busy={end === 'busy'} onConfirm={endIt}
        {...(end === 'failed' ? { outcome: { kind: 'failed' as const, message: t('terminal.endFailed', { name: ending?.name ?? '', computer }) } } : {})} />
    </>
  );
}
