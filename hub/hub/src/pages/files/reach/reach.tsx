// The two ways from a folder to its files, drawn once: Browse files (the Hub's own Files page) and Open in Hoody Files (the
// computer's own files program, in a new tab). Whatever opens, makes or fills a folder uses these; reach.pure.ts says where they
// lead and why they cannot, ways.tsx what holds for the folders a storage or a share is open as.
import { useShowAllRealms } from '@app/PickRealm';
import { routingNode, useCan } from '@core';
import { Band, LinkButton, TextButton, useGo, usePathname, useSearch, useStrings } from '@kit';
import { useCallback } from 'react';
import { useFilesComputers } from '../data';
import { blockedPath, displayName } from '../logic';
import { fileLink } from '../ro.pure';
import filesStrings from '../strings.en.json';
import { panesMode, usePanesChoice } from '../viewmode';
import { browseHref, computerWhy, showsFolder, type LinkedComputer, type WhyNot } from './reach.pure';
import strings from './strings.en.json';

/** Goes to a folder of a computer in Browse, in the pane that shows that computer, marking `select` there when it is given. */
export function useBrowse(): (c: LinkedComputer, path: string, select?: string) => void {
  const go = useGo();
  const at = usePathname();
  const search = useSearch();
  const [remembered] = usePanesChoice();
  return useCallback((c, path, select) => go(browseHref(at, search, c, path, { select, two: panesMode(search, remembered) === 'two' })), [go, at, search, remembered]);
}

/** A folder's address on the computer's own files program: '' without one (no server yet, or a path the program would read as
 *  its own pages), and for a session of shared access. The browser opens that program with a sign-in of the computer's own,
 *  and the whole of it: more than such a session was given. */
export function useOutsideUrl(): (c: { readonly id: string; readonly project_id: string; readonly server_name?: string }, path: string) => string {
  const account = useCan('account');
  return useCallback((c, path) => (account ? fileLink({ id: c.id, project_id: c.project_id, server_name: routingNode(c) }, path, 'open') : ''), [account]);
}

/** Open in Hoody Files, as a button of a page's header; nothing without an address. */
export function OutsideButton({ url }: { url: string }) {
  const t = useStrings(strings);
  return url ? <LinkButton secret href={url} iconEnd="external">{t('outside')}</LinkButton> : null;
}

/** Why a folder's files cannot be opened, as one sentence. */
export function useWhyWords(): (why: WhyNot) => string {
  const t = useStrings(strings);
  const tt = useStrings(filesStrings);
  return useCallback((why) => (why === 'deep' || why === 'name' || why === 'alias' || why === 'lossy' || why === 'long' ? tt(`blocked.${why}`) : t(`why.${why}`)), [t, tt]);
}

/** What came of something Files did in a folder (`words`), with the way into it. The program answered for that folder, so it is
 *  there; one the Hub can't open now says why instead, and one that is shown already needs no way. Mounted only with such a
 *  folder: it reads the page's address. */
export function ResultBand({ computer, path, tone, words, onDismiss }: { computer: LinkedComputer; path: string; tone: 'ok' | 'neutral' | 'warn'; words: string; onDismiss: () => void }) {
  const t = useStrings(strings);
  const browse = useBrowse();
  const say = useWhyWords();
  const all = useShowAllRealms();
  const at = usePathname();
  const search = useSearch();
  const [remembered] = usePanesChoice();
  const away = computerWhy(useFilesComputers(), computer.id);
  const why = blockedPath(path);
  const not = why ? say(why) : away ? t(`why.${away}`, { name: computer.name ?? '' }) : null;
  const there = showsFolder(at, search, computer, path, panesMode(search, remembered) === 'two');
  return (
    <Band
      tone={tone}
      size="table"
      onDismiss={onDismiss}
      /* noDetails: an answer's own words; no rejection to show */
      actions={!why && away === 'elsewhere' && all ? <TextButton literal onPress={all.press}>{all.label}</TextButton> : not || there ? undefined : <TextButton aria-label={t('browse.name', { name: displayName(path) })} onPress={() => browse(computer, path)}>{t('browse')}</TextButton>}
    >
      {not ? [words, not].join(' ') : words}
    </Band>
  );
}
