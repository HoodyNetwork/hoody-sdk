// The ways of one file of a Bot's chat: beside the chat, a tab of its own, and the one menu of a file (kit/path keptMenu). The file lies in
// the agent's own store, so what needs an address first puts a copy in the Bot's folder (keepFile.ts). No link ever holds a sign-in.
import { useCallback, useRef, useState, type ComponentProps } from 'react';
import { useCan } from '@core';
import { copyWhenRead, showToast, useStrings, useWipeOn, type MenuList } from '@kit';
import { useLinkHost } from '@kit/agent/linkHost';
import { usePathPlace } from '@kit/agent/pathActions';
import { tabType } from '@kit/chat/side/fileLook.pure';
import { useLinkAsk, type LinkQuestion } from '@kit/path/LinkAsk';
import { fileAddress } from '@kit/path/links.pure';
import type { CanOneFile } from '@kit/path/oneFile';
import { openOneFile } from '@kit/path/oneFileAsk';
import { keptMenu, type KeptWays } from '@kit/path/pathMenu';
import pathStrings from '@kit/path/path.strings.en.json';
import { openEmptyTab, openOutside } from '@kit/states/openOutside';
import { readBotFile } from '../data';
import type { BotFileRef } from '../files.logic';
import { keepFile, keptPath } from './keepFile';
import { untilLock } from './untilLock';

const COPIED_MS = 1500;
/** A tab reads its address as it opens; after this it holds the content itself. */
const TAB_MS = 60_000;

export function useFileWays(file: Pick<BotFileRef, 'id' | 'ref' | 'name'>, bot: { key: string; folder?: string }, on: { download: () => void; onError: (cause: unknown) => void }): {
  beside: (() => void) | undefined; menu: (last: KeptWays['last']) => MenuList; opened: (open: boolean) => void;
  /** The question before an open link is copied (LinkAsk); null without a computer. */
  asks: LinkQuestion['asks'];
  /** For <CanOneFile> while the menu is open: whether the computer can make a link to one file. */
  probe: ComponentProps<typeof CanOneFile> | null;
} {
  const t = useStrings(pathStrings);
  const host = useLinkHost();
  const place = usePathPlace();
  const account = useCan('account'), runs = useCan('computers.actions.exec');
  const [path, setPath] = useState<string | null>(null);
  const [copied, setCopied] = useState<KeptWays['copied']>(null);
  const [open, setOpen] = useState(false);
  const [one, setOne] = useState(false);
  const saving = useRef<{ readonly signal: AbortSignal; readonly path: Promise<string> } | null>(null);
  const question = useLinkAsk(place.computer, place.who);
  useWipeOn(() => { setPath(null); setCopied(null); });
  const now = useRef(on);
  now.current = on;

  const type = tabType(file.name);
  const tab = useCallback(() => {
    // The tab is opened by the press itself; a browser refuses one that comes later.
    const win = openEmptyTab();
    if (!win) { showToast({ tone: 'warn', title: t('tab.blocked') }); return; }
    // A lock while the file is read: the empty tab goes, and nothing is shown in it. Only the lock of leaving for this very tab lets it come.
    const life = untilLock(() => win.close(), true);
    readBotFile(bot.key, file.id, undefined, life.signal).then((b) => {
      if (life.signal.aborted) return;
      const url = URL.createObjectURL(new Blob([b as BlobPart], { type }));
      win.location.replace(url);
      window.setTimeout(() => URL.revokeObjectURL(url), TAB_MS);
    }, (cause: unknown) => { if (life.signal.aborted) return; win.close(); now.current.onError(cause); }).finally(life.done);
  }, [bot.key, file.id, type, t]);
  const show = host?.beside;
  const beside = useCallback(() => show?.({ thing: {
    key: `${bot.key}:${file.id}:${file.ref}`, name: file.name,
    read: (max, signal) => readBotFile(bot.key, file.id, max, signal),
    download: () => now.current.download(), ...(type ? { tab } : {}),
  } }), [show, bot.key, file.id, file.ref, file.name, type, tab]);

  const put = (): Promise<string> => {
    now.current.onError(null);
    if (saving.current && !saving.current.signal.aborted) return saving.current.path;
    const life = untilLock();
    // After a lock its path goes nowhere: not to the clipboard, not to a page.
    const still = () => { if (life.signal.aborted) throw { code: 'STOPPED' }; };
    const path = readBotFile(bot.key, file.id, undefined, life.signal)
      .then((b) => { still(); if (!place.target) throw { code: 'NO_COMPUTER' }; return keepFile(place.target, bot.folder ?? '', file.name, b, life.signal); })
      .then((p) => { still(); setPath(p); return p; }, (cause: unknown) => { if (!life.signal.aborted) now.current.onError(cause); throw cause; })
      .finally(() => { life.done(); if (saving.current?.signal === life.signal) saving.current = null; });
    saving.current = { signal: life.signal, path };
    return path;
  };
  const { target } = place;
  const oneFile = one && target ? (p: string) => openOneFile({ target, name: place.computer?.name ?? '', path: p }) : undefined;
  const why = place.pre?.k === 'none' ? place.pre.why === 'off' ? t('why.off', { name: place.computer?.name ?? '' }) : t('kept.none') : undefined;
  const menu = (last: KeptWays['last']): MenuList => keptMenu(
    { name: file.name, computer: place.computer, path, to: keptPath(bot.folder ?? '', file.name), why },
    {
      openHub: (href) => host?.openHub(href), openTab: (url) => void openOutside(url), boardAdd: host?.boardAdd, who: place.who, oneFile, account, runs,
      ...(show ? { beside } : {}), ...(type ? { tab } : {}), download: on.download, copied, last,
      askLink: question.ask && (() => question.ask?.(copyLink)),
      put: (then) => void put().then(then, () => undefined),
      putAndCopy: (id, text) => void copyWhenRead(() => put().then(text)).then((r) => {
        if (!r.wrote) { if (r.reason === 'refused') showToast({ tone: 'warn', title: t('kept.notCopied') }); return; }
        setCopied(id);
        window.setTimeout(() => setCopied(null), COPIED_MS);
      }),
    }, t);
  // Said in a notice: the menu that would show "Copied" is closed by the question.
  const copyLink = () => void copyWhenRead(() => put().then((p) => (place.computer ? fileAddress(place.computer, p, false, 'page') : ''))).then((r) => {
    if (r.wrote) showToast({ tone: 'ok', title: t('link.done') });
    else if (r.reason === 'refused') showToast({ tone: 'warn', title: t('kept.notCopied') });
  });
  return {
    beside: show ? beside : undefined, menu, asks: question.asks,
    opened: (is) => { setOpen(is); if (is) host?.want?.(); },
    probe: open && account && target && !place.pre ? { target, onCan: setOne } : null,
  };
}
