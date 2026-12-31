// The step a refused press asks for, right behind its words: Files, where a start still reserved is removed, or signing in with the
// account, where the key of this sign-in may not start programs.
import { hostEnv } from '@core';
import { TextButton, usePageLink, useShellData, useStrings } from '@kit';
import type { Apps } from '../launch/useApps';
import type { OpenApp } from '../logic';
import strings from './NoteWay.strings.en.json';
import s from './shelf.module.css';

export function NoteWay({ a, r }: { a: Apps; r: OpenApp }) {
  const t = useStrings(strings);
  const files = usePageLink('files');
  const { signOut } = useShellData();
  const note = a.noteOf(r);
  // In a terminal the shell's Sign out only leaves the Hub: no button there.
  const press = (note === 'restartKept' || note === 'openKept') && files ? () => a.act(r, 'files')
    : note === 'execOff' && signOut && hostEnv().browserPage === true ? signOut : null;
  return press && <span className={s.noteWay}><TextButton look="sentence" onPress={() => press()}>{note === 'execOff' ? t('signOut') : t('files')}</TextButton></span>;
}
