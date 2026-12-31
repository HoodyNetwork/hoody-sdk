// The one question before a link to a computer without access rules is copied: such a link opens every file of the computer, to read
// and to change, without a sign-in. Where the Hub cannot tell whether there are rules it asks too, and says so. Asked once for each
// computer while the Hub is open; the menu's own line keeps saying it. The same part wherever a file's link is copied: a file of a Bot, a path in a chat, a row in Files.
import { useState, type ComponentProps } from 'react';
import { computerHref, computerSel, hostEnv } from '@core';
import type { HostComputer } from '../agent/linkHost';
import { Button } from '../controls/Button';
import { copyText } from '../data/Ids';
import { useWipeOn } from '../forms/wipe';
import { useGo } from '../nav';
import { Dialog } from '../overlays/Dialog';
import type { PlainAction } from '../overlays/Menu.model';
import { showToast } from '../states/Toast.store';
import { useStrings } from '../strings';
import strings from './path.strings.en.json';

type Who = 'open' | 'rules' | null;
/** The computers a yes was given for, and what was known then: a yes to "not known" is none to "open to everyone". */
const said = new Map<string, Who>();
const told = (id: string, who: Who): boolean => said.has(id) && (who === null || said.get(id) === 'open');

/** `who`: what was known as it asked: open to everyone, or (null) not known. */
export function LinkAsk({ computer, who, onClose, onYes }: { computer: Pick<HostComputer, 'id' | 'name'>; who: Who; onClose: () => void; onYes: () => void }) {
  const t = useStrings(strings);
  const go = useGo();
  const name = computer.name || t('computer.this');
  // The safe way is the main one: the computer's own access rules. The copy is made only by its own button.
  return (
    <Dialog role="alertdialog" size="sm" centered overlayId="path-link-ask" isOpen onOpenChange={(open) => { if (!open) onClose(); }}
      title={t(who === null ? 'link.ask.unknown' : 'link.ask', { name })} body={t(who === null ? 'link.ask.unknownBody' : 'link.ask.body', { name })}
      primaryLabel={t('link.ask.rules')} primaryIcon="lock"
      onPrimary={() => { onClose(); go(`${computerHref(computerSel({ id: computer.id, name: computer.name }))}&tab=permissions`); }}
      footer={<Button variant="secondary" chip={false} onPress={() => { said.set(computer.id, who); onClose(); onYes(); }}>{t('link.ask.yes')}</Button>} />
  );
}

export interface LinkQuestion {
  /** Asks, then copies; undefined when nothing is to be asked (rules stand, or the person has said yes for this computer). */
  readonly ask: ((copy: () => void) => void) | undefined;
  /** A ready "Copy link" entry, made to ask first where that is due. */
  readonly guard: (item: PlainAction) => PlainAction;
  /** What `<LinkAsk>` gets while the question stands; null: nothing to draw. */
  readonly asks: ComponentProps<typeof LinkAsk> | null;
}

export function useLinkAsk(computer: Pick<HostComputer, 'id' | 'name'> | null, who: Who): LinkQuestion {
  const t = useStrings(strings);
  const [then, setThen] = useState<{ readonly copy: () => void; readonly who: Who } | null>(null);
  useWipeOn(() => { said.clear(); setThen(null); });
  // The terminal copies through its own menu, which cannot wait for a question: its entry keeps the warning line.
  const ask = who !== 'rules' && computer && hostEnv().browserPage && !told(computer.id, who) ? (copy: () => void) => setThen({ copy, who }) : undefined;
  return {
    ask,
    guard: (item) => {
      const { copy, ...bare } = item;
      if (!ask || copy === undefined || item.isDisabled) return item;
      // The menu that would say "Copied" is closed by the question, so a notice says it.
      const go = () => void copyText(copy).then((ok) => showToast(ok ? { tone: 'ok', title: t('link.done') } : { tone: 'warn', title: t('link.notCopied') }));
      return { ...bare, opens: true, onAction: () => ask(go) };
    },
    asks: then && computer ? { computer, who: then.who, onClose: () => setThen(null), onYes: then.copy } : null,
  };
}
