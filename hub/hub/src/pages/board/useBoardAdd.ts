// The Board's Add link for what a chat on `chat` shows (a site, a file, a folder), for a ChatLinkHost: absent where this Hub serves no
// Board or the chat's computer is not known.
import { usePageLink, type HostComputer, type LinkTarget } from '@kit';
import { useMemo } from 'react';
import { linkBoardAddPath } from './links';

export function useBoardAdd(chat: HostComputer | null | undefined): ((target: LinkTarget) => string) | undefined {
  const served = !!usePageLink('board');
  return useMemo(() => (served && chat ? (target: LinkTarget) => linkBoardAddPath(chat, target) : undefined), [served, chat]);
}
