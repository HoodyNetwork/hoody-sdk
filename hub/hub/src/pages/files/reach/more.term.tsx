// The terminal has no page of one storage (the web's places/PlacePage.tsx), so its Storage tab carries what stands there and nowhere
// else: a new password, key or sign-in and an open folder's settings in the row's menu, and under the waiting files the records that
// can't be read. The windows and their sends are the web's own; the kit draws them in the terminal's form.
import { maskId, StatusPill, useStrings, type RowActionEntry } from '@kit';
import { useEffect, useState } from 'react';
import { ChangeKey, isPassword, useKeyChange } from '../places/ChangeKey';
import { FolderSettingsWindow } from '../places/FolderSettings';
import folderStrings from '../places/folderSettings.strings.en.json';
import keyStrings from '../places/key.strings.en.json';
import { Unreadable } from '../places/Unreadable';
import { byToken } from '../storage/first';
import { keyFields } from '../storage/key';
import type { Backend, Mount } from '../storage/logic';
import { providerOf } from '../storage/providers';
import type { NamedComputer } from '../storage/ways';
import type * as Web from './more';

export const useStorageMore: typeof Web.useStorageMore = (computer, canWrite) => {
  const tk = useStrings(keyStrings);
  const tf = useStrings(folderStrings);
  const c: NamedComputer = { ...computer, name: computer.name || maskId(computer.id) };
  // The one a window is for stays known while the window closes.
  const [key, setKey] = useState<{ b: Backend; name: string; on: boolean } | null>(null);
  const [folder, setFolder] = useState<{ m: Mount; name: string; on: boolean } | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const change = useKeyChange(c, key?.b);
  // Another computer: no window and no word of the one before.
  useEffect(() => { setKey(null); setFolder(null); setSaved(null); }, [c.id]);
  const off = (why: string | undefined) => (why ? { isDisabled: true, disabledReason: why } : {});
  return {
    actions: ({ b, m, name, open, why }): readonly RowActionEntry[] => {
      const fields = b ? keyFields(b.type).main : [];
      return [
        // The program changes a key only while no folder of the storage is open.
        ...(b && fields.length ? [{
          id: 'key', label: tk(byToken(providerOf(b.type)) ? 'menu.token' : isPassword(fields) ? 'menu.password' : 'menu'), opens: true,
          onAction: () => { setSaved(null); setKey({ b, name, on: true }); }, ...off(open ? tk('blocked') : why),
        }] : []),
        ...(b && m ? [{ id: 'settings', label: tf('menu'), opens: true, onAction: () => { setSaved(null); setFolder({ m, name, on: true }); }, ...off(why) }] : []),
      ];
    },
    under: (live) => (
      <>
        {saved ? <StatusPill plain dot tone="ok">{saved}</StatusPill> : null}
        <Unreadable c={c} live={live} canWrite={canWrite} />
        {key ? <ChangeKey c={c} b={key.b} name={key.name} isOpen={key.on && canWrite && live} change={change} onClose={() => setKey({ ...key, on: false })} onSaved={() => { setKey({ ...key, on: false }); setSaved(tk('menu.done', { name: key.name })); }} /> : null}
        {folder ? <FolderSettingsWindow c={c} m={folder.m} name={folder.name} isOpen={folder.on && canWrite && live} onClose={() => setFolder({ ...folder, on: false })} onSaved={() => { setFolder({ ...folder, on: false }); setSaved(tf('menu.done', { name: folder.name })); }} /> : null}
      </>
    ),
  };
};
