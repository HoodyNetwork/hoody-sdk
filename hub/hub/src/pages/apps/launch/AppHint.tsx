// "Firefox is an app. Open it now?" in the form that keeps a program running, under the field that says so. Decided by
// the computer's own lists alone: an app ready to install from its catalogue, or a program its system search finds and
// the launcher can open. Never by a list of words. The name has to match whole, so a website called "firefox-news" is
// left alone. Open goes through useApps, the launcher's one send, so a copy still starting holds it here too.
import type { Target } from '@core';
import { Band, Button, useStrings } from '@kit';
import { useEffect, useMemo, useState } from 'react';
import { useCatalog, useSystemFind } from '../data';
import { FIND_MIN, findView, type Item } from '../logic';
import strings from '../strings.en.json';
import { AppsDialogs } from './Dialogs';
import { openable } from './pick';
import { useApps } from './useApps';

/** How long typing pauses before the computer is asked. */
const PAUSE_MS = 400;

/** The program a command line starts: its first word, without the folder. */
const programOf = (command: string): string => (command.trim().split(/\s+/)[0] ?? '').split('/').pop() ?? '';

function useAppNamed(word: string, target: Target | null): Item | undefined {
  const [asked, setAsked] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setAsked(word), PAUSE_MS);
    return () => clearTimeout(id);
  }, [word]);
  const starters = useCatalog('', target).data;
  const system = useSystemFind(asked, target);
  return useMemo(() => {
    const w = asked.toLowerCase();
    if (w.length < FIND_MIN || asked !== word) return undefined;
    const named = (i: Item) => i.name.toLowerCase() === w || (i.type === 'starter' && i.id.toLowerCase() === w);
    // A program that opens no window ("node", "python") is what this form is for: only the catalogue's entries and
    // programs with a window or a web page are apps here.
    const app = (i: Item) => i.type === 'starter' || i.opensIn === 'screen' || i.opensIn === 'web';
    return findView(asked, starters ?? [], system ?? {}).list.find((i) => openable(i) && app(i) && named(i));
  }, [asked, word, starters, system]);
}

export interface AppHintProps {
  target: Target | null;
  /** The program's name as typed. */
  name: string;
  /** Given: the line is about the program this command starts, and says nothing when the name already does. */
  command?: string;
  /** The app was asked to open (or a copy already opening held it): its row in the Apps list. */
  onOpened?: (key: string) => void;
  /** The host opens it itself (Run a program: its machine lives on after the window closed). */
  onOpen?: (app: Item) => void;
}

export function AppHint({ target, name, command, onOpened, onOpen }: AppHintProps) {
  const own = name.trim();
  const started = command === undefined ? own : programOf(command);
  const said = command !== undefined && started.toLowerCase() === own.toLowerCase();
  const app = useAppNamed(said ? '' : started, target);
  if (!app) return null;
  return onOpen ? <Line app={app} onPress={() => onOpen(app)} /> : <Offer app={app} target={target} onOpened={(key) => onOpened?.(key)} />;
}

function Offer({ app, target, onOpened }: { app: Item; target: Target | null; onOpened: (key: string) => void }) {
  const a = useApps({ target, keepCodes: true, nav: { select: () => undefined, onListed: onOpened, onHeld: onOpened } });
  return (
    <>
      <Line app={app} onPress={() => a.open(app)} />
      <AppsDialogs a={a} />
    </>
  );
}

function Line({ app, onPress }: { app: Item; onPress: () => void }) {
  const t = useStrings(strings);
  return (
    <Band size="table" tone="neutral" icon="apps" actions={<Button literal size="sm" onPress={onPress}>{t('hint.open', { name: app.name })}</Button>}>
      {t('hint.isApp', { name: app.name })}
    </Band>
  );
}
